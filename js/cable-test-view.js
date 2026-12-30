/**
 * 电缆试验项 · 共用渲染（试验检测可编辑 / 组内审核、数据审核只读）
 * 数据与计算全部来自 CableTestEngine。
 */
(function (global) {
  'use strict';
  var doc = global.document;
  var registry = {};
  var seq = 0;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function engine() { return global.CableTestEngine; }
  function visible(list) { return list.filter(function (P) { return !P.hidden; }); }
  function isNum(s) { return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(String(s).trim()); }
  function typeOf(P) { return P.cfg.type || '数值'; }

  /** 列头：名称在上，符号和单位在下 */
  function headLabel(P, icon) {
    var sym = P.symbol && P.name.indexOf(P.symbol) < 0 ? P.symbol : '';
    var tail = sym + (P.unit ? '(' + P.unit + ')' : '');
    icon = icon || '';
    return '<span class="ctv-hname">' + esc(P.name) + (tail ? '' : icon) + '</span>' + (tail ? '<span class="ctv-hsym">' + esc(tail) + icon + '</span>' : '');
  }
  function calcIcon(v, T, P) {
    return '<i class="fa fa-question-circle-o ctv-fx" tabindex="0" role="img" aria-label="' + esc(P.name) + '的计算方式" data-ctv-tip="' +
      T.params.indexOf(P) + '"' + attrs(v, T) + '></i>';
  }
  function plainLabel(P) {
    var sym = P.symbol && P.name.indexOf(P.symbol) < 0 ? ' ' + P.symbol : '';
    return P.name + sym + (P.unit ? '(' + P.unit + ')' : '');
  }

  function spans(rows, keyFn) {
    var out = [], i = 0;
    while (i < rows.length) {
      var k = keyFn(rows[i]), j = i + 1;
      while (j < rows.length && keyFn(rows[j]) === k) j++;
      out[i] = j - i;
      for (var n = i + 1; n < j; n++) out[n] = 0;
      i = j;
    }
    return out;
  }
  function rs(n) { return n > 1 ? ' rowspan="' + n + '" data-span="' + n + '"' : ''; }

  function tone(v) {
    if (!v) return 'wait';
    if (/不|否|失败|超/.test(v)) return 'fail';
    if (/合格|符合|通过|正常|是/.test(v)) return 'pass';
    return 'other';
  }
  function whyIcon(why) {
    return '<i class="fa fa-question-circle ctv-why" tabindex="0" role="img" aria-label="不合格原因：' + esc(why) + '" title="不合格原因：' + esc(why) + '"></i>';
  }
  function conclHtml(r) {
    if (r.none) return '<span class="ctv-muted">—</span>';
    var t = tone(r.value);
    return '<span class="ctv-concl is-' + t + '">' + esc(r.value || '待判定') + '</span>' +
      (t === 'fail' && r.why ? ' ' + whyIcon(r.why) : '');
  }
  function phaseChip(ph, ring) {
    return global.ReturnUI ? ReturnUI.phaseChip(ph, ring) : esc(ph);
  }
  function statusTag(text, extra) {
    return global.DetectStatus ? DetectStatus.statusTag(text, extra) : esc(text);
  }
  function valueHtml(c) {
    if (c.muted) return '<span class="ctv-muted">/</span>';
    if (c.v == null) {
      return c.err ? '<span class="ctv-err" title="' + esc(c.err) + '"><i class="fa fa-exclamation-triangle"></i> 无法计算</span>'
        : '<span class="ctv-muted">—</span>';
    }
    return c.list.length > 3 ? esc(c.text).replace(/\|/g, '|<wbr>') : '<span class="ctv-nw">' + esc(c.text) + '</span>';
  }

  /* ── 字段模型（快照、对比、导出共用） ─────────────────── */
  function judgeCol(tb) { return (tb.judge && tb.judge.param) || '结论'; }
  function fieldKey(tb, name) { return (tb.sub ? tb.sub + '·' : '') + name; }
  function rowFields(sess, row) {
    var tb = row.table, T = tb.test, out = [];
    visible(tb.measured).concat(visible(tb.computed)).forEach(function (P) {
      out.push({ key: fieldKey(tb, P.label), id: P.id, kind: P.kind, label: P.name, level: P.level, value: sess.cell(P, row).text });
    });
    if (sess.configured(tb.judge)) {
      out.push({ key: fieldKey(tb, '结论'), id: 'J:' + tb.judgeKey, kind: 'conclusion', label: judgeCol(tb),
        level: sess.judgeLevel(T, tb.judge), value: sess.judge(T, tb.judgeKey, row).value });
    }
    return out;
  }
  function snapshot(sess, rows) {
    return rows.map(function (row) {
      var f = { '样品编号': row.sampleNo, '试样编号': row.specimen };
      if (row.phase) f['相别'] = row.phase;
      rowFields(sess, row).forEach(function (x) { f[x.key] = x.value == null ? '' : String(x.value); });
      return { specimen: row.specimen, fields: f };
    });
  }
  function scopeName(sess, level, row) {
    var many = sess.sampleNos.length > 1;
    if (level === 'row') return row.specimen;
    var parts = [];
    if (many || level === 'sample') parts.push(row.sampleNo);
    if (level !== 'sample' && row.phase) parts.push(row.phase + '相');
    if (level === 'seg') parts.push('样段' + (row.gi + 1));
    return parts.join(' ') || row.specimen;
  }
  /** 对比快照与当前值；合并格只算一次 */
  function diff(sess, T, snap, meta) {
    var S = global.AuditReturnScope, out = { byKey: {}, strip: { active: [], passive: [], conclusions: [], orphans: [] } };
    if (!S || !snap || !snap.length) return out;
    meta = meta || {};
    var bySpec = {}, list = [], seen = {};
    snap.forEach(function (s) { if (s && s.specimen) bySpec[s.specimen] = s.fields || {}; });
    T.rows.forEach(function (row) {
      var f = bySpec[row.specimen];
      if (!f) return;
      rowFields(sess, row).forEach(function (x) {
        if (!(x.key in f)) return;
        var ck = x.id + '|' + sess.scopeOf(x.level, row);
        if (seen[ck]) return;
        seen[ck] = 1;
        var where = scopeName(sess, x.level, row);
        var label = (row.table.sub ? row.table.sub + '·' : '') + x.label;
        list.push({ specimen: where, key: ck, kind: x.kind, label: x.kind === 'conclusion' ? where + ' ' + label : label,
          before: String(f[x.key]), after: String(x.value == null ? '' : x.value) });
      });
    });
    var cls = S.classifyComparison(list);
    var cause = cls.filter(function (c) { return c.change === 'active'; })[0];
    cls.forEach(function (c) {
      if (c.change === 'none') return;
      if (cause) { c.causeBefore = cause.before; c.causeAfter = cause.after; }
      c.by = meta.by || ''; c.time = meta.time || ''; c.reason = meta.reason || '';
      out.byKey[c.key] = c;
    });
    out.strip = S.buildChangeStrip(cls);
    return out;
  }
  /** 演示：返回上一轮快照，并把演示试样改成复核后的值 */
  function stageDemo(sess) {
    var D = engine().DEMO;
    var T = sess.tests.filter(function (t) { return t.key === D.test; })[0];
    if (!T) return null;
    var row = T.rows.filter(function (r) { return r.specimen === D.specimen; })[0];
    var P = row && row.table.measured.filter(function (p) { return p.name === D.field; })[0];
    if (!P) return null;
    var snap = snapshot(sess, [row]);
    sess.setInput(P, row, D.after);
    return { test: T, snapshot: snap };
  }
  function demoTest(sess) {
    var D = engine().DEMO;
    if (sess.code !== D.code) return null;
    return sess.tests.filter(function (t) { return t.key === D.test; })[0] || null;
  }

  /* ── 退回记录 ─────────────────────────────────────────── */
  function returnsOf(sess, T) {
    if (!global.ReturnStore) return [];
    return ReturnStore.listByItem(sess.code, T.name).filter(function (r) { return r.item === T.name; });
  }
  function returnOf(recs, row) {
    var S = global.AuditReturnScope;
    if (!S) return null;
    for (var i = 0; i < recs.length; i++) {
      var r = recs[i];
      if (r.sample && r.sample !== row.sampleNo) continue;
      if (S.rowHit(r, { specimen: row.specimen, phase: row.phase })) return r;
    }
    return null;
  }
  function ringOf(recs, row) {
    var S = global.AuditReturnScope;
    return !!(S && row.phase && recs.some(function (r) {
      return (!r.sample || r.sample === row.sampleNo) && S.phaseRing(r, row.phase);
    }));
  }

  /* ── 页头 ─────────────────────────────────────────────── */
  function specText(sess) {
    return sess.specs.filter(function (s) { return s.value; }).map(function (s) { return s.value + (s.unit ? ' ' + s.unit : ''); }).join(' / ');
  }
  function configHref(sess) {
    var st = global.SampleDataStore, cat = 'dlwz';
    Object.keys(st.TREES || {}).forEach(function (k) { if (st.findNode(st.TREES[k], sess.sampleId)) cat = k; });
    return 'sample-data-detail.html?cat=' + encodeURIComponent(cat) + '&id=' + encodeURIComponent(sess.sampleId) +
      '&model=' + encodeURIComponent(sess.modelCode);
  }
  function syncBtn(sess) {
    var v = Object.keys(registry).map(function (k) { return registry[k]; }).filter(function (x) { return x.sess === sess; })[0];
    var on = v && sess.tests.length;
    var tip = !on ? '没有可同步的试验项' : '同步数采系统回传的试验数据' + (sess.syncedAt ? '（最近同步：' + sess.syncedAt + '）' : '');
    return '<button type="button" class="ctv-link" data-ctv-act="sync"' + (v ? ' data-ctv="' + v.id + '"' : '') +
      (on ? '' : ' disabled') + ' title="' + esc(tip) + '"><i class="fa fa-exchange"></i> 同步</button>';
  }
  function headHtml(sess) {
    var n = sess.specs.length;
    var h = '<div class="ctv-head" data-annotate="cable-head">';
    if (n) {
      h += '<div class="ctv-scroll"><table class="ctv-table ctv-spec"><thead>' +
        '<tr><th colspan="' + n + '">规格参数</th><th rowspan="2">下发状态</th><th rowspan="2">下发时间</th><th rowspan="2">操作</th></tr>' +
        '<tr>' + sess.specs.map(function (s) { return '<th>' + esc(s.label) + '</th>'; }).join('') + '</tr></thead><tbody><tr>' +
        sess.specs.map(function (s) { return '<td>' + esc(s.value || '—') + '</td>'; }).join('') +
        '<td><span class="ctv-issued">已下发</span></td><td>' + esc((sess.receiveDate || '—') + (sess.receiveDate ? ' 09:30:00' : '')) + '</td>' +
        '<td>' + syncBtn(sess) + '</td>' +
        '</tr></tbody></table></div>';
    }
    var facts = [['委托编号', sess.code], ['样品名称', sess.mark || sess.name], ['型号', sess.modelCode || '—'],
      ['规格', specText(sess) || '—'], ['数量', sess.qty + (sess.unit ? ' ' + sess.unit : '')]];
    h += '<div class="ctv-facts">' + facts.map(function (f) {
      return '<span><em>' + f[0] + '：</em><strong>' + esc(f[1]) + '</strong></span>';
    }).join('') + '</div>';
    return h + '</div>';
  }

  /* ── 视图实例 ─────────────────────────────────────────── */
  /**
   * o: { mode:'edit'|'audit', tableClass, groupClass, meta(T), status(T,row,rec), ops(T,row),
   *      phaseCell(T,row,d), phaseOps(T,row), hasPhaseOps(T,rows), sampleOps(T,row), hasSampleOps(T), diff(T), footer(T), onChange() }
   */
  function create(sess, o) {
    var v = { id: 'ctv' + (++seq), sess: sess, o: o || {}, edit: (o || {}).mode === 'edit' };
    registry[v.id] = v;
    v.html = function () { return bodyHtml(v); };
    v.mount = function (el) { v.el = el; el.innerHTML = bodyHtml(v); pin(el); };
    v.refresh = function () { refresh(v); };
    v.doneCount = function (T) { return doneCount(v, T); };
    v.progressRows = function () {
      var out = [];
      sess.tests.forEach(function (T) {
        var recs = returnsOf(sess, T);
        T.rows.forEach(function (r) { out.push({ sampleNo: r.sampleNo, done: sess.rowDone(r), back: !!returnOf(recs, r) }); });
      });
      return out;
    };
    bind();
    return v;
  }
  function detectTime(sess) { return sess.receiveDate ? sess.receiveDate + ' 14:20' : ''; }
  function doneCount(v, T) {
    var recs = returnsOf(v.sess, T);
    return T.rows.filter(function (r) { return !returnOf(recs, r) && v.sess.rowDone(r); }).length;
  }
  function attrs(v, T, row) { return ' data-ctv="' + v.id + '" data-t="' + T.index + '"' + (row ? ' data-r="' + row.ri + '"' : ''); }

  function navHtml(v) {
    var sess = v.sess;
    if (sess.tests.length < 2) return '';
    return '<nav class="ctv-nav" aria-label="试验项导航"><span class="ctv-nav-k">试验项 ' + sess.tests.length + ' 项</span>' +
      order(v).map(function (T) {
        var flag = navFlag(v, T);
        return '<button type="button" class="ctv-nav-i' + (flag ? ' is-' + flag : '') + '" data-ctv-act="jump"' + attrs(v, T) + '>' + esc(T.name) + '</button>';
      }).join('') + '</nav>';
  }
  function navFlag(v, T) {
    var sess = v.sess;
    if (v.edit && returnsOf(sess, T).some(function (r) { return T.rows.some(function (row) { return returnOf([r], row); }); })) return 'back';
    var d = v.o.diff && v.o.diff(T);
    if (d && Object.keys(d.byKey).length) return 'back';
    var bad = T.tables.some(function (tb) {
      return tb.rows.some(function (r) { return tone(sess.judge(T, tb.judgeKey, r).value) === 'fail'; });
    });
    return bad ? 'fail' : '';
  }
  /* 有本轮变更的试验项排在最前，审核员进页即可看到 */
  function order(v) {
    if (!v.o.diff) return v.sess.tests;
    function has(T) { var d = v.o.diff(T); return d && Object.keys(d.byKey).length ? 0 : 1; }
    return v.sess.tests.slice().sort(function (a, b) { return has(a) - has(b) || a.index - b.index; });
  }
  function bodyHtml(v) {
    var sess = v.sess;
    if (!sess.tests.length) {
      return '<div class="ctv-empty">该样品型号下没有启用的试验项。<a class="ctv-link" href="' + esc(configHref(sess)) + '" target="_blank" rel="noopener">去样品数据配置</a></div>';
    }
    return '<div class="ctv-root ' + (v.edit ? 'is-edit' : 'is-audit') + '" data-ctv-root="' + v.id + '">' + navHtml(v) +
      order(v).map(function (T) { return groupHtml(v, T); }).join('') + '</div>';
  }

  function groupMeta(v, T) {
    if (v.o.meta) return v.o.meta(T);
    var who = global.ReturnUI ? ReturnUI.testerMeta(v.sess.code, T.name, '', detectTime(v.sess)) + '<span class="ctv-sep">|</span>' : '';
    return who + '已完成 ' + doneCount(v, T) + ' / ' + T.rows.length;
  }
  function groupHtml(v, T) {
    var sess = v.sess, d = v.o.diff ? v.o.diff(T) : null, recs = returnsOf(sess, T);
    var isDemo = demoTest(sess) === T;
    var h = '<section class="test-group ctv-group" id="' + v.id + '-g' + T.index + '" data-test="' + esc(T.key) + '"' +
      (isDemo ? ' data-ctv-demo="1"' : '') + '>';
    h += '<div class="test-group-header"><div class="group-title">' +
      (v.edit ? '<span class="sample-tag">' + esc(sess.name) + '</span><span class="divider">/</span>' : '') +
      '<span>' + esc(T.name) + '</span></div>' +
      '<div class="' + (v.edit ? 'group-meta' : 'group-tester') + '" data-ctv-meta>' + groupMeta(v, T) + '</div></div>';
    if (d && global.ReturnUI) h += ReturnUI.diffStripHtml(d.strip) || '';
    h += '<div class="ctv-body">';
    T.tables.forEach(function (tb) { h += tableHtml(v, T, tb, recs, d); });
    h += '</div>';
    if (v.o.footer) h += v.o.footer(T);
    return h + '</section>';
  }

  function sortRank(P) { var n = parseFloat(P.cfg.sort); return isNaN(n) ? Infinity : n; }
  function presetHtml(v, tb) {
    var list = tb.preset.filter(function (P) { return P.cfg.show; }).slice()
      .sort(function (a, b) { return (sortRank(a) - sortRank(b)) || 0; });
    if (!list.length) return '';
    return '<div class="ctv-preset" data-ctv-live data-annotate="cable-preset"><em>预设值</em>' + list.map(function (P) {
      var vals = [];
      tb.rows.forEach(function (r) { var c = v.sess.cell(P, r); if (!vals.some(function (x) { return x.text === c.text; })) vals.push(c); });
      var shown = vals.length > 1 ? esc(vals.map(function (c) { return c.text || '—'; }).join(' / ')) : valueHtml(vals[0]);
      return '<span class="ctv-chip"' + (P.cfg.remark ? ' title="' + esc(P.cfg.remark) + '"' : '') + '>' + esc(plainLabel(P)) + '：<b>' + shown + '</b></span>';
    }).join('') + '</div>';
  }

  function ruleLink(v, T, jk, j) {
    if (!v.sess.configured(j)) return '';
    return '<button type="button" class="ctv-link" data-ctv-act="rule"' + attrs(v, T) + ' data-j="' + esc(jk) + '"><i class="fa fa-eye"></i> 判定规则</button>';
  }
  function diffOf(v, d, id, level, row) { return d ? d.byKey[id + '|' + v.sess.scopeOf(level, row)] || null : null; }
  function diffAttrs(f) {
    if (!f) return { cls: '', attr: '' };
    var mark = f.kind === 'conclusion' ? 'conclusion' : f.change;
    return { cls: mark === 'conclusion' ? 'ctv-diff-concl' : ReturnUI.diffTdClass(f.change), attr: ' data-diff-change="' + esc(mark) + '"' };
  }

  /** 每个标称值参数一列；整张表都不适用的参数不出列 */
  function nomCols(sess, tb) {
    return tb.nominal.filter(function (P) {
      return tb.rows.some(function (r) { return !sess.cell(P, r).na; });
    });
  }
  function nomHtml(c) {
    return c.na ? '<span class="ctv-muted" title="当前条件下不适用">/</span>' : valueHtml(c);
  }
  function nomSpans(sess, tb, P) {
    var sig = tb.rows.map(function (r) { var c = sess.cell(P, r); return nomHtml(c); });
    function uniform(level) {
      var m = {};
      return tb.rows.every(function (r, i) {
        var k = sess.scopeOf(level, r);
        if (m[k] == null) m[k] = sig[i];
        return m[k] === sig[i];
      });
    }
    var level = uniform('sample') ? 'sample' : uniform('core') ? 'core' : 'row';
    return spans(tb.rows, function (r) { return sess.scopeOf(level, r); });
  }

  function inputHtml(P, val, extra) {
    var t = typeOf(P), a = ' aria-label="' + esc(plainLabel(P)) + '" ' + extra;
    if (t === '下拉选项') {
      var opts = (P.cfg.options || []).slice();
      if (val && opts.indexOf(val) < 0) opts.push(val);
      return '<select class="ctv-in ctv-sel"' + a + '>' + (val ? '' : '<option value="">请选择</option>') +
        opts.map(function (o) { return '<option' + (o === val ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>';
    }
    var ph = P.times > 1 ? new Array(P.times + 1).join('1|').slice(0, -1) : '请输入';
    return '<input type="text" autocomplete="off" class="ctv-in" value="' + esc(val) + '" placeholder="' + ph + '"' +
      (t === '数值' ? ' inputmode="decimal"' : '') + (P.times > 1 ? ' title="共 ' + P.times + ' 次测量，用 | 分隔"' : '') + a + ' />';
  }
  function checkInput(P, val) {
    val = String(val == null ? '' : val).trim();
    if (typeOf(P) !== '数值' || !val) return { value: val, err: '' };
    var parts = val.split(/[|｜,，、\s]+/).filter(Boolean);
    for (var i = 0; i < parts.length; i++) if (!isNum(parts[i])) return { value: val, err: '「' + parts[i] + '」不是数值' };
    if (parts.length > P.times) return { value: val, err: P.times > 1 ? '最多录入 ' + P.times + ' 个值' : '只能录入 1 个值' };
    return { value: parts.join('|'), err: '', short: parts.length < P.times ? '还需录入 ' + (P.times - parts.length) + ' 个值' : '' };
  }

  function judgeInner(v, T, jk, j, row, f) {
    var r = v.sess.judge(T, jk, row);
    if (f) return '<span class="ctv-jdiff is-' + tone(r.value) + '">' + ReturnUI.diffCellHtml(f) + (tone(r.value) === 'fail' && r.why ? whyIcon(r.why) : '') + '</span>';
    if (v.edit && j && j.method === '人工判定') {
      var a = ' data-ctv-judge="' + esc(jk) + '"' + attrs(v, T, row) + ' aria-label="' + esc(j.param || '结论') + '"';
      if (j.paramType === '文本') return '<input type="text" class="ctv-in" style="--w:120px" value="' + esc(r.value) + '" placeholder="请输入"' + a + ' />';
      return '<select class="ctv-in ctv-sel is-' + tone(r.value) + '"' + a + '>' + (r.value ? '' : '<option value="">待判定</option>') +
        (j.options || []).map(function (o) { return '<option' + (o === r.value ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>';
    }
    return conclHtml(r);
  }

  function tableHtml(v, T, tb, recs, d) {
    var sess = v.sess, o = v.o;
    var M = visible(tb.measured), C = visible(tb.computed), hasN = tb.nominal.length > 0, N = nomCols(sess, tb), seg = T.segs > 1;
    var jl = sess.judgeLevel(T, tb.judge), hasJ = sess.configured(tb.judge);
    var h = '<div class="ctv-sub" data-sub="' + esc(tb.sub) + '">';
    if (tb.sub) h += '<h4 class="ctv-sub-t">试验子项：' + esc(tb.sub) + '</h4>';
    h += presetHtml(v, tb);
    if (!M.length && !C.length && !hasN && !hasJ) return h + '<div class="ctv-empty">该试验项尚未配置实测值、计算值或判定规则。</div></div>';

    var two = ' rowspan="2"';
    var pOps = !!(o.phaseOps && T.hasPhase && o.hasPhaseOps(T, tb.rows));
    var sOps = !!(o.sampleOps && o.hasSampleOps(T));
    var opCols = 1 + (pOps ? 1 : 0) + (sOps ? 1 : 0);
    /* 操作列分栏时，记下本栏右侧还有几栏，供冻结定位 */
    function opCls(k) { return 'ctv-op' + (k ? ' ctv-op-k' + k : ''); }
    h += '<div class="ctv-scroll"><table class="ctv-table ' + (o.tableClass || '') + (opCols > 1 ? ' has-op-cols' : '') + '" data-noms="' +
      N.map(function (P) { return tb.nominal.indexOf(P); }).join(',') + '"><thead><tr>' +
      '<th' + two + '>样品编号</th><th' + two + '>试样编号</th>' + (T.hasPhase ? '<th' + two + '>相别</th>' : '') + (seg ? '<th' + two + '>样段</th>' : '') +
      (N.length ? '<th class="ctv-g-n" colspan="' + N.length + '">标称值</th>' : '') +
      (M.length ? '<th class="ctv-g-m" colspan="' + M.length + '">实测值</th>' : '') +
      (C.length ? '<th class="ctv-g-c" colspan="' + C.length + '"><span data-annotate="cable-calc">计算值</span></th>' : '') +
      '<th class="ctv-g-j ctv-pin-j">结果判定' + (hasJ ? '<span class="ctv-hsym">（' + esc(tb.judge.method || '系统判定') + '）</span>' : '') + '</th>' +
      '<th class="ctv-pin-s"' + two + '>状态</th>' +
      (opCols > 1 ? '<th class="ctv-pin-o" colspan="' + opCols + '">操作</th>' : '<th class="ctv-op"' + two + '>操作</th>') + '</tr><tr>' +
      N.map(function (P) { return '<th class="ctv-g-n">' + headLabel(P, sess.calcInfo(P) ? calcIcon(v, T, P) : '') + '</th>'; }).join('') +
      M.map(function (P) {
        return '<th class="ctv-g-m">' + headLabel(P) +
          (P.times > 1 ? '<span class="ctv-times">测 ' + P.times + ' 次</span>' : '') + '</th>';
      }).join('') +
      C.map(function (P) {
        return '<th class="ctv-g-c">' + headLabel(P, calcIcon(v, T, P)) + '</th>';
      }).join('') +
      '<th class="ctv-pin-j">' + esc(judgeCol(tb)) + (hasJ ? '<div>' + ruleLink(v, T, tb.judgeKey, tb.judge) + '</div>' : '') + '</th>' +
      (opCols > 1 ? '<th class="' + opCls(opCols - 1) + '">本行</th>' : '') +
      (pOps ? '<th class="' + opCls(sOps ? 1 : 0) + ' ctv-op-p">整相</th>' : '') +
      (sOps ? '<th class="ctv-op ctv-op-s">整样</th>' : '') + '</tr></thead><tbody>';

    var sS = spans(tb.rows, function (r) { return r.si; });
    var sP = spans(tb.rows, function (r) { return sess.scopeOf('core', r); });
    var sG = spans(tb.rows, function (r) { return sess.scopeOf('seg', r); });
    var sC = C.map(function (P) { return spans(tb.rows, function (r) { return sess.scopeOf(P.level, r); }); });
    var sN = N.map(function (P) { return nomSpans(sess, tb, P); });
    var sJ = spans(tb.rows, function (r) { return sess.scopeOf(jl, r); });

    tb.rows.forEach(function (row, i) {
      var rec = returnOf(recs, row), hit = v.edit && !!rec;
      h += '<tr data-specimen="' + esc(row.specimen) + '" data-sample-no="' + esc(row.sampleNo) + '" data-phase="' + esc(row.phase) + '"' +
        (hit ? ' class="ret-row" data-annotate="ret-row"' : '') + '>';
      if (sS[i]) h += '<td class="ctv-fixed"' + rs(sS[i]) + '>' + esc(row.sampleNo) + '</td>';
      h += '<td class="ctv-spec-no">' + esc(row.specimen) + '</td>';
      if (T.hasPhase && sP[i]) {
        var ring = ringOf(recs, row);
        if (o.phaseCell) {
          var pc = o.phaseCell(T, row, phaseChip(row.phase, ring), jl === 'core' ? diffOf(v, d, 'J:' + tb.judgeKey, jl, row) : null);
          h += '<td class="ctv-fixed"' + rs(sP[i]) + (pc.attr || '') + '>' + pc.html + '</td>';
        } else h += '<td class="ctv-fixed"' + rs(sP[i]) + '>' + phaseChip(row.phase, ring) + '</td>';
      }
      if (seg && sG[i]) h += '<td class="ctv-fixed"' + rs(sG[i]) + '>' + (row.gi + 1) + '</td>';
      N.forEach(function (P, k) {
        if (sN[k][i]) h += '<td class="ctv-n" data-nom="' + esc(P.name) + '"' + rs(sN[k][i]) + '>' + nomHtml(sess.cell(P, row)) + '</td>';
      });
      M.forEach(function (P) {
        /* 表内实测值（含下拉类型）只展示值，统一在编辑弹窗录入 */
        var c = sess.cell(P, row);
        var f = diffOf(v, d, P.id, P.level, row), da = diffAttrs(f), shown = f ? ReturnUI.diffCellHtml(f) : valueHtml(c);
        var short = v.edit && !c.muted && c.v != null ? checkInput(P, sess.input(P, row)).short : '';
        if (short) shown = '<span class="ctv-short" title="' + esc(short) + '">' + shown + '</span>';
        h += '<td class="ctv-m ' + da.cls + '" data-col="' + esc(P.name) + '"' + da.attr + '>' + shown + '</td>';
      });
      C.forEach(function (P, k) {
        if (!sC[k][i]) return;
        var f = diffOf(v, d, P.id, P.level, row), da = diffAttrs(f);
        h += '<td class="ctv-c ' + da.cls + '" data-col="' + esc(P.name) + '"' + rs(sC[k][i]) + da.attr + '>' +
          (f ? ReturnUI.diffCellHtml(f) : valueHtml(sess.cell(P, row))) + '</td>';
      });
      if (sJ[i]) {
        var jf = diffOf(v, d, 'J:' + tb.judgeKey, jl, row), ja = diffAttrs(jf);
        h += '<td class="ctv-j ctv-pin-j ' + ja.cls + '"' + rs(sJ[i]) + ja.attr + '>' + judgeInner(v, T, tb.judgeKey, tb.judge, row, jf) + '</td>';
      }
      var st = o.status ? o.status(T, row, rec)
        : hit ? statusTag('已退回', global.ReturnUI ? ReturnUI.warnIcon(rec.reason, rec) : '')
          : statusTag(sess.rowDone(row) ? '已完成' : '检测中');
      h += '<td class="ctv-st ctv-pin-s">' + st + '</td>';
      h += '<td class="' + opCls(opCols - 1) + '">' + (o.ops ? o.ops(T, row) : editOps(v, T, row)) + '</td>' +
        (pOps && sP[i] ? '<td class="' + opCls(sOps ? 1 : 0) + ' ctv-op-p"' + rs(sP[i]) + '>' + o.phaseOps(T, row) + '</td>' : '') +
        (sOps && sS[i] ? '<td class="ctv-op ctv-op-s"' + rs(sS[i]) + '>' + o.sampleOps(T, row) + '</td>' : '') + '</tr>';
    });
    return h + '</tbody></table></div></div>';
  }

  function peers(v, row) {
    var T = row.table.test, lv = T.hasPhase ? 'core' : 'sample', k = v.sess.scopeOf(lv, row);
    return row.table.rows.filter(function (r) { return r !== row && v.sess.scopeOf(lv, r) === k; });
  }
  function editOps(v, T, row) {
    var a = attrs(v, T, row), n = peers(v, row).length;
    var tip = '复制到' + (T.hasPhase ? '同相' : '同样品') + '其它试样';
    return '<button type="button" class="op-btn" title="编辑" aria-label="编辑 ' + esc(row.specimen) + '" data-ctv-act="edit"' + a + '><i class="fa fa-pencil"></i></button>' +
      (n ? '<button type="button" class="op-btn" title="' + tip + '" aria-label="' + tip + '" data-ctv-act="copy"' + a + '><i class="fa fa-files-o"></i></button>' : '');
  }

  /* 右侧结论、状态、操作三列冻结，按实际列宽定位 */
  function pin(scope) {
    Array.prototype.forEach.call((scope || doc).querySelectorAll('.ctv-root table.ctv-table'), function (t) {
      var os = t.querySelectorAll('th.ctv-op'), s = t.querySelector('th.ctv-pin-s');
      if (!os.length || !s || !os[0].offsetWidth) return;
      var ow = 0;
      for (var k = 0; k < os.length; k++) {
        if (k) t.style.setProperty('--off-o' + k, ow + 'px');
        ow += os[os.length - 1 - k].getBoundingClientRect().width;
      }
      t.style.setProperty('--off-s', ow + 'px');
      t.style.setProperty('--off-j', (ow + s.getBoundingClientRect().width) + 'px');
    });
  }
  function pinSoon() { setTimeout(function () { pin(); }, 0); }

  /* ── 就地刷新：保留正在输入的控件和横向滚动位置 ────────── */
  function shape(tbody) {
    return Array.prototype.map.call(tbody.rows, function (tr) {
      return Array.prototype.map.call(tr.cells, function (td) { return td.rowSpan; }).join(',');
    }).join(';');
  }
  function refresh(v) {
    var root = doc.querySelector('[data-ctv-root="' + v.id + '"]');
    if (!root) return;
    var tmp = doc.createElement('div');
    tmp.innerHTML = bodyHtml(v);
    var next = tmp.firstChild;
    var a = root.querySelector('.ctv-nav'), b = next.querySelector('.ctv-nav');
    if (a && b) a.innerHTML = b.innerHTML;
    var act = doc.activeElement;
    Array.prototype.forEach.call(root.querySelectorAll('.ctv-group'), function (g, gi) {
      var ng = next.querySelectorAll('.ctv-group')[gi];
      g.querySelector('[data-ctv-meta]').innerHTML = ng.querySelector('[data-ctv-meta]').innerHTML;
      var lives = g.querySelectorAll('[data-ctv-live]'), nl = ng.querySelectorAll('[data-ctv-live]');
      Array.prototype.forEach.call(lives, function (el, i) {
        if (nl[i] && !(act && el.contains(act) && act.tagName === 'INPUT')) el.innerHTML = nl[i].innerHTML;
      });
      var bodies = g.querySelectorAll('tbody'), nb = ng.querySelectorAll('tbody');
      Array.prototype.forEach.call(bodies, function (body, bi) {
        var nbody = nb[bi], t = body.parentNode, nt = nbody.parentNode;
        /* 适用的标称值列变了，表头跟着换 */
        if (t.getAttribute('data-noms') !== nt.getAttribute('data-noms')) {
          if (tipIcon && t.contains(tipIcon)) hideTip();
          t.setAttribute('data-noms', nt.getAttribute('data-noms'));
          t.tHead.innerHTML = nt.tHead.innerHTML;
          body.innerHTML = nbody.innerHTML;
          return;
        }
        if (shape(body) !== shape(nbody)) { body.innerHTML = nbody.innerHTML; return; }
        Array.prototype.forEach.call(body.rows, function (tr, ri) {
          var ntr = nbody.rows[ri];
          Array.prototype.forEach.call(tr.cells, function (td, ci) {
            var ntd = ntr.cells[ci];
            if (td.classList.contains('ctv-op') || td.classList.contains('ctv-fixed')) return;
            if (act && td.contains(act) && act.tagName === 'INPUT') return;
            if (td.innerHTML !== ntd.innerHTML) td.innerHTML = ntd.innerHTML;
          });
        });
      });
    });
    pin(root);
  }
  function commit(v) {
    v.sess.save();
    refresh(v);
    if (v.o.onChange) v.o.onChange(v);
  }

  /* ── 弹窗 ─────────────────────────────────────────────── */
  var modal = null;
  function closeModal() {
    if (!modal) return;
    var back = modal.back;
    hideTip();
    modal.el.remove();
    modal = null;
    if (back && doc.contains(back)) back.focus();
  }
  function openModal(title, body, foot, onOk) {
    var back = doc.activeElement;
    closeModal();
    hideTip();
    var el = doc.createElement('div');
    el.className = 'ctv-mask';
    el.innerHTML = '<div class="ctv-dlg" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="ctv-dlg-h"><h3>' + esc(title) + '</h3><button type="button" data-ctv-close aria-label="关闭"><i class="fa fa-times"></i></button></div>' +
      '<div class="ctv-dlg-b">' + body + '</div><div class="ctv-dlg-f">' + foot + '</div></div>';
    doc.body.appendChild(el);
    modal = { el: el, back: back };
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.closest('[data-ctv-close]')) { closeModal(); return; }
      if (e.target.closest('[data-ctv-ok]') && onOk && onOk(el) !== false) closeModal();
    });
    var first = el.querySelector('.ctv-dlg-b input, .ctv-dlg-b select') || el.querySelector('.ctv-dlg-f button');
    if (first) first.focus();
    return el;
  }
  function openRule(v, T, jk) {
    var d = v.sess.describe(T.cfg.judges[jk]);
    var body = '<div class="ctv-rule-meta">' + d.meta.map(function (m) { return '<span>' + esc(m[0]) + '：<b>' + esc(m[1]) + '</b></span>'; }).join('') + '</div>' +
      '<h5>判定条件</h5><ol class="ctv-rule">' + d.conds.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ol>' +
      (d.concls.length ? '<h5>结论</h5><ul class="ctv-rule">' + d.concls.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' : '');
    var name = jk === '__self__' ? T.name : T.name + ' / ' + jk;
    openModal('判定规则 · ' + name, body, '<button type="button" class="ctv-btn is-main" data-ctv-close>关闭</button>');
  }
  function openEdit(v, T, row) {
    var sess = v.sess, tb = row.table, M = visible(tb.measured);
    function draft(el) {
      return Array.prototype.map.call(el.querySelectorAll('[data-f]'), function (x) {
        var P = tb.measured[Number(x.getAttribute('data-f'))];
        return { P: P, row: row, el: x, chk: checkInput(P, x.value), value: checkInput(P, x.value).value };
      });
    }
    function preview(el) {
      var list = draft(el);
      sess.withInputs(list, function () {
        list.forEach(function (x) {
          var c = sess.cell(x.P, row), box = x.el.closest('.ctv-f');
          box.classList.toggle('is-off', !!c.muted);
          box.querySelector('.ctv-f-err').textContent = c.muted ? '' : (x.chk.err || x.chk.short || '');
        });
        var C = visible(tb.computed);
        if (tipIcon && el.contains(tipIcon)) hideTip();
        el.querySelector('.ctv-prev').innerHTML = C.map(function (P) {
          return '<div><span>' + esc(plainLabel(P)) + calcIcon(v, T, P) + '</span><b>' + valueHtml(sess.cell(P, row)) + '</b></div>';
        }).join('') + '<div><span>' + esc(judgeCol(tb)) + '</span><b>' + conclHtml(sess.judge(T, tb.judgeKey, row)) + '</b></div>';
      });
    }
    var body = '<div class="ctv-rule-meta"><span>样品编号：<b>' + esc(row.sampleNo) + '</b></span><span>试样编号：<b>' + esc(row.specimen) + '</b></span>' +
      (row.phase ? '<span>相别：' + phaseChip(row.phase) + '</span>' : '') + '</div>' +
      '<h5>实测值</h5><div class="ctv-form">' + (M.length ? M.map(function (P) {
        return '<label class="ctv-f"><span>' + (P.cfg.required !== false ? '<i class="ctv-star">*</i>' : '') + esc(plainLabel(P)) +
          (P.times > 1 ? '<small>（' + P.times + ' 次，用 | 分隔）</small>' : '') + '</span>' +
          inputHtml(P, sess.input(P, row), 'data-f="' + tb.measured.indexOf(P) + '"') + '<small class="ctv-f-err"></small></label>';
      }).join('') : '<span class="ctv-muted">无可录入的实测值</span>') + '</div><h5>计算与判定</h5><div class="ctv-prev"></div>';
    var el = openModal('编辑 · ' + T.name + (tb.sub ? ' / ' + tb.sub : ''), body,
      '<button type="button" class="ctv-btn" data-ctv-close>取消</button><button type="button" class="ctv-btn is-main" data-ctv-ok>保存</button>',
      function (m) {
        var list = draft(m).filter(function (x) { return !x.el.closest('.ctv-f').classList.contains('is-off'); });
        var bad = list.filter(function (x) { return x.chk.err; })[0];
        if (bad) { bad.el.focus(); return false; }
        list.forEach(function (x) { if (x.value !== String(sess.input(x.P, row))) sess.setInput(x.P, row, x.value); });
        commit(v);
      });
    el.addEventListener('input', function () { preview(el); });
    el.addEventListener('change', function () { preview(el); });
    preview(el);
  }
  function openCopy(v, T, row) {
    var list = peers(v, row);
    openModal('复制实测值', '<p>将试样 <b>' + esc(row.specimen) + '</b> 的实测值复制到' + (T.hasPhase ? '同相' : '同样品') + '其它 ' + list.length +
      ' 个试样（' + esc(list.map(function (r) { return r.specimen; }).join('、')) + '），原有数据会被覆盖。</p>',
    '<button type="button" class="ctv-btn" data-ctv-close>取消</button><button type="button" class="ctv-btn is-main" data-ctv-ok>确认复制</button>',
    function () {
      visible(row.table.measured).forEach(function (P) {
        var val = v.sess.input(P, row);
        list.forEach(function (r) { v.sess.setInput(P, r, val); });
      });
      commit(v);
    });
  }

  var toastTimer = 0;
  function toast(msg) {
    var old = doc.querySelector('.ctv-toast');
    if (old) old.remove();
    var el = doc.createElement('div');
    el.className = 'ctv-toast';
    el.setAttribute('role', 'status');
    el.innerHTML = '<i class="fa fa-check-circle"></i> ' + esc(msg);
    doc.body.appendChild(el);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.remove(); }, 3000);
  }
  function nowText() {
    var d = new Date();
    function p(n) { return n < 10 ? '0' + n : String(n); }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function openSync(v) {
    var sess = v.sess, plan = sess.syncPlan(), cells = 0, changes = [];
    plan.forEach(function (g) { cells += g.cells; changes = changes.concat(g.changes); });
    function names(list) { return esc(list.map(function (P) { return P.name; }).join('、')); }
    var body = '<p>从数采系统拉取该样品的试验数据。各试验项「采集配置」中开启「是否覆盖LIMS参数」的实测值会被回传数据覆盖，其余参数保留当前值；同步后计算值和结论自动重算。</p>' +
      '<div class="ctv-rule-meta ctv-sync-meta"><span>样品：<b>' + esc(sess.mark || sess.name) + '</b></span><span>最近同步：<b>' + esc(sess.syncedAt || '尚未同步') + '</b></span></div>' +
      '<table class="ctv-table ctv-sync"><thead><tr><th>试验项</th><th>同步参数</th><th>保留当前值</th><th>待更新</th></tr></thead><tbody>' +
      plan.map(function (g) {
        var keep = g.kept.concat(g.missing);
        return '<tr><td>' + esc(g.T.name) + '</td><td title="' + names(g.synced) + '">' + g.synced.length + ' 项</td>' +
          '<td' + (keep.length ? ' title="' + names(keep) + '"' : '') + '>' + (keep.length ? keep.length + ' 项' : '<span class="ctv-muted">—</span>') + '</td>' +
          '<td>' + (g.changes.length ? '<b class="ctv-sync-n">' + g.changes.length + ' 处</b>' : '<span class="ctv-muted">' + (g.cells ? '已一致' : '—') + '</span>') + '</td></tr>';
      }).join('') + '</tbody></table>';
    if (!cells) body += '<p class="ctv-sync-note">没有可同步的实测值，请检查各试验项的采集配置。</p>';
    else if (!changes.length) body += '<p class="ctv-sync-note">当前 ' + cells + ' 处实测值与数采系统回传数据一致。</p>';
    else {
      body += '<h5>待更新 ' + changes.length + ' 处</h5><table class="ctv-table ctv-sync"><thead><tr><th>试验项</th><th>试样编号</th><th>参数</th><th>当前值</th><th>同步后</th></tr></thead><tbody>' +
        changes.slice(0, 50).map(function (x) {
          return '<tr><td>' + esc(x.g.T.name) + '</td><td>' + esc(x.row.specimen) + '</td><td>' + esc(plainLabel(x.P)) + '</td>' +
            '<td class="ctv-sync-old">' + esc(x.before || '—') + '</td><td><b>' + esc(x.value) + '</b></td></tr>';
        }).join('') + '</tbody></table>' +
        (changes.length > 50 ? '<p class="ctv-sync-note">仅列出前 50 处，确认后全部更新。</p>' : '');
    }
    if (!cells) { openModal('同步试验数据', body, '<button type="button" class="ctv-btn is-main" data-ctv-close>关闭</button>'); return; }
    openModal('同步试验数据', body,
      '<button type="button" class="ctv-btn" data-ctv-close>取消</button><button type="button" class="ctv-btn is-main" data-ctv-ok>确认同步</button>',
      function () {
        sess.applySync(plan, nowText());
        commit(v);
        var b = doc.querySelector('[data-ctv-act="sync"][data-ctv="' + v.id + '"]');
        if (b) b.title = '同步数采系统回传的试验数据（最近同步：' + sess.syncedAt + '）';
        toast(changes.length ? '同步成功，已更新 ' + changes.length + ' 处实测值' : '同步成功，' + cells + ' 处实测值已是最新');
      });
  }

  /* ── 计算列 / 公式型标称值列头悬停说明 ─────────────────── */
  var tipEl = null, tipIcon = null, tipAt = null;
  function calcTipHtml(P, d) {
    function line(k, val) { return val ? '<span class="ctv-tip-k">' + k + '</span><span>' + esc(val) + '</span>' : ''; }
    var h = '<div class="ctv-tip-t">' + esc(plainLabel(P)) + '<em>' + (d.type === 'stat' ? '汇总统计' : '计算公式') + '</em></div>';
    if (d.type === 'stat') {
      h += '<div class="ctv-tip-f">汇总方式：' + esc(d.kind) + '</div><div class="ctv-tip-g">' +
        line('数据源', d.sources.join('、') || '未选择数据源');
    } else {
      h += '<div class="ctv-tip-f">' + esc(d.formula || '未配置公式') + '</div>' +
        (d.err && d.formula ? '<div class="ctv-tip-e">' + esc(d.err) + '</div>' : '') + '<div class="ctv-tip-g">' +
        d.vars.map(function (x) { return x[0] && x[0] !== x[1] ? line(esc(x[0]), x[1]) : ''; }).join('') +
        line('公式来源', d.source) + line('计算方式', d.perMeasure ? '按每次测量分别计算' : '');
    }
    return h + line('绑定层级', d.bind) + line('修约', d.round) + '</div>';
  }
  function hideTip() { if (tipEl) tipEl.hidden = true; tipIcon = null; }
  function placeTip() {
    var r = tipIcon.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    var x = r.left + r.width / 2, y1 = r.top, y2 = r.bottom, vw = global.innerWidth;
    /* 批注画布带缩放，fixed 定位以画布为原点，需换算回画布坐标 */
    var cv = tipEl.parentNode && tipEl.parentNode.id === 'pa-canvas' ? tipEl.parentNode : null;
    if (cv && cv.offsetWidth) {
      var b = cv.getBoundingClientRect(), k = b.width / cv.offsetWidth || 1;
      x = (x - b.left) / k; y1 = (y1 - b.top) / k; y2 = (y2 - b.top) / k; vw = cv.offsetWidth;
    }
    var left = Math.max(8, Math.min(vw - w - 8, x - w / 2));
    var top = y1 - h - 8;
    if (top < 8) top = y2 + 8;
    tipEl.style.left = Math.round(left) + 'px';
    tipEl.style.top = Math.round(top) + 'px';
  }
  /* 键盘聚焦会带着页面滚动，说明跟着图标走；鼠标移开后收起 */
  function followTip() {
    if (!tipIcon) return;
    var under = tipAt && doc.elementFromPoint(tipAt[0], tipAt[1]);
    if (doc.contains(tipIcon) && (tipAt ? under && tipIcon.contains(under) : doc.activeElement === tipIcon)) placeTip();
    else hideTip();
  }
  function showTip(icon) {
    var c = ctxOf(icon);
    if (!c) return;
    var P = c.T.params[Number(icon.getAttribute('data-ctv-tip'))];
    if (!P) return;
    if (!tipEl) {
      tipEl = doc.createElement('div');
      tipEl.className = 'ctv-tip';
      tipEl.setAttribute('role', 'tooltip');
      (doc.getElementById('pa-canvas') || doc.body).appendChild(tipEl);
    }
    var info = c.v.sess.calcInfo(P);
    if (!info) return;
    tipEl.innerHTML = calcTipHtml(P, info);
    tipEl.hidden = false;
    tipIcon = icon;
    placeTip();
  }
  function tipOf(e) { return e.target && e.target.closest ? e.target.closest('[data-ctv-tip]') : null; }

  /* ── 事件 ─────────────────────────────────────────────── */
  function ctxOf(el) {
    var v = registry[el.getAttribute('data-ctv')];
    if (!v) return null;
    var T = v.sess.tests[Number(el.getAttribute('data-t'))];
    return { v: v, T: T, row: el.hasAttribute('data-r') ? T.rows[Number(el.getAttribute('data-r'))] : null };
  }
  function jump(v, T, smooth) {
    var el = doc.getElementById(v.id + '-g' + T.index);
    if (el) el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  }
  var bound = false;
  function bind() {
    if (bound) return;
    bound = true;
    pinSoon();
    global.addEventListener('load', pinSoon);
    global.addEventListener('resize', pinSoon);
    doc.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('.pa-toggle, .pa-stage-btn, [data-ratio]')) setTimeout(pin, 300); });
    doc.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-ctv-act]');
      if (!b) return;
      var c = ctxOf(b), act = b.getAttribute('data-ctv-act');
      if (!c) return;
      if (act === 'sync') openSync(c.v);
      else if (act === 'jump') jump(c.v, c.T, true);
      else if (act === 'rule') openRule(c.v, c.T, b.getAttribute('data-j'));
      else if (act === 'edit') openEdit(c.v, c.T, c.row);
      else if (act === 'copy') openCopy(c.v, c.T, c.row);
    });
    ['mouseover', 'focusin', 'click'].forEach(function (ev) {
      doc.addEventListener(ev, function (e) {
        var i = tipOf(e);
        if (i) { tipAt = ev === 'focusin' ? null : [e.clientX, e.clientY]; showTip(i); } else if (ev === 'click') hideTip();
      });
    });
    ['mouseout', 'focusout'].forEach(function (ev) {
      doc.addEventListener(ev, function (e) { if (tipOf(e)) hideTip(); });
    });
    doc.addEventListener('scroll', followTip, true);
    doc.addEventListener('change', function (e) {
      var el = e.target;
      if (!el.hasAttribute) return;
      if (el.hasAttribute('data-ctv-judge')) {
        var k = ctxOf(el);
        k.v.sess.setManual(k.T, el.getAttribute('data-ctv-judge'), k.row, el.value);
        commit(k.v);
      }
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') hideTip();
      if (e.key === 'Escape' && modal) { closeModal(); return; }
      if (e.key === 'Enter' && e.target.matches && e.target.matches('input[data-ctv-judge]')) e.target.blur();
    });
  }

  /* ── 试验检测页适配 ───────────────────────────────────── */
  function detectSamples(code, onChange) {
    if (!engine()) return [];
    return engine().cableSamples(code).map(function (o, i) {
      var sess = engine().createSession(o);
      var s = { id: 'cable' + i, name: sess.name, model: sess.modelCode, category: '电网物资', templateKey: 'cable', qty: sess.qty, groups: [] };
      function sync() {
        s.groups = sess.tests.map(function (T) {
          return { key: T.key, title: T.name, columns: ['试样编号', '样品编号', '相别', '状态', '操作'],
            rows: T.rows.map(function (r) { return [r.specimen, r.sampleNo, r.phase, sess.rowDone(r) ? '已完成' : '检测中']; }) };
        });
      }
      sync();
      s.cable = create(sess, { mode: 'edit', tableClass: 'detect-table', onChange: function () { sync(); if (onChange) onChange(); } });
      return s;
    });
  }

  function annotation(tag) {
    var edit = tag === '试验检测';
    return {
      id: 'cable-config-driven', selector: '[data-annotate="cable-head"] .ctv-facts', position: 'top-right',
      title: '电缆试验项按样品数据配置生成', wide: true, tag: tag,
      content: '<strong>需求逻辑：</strong>电缆样品的试验检测、组内审核、数据审核共用「样品数据」里该型号的试验项配置，配置改完刷新本页即生效。<br>' +
        '<strong>展示规则：</strong>规格列取规格参数，样品名称按产品标记规则生成；只展示启用的试验项，每个试验子项一张表。按芯检测展开红黄绿 × 试样数量，整缆只展开一组且不显示相别。' +
        '参数列依次为标称值、实测值、计算值，每个参数单独一列，同类参数的先后跟随样品数据里各页签的顺序。整张表都不适用的标称值不出列，部分试样不适用时显示 /，取值相同的标称值按样品或线芯合并。多次测量用 | 分隔，显示条件为「不显示」的参数不出列，只有开启「试验检测显示」的预设值才放在表上方。计算值和结论按绑定层级合并单元格。<br>' +
        '<strong>交互逻辑：</strong>' + (edit ? '表内实测值（含下拉类型）只以文本展示，点编辑在弹窗中录入或选择；保存后计算值、标称值和结论即时重算；录入不全时状态为检测中。' : '审核页只读，数值与试验检测页一致。') +
        '点「判定规则」查看配置的条件和结论，悬停计算列头的问号查看汇总方式或计算公式；公式型标称值的列头同样显示问号，悬停查看计算公式、符号对应的参数、公式来源和修约，其他类型的标称值不显示问号。<br>' +
        '<strong>同步：</strong>拉取数采系统回传的试验数据。按各试验项「采集配置」的「是否覆盖LIMS参数」决定哪些实测值被覆盖，确认前可预览将更新的值，同步后计算值和结论自动重算。'
    };
  }

  function presetAnnotation(tag) {
    return {
      id: 'cable-preset-show', selector: '[data-annotate="cable-preset"]', position: 'top-left', dynamic: true,
      title: '预设值 · 仅展示开启显示的参数', wide: true, tag: tag,
      content: '<strong>需求逻辑：</strong>试验表上方的「预设值」区域由样品数据 › 试验项 › 试验参数 › 控制参数里的<strong>「试验检测显示」开关</strong>控制：<strong>只有开启该开关的预设值才在这里展示</strong>。关闭的预设值不展示，但仍照常参与计算和判定。<br>' +
        '<strong>展示规则：</strong>预设值区位于试验表上方，有试验子项时放在所属子项的标题下、子表上方。每个预设值显示为「名称 符号(单位)：值」，按配置的「排序」从小到大排列，未填排序的排在最后。同一预设值在表内各行取值不同时，用 / 并列展示。该表没有开启显示的预设值时，整个预设值区不显示。试验检测、组内审核、数据审核三处规则一致。<br>' +
        '<strong>交互逻辑：</strong>预设值只读，不能在本页修改；配置了备注的，悬停可查看备注。依赖实测值或计算值的预设值随录入结果重算。在样品数据中切换开关后，重新打开或刷新本页生效。'
    };
  }

  function calcVisAnnotation(tag) {
    var edit = tag === '试验检测';
    return {
      id: 'cable-calc-visibility', selector: '[data-annotate="cable-calc"]', position: 'right', dynamic: true,
      title: '计算值 · 按显示条件展示', wide: true, tag: tag,
      content: '<strong>需求逻辑：</strong>试验表中的「计算值」列由样品数据 › 试验项 › 试验参数 › 计算参数里的<strong>「显示条件」</strong>控制。<strong>配置为「不显示」的计算参数在这里不展示</strong>。<br>' +
        '<strong>展示规则：</strong>' +
        '· <b>始终显示</b>：单独占一列，展示计算结果。<br>' +
        '· <b>按条件显示</b>：逐行判断配置的下拉实测值是否满足条件，实测值为空时按它的默认值判断。满足时正常计算展示；不满足时该列保留，单元格置灰显示 /，这一格不计算、不参与判定，引用它的公式结果同样显示 /。<br>' +
        '· <b>不显示</b>：<strong>整列不出现</strong>' + (edit ? '，编辑弹窗的「计算与判定」区也不展示' : '') + '。该参数仍在后台照常计算，引用它的公式和判定规则不受影响。<br>' +
        '一张表的计算参数全部为「不显示」时，整个「计算值」分组不出现。试验检测、组内审核、数据审核三处规则一致。<br>' +
        '<strong>交互逻辑：</strong>计算值只读。' + (edit ? '在编辑弹窗中修改作为条件的下拉实测值后，相关计算值随之在结果和 / 之间切换。' : '') + '在样品数据中修改显示条件后，重新打开或刷新本页生效。'
    };
  }

  global.CableTestView = {
    create: create, headHtml: headHtml, detectSamples: detectSamples, snapshot: snapshot, diff: diff,
    stageDemo: stageDemo, demoTest: demoTest, returnsOf: returnsOf, detectTime: detectTime, pin: pin, annotation: annotation, presetAnnotation: presetAnnotation, calcVisAnnotation: calcVisAnnotation
  };
})(window);
