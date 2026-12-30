/**
 * 多样品委托的试验数据（非电缆）：试验检测与审核页共用，保证样品编号、试样编号和试验项一致。
 * 委托里的每一条样品为一类，按数量展开成多个样品编号，试验项取「样品数据」。
 * 依赖：sample-data-store / entrust-mock / detect-status。
 */
(function (global) {
  'use strict';

  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function qtyOf(s) { return Math.max(1, Math.min(20, parseInt(s.qty, 10) || 1)); }

  var ENV = ['温度/℃', '气压/hPa', '湿度/%RH'];
  var ENV_V = ['23', '1013', '55'];
  var KV = { blanket: '20', glove: '8', suit: '12', helmet: '12', pole: '95' };
  var LOAD = { rod: '300', belt976: '4500', ladder: '2205', rope1476: '2205', hardladder: '1000', hook: '5000', bucket: '3000', flyingcar: '2000' };

  /** 按试验项名称给出演示列和一行数据 */
  function shape(test, leaf) {
    var name = test.name, req = test.req || '';
    var min = (req.match(/(\d+)\s*min/) || [])[1] || '1';
    if (/外观/.test(name)) {
      return { cols: ['试验设备', '外观', '备注'], row: function () { return ['设备', '无缺陷', '']; } };
    }
    if (/启动电压/.test(name)) {
      return { cols: ['试验设备', '额定电压/kV', '启动电压/kV', '占比/%'].concat(ENV, '备注'),
        row: function (i) { var v = 2.4 + i * 0.2; return ['设备', '10', v.toFixed(1), (v * 10).toFixed(0)].concat(ENV_V, ''); } };
    }
    if (/耐压|电绝缘/.test(name)) {
      var kv = KV[leaf] || '45';
      var leak = /泄漏电流/.test(req);
      return { cols: ['试验设备', '标称值/kV', '试验值/kV', '时间/min'].concat(leak ? '泄漏电流/mA' : [], '状态描述', ENV, '备注'),
        row: function (i) { return ['设备', kv, kv, min].concat(leak ? (0.6 + i * 0.1).toFixed(1) : [], '无击穿、无闪络', ENV_V, ''); } };
    }
    if (/泄漏电流/.test(name)) {
      return { cols: ['试验设备', '限值/mA', '试验值/mA'].concat(ENV, '备注'),
        row: function (i) { return ['设备', '≤0.5', (0.2 + i * 0.05).toFixed(2)].concat(ENV_V, ''); } };
    }
    if (/负荷/.test(name)) {
      var n = LOAD[leaf] || '1000', dyn = /动负荷/.test(name);
      return { cols: ['试验设备', '标称值/N', '试验值/N', dyn ? '操作次数' : '时间/min', '状态描述'].concat(ENV, '备注'),
        row: function (i) { return ['设备', n, String(Number(n) + i * 2), dyn ? '3' : min, '无异常'].concat(ENV_V, ''); } };
    }
    if (/冲击/.test(name)) {
      return { cols: ['试验设备', '冲击载荷', '状态描述'].concat(ENV, '备注'),
        row: function () { return ['设备', leaf === 'helmet' ? '5kg / 1m' : '100kg', '无破损'].concat(ENV_V, ''); } };
    }
    return { cols: ['试验设备', '试验结果', '备注'], row: function () { return ['设备', '符合要求', '']; } };
  }

  function applies(code) {
    var E = global.EntrustMock, st = global.SampleDataStore;
    if (!E || !st || !E.ROWS[code] || !E.ROWS[code][1]) return false;
    var list = E.get(code).samples, total = 0;
    var ok = list.every(function (s) {
      var m = s.leafId && st.getSample(s.leafId);
      total += qtyOf(s);
      return !!m && !m.isCable && !m.agri && !!(s.tests && s.tests.length);
    });
    return ok && total > 1;
  }

  /** 返回 [{ id, name, model, spec, mark, qty, unit, sampleNos, detectTime, groups:[{ key, title, columns, rows:[{sampleNo, specimen, cells}] }] }] */
  function build(code) {
    if (!applies(code)) return [];
    var e = global.EntrustMock.get(code), st = global.SampleDataStore;
    return e.samples.map(function (s, ci) {
      var qty = qtyOf(s), nos = [];
      for (var i = 1; i <= qty; i++) nos.push(code + pad(ci + 1) + pad(i));
      var prof = global.DetectStatus ? global.DetectStatus.profile(s.name) : {};
      var known = prof.model && prof.model !== '—';
      var model = s.modelCode || (known ? prof.model : '') || s.spec || '';
      var groups = s.tests.filter(function (t) { return t.on !== false; }).map(function (t, ti) {
        var sh = shape(t, s.leafId);
        return {
          key: 'ms' + ci + '-' + ti, title: t.name,
          columns: ['样品编号', '试样编号'].concat(sh.cols, '结论'),
          rows: nos.map(function (no, i) {
            var specimen = no + '-' + pad(ti + 1);
            var cells = [no, specimen].concat(sh.row(i), '合格');
            /* 0055 被报告编制退回的原因是绝缘毯外观结论 */
            if (code === 'SC2026/0055' && ci === 0 && ti === 0 && i === 0) {
              cells[3] = '表面破损';
              cells[cells.length - 1] = '不合格';
            }
            return { sampleNo: no, specimen: specimen, cells: cells };
          })
        };
      });
      return {
        id: 'ms' + ci, leafId: s.leafId, name: s.name, alias: s.alias || s.name, model: model,
        spec: (known ? prof.spec : '') || s.spec || (s.specValues || []).filter(Boolean).join(' / ') || '—',
        mark: st.markOf(s.leafId, s.modelCode, s.specValues),
        qty: qty, unit: s.unit || '', sampleNos: nos,
        detectTime: (e.receiveDate || e.acceptDate) + ' 14:20', groups: groups
      };
    });
  }

  function metaHtml(code, c) {
    var D = global.DetectStatus;
    var facts = [['委托编号', code], ['样品别名', c.alias]];
    if (c.mark) facts.push(['产品标记', c.mark]);
    facts.push(['型号/分类', c.model || '不分型号'], ['规格参数', c.spec || '—'], ['数量', c.qty + (c.unit ? ' ' + c.unit : '')]);
    return D.factsInner(facts);
  }

  /** 试验检测页的数据结构 */
  function detectSamples(code) {
    return build(code).map(function (c) {
      return {
        id: c.id, name: c.name, model: c.model, category: '安全工器具', templateKey: c.leafId, qty: c.qty, multi: c,
        groups: c.groups.map(function (g) {
          return { key: g.key, title: g.title, detectTime: c.detectTime, columns: g.columns.concat('状态', '操作'),
            rows: g.rows.map(function (r) { return r.cells.concat('已完成'); }) };
        })
      };
    });
  }

  global.MultiSampleTests = { applies: applies, build: build, metaHtml: metaHtml, detectSamples: detectSamples };
})(window);
