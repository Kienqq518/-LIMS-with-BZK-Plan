/**
 * 试验检测 · 导管委托 + 密度测量显示条件交互演示
 * 自包含：不依赖试验项抽屉（TID / TIDPU），契约对齐 TIDM.entryParamState（方案 B）
 */
(function (global) {
  'use strict';

  var COMPARE_KEY = '试样密度与浸渍液密度对比';
  var COMPARE_GT = '试样密度大于浸渍液密度';
  var COMPARE_LT = '试样密度小于浸渍液密度';
  var ENTRUST_CODES = { 'SC2026/0086': 1 };

  var VIS_GT = { visibility: 'when', when: { source: COMPARE_KEY, op: '符合', values: [COMPARE_GT] }, required: true };
  var VIS_LT = { visibility: 'when', when: { source: COMPARE_KEY, op: '符合', values: [COMPARE_LT] }, required: true };

  function normVis(p) {
    if (!p) return p;
    if (p.visibility !== 'when' && p.visibility !== 'always' && p.visibility !== 'never') {
      p.visibility = (p.show === false) ? 'never' : 'always';
    }
    if (p.visibility !== 'when') p.when = null;
    return p;
  }

  function isParamVisible(p, valuesByName) {
    normVis(p);
    if (!p || p.visibility === 'never') return false;
    if (p.visibility !== 'when' || !p.when) return true;
    var src = p.when.source;
    if (!src) return true;
    var cur = '';
    if (valuesByName && valuesByName[src] != null && valuesByName[src] !== '') cur = String(valuesByName[src]);
    else {
      MEASURES.forEach(function (m) {
        if (!cur && m.name === src && m.defVal != null) cur = String(m.defVal);
      });
    }
    var hitVal = (p.when.values || []).indexOf(cur) >= 0;
    return p.when.op === '不符合' ? !hitVal : hitVal;
  }

  /** 与 TIDM.entryParamState 同契约 */
  function entryParamState(p, valuesByName, kind) {
    normVis(p);
    if (p && p.visibility === 'never') {
      return { mode: 'omit', display: '', compute: false, judge: false, muted: false };
    }
    if (!isParamVisible(p, valuesByName)) {
      if (kind === 'c') {
        return { mode: 'muted', display: '/', compute: false, judge: false, muted: true };
      }
      return { mode: 'omit', display: '', compute: false, judge: false, muted: false };
    }
    return { mode: 'active', display: null, compute: true, judge: true, muted: false };
  }

  var MEASURES = [
    { name: '浸渍液类型', key: 'fluid', type: '下拉选项', options: ['水', '乙醇'], defVal: '水', unit: '', visibility: 'always', required: true },
    { name: '浸渍液温度', key: 'temp', type: '下拉选项', options: ['23', '27'], defVal: '23', unit: '℃', visibility: 'always', required: true },
    { name: COMPARE_KEY, key: 'compare', type: '下拉选项', options: [COMPARE_GT, COMPARE_LT], defVal: COMPARE_GT, unit: '', visibility: 'always', required: true },
    { name: '试样空气中质量', key: 'mA', symbol: 'm_S,A', type: '数值', unit: 'g', defVal: '12.3456', visibility: 'always', required: true },
    Object.assign({ name: '试样浸渍液中表观质量', key: 'mL', symbol: 'm_S,IL', type: '数值', unit: 'g', defVal: '2.1000' }, VIS_GT),
    Object.assign({ name: '重锤在浸渍液中的表现质量', key: 'mk', symbol: 'm_K,IL', type: '数值', unit: 'g', defVal: '18.2000' }, VIS_LT),
    Object.assign({ name: '试样加重锤在浸渍液中的表现质量', key: 'msk', symbol: 'm_S+K,IL', type: '数值', unit: 'g', defVal: '19.8000' }, VIS_LT)
  ];

  var CALCS = [
    Object.assign({ name: '试样密度', key: 'rho', symbol: 'ρ_s', unit: 'g/cm³', defVal: '1.452' }, VIS_GT),
    Object.assign({ name: '试样密度（浸渍液密度大）', key: 'rho1', symbol: 'ρs', unit: 'g/cm³', defVal: '1.438' }, VIS_LT),
    Object.assign({ name: '密度平均值', key: 'rhoAvg', unit: 'g/cm³', defVal: '1.451' }, VIS_GT),
    Object.assign({ name: '密度平均值（浸渍液密度大）', key: 'rhoAvg1', unit: 'g/cm³', defVal: '1.437' }, VIS_LT)
  ];

  MEASURES.forEach(normVis);
  CALCS.forEach(normVis);

  /* 浸渍液密度组合映射（对齐 SEED_CTRL 密度测量） */
  var RHO_IL_MAP = {
    '水|23': '0.9975',
    '水|27': '0.9965',
    '乙醇|23': '0.7860',
    '乙醇|27': '0.7831'
  };

  var SAMPLE_INFO = {
    name: '实壁类塑料电缆导管_直管',
    model: 'PVC-C（氯化聚氯乙烯实壁导管）',
    spec: 'SN8、6000mm、70mm、3.5mm'
  };

  function colLabel(p) {
    var s = p.name;
    if (p.symbol) s += ' ' + p.symbol;
    if (p.unit) s += '/' + p.unit;
    return s;
  }

  function fieldLabel(p) {
    var s = p.name;
    if (p.unit) s += ' (' + p.unit + ')';
    else if (p.symbol) s += ' (' + p.symbol + ')';
    return s;
  }

  function resolveRhoIL(row) {
    var fluid = row.fluid || '水';
    var temp = String(row.temp != null ? row.temp : '23');
    return RHO_IL_MAP[fluid + '|' + temp] || '/';
  }

  function valuesFromRow(row) {
    var v = {};
    v[COMPARE_KEY] = row.compare || COMPARE_GT;
    MEASURES.forEach(function (m) {
      if (row[m.key] != null && row[m.key] !== '') v[m.name] = row[m.key];
      else if (m.defVal != null) v[m.name] = m.defVal;
    });
    return v;
  }

  /**
   * 表头取两套分支的列并集（排除 visibility=never），便于同行对比大于/小于；
   * 单元格仍按该行 values + entryParamState：实测 omit 留空，计算 muted 显示「/」。
   */
  function buildDensityColumns() {
    var cols = ['试样编号', '试验设备'];
    var meta = [{ kind: 'fixed', key: 'specimen' }, { kind: 'fixed', key: 'equip' }];
    MEASURES.forEach(function (p) {
      normVis(p);
      if (p.visibility === 'never') return;
      cols.push(colLabel(p));
      meta.push({ kind: 'm', key: p.key, param: p });
    });
    CALCS.forEach(function (p) {
      normVis(p);
      if (p.visibility === 'never') return;
      cols.push(colLabel(p));
      meta.push({ kind: 'c', key: p.key, param: p });
    });
    cols.push('结论', '状态', '操作');
    meta.push({ kind: 'fixed', key: 'concl' }, { kind: 'fixed', key: 'status' }, { kind: 'fixed', key: 'op' });
    return { columns: cols, meta: meta };
  }

  function syncDensityGroupColumns(group) {
    var built = buildDensityColumns();
    group.columns = built.columns;
    group._colMeta = built.meta;
    group._density = true;
  }

  function defaultDensityRows(entrustCode, sampleCode, count) {
    var rows = [];
    for (var i = 1; i <= count; i++) {
      var compare = i === 2 ? COMPARE_LT : COMPARE_GT;
      rows.push({
        specimen: entrustCode + sampleCode + pad(i) + '-03',
        equip: 'YH-04 电子密度天平',
        fluid: '水',
        temp: '23',
        compare: compare,
        mA: i === 2 ? '11.9800' : '12.3456',
        mL: '2.1000',
        mk: '18.2000',
        msk: '19.8000',
        rho: '1.452',
        rho1: '1.438',
        rhoAvg: '1.451',
        rhoAvg1: '1.437',
        concl: '合格',
        failReason: '',
        status: i === count ? '检测中' : '已完成'
      });
    }
    return rows;
  }

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function simpleRows(entrustCode, sampleCode, testSeq, count, extra) {
    var list = [];
    for (var i = 1; i <= count; i++) {
      list.push(Object.assign({
        specimen: entrustCode + sampleCode + pad(i) + '-' + pad(testSeq),
        equip: '设备',
        result: '符合',
        concl: '合格',
        status: '已完成'
      }, extra || {}));
    }
    return list;
  }

  function buildConduitSample(entrustCode) {
    var sampleCode = '01';
    var densityGroup = {
      key: 'density',
      title: '密度测量',
      tester: '潘哲宁',
      detectTime: '2026-12-18 10:20',
      densityRows: defaultDensityRows(entrustCode, sampleCode, 3),
      columns: [],
      rows: [] /* 渲染时走 densityRows */
    };
    syncDensityGroupColumns(densityGroup);

    return {
      id: 'conduit',
      name: '电缆保护管',
      model: 'PVC-C',
      category: 'BHG电缆保护管',
      templateKey: 'conduit',
      qty: 1, /* 委托数量为 1，各试验项按需展开多根试样 */
      groups: [
        {
          key: 'appear',
          title: '颜色外观检查',
          columns: ['试样编号', '试验设备', '外观结论', '结论', '状态', '操作'],
          rows: simpleRows(entrustCode, sampleCode, 1, 3).map(function (r) {
            return [r.specimen, r.equip, '无缺陷', r.concl, r.status];
          })
        },
        {
          key: 'size',
          title: '尺寸检查',
          columns: ['试样编号', '试验设备', '平均内径/mm', '最小壁厚/mm', '结论', '状态', '操作'],
          rows: simpleRows(entrustCode, sampleCode, 2, 3).map(function (r, i) {
            return [r.specimen, r.equip, String(148 + i), '5.2', r.concl, r.status];
          })
        },
        densityGroup,
        {
          key: 'stiffness',
          title: '环刚度',
          columns: ['试样编号', '试验设备', '环刚度/(kN/m²)', '结论', '状态', '操作'],
          rows: simpleRows(entrustCode, sampleCode, 4, 3).map(function (r) {
            return [r.specimen, r.equip, '12.6', r.concl, r.status];
          })
        },
        {
          key: 'flatten',
          title: '30%压扁试验',
          columns: ['试样编号', '试验设备', '试样状态', '结论', '状态', '操作'],
          rows: simpleRows(entrustCode, sampleCode, 5, 3).map(function (r) {
            return [r.specimen, r.equip, '无破裂', r.concl, r.status];
          })
        },
        {
          key: 'impact',
          title: '落锤冲击',
          columns: ['试样编号', '试验设备', '冲击结果', '结论', '状态', '操作'],
          rows: simpleRows(entrustCode, sampleCode, 6, 10).map(function (r, i) {
            return [r.specimen, r.equip, i === 8 ? '破裂' : '未破裂', i === 8 ? '不合格' : '合格', r.status];
          })
        },
        {
          key: 'vicat',
          title: '维卡软化温度',
          columns: ['试样编号', '试验设备', '维卡软化温度/℃', '结论', '状态', '操作'],
          rows: simpleRows(entrustCode, sampleCode, 7, 2).map(function (r) {
            return [r.specimen, r.equip, '96.5', r.concl, r.status];
          })
        }
      ]
    };
  }

  function isConduitEntrust(code) {
    return !!ENTRUST_CODES[code];
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function renderDensityCell(meta, row, sampleName, groupTitle, rowIndex) {
    if (meta.kind === 'fixed') {
      if (meta.key === 'specimen') return esc(row.specimen);
      if (meta.key === 'equip') {
        return '<button type="button" onclick="alert(\'选择设备（原型演示）\')" class="equip-chip">' + esc(row.equip || '设备') + '</button>';
      }
      if (meta.key === 'concl') {
        return row.concl === '合格'
          ? '<span class="concl-pass">合格</span>'
          : '<span class="concl-fail">不合格</span>';
      }
      if (meta.key === 'status') {
        return row.status === '检测中'
          ? '<span class="status-doing">检测中</span>'
          : '<span class="status-done">已完成</span>';
      }
      if (meta.key === 'op') {
        return '<button class="op-btn" title="编辑" onclick="openRowEdit(\'' + esc(sampleName) + '\',\'' + esc(groupTitle) + '\',' + rowIndex + ')"><i class="fa fa-pencil"></i></button>' +
          '<button class="op-btn" title="复制" onclick="alert(\'复制行（原型演示）\')"><i class="fa fa-files-o"></i></button>';
      }
      return '';
    }

    var values = valuesFromRow(row);
    var st = entryParamState(meta.param, values, meta.kind);
    if (st.mode === 'omit') {
      return '<span class="density-omit" title="当前对比分支不录入">—</span>';
    }
    if (st.mode === 'muted') {
      return '<span class="density-muted" title="当前对比分支不计算">/</span>';
    }

    var p = meta.param;
    var val = row[p.key] != null ? row[p.key] : (p.defVal || '');
    if (p.key === 'compare' || p.type === '下拉选项') {
      var opts = (p.options || []).map(function (o) {
        return '<option value="' + esc(o) + '"' + (o === val ? ' selected' : '') + '>' + esc(o) + '</option>';
      }).join('');
      var onchg = p.key === 'compare'
        ? 'DetectConduitDemo.onCompareChange(this,' + rowIndex + ')'
        : 'DetectConduitDemo.onFieldChange(this,\'' + esc(p.key) + '\',' + rowIndex + ')';
      return '<select class="density-select" onchange="' + onchg + '">' + opts + '</select>';
    }
    return '<input class="density-input" value="' + esc(val) + '" onchange="DetectConduitDemo.onFieldChange(this,\'' + esc(p.key) + '\',' + rowIndex + ')" />';
  }

  function findDensityGroup(pageData) {
    var hit = null;
    (pageData.samples || []).forEach(function (s) {
      (s.groups || []).forEach(function (g) {
        if (g._density || g.key === 'density') hit = g;
      });
    });
    return hit;
  }

  function onCompareChange(el, rowIndex) {
    var g = findDensityGroup(global.__detectPageData || {});
    if (!g || !g.densityRows[rowIndex]) return;
    g.densityRows[rowIndex].compare = el.value;
    if (typeof global.renderPanels === 'function') global.renderPanels();
  }

  function onFieldChange(el, key, rowIndex) {
    var g = findDensityGroup(global.__detectPageData || {});
    if (!g || !g.densityRows[rowIndex]) return;
    g.densityRows[rowIndex][key] = el.value;
  }

  function measureControl(p, row, values) {
    var st = entryParamState(p, values, 'm');
    if (st.mode === 'omit') return '';
    var val = row[p.key] != null ? row[p.key] : (p.defVal || '');
    var refreshKeys = { compare: 1, fluid: 1, temp: 1 };
    var reqMark = (p.required !== false && isParamVisible(p, values))
      ? '<span class="dens-req">*</span> '
      : '';
    var html = '<div class="dens-field" data-key="' + esc(p.key) + '">';
    html += '<label class="dens-field-lab">' + reqMark + esc(fieldLabel(p)) + '：</label>';
    if (p.type === '下拉选项') {
      html += '<select class="dens-ctl" data-dens-field="' + esc(p.key) + '"' +
        (refreshKeys[p.key] ? ' onchange="DetectConduitDemo.refreshEditForm(this)"' : '') + '>';
      (p.options || []).forEach(function (o) {
        html += '<option value="' + esc(o) + '"' + (o === val ? ' selected' : '') + '>' + esc(o) + '</option>';
      });
      html += '</select>';
    } else {
      html += '<input class="dens-ctl" data-dens-field="' + esc(p.key) + '" value="' + esc(val) + '" placeholder="请输入数字" />';
    }
    html += '</div>';
    return html;
  }

  /** 对齐真实系统分区：样品信息 / 预设值 / 测量值 / 结论（不展示计算值） */
  function renderDensityEditForm(row) {
    var values = valuesFromRow(row);
    var rhoIL = resolveRhoIL(row);
    var html = '<div class="dens-form">';

    html += '<div class="dens-sec">';
    html += '<div class="dens-sec-lab">样品信息</div>';
    html += '<div class="dens-sec-body dens-sample">';
    html += '<div class="dens-sample-row"><span class="dens-k">样品名称：</span><span class="dens-v">' + esc(SAMPLE_INFO.name) + '</span></div>';
    html += '<div class="dens-sample-row"><span class="dens-k">型号：</span><span class="dens-v">' + esc(SAMPLE_INFO.model) + '</span></div>';
    html += '<div class="dens-sample-row"><span class="dens-k">规格：</span><span class="dens-v">' + esc(SAMPLE_INFO.spec) + '</span></div>';
    html += '<div class="dens-sample-row dens-muted-line"><span class="dens-k">试样编号：</span><span class="dens-v">' + esc(row.specimen || '') + '</span></div>';
    html += '</div></div>';

    html += '<div class="dens-sec">';
    html += '<div class="dens-sec-lab">预设值</div>';
    html += '<div class="dens-sec-body">';
    html += '<div class="dens-field dens-field-wide">';
    html += '<label class="dens-field-lab">浸渍液密度 (g/cm³)：</label>';
    html += '<input class="dens-ctl dens-ctl-ro" value="' + esc(rhoIL) + '" readonly disabled />';
    html += '</div></div></div>';

    html += '<div class="dens-sec">';
    html += '<div class="dens-sec-lab">测量值</div>';
    html += '<div class="dens-sec-body dens-measure-grid">';
    MEASURES.forEach(function (p) { html += measureControl(p, row, values); });
    html += '</div></div>';

    html += '<div class="dens-sec dens-sec-last">';
    html += '<div class="dens-sec-lab">结论</div>';
    html += '<div class="dens-sec-body dens-concl-body">';
    html += '<div class="dens-field dens-field-wide">';
    html += '<label class="dens-field-lab">结论：</label>';
    html += '<select class="dens-ctl" data-dens-field="concl" onchange="DetectConduitDemo.onConclChange(this)">';
    html += '<option value=""' + (!row.concl ? ' selected' : '') + '>请选择</option>';
    html += '<option' + (row.concl === '合格' ? ' selected' : '') + '>合格</option>';
    html += '<option' + (row.concl === '不合格' ? ' selected' : '') + '>不合格</option>';
    html += '</select></div>';
    if (row.concl === '不合格') {
      html += '<div class="dens-field dens-field-wide dens-fail-reason">';
      html += '<label class="dens-field-lab"><span class="dens-req">*</span> 不合格原因：</label>';
      html += '<input class="dens-ctl" data-dens-field="failReason" value="' + esc(row.failReason || '') + '" placeholder="请输入不合格原因" />';
      html += '</div>';
    }
    html += '</div></div>';

    html += '</div>';
    return html;
  }

  function onConclChange(sel) {
    var body = document.getElementById('rowEditBody');
    if (!body) return;
    var wrap = body.querySelector('.dens-concl-body');
    if (!wrap) return;
    var existing = wrap.querySelector('.dens-fail-reason');
    if (sel.value === '不合格') {
      if (!existing) {
        var div = document.createElement('div');
        div.className = 'dens-field dens-field-wide dens-fail-reason';
        div.innerHTML = '<label class="dens-field-lab"><span class="dens-req">*</span> 不合格原因：</label>' +
          '<input class="dens-ctl" data-dens-field="failReason" value="" placeholder="请输入不合格原因" />';
        wrap.appendChild(div);
        div.querySelector('input').focus();
      }
    } else if (existing) {
      existing.parentNode.removeChild(existing);
    }
  }

  function validateEditForm() {
    var body = document.getElementById('rowEditBody');
    if (!body) return true;
    var conclEl = body.querySelector('[data-dens-field="concl"]');
    if (conclEl && conclEl.value === '不合格') {
      var reasonEl = body.querySelector('[data-dens-field="failReason"]');
      var reason = reasonEl ? String(reasonEl.value || '').trim() : '';
      if (!reason) {
        alert('请填写不合格原因');
        if (reasonEl) reasonEl.focus();
        return false;
      }
    }
    return true;
  }

  function refreshEditForm(sel) {
    var body = document.getElementById('rowEditBody');
    if (!body) return;
    var draft = { specimen: '', concl: '' };
    MEASURES.forEach(function (p) { draft[p.key] = p.defVal; });
    CALCS.forEach(function (p) { draft[p.key] = p.defVal; });
    body.querySelectorAll('[data-dens-field]').forEach(function (el) {
      draft[el.getAttribute('data-dens-field')] = el.value;
    });
    if (sel) {
      var fk = sel.getAttribute('data-dens-field');
      if (fk) draft[fk] = sel.value;
    }
    var specEl = body.querySelector('.dens-sample-row.dens-muted-line .dens-v');
    if (specEl) draft.specimen = specEl.textContent;
    body.innerHTML = renderDensityEditForm(draft);
  }

  function applyEditFormToRow(rowIndex) {
    var g = findDensityGroup(global.__detectPageData || {});
    if (!g || !g.densityRows[rowIndex]) return;
    var body = document.getElementById('rowEditBody');
    if (!body) return;
    var row = g.densityRows[rowIndex];
    body.querySelectorAll('[data-dens-field]').forEach(function (el) {
      row[el.getAttribute('data-dens-field')] = el.value;
    });
    if (row.concl !== '不合格') row.failReason = '';
    syncDensityGroupColumns(g);
  }

  global.DetectConduitDemo = {
    ENTRUST_CODES: ENTRUST_CODES,
    isConduitEntrust: isConduitEntrust,
    buildConduitSample: buildConduitSample,
    syncDensityGroupColumns: syncDensityGroupColumns,
    entryParamState: entryParamState,
    renderDensityCell: renderDensityCell,
    renderDensityEditForm: renderDensityEditForm,
    refreshEditForm: refreshEditForm,
    applyEditFormToRow: applyEditFormToRow,
    onCompareChange: onCompareChange,
    onFieldChange: onFieldChange,
    onConclChange: onConclChange,
    validateEditForm: validateEditForm,
    findDensityGroup: findDensityGroup,
    MEASURES: MEASURES,
    CALCS: CALCS,
    COMPARE_KEY: COMPARE_KEY
  };
})(window);
