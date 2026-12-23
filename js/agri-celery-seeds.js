/**
 * 芹菜 × GB 23200.113-2018：联苯菊酯演示种子
 * 对照原始记录 AKSNJ-JL-136。公式库 F-009～F-013。
 * 依赖 TID / TIDM / TIDN / TIDP 已加载。
 */
(function (global) {
  'use strict';
  var TID = global.TID, TIDM = global.TIDM, TIDN = global.TIDN, TIDP = global.TIDP;
  if (!TID || !TIDM || !TIDN || !TIDP) return;

  var TEST = '气相色谱-质谱法测定农药残留';
  var SUB = '联苯菊酯';

  function mkRound(mode, digits) {
    return { condOn: false, base: { mode: mode || '四舍六入五成双', digits: digits == null ? 3 : digits, interval: '0.001', direct: '' }, rules: [] };
  }
  function P1(name, code, o) {
    var r = { name: name, code: code, symbol: '', type: '数值', options: [], defVal: '', unit: '', times: 1, round: mkRound('四舍六入五成双', 3),
      visibility: 'always', when: null, required: true };
    Object.keys(o || {}).forEach(function (k) { r[k] = o[k]; });
    return r;
  }
  function C1(name, code, o) {
    var r = { name: name, code: code, symbol: '', unit: '', bind: '试验', calcType: '算术表达式型',
      stat: { source: '', sources: [], kind: '算术平均值' }, expr: { binding: '计算参数层级', formula: '' },
      round: mkRound('四舍六入五成双', 4), show: true, visibility: 'always', when: null };
    if (o) Object.keys(o).forEach(function (k) { r[k] = o[k]; });
    return r;
  }
  function ctrl(name, o) {
    var r = { name: name, symbol: '', unit: '', show: true, sort: 1, remark: '', mappingOn: false, fixedValue: '', rows: [], subItem: SUB };
    if (o) Object.keys(o).forEach(function (k) { r[k] = o[k]; });
    return r;
  }
  function map(kind, name) {
    return { targetTest: TEST, targetKind: kind, targetName: name, status: '已映射' };
  }
  function libExpr(id, fname, human, mapping, binding) {
    return {
      binding: binding || '计算参数层级',
      formula: '[' + id + ' v1] ' + fname + '：' + human,
      formulaRef: { formulaId: id, version: 1, formulaName: fname, mapping: mapping },
      mapping: mapping
    };
  }

  /* 附录 A / 附录 D：联苯菊酯。a/b/c/d 为各基质定量限处的 r、R，另有 0.1、0.5 mg/kg 两档 */
  var MATRIX = [
    { name: '蔬菜水果食用菌', loq: '0.01', rLoq: '0.003', RLoq: '0.0048' },
    { name: '谷物油料', loq: '0.02', rLoq: '0.0049', RLoq: '0.0088' },
    { name: '茶叶香辛料', loq: '0.05', rLoq: '0.011', RLoq: '0.026' },
    { name: '植物油', loq: '0.02', rLoq: '0.0026', RLoq: '0.0074' }
  ];
  function limitRows(kind) {
    var rows = [];
    MATRIX.forEach(function (m) {
      rows.push([m.name, m.loq, kind === 'r' ? m.rLoq : m.RLoq]);
      rows.push([m.name, '0.1', kind === 'r' ? '0.035' : '0.046']);
      rows.push([m.name, '0.5', kind === 'r' ? '0.12' : '0.29']);
    });
    return rows;
  }

  TID.PRESET[TEST] = {
    code: 'qcny', fee: '180', quality: '',
    categories: ['委托检测'],
    basis: [{ std: 'GB 23200.113-2018', clause: '8、9、附录 A、附录 D' }],
    deviceMode: '设备',
    devices: ['Y081 电子天平【感量 0.01g】', '气相色谱-质谱联用仪'],
    process: '称取样品 10.00 g，加入 10.00 mL 乙腈提取。分取 2.0 mL，净化后定容至 1.0 mL。气相色谱-质谱联用仪测定。试样浓度超出曲线范围时稀释后再测，稀释倍数记为 f。同一试样做两次平行测定，并做试剂空白。',
    req: '重复性条件下，两次独立测定残留量的绝对差值小于本次重复性限 r。复检或再现性条件时，绝对差值小于本次再现性限 R。两次均未检出时报未检出，并跳过精密度判定。',
    remark: '演示组分：联苯菊酯。芹菜按蔬菜水果食用菌取附录 D 的 a 列。本样例不做 GB 2763 限量判定。',
    hasSubItems: true,
    subItems: [
      { name: SUB, code: 'qcny_bf', req: '联苯菊酯。方法定量限：蔬菜水果食用菌 0.01 mg/kg。精密度查附录 D，含量落在两档之间时线性内插。' }
    ],
    makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 2, specimenCode: '',
    coreMode: ''
  };

  TIDP.SEED[TEST] = [
    ctrl('提取液体积', { symbol: 'V1', unit: 'mL', sort: 1, fixedValue: '10.0', remark: '原始记录：提取液体积 10.0 mL' }),
    ctrl('分取体积', { symbol: 'V2', unit: 'mL', sort: 2, fixedValue: '2.0', remark: '原始记录：分取体积 2.0 mL' }),
    ctrl('定容体积', { symbol: 'V3', unit: 'mL', sort: 3, fixedValue: '1.0', remark: '原始记录：定容体积 1.0 mL' })
  ];

  TIDM.SEED_M[TEST] = [{ sub: SUB, params: [
    P1('样品质量', 'qcny_m', { symbol: 'm', unit: 'g', times: 2, round: mkRound('四舍六入五成双', 2), defVal: '10.00' }),
    P1('试剂空白浓度', 'qcny_rho0', { symbol: 'ρ0', unit: 'μg/mL', times: 1, defVal: '0' }),
    P1('试样浓度', 'qcny_rho', { symbol: 'ρ', unit: 'μg/mL', times: 2 }),
    P1('稀释倍数', 'qcny_f', { symbol: 'f', unit: '', times: 1, defVal: '1', round: mkRound('直接取值', 0) }),
    P1('平行样1检出标记', 'qcny_nd1', { type: '下拉选项', options: ['检出', '未检出'], defVal: '检出', unit: '' }),
    P1('平行样2检出标记', 'qcny_nd2', { type: '下拉选项', options: ['检出', '未检出'], defVal: '检出', unit: '' }),
    P1('含量水平', 'qcny_lv', { type: '下拉选项', options: ['0.01', '0.02', '0.05', '0.1', '0.5'], defVal: '0.01', unit: 'mg/kg',
      required: false })
  ] }];

  var mMap = {
    'ρ': map('实测值', '试样浓度ρ(μg/mL)'),
    'ρ0': map('实测值', '试剂空白浓度ρ0(μg/mL)'),
    'V1': map('预设值', '提取液体积V1(mL)'),
    'V3': map('预设值', '定容体积V3(mL)'),
    'm': map('实测值', '样品质量m(g)'),
    'V2': map('预设值', '分取体积V2(mL)')
  };
  var diffMap = {
    'ω1': map('计算值', '被测物残留量ω(mg/kg)'),
    'ω2': map('计算值', '被测物残留量ω(mg/kg)')
  };
  var rMap = {
    'r1': map('计算值', '查表重复性限下限r1(mg/kg)'),
    'r2': map('计算值', '查表重复性限上限r2(mg/kg)'),
    'ω̄': map('计算值', '平均残留量ω̄(mg/kg)'),
    'c1': map('计算值', '查表含量下限c1(mg/kg)'),
    'c2': map('计算值', '查表含量上限c2(mg/kg)')
  };
  var RMap = {
    'R1': map('计算值', '查表再现性限下限R1(mg/kg)'),
    'R2': map('计算值', '查表再现性限上限R2(mg/kg)'),
    'ω̄': map('计算值', '平均残留量ω̄(mg/kg)'),
    'c1': map('计算值', '查表含量下限c1(mg/kg)'),
    'c2': map('计算值', '查表含量上限c2(mg/kg)')
  };
  var xMap = {
    'ω̄': map('计算值', '平均残留量ω̄(mg/kg)'),
    'f': map('实测值', '稀释倍数f')
  };

  TIDM.SEED_C[TEST] = [{ sub: SUB, params: [
    C1('被测物残留量', 'qcny_w', { symbol: 'ω', unit: 'mg/kg', bind: '试样',
      expr: libExpr('F-009', '被测物残留量', 'ω = (ρ − ρ0) × V1 × V3 / (m × V2)', mMap, '实测值测量次数') }),
    C1('平均残留量', 'qcny_wavg', { symbol: 'ω̄', unit: 'mg/kg', bind: '试验', calcType: '汇总统计型',
      stat: { kind: '算术平均值', sources: ['被测物残留量ω(mg/kg)'], source: '被测物残留量ω(mg/kg)' } }),
    C1('绝对差值', 'qcny_d', { symbol: 'Δ', unit: 'mg/kg', bind: '试验',
      expr: libExpr('F-011', '平行测定绝对差值', 'Δ = |ω1 − ω2|', diffMap) }),
    C1('查表含量下限', 'qcny_c1', { symbol: 'c1', unit: 'mg/kg',
      expr: { binding: '计算参数层级', formula: '按基质类别和平均残留量，在联苯菊酯重复性限表中取不大于平均值的最高含量档' } }),
    C1('查表含量上限', 'qcny_c2', { symbol: 'c2', unit: 'mg/kg',
      expr: { binding: '计算参数层级', formula: '按基质类别和平均残留量，在联苯菊酯重复性限表中取不小于平均值的最低含量档' } }),
    C1('查表重复性限下限', 'qcny_r1', { symbol: 'r1', unit: 'mg/kg',
      expr: { binding: '计算参数层级', formula: '联苯菊酯重复性限：基质类别 + 查表含量下限' } }),
    C1('查表重复性限上限', 'qcny_r2', { symbol: 'r2', unit: 'mg/kg',
      expr: { binding: '计算参数层级', formula: '联苯菊酯重复性限：基质类别 + 查表含量上限' } }),
    C1('查表再现性限下限', 'qcny_R1', { symbol: 'R1', unit: 'mg/kg',
      expr: { binding: '计算参数层级', formula: '联苯菊酯再现性限：基质类别 + 查表含量下限' } }),
    C1('查表再现性限上限', 'qcny_R2', { symbol: 'R2', unit: 'mg/kg',
      expr: { binding: '计算参数层级', formula: '联苯菊酯再现性限：基质类别 + 查表含量上限' } }),
    C1('本次重复性限', 'qcny_r', { symbol: 'r', unit: 'mg/kg',
      expr: libExpr('F-012', '重复性限线性内插', 'r = r1 + (r2 − r1) × (ω̄ − c1) / (c2 − c1)', rMap) }),
    C1('本次再现性限', 'qcny_R', { symbol: 'R', unit: 'mg/kg',
      expr: libExpr('F-013', '再现性限线性内插', 'R = R1 + (R2 − R1) × (ω̄ − c1) / (c2 − c1)', RMap) }),
    C1('最终报出值', 'qcny_x', { symbol: 'X', unit: 'mg/kg',
      expr: libExpr('F-010', '最终报出值', 'X = ω̄ × f', xMap),
      round: mkRound('四舍六入五成双', 3) })
  ] }];

  TIDN.SEED_N[TEST] = [{ sub: SUB, items: [
    { name: '方法定量限', symbol: 'LOQ', unit: 'mg/kg', remark: 'GB 23200.113-2018 附录 A。联苯菊酯按基质分档',
      multi: true, type: '单值',
      vars: [{ kind: '规格参数', label: '基质类别', mode: 'fixed' }],
      rows: [['蔬菜水果食用菌', '0.01'], ['谷物油料', '0.02'], ['茶叶香辛料', '0.05'], ['植物油', '0.02']] },
    { name: '联苯菊酯重复性限', symbol: 'r表', unit: 'mg/kg',
      remark: '附录 D 表 D.1。含量落在两档之间时，用本次重复性限做线性内插，不能只取单行',
      multi: true, type: '单值',
      vars: [
        { kind: '规格参数', label: '基质类别', mode: 'fixed' },
        { kind: 'measured', label: '含量水平', mode: 'fixed', test: TEST }
      ],
      rows: limitRows('r') },
    { name: '联苯菊酯再现性限', symbol: 'R表', unit: 'mg/kg',
      remark: '附录 D 表 D.2。复检或再现性条件使用',
      multi: true, type: '单值',
      vars: [
        { kind: '规格参数', label: '基质类别', mode: 'fixed' },
        { kind: 'measured', label: '含量水平', mode: 'fixed', test: TEST }
      ],
      rows: limitRows('R') }
  ] }];

  var PASS = [{ value: '合格', logic: '当满足所有条件时' }, { value: '不合格', logic: '不满足任一条件时' }];
  TIDN.SEED_J[TEST] = {
    __item__: {
      level: '试验', path: '条件判定', ruleMode: '判定对比',
      conditions: [
        { source: '联苯菊酯-结论', op: '包含', values: ['合格'] }
      ],
      conclusions: PASS.slice()
    },
    '联苯菊酯': {
      level: '试验', path: '条件判定',
      conditions: [
        { branch: true, _side: '非标称值对比', branches: [
          { kind: 'IF', ifs: [
              { type: '实测值', v: '平行样1检出标记', op: '符合', values: ['未检出'], join: 'and' },
              { type: '实测值', v: '平行样2检出标记', op: '符合', values: ['未检出'], join: 'and' }
            ],
            thens: [
              { side: '非标称值对比', leftType: '实测值', left: '平行样1检出标记', cmp: '符合',
                rightWhat: '自定义数值', rightVal: '未检出', join: 'and' }
            ] },
          { kind: 'ELSE IF', ifs: [
              { type: '实测值', v: '平行样1检出标记', op: '符合', values: ['检出'], join: 'and' },
              { type: '实测值', v: '平行样2检出标记', op: '符合', values: ['检出'], join: 'and' }
            ],
            thens: [
              { side: '非标称值对比', leftType: '计算值', left: '绝对差值Δ(mg/kg)', cmp: '<',
                rightWhat: '参数', rightParamType: '计算值', right: '本次重复性限r(mg/kg)', join: 'and' }
            ] },
          { kind: 'ELSE', ifs: [],
            thens: [
              { side: '非标称值对比', leftType: '实测值', left: '平行样1检出标记', cmp: '符合',
                rightWhat: '自定义数值', rightVal: '未检出', join: 'and' },
              { side: '非标称值对比', leftType: '实测值', left: '平行样2检出标记', cmp: '符合',
                rightWhat: '自定义数值', rightVal: '未检出', join: 'and' }
            ] }
        ] }
      ],
      conclusions: PASS.slice()
    }
  };

  TIDP.PARAM_POOL[TEST] = {
    measured: ['样品质量m(g)', '试剂空白浓度ρ0(μg/mL)', '试样浓度ρ(μg/mL)', '稀释倍数f',
      '平行样1检出标记', '平行样2检出标记', '含量水平(mg/kg)'],
    computed: ['被测物残留量ω(mg/kg)', '平均残留量ω̄(mg/kg)', '绝对差值Δ(mg/kg)',
      '查表含量下限c1(mg/kg)', '查表含量上限c2(mg/kg)',
      '查表重复性限下限r1(mg/kg)', '查表重复性限上限r2(mg/kg)',
      '查表再现性限下限R1(mg/kg)', '查表再现性限上限R2(mg/kg)',
      '本次重复性限r(mg/kg)', '本次再现性限R(mg/kg)', '最终报出值X(mg/kg)'],
    preset: ['提取液体积V1(mL)', '分取体积V2(mL)', '定容体积V3(mL)'],
    nominal: ['方法定量限LOQ(mg/kg)', '联苯菊酯重复性限r表(mg/kg)', '联苯菊酯再现性限R表(mg/kg)']
  };
})(typeof window !== 'undefined' ? window : globalThis);
