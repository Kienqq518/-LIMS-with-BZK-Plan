/**
 * 试验检测 · 芹菜联苯菊酯委托演示
 * SC2026/0420：三个样品分别对应未检出、检出且精密度合格、复检后按两次结果均值报出。
 */
(function (global) {
  'use strict';

  var ENTRUST = 'SC2026/0420';
  var LEVELS = [
    { c: 0.01, r: 0.003, R: 0.0048 },
    { c: 0.1, r: 0.035, R: 0.046 },
    { c: 0.5, r: 0.12, R: 0.29 }
  ];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function residue(rho, mass) {
    return (rho - 0) * 10.0 * 1.0 / (mass * 2.0);
  }
  function bracket(mean) {
    if (mean <= LEVELS[0].c) return { lo: LEVELS[0], hi: LEVELS[0] };
    if (mean >= LEVELS[LEVELS.length - 1].c) {
      var last = LEVELS[LEVELS.length - 1];
      return { lo: last, hi: last };
    }
    for (var i = 0; i < LEVELS.length - 1; i++) {
      if (mean >= LEVELS[i].c && mean <= LEVELS[i + 1].c) return { lo: LEVELS[i], hi: LEVELS[i + 1] };
    }
    return { lo: LEVELS[0], hi: LEVELS[0] };
  }
  function interp(mean, key) {
    var b = bracket(mean);
    if (b.hi.c === b.lo.c) return b.lo[key];
    return b.lo[key] + (b.hi[key] - b.lo[key]) * (mean - b.lo.c) / (b.hi.c - b.lo.c);
  }
  function n4(x) { return Number(x).toFixed(4); }
  function sig2(x) { return Number(x).toPrecision(Math.abs(x) >= 1 ? 3 : 2); }

  function isCeleryEntrust(code) {
    return String(code || '') === ENTRUST;
  }

  function row(id, round, parallel, mass, rho, flag, omega, diff, limit, report, concl) {
    return [
      id, round, parallel, mass, rho, flag,
      omega == null ? '—' : n4(omega),
      diff == null ? '—' : n4(diff),
      limit == null ? '—' : n4(limit),
      report || '',
      concl, '已完成'
    ];
  }

  var COLS = ['试样编号', '测定次序', '平行', '样品质量/g', '试样浓度/(μg/mL)', '检出标记',
    '残留量/(mg/kg)', '绝对差值/(mg/kg)', '本次限值/(mg/kg)', '最终报出值/(mg/kg)', '结论', '状态', '操作'];

  function buildSamples() {
    var w1 = residue(0.092, 10.00);
    var w2 = residue(0.108, 10.01);
    var meanPass = (w1 + w2) / 2;
    var diffPass = Math.abs(w1 - w2);
    var rPass = interp(meanPass, 'r');

    var wr1 = residue(0.096, 10.00);
    var wr2 = residue(0.100, 10.00);
    var recheckMean = (wr1 + wr2) / 2;
    var recheckDiff = Math.abs(wr1 - wr2);
    var rRecheckPar = interp(recheckMean, 'r');
    var firstHit = residue(0.092, 10.00);
    var finalMean = (firstHit + recheckMean) / 2;
    var pairDiff = Math.abs(firstHit - recheckMean);
    var rRecheck = interp(finalMean, 'R');

    return [
      {
        id: 'qc-nd',
        name: '芹菜',
        model: '未检出',
        category: '农产品检测',
        templateKey: 'qincai',
        standard: 'GB 23200.113-2018',
        groups: [{
          key: 'bfz-nd',
          title: '气相色谱-质谱法测定农药残留 · 联苯菊酯',
          tester: '潘哲宁',
          detectTime: '2026-12-24 10:20',
          note: '两次平行均为未检出。报出 ND，跳过精密度判定。',
          columns: COLS,
          rows: [
            row('SC2026/04200101-01', '初检', '1', '10.00', '—', '未检出', null, null, null, 'ND', '未检出'),
            row('SC2026/04200102-01', '初检', '2', '10.01', '—', '未检出', null, null, null, 'ND', '未检出')
          ]
        }]
      },
      {
        id: 'qc-pass',
        name: '芹菜',
        model: '精密度合格',
        category: '农产品检测',
        templateKey: 'qincai',
        standard: 'GB 23200.113-2018',
        groups: [{
          key: 'bfz-pass',
          title: '气相色谱-质谱法测定农药残留 · 联苯菊酯',
          tester: '潘哲宁',
          detectTime: '2026-12-24 10:40',
          note: '两次均检出。绝对差值 ' + n4(diffPass) + ' mg/kg 小于内插重复性限 ' + n4(rPass) +
            ' mg/kg，精密度合格。最终报出两次残留量均值 ' + sig2(meanPass) + ' mg/kg。',
          columns: COLS,
          rows: [
            row('SC2026/04200201-01', '初检', '1', '10.00', '0.092', '检出', w1, diffPass, rPass, sig2(meanPass), '合格'),
            row('SC2026/04200202-01', '初检', '2', '10.01', '0.108', '检出', w2, diffPass, rPass, sig2(meanPass), '合格')
          ]
        }]
      },
      {
        id: 'qc-recheck',
        name: '芹菜',
        model: '复检报均值',
        category: '农产品检测',
        templateKey: 'qincai',
        standard: 'GB 23200.113-2018',
        groups: [
          {
            key: 'bfz-first',
            title: '气相色谱-质谱法测定农药残留 · 联苯菊酯 · 初检',
            tester: '潘哲宁',
            detectTime: '2026-12-24 11:00',
            note: '初检一次检出、一次未检出，进入复检。第一次检测数据取检出平行的残留量 ' + n4(firstHit) + ' mg/kg。',
            columns: COLS,
            rows: [
              row('SC2026/04200301-01', '初检', '1', '10.00', '0.092', '检出', firstHit, null, null, '待复检', '需复检'),
              row('SC2026/04200302-01', '初检', '2', '10.01', '—', '未检出', null, null, null, '待复检', '需复检')
            ]
          },
          {
            key: 'bfz-recheck',
            title: '气相色谱-质谱法测定农药残留 · 联苯菊酯 · 复检',
            tester: '潘哲宁',
            detectTime: '2026-12-24 15:10',
            note: '复检两次均检出。绝对差值 ' + n4(recheckDiff) + ' mg/kg 小于内插重复性限 ' + n4(rRecheckPar) +
              ' mg/kg，复检精密度合格。复检检测数据取两次残留量均值 ' + n4(recheckMean) + ' mg/kg。',
            columns: COLS,
            rows: [
              row('SC2026/04200301-02', '复检', '1', '10.00', '0.096', '检出', wr1, recheckDiff, rRecheckPar, n4(recheckMean), '合格'),
              row('SC2026/04200302-02', '复检', '2', '10.00', '0.100', '检出', wr2, recheckDiff, rRecheckPar, n4(recheckMean), '合格')
            ]
          },
          {
            key: 'bfz-report',
            title: '气相色谱-质谱法测定农药残留 · 联苯菊酯 · 最终报出',
            tester: '潘哲宁',
            detectTime: '2026-12-24 15:10',
            note: '第一次检测数据 ' + n4(firstHit) + ' mg/kg，复检检测数据 ' + n4(recheckMean) +
              ' mg/kg。两次结果的绝对差值 ' + n4(pairDiff) + ' mg/kg 小于再现性限 ' + n4(rRecheck) +
              ' mg/kg。最终报出两次结果的均值 ' + sig2(finalMean) + ' mg/kg。',
            columns: ['项目', '数值', '说明', '绝对差值/(mg/kg)', '本次再现性限/(mg/kg)', '结论', '状态', '操作'],
            rows: [
              ['第一次检测数据', n4(firstHit) + ' mg/kg', '初检检出平行的残留量', n4(pairDiff), n4(rRecheck), '合格', '已完成'],
              ['复检检测数据', n4(recheckMean) + ' mg/kg', '复检两次残留量均值', n4(pairDiff), n4(rRecheck), '合格', '已完成'],
              ['最终报出值', sig2(finalMean) + ' mg/kg', '第一次检测数据和复检检测数据的均值', n4(pairDiff), n4(rRecheck), '合格', '已完成']
            ]
          }
        ]
      }
    ];
  }

  function renderHint(group) {
    if (!group || !group.note) return '';
    return '<div class="mb-2 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] text-emerald-900 leading-relaxed">' +
      '<i class="fa fa-info-circle mr-1"></i>' + esc(group.note) + '</div>';
  }

  global.DetectCeleryDemo = {
    ENTRUST: ENTRUST,
    isCeleryEntrust: isCeleryEntrust,
    buildSamples: buildSamples,
    renderHint: renderHint
  };
})(window);
