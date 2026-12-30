/**
 * 试验检测 · 芹菜联苯菊酯委托演示
 * SC2026/0420：覆盖初检与复检的检出组合、精密度和再现性分支。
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
  var REPORT_COLS = ['项目', '数值', '说明', '绝对差值/(mg/kg)', '本次再现性限/(mg/kg)', '结论', '状态', '操作'];

  function pair(rho1, m1, rho2, m2) {
    var w1 = residue(rho1, m1);
    var w2 = residue(rho2, m2);
    var mean = (w1 + w2) / 2;
    var diff = Math.abs(w1 - w2);
    return { w1: w1, w2: w2, mean: mean, diff: diff, r: interp(mean, 'r'), pass: diff < interp(mean, 'r') };
  }

  function sample(id, model, groups) {
    return {
      id: id,
      name: '芹菜',
      model: model,
      category: '农产品检测',
      templateKey: 'qincai',
      qty: 1, /* 每个页签一个样品，表内两行是平行测定 */
      standard: 'GB 23200.113-2018',
      groups: groups
    };
  }

  function group(key, title, time, note, tone, rows, columns) {
    return {
      key: key,
      title: title,
      tester: '潘哲宁',
      detectTime: time,
      note: note,
      tone: tone || 'ok',
      columns: columns || COLS,
      rows: rows
    };
  }

  function mixedFirst(sampleNo, time) {
    var firstHit = residue(0.092, 10.00);
    return {
      firstHit: firstHit,
      group: group(
        'bfz-' + sampleNo + '-first',
        '气相色谱-质谱法测定农药残留 · 联苯菊酯 · 初检',
        time,
        '初检一次检出、一次未检出，进入复检。第一次检测数据取检出平行的残留量 ' + n4(firstHit) + ' mg/kg。未检出不按 0 计算。',
        'warn',
        [
          row('SC2026/0420' + sampleNo + '01-01', '初检', '1', '10.00', '0.092', '检出', firstHit, null, null, '待复检', '需复检'),
          row('SC2026/0420' + sampleNo + '02-01', '初检', '2', '10.01', '—', '未检出', null, null, null, '待复检', '需复检')
        ]
      )
    };
  }

  function buildSamples() {
    var pass = pair(0.092, 10.00, 0.108, 10.01);
    var fail = pair(0.092, 10.00, 0.140, 10.01);
    var recheckOk = pair(0.096, 10.00, 0.100, 10.00);
    var recheckFail = pair(0.096, 10.00, 0.140, 10.00);
    var recheckHigh = pair(0.180, 10.00, 0.184, 10.00);

    var firstHit = residue(0.092, 10.00);
    var finalMean = (firstHit + recheckOk.mean) / 2;
    var pairDiff = Math.abs(firstHit - recheckOk.mean);
    var rPair = interp(finalMean, 'R');

    var highFinal = (firstHit + recheckHigh.mean) / 2;
    var highDiff = Math.abs(firstHit - recheckHigh.mean);
    var highR = interp(highFinal, 'R');

    var recheckMeanCase = mixedFirst('03', '2026-12-24 11:00');
    var recheckNd = mixedFirst('05', '2026-12-24 11:20');
    var recheckMixed = mixedFirst('06', '2026-12-24 11:30');
    var recheckRFail = mixedFirst('07', '2026-12-24 11:40');
    var recheckBig = mixedFirst('08', '2026-12-24 11:50');

    return [
      sample('qc-nd', '未检出', [
        group('bfz-nd', '气相色谱-质谱法测定农药残留 · 联苯菊酯', '2026-12-24 10:20',
          '两次平行均为未检出。报出 ND，跳过精密度判定。', 'ok', [
            row('SC2026/04200101-01', '初检', '1', '10.00', '—', '未检出', null, null, null, 'ND', '未检出'),
            row('SC2026/04200102-01', '初检', '2', '10.01', '—', '未检出', null, null, null, 'ND', '未检出')
          ])
      ]),
      sample('qc-pass', '精密度合格', [
        group('bfz-pass', '气相色谱-质谱法测定农药残留 · 联苯菊酯', '2026-12-24 10:40',
          '两次均检出。绝对差值 ' + n4(pass.diff) + ' mg/kg 小于内插重复性限 ' + n4(pass.r) +
            ' mg/kg，精密度合格。最终报出两次残留量均值 ' + sig2(pass.mean) + ' mg/kg。', 'ok', [
            row('SC2026/04200201-01', '初检', '1', '10.00', '0.092', '检出', pass.w1, pass.diff, pass.r, sig2(pass.mean), '合格'),
            row('SC2026/04200202-01', '初检', '2', '10.01', '0.108', '检出', pass.w2, pass.diff, pass.r, sig2(pass.mean), '合格')
          ])
      ]),
      sample('qc-recheck', '复检报均值', [
        recheckMeanCase.group,
        group('bfz-recheck', '气相色谱-质谱法测定农药残留 · 联苯菊酯 · 复检', '2026-12-24 15:10',
          '复检两次均检出。绝对差值 ' + n4(recheckOk.diff) + ' mg/kg 小于内插重复性限 ' + n4(recheckOk.r) +
            ' mg/kg，复检精密度合格。复检检测数据取两次残留量均值 ' + n4(recheckOk.mean) + ' mg/kg。', 'ok', [
            row('SC2026/04200301-02', '复检', '1', '10.00', '0.096', '检出', recheckOk.w1, recheckOk.diff, recheckOk.r, n4(recheckOk.mean), '合格'),
            row('SC2026/04200302-02', '复检', '2', '10.00', '0.100', '检出', recheckOk.w2, recheckOk.diff, recheckOk.r, n4(recheckOk.mean), '合格')
          ]),
        group('bfz-report', '气相色谱-质谱法测定农药残留 · 联苯菊酯 · 最终报出', '2026-12-24 15:10',
          '第一次检测数据 ' + n4(firstHit) + ' mg/kg，复检检测数据 ' + n4(recheckOk.mean) +
            ' mg/kg。两次结果的绝对差值 ' + n4(pairDiff) + ' mg/kg 小于再现性限 ' + n4(rPair) +
            ' mg/kg。最终报出两次结果的均值 ' + sig2(finalMean) + ' mg/kg。', 'ok', [
            ['第一次检测数据', n4(firstHit) + ' mg/kg', '初检检出平行的残留量', n4(pairDiff), n4(rPair), '合格', '已完成'],
            ['复检检测数据', n4(recheckOk.mean) + ' mg/kg', '复检两次残留量均值', n4(pairDiff), n4(rPair), '合格', '已完成'],
            ['最终报出值', sig2(finalMean) + ' mg/kg', '第一次检测数据和复检检测数据的均值', n4(pairDiff), n4(rPair), '合格', '已完成']
          ], REPORT_COLS)
      ]),
      sample('qc-fail', '精密度不合格', [
        group('bfz-fail', '气相色谱-质谱法测定农药残留 · 联苯菊酯', '2026-12-24 10:50',
          '两次均检出。绝对差值 ' + n4(fail.diff) + ' mg/kg 不小于内插重复性限 ' + n4(fail.r) +
            ' mg/kg，精密度不合格。不报出平均值，需重新测定。', 'bad', [
            row('SC2026/04200401-01', '初检', '1', '10.00', '0.092', '检出', fail.w1, fail.diff, fail.r, '精密度不合格', '需重新测定'),
            row('SC2026/04200402-01', '初检', '2', '10.01', '0.140', '检出', fail.w2, fail.diff, fail.r, '精密度不合格', '需重新测定')
          ])
      ]),
      sample('qc-recheck-nd', '复检未确认', [
        recheckNd.group,
        group('bfz-recheck-nd', '气相色谱-质谱法测定农药残留 · 联苯菊酯 · 复检', '2026-12-24 15:20',
          '复检两次均为未检出。这一对平行样报 ND，并跳过精密度判定。没有复检检测数据，未检出不按 0 与初检检出值取平均。', 'warn', [
            row('SC2026/04200501-02', '复检', '1', '10.00', '—', '未检出', null, null, null, 'ND', '未检出'),
            row('SC2026/04200502-02', '复检', '2', '10.00', '—', '未检出', null, null, null, 'ND', '未检出')
          ]),
        group('bfz-recheck-nd-report', '气相色谱-质谱法测定农药残留 · 联苯菊酯 · 最终报出', '2026-12-24 15:20',
          '初检检出 ' + n4(recheckNd.firstHit) + ' mg/kg，复检两次未检出。初检检出未被复检确认，不能走备注 9 的均值报出。最终报 ND 还是再复检，按作业指导书处理；本页停在复检未确认。', 'warn', [
            ['第一次检测数据', n4(recheckNd.firstHit) + ' mg/kg', '初检检出平行的残留量', '—', '—', '需复检', '已完成'],
            ['复检检测数据', 'ND', '复检两次均未检出，不按 0 计', '—', '—', '未检出', '已完成'],
            ['最终报出值', '复检未确认', '不报均值，也不把 ND 当作 0', '—', '—', '复检未确认', '已完成']
          ], REPORT_COLS)
      ]),
      sample('qc-recheck-mixed', '再次复检', [
        recheckMixed.group,
        group('bfz-recheck-mixed', '气相色谱-质谱法测定农药残留 · 联苯菊酯 · 复检', '2026-12-24 15:30',
          '复检仍是一次检出、一次未检出。这一对结果形不成复检检测数据，不能只拿检出的一侧和初检比较。样品保持待复检，需再次复检。', 'warn', [
            row('SC2026/04200601-02', '复检', '1', '10.00', '0.096', '检出', residue(0.096, 10.00), null, null, '待再次复检', '再次复检'),
            row('SC2026/04200602-02', '复检', '2', '10.00', '—', '未检出', null, null, null, '待再次复检', '再次复检')
          ]),
        group('bfz-recheck-mixed-report', '气相色谱-质谱法测定农药残留 · 联苯菊酯 · 最终报出', '2026-12-24 15:30',
          '复检仍不一致，最终报出值待再次复检。未检出不按 0，也不取单侧检出值作为复检检测数据。', 'warn', [
            ['第一次检测数据', n4(recheckMixed.firstHit) + ' mg/kg', '初检检出平行的残留量', '—', '—', '需复检', '已完成'],
            ['复检检测数据', '待再次复检', '复检一次检出、一次未检出', '—', '—', '再次复检', '已完成'],
            ['最终报出值', '待再次复检', '两次都检出或两次都未检出前不报出', '—', '—', '再次复检', '已完成']
          ], REPORT_COLS)
      ]),
      sample('qc-recheck-rfail', '复检精密度不合格', [
        recheckRFail.group,
        group('bfz-recheck-rfail', '气相色谱-质谱法测定农药残留 · 联苯菊酯 · 复检', '2026-12-24 15:40',
          '复检两次均检出。绝对差值 ' + n4(recheckFail.diff) + ' mg/kg 不小于内插重复性限 ' + n4(recheckFail.r) +
            ' mg/kg，复检精密度不合格。不形成复检检测数据，需重新测定。', 'bad', [
            row('SC2026/04200701-02', '复检', '1', '10.00', '0.096', '检出', recheckFail.w1, recheckFail.diff, recheckFail.r, '精密度不合格', '需重新测定'),
            row('SC2026/04200702-02', '复检', '2', '10.00', '0.140', '检出', recheckFail.w2, recheckFail.diff, recheckFail.r, '精密度不合格', '需重新测定')
          ]),
        group('bfz-recheck-rfail-report', '气相色谱-质谱法测定农药残留 · 联苯菊酯 · 最终报出', '2026-12-24 15:40',
          '复检精密度不合格，不能进入与第一次检测数据的再现性比较，也不报均值。', 'bad', [
            ['第一次检测数据', n4(recheckRFail.firstHit) + ' mg/kg', '初检检出平行的残留量', '—', '—', '需复检', '已完成'],
            ['复检检测数据', '精密度不合格', '复检两次检出，绝对差值不小于重复性限', n4(recheckFail.diff), n4(recheckFail.r), '需重新测定', '已完成'],
            ['最终报出值', '需重新测定', '复检合格前不报出', '—', '—', '需重新测定', '已完成']
          ], REPORT_COLS)
      ]),
      sample('qc-recheck-Rfail', '再现性不合格', [
        recheckBig.group,
        group('bfz-recheck-Rfail', '气相色谱-质谱法测定农药残留 · 联苯菊酯 · 复检', '2026-12-24 15:50',
          '复检两次均检出。绝对差值 ' + n4(recheckHigh.diff) + ' mg/kg 小于内插重复性限 ' + n4(recheckHigh.r) +
            ' mg/kg，复检精密度合格。复检检测数据取两次残留量均值 ' + n4(recheckHigh.mean) + ' mg/kg。', 'ok', [
            row('SC2026/04200801-02', '复检', '1', '10.00', '0.180', '检出', recheckHigh.w1, recheckHigh.diff, recheckHigh.r, n4(recheckHigh.mean), '合格'),
            row('SC2026/04200802-02', '复检', '2', '10.00', '0.184', '检出', recheckHigh.w2, recheckHigh.diff, recheckHigh.r, n4(recheckHigh.mean), '合格')
          ]),
        group('bfz-recheck-Rfail-report', '气相色谱-质谱法测定农药残留 · 联苯菊酯 · 最终报出', '2026-12-24 15:50',
          '第一次检测数据 ' + n4(firstHit) + ' mg/kg，复检检测数据 ' + n4(recheckHigh.mean) +
            ' mg/kg。绝对差值 ' + n4(highDiff) + ' mg/kg 不小于再现性限 ' + n4(highR) +
            ' mg/kg，不符合精密度要求。不报两次结果的均值，需重新测定。', 'bad', [
            ['第一次检测数据', n4(firstHit) + ' mg/kg', '初检检出平行的残留量', n4(highDiff), n4(highR), '需重新测定', '已完成'],
            ['复检检测数据', n4(recheckHigh.mean) + ' mg/kg', '复检两次残留量均值', n4(highDiff), n4(highR), '需重新测定', '已完成'],
            ['最终报出值', '需重新测定', '绝对差值不小于再现性限，不报均值', n4(highDiff), n4(highR), '需重新测定', '已完成']
          ], REPORT_COLS)
      ])
    ];
  }

  function renderHint(group) {
    if (!group || !group.note) return '';
    var tone = group.tone || 'ok';
    var cls = tone === 'bad'
      ? 'border-red-200 bg-red-50 text-red-900'
      : (tone === 'warn' ? 'border-amber-200 bg-amber-50 text-amber-950' : 'border-emerald-200 bg-emerald-50 text-emerald-900');
    return '<div class="mb-2 rounded border px-3 py-2 text-[12px] leading-relaxed ' + cls + '">' +
      '<i class="fa fa-info-circle mr-1"></i>' + esc(group.note) + '</div>';
  }

  global.DetectCeleryDemo = {
    ENTRUST: ENTRUST,
    isCeleryEntrust: isCeleryEntrust,
    buildSamples: buildSamples,
    renderHint: renderHint
  };
})(window);
