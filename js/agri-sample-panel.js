/**
 * 农产品检测样品数据页：样品身份、判定分类、方法基质、检测套餐、精密度表、限量库。
 * 样品主数据不把方法标准或限量值写进样品树。
 */
(function (global) {
  'use strict';

  var matrixView = '';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function agri() {
    return global.SampleDataStore && SampleDataStore.AGRI ? SampleDataStore.AGRI : null;
  }

  function findById(list, id) {
    for (var i = 0; i < (list || []).length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function ensureStyle() {
    if (document.getElementById('agriSampleStyle')) return;
    var css = document.createElement('style');
    css.id = 'agriSampleStyle';
    css.textContent =
      '#sampleWorkspace.agri-mode > .legacy-sample{display:none!important}' +
      '#agriSampleHost.hidden{display:none!important}' +
      '.agri-note{font-size:12px;color:#64748b;line-height:1.6;margin:0 0 12px}' +
      '.agri-kv{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 16px}' +
      '.agri-kv .k{font-size:12px;color:#64748b;margin-bottom:4px}' +
      '.agri-kv .v{font-size:13px;color:#1e293b;min-height:32px;display:flex;align-items:center;padding:6px 10px;border:1px solid #e2e8f0;border-radius:4px;background:#f8fafc}' +
      '.agri-table{width:100%;border-collapse:collapse;font-size:13px}' +
      '.agri-table th,.agri-table td{border:1px solid #e2e8f0;padding:8px 10px;text-align:left;vertical-align:top}' +
      '.agri-table th{background:#f8fafc;color:#64748b;font-weight:500;white-space:nowrap}' +
      '.agri-table tr.current td{background:#f0fdf4}' +
      '.agri-pills{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}' +
      '.agri-pills button{border:1px solid #cbd5e1;background:#fff;border-radius:999px;padding:4px 12px;font-size:12px;color:#334155;cursor:pointer}' +
      '.agri-pills button.on{border-color:#2563eb;background:#eff6ff;color:#1d4ed8}' +
      '.agri-badge{display:inline-block;padding:1px 8px;border-radius:999px;font-size:12px;background:#fff7ed;color:#c2410c}' +
      '.agri-steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}' +
      '.agri-step-card{border:1px solid #e2e8f0;border-radius:4px;padding:12px;background:#fff}' +
      '.agri-step-card b{display:block;margin-bottom:6px;color:#0f172a}' +
      '.agri-step-card p{margin:0;font-size:12px;color:#475569;line-height:1.6}' +
      '.agri-empty{padding:22px 12px;text-align:center;color:#94a3b8;font-size:13px;border:1px dashed #cbd5e1;border-radius:4px;background:#f8fafc}' +
      '.agri-list{margin:8px 0 0;padding-left:18px;color:#334155;font-size:13px;line-height:1.7}' +
      '@media (max-width:900px){.agri-kv,.agri-steps{grid-template-columns:1fr}}';
    document.head.appendChild(css);
  }

  function kv(label, value) {
    return '<div><div class="k">' + esc(label) + '</div><div class="v">' + esc(value || '—') + '</div></div>';
  }

  function render(sampleId) {
    var host = document.getElementById('agriSampleHost');
    if (!host) return;
    ensureStyle();
    var sample = SampleDataStore.getSample(sampleId);
    var catalog = agri();
    if (!sample || !sample.agri || !catalog) {
      host.innerHTML = '';
      host.classList.add('hidden');
      return;
    }
    host.classList.remove('hidden');

    var pack = findById(catalog.packages, sample.packageId);
    var method = pack ? findById(catalog.methods, pack.methodId) : null;
    var analytes = (pack && pack.analyteIds || []).map(function (id) { return findById(catalog.analytes, id); }).filter(Boolean);
    var analyte = analytes[0] || { id: '', name: '—', unit: '' };
    if (!matrixView) matrixView = sample.methodMatrix || '';

    var matrices = [];
    catalog.precision.forEach(function (row) {
      if (matrices.indexOf(row.matrix) < 0) matrices.push(row.matrix);
    });
    if (matrices.indexOf(matrixView) < 0) matrixView = sample.methodMatrix;

    var precisionRows = catalog.precision.filter(function (row) {
      return row.analyteId === analyte.id && row.matrix === matrixView;
    });
    var lookup = (catalog.limitLookups || []).filter(function (row) {
      return row.analyteId === analyte.id && row.foodName === sample.name;
    })[0];

    var html = '';
    html += '<div class="section-card" data-annotate="agri-identity">' +
      '<div class="section-title">样品身份：</div>' +
      '<p class="agri-note">业务分类树只保存食品本身。方法标准、判定分类和方法基质不写进树节点。</p>' +
      '<div class="agri-kv">' +
        kv('名称', sample.name) +
        kv('样品代码', sample.code) +
        kv('业务分类', sample.category) +
        kv('单位', sample.unit) +
        kv('最大检测周期', (sample.cycle || '—') + ' 月') +
        kv('测定部位', sample.portion) +
      '</div></div>';

    html += '<div class="section-card" data-annotate="agri-judge-class">' +
      '<div class="section-title">判定分类：</div>' +
      '<p class="agri-note">同一食品在不同限量标准里的分类各自保存。查限量时按标准版本取对应分类。</p>' +
      '<div class="overflow-x-auto"><table class="agri-table"><thead><tr>' +
        '<th>限量标准</th><th>版本</th><th>食品类别</th><th>食品名称</th><th>测定部位</th>' +
      '</tr></thead><tbody>' +
      (sample.judgeClasses || []).map(function (row) {
        return '<tr><td>' + esc(row.standard) + '</td><td>' + esc(row.version) + '</td><td>' +
          esc(row.foodClass) + '</td><td>' + esc(row.foodName) + '</td><td>' + esc(row.portion) + '</td></tr>';
      }).join('') +
      '</tbody></table></div></div>';

    html += '<div class="section-card" data-annotate="agri-matrix">' +
      '<div class="section-title">方法基质：</div>' +
      '<p class="agri-note">方法基质用来查定量限和精密度表。它不是样品规格，也不代替限量标准里的食品分类。</p>' +
      '<div class="agri-kv">' +
        kv('当前方法基质', sample.methodMatrix) +
        kv('查表用途', '定量限、重复性限、再现性限') +
        kv('含量水平', '由平均残留量对照表列含量得出') +
      '</div></div>';

    html += '<div class="section-card" data-annotate="agri-package">' +
      '<div class="mb-3 flex items-center justify-between">' +
        '<div class="section-title mb-0">默认检测套餐：</div>' +
        '<button class="btn-primary" type="button" onclick="TID.open(0)">配置方法参数</button>' +
      '</div>' +
      '<div class="agri-kv">' +
        kv('套餐', pack ? pack.name : '未关联') +
        kv('方法', method ? method.standard : '—') +
        kv('平行测定次数', method ? String(method.parallelQty) : '—') +
        kv('演示组分', analyte.name + (analyte.unit ? '（' + analyte.unit + '）' : '')) +
        kv('检测项目', (sample.tests && sample.tests[0] && sample.tests[0].name) || '—') +
        kv('方法名称', method ? method.name : '—') +
      '</div>';
    if (method) {
      html += '<div class="mt-3 overflow-x-auto"><table class="agri-table"><thead><tr><th>控制参数</th><th>符号</th><th>取值</th><th>单位</th></tr></thead><tbody>' +
        method.controls.map(function (c) {
          return '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.symbol) + '</td><td>' + esc(c.value) + '</td><td>' + esc(c.unit) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
      html += '<ul class="agri-list">' + method.formulas.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>';
      html += '<ul class="agri-list">' + method.rules.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>';
    }
    html += '</div>';

    html += '<div class="section-card" data-annotate="agri-precision">' +
      '<div class="section-title">方法精密度表 · ' + esc(analyte.name) + '：</div>' +
      '<p class="agri-note">表列含量是附录表的含量档。运行时用平均残留量夹在相邻两档之间，再按 (r2 − r1) 线性内插。样品页不提供含量水平下拉。</p>' +
      '<div class="agri-pills">' + matrices.map(function (name) {
        return '<button type="button" data-matrix="' + esc(name) + '"' + (name === matrixView ? ' class="on"' : '') + '>' +
          esc(name) + (name === sample.methodMatrix ? ' · 本样品' : '') + '</button>';
      }).join('') + '</div>' +
      '<div class="overflow-x-auto"><table class="agri-table"><thead><tr>' +
        '<th>方法基质</th><th>表列含量 (mg/kg)</th><th>定量限 (mg/kg)</th><th>重复性限 r</th><th>再现性限 R</th>' +
      '</tr></thead><tbody>' +
      precisionRows.map(function (row, i) {
        return '<tr' + (row.matrix === sample.methodMatrix ? ' class="current"' : '') + '><td>' + esc(row.matrix) +
          '</td><td>' + esc(row.content) + '</td><td>' + esc(row.loq) + '</td><td>' + esc(row.r) +
          '</td><td>' + esc(row.R) + '</td></tr>';
      }).join('') +
      '</tbody></table></div></div>';

    html += '<div class="section-card" data-annotate="agri-limit">' +
      '<div class="section-title">限量库：</div>' +
      '<p class="agri-note">限量按「标准版本 × 食品分类 × 组分」单独维护。样品主数据不保存限量值。</p>' +
      '<div class="agri-kv">' +
        kv('标准', lookup ? lookup.standard + '-' + lookup.version : '—') +
        kv('食品', sample.name) +
        kv('组分', analyte.name) +
      '</div>' +
      '<div class="agri-empty" style="margin-top:12px">' +
        '<span class="agri-badge">' + esc(lookup ? lookup.status : '未配置') + '</span>' +
        '<div style="margin-top:8px">' + esc(lookup ? lookup.note : '当前组合尚未录入限量值。') + '</div>' +
      '</div></div>';

    html += '<div class="section-card" data-annotate="agri-order">' +
      '<div class="section-title">判定顺序：</div>' +
      '<div class="agri-steps">' +
        '<div class="agri-step-card"><b>1. 方法有效性</b><p>先看定量限和平行样精密度。两次均未检出时报 ND，并跳过精密度判定。一次检出、一次未检出时进入复检。精密度不合格时重新测定。</p></div>' +
        '<div class="agri-step-card"><b>2. 结果报出</b><p>两次均检出且精密度合格时，报出平均值乘稀释倍数。复检通过后，报出第一次检测数据和复检检测数据的均值。ND 不按 0 参与后续比较。</p></div>' +
        '<div class="agri-step-card"><b>3. 限量比较</b><p>只在结果已经报出、并且限量库已配置时比较。限量未配置时，结论停在方法有效性和结果报出。</p></div>' +
      '</div></div>';

    html += '<div class="section-card" data-annotate="agri-runtime">' +
      '<div class="section-title">运行时引用：</div>' +
      '<p class="agri-note">委托样品固化当时的判定分类、方法版本和方法基质。客户平行测定和批次质控分开记录。</p>' +
      '<div class="overflow-x-auto"><table class="agri-table"><thead><tr><th>记录</th><th>保存内容</th><th>和本样品的关系</th></tr></thead><tbody>' +
        '<tr><td>委托样品</td><td>食品名称、判定分类、方法版本、方法基质、测定部位</td><td>从本页主数据和套餐带出，受理后不再随主数据改动</td></tr>' +
        '<tr><td>平行测定</td><td>同一委托样品的 ' + esc(method ? method.parallelQty : 2) + ' 份测定</td><td>日常比较重复性限 r</td></tr>' +
        '<tr><td>复检测定</td><td>精密度或检出状态触发后的再次测定</td><td>比较再现性限，最终报两次检测数据的均值</td></tr>' +
        '<tr><td>批次质控</td><td>空白、加标等实验室质控样</td><td>与客户平行样分开记录</td></tr>' +
      '</tbody></table></div></div>';

    host.innerHTML = html;
    host.querySelectorAll('[data-matrix]').forEach(function (btn) {
      btn.onclick = function () {
        matrixView = btn.getAttribute('data-matrix');
        render(sampleId);
      };
    });
  }

  function sync(sampleId, on) {
    var host = document.getElementById('agriSampleHost');
    var ws = document.getElementById('sampleWorkspace');
    if (ws) ws.classList.toggle('agri-mode', !!on);
    if (!host) return;
    if (!on) {
      host.classList.add('hidden');
      host.innerHTML = '';
      matrixView = '';
      return;
    }
    render(sampleId);
  }

  global.AgriSamplePanel = { sync: sync, render: render };
})(window);
