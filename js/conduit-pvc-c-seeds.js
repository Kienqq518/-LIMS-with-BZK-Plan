/**
 * 电缆保护管 DS实壁 PVC-C（直管/带承口）试验项种子
 * 来源：wz 真实系统扒取 docs/feishu/wz-scrape/conduit/
 * 依赖：TID / TIDM / TIDN / TIDP 已加载，并暴露 SEED_* 挂点
 */
(function (global) {
  'use strict';
  var TID = global.TID, TIDM = global.TIDM, TIDN = global.TIDN, TIDP = global.TIDP;
  if (!TIDM || !TIDN || !TIDP) return;

  var SEED_M = TIDM.SEED_M, SEED_C = TIDM.SEED_C;
  var SEED_N = TIDN.SEED_N, SEED_J = TIDN.SEED_J, SEED_COLLECT = TIDN.SEED_COLLECT;
  var SEED_CTRL = TIDP.SEED, PARAM_POOL = TIDP.PARAM_POOL;
  var PRESET = TID.PRESET;
  if (!SEED_M || !SEED_C || !SEED_N || !SEED_J || !SEED_COLLECT || !SEED_CTRL || !PARAM_POOL || !PRESET) return;

  function mkRound(mode, digits) {
    return { condOn: false, base: { mode: mode || '四舍六入五成双', digits: digits == null ? 2 : digits, interval: '0.01', direct: '' }, rules: [] };
  }
  function P1(name, code, o) {
    var r = { name: name, code: code, symbol: '', type: '数值', options: [], defVal: '', unit: '', times: 1, round: mkRound('四舍六入五成双') };
    Object.keys(o || {}).forEach(function (k) { r[k] = o[k]; });
    return r;
  }
  function C1(name, code, o) {
    var r = { name: name, code: code, symbol: '', unit: '', bind: '试验', calcType: '汇总统计型',
      stat: { source: '', sources: [], kind: '算术平均值' }, expr: { binding: '计算参数层级', formula: '' },
      round: mkRound('四舍六入五成双'), show: true };
    if (o) Object.keys(o).forEach(function (k) { r[k] = o[k]; });
    return r;
  }
  function ctrl(name, o) {
    var r = { name: name, symbol: '', unit: '', show: true, sort: 1, remark: '', mappingOn: false, fixedValue: '', rows: [] };
    if (o) Object.keys(o).forEach(function (k) { r[k] = o[k]; });
    return r;
  }
  var EQ = {
    pipe: '2412030104 电缆保护管力学性能试验机【YWDW-100】',
    oven: '2412060102 中高端高低温试验箱【YRD-150A】',
    ybkc02: 'YBKC-02 数显卡尺【(0～300)mm/0.01mm】',
    ybkc03: 'YBKC-03 数显卡尺【(0～300)mm/0.01mm】',
    dens: 'YH-04 电子密度天平',
    dens2: '3236 电子天平',
    vicat: 'YH-03 维卡软化点测定仪'
  };
  var STD_802_1 = 'DLT 802.1-2023 电力电缆导管技术条件 第1部分：总则';
  var STD_802_3 = 'DLT 802.3-2023 电力电缆导管技术条件 第3部分：实壁类塑料电缆导管';
  var STD_9647 = 'GBT 9647-2015 热塑性塑料管材 环刚度的测定';
  var STD_1033 = 'GBT 1033.1-2008 塑料 非泡沫塑料密度的测定 第1部分 浸渍法、液体比重瓶法和滴定法';
  var STD_8802 = 'GBT 8802-2001 热塑性塑料管材、管件维卡软化温度的测定';
  var SPEC_DN = '公称内径DN/ID(mm)';
  var SPEC_EN = '公称壁厚eₙ(mm)';
  var SPEC_LN = '公称长度L_n(mm)';
  var SPEC_SN = '环刚度等级SN';
  var PASS = [{ value: '合格', logic: '当满足所有条件时' }, { value: '不合格', logic: '不满足任一条件时' }];

  /* ── 测量参数 ── */
  SEED_M['颜色外观检查'] = [{ sub: '', params: [
    P1('端面切割质量', 'ysywjc_end', { type: '下拉选项', options: ['合格', '不合格'], defVal: '合格', unit: '' }),
    P1('颜色均匀性', 'ysywjc_color', { type: '下拉选项', options: ['合格', '不合格'], defVal: '合格', unit: '' }),
    P1('内外壁外观缺陷', 'ysywjc_wall', { type: '下拉选项', options: ['合格', '不合格'], defVal: '合格', unit: '' }),
    P1('内壁光滑平整度', 'ysywjc_inner', { type: '下拉选项', options: ['合格', '不合格'], defVal: '合格', unit: '' })
  ] }];
  SEED_M['尺寸检查'] = [
    { sub: '平均内径', params: [ P1('实测内径', 'ccjc_d', { symbol: 'dᵢ', unit: 'mm', times: 4, round: mkRound('四舍六入五成双', 1) }) ] },
    { sub: '壁厚', params: [ P1('实测壁厚', 'ccjc_e', { symbol: 'e', unit: 'mm', times: 6, round: mkRound('四舍六入五成双', 2) }) ] },
    { sub: '长度', params: [ P1('实测总长', 'ccjc_L', { unit: 'mm', round: mkRound('四舍六入五成双', 1) }) ] },
    { sub: '不圆度', params: [
      P1('实测最小内径', 'ccjc_d_min', { unit: 'mm', round: mkRound('四舍六入五成双', 1) }),
      P1('实测最大内径', 'ccjc_d_max', { unit: 'mm', round: mkRound('四舍六入五成双', 1) })
    ] },
    { sub: '弯曲度', params: [ P1('实测最大间隙', 'ccjc_gap', { unit: 'mm', times: 3, round: mkRound('四舍六入五成双', 2) }) ] },
    { sub: '最小承口深度', params: [ P1('实测承口深度', 'ccjc_L0', { unit: 'mm', times: 4, round: mkRound('四舍六入五成双', 1) }) ] }
  ];
  var VIS_GT = { visibility: 'when', when: { source: '试样密度与浸渍液密度对比', op: '符合', values: ['试样密度大于浸渍液密度'] }, required: true };
  var VIS_LT = { visibility: 'when', when: { source: '试样密度与浸渍液密度对比', op: '符合', values: ['试样密度小于浸渍液密度'] }, required: true };
  SEED_M['密度测量'] = [{ sub: '', params: [
    P1('浸渍液类型', 'mdcl_ρ', { type: '下拉选项', options: ['水', '乙醇'], defVal: '水', unit: '' }),
    P1('浸渍液温度', 'mdcl_t', { type: '下拉选项', options: ['23', '27'], defVal: '23', unit: '℃' }),
    P1('试样密度与浸渍液密度对比', 'mdcl_compare', { type: '下拉选项', options: ['试样密度大于浸渍液密度', '试样密度小于浸渍液密度'], defVal: '试样密度大于浸渍液密度', unit: '', required: true }),
    P1('试样空气中质量', 'mdcl_mA', { symbol: 'm_S,A', unit: 'g', round: mkRound('四舍六入五成双', 4), required: true }),
    P1('试样浸渍液中表观质量', 'mdcl_mL', Object.assign({ symbol: 'm_S,IL', unit: 'g', round: mkRound('四舍六入五成双', 4) }, VIS_GT)),
    P1('重锤在浸渍液中的表现质量', 'mdcl_mk', Object.assign({ symbol: 'm_K,IL', unit: 'g', round: mkRound('四舍六入五成双', 4) }, VIS_LT)),
    P1('试样加重锤在浸渍液中的表现质量', 'mdcl_msk', Object.assign({ symbol: 'm_S+K,IL', unit: 'g', round: mkRound('四舍六入五成双', 4) }, VIS_LT))
  ] }];
  SEED_M['环刚度'] = [{ sub: '', params: [
    P1('试样实测内径', 'hgd80_d_m', { unit: 'mm', times: 3, round: mkRound('四舍六入五成双', 1) }),
    P1('试样实测长度', 'hgd80_L_m', { unit: 'mm', times: 3, round: mkRound('四舍六入五成双', 1) }),
    P1('3%变形时实测负荷', 'hgd80_F_m', { unit: 'kN', round: mkRound('四舍六入五成双', 3) })
  ] }];
  SEED_M['30%压扁试验'] = [{ sub: '', params: [
    P1('达到目标变形量时的试样状态', 'pbsy_F', { type: '下拉选项', options: ['无破裂', '有破裂'], defVal: '无破裂', unit: '' })
  ] }];
  SEED_M['30％压扁试验'] = SEED_M['30%压扁试验'];
  SEED_M['落锤冲击'] = [{ sub: '', params: [
    P1('各试样冲击结果', 'lccj_ri', { type: '下拉选项', options: ['未破裂', '破裂'], defVal: '未破裂', unit: '', times: 10 })
  ] }];
  SEED_M['维卡软化温度'] = [{ sub: '', params: [
    P1('实测维卡软化温度', 'wkrh_T', { unit: '℃', times: 2, round: mkRound('四舍六入五成双', 1) })
  ] }];

  /* ── 计算参数 ── */
  SEED_C['尺寸检查'] = [
    { sub: '平均内径', params: [
      C1('平均内径', 'ccjc_dm', { symbol: 'dₘ', unit: 'mm', bind: '试验', calcType: '汇总统计型',
        stat: { kind: '算术平均值', sources: ['实测内径dᵢ(mm)'], source: '实测内径dᵢ(mm)' }, round: mkRound('四舍六入五成双', 1) })
    ] },
    { sub: '壁厚', params: [
      C1('最小实测壁厚', 'ccjc_e_min', { unit: 'mm', bind: '试验', calcType: '汇总统计型',
        stat: { kind: '最小值', sources: ['实测壁厚e(mm)'], source: '实测壁厚e(mm)' }, round: mkRound('四舍六入五成双', 2) }),
      C1('最大实测壁厚', 'ccjc_e_max', { unit: 'mm', bind: '试验', calcType: '汇总统计型',
        stat: { kind: '最大值', sources: ['实测壁厚e(mm)'], source: '实测壁厚e(mm)' }, round: mkRound('四舍六入五成双', 2) })
    ] },
    { sub: '不圆度', params: [
      C1('不圆度', 'ccjc_ov', { unit: 'mm', bind: '试验', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: '实测最大内径(mm)-实测最小内径(mm)' }, round: mkRound('四舍六入五成双', 1) })
    ] },
    { sub: '弯曲度', params: [
      C1('间隙最大值', 'ccjc_gap_max', { unit: 'mm', bind: '试验', calcType: '汇总统计型',
        stat: { kind: '最大值', sources: ['实测最大间隙(mm)'], source: '实测最大间隙(mm)' }, round: mkRound('四舍六入五成双', 2) }),
      C1('弯曲度', 'ccjc_bow', { unit: '%', bind: '试验', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: '间隙最大值(mm)/1000*100' }, round: mkRound('四舍六入五成双', 2) })
    ] },
    { sub: '最小承口深度', params: [
      C1('承口深度均值', 'ccjc_L0m', { unit: 'mm', bind: '试验', calcType: '汇总统计型',
        stat: { kind: '算术平均值', sources: ['实测承口深度(mm)'], source: '实测承口深度(mm)' }, round: mkRound('四舍六入五成双', 1) })
    ] },
    { sub: '长度', params: [] }
  ];
  SEED_C['密度测量'] = [{ sub: '', params: [
    C1('试样密度', 'mdcl_rho_s', Object.assign({ symbol: 'ρ_s', unit: 'g/cm³', bind: '试样', calcType: '算术表达式型',
      expr: {
        binding: '计算参数层级',
        formula: '[F-003 v1] 浸渍法试样密度（公式2）：ρ_s = (m_S,A × ρ_IL) / (m_S,A − m_S,IL)',
        formulaRef: {
          formulaId: 'F-003', version: 1, formulaName: '浸渍法试样密度（公式2）',
          mapping: {
            'm_S,A': { targetTest: '密度测量', targetKind: '实测值', targetName: '试样空气中质量m_S,A(g)', status: '已映射' },
            'ρ_IL': { targetTest: '密度测量', targetKind: '预设值', targetName: '浸渍液密度ρ_w(g/cm³)', status: '已映射' },
            'm_S,IL': { targetTest: '密度测量', targetKind: '实测值', targetName: '试样浸渍液中表观质量m_S,IL(g)', status: '已映射' }
          }
        }
      }, round: mkRound('四舍六入五成双', 3) }, VIS_GT)),
    C1('试样密度（浸渍液密度大）', 'mdcl_rho_s1', Object.assign({ symbol: 'ρs', unit: 'g/cm³', bind: '试样', calcType: '算术表达式型',
      expr: {
        binding: '计算参数层级',
        formula: '[F-008 v1] 浸渍法试样密度（公式3·重锤）：ρ_s = (m_S,A × ρ_IL) / (m_S,A + m_K,IL − m_S+K,IL)',
        formulaRef: {
          formulaId: 'F-008', version: 1, formulaName: '浸渍法试样密度（公式3·重锤）',
          mapping: {
            'm_S,A': { targetTest: '密度测量', targetKind: '实测值', targetName: '试样空气中质量m_S,A(g)', status: '已映射' },
            'ρ_IL': { targetTest: '密度测量', targetKind: '预设值', targetName: '浸渍液密度ρ_w(g/cm³)', status: '已映射' },
            'm_K,IL': { targetTest: '密度测量', targetKind: '实测值', targetName: '重锤在浸渍液中的表现质量m_K,IL(g)', status: '已映射' },
            'm_S+K,IL': { targetTest: '密度测量', targetKind: '实测值', targetName: '试样加重锤在浸渍液中的表现质量m_S+K,IL(g)', status: '已映射' }
          }
        }
      }, round: mkRound('四舍六入五成双', 3) }, VIS_LT)),
    C1('密度平均值', 'mdcl_rho_avg', Object.assign({ unit: 'g/cm³', bind: '试验', calcType: '汇总统计型',
      stat: { kind: '算术平均值', sources: ['试样密度ρ_s(g/cm³)'], source: '试样密度ρ_s(g/cm³)' }, round: mkRound('四舍六入五成双', 3) }, VIS_GT)),
    C1('密度平均值（浸渍液密度大）', 'mdcl_rho_avg1', Object.assign({ unit: 'g/cm³', bind: '试验', calcType: '汇总统计型',
      stat: { kind: '算术平均值', sources: ['试样密度（浸渍液密度大）ρs(g/cm³)'], source: '试样密度（浸渍液密度大）ρs(g/cm³)' }, round: mkRound('四舍六入五成双', 3) }, VIS_LT))
  ] }];
  SEED_C['环刚度'] = [{ sub: '', params: [
    C1('内径平均值', 'hgd80_di', { symbol: 'd_i', unit: 'mm', bind: '试验', calcType: '汇总统计型',
      stat: { kind: '算术平均值', sources: ['试样实测内径(mm)'], source: '试样实测内径(mm)' }, round: mkRound('四舍六入五成双', 1) }),
    C1('长度平均值', 'hgd80_L_m_avg', { unit: 'mm', bind: '试样', calcType: '汇总统计型',
      stat: { kind: '算术平均值', sources: ['试样实测长度(mm)'], source: '试样实测长度(mm)' }, round: mkRound('四舍六入五成双', 1) }),
    C1('变形量', 'hgd80_y', { symbol: 'ΔY', unit: 'mm', bind: '试验', calcType: '算术表达式型',
      expr: { binding: '计算参数层级', formula: '0.03*d_i(mm)' }, round: mkRound('四舍六入五成双', 2) }),
    C1('线荷载', 'hgd80_FL', { symbol: 'F', unit: 'kN/m', bind: '试样', calcType: '算术表达式型',
      expr: { binding: '计算参数层级', formula: '3%变形时实测负荷(kN)/(长度平均值(mm)/1000)' }, round: mkRound('四舍六入五成双', 3) }),
    C1('试样环刚度', 'hgd80_Sn', { symbol: 'Sₙ', unit: 'kN/m²', bind: '试样', calcType: '算术表达式型',
      expr: { binding: '计算参数层级', formula: '(0.0186+0.025*(ΔY(mm)/d_i(mm)))*(F(kN/m)/ΔY(mm))*1000' }, round: mkRound('四舍六入五成双', 2) }),
    C1('环刚度平均值', 'hgd80_S_avg', { symbol: 'S', unit: 'kN/m²', bind: '试验', calcType: '汇总统计型',
      stat: { kind: '算术平均值', sources: ['试样环刚度Sₙ(kN/m²)'], source: '试样环刚度Sₙ(kN/m²)' }, round: mkRound('四舍六入五成双', 2) })
  ] }];
  SEED_C['维卡软化温度'] = [{ sub: '', params: [
    C1('维卡软化温度平均值', 'wkrh_T_avg', { unit: '℃', bind: '试验', calcType: '汇总统计型',
      stat: { kind: '算术平均值', sources: ['实测维卡软化温度(℃)'], source: '实测维卡软化温度(℃)' }, round: mkRound('四舍六入五成双', 1) })
  ] }];

  /* ── 标称值 ── */
  SEED_N['尺寸检查'] = [
    { sub: '平均内径', items: [
      { name: '平均内径公差', symbol: '', unit: 'mm', remark: 'DL/T 802.1—2023 表3', multi: true, type: '公差',
        vars: [{ kind: '规格参数', label: SPEC_DN, mode: 'fixed' }],
        rows: [
            ["70", "70", "0", "0.5"],
            ["90", "90", "0", "0.6"],
            ["100", "100", "0", "0.7"],
            ["125", "125", "0", "0.8"],
            ["150", "150", "0", "0.9"],
            ["175", "175", "0", "1.0"],
            ["200", "200", "0", "1.2"],
            ["225", "225", "0", "1.4"],
            ["250", "250", "0", "1.5"],
        ] }
    ] },
    { sub: '壁厚', items: [
      { name: '壁厚公差', symbol: '', unit: 'mm', remark: 'DL/T 802.1—2023 表4', multi: true, type: '公差',
        vars: [{ kind: '规格参数', label: SPEC_DN, mode: 'fixed' }, { kind: '规格参数', label: SPEC_SN, mode: 'fixed' }],
        rows: [
            ["70", "SN8", "3.5", "0", "0.5"],
            ["70", "SN12", "4.0", "0", "0.7"],
            ["70", "SN16", "4.5", "0", "0.7"],
            ["90", "SN8", "4.0", "0", "0.7"],
            ["90", "SN12", "4.5", "0", "0.7"],
            ["90", "SN16", "5.0", "0", "0.7"],
            ["100", "SN8", "4.0", "0", "0.7"],
            ["100", "SN12", "5.0", "0", "0.7"],
            ["100", "SN16", "6.0", "0", "0.9"],
            ["125", "SN8", "5.0", "0", "0.7"],
            ["125", "SN12", "6.5", "0", "0.9"],
            ["125", "SN16", "8.0", "0", "1.2"],
            ["150", "SN8", "6.5", "0", "0.9"],
            ["150", "SN12", "8.0", "0", "1.2"],
            ["150", "SN16", "9.5", "0", "1.2"],
            ["175", "SN8", "8.0", "0", "1.2"],
            ["175", "SN12", "9.5", "0", "1.2"],
            ["175", "SN16", "11.0", "0", "1.4"],
            ["200", "SN8", "9.0", "0", "1.2"],
            ["200", "SN12", "11.0", "0", "1.4"],
            ["200", "SN16", "13.0", "0", "1.6"],
            ["225", "SN8", "10.0", "0", "1.4"],
            ["225", "SN12", "12.0", "0", "1.6"],
            ["225", "SN16", "14.0", "0", "1.8"],
            ["250", "SN8", "11.0", "0", "1.4"],
            ["250", "SN12", "13.0", "0", "1.6"],
            ["250", "SN16", "15.0", "0", "1.8"],
        ] }
    ] },
    { sub: '长度', items: [
      { name: '长度最小值', symbol: '', unit: 'mm', remark: '不应有负偏差', multi: true, type: '最小值',
        vars: [{ kind: '规格参数', label: SPEC_LN, mode: 'fixed' }],
        rows: [
            ["6000", "6000"],
            ["9000", "9000"],
        ] }
    ] },
    { sub: '不圆度', items: [
      { name: '不圆度上限', symbol: '', unit: 'mm', remark: 'DL/T 802.1—2023 表3', multi: true, type: '最大值',
        vars: [{ kind: '规格参数', label: SPEC_DN, mode: 'fixed' }],
        rows: [
            ["70", "1.6"],
            ["90", "1.8"],
            ["100", "2.0"],
            ["125", "2.3"],
            ["150", "2.5"],
            ["175", "2.8"],
            ["200", "3.2"],
            ["225", "3.8"],
            ["250", "4.2"],
        ] }
    ] },
    { sub: '弯曲度', items: [
      { name: '弯曲度上限', symbol: '', unit: '%', remark: 'DL/T 802.3—2023 ≤0.5%', multi: false, type: '最大值',
        v: { maxOp: '≤', max: '0.5' } }
    ] },
    { sub: '最小承口深度', items: [
      { name: '最小承口深度', symbol: '', unit: 'mm', remark: '带承口样品', multi: true, type: '最小值',
        vars: [{ kind: '规格参数', label: SPEC_DN, mode: 'fixed' }],
        rows: [
            ["70", "70"],
            ["90", "80"],
            ["100", "80"],
            ["125", "100"],
            ["150", "100"],
            ["175", "100"],
            ["200", "120"],
            ["225", "120"],
            ["250", "120"],
        ] }
    ] }
  ];
  SEED_N['密度测量'] = [{ sub: '', items: [
    { name: '密度上限', symbol: '', unit: 'g/cm³', remark: 'PVC-C ≤ 1.60', multi: false, type: '最大值', v: { maxOp: '≤', max: '1.60' } }
  ] }];
  SEED_N['环刚度'] = [{ sub: '', items: [
    { name: '环刚度下限', symbol: '', unit: 'kN/m²', remark: 'DL/T 802.3 表3', multi: true, type: '最小值',
      vars: [{ kind: '规格参数', label: SPEC_SN, mode: 'fixed' }],
      rows: [
            ["SN8", "8"],
            ["SN12", "12"],
            ["SN16", "16"],
      ] }
  ] }];
  SEED_N['维卡软化温度'] = [{ sub: '', items: [
    { name: '维卡软化温度下限', symbol: '', unit: '℃', remark: 'PVC-C ≥ 93℃', multi: false, type: '最小值', v: { minOp: '≥', min: '93' } }
  ] }];
  /* 落锤/压扁/外观：判定侧直接比实测枚举，无独立标称表 */
  SEED_N['颜色外观检查'] = [{ sub: '', items: [] }];
  SEED_N['30%压扁试验'] = [{ sub: '', items: [] }];
  SEED_N['30％压扁试验'] = SEED_N['30%压扁试验'];
  SEED_N['落锤冲击'] = [{ sub: '', items: [] }];

  /* ── 结果判定 ── */
  SEED_J['颜色外观检查'] = {
    level: '试验', path: '条件判定',
    conditions: [
      { side: '非标称值对比', leftType: '实测值', left: '端面切割质量', cmp: '符合', rightWhat: '自定义数值', rightVal: '合格' },
      { side: '非标称值对比', leftType: '实测值', left: '颜色均匀性', cmp: '符合', rightWhat: '自定义数值', rightVal: '合格' },
      { side: '非标称值对比', leftType: '实测值', left: '内外壁外观缺陷', cmp: '符合', rightWhat: '自定义数值', rightVal: '合格' },
      { side: '非标称值对比', leftType: '实测值', left: '内壁光滑平整度', cmp: '符合', rightWhat: '自定义数值', rightVal: '合格' }
    ],
    conclusions: PASS.slice()
  };
  SEED_J['尺寸检查'] = {
    __item__: {
      level: '试验', path: '条件判定', ruleMode: '判定对比',
      conditions: [
        { source: '平均内径-结论', op: '包含', values: ['合格'] },
        { source: '壁厚-结论', op: '包含', values: ['合格'] },
        { source: '长度-结论', op: '包含', values: ['合格'] },
        { source: '不圆度-结论', op: '包含', values: ['合格'] },
        { source: '弯曲度-结论', op: '包含', values: ['合格'] },
        { source: '最小承口深度-结论', op: '包含', values: ['合格'] }
      ],
      conclusions: PASS.slice()
    },
    '平均内径': {
      conditions: [
        { side: '标称值对比', leftType: '计算值', left: '平均内径dₘ(mm)', cmp: '满足', right: '平均内径公差(mm)', rightKind: '公差' }
      ], conclusions: PASS.slice()
    },
    '壁厚': {
      conditions: [
        { side: '标称值对比', leftType: '计算值', left: '最小实测壁厚(mm)', cmp: '满足', right: '壁厚公差(mm)', rightKind: '公差' },
        { side: '标称值对比', leftType: '计算值', left: '最大实测壁厚(mm)', cmp: '满足', right: '壁厚公差(mm)', rightKind: '公差' }
      ], conclusions: PASS.slice()
    },
    '长度': {
      conditions: [
        { side: '标称值对比', leftType: '实测值', left: '实测总长(mm)', cmp: '≥', right: '长度最小值(mm)', rightKind: '最小值' }
      ], conclusions: PASS.slice()
    },
    '不圆度': {
      conditions: [
        { side: '标称值对比', leftType: '计算值', left: '不圆度(mm)', cmp: '≤', right: '不圆度上限(mm)', rightKind: '最大值' }
      ], conclusions: PASS.slice()
    },
    '弯曲度': {
      conditions: [
        { side: '标称值对比', leftType: '计算值', left: '弯曲度(%)', cmp: '≤', right: '弯曲度上限(%)', rightKind: '最大值' }
      ], conclusions: PASS.slice()
    },
    '最小承口深度': {
      conditions: [
        { side: '标称值对比', leftType: '计算值', left: '承口深度均值(mm)', cmp: '≥', right: '最小承口深度(mm)', rightKind: '最小值' }
      ], conclusions: PASS.slice()
    }
  };
  SEED_J['密度测量'] = {
    level: '试验', path: '条件判定',
    conditions: [
      { branch: true, _side: '标称值对比', branches: [
        { kind: 'IF', ifs: [{ type: '实测值', v: '试样密度与浸渍液密度对比', op: '符合', values: ['试样密度大于浸渍液密度'], join: 'and' }],
          thens: [{ side: '标称值对比', leftType: '计算值', left: '密度平均值(g/cm³)', cmp: '≤',
                    rightType: '最大值', right: '密度上限(g/cm³)', join: 'and' }] },
        { kind: 'ELSE IF', ifs: [{ type: '实测值', v: '试样密度与浸渍液密度对比', op: '符合', values: ['试样密度小于浸渍液密度'], join: 'and' }],
          thens: [{ side: '标称值对比', leftType: '计算值', left: '密度平均值（浸渍液密度大）(g/cm³)', cmp: '≤',
                    rightType: '最大值', right: '密度上限(g/cm³)', join: 'and' }] }
      ] }
    ],
    conclusions: PASS.slice()
  };
  SEED_J['环刚度'] = {
    level: '试验', path: '条件判定',
    conditions: [
      { side: '标称值对比', leftType: '计算值', left: '环刚度平均值S(kN/m²)', cmp: '≥',
        right: '环刚度下限(kN/m²)', rightKind: '最小值' }
    ],
    conclusions: PASS.slice()
  };
  SEED_J['30%压扁试验'] = {
    level: '试验', path: '条件判定',
    conditions: [
      { side: '非标称值对比', leftType: '实测值', left: '达到目标变形量时的试样状态', cmp: '符合', rightWhat: '自定义数值', rightVal: '无破裂' }
    ],
    conclusions: PASS.slice()
  };
  SEED_J['30％压扁试验'] = SEED_J['30%压扁试验'];
  SEED_J['落锤冲击'] = {
    level: '试验', path: '计数判定',
    countRules: [{ obj: '试验', field: '各试样冲击结果', target: '未破裂', op: '≥', n: '9' }],
    conditions: [],
    conclusions: [
      { value: '合格', logic: '满足计数规则时' },
      { value: '不合格', logic: '不满足计数规则时' }
    ]
  };
  SEED_J['维卡软化温度'] = {
    level: '试验', path: '条件判定',
    conditions: [
      { side: '标称值对比', leftType: '计算值', left: '维卡软化温度平均值(℃)', cmp: '≥',
        right: '维卡软化温度下限(℃)', rightKind: '最小值' }
    ],
    conclusions: PASS.slice()
  };

  /* ── 控制参数（预设值） ── */
  SEED_CTRL['密度测量'] = [
    ctrl('浸渍液密度', {
      symbol: 'ρ_w', unit: 'g/cm³', show: true, sort: 1, fixedValue: '',
      remark: '23℃或27℃蒸馏水和乙醇的密度参考值',
      mappingOn: true, mappingType: '组合映射',
      vars: {
        spec: [],
        preset: { test: '', params: [] },
        measured: { test: '密度测量', params: ['浸渍液类型', '浸渍液温度(℃)'] },
        computed: { test: '', params: [] }
      },
      rows: [
        ['水', '23', '0.9975'],
        ['水', '27', '0.9965'],
        ['乙醇', '23', '0.7860'],
        ['乙醇', '27', '0.7831']
      ]
    })
  ];
  SEED_CTRL['环刚度'] = [
    ctrl('烘箱温度', { unit: '℃', show: false, sort: 1, fixedValue: '80', remark: '80℃环刚度' }),
    ctrl('预负荷', { symbol: 'F₀', unit: 'N', show: true, sort: 2, fixedValue: '', remark: '' })
  ];
  SEED_CTRL['30%压扁试验'] = [
    ctrl('试验速度', { unit: 'mm/min', show: false, sort: 1, fixedValue: '10', remark: '' }),
    ctrl('目标变形量', { unit: '%', show: true, sort: 2, fixedValue: '30', remark: '原内径的30%' })
  ];
  SEED_CTRL['30％压扁试验'] = SEED_CTRL['30%压扁试验'];
  SEED_CTRL['落锤冲击'] = [
    ctrl('冲击高度', { unit: 'm', show: false, sort: 1, fixedValue: '1.2', remark: 'PVC-C/U：(1.2±0.01)m' }),
    ctrl('冲锤质量', { unit: 'kg', show: true, sort: 2, fixedValue: '', remark: '' }),
    ctrl('锤头型号d', { unit: '', show: true, sort: 3, fixedValue: '90', remark: 'PVC-C/U：d90' })
  ];
  SEED_CTRL['维卡软化温度'] = [
    ctrl('起始温度', { unit: '℃', show: true, sort: 1, fixedValue: '20', remark: '' }),
    ctrl('升温速率', { unit: '℃/h', show: true, sort: 2, fixedValue: '50', remark: '' }),
    ctrl('施加载荷', { symbol: 'F', unit: 'N', show: true, sort: 3, fixedValue: '50', remark: '' })
  ];

  /* ── 参数池 ── */
  PARAM_POOL['颜色外观检查'] = {
    measured: ['端面切割质量', '颜色均匀性', '内外壁外观缺陷', '内壁光滑平整度'],
    computed: [], preset: [], nominal: []
  };
  PARAM_POOL['尺寸检查'] = {
    measured: ['实测内径dᵢ(mm)', '实测壁厚e(mm)', '实测总长(mm)', '实测最小内径(mm)', '实测最大内径(mm)', '实测最大间隙(mm)', '实测承口深度(mm)'],
    computed: ['平均内径dₘ(mm)', '最小实测壁厚(mm)', '最大实测壁厚(mm)', '不圆度(mm)', '间隙最大值(mm)', '弯曲度(%)', '承口深度均值(mm)'],
    preset: [],
    nominal: ['平均内径公差(mm)', '壁厚公差(mm)', '长度最小值(mm)', '不圆度上限(mm)', '弯曲度上限(%)', '最小承口深度(mm)']
  };
  PARAM_POOL['密度测量'] = {
    measured: ['浸渍液类型', '浸渍液温度(℃)', '试样密度与浸渍液密度对比', '试样空气中质量m_S,A(g)', '试样浸渍液中表观质量m_S,IL(g)', '重锤在浸渍液中的表现质量m_K,IL(g)', '试样加重锤在浸渍液中的表现质量m_S+K,IL(g)'],
    computed: ['试样密度ρ_s(g/cm³)', '试样密度（浸渍液密度大）ρs(g/cm³)', '密度平均值(g/cm³)', '密度平均值（浸渍液密度大）(g/cm³)'],
    preset: ['浸渍液密度ρ_w(g/cm³)'],
    nominal: ['密度上限(g/cm³)']
  };
  PARAM_POOL['环刚度'] = {
    measured: ['试样实测内径(mm)', '试样实测长度(mm)', '3%变形时实测负荷(kN)'],
    computed: ['内径平均值d_i(mm)', '长度平均值(mm)', '变形量ΔY(mm)', '线荷载F(kN/m)', '试样环刚度Sₙ(kN/m²)', '环刚度平均值S(kN/m²)'],
    preset: ['烘箱温度(℃)', '预负荷F₀(N)'],
    nominal: ['环刚度下限(kN/m²)']
  };
  PARAM_POOL['30%压扁试验'] = {
    measured: ['达到目标变形量时的试样状态'],
    computed: [],
    preset: ['试验速度(mm/min)', '目标变形量(%)'],
    nominal: []
  };
  PARAM_POOL['30％压扁试验'] = PARAM_POOL['30%压扁试验'];
  PARAM_POOL['落锤冲击'] = {
    measured: ['各试样冲击结果'],
    computed: [],
    preset: ['冲击高度(m)', '冲锤质量(kg)', '锤头型号d'],
    nominal: []
  };
  PARAM_POOL['维卡软化温度'] = {
    measured: ['实测维卡软化温度(℃)'],
    computed: ['维卡软化温度平均值(℃)'],
    preset: ['起始温度(℃)', '升温速率(℃/h)', '施加载荷F(N)'],
    nominal: ['维卡软化温度下限(℃)']
  };

  /* ── 采集配置 ── */
  SEED_COLLECT['颜色外观检查'] = {
    '测量参数|端面切割质量': { order: 1, cover: true },
    '测量参数|颜色均匀性': { order: 2, cover: true },
    '测量参数|内外壁外观缺陷': { order: 3, cover: true },
    '测量参数|内壁光滑平整度': { order: 4, cover: true }
  };
  /* 尺寸检查已有种子，覆盖为带承口完整版 */
  SEED_COLLECT['尺寸检查'] = {
    '标称值|平均内径公差': { order: 1, cover: false },
    '标称值|壁厚公差': { order: 2, cover: false },
    '标称值|长度最小值': { order: 3, cover: false },
    '标称值|不圆度上限': { order: 4, cover: false },
    '标称值|弯曲度上限': { order: 5, cover: false },
    '测量参数|实测内径': { order: 6, cover: true },
    '计算参数|平均内径': { order: 7, cover: false },
    '测量参数|实测壁厚': { order: 8, cover: true },
    '计算参数|最大实测壁厚': { order: 9, cover: false },
    '计算参数|最小实测壁厚': { order: 10, cover: false },
    '测量参数|实测总长': { order: 11, cover: true },
    '测量参数|实测最小内径': { order: 12, cover: true },
    '测量参数|实测最大内径': { order: 13, cover: true },
    '计算参数|不圆度': { order: 14, cover: false },
    '测量参数|实测最大间隙': { order: 15, cover: true },
    '计算参数|间隙最大值': { order: 16, cover: false },
    '计算参数|弯曲度': { order: 17, cover: false },
    '标称值|最小承口深度': { order: 18, cover: false },
    '测量参数|实测承口深度': { order: 19, cover: true },
    '计算参数|承口深度均值': { order: 20, cover: false }
  };
  SEED_COLLECT['密度测量'] = {
    '标称值|密度上限': { order: 1, cover: false },
    '预设值|浸渍液密度': { order: 2, cover: true },
    '测量参数|浸渍液类型': { order: 3, cover: true },
    '测量参数|浸渍液温度': { order: 4, cover: true },
    '测量参数|试样密度与浸渍液密度对比': { order: 5, cover: true },
    '测量参数|试样空气中质量': { order: 6, cover: true },
    '测量参数|试样浸渍液中表观质量': { order: 7, cover: true },
    '测量参数|重锤在浸渍液中的表现质量': { order: 8, cover: true },
    '测量参数|试样加重锤在浸渍液中的表现质量': { order: 9, cover: true },
    '计算参数|试样密度': { order: 10, cover: false },
    '计算参数|试样密度（浸渍液密度大）': { order: 11, cover: false },
    '计算参数|密度平均值': { order: 12, cover: false },
    '计算参数|密度平均值（浸渍液密度大）': { order: 13, cover: false }
  };
  SEED_COLLECT['环刚度'] = {
    '标称值|环刚度下限': { order: 1, cover: false },
    '预设值|烘箱温度': { order: 2, cover: true },
    '测量参数|试样实测内径': { order: 3, cover: true },
    '计算参数|内径平均值': { order: 4, cover: false },
    '计算参数|变形量': { order: 5, cover: false },
    '测量参数|试样实测长度': { order: 6, cover: true },
    '计算参数|长度平均值': { order: 7, cover: false },
    '测量参数|3%变形时实测负荷': { order: 8, cover: true },
    '计算参数|线荷载': { order: 9, cover: false },
    '预设值|预负荷': { order: 10, cover: false },
    '计算参数|试样环刚度': { order: 11, cover: false },
    '计算参数|环刚度平均值': { order: 12, cover: false }
  };
  SEED_COLLECT['30%压扁试验'] = {
    '预设值|试验速度': { order: 1, cover: false },
    '预设值|目标变形量': { order: 2, cover: false },
    '测量参数|达到目标变形量时的试样状态': { order: 3, cover: true }
  };
  SEED_COLLECT['30％压扁试验'] = SEED_COLLECT['30%压扁试验'];
  SEED_COLLECT['落锤冲击'] = {
    '预设值|冲击高度': { order: 1, cover: false },
    '预设值|冲锤质量': { order: 2, cover: false },
    '预设值|锤头型号d': { order: 3, cover: false },
    '测量参数|各试样冲击结果': { order: 4, cover: true }
  };
  SEED_COLLECT['维卡软化温度'] = {
    '标称值|维卡软化温度下限': { order: 1, cover: false },
    '预设值|起始温度': { order: 2, cover: true },
    '预设值|升温速率': { order: 3, cover: true },
    '预设值|施加载荷': { order: 4, cover: true },
    '测量参数|实测维卡软化温度': { order: 5, cover: true },
    '计算参数|维卡软化温度平均值': { order: 6, cover: false }
  };

  /* ── 试验信息 PRESET ── */
  PRESET["颜色外观检查"] = {
    code: "ysywjc", fee: '0', quality: "B",
    categories: ['出厂检验', '型式试验'],
    basis: [{ std: STD_802_3, clause: '第5.2节、第5.3节' }, { std: STD_802_1, clause: '第8.1节' }],
    deviceMode: '目测', devices: [],
    process: "试验方法为目测检查（DL/T 802.1—2023 第8.1节），内壁检查时可借助光源照射辅助观察。\n逐项对导管进行以下4项目视检查，每项记录合格/不合格：\n① 颜色均匀性检查： 目视观察导管整体颜色，确认颜色是否均匀一致，无明显色差或色泽不均。\n② 内外壁外观缺陷检查： 目视检查导管内外壁表面，确认是否存在气泡、裂口、痕纹、凹陷、杂质、分解变色线等缺陷。必要时对内壁使用光源照射辅助观察。\n③ 内壁光滑平整度检查： 目视及触感检查导管内壁，确认内壁是否光滑、平整，无粗糙感或不平整现象。\n④ 端面切割质量检查： 目视检查导管端面，确认切割是否平整，端面是否与导管轴线垂直，无斜切、毛刺等缺陷。",
    req: "颜色：导管颜色应均匀一致，颜色由供需双方协商确定。\n外观：导管内外壁不应有气泡、裂口和明显的痕纹、凹陷、杂质、分解变色线及色泽不均等缺陷；导管内壁应光滑、平整；导管端面应切割平整并与轴线垂直。",
    remark: '',
    hasSubItems: false, subItems: [],
    makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 1, specimenCode: '',
    coreMode: ''
  };
  PRESET["尺寸检查"] = {
    code: "ccjc", fee: '0', quality: "B",
    categories: ['出厂检验', '型式试验'],
    basis: [{ std: STD_802_1, clause: '第6.5节、第8.2' }, { std: STD_802_3, clause: '第5.4节、第6.3节' }],
    deviceMode: '设备', devices: [EQ.ybkc02],
    process: "子项1：平均内径依据 DL/T 802.1—2023 第8.2.1节，按 GB/T 8806 规定：在导管管体段距端口 ≥25mm 处，用内径卡尺沿截面均匀方向测量 4次，记录每次实测内径 dᵢ，保留1位小数（mm）。\n子项2：壁厚依据 DL/T 802.1—2023 第8.2.2节，使用精度 ≥0.02mm 的量具：在导管管体截面上旋转量具，找出并分别记录：最小实测壁厚 e_min，保留2位小数（mm）；最大实测壁厚 e_max，保留2位小数（mm）。\n子项3：长度依据 DL/T 802.1—2023 第8.2.3节，使用精度 ≥1mm 的量具：测量导管实测总长 L_m（含承口段），保留整数（mm）。带承口有效长度 L₁ = L_m − L₀（实测总长 − 承口深度均值），由系统自动计算，用于实际使用长度参考。\n子项4：不圆度依据 DL/T 802.1—2023 第8.2.4节，按 GB/T 8806 规定：在导管管体段距端口 ≥25mm 处的同一截面上，分别测量：实测最大内径 d_max，保留1位小数（mm）；实测最小内径 d_min，保留1位小数（mm）。\n子项5：承口平均内径（带承口专有）依据 DL/T 802.1—2023 第8.2.5.1节，按 GB/T 8806 规定：在导管承口中部位置，用内径卡尺沿截面均匀方向测量 4次，记录每次实测承口内径 dsᵢ，保留1位小数（mm）。\n子项6：最小承口深度（带承口专有）依据 DL/T 802.1—2023 第8.2.5.2节，按 GB/T 8806 规定：在承口端沿圆周方向均匀间隔测量 4次，记录每次实测承口深度 L₀ᵢ，保留1位小数（mm）。\n子项7：弯曲度依据 DL/T 802.1—2023 第8.2.6节，按 QB/T 2803 方法：截取 3根长度为1m 的试样，将每根平放于平台，用塞尺或间隙量具测量管体与平台之间的最大间隙 Δ_m，记录每根试样的最大间隙值，保留1位小数（mm）。",
    req: "长度：不应有负偏差；直管有效长度L₁=实测总长。\n平均内径：距端口≥25mm处用内径卡尺测4次取均值，偏差见DL/T 802.1—2023表3。\n壁厚：用精度≥0.02mm量具找最大/最小壁厚，最小壁厚≥eₙ，正偏差见DL/T 802.1—2023表4。\n不圆度：最大内径-最小内径，限值见DL/T 802.1—2023表3。\n弯曲度：取3根1m试样，弯曲度≤0.5%（DL/T 802.3—2023第5.4.3节）。",
    remark: '',
    hasSubItems: true, subItems: [{ name: '平均内径', code: 'ccjc_d' }, { name: '壁厚', code: 'ccjc_e' }, { name: '长度', code: 'ccjc_L' }, { name: '不圆度', code: 'ccjc_ov' }, { name: '弯曲度', code: 'ccjc_bow' }, { name: '最小承口深度', code: 'ccjc_L0' }],
    makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 1, specimenCode: '',
    coreMode: ''
  };
  PRESET["密度测量"] = {
    code: "mdcl", fee: '0', quality: "A",
    categories: ['出厂检验', '型式试验'],
    basis: [{ std: STD_1033, clause: '第5.1节' }, { std: STD_802_3, clause: '第5.5节、第6.4节' }, { std: STD_802_1, clause: '第8.3.1节' }],
    deviceMode: '设备', devices: [EQ.dens, EQ.dens2],
    process: "从导管管体上截取试样，制样要求（GB/T 1033.1—2008 第5.1.3节）：\n试样材料无气孔、尺寸适宜，能在容器中与器壁之间产生足够间隙、质量至少1g、表面光滑无凹陷，以减少气泡残留、共制备 3个试样，编号为试样1、2、3。\n浸渍液为蒸馏水，浸渍液密度低于试样密度（PVC-C 等导管材料密度均高于水）。\n测量过程：对 3个试样分别独立进行以下两步称量：\n第一步：空气中质量称量（m_S,A）：依据 GB/T 1033.1 第5.1.4.1节：用直径 ≤0.5mm 的细金属丝将试样悬挂，在空气中称量每个试样的质量 m_S,A，记录读数：质量 ≤10g：精确到 0.1mg；质量 >10g：精确到 1mg。保留4位小数（g）。\n第二步：浸渍液中表观质量称量（m_S,IL）：依据 GB/T 1033.1 第5.1.4.2节：将试样浸入 23±2℃ 的蒸馏水中，用细金属丝除去试样表面附着的气泡，在浸渍状态下称量每个试样的表观质量 m_S,IL，精确到 0.1mg，保留4位小数（g）。",
    req: "PVC-C ≤ 1.60 g/cm³；PVC-U ≤ 1.55 g/cm³；PVC-M ≤ 1.46 g/cm³；PVC-H ≤ 1.42 g/cm³\n每个样品至少进行3次测定，取平均值，结果保留小数点后三位（GB/T 1033.1 第5.1.4.5节）",
    remark: '',
    hasSubItems: false, subItems: [],
    makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 3, specimenCode: '',
    coreMode: ''
  };
  PRESET["环刚度"] = {
    code: "hgd", fee: '0', quality: "A",
    categories: ['出厂检验', '型式试验'],
    basis: [{ std: STD_9647, clause: '' }, { std: STD_802_3, clause: '第5.5节、第6.5.2节' }, { std: STD_802_1, clause: '第8.3.2节' }],
    deviceMode: '设备', devices: [EQ.pipe, EQ.ybkc03, EQ.oven],
    process: "依据 GB/T 9647—2015 第6章：在导管外表面沿轴向画一直线标记，截取 3根试样（a、b、c），端面垂直于轴线，试样平均长度 (300±10) mm。截取后至少陈化24h，试验前在 23±2℃ 环境下至少状态调节24h（GB/T 9647 第7章）。\n测量过程第一步：试样尺寸测量（试验前）：试样长度 Lₙ（3根各测量后录入1次）：按 GB/T 9647 第6.2.1节，每根试样沿圆周方向等分测量 3~6个长度值，取算术平均值后录入，精确到 1mm，保留整数。试样内径 dₙ（3根各测量后录入1次）：按 GB/T 9647 第6.3节，在试样长度中部截面处间隔45°依次测量 4次，取算术平均值后录入，精确到内径的0.5%，保留1位小数（mm）。\n第二步：80℃环境处理：将3根试样置于 (80±2)℃ 的烘箱中，保持 1小时。\n第三步：环刚度加载试验（取出后2min内完成）：依据 GB/T 9647—2015 第8章，从烘箱取出试样后，在2min内立即完成以下操作：\n① 施加预负荷 F₀：按 GB/T 9647 第8.4节公式(2)，先计算并施加预负荷：\n当 d_i ≤ 100mm 时：F₀ = 7.5 N；当 d_i > 100mm 时：F₀ = 250 × 10⁻⁶ × DN × Lₙ（N），圆整到1N。\n② 以恒定速率压缩至3%变形量，记录负荷：以恒定速率将试样压缩至垂直方向变形量 ΔY = d_i × 3%，记录此时的实测负荷 Fₙ，精确到试验负荷的2%，保留3位小数（kN）。对3根试样 a、b、c 各独立执行一次。",
    req: "PVC-C:SN8≥8,SN12≥12,SN16≥16（kN/m²）（80℃条件下环刚度要求与23℃相同等级值）注：DL/T802.3—2023表3要求\nPVC-C在80℃时环刚度≥对应SN值；附录B表B.1给出热压缩力对照参考值",
    remark: '',
    hasSubItems: false, subItems: [],
    makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 3, specimenCode: '',
    coreMode: ''
  };
  PRESET["30%压扁试验"] = {
    code: "pbsy", fee: '0', quality: "A",
    categories: ['出厂检验', '型式试验'],
    basis: [{ std: STD_802_3, clause: '第5.5节、第6.6节' }, { std: STD_802_1, clause: '第8.3.3节' }, { std: STD_9647, clause: '第6章' }],
    deviceMode: '设备', devices: [EQ.pipe, EQ.ybkc03],
    process: "参照 GB/T 9647—2015 第6章（与环刚度试验制样要求相同）：从导管上截取 3根试样，端面垂直于轴线，试样平均长度 (300±10) mm，截取后至少陈化24h，试验前在 23±2℃ 至少状态调节24h。\n对 3根试样分别独立操作，每根操作如下：\n第一步：安装试样：将试样水平放置于压力试验机的两平行压板之间，试样轴线与压板平行。\n第二步：计算目标变形量：根据试样实测内径，计算本次需压缩的目标垂直变形量：ΔYtarget=di×30%。\n第三步：施加压缩载荷：以 10±0.5 mm/min 的恒定速率匀速向下施加压缩载荷，持续压缩直至垂直方向变形量达到原内径的30%（即 ΔY_target）时，停止加载。\n第四步：记录压缩载荷 & 观察外观：在达到目标变形量时，同步进行两项记录：① 记录压缩载荷 F： 读取此时的压缩载荷值，保留3位小数（kN）。② 外观检查： 目视检查试样内壁和外壁，判断是否出现裂缝：合格：内壁和外壁均无裂缝；不合格：内壁或外壁出现任何裂缝。\n对3根试样逐一完成上述操作，分别记录各自的载荷和外观结论。",
    req: "PVC-C/PVC-U：加载至试样垂直方向变形量为原内径的30%时，记录压缩载荷和外观；试样内、外壁均无裂缝为合格。\nPVC-M/PVC-H：加载至试样两内壁相接触时（变形量=100%内径），记录压缩载荷和外观；试样内、外壁均无裂缝为合格。",
    remark: '',
    hasSubItems: false, subItems: [],
    makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 3, specimenCode: '',
    coreMode: ''
  };
  PRESET["落锤冲击"] = {
    code: "lccj", fee: '0', quality: "A",
    categories: ['型式试验'],
    basis: [{ std: STD_802_1, clause: '第8.3.6节' }, { std: STD_802_3, clause: '第5.5节、第6.9节' }],
    deviceMode: '设备', devices: [EQ.pipe, EQ.ybkc02, EQ.oven],
    process: "依据 DL/T 802.3—2023 第6.9节 / DL/T 802.1—2023 第8.3.6节 / GB/T 14152—2001：从导管上截取 10根试样，每根长度 (200±10) mm，端面垂直于轴线。预处理： 将10根试样在 (23±2)℃ 环境中放置 不少于4小时，然后立即进行冲击试验。\n采用 GB/T 14152—2001 时针旋转法，对10根试样逐根依次冲击，每根操作如下：\n第一步：安装试样：将试样水平放置于落锤冲击试验机的 V 形支架上，试样轴线水平，调整好支撑位置。\n第二步：调整落锤参数：安装 d90 锤头（冲头柱直径90mm），将落锤提升至 1.2±0.01 m 的冲击高度，选用与本次 DN 对应的冲锤质量（如 DN150 选 3.2kg）。\n第三步：冲击：按照时针旋转法，使落锤自由落下，对试样管顶部实施单次冲击。时针旋转法：每根试样冲击位置按等间距旋转，确保10根试样的冲击点均匀分布在圆周方向。\n第四步：观察记录结果：冲击后立即目视检查试样，判定结果：未破裂：试样管壁无贯穿性裂缝或破损；破裂：试样管壁出现贯穿性裂缝或碎裂。\n对10根试样依次完成，逐一记录每根的冲击结果（未破裂 / 破裂）。",
    req: "取10个试样，每个冲击一次，至少9个不破裂。\nPVC-C/PVC-U：d90锤头，预处理温度(23±2)℃≥4h，试样长(200±10)mm，高度(1.2±0.01)m。\nPVC-M/PVC-H：d25锤头，高度(2.0±0.01)m。",
    remark: '',
    hasSubItems: false, subItems: [],
    makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 10, specimenCode: '',
    coreMode: ''
  };
  PRESET["维卡软化温度"] = {
    code: "wkrh", fee: '0', quality: "A",
    categories: ['出厂检验', '型式试验'],
    basis: [{ std: STD_8802, clause: '' }, { std: STD_802_1, clause: '第8.4.1节' }, { std: STD_802_3, clause: '第5.5节、第6.11节' }],
    deviceMode: '设备', devices: [EQ.vicat, EQ.ybkc03],
    process: "依据 GB/T 8802—2001，从导管管体上截取平整试样：试样表面平整、平行，无飞边和毛刺；厚度 3~6.5 mm；共制备 2个试样，分别独立测定。\n试验过程：对 2个试样分别独立操作，每个操作如下：\n第一步：安装试样：将试样放置于维卡软化温度测定仪的加热浴（硅油或其他传热介质）中，确保试样水平放置，表面平整。\n第二步：安装压针：将压针头（截面积 1 mm² 的平顶压针）放置在试样表面中心位置，施加 10±0.2 N 的载荷于压针上。\n第三步：起始温度确认：确认加热浴温度处于 20~23℃（起始温度）。\n第四步：匀速升温：以 50±5 ℃/h 的速率（即每 6 min 升温 5±0.5℃）对加热浴匀速升温。\n第五步：记录软化温度：持续监测压针刺入深度，当压针头刺入试样表面 1 mm 深时，记录此刻的温度，即为该试样的维卡软化温度 T_V，保留1位小数（℃）。对2个试样各执行一次，分别记录 T_V₁、T_V₂。",
    req: "PVC-C ≥ 93℃结果以至少2个试样的算术平均值表示（GB/T 1633 第7.6节）",
    remark: '',
    hasSubItems: false, subItems: [],
    makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 2, specimenCode: '',
    coreMode: ''
  };
  PRESET['30％压扁试验'] = PRESET['30%压扁试验'];

  if (TID.CODE_BY_NAME) {
    TID.CODE_BY_NAME['颜色外观检查'] = 'ysywjc';
    TID.CODE_BY_NAME['尺寸检查'] = 'ccjc';
    TID.CODE_BY_NAME['密度测量'] = 'mdcl';
    TID.CODE_BY_NAME['环刚度'] = 'hgd';
    TID.CODE_BY_NAME['30%压扁试验'] = 'pbsy';
    TID.CODE_BY_NAME['30％压扁试验'] = 'pbsy';
    TID.CODE_BY_NAME['落锤冲击'] = 'lccj';
    TID.CODE_BY_NAME['维卡软化温度'] = 'wkrh';
  }

  /* ── 尺寸检查：直管无承口 / 带承口才有承口子项 ── */
  var SIZE_SOCK_SUB = '最小承口深度';
  function cloneJson(o) { return JSON.parse(JSON.stringify(o)); }
  function dropSockGroups(list) {
    return (list || []).filter(function (g) { return g.sub !== SIZE_SOCK_SUB; });
  }
  function dropSockPool(arr) {
    return (arr || []).filter(function (x) { return String(x).indexOf('承口') < 0; });
  }
  function dropSockCollect(cfg) {
    var out = {}, k;
    for (k in cfg) {
      if (!Object.prototype.hasOwnProperty.call(cfg, k)) continue;
      if (k === '_rev') { out[k] = cfg[k]; continue; }
      if (String(k).indexOf('承口') >= 0) continue;
      out[k] = cfg[k];
    }
    return out;
  }
  function dropSockJudge(j) {
    var out = cloneJson(j), k;
    delete out[SIZE_SOCK_SUB];
    if (out.__item__ && out.__item__.conditions) {
      out.__item__.conditions = out.__item__.conditions.filter(function (c) {
        return String(c.source || '').indexOf('承口') < 0;
      });
    }
    return out;
  }
  var SIZE_FULL = {
    M: cloneJson(SEED_M['尺寸检查']),
    C: cloneJson(SEED_C['尺寸检查']),
    N: cloneJson(SEED_N['尺寸检查']),
    J: cloneJson(SEED_J['尺寸检查']),
    COLLECT: cloneJson(SEED_COLLECT['尺寸检查']),
    POOL: cloneJson(PARAM_POOL['尺寸检查']),
    PRESET: cloneJson(PRESET['尺寸检查'])
  };
  var SIZE_STRAIGHT_PROC =
    '子项1：平均内径：\n依据 DL/T 802.1—2023 第8.2.1节，按 GB/T 8806 规定量具操作：在导管距端口 ≥25mm 处，用内径卡尺沿截面均匀方向测量 4次，记录每次实测内径 dᵢ，保留1位小数（mm）。\n' +
    '子项2：壁厚：依据 DL/T 802.1—2023 第8.2.2节，使用精度 ≥0.02mm 的量具，在导管截面上旋转量具，找出并记录：最小实测壁厚 e_min，保留2位小数（mm）；最大实测壁厚 e_max，保留2位小数（mm）。\n' +
    '子项3：长度：依据 DL/T 802.1—2023 第8.2.3节，使用精度 ≥1mm 的量具：沿导管轴向测量实测总长 L_m，保留整数（mm）。直管有效长度 L₁ = 实测总长 L_m（无承口，不需减去承口深度）。\n' +
    '子项4：不圆度：依据 DL/T 802.1—2023 第8.2.4节，按 GB/T 8806 规定：在导管距端口 ≥25mm 处的同一截面上，测量：实测最大内径 d_max，保留1位小数（mm）；实测最小内径 d_min，保留1位小数（mm）。\n' +
    '子项5：弯曲度：依据 DL/T 802.1—2023 第8.2.6节，按 QB/T 2803 方法：截取 3根长度为1m 的试样，将每根试样平放于平台，用塞尺或间隙量具测量管体与平台之间的最大间隙 Δ_m，记录每根试样的最大间隙值，保留1位小数（mm）。';
  var SIZE_STRAIGHT = {
    M: dropSockGroups(SIZE_FULL.M),
    C: dropSockGroups(SIZE_FULL.C),
    N: dropSockGroups(SIZE_FULL.N),
    J: dropSockJudge(SIZE_FULL.J),
    COLLECT: dropSockCollect(SIZE_FULL.COLLECT),
    POOL: {
      measured: dropSockPool(SIZE_FULL.POOL.measured),
      computed: dropSockPool(SIZE_FULL.POOL.computed),
      preset: (SIZE_FULL.POOL.preset || []).slice(),
      nominal: dropSockPool(SIZE_FULL.POOL.nominal)
    },
    PRESET: (function () {
      var p = cloneJson(SIZE_FULL.PRESET);
      p.process = SIZE_STRAIGHT_PROC;
      p.req = '长度：不应有负偏差；直管有效长度L₁=实测总长。\n平均内径：距端口≥25mm处用内径卡尺测4次取均值，偏差见DL/T 802.1—2023表3。\n壁厚：用精度≥0.02mm量具找最大/最小壁厚，最小壁厚≥eₙ，正偏差见DL/T 802.1—2023表4。\n不圆度：最大内径-最小内径，限值见DL/T 802.1—2023表3。\n弯曲度：取3根1m试样，弯曲度≤0.5%（DL/T 802.3—2023第5.4.3节）。';
      p.subItems = (p.subItems || []).filter(function (s) { return s.name !== SIZE_SOCK_SUB; });
      return p;
    })()
  };
  function isSpigotSample(ctx) {
    ctx = ctx || TID.ctx || {};
    var id = String(ctx.sampleId || '');
    if (id === 'ds-k') return true;
    if (id === 'ds-s') return false;
    var name = String(ctx.sampleName || (ctx.sample && ctx.sample.name) || '');
    if (/带承口/.test(name)) return true;
    if (/直管/.test(name)) return false;
    return false;
  }
  function applySizeCheckSeeds(ctx) {
    var pack = isSpigotSample(ctx) ? SIZE_FULL : SIZE_STRAIGHT;
    SEED_M['尺寸检查'] = cloneJson(pack.M);
    SEED_C['尺寸检查'] = cloneJson(pack.C);
    SEED_N['尺寸检查'] = cloneJson(pack.N);
    SEED_J['尺寸检查'] = cloneJson(pack.J);
    SEED_COLLECT['尺寸检查'] = cloneJson(pack.COLLECT);
    PARAM_POOL['尺寸检查'] = cloneJson(pack.POOL);
    PRESET['尺寸检查'] = cloneJson(pack.PRESET);
  }
  /* 默认先按直管（无承口）装载；打开抽屉时再按样品切换 */
  applySizeCheckSeeds({ sampleId: 'ds-s' });
  var _open = TID.open;
  TID.open = function (idx) {
    /* context() 在原 open 内赋值；先取一次再同步种子，保证 loadState 用到正确 PRESET */
    ensureOpenSeed(idx);
    return _open.call(TID, idx);
  };
  function ensureOpenSeed(idx) {
    try {
      var ctx = typeof TID.ctx === 'object' && TID.ctx ? TID.ctx : null;
      if (!ctx && typeof global !== 'undefined') {
        /* 轻量预读：与 drawer.context 同口径 */
        var sample = global.currentSample && global.currentSample();
        var pageState = global.state;
        ctx = {
          sample: sample,
          sampleId: pageState && pageState.selectedId ? String(pageState.selectedId) : '',
          sampleName: sample && sample.name ? sample.name : ''
        };
      }
      applySizeCheckSeeds(ctx);
    } catch (e) { /* ignore */ }
  }
  TID.applyConduitSizeSeeds = applySizeCheckSeeds;

})(typeof window !== 'undefined' ? window : this);
