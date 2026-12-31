/**
 * 试验项抽屉 · 试验参数 Tab 的「测量参数（实测值）」与「计算参数（计算值）」
 *
 * 对齐真实系统截图：行内编辑表格 + 拖拽排序 + 子项折叠分组 +
 * 修约规则编辑器（含条件映射）+ 计算公式编辑器（汇总统计型 / 算术表达式型）。
 *
 * 依赖 test-item-drawer.js（window.TID）与 test-item-params.js（window.TIDPU 共用工具）。
 */
(function (global) {
  'use strict';
  var TID = global.TID, U = global.TIDPU;
  var esc = U.esc, $ = U.$, clone = U.clone;

  var TYPES = ['数值', '文字', '下拉选项'];
  var BIND_DEFAULT = ['试验', '试样'];
  var STAT_TYPES = ['算术平均值', '最大值', '最小值', '中位数', '中间值', '标准差'];
  var OPS_NUM = U.OPS_NUM, OPS_ENUM = U.OPS_ENUM, OPS_TEXT = U.OPS_TEXT, VAR_KINDS = U.VAR_KINDS;
  var JOIN_OPS = U.JOIN_OPS || ['且', '或'];
  var LOGIC = U.LOGIC;

  /* ── 种子数据：取自参数配置文档与截图 ─────────────────────────── */
  function mkRound(mode, digits) {
    return { condOn: false, base: { mode: mode || '四舍六入五成双', digits: digits == null ? 2 : digits, interval: '0.01', direct: '' }, rules: [] };
  }
  function P1(name, code, o) {
    var r = { name: name, code: code, symbol: '', type: '数值', options: [], defVal: '', unit: '', times: 1, round: mkRound('四舍六入五成双'),
      visibility: 'always', when: null, required: true };
    Object.keys(o || {}).forEach(function (k) { r[k] = o[k]; });
    normalizeVisibility(r);
    return r;
  }
  function normalizeVisibility(p) {
    if (!p) return p;
    if (p.visibility !== 'when' && p.visibility !== 'always' && p.visibility !== 'never') {
      /* 兼容旧 show=false → 不显示 */
      p.visibility = (p.show === false) ? 'never' : 'always';
    }
    /* 兼容旧枚举：auto/always → true，never → false；缺省必填 */
    if (p.required === 'never' || p.required === false) p.required = false;
    else if (p.required === 'always' || p.required === 'auto' || p.required == null) p.required = true;
    else p.required = !!p.required;
    /* 不显示 → 必填强制关（隐藏项不校验，开关也不可再开） */
    if (p.visibility === 'never') p.required = false;
    /* 与历史「试验检测显示」字段同步，供采集配置等旧逻辑读取 */
    p.show = p.visibility !== 'never';
    if (p.visibility !== 'when') { p.when = null; return p; }
    var w = p.when || {};
    p.when = {
      source: String(w.source || ''),
      op: (w.op === '不符合' ? '不符合' : '符合'),
      values: Array.isArray(w.values) ? w.values.map(function (x) { return String(x || '').trim(); }).filter(Boolean) : []
    };
    return p;
  }
  /** valuesByName: { 参数名: 当前录入值 }；缺省按 defVal 预览 */
  function isParamVisible(p, valuesByName) {
    normalizeVisibility(p);
    if (!p || p.visibility === 'never') return false;
    if (p.visibility !== 'when' || !p.when) return true;
    var src = p.when.source;
    if (!src) return true;
    var cur = '';
    if (valuesByName && valuesByName[src] != null && valuesByName[src] !== '') cur = String(valuesByName[src]);
    else {
      var hit = findMeasureByName(src);
      cur = hit && hit.defVal != null ? String(hit.defVal) : '';
    }
    var hitVal = (p.when.values || []).indexOf(cur) >= 0;
    return p.when.op === '不符合' ? !hitVal : hitVal;
  }
  function isParamRequired(p, valuesByName) {
    normalizeVisibility(p);
    if (!isParamVisible(p, valuesByName)) return false; /* 隐藏 → 一律不校验 */
    return !!p.required;
  }
  /**
   * 检测页展示契约（方案 B）：
   * - 计算参数 show=false → 整列不出现
   * - 条件不满足 → 列保留，单元格置灰显示「/」，不计算、不参与判定
   * - 条件满足 → 正常计算展示
   */
  function entryParamState(p, valuesByName, kind) {
    normalizeVisibility(p);
    if (p && p.visibility === 'never') {
      return { mode: 'omit', display: '', compute: false, judge: false, muted: false };
    }
    if (!isParamVisible(p, valuesByName)) {
      /* 计算参数条件不满足 → 置灰「/」；实测参数 → 等同隐藏 */
      if (kind === 'c') {
        return { mode: 'muted', display: '/', compute: false, judge: false, muted: true };
      }
      return { mode: 'omit', display: '', compute: false, judge: false, muted: false };
    }
    return { mode: 'active', display: null, compute: true, judge: true, muted: false };
  }
  function findMeasureByName(name) {
    var hit = null;
    (TID.state && TID.state.measures || []).forEach(function (g) {
      (g.params || []).forEach(function (q) {
        if (hit) return;
        if (q.name === name) hit = q;
      });
    });
    return hit;
  }
  function enumMeasureOptions() {
    var out = [];
    (TID.state && TID.state.measures || []).forEach(function (g) {
      (g.params || []).forEach(function (q) {
        if (q.type === '下拉选项' && q.name) out.push(q);
      });
    });
    return out;
  }
  function visSummary(p) {
    normalizeVisibility(p);
    if (p.visibility === 'never') return '不显示';
    if (p.visibility !== 'when' || !p.when || !p.when.source) return '始终显示';
    return p.when.source + ' ' + (p.when.op || '符合') + ' ' + (p.when.values || []).join('、');
  }
  var SEED_M = {
    '导体直流电阻': [{ sub: '', params: [
      /* 编码/顺序对齐线上采集配置（计算顺序 3–7，覆盖开启） */
      P1('试样长度', 'dcdz_L', { symbol: 'L', unit: 'm' }),
      P1('试验温度', 'dcdz_T', { unit: '℃' }),
      P1('正向测量', 'dcdz_R_fwd', { symbol: 'R_fwd', unit: 'μΩ' }),
      P1('反向测量', 'dcdz_R_rev', { symbol: 'R_rev', unit: 'μΩ' }),
      P1('导体类型', 'dcdz_cond_type', { type: '下拉选项', options: ['不镀金属退火铜线', '镀金属退火铜线'], defVal: '不镀金属退火铜线', unit: '' })
    ] }],
    '结构尺寸检查— 导体&绝缘厚度&金属屏蔽': [
      { sub: '导体', params: [
        P1('导体结构', 'jgcc1_cdtj', { type: '下拉选项', options: ['实心导体', '非紧压绞合圆形', '紧压绞合圆形', '绞合成型'], defVal: '紧压绞合圆形' }),
        P1('导体单丝根数', 'jgcc1_nwire', { unit: '根' }),
        P1('导体直径', 'jgcc1_d', { unit: 'mm' })
      ] },
      { sub: '绝缘厚度测量', params: [ P1('绝缘各测量点厚度', 'jgcc1_t', { unit: 'mm', times: 6 }) ] },
      { sub: '金属屏蔽', params: [ P1('铜带厚度', 'jgcc1_tb', { unit: 'mm', times: 3, round: mkRound('四舍六入五成双', 2) }) ].concat(
        /* 标准 §16.10：5 个连续节距各测 1 次搭盖率 */
        [1, 2, 3, 4, 5].reduce(function (a, n) { return a.concat([
          P1('铜带宽度 ' + n, 'jgcc1_bw' + n, { symbol: 'b_w' + n, unit: 'mm', round: mkRound('四舍六入五成双', 1) }),
          P1('搭盖宽度 ' + n, 'jgcc1_ov' + n, { symbol: 'b_ov' + n, unit: 'mm', round: mkRound('四舍六入五成双', 1) })]); }, [])) }
    ],
    /* 方案 A：YJV / YJV22 共用「导体&绝缘厚度」（无金属屏蔽子项） */
    '结构尺寸检查— 导体&绝缘厚度': [
      { sub: '导体', params: [
        P1('导体结构', 'jgcc1_cdtj', { type: '下拉选项', options: ['实心导体', '非紧压绞合圆形', '紧压绞合圆形', '绞合成型'], defVal: '紧压绞合圆形' }),
        P1('导体单丝根数', 'jgcc1_nwire', { unit: '根' }),
        P1('导体直径', 'jgcc1_d', { unit: 'mm' })
      ] },
      { sub: '绝缘厚度测量', params: [ P1('绝缘各测量点厚度', 'jgcc1_t', { unit: 'mm', times: 6 }) ] }
    ],
    /* jgcc2：铜带厚度×3 + 5 组宽度/搭盖（对齐标准绕包搭盖率 5 节距） */
    '结构尺寸检查— 金属屏蔽': [{ sub: '', params: [
      P1('铜带厚度', 'jgcc2_tape_t', { symbol: 't_s', unit: 'mm', times: 3, round: mkRound('四舍六入五成双', 2) })
    ].concat([1, 2, 3, 4, 5].reduce(function (a, n) {
      return a.concat([
        P1('铜带宽度 ' + n, 'jgcc2_tape_w' + n, { symbol: 'b_w' + n, unit: 'mm', round: mkRound('四舍六入五成双', 1) }),
        P1('搭盖宽度 ' + n, 'jgcc2_overlap_w' + n, { symbol: 'b_ov' + n, unit: 'mm', round: mkRound('四舍六入五成双', 1) })
      ]);
    }, [])) }],
    /* 线上 YJV/YJV22 非金属护套老化前机械性能（YJV22 完整字段） */
    '非金属护套老化前机械性能': [{ sub: '', params: [
      P1('试片原始标距', 'lhjx_sh_L0', { symbol: 'L₀', unit: 'mm', times: 1, round: mkRound('四舍五入', 1) }),
      P1('试片宽度', 'lhjx_sh_W', { symbol: 'W', unit: 'mm', times: 1, round: mkRound('四舍六入五成双', 1) }),
      P1('试样厚度测量值', 'lhjx_sh_H', { symbol: 'H', unit: 'mm', times: 3, round: mkRound('四舍六入五成双', 2) }),
      P1('断裂时最大力', 'lhjx_sh_F', { symbol: 'F', unit: 'N', times: 1, round: mkRound('四舍六入五成双', 1) }),
      P1('断裂时标距长度', 'lhjx_sh_L', { symbol: 'Lu', unit: 'mm', times: 1, round: mkRound('四舍六入五成双', 1) })
    ] }],
    /* 线上 YJV22 XLPE 热延伸：宽度/厚度/L₀/L₁/L₂ */
    'XLPE绝缘的热延伸试验': [{ sub: '', params: [
      P1('施加负荷前标距', 'rysj_L0', { symbol: 'L₀', unit: 'mm', times: 1, round: mkRound('四舍六入五成双', 1) }),
      P1('试片宽度', 'rysj_W', { symbol: 'W', unit: 'mm', times: 1, round: mkRound('四舍六入五成双', 1) }),
      P1('试片厚度测量值', 'rysj_H', { symbol: 'H', unit: 'mm', times: 3, round: mkRound('四舍六入五成双', 1) }),
      P1('施加负荷15min后标距', 'rysj_L1', { symbol: 'L₁', unit: 'mm', times: 1, round: mkRound('四舍六入五成双', 1) }),
      P1('冷却后标距', 'rysj_L2', { symbol: 'L₂', unit: 'mm', times: 1, round: mkRound('四舍六入五成双', 1) })
    ] }],
    /* 线上 sssy：处理后标志间长 L₁（L₀ 在控制参数预设） */
    'XLPE绝缘的收缩试验': [{ sub: '', params: [
      P1('处理后标志间长', 'xls_L1', { symbol: 'L₁', unit: 'mm', times: 1, round: mkRound('四舍六入五成双', 1) })
    ] }],
    /* YJV jgcc3a：与 YJV22「非金属护套厚度测量」子项同一套实测参数 */
    '结构尺寸检查— 非金属护套': [{ sub: '', params: [
      P1('金属屏蔽层金属带包裹方式', 'jgcc3a_shield_wrap', {
        type: '下拉选项',
        options: ['单根金属带重叠绕包', '金属带纵包', '双层金属带间隙绕包'],
        defVal: '双层金属带间隙绕包', unit: ''
      }),
      P1('金属带根数', 'jgcc3a_shield_n', { symbol: 'n_s', unit: '根', times: 1, round: mkRound('四舍六入五成双', 1) }),
      P1('外护套各测量点厚度', 'jgcc3_ts_i', { symbol: 'tₛᵢ', unit: 'mm', times: 6, round: mkRound('四舍六入五成双', 2) })
    ] }],
    /* 线上 YJV22 jgcc3b：金属铠装 + 非金属护套厚度测量 */
    '结构尺寸检查— 非金属护套&钢带铠装': [
      { sub: '金属铠装', params: [
        P1('钢带实测厚度', 'jgcc3b_ab_t', { symbol: 't_a', unit: 'mm', times: 2, round: mkRound('四舍六入五成双', 2) }),
        P1('铠装宽度', 'jgcc3b_ab_w', { unit: 'mm', times: 1, round: mkRound('四舍五入', 1) }),
        P1('钢带间隙宽度 1', 'jgcc3b_ab_g1', { unit: 'mm', times: 1, round: mkRound('四舍五入', 1) }),
        P1('钢带间隙宽度 2', 'jgcc3b_ab_g2', { unit: 'mm', times: 1, round: mkRound('四舍五入', 1) }),
        P1('钢带间隙宽度 3', 'jgcc3b_ab_g3', { unit: 'mm', times: 1, round: mkRound('四舍五入', 1) }),
        P1('钢带间隙宽度 4', 'jgcc3b_ab_g4', { unit: 'mm', times: 1, round: mkRound('四舍五入', 1) }),
        P1('钢带间隙宽度 5', 'jgcc3b_ab_g5', { unit: 'mm', times: 1, round: mkRound('四舍五入', 1) })
      ] },
      { sub: '非金属护套厚度测量', params: [
        P1('金属屏蔽层金属带包裹方式', 'jgcc3b_shield_wrap', {
          type: '下拉选项',
          options: ['单根金属带重叠绕包', '金属带纵包', '双层金属带间隙绕包'],
          defVal: '双层金属带间隙绕包', unit: ''
        }),
        P1('金属带根数', 'jgcc3b_shield_n', { symbol: 'n_s', unit: '根', times: 1, round: mkRound('四舍六入五成双', 1) }),
        P1('外护套各测量点厚度', 'jgcc3_ts_i', { symbol: 'tₛᵢ', unit: 'mm', times: 6, round: mkRound('四舍六入五成双', 2) })
      ] }
    ]
  };
  /* 线上 YJV/YJV22 老化前绝缘机械性能 */
  SEED_M['老化前绝缘的机械性能试验'] = [{ sub: '', params: [
    P1('试样宽度', 'lhjx_ins_W', { symbol: 'W', unit: 'mm', times: 1, round: mkRound('四舍六入五成双', 1) }),
    P1('试样厚度', 'lhjx_ins_H', { symbol: 'H', unit: 'mm', times: 3, round: mkRound('四舍六入五成双', 1) }),
    P1('断裂时最大力', 'lhjx_ins_F', { symbol: 'Fm', unit: 'N', times: 1, round: mkRound('四舍六入五成双', 1) }),
    P1('断裂时标距长度', 'lhjx_ins_L', { symbol: 'Lu', unit: 'mm', times: 1, round: mkRound('四舍六入五成双', 1) })
  ] }];
  SEED_M['非金属护套老化前的机械性能试验'] = SEED_M['非金属护套老化前机械性能'];
  /* 落锤冲击：对齐线上「各试样冲击结果」（未破裂|破裂），供结果判定计数型统计 */
  SEED_M['落锤冲击'] = [{ sub: '', params: [
    P1('各试样冲击结果', 'lccj_ri', {
      type: '下拉选项',
      options: ['未破裂', '破裂'],
      defVal: '未破裂',
      unit: '',
      times: 10
    })
  ] }];
  /* DL/T 1476 线缆成组直流电阻·第一种配法：测量参数只配一套；
   * 多端靠试验信息「试样数量」展开检测行（每行换线鼻对），不要再配 线鼻对1..N */
  SEED_M['线缆成组直流电阻试验'] = [{ sub: '', params: [
    P1('线鼻对', 'jdx_pair', {
      type: '下拉选项',
      options: ['接地端－A', '接地端－B', '接地端－C', '接地端－汇流夹', 'A－B', 'B－C', 'A－C'],
      defVal: '接地端－A', unit: ''
    }),
    P1('电缆长度', 'jdx_L', { symbol: 'L', unit: 'm', round: mkRound('四舍六入五成双', 2) }),
    P1('直流电阻', 'jdx_R', { symbol: 'R', unit: 'mΩ', round: mkRound('四舍六入五成双', 2) })
  ] }];
  /** 铜带搭盖率：引用公式库 F-004，按节距 n 映射实测宽度/搭盖宽度 */
  function overlapRateExpr(n, testName) {
    return {
      binding: '计算参数层级',
      formula: '[F-004 v1] 铜带搭盖率：K = (b_ov / b_w) × 100%',
      formulaRef: {
        formulaId: 'F-004',
        version: 1,
        formulaName: '铜带搭盖率',
        mapping: {
          b_ov: { targetTest: testName, targetKind: '实测值', targetName: '搭盖宽度 ' + n + '(mm)', status: '已映射' },
          b_w: { targetTest: testName, targetKind: '实测值', targetName: '铜带宽度 ' + n + '(mm)', status: '已映射' }
        }
      }
    };
  }
  var SEED_C = {
    /* 计算值名称一律「名称+符号(单位)」，与 PARAM_POOL 和判定侧引用同一串字，三处不再各写一套 */
    '导体直流电阻': [{ sub: '', params: [
      /* 线上：平均值(Rt) 计算顺序=8、20℃电阻=9；绑定层级=线芯 */
      C1('平均值', 'dcdz_R_avg', { symbol: 'Rt', unit: 'μΩ', bind: '线芯', calcType: '汇总统计型',
        stat: { kind: '算术平均值', sources: ['正向测量R_fwd(μΩ)', '反向测量R_rev(μΩ)'],
          source: '正向测量R_fwd(μΩ)、反向测量R_rev(μΩ)' } }),
      C1('20℃导体直流电阻', 'dcdz_R20', { symbol: 'R₂₀', unit: 'Ω/km', bind: '线芯', calcType: '算术表达式型',
        /* 限值小到 0.0176 Ω/km，保留 4 位小数；R_t 取正反向平均值，μΩ→Ω 由计算侧按符号单位换算 */
        round: mkRound('四舍六入五成双', 4),
        expr: { binding: '计算参数层级', formula: '[F-002 v1] 导体 20℃ 直流电阻换算：R₂₀ = Rₜ × (1000 / L) / [1 + α₂₀ × (T − 20)]',
          formulaRef: { formulaId: 'F-002', version: 1, formulaName: '导体 20℃ 直流电阻换算',
          mapping: {
            R_t: { targetTest: '导体直流电阻', targetKind: '计算值', targetName: '平均值Rt(μΩ)', status: '已映射' },
            L: { targetTest: '导体直流电阻', targetKind: '实测值', targetName: '试样长度(m)', status: '自动匹配' },
            'α_20': { targetTest: '导体直流电阻', targetKind: '预设值', targetName: '温度系数(/℃)', status: '自动匹配' },
            T: { targetTest: '导体直流电阻', targetKind: '实测值', targetName: '试验温度(℃)', status: '自动匹配' }
          } } } })
    ] }],
    '非金属护套老化前机械性能': [{ sub: '', params: [
      C1('试样最小厚度', 'lhjx_sh_Hmin', { symbol: 'H_min', unit: 'mm', bind: '试样', calcType: '汇总统计型',
        stat: { kind: '最小值', sources: ['试样厚度测量值H(mm)'], source: '试样厚度测量值H(mm)' }, round: mkRound('四舍六入五成双', 2) }),
      C1('试片截面积', 'lhjx_sh_A', { symbol: 'A₀', unit: 'mm²', bind: '试样', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: 'W(mm)*H_min(mm)' }, round: mkRound('四舍六入五成双', 2) }),
      C1('抗张强度', 'lhjx_sh_sig', { symbol: 'σ', unit: 'N/mm²', bind: '试样', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: 'F(N)/A₀(mm²)' }, round: mkRound('四舍六入五成双', 2) }),
      C1('抗张强度中间值', 'lhjx_sh_sig_med', { symbol: 'σ_med', unit: 'N/mm²', bind: '试验', calcType: '汇总统计型',
        stat: { kind: '中间值', sources: ['抗张强度σ(N/mm²)'], source: '抗张强度σ(N/mm²)' }, round: mkRound('四舍六入五成双', 2) }),
      C1('断裂伸长率', 'lhjx_sh_eps', { symbol: 'ε', unit: '%', bind: '试样', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: '(Lu(mm)-L₀(mm))/L₀(mm)*100' }, round: mkRound('四舍六入五成双', 1) }),
      C1('断裂伸长率中间值', 'lhjx_sh_eps_med', { symbol: 'ε_med', unit: '%', bind: '试验', calcType: '汇总统计型',
        stat: { kind: '中间值', sources: ['断裂伸长率ε(%)'], source: '断裂伸长率ε(%)' }, round: mkRound('四舍六入五成双', 1) })
    ] }],
    'XLPE绝缘的热延伸试验': [{ sub: '', params: [
      C1('试片厚度最小值', 'rysj_Hmin', { symbol: 'H_min', unit: 'mm', bind: '试样', calcType: '汇总统计型',
        stat: { kind: '最小值', sources: ['试片厚度测量值H(mm)'], source: '试片厚度测量值H(mm)' }, round: mkRound('四舍六入五成双', 1) }),
      C1('试片截面积', 'rysj_A', { symbol: 'A₀', unit: 'mm²', bind: '试样', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: 'W(mm)*H_min(mm)' }, round: mkRound('四舍六入五成双', 2) }),
      C1('试验负载', 'rysj_F', { symbol: 'F', unit: 'N', bind: '试样', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: 'A₀(mm²)*σ_load(N/mm²)*1000/9.8' }, round: mkRound('四舍六入五成双', 2) }),
      C1('负荷下伸长率', 'rysj_eps_load', { symbol: 'ε_load', unit: '%', bind: '试样', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: '(L₁(mm)-L₀(mm))/L₀(mm)*100' }, round: mkRound('四舍六入五成双', 1) }),
      C1('负荷下伸长率平均值', 'rysj_eps_load_avg', { symbol: 'ε_load_avg', unit: '%', bind: '线芯', calcType: '汇总统计型',
        stat: { kind: '算术平均值', sources: ['负荷下伸长率ε_load(%)'], source: '负荷下伸长率ε_load(%)' }, round: mkRound('四舍六入五成双', 1) }),
      C1('冷却后永久伸长率', 'rysj_eps_perm', { symbol: 'ε_perm', unit: '%', bind: '试样', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: '(L₂(mm)-L₀(mm))/L₀(mm)*100' }, round: mkRound('四舍六入五成双', 1) }),
      C1('冷却后永久伸长率平均值', 'rysj_eps_perm_avg', { symbol: 'ε_perm_avg', unit: '%', bind: '线芯', calcType: '汇总统计型',
        stat: { kind: '算术平均值', sources: ['冷却后永久伸长率ε_perm(%)'], source: '冷却后永久伸长率ε_perm(%)' }, round: mkRound('四舍六入五成双', 1) })
    ] }],
    /* YJV jgcc3a：沿用 YJV22 的 S_m→D_c→D_f→D_B；无铠装，去掉隔离套、包带垫层、附加垫层和铠装层，D_os 直接取 D_B */
    '结构尺寸检查— 非金属护套': [{ sub: '', params: [
      /* GB/T 12706.2 附录 A：S_m = 金属带根数 × 单根金属带标称厚度 × 单根金属带宽度 */
      C1('金属屏蔽标称截面积', 'jgcc3a_Sm', { symbol: 'S_m', unit: 'mm²', bind: '试验', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: '[F-006 v1] 金属屏蔽标称截面积：S_m = n_s × t_s_nom × b_w_avg',
          formulaRef: { formulaId: 'F-006', version: 1, formulaName: '金属屏蔽标称截面积',
            mapping: {
              n_s: { targetTest: '结构尺寸检查— 非金属护套', targetKind: '实测值', targetName: '金属带根数n_s(根)', status: '已映射' },
              t_s_nom: { targetTest: '结构尺寸检查— 金属屏蔽', targetKind: '标称值', targetName: '铜带标称厚度t_s_nom(mm)', status: '已映射' },
              b_w_avg: { targetTest: '结构尺寸检查— 金属屏蔽', targetKind: '计算值', targetName: '铜带宽度均值b_w_avg(mm)', status: '已映射' }
            } } },
        round: mkRound('四舍六入五成双', 2) }),
      C1('绝缘线芯假设直径', 'jgcc3a_Dc', { symbol: 'D_c', unit: 'mm', bind: '试验', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: 'd_L(mm)+2*t_in(mm)+3.0+Δd_S(mm)' }, round: mkRound('四舍六入五成双', 1) }),
      C1('缆芯假设直径', 'jgcc3a_Df', { symbol: 'D_f', unit: 'mm', bind: '试验', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: 'K*D_c(mm)' }, round: mkRound('四舍六入五成双', 1) }),
      C1('内衬层假设直径', 'jgcc3a_DB', { symbol: 'D_B', unit: 'mm', bind: '试验', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: 'D_f(mm)+2*t_B(mm)' }, round: mkRound('四舍六入五成双', 2) }),
      C1('挤包外护套前假设直径', 'jgcc3a_Dos', { symbol: 'D_os', unit: 'mm', bind: '试验', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: 'D_B(mm)' }, round: mkRound('四舍六入五成双', 1) }),
      C1('外护套厚度最小值', 'jgcc3a_tsmin', { symbol: 't_s,min', unit: 'mm', bind: '试验', calcType: '汇总统计型',
        stat: { source: '外护套各测量点厚度tₛᵢ(mm)', kind: '最小值' }, round: mkRound('四舍六入五成双', 2) })
    ] }],
    '结构尺寸检查— 导体&绝缘厚度&金属屏蔽': [{ sub: '导体', params: [] }, { sub: '绝缘厚度测量', params: [
      C1('绝缘厚度最小值', 'jgcc1_tmin', { unit: 'mm', bind: '线芯', calcType: '汇总统计型', stat: { source: '绝缘各测量点厚度(mm)', kind: '最小值' } }),
      C1('绝缘厚度最大值', 'jgcc1_tmax', { unit: 'mm', bind: '线芯', calcType: '汇总统计型', stat: { source: '绝缘各测量点厚度(mm)', kind: '最大值' } }),
      C1('偏心率', 'jgcc1_ecc', {
        unit: '%',
        bind: '线芯',
        calcType: '算术表达式型',
        expr: {
          binding: '计算参数层级',
          formula: '[F-001 v1] 绝缘偏心率：e = (t_max − t_min) / t_max × 100%',
          formulaRef: {
            formulaId: 'F-001',
            version: 1,
            formulaName: '绝缘偏心率',
            mapping: {
              t_max: { targetTest: '结构尺寸检查— 导体&绝缘厚度&金属屏蔽', targetKind: '计算值', targetName: '绝缘厚度最大值(mm)', status: '自动匹配' },
              t_min: { targetTest: '结构尺寸检查— 导体&绝缘厚度&金属屏蔽', targetKind: '计算值', targetName: '绝缘厚度最小值(mm)', status: '自动匹配' },
              '100': { targetKind: '常量', targetName: '100', status: '常量' }
            }
          }
        }
      })
    ] }, { sub: '金属屏蔽', params: [
      C1('铜带厚度最小值', 'jgcc1_tbmin', { symbol: 't_s,min', unit: 'mm', bind: '试样', calcType: '汇总统计型',
        stat: { source: '铜带厚度(mm)', kind: '最小值' }, round: mkRound('四舍六入五成双', 2) }),
      C1('铜带宽度均值', 'jgcc1_bwavg', { symbol: 'b_w_avg', unit: 'mm', bind: '试样', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: '(铜带宽度 1 + 铜带宽度 2 + 铜带宽度 3 + 铜带宽度 4 + 铜带宽度 5) / 5' }, round: mkRound('四舍六入五成双', 1) }),
      C1('搭盖率 1', 'jgcc1_r1', { symbol: 'η1', unit: '%', bind: '试样', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: '搭盖宽度 1 / 铜带宽度 1 × 100' }, round: mkRound('四舍六入五成双', 1) }),
      C1('搭盖率 2', 'jgcc1_r2', { symbol: 'η2', unit: '%', bind: '试样', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: '搭盖宽度 2 / 铜带宽度 2 × 100' }, round: mkRound('四舍六入五成双', 1) }),
      C1('搭盖率 3', 'jgcc1_r3', { symbol: 'η3', unit: '%', bind: '试样', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: '搭盖宽度 3 / 铜带宽度 3 × 100' }, round: mkRound('四舍六入五成双', 1) }),
      C1('搭盖率 4', 'jgcc1_r4', { symbol: 'η4', unit: '%', bind: '试样', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: '搭盖宽度 4 / 铜带宽度 4 × 100' }, round: mkRound('四舍六入五成双', 1) }),
      C1('搭盖率 5', 'jgcc1_r5', { symbol: 'η5', unit: '%', bind: '试样', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: '搭盖宽度 5 / 铜带宽度 5 × 100' }, round: mkRound('四舍六入五成双', 1) }),
      C1('搭盖率平均值', 'jgcc1_ravg', { symbol: 'η_avg', unit: '%', bind: '试验', calcType: '汇总统计型',
        stat: { kind: '算术平均值', sources: ['搭盖率 1(%)', '搭盖率 2(%)', '搭盖率 3(%)', '搭盖率 4(%)', '搭盖率 5(%)'],
          source: '搭盖率 1(%)、搭盖率 2(%)、搭盖率 3(%)、搭盖率 4(%)、搭盖率 5(%)' }, round: mkRound('四舍六入五成双', 1) }),
      C1('搭盖率最小值', 'jgcc1_rmin', { symbol: 'η_min', unit: '%', bind: '试验', calcType: '汇总统计型',
        stat: { kind: '最小值', sources: ['搭盖率 1(%)', '搭盖率 2(%)', '搭盖率 3(%)', '搭盖率 4(%)', '搭盖率 5(%)'],
          source: '搭盖率 1(%)、搭盖率 2(%)、搭盖率 3(%)、搭盖率 4(%)、搭盖率 5(%)' }, round: mkRound('四舍六入五成双', 1) })
    ] }],
    '结构尺寸检查— 导体&绝缘厚度': [{ sub: '导体', params: [] }, { sub: '绝缘厚度测量', params: [
      C1('绝缘厚度最小值', 'jgcc1_tmin', { unit: 'mm', bind: '线芯', calcType: '汇总统计型', stat: { source: '绝缘各测量点厚度(mm)', kind: '最小值' } }),
      C1('绝缘厚度最大值', 'jgcc1_tmax', { unit: 'mm', bind: '线芯', calcType: '汇总统计型', stat: { source: '绝缘各测量点厚度(mm)', kind: '最大值' } }),
      C1('偏心率', 'jgcc1_ecc', {
        unit: '%',
        bind: '线芯',
        calcType: '算术表达式型',
        expr: {
          binding: '计算参数层级',
          formula: '[F-001 v1] 绝缘偏心率：e = (t_max − t_min) / t_max × 100%',
          formulaRef: {
            formulaId: 'F-001',
            version: 1,
            formulaName: '绝缘偏心率',
            mapping: {
              t_max: { targetTest: '结构尺寸检查— 导体&绝缘厚度', targetKind: '计算值', targetName: '绝缘厚度最大值(mm)', status: '自动匹配' },
              t_min: { targetTest: '结构尺寸检查— 导体&绝缘厚度', targetKind: '计算值', targetName: '绝缘厚度最小值(mm)', status: '自动匹配' },
              '100': { targetKind: '常量', targetName: '100', status: '常量' }
            }
          }
        }
      })
    ] }],
    /* YJV「结构尺寸检查— 金属屏蔽」：5 节距搭盖率（对齐标准 §16.10）+ 均值/最小值 */
    '结构尺寸检查— 金属屏蔽': [{ sub: '', params: [
      C1('铜带厚度最小值', 'jgcc2_tape_t_min', { symbol: 't_s_min', unit: 'mm', bind: '试样', calcType: '汇总统计型',
        stat: { source: '铜带厚度(mm)', kind: '最小值' }, round: mkRound('四舍六入五成双', 2) }),
      C1('铜带宽度均值', 'jgcc2_tape_w_avg', { symbol: 'b_w_avg', unit: 'mm', bind: '试样', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: '(铜带宽度 1 + 铜带宽度 2 + 铜带宽度 3 + 铜带宽度 4 + 铜带宽度 5) / 5' }, round: mkRound('四舍六入五成双', 1) }),
      C1('搭盖率 1', 'jgcc2_rate1', { symbol: 'η1', unit: '%', bind: '试样', calcType: '算术表达式型',
        expr: overlapRateExpr(1, '结构尺寸检查— 金属屏蔽'), round: mkRound('四舍六入五成双', 1) }),
      C1('搭盖率 2', 'jgcc2_rate2', { symbol: 'η2', unit: '%', bind: '试样', calcType: '算术表达式型',
        expr: overlapRateExpr(2, '结构尺寸检查— 金属屏蔽'), round: mkRound('四舍六入五成双', 1) }),
      C1('搭盖率 3', 'jgcc2_rate3', { symbol: 'η3', unit: '%', bind: '试样', calcType: '算术表达式型',
        expr: overlapRateExpr(3, '结构尺寸检查— 金属屏蔽'), round: mkRound('四舍六入五成双', 1) }),
      C1('搭盖率 4', 'jgcc2_rate4', { symbol: 'η4', unit: '%', bind: '试样', calcType: '算术表达式型',
        expr: overlapRateExpr(4, '结构尺寸检查— 金属屏蔽'), round: mkRound('四舍六入五成双', 1) }),
      C1('搭盖率 5', 'jgcc2_rate5', { symbol: 'η5', unit: '%', bind: '试样', calcType: '算术表达式型',
        expr: overlapRateExpr(5, '结构尺寸检查— 金属屏蔽'), round: mkRound('四舍六入五成双', 1) }),
      C1('搭盖率平均值', 'jgcc2_rate_avg', { symbol: 'η_avg', unit: '%', bind: '试验', calcType: '汇总统计型',
        stat: { kind: '算术平均值', sources: ['搭盖率 1(%)', '搭盖率 2(%)', '搭盖率 3(%)', '搭盖率 4(%)', '搭盖率 5(%)'],
          source: '搭盖率 1(%)、搭盖率 2(%)、搭盖率 3(%)、搭盖率 4(%)、搭盖率 5(%)' }, round: mkRound('四舍六入五成双', 1) }),
      C1('搭盖率最小值', 'jgcc2_rate_min', { symbol: 'η_min', unit: '%', bind: '试验', calcType: '汇总统计型',
        stat: { kind: '最小值', sources: ['搭盖率 1(%)', '搭盖率 2(%)', '搭盖率 3(%)', '搭盖率 4(%)', '搭盖率 5(%)'],
          source: '搭盖率 1(%)、搭盖率 2(%)、搭盖率 3(%)、搭盖率 4(%)、搭盖率 5(%)' }, round: mkRound('四舍六入五成双', 1) })
    ] }],
    'XLPE绝缘的收缩试验': [{ sub: '', params: [
      C1('绝缘收缩率', 'xls_rate', { symbol: '', unit: '%', bind: '试样', calcType: '算术表达式型',
        expr: { binding: '计算参数层级', formula: '(L₀(mm)-L₁(mm))/L₀(mm)*100' },
        round: mkRound('四舍六入五成双', 1) })
    ] }],
    '结构尺寸检查— 非金属护套&钢带铠装': [
      { sub: '金属铠装', params: [
        C1('钢带平均厚度', 'jgcc3b_ta_avg', { symbol: 't_a_avg', unit: 'mm', bind: '试样', calcType: '汇总统计型',
          stat: { source: '钢带实测厚度t_a(mm)', kind: '算术平均值' }, round: mkRound('四舍六入五成双', 2) }),
        C1('间隙率 1', 'jgcc3b_g1', { unit: '%', bind: '试样', calcType: '算术表达式型',
          expr: { binding: '计算参数层级', formula: '钢带间隙宽度 1(mm)/铠装宽度(mm)*100' }, round: mkRound('四舍五入', 1) }),
        C1('间隙率 2', 'jgcc3b_g2', { unit: '%', bind: '试样', calcType: '算术表达式型',
          expr: { binding: '计算参数层级', formula: '钢带间隙宽度 2(mm)/铠装宽度(mm)*100' }, round: mkRound('四舍五入', 1) }),
        C1('间隙率 3', 'jgcc3b_g3', { unit: '%', bind: '试样', calcType: '算术表达式型',
          expr: { binding: '计算参数层级', formula: '钢带间隙宽度 3(mm)/铠装宽度(mm)*100' }, round: mkRound('四舍五入', 1) }),
        C1('间隙率 4', 'jgcc3b_g4', { unit: '%', bind: '试样', calcType: '算术表达式型',
          expr: { binding: '计算参数层级', formula: '钢带间隙宽度 4(mm)/铠装宽度(mm)*100' }, round: mkRound('四舍五入', 1) }),
        C1('间隙率 5', 'jgcc3b_g5', { unit: '%', bind: '试样', calcType: '算术表达式型',
          expr: { binding: '计算参数层级', formula: '钢带间隙宽度 5(mm)/铠装宽度(mm)*100' }, round: mkRound('四舍五入', 1) }),
        C1('间隙率平均值', 'jgcc3b_gavg', { unit: '%', bind: '试验', calcType: '算术表达式型',
          expr: { binding: '计算参数层级', formula: '(间隙率 1(%)+间隙率 2(%)+间隙率 3(%)+间隙率 4(%)+间隙率 5(%))/5' },
          round: mkRound('四舍五入', 1) })
      ] },
      { sub: '非金属护套厚度测量', params: [
        /* GB/T 12706.2 附录 A：S_m 取单根金属带标称厚度 */
        C1('金属屏蔽标称截面积', 'jgcc3b_Sm', { symbol: 'S_m', unit: 'mm²', bind: '试验', calcType: '算术表达式型',
          expr: { binding: '计算参数层级', formula: 'n_s(根)*t_s_nom(mm)*b_w_avg(mm)' }, round: mkRound('四舍六入五成双', 2) }),
        C1('绝缘线芯假设直径', 'jgcc3b_Dc', { symbol: 'D_c', unit: 'mm', bind: '试验', calcType: '算术表达式型',
          expr: { binding: '计算参数层级', formula: 'd_L(mm)+2*t_in(mm)+3.0+Δd_S(mm)' }, round: mkRound('四舍六入五成双', 1) }),
        C1('缆芯假设直径', 'jgcc3b_Df', { symbol: 'D_f', unit: 'mm', bind: '试验', calcType: '算术表达式型',
          expr: { binding: '计算参数层级', formula: 'K*D_c(mm)' }, round: mkRound('四舍六入五成双', 1) }),
        C1('内衬层假设直径', 'jgcc3b_DB', { symbol: 'D_B', unit: 'mm', bind: '试验', calcType: '算术表达式型',
          expr: { binding: '计算参数层级', formula: 'D_f(mm)+2*t_B(mm)' }, round: mkRound('四舍六入五成双', 2) }),
        C1('隔离套标称厚度', 'jgcc3b_tss', { symbol: 't_ss', unit: 'mm', bind: '试验', calcType: '算术表达式型',
          expr: { binding: '计算参数层级', formula: '0.02*D_B(mm)+0.6' }, round: mkRound('四舍六入五成双', 1) }),
        C1('隔离套假设直径', 'jgcc3b_Ds', { symbol: 'D_s', unit: 'mm', bind: '试验', calcType: '算术表达式型',
          expr: { binding: '计算参数层级', formula: 'D_B(mm)+2*t_ss(mm)' }, round: mkRound('四舍六入五成双', 1) }),
        C1('包带垫层假设直径', 'jgcc3b_DLb', { symbol: 'D_Lb', unit: 'mm', bind: '试验', calcType: '算术表达式型',
          expr: { binding: '计算参数层级', formula: 'D_s(mm)+2*1.5' }, round: mkRound('四舍六入五成双', 1) }),
        C1('铠装前综合假设直径', 'jgcc3b_DA', { symbol: 'D_A', unit: 'mm', bind: '试验', calcType: '算术表达式型',
          expr: { binding: '计算参数层级', formula: 'D_Lb(mm)+ΔD_pad(mm)' }, round: mkRound('四舍六入五成双', 1) }),
        C1('铠装后假设直径', 'jgcc3b_Dafter', { symbol: 'D_after', unit: 'mm', bind: '试验', calcType: '算术表达式型',
          expr: { binding: '计算参数层级', formula: 'D_A(mm)+4*t_b(mm)' }, round: mkRound('四舍六入五成双', 1) }),
        C1('挤包外护套前假设直径', 'jgcc3b_Dos', { symbol: 'D_os', unit: 'mm', bind: '试验', calcType: '算术表达式型',
          expr: { binding: '计算参数层级', formula: 'D_after(mm)' }, round: mkRound('四舍六入五成双', 1) }),
        C1('外护套厚度最小值', 'jgcc3b_tsmin', { symbol: 't_s,min', unit: 'mm', bind: '试验', calcType: '汇总统计型',
          stat: { source: '外护套各测量点厚度tₛᵢ(mm)', kind: '最小值' }, round: mkRound('四舍六入五成双', 2) })
      ] }
    ]
  };
  SEED_C['非金属护套老化前的机械性能试验'] = SEED_C['非金属护套老化前机械性能'];
  SEED_C['老化前绝缘的机械性能试验'] = [{ sub: '', params: [
    C1('试样厚度最小值', 'lhjx_ins_Hmin', { symbol: 'H_min', unit: 'mm', bind: '试样', calcType: '汇总统计型',
      stat: { kind: '最小值', sources: ['试样厚度H(mm)'], source: '试样厚度H(mm)' }, round: mkRound('四舍六入五成双', 1) }),
    C1('试片截面积', 'lhjx_ins_A', { symbol: 'A₀', unit: 'mm²', bind: '试样', calcType: '算术表达式型',
      expr: { binding: '计算参数层级', formula: 'W(mm)*H_min(mm)' }, round: mkRound('四舍六入五成双', 2) }),
    C1('抗张强度', 'lhjx_ins_sig', { symbol: 'σ', unit: 'N/mm²', bind: '试样', calcType: '算术表达式型',
      expr: { binding: '计算参数层级', formula: 'Fm(N)/A₀(mm²)' }, round: mkRound('四舍六入五成双', 2) }),
    C1('抗张强度中间值', 'lhjx_ins_sig_med', { symbol: 'σ_med', unit: 'N/mm²', bind: '线芯', calcType: '汇总统计型',
      stat: { kind: '中间值', sources: ['抗张强度σ(N/mm²)'], source: '抗张强度σ(N/mm²)' }, round: mkRound('四舍六入五成双', 2) }),
    C1('断裂伸长率', 'lhjx_ins_eps', { symbol: 'ε', unit: '%', bind: '试样', calcType: '算术表达式型',
      expr: { binding: '计算参数层级', formula: '(Lu(mm)-L₀(mm))/L₀(mm)*100' }, round: mkRound('四舍六入五成双', 1) }),
    C1('断裂伸长率中间值', 'lhjx_ins_eps_med', { symbol: 'ε_med', unit: '%', bind: '线芯', calcType: '汇总统计型',
      stat: { kind: '中间值', sources: ['断裂伸长率ε(%)'], source: '断裂伸长率ε(%)' }, round: mkRound('四舍六入五成双', 1) })
  ] }];
  /* 每行试样各自算 r = R/L；判定绑试样级，各端一行一判 */
  SEED_C['线缆成组直流电阻试验'] = [{ sub: '', params: [
    C1('每米电阻', 'jdx_rm', {
      symbol: 'r', unit: 'mΩ/m', bind: '试样', calcType: '算术表达式型',
      expr: {
        binding: '计算参数层级',
        formula: 'R(mΩ)/L(m)',
        mapping: {
          R: { targetTest: '线缆成组直流电阻试验', targetKind: '实测值', targetName: '直流电阻(mΩ)', status: '已映射' },
          L: { targetTest: '线缆成组直流电阻试验', targetKind: '实测值', targetName: '电缆长度(m)', status: '已映射' }
        }
      },
      round: mkRound('四舍六入五成双', 2)
    })
  ] }];
  function C1(name, code, o) {
    var r = { name: name, code: code, symbol: '', unit: '', bind: '试验', calcType: '汇总统计型',
      stat: { source: '', sources: [], kind: '算术平均值' }, expr: { binding: '计算参数层级', formula: '' },
      round: mkRound('四舍六入五成双'), show: true,
      visibility: 'always', when: null };
    if (o) Object.keys(o).forEach(function (k) { r[k] = o[k]; });
    normalizeVisibility(r);
    return r;
  }

  var M = { in: '7.325', out: '', openSubs: {}, drag: -1 };
  M.render = renderInto;   // 控制/测量/计算三个子 Tab 的接管入口，params.js 让位时调它
  global.TIDM = M;
  M.SEED_M = SEED_M;
  M.SEED_C = SEED_C;

  function groups(kind) {
    var st = TID.state;
    var key = kind === 'm' ? 'measures' : 'calcs';
    if (!st[key]) {
      var nm = st.name, seed = (kind === 'm' ? SEED_M : SEED_C)[nm];
      st[key] = seed ? clone(seed) : (subNames().length
        ? subNames().map(function (s) { return { sub: s, params: [] }; })
        : [{ sub: '', params: [] }]);
      st[key].forEach(function (g) {
        (g.params || []).forEach(function (p) { normalizeVisibility(p); });
      });
      if (kind === 'c') {
        groups('m');
        st[key].forEach(function (g) {
          (g.params || []).forEach(function (p) {
            if (!p.stat) return;
            normalizeStat(p.stat);
            var pool = statSourceOptions(p.name).map(function (o) { return o.label; });
            if (U && U.resolvePoolLabel) {
              p.stat.sources = p.stat.sources.map(function (s) { return U.resolvePoolLabel(s, pool); });
              p.stat.source = p.stat.sources.join('、');
            }
          });
        });
      }
    }
    return st[key];
  }
  function subNames() { return ((TID.state || {}).subItems || []).map(function (s) { return s.name; }).filter(Boolean); }
  function fmtName(p) {
    return (U && U.fmtPoolName) ? U.fmtPoolName(p) : (p.name + (p.unit ? '(' + p.unit + ')' : ''));
  }
  function measuredNames() {
    var out = [];
    groups('m').forEach(function (g) { g.params.forEach(function (p) {
      var n = fmtName(p); if (n) out.push(n);
    }); });
    return out;
  }
  function findMeasureByLabel(label) {
    var hit = null;
    groups('m').forEach(function (g) { g.params.forEach(function (p) {
      if (hit) return;
      if (U && U.matchParamLabel) {
        if (U.matchParamLabel(label, p)) hit = p;
      } else if (fmtName(p) === label || p.name === label) hit = p;
    }); });
    return hit;
  }
  /** 汇总统计数据源候选项：实测值 + 计算值；bucket=multi(测量次数>1) / single(单次实测或计算值) */
  function statSourceOptions(excludeName) {
    var out = [];
    groups('m').forEach(function (g) {
      (g.params || []).forEach(function (p) {
        var n = fmtName(p); if (!n) return;
        var times = parseInt(p.times, 10);
        if (isNaN(times) || times < 1) times = 1;
        var bucket = times > 1 ? 'multi' : 'single';
        out.push({
          kind: '实测值', label: n, times: times, bucket: bucket,
          text: '实测值 · ' + n + (times > 1 ? '（' + times + ' 次）' : '')
        });
      });
    });
    groups('c').forEach(function (g) {
      (g.params || []).forEach(function (p) {
        if (excludeName && p.name === excludeName) return;
        var n = fmtName(p); if (!n) return;
        out.push({
          kind: '计算值', label: n, times: 1, bucket: 'single',
          text: '计算值 · ' + n
        });
      });
    });
    return out;
  }
  /** 已选数据源所属桶：multi / single / ''；两类不可混选 */
  function statSelectionBucket(sources, opts) {
    var byLabel = {};
    (opts || []).forEach(function (o) { byLabel[o.label] = o; });
    var bucket = '';
    (sources || []).forEach(function (s) {
      var o = byLabel[s];
      if (!o) return;
      if (!bucket) bucket = o.bucket;
      else if (bucket !== o.bucket) bucket = 'conflict';
    });
    return bucket;
  }
  function normalizeStat(stat) {
    if (!stat) return { source: '', sources: [], kind: '算术平均值' };
    if (!Array.isArray(stat.sources)) {
      var raw = String(stat.source || '');
      stat.sources = raw ? raw.split(/[、,，]/).map(function (s) { return s.trim(); }).filter(Boolean) : [];
    }
    stat.sources = stat.sources.map(function (s) { return String(s || '').trim(); }).filter(Boolean);
    if (!stat.sources.length && stat.source) {
      stat.sources = String(stat.source).split(/[、,，]/).map(function (s) { return s.trim(); }).filter(Boolean);
    }
    stat.source = stat.sources.join('、');
    if (!stat.kind) stat.kind = '算术平均值';
    return stat;
  }
  function statSourceSummary(stat) {
    normalizeStat(stat);
    if (!stat.sources.length) return '（未选数据源）';
    return stat.sources.length === 1 ? stat.sources[0] : (stat.sources.length + ' 项：' + stat.sources.join('、'));
  }
  function bindOptions() {
    var s = (TID.ctx && TID.ctx.sample) || {}, out = ['试验', '试样'];
    if (s.isCable) out.splice(1, 0, TID.state.wholeCable ? '整缆' : '线芯');
    if (TID.state.segFlag) out.push('样段');
    return out;
  }
  function roundSummary(rc) {
    if (rc.condOn) return '条件映射 ' + rc.rules.length + ' 条';
    var b = rc.base;
    if (b.mode === '直接取值') return '直接取值 ' + (b.direct || '');
    if (b.mode === '指定间隔修约') return '指定间隔 ' + b.interval;
    return b.mode + '，保留 ' + b.digits + ' 位';
  }

  /* ══════════ 挂载：接管 TIDP 的测量 / 计算子 Tab ══════════ */
  function renderInto(kind) {
    TID.state._lastKind = kind === 'c' ? 'c' : 'm';
    var body = $('tidBody');
    var title = kind === 'm' ? '测量参数（实测值）' : '计算参数（计算值）';
    var desc = kind === 'm'
      ? '试验过程中通过仪器或人工测量获取的实际数值，用于验证样品是否符合标准要求。请确保测量方法符合相关标准规范，并记录原始数据以支持结果追溯与复核。'
      : '本区域参数数值由系统将测量参数代入标准公式自动计算得出，不可手动修改。';
    body.innerHTML = '<div style="font-size:14px;font-weight:600;color:#1e293b;margin-bottom:8px">' + title + '</div>' +
      '<p style="font-size:12px;color:#94a3b8;line-height:1.8;margin:0 0 16px">' + desc + '</p>' +
      subsBar(kind) + groups(kind).map(function (g, gi) { return panel(kind, g, gi); }).join('');
  }
  function subsBar(kind) {
    var cur = kind === 'm' ? 'meas' : 'calc';
    return '<div class="pm-subs">' + [['ctrl', '控制参数'], ['meas', '测量参数'], ['calc', '计算参数']].map(function (s) {
      return '<span class="pm-sub' + (cur === s[0] ? ' active' : '') + '" onclick="TIDM.setSub(\'' + s[0] + '\')">' + s[1] + '</span>';
    }).join('') + '</div>';
  }
  M.setSub = function (s) { global.TIDP.setSub(s); };
  M.groups = groups;

  function panel(kind, g, gi) {
    var hasSub = !!g.sub;
    // 默认全部收起（图13 初始态），点标题展开；无子项时始终展开
    var open = !hasSub || M.openSubs[gi] === true;
    /* 子项全部收起时，计算参数显示条件的批注先挂在第一个子项标题上 */
    var fold = kind === 'c' && hasSub && gi === 0 && !groups(kind).some(function (x, i) { return M.openSubs[i] === true; });
    var head = '<div class="ms-panel-h" onclick="TIDM.toggle(' + gi + ')">' +
      (hasSub ? '<span class="ms-lab">试验子项：</span><b' + (fold ? ' data-annotate="calc-visibility"' : '') + '>' + esc(g.sub) + '</b>' : '') +
      '<i class="fa fa-angle-' + (open ? 'down' : 'right') + ' ms-caret"></i></div>';
    if (!open) return '<div class="ms-panel">' + head + '</div>';
    return '<div class="ms-panel">' + head + '<div class="ms-panel-b">' + table(kind, g, gi) +
      '<div class="ms-save"><button class="btn-save" onclick="TIDM.save(\'' + kind + '\',' + gi + ')">保 存</button></div></div></div>';
  }
  M.toggle = function (gi) { M.openSubs[gi] = M.openSubs[gi] !== true; reRender(); };

  function table(kind, g, gi) {
    var cols = kind === 'm'
      ? ['h', '*名称', '编码', '符号', '*类型', '可选项', '默认值', '单位', '*测量次数', '显示条件', '必填', '修约规则', 'op']
      : ['h', '*名称', '编码', '符号', '单位', '*绑定层级', '*计算方式', '*修约规则', '显示条件', 'op'];
    var th = cols.map(function (c) {
      if (c === 'h') return '<th class="ms-h"></th>';
      if (c === 'op') return '<th class="ms-op">操作<span class="op-add" onclick="TIDM.addRow(\'' + kind + '\',' + gi + ')">＋</span></th>';
      if (kind === 'c' && c === '显示条件') return '<th><span data-annotate="calc-visibility">' + c + '</span></th>';
      return '<th>' + (c.charAt(0) === '*' ? '<span class="req">*</span> ' + c.slice(1) : c) + '</th>';
    }).join('');
    var body = g.params.length ? g.params.map(function (p, pi) { return row(kind, g, gi, p, pi); }).join('')
      : '<tr><td colspan="' + cols.length + '"><div class="empty-table"><i class="fa fa-inbox"></i>暂无数据，点右上 ＋ 添加</div></td></tr>';
    return '<table class="data-table ms-table"><thead><tr>' + th + '</tr></thead><tbody>' + body + '</tbody></table>';
  }

  /* 参数编码：系统生成、只读回显。缩写优先拉丁字母；中文名用简易首字母表，否则哈希兜底。 */
  var PINYIN_FIRST = {
    '冲': 'c', '击': 'j', '结': 'j', '果': 'g', '试': 's', '样': 'y', '长': 'c', '度': 'd',
    '温': 'w', '正': 'z', '向': 'x', '测': 'c', '量': 'l', '反': 'f', '导': 'd', '体': 't',
    '类': 'l', '型': 'x', '构': 'g', '单': 'd', '丝': 's', '根': 'g', '数': 's',
    '直': 'z', '径': 'j', '绝': 'j', '缘': 'y', '厚': 'h', '铜': 't', '带': 'd', '宽': 'k',
    '搭': 'd', '盖': 'g', '拉': 'l', '断': 'd', '力': 'l', '截': 'j', '面': 'm', '积': 'j',
    '伸': 's', '抗': 'k', '张': 'z', '强': 'q', '中': 'z', '间': 'j', '值': 'z', '负': 'f',
    '荷': 'h', '下': 'x', '平': 'p', '均': 'j', '冷': 'l', '却': 'q', '后': 'h', '永': 'y',
    '久': 'j', '收': 's', '缩': 's', '率': 'l', '金': 'j', '属': 's', '屏': 'p', '蔽': 'b',
    '绕': 'r', '包': 'b', '方': 'f', '式': 's', '层': 'c', '外': 'w', '护': 'h', '套': 't',
    '各': 'g', '点': 'd', '钢': 'g', '处': 'c', '理': 'l', '标': 'b', '志': 'z',
    '无': 'w', '破': 'p', '裂': 'l', '时': 's', '距': 'j'
  };
  function abbrName(name) {
    var s = String(name || '').trim();
    if (!s) return 'p';
    var latin = s.replace(/[^A-Za-z0-9]+/g, '').toLowerCase();
    if (latin.length >= 1) return latin.slice(0, 12);
    var py = '';
    for (var i = 0; i < s.length && py.length < 8; i++) {
      var m = PINYIN_FIRST[s.charAt(i)];
      if (m) py += m;
    }
    if (py) return py;
    var h = 0;
    for (var j = 0; j < s.length; j++) h = ((h << 5) - h + s.charCodeAt(j)) | 0;
    return 'p' + Math.abs(h).toString(36).slice(0, 6);
  }
  function genParamCode(name, taken) {
    var prefix = (TID.state && TID.state.code) || 'px';
    var base = prefix + '_' + abbrName(name);
    var code = base, n = 1;
    while (taken.indexOf(code) >= 0) { n++; code = base + '_' + n; }
    return code;
  }
  function codeCell(val) {
    return '<div class="tid-locked ms-code"><input type="text" value="' + esc(val || '') +
      '" disabled placeholder="保存后由系统自动生成" /></div>';
  }

  function inp(kind, key, gi, pi, val, ph, w) {
    return '<input type="text" value="' + esc(val) + '" placeholder="' + (ph || '请输入') + '"' +
      (w ? ' style="width:' + w + '"' : '') +
      ' oninput="TIDM.set(\'' + kind + '\',\'' + key + '\',' + gi + ',' + pi + ',this.value)" />';
  }
  function dd(kind, key, gi, pi, val, opts) {
    return '<select onchange="TIDM.set(\'' + kind + '\',\'' + key + '\',' + gi + ',' + pi + ',this.value)">' +
      opts.map(function (o) { return '<option value="' + esc(o) + '"' + (o === val ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>';
  }
  function row(kind, g, gi, p, pi) {
    var grip = '<td class="ms-h" draggable="true" title="拖动调整顺序" ondragstart="TIDM.rowDrag(' + gi + ',' + pi + ',event)"><i class="pm-grip"></i></td>';
    var cells;
    if (kind === 'm') {
      var isEnum = p.type === '下拉选项';
      cells = '<td>' + inp(kind, 'name', gi, pi, p.name) + '</td>' +
        '<td class="ms-code-td">' + codeCell(p.code) + '</td>' +
        '<td>' + inp(kind, 'symbol', gi, pi, p.symbol) + '</td>' +
        '<td class="ms-type">' + dd(kind, 'type', gi, pi, p.type, TYPES) + '</td>' +
        '<td class="ms-opts">' + (isEnum ? tags(gi, pi, p) : '') + '</td>' +
        '<td class="ms-def">' + (isEnum ? dd(kind, 'defVal', gi, pi, p.defVal, p.options.length ? p.options : ['（先加可选项）']) : '') + '</td>' +
        '<td class="ms-unit">' + inp(kind, 'unit', gi, pi, p.unit) + '</td>' +
        '<td>' + inp(kind, 'times', gi, pi, p.times, '1', '54px') + '</td>' +
        '<td class="ms-vis">' + visCell(gi, pi, p, 'm') + '</td>' +
        '<td class="ms-req">' + reqToggle(gi, pi, p) + '</td>' +
        '<td class="ms-round">' + roundCell('m', gi, pi, p) + '</td>';
    } else {
      cells = '<td>' + inp(kind, 'name', gi, pi, p.name) + '</td>' +
        '<td class="ms-code-td">' + codeCell(p.code) + '</td>' +
        '<td>' + inp(kind, 'symbol', gi, pi, p.symbol) + '</td>' +
        '<td class="ms-unit">' + inp(kind, 'unit', gi, pi, p.unit) + '</td>' +
        '<td class="ms-bind">' + dd(kind, 'bind', gi, pi, p.bind, bindOptions()) + '</td>' +
        '<td class="ms-calc">' + calcCell(gi, pi, p) + '</td>' +
        '<td class="ms-round">' + roundCell('c', gi, pi, p) + '</td>' +
        '<td class="ms-vis">' + visCell(gi, pi, p, 'c') + '</td>';
    }
    return '<tr ondragover="TIDM.rowOver(event)" ondrop="TIDM.rowDrop(' + gi + ',' + pi + ',event)">' + grip + cells + '<td class="ms-op"><span class="op-del" onclick="TIDM.delRow(\'' + kind + '\',' + gi + ',' + pi + ')">−</span></td></tr>';
  }
  function tags(gi, pi, p) {
    return '<div class="ms-tagbox">' + p.options.map(function (o, oi) {
      return '<span class="tid-tag"><span>' + esc(o) + '</span><i class="fa fa-times" onclick="TIDM.delOpt(' + gi + ',' + pi + ',' + oi + ',event)"></i></span>';
    }).join('') + '<input type="text" class="ms-opt-add" placeholder="回车添加" onkeydown="TIDM.addOpt(event,' + gi + ',' + pi + ')" /></div>';
  }
  function reqToggle(gi, pi, p) {
    normalizeVisibility(p);
    var locked = p.visibility === 'never';
    var on = !locked && p.required !== false;
    var title = locked
      ? '显示条件为「不显示」时必填自动关闭且不可编辑'
      : '隐藏时不校验；显示时按此开关';
    return '<label class="toggle' + (locked ? ' is-locked' : '') + '" title="' + esc(title) + '">' +
      '<input type="checkbox"' + (on ? ' checked' : '') + (locked ? ' disabled' : '') +
      ' onchange="TIDM.set(\'m\',\'required\',' + gi + ',' + pi + ',this.checked)" />' +
      '<span class="toggle-slider"></span></label>';
  }
  function visCell(gi, pi, p, kind) {
    kind = kind === 'c' ? 'c' : 'm';
    var sum = visSummary(p);
    return '<div class="ms-vis-cell" title="' + esc(sum) + '">' +
      '<span class="ms-vis-txt">' + esc(sum) + '</span>' +
      '<a class="link ms-ed" onclick="TIDM.openVis(' + gi + ',' + pi + ',\'' + kind + '\')"><i class="fa fa-pencil"></i></a></div>';
  }
  M.openVis = function (gi, pi, kind) {
    kind = kind === 'c' ? 'c' : 'm';
    var p = groups(kind)[gi].params[pi];
    normalizeVisibility(p);
    M._vis = { kind: kind, gi: gi, pi: pi, draft: clone({ visibility: p.visibility, when: p.when }) };
    renderVisModal();
  };
  function renderVisModal() {
    var d = M._vis.draft, enums = enumMeasureOptions(), isCalc = M._vis.kind === 'c';
    var srcOpts = ['<option value="">请选择</option>'].concat(enums.map(function (q) {
      return '<option value="' + esc(q.name) + '"' + (d.when && d.when.source === q.name ? ' selected' : '') + '>' + esc(q.name) + '</option>';
    }));
    var srcHit = enums.filter(function (q) { return d.when && q.name === d.when.source; })[0];
    var valOpts = (srcHit && srcHit.options) || [];
    var curVal = (d.when && d.when.values && d.when.values[0]) || '';
    var valSelect = '<select onchange="TIDM.visSet(\'value\',this.value)"' + (valOpts.length ? '' : ' disabled') + '>' +
      '<option value="">请选择</option>' +
      valOpts.map(function (o) {
        return '<option value="' + esc(o) + '"' + (o === curVal ? ' selected' : '') + '>' + esc(o) + '</option>';
      }).join('') + '</select>';
    var condRow = d.visibility === 'when' ? (
      '<div class="pm-wide pm-vis-inline">' +
        '<span class="pm-vis-field"><span class="pm-lab req">自变量</span>' +
          '<select onchange="TIDM.visSet(\'source\',this.value)">' + srcOpts.join('') + '</select></span>' +
        '<span class="pm-vis-field"><span class="pm-lab">对比</span>' +
          '<select onchange="TIDM.visSet(\'op\',this.value)">' +
          '<option' + ((d.when && d.when.op) !== '不符合' ? ' selected' : '') + '>符合</option>' +
          '<option' + ((d.when && d.when.op) === '不符合' ? ' selected' : '') + '>不符合</option></select></span>' +
        '<span class="pm-vis-field pm-vis-target"><span class="pm-lab req">目标值</span>' + valSelect + '</span>' +
      '</div>'
    ) : '';
    var tip = isCalc
      ? '「不显示」= 检测页整列不出现。「按条件」不满足时列保留并置灰「/」，本分支不计算、不参与判定。'
      : '「不显示」= 检测页不出现该实测项，必填开关自动关闭且不可编辑。「按条件」不满足时隐藏且不校验必填；切换条件时清空已填值。';
    var inner =
      '<div class="pm-grid">' +
      '<div class="pm-fi pm-wide"><span class="pm-lab">显示方式：</span><span class="pm-ctl">' +
      '<select onchange="TIDM.visSet(\'visibility\',this.value)">' +
      '<option value="always"' + (d.visibility === 'always' ? ' selected' : '') + '>始终显示</option>' +
      '<option value="when"' + (d.visibility === 'when' ? ' selected' : '') + '>按条件显示</option>' +
      '<option value="never"' + (d.visibility === 'never' ? ' selected' : '') + '>不显示</option></select></span></div>' +
      condRow +
      '</div>' +
      '<p style="margin:10px 0 0;font-size:12px;color:#64748b;line-height:1.6">首版仅支持本试验项内「下拉选项」实测值作为自变量。' + tip + '</p>';
    U.modalShell('编辑显示条件', inner, 'TIDM.visOk()', '确 定', 0, 'pm-narrow pm-vis-modal' + (isCalc ? ' pm-vis-calc' : ''));
  }
  M.visSet = function (k, v) {
    var d = M._vis.draft;
    if (k === 'visibility') {
      d.visibility = v;
      if (v === 'when' && !d.when) d.when = { source: '', op: '符合', values: [] };
    } else if (k === 'source') {
      d.when = d.when || { source: '', op: '符合', values: [] };
      d.when.source = v; d.when.values = [];
    } else if (k === 'op') {
      d.when = d.when || { source: '', op: '符合', values: [] };
      d.when.op = v;
    } else if (k === 'value') {
      d.when = d.when || { source: '', op: '符合', values: [] };
      d.when.values = v ? [v] : [];
    }
    renderVisModal();
  };
  M.visOk = function () {
    var d = M._vis.draft;
    if (d.visibility === 'when') {
      if (!d.when || !d.when.source) { U.toast('请选择自变量'); return false; }
      if (!d.when.values || !d.when.values.length) { U.toast('请选择目标值'); return false; }
    }
    var kind = M._vis.kind === 'c' ? 'c' : 'm';
    var p = groups(kind)[M._vis.gi].params[M._vis.pi];
    p.visibility = d.visibility;
    p.when = d.visibility === 'when' ? clone(d.when) : null;
    if (d.visibility === 'never') p.required = false;
    normalizeVisibility(p);
    if (U.dismissTop) U.dismissTop(); else { var h = U.host(); if (h && h.lastElementChild) h.removeChild(h.lastElementChild); }
    reRender();
    if (global.TIDPersist && typeof TIDPersist.touch === 'function') TIDPersist.touch();
    return true;
  };
    function roundCell(kind, gi, pi, p) {
    return '<input type="text" value="' + esc(roundSummary(p.round)) + '" disabled />' +
      '<a class="link ms-ed" onclick="TIDM.openRound(\'' + kind + '\',' + gi + ',' + pi + ')"><i class="fa fa-pencil"></i></a>';
  }
  /** 去掉下划线后比较：Dc ↔ D_c、dL ↔ d_L，避免纠偏符号键后误报待补映射 */
  function normMapKey(k) {
    return String(k || '').replace(/_/g, '').toLowerCase();
  }
  function isMappedEntry(m) {
    if (!m) return false;
    if (m.status === '常量' || m.status === '公式结果') return true;
    return !!m.targetName;
  }
  function lookupMapped(mapObj, key) {
    if (!mapObj || !key) return null;
    if (isMappedEntry(mapObj[key])) return mapObj[key];
    var nk = normMapKey(key);
    var hit = null;
    Object.keys(mapObj).forEach(function (k) {
      if (hit) return;
      if (normMapKey(k) === nk && isMappedEntry(mapObj[k])) hit = mapObj[k];
    });
    return hit;
  }
  function mergeMappings(a, b) {
    var out = {};
    [a, b].forEach(function (src) {
      if (!src) return;
      Object.keys(src).forEach(function (k) {
        var row = src[k];
        if (!isMappedEntry(row)) return;
        if (!out[k] || !isMappedEntry(out[k])) out[k] = row;
      });
    });
    return out;
  }
  /** 人可读/规范公式「=」左侧结果符号：不算入待映射 */
  function resultKeysFromExpr(expr, syms) {
    var s = String(expr || '');
    var eq = s.search(/[=＝]/);
    if (eq < 0) return {};
    var left = s.slice(0, eq);
    var out = {};
    (syms || []).forEach(function (sym) {
      var key = sym && sym.key;
      if (!key) return;
      var escRe = String(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var re = new RegExp('(^|[^A-Za-z0-9_Α-Ωα-ω])' + escRe + '([^A-Za-z0-9_Α-Ωα-ω₀-₉]|$)');
      if (re.test(left)) out[key] = true;
    });
    /* 左侧 token 本身（符号表未收录时） */
    var leftTok = left.replace(/\s+/g, '');
    if (leftTok && !/^[0-9.]+$/.test(leftTok)) out[leftTok] = true;
    return out;
  }
  function pickLiveRef(refs, p, curSample, curTest) {
    var cands = (refs || []).filter(function (r) {
      return r && r.targetName === p.name && (!curTest || r.testItemName === curTest);
    });
    if (!cands.length) {
      cands = (refs || []).filter(function (r) {
        return r && r.targetName === p.name && r.sampleName === curSample;
      });
    }
    if (!cands.length) return null;
    cands.sort(function (a, b) {
      var as = a.sampleName === curSample ? 1 : 0;
      var bs = b.sampleName === curSample ? 1 : 0;
      if (bs !== as) return bs - as;
      var av = a.status === '有效' ? 1 : 0;
      var bv = b.status === '有效' ? 1 : 0;
      if (bv !== av) return bv - av;
      var am = a.mapping ? Object.keys(a.mapping).length : 0;
      var bm = b.mapping ? Object.keys(b.mapping).length : 0;
      return bm - am;
    });
    return cands[0];
  }
  function mappingState(p) {
    if (!p || p.calcType !== '算术表达式型' || !p.expr || !p.expr.formula) return { needMap: false, unmapped: 0 };
    var ref = p.expr.formulaRef || null;
    if (!global.FormulaStore) return { needMap: false, unmapped: 0 };
    var fId = ref && ref.formulaId;
    var curSample = (TID.ctx && TID.ctx.sampleName) || '电力电缆';
    var curTest = (TID.state && TID.state.name) || '';
    var liveRef = fId ? pickLiveRef(global.FormulaStore.listRefs(fId), p, curSample, curTest) : null;
    /* 抽屉内已保存的 mapping 与公式库引用合并，避免纠偏后键名漂移 / 旧引用 status 卡住 */
    var mapObj = mergeMappings(ref && ref.mapping, liveRef && liveRef.mapping);
    if (!fId) return { needMap: false, unmapped: 0, liveRef: liveRef };
    var item = global.FormulaStore.get(fId);
    var ver = item && item.currentVer;
    var syms = (ver && ver.symbols) || [];
    if (!syms.length) return { needMap: false, unmapped: 0, liveRef: liveRef };
    var results = ver && ver.translateMode === 'system' ? {} : resultKeysFromExpr(
      (ver && (ver.humanExpr || ver.normalExpr || ver.sourceText)) || (ref && (ref.humanExpr || ref.normalExpr)) || '',
      syms
    );
    var missing = 0;
    syms.forEach(function (s) {
      if (!s || !s.key) return;
      if (s.kind === '常量' || s.kind === '数值' || s.defaultType === '常量') return;
      if (results[s.key] || results[normMapKey(s.key)]) return;
      /* 结果符号纠偏后 Dc→D_c：两侧 normalize 后再比 */
      var isResult = false;
      Object.keys(results).forEach(function (rk) {
        if (normMapKey(rk) === normMapKey(s.key)) isResult = true;
      });
      if (isResult) return;
      if (!lookupMapped(mapObj, s.key)) missing++;
    });
    return { needMap: missing > 0, unmapped: missing, liveRef: liveRef };
  }

  function calcCell(gi, pi, p) {
    var sum = p.calcType === '汇总统计型'
      ? '取' + statSourceSummary(p.stat) + '的' + (p.stat.kind || '')
      : (p.expr.formula || '（未配置公式）');
    var ms = mappingState(p);
    var warn = ms.needMap
      ? '<a class="ms-map-warn" onclick="TIDM.openCalcMap(' + gi + ',' + pi + ')" title="该公式尚有 ' + ms.unmapped + ' 个符号未完成参数映射，点击去补全"><i class="fa fa-exclamation-triangle"></i> 待补映射(' + ms.unmapped + ')</a>'
      : '';
    return '<div class="ms-calc-wrap"><div class="ms-calc-top"><input type="text" value="' + esc(sum) + '" disabled />' +
      '<a class="link ms-ed" onclick="TIDM.openCalc(' + gi + ',' + pi + ')"><i class="fa fa-pencil"></i></a></div>' + warn + '</div>';
  }

  M.openCalcMap = function (gi, pi) {
    var p = groups('c')[gi].params[pi];
    if (!global.FormulaPicker) { M.openCalc(gi, pi); return; }
    var ms = mappingState(p);
    var curRef = (ms.liveRef) || (p.expr && p.expr.formulaRef) || null;
    global.FormulaPicker.open({
      slot: '计算参数',
      targetName: p.name || '未命名计算参数',
      directMap: !!(curRef && curRef.formulaId),
      current: curRef
    }, function (res) {
      p.expr.formula = res.formula;
      p.expr.binding = res.binding;
      p.expr.formulaRef = res;
      reRender();
    });
  };

  function reRender() {
    var st = TID.state;
    renderInto(st._lastKind || 'm');
  }

  /* ── 行内编辑动作 ─────────────────────────────────────────── */
  /* 签名：set(kind, key, gi, pi, v) —— kind 必须来自当前表格，避免 _lastKind 漂移写错到计算参数 */
  M.set = function (kind, k, gi, pi, v) {
    if (typeof kind !== 'string' || (kind !== 'm' && kind !== 'c')) {
      /* 兼容旧调用 set(key, gi, pi, v) */
      v = pi; pi = gi; gi = k; k = kind; kind = TID.state._lastKind === 'c' ? 'c' : 'm';
    }
    TID.state._lastKind = kind;
    var p = groups(kind)[gi].params[pi];
    if (k === 'times') {
      var n = parseInt(v, 10);
      p.times = isNaN(n) || n < 1 ? 1 : n;
    } else {
      p[k] = v;
    }
    if (k === 'type') {
      if (v === '下拉选项') { if (!p.options) p.options = []; }
      else { p.options = []; p.defVal = ''; p.unit = p.unit || ''; }
      reRender();
    }
    if (k === 'required') {
      normalizeVisibility(p);
      if (p.visibility === 'never') p.required = false;
      else p.required = !!v;
      if (global.TIDPersist && typeof TIDPersist.touch === 'function') TIDPersist.touch();
      reRender();
      return;
    }
    if (k === 'show' || k === 'bind') {
      if (global.TIDPersist && typeof TIDPersist.touch === 'function') TIDPersist.touch();
      return;
    }
    /* 行内改动（含默认值/名称/单位等）立即落盘，不依赖点「保存」才记住 */
    if (global.TIDPersist && typeof TIDPersist.touch === 'function') {
      clearTimeout(M._persistT);
      M._persistT = setTimeout(function () { TIDPersist.touch(); }, 200);
    }
  };
  M.addOpt = function (ev, gi, pi) {
    if (ev.key !== 'Enter') return;
    var v = ev.target.value.trim(); if (!v) return;
    var p = groups(TID.state._lastKind)[gi].params[pi];
    if (p.options.indexOf(v) < 0) p.options.push(v);
    if (!p.defVal) p.defVal = v;
    reRender();
    if (global.TIDPersist && typeof TIDPersist.touch === 'function') TIDPersist.touch();
    setTimeout(function () { var b = document.querySelectorAll('.ms-opt-add'); if (b.length) b[b.length - 1].focus(); }, 0);
  };
  M.delOpt = function (ev, gi, pi, oi) {
    ev.stopPropagation();
    var p = groups(TID.state._lastKind)[gi].params[pi];
    p.options.splice(oi, 1);
    if (p.defVal && p.options.indexOf(p.defVal) < 0) p.defVal = p.options[0] || '';
    reRender();
    if (global.TIDPersist && typeof TIDPersist.touch === 'function') TIDPersist.touch();
  };
  M.addRow = function (kind, gi) {
    var g = groups(kind)[gi];
    /* 编码留空，保存时由系统按名称缩写生成并只读回显 */
    g.params.push(kind === 'm' ? P1('', '') : C1('', ''));
    reRender();
  };
  M.delRow = function (kind, gi, pi) { groups(kind)[gi].params.splice(pi, 1); reRender(); };
  M.save = function (kind, gi) {
    kind = kind === 'c' ? 'c' : 'm';
    TID.state._lastKind = kind;
    var g = groups(kind)[gi], miss = [];
    g.params.forEach(function (p, i) {
      if (!p.name) miss.push('第 ' + (i + 1) + ' 行名称');
      if (kind === 'm' && p.type === '下拉选项' && !p.options.length) miss.push('第 ' + (i + 1) + ' 行可选项');
      if (kind === 'c' && p.calcType === '汇总统计型') {
        normalizeStat(p.stat);
        if (!p.stat.sources.length) miss.push('第 ' + (i + 1) + ' 行数据源');
      }
      if (kind === 'c' && p.calcType === '算术表达式型' && !p.expr.formula) miss.push('第 ' + (i + 1) + ' 行计算公式');
      if (kind === 'c' && p.calcType === '算术表达式型' && p.expr.formula && mappingState(p).needMap) miss.push('第 ' + (i + 1) + ' 行公式符号未完成参数映射');
      normalizeVisibility(p);
      if (p.visibility === 'when' && (!p.when || !p.when.source || !(p.when.values || []).length)) {
        miss.push('第 ' + (i + 1) + ' 行显示条件');
      }
      if (kind === 'm') {
        var tn = parseInt(p.times, 10);
        p.times = isNaN(tn) || tn < 1 ? 1 : tn;
      }
    });
    if (miss.length) { U.toast('缺少必填项：' + miss.join('、')); return false; }
    var taken = [];
    groups(kind).forEach(function (gg) {
      gg.params.forEach(function (pp) { if (pp.code) taken.push(pp.code); });
    });
    g.params.forEach(function (p) {
      if (!p.code) {
        p.code = genParamCode(p.name, taken);
        taken.push(p.code);
      }
    });
    if (global.TIDPersist && typeof TIDPersist.save === 'function') {
      TIDPersist.save(TID.state, TID.ctx);
    }
    reRender();
    U.toast('已保存（原型）：' + (g.sub || '本页') + ' ' + g.params.length + ' 个' + (kind === 'm' ? '实测值' : '计算值') + '参数');
    return true;
  };
  M.rowDrag = function (gi, pi, ev) {
    M.drag = [gi, pi]; ev.dataTransfer.effectAllowed = 'move';
    if (ev.dataTransfer.setData) ev.dataTransfer.setData('text/plain', String(pi));
    var tr = ev.currentTarget && ev.currentTarget.closest && ev.currentTarget.closest('tr');
    if (tr && ev.dataTransfer.setDragImage) ev.dataTransfer.setDragImage(tr, 10, 10);
    if (ev.currentTarget && ev.currentTarget.addEventListener) ev.currentTarget.addEventListener('dragend', function () { M.drag = -1; }, { once: true });
  };
  M.rowOver = function (ev) { if (M.drag && M.drag !== -1) ev.preventDefault(); };
  M.rowDrop = function (gi, pi, ev) {
    if (!M.drag || M.drag === -1) return;
    ev.preventDefault();
    if (M.drag[0] !== gi || M.drag[1] === pi) { M.drag = -1; return false; }
    var kind = TID.state._lastKind, arr = groups(kind)[gi].params;
    var x = arr.splice(M.drag[1], 1)[0]; arr.splice(pi, 0, x);
    M.drag = -1; reRender();
  };

  /* ══════════ 修约规则编辑器（开启条件映射） ══════════ */
  var R = null, RC = null;
  M.openRound = function (kind, gi, pi) {
    RC = { kind: kind, gi: gi, pi: pi }; M._rdone = null;
    R = clone(groups(kind)[gi].params[pi].round);
    roundOuter();
  };
  /* 供标称值等其它模块复用：传入持有 round 的对象（{ round }）与保存回调。
   * 兼容误传 round 本体的旧调用：探测 base/condOn 后就地写回。 */
  M.editRound = function (holder, done) {
    RC = null;
    var direct = !!(holder && holder.base && (holder.condOn !== undefined || Array.isArray(holder.rules)) && !holder.round);
    M._rdone = function () {
      if (direct) {
        holder.condOn = R.condOn;
        holder.base = clone(R.base);
        holder.rules = clone(R.rules || []);
      } else {
        holder.round = clone(R);
      }
      if (typeof done === 'function') done();
    };
    R = clone(direct ? holder : (holder && holder.round ? holder.round : mkRound()));
    roundOuter();
  };
  function roundOuter() {
    var inner = '<div class="pm-grid"><div class="pm-fi pm-wide">' +
      '<span class="pm-lab">开启条件映射：</span><span class="pm-ctl"><label class="toggle"><input type="checkbox" ' + (R.condOn ? 'checked' : '') +
      ' onchange="TIDM.roundCond(this.checked)" /><span class="toggle-slider"></span></label></span></div></div>' +
      (R.condOn
        ? '<div class="pm-rules"><span class="pm-lab req">规则：</span><a class="link" onclick="TIDM.ruleAdd()"><i class="fa fa-plus"></i> 规则</a></div>' +
          (R.rules.length ? '<div class="pm-rulelist">' + R.rules.map(function (r, i) {
            return '<div class="pm-rule"><div class="pm-rule-h"><b>规则 ' + (i + 1) + '</b>' +
              '<a class="link mr-2" onclick="TIDM.ruleEdit(' + i + ')"><i class="fa fa-pencil"></i> 编辑</a>' +
              '<a class="link danger" onclick="TIDM.ruleDel(' + i + ')"><i class="fa fa-trash"></i> 删除</a></div>' +
              '<div class="pm-rule-b"><span class="pm-k">如果</span>' + formatRoundIfsSummary(r) +
              '<br><span class="pm-k">则</span>' + esc(roundSummary({ condOn: false, base: r.then })) + '</div></div>';
          }).join('') + '</div>' : '')
        : '<div class="pm-then" style="margin-top:6px"><input type="text" value="' + esc(roundSummary({ condOn: false, base: R.base })) + '" disabled />' +
          '<a class="link ms-ed" onclick="TIDM.roundBase()"><i class="fa fa-pencil"></i> 编辑</a></div>');
    U.modalShell('编辑修约规则', inner, 'TIDM.roundOk()', '确 定', 0, 'pm-narrow');
  }
  M.roundCond = function (v) { R.condOn = v; roundOuter(); };
  M.roundOk = function () {
    if (R.condOn && !R.rules.length) { U.toast('开启条件映射后至少配置一条规则'); return false; }
    if (RC) {
      groups(RC.kind)[RC.gi].params[RC.pi].round = clone(R);
      reRender();
      U.host().innerHTML = '';
      return true;
    }
    if (M._rdone) {
      /* 标称值等外层弹窗场景：_rdone 会重开父弹窗，不能再清空 host */
      var done = M._rdone;
      M._rdone = null;
      done();
      return true;
    }
    U.host().innerHTML = '';
    return true;
  };
  M.roundBase = function () { roundBaseModal(R.base, function (b) { R.base = b; roundOuter(); }); };
  M.ruleAdd = function () { M._ri = -1; ruleModal(); };
  M.ruleEdit = function (i) { M._ri = i; ruleModal(); };
  M.ruleDel = function (i) { R.rules.splice(i, 1); roundOuter(); };

  function basePanel(cfg, prefix) {
    var isInt = cfg.mode === '指定间隔修约', isDirect = cfg.mode === '直接取值';
    return '<div class="pm-round">' +
      '<div class="pm-divide">修约配置</div>' +
      '<div class="pm-rrow"><span class="pm-lab">修约方式：</span><select onchange="' + prefix + '(\'mode\',this.value)">' +
      U.ROUND_MODES.map(function (m) { return '<option' + (m === cfg.mode ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></div>' +
      '<div class="pm-rhelp">' + U.ROUND_HELP[cfg.mode] + '</div>' +
      (isDirect
        ? '<div class="pm-rrow"><span class="pm-lab">直接取值为：</span><input type="text" value="' + esc(cfg.direct) + '" oninput="' + prefix + '(\'direct\',this.value)" /></div>'
        : isInt
        ? '<div class="pm-rrow"><span class="pm-lab">精度设置：</span><span class="pm-mut">修约间隔</span><select onchange="' + prefix + '(\'interval\',this.value)">' +
          U.INTERVALS.map(function (v) { return '<option' + (v === cfg.interval ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select></div>'
        : '<div class="pm-rrow"><span class="pm-lab">精度设置：</span><span class="pm-mut">保留小数位数</span>' +
          '<span class="tid-step"><button onclick="' + prefix + '(\'digits\',' + (Number(cfg.digits) - 1) + ')">−</button>' +
          '<input type="text" value="' + esc(cfg.digits) + '" oninput="' + prefix + '(\'digits\',this.value)" />' +
          '<button onclick="' + prefix + '(\'digits\',' + (Number(cfg.digits) + 1) + ')">＋</button></span> 位</div>') +
      // PRD §3.4.2.3.3：选「直接取值」时整个边界条件处理模块隐藏
      (isDirect ? '' : '<div class="pm-rrow"><span class="pm-lab">边界条件处理：</span>负数按绝对值修约（对称修约）<input type="checkbox" checked disabled /></div>') +
      '<div class="pm-divide" style="margin-top:14px">预览效果</div>' +
      '<div class="pm-rrow"><span class="pm-lab">输入值：</span><input type="text" id="mrIn" value="' + esc(M.in) + '" oninput="' + prefix + '(\'__in\',this.value)" /></div>' +
      '<div class="pm-rrow"><span class="pm-lab">修约后：</span><input type="text" id="mrOut" value="' + esc(M.out) + '" disabled /></div>' +
      '</div>';
  }
  function previewInto(cfg) {
    M.out = String(U.roundBy(M.in, { mode: cfg.mode, digits: cfg.digits, interval: Number(cfg.interval), direct: cfg.direct }) || '');
  }
  function roundBaseModal(cfg, done) {
    M._cb = function (k, v) {
      if (k === 'digits') { cfg.digits = Math.max(0, Math.min(10, typeof v === 'number' ? v : (parseInt(v, 10) || 0))); if (typeof v === 'number') roundBaseModal(cfg, done); else { previewInto(cfg); paint(); } return; }
      if (k === '__in') { M.in = v; previewInto(cfg); paint(); return; }
      cfg[k] = v;
      if (k === 'mode') roundBaseModal(cfg, done); else { previewInto(cfg); paint(); }
    };
    global.TIDM._cb = M._cb;
    previewInto(cfg);
    U.modalShell('编辑修约规则', basePanel(cfg, 'TIDM._cb'), 'TIDM._roundBaseOk()', '确 定', 1, 'pm-narrow');
    M._baseDone = done; M._baseCfg = cfg;
    function paint() { var i = $('mrIn'), o = $('mrOut'); if (i && o) { i.value = M.in; o.value = M.out; } }
    M._paint = paint;
  }
  M._cb = function () {};
  M._roundBaseOk = function () {
    if (U.dismissTop) U.dismissTop(); else { var h = U.host(); if (h.lastElementChild) h.removeChild(h.lastElementChild); }
    M._baseDone(M._baseCfg);
  };

  /** 修约条件映射：行间且/或（与控制参数条件映射同口径） */
  function normalizeRoundJoins(r) {
    if (!r || !Array.isArray(r.ifs)) return r;
    var fallback = r.logic === '当满足任一条件时' ? '或' : '且';
    r.ifs.forEach(function (c, i) {
      if (i === 0) { delete c.join; return; }
      if (c.join !== '且' && c.join !== '或') c.join = fallback;
    });
    return r;
  }
  function syncRoundLogic(r) {
    if (!r || !Array.isArray(r.ifs)) return;
    var joins = r.ifs.slice(1).map(function (c) { return c.join || '且'; });
    if (!joins.length || joins.every(function (j) { return j === '且'; })) r.logic = '当满足所有条件时';
    else if (joins.every(function (j) { return j === '或'; })) r.logic = '当满足任一条件时';
    else r.logic = '按条件连接';
  }
  function formatRoundIfsSummary(r) {
    normalizeRoundJoins(r); syncRoundLogic(r);
    return (r.ifs || []).map(function (c, i) {
      var body = '[' + [c.kind, c.varName, c.op, c.target].filter(Boolean).join(' ') + ']';
      return (i === 0 ? '' : ' ' + (c.join || '且') + ' ') + body;
    }).join('');
  }

  /* 条件映射的规则：如果（变量→符号→目标值）则（完整修约配置面板） */
  function ruleModal() {
    // 新建规则也要复用已编辑的草稿，否则每次重绘都会把用户刚填的条件冲掉
    var r = M._ri >= 0 ? R.rules[M._ri]
      : (M._rule || (M._rule = { logic: '当满足所有条件时', ifs: [{ kind: '规格参数' }], then: clone(R.base) }));
    normalizeRoundJoins(r); syncRoundLogic(r);
    M._rule = r;
    M._cb2 = function (i, k, v) {
      var c = r.ifs[i]; c[k] = v;
      if (k === 'target') return;
      if (k === 'kind') { c.varName = ''; c.op = ''; }
      ruleModal();
    };
    M._cb3 = function (k, v) { r.then[k] = v; if (k === 'mode' || k === 'digits') ruleModal(); };
    var inner = '<div class="pm-sec"><span class="pm-lab req">如果：</span></div>' +
      '<div class="pm-ifbar">' +
      '<span class="pm-ifhint">条件按行间「且 / 或」连接（左结合）</span>' +
      '<button class="btn-save" onclick="TIDM._addIf()"><i class="fa fa-plus"></i> 条件</button></div>' +
      '<div class="pm-iflist">' + r.ifs.map(function (c, i) { return ifRow(c, i); }).join('') + '</div>' +
      '<div class="pm-sec" style="margin-top:18px"><span class="pm-lab req">则：</span></div>' +
      basePanel(r.then, 'TIDM._cb3');
    U.modalShell('添加规则', inner, 'TIDM._ruleOk()', '确 定', 2, 'pm-src-drop');
    M._ifJoin = function (i, v) {
      if (!r.ifs[i] || i === 0) return;
      r.ifs[i].join = (v === '或') ? '或' : '且';
      syncRoundLogic(r);
    };
    M._addIf = function () {
      r.ifs.push({ kind: '规格参数', join: '且' });
      normalizeRoundJoins(r);
      ruleModal();
    };
    M._delIf = function (i) {
      if (r.ifs.length === 1) { U.toast('至少保留一个条件'); return; }
      r.ifs.splice(i, 1);
      normalizeRoundJoins(r);
      ruleModal();
    };
    M._ruleOk = function () {
      normalizeRoundJoins(r); syncRoundLogic(r);
      if (r.ifs.some(function (c) { return !c.kind || !c.varName || !c.op; })) { U.toast('请补全「如果」里的类型、变量与对比符号'); return; }
      if (M._ri >= 0) R.rules[M._ri] = r; else R.rules.push(r);
      M._rule = null;
      if (U.closeTo) U.closeTo(0); else { var h = U.host(); while (h.children.length > 1) h.removeChild(h.lastChild); }
      roundOuter();
    };
  }
  function nominalNames() {
    /* 先触发标称值种子/持久化装载，避免未点开标称值 Tab 时池子为空 */
    if (global.TIDN && typeof TIDN.ensureGroups === 'function') {
      try { TIDN.ensureGroups(); } catch (e) {}
    }
    var pool = U.poolFor((TID.state && TID.state.name) || '');
    var list = (pool && pool.nominal) || [];
    if (list.length) return list.slice();
    var out = [];
    (((TID.state || {}).nominals) || []).forEach(function (g) {
      (g.items || []).forEach(function (it) {
        var n = fmtName(it);
        if (n && out.indexOf(n) < 0) out.push(n);
      });
    });
    return out;
  }
  function varPool(kind) {
    if (kind === '规格参数') return U.specList().map(function (s) { return s.name; });
    if (kind === '标称值') return nominalNames();
    var pool = U.poolFor(TID.state.name);
    return kind === '预设值' ? pool.preset : kind === '实测值' ? measuredNames() : pool.computed;
  }
  function norm(s2) { return String(s2 || '').replace(/\s+/g, ''); }
  function varType(kind, name) {
    if (kind === '规格参数') {
      var sp = U.specList().filter(function (x) { return norm(x.name) === norm(name); })[0];
      return sp && sp.options && sp.options.length ? 'enum' : 'num';
    }
    if (kind === '实测值') {
      var hit = findMeasureByLabel(name);
      if (hit) return hit.type === '下拉选项' ? 'enum' : (hit.type === '文字' ? 'text' : 'num');
    }
    return 'num';
  }
  function ifRow(c, i) {
    var names = varPool(c.kind);
    var vt = varType(c.kind, c.varName);
    var ops = (vt === 'enum' || vt === 'text') ? OPS_ENUM : OPS_NUM;
    if (c.op && ops.indexOf(c.op) < 0) c.op = '';
    var target = (c.op === 'is null' || c.op === 'is not null') ? '<span class="pm-none"></span>'
      : vt === 'enum' ? '<select onchange="TIDM._cb2(' + i + ',\'target\',this.value)"><option value="">请选择</option>' +
        ((U.specList().filter(function (x) { return norm(x.name) === norm(c.varName); })[0] || {}).options || []).map(function (o) {
          return '<option' + (o === c.target ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>'
      : '<input type="text" value="' + esc(c.target || '') + '" placeholder="请输入" oninput="TIDM._cb2(' + i + ',\'target\',this.value)" />';
    var joinCtl = i === 0
      ? '<span class="pm-ifjoin-ph" aria-hidden="true"></span>'
      : ('<select class="pm-ifjoin" onchange="TIDM._ifJoin(' + i + ',this.value)" title="与上一条件的关系">' +
        JOIN_OPS.map(function (j) {
          return '<option' + ((c.join || '且') === j ? ' selected' : '') + '>' + j + '</option>';
        }).join('') + '</select>');
    return '<div class="pm-ifrow">' + joinCtl +
      '<select onchange="TIDM._cb2(' + i + ',\'kind\',this.value)">' + VAR_KINDS.map(function (k) {
        return '<option' + (k === c.kind ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select>' +
      '<select onchange="TIDM._cb2(' + i + ',\'varName\',this.value)"><option value="">请选择</option>' +
      names.map(function (n) { return '<option' + (n === c.varName ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>' +
      '<select onchange="TIDM._cb2(' + i + ',\'op\',this.value)"><option value="">请选择</option>' +
      ops.map(function (o) { return '<option' + (o === c.op ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>' +
      target + '<a class="link danger pm-ed" onclick="TIDM._delIf(' + i + ')"><i class="fa fa-trash"></i> 删除</a></div>';
  }

  M._varType = varType;

  /* ══════════ 计算公式编辑器 ══════════ */
  var CC = null;
  M.openCalc = function (gi, pi) {
    CC = { gi: gi, pi: pi };
    M._cf = clone(groups('c')[gi].params[pi]);
    calcModal();
  };
  function calcModal() {
    var p = M._cf;
    var inner = '<div class="pm-grid pm-form">' +
      '<div class="pm-fi"><span class="pm-lab">计算类型：</span><span class="pm-ctl"><span class="tid-radios">' +
      ['汇总统计型', '算术表达式型'].map(function (t) {
        return '<label><input type="radio" name="mcT" value="' + t + '"' + (p.calcType === t ? ' checked' : '') +
          ' onchange="TIDM.cfType(this.value)" />' + t + '</label>'; }).join('') + '</span></span></div></div>' +
      (p.calcType === '汇总统计型' ? statPanel(p) : exprPanel(p));
    /* pm-src-drop：弹层内下拉不被 .pm-b overflow 裁切 */
    U.modalShell('编辑计算公式', inner, 'TIDM.cfOk()', '确 定', 1, 'pm-narrow pm-src-drop');
  }
  function prepareStatSources(p) {
    normalizeStat(p.stat);
    var opts = statSourceOptions(p.name);
    var labels = opts.map(function (o) { return o.label; });
    p.stat.sources = p.stat.sources.map(function (s) {
      return (U && U.resolvePoolLabel) ? U.resolvePoolLabel(s, labels) : s;
    });
    var mode = statSelectionBucket(p.stat.sources, opts);
    if (mode === 'conflict') {
      var keep = '';
      var cleaned = [];
      p.stat.sources.forEach(function (s) {
        var o = opts.filter(function (x) { return x.label === s; })[0];
        if (!o) return;
        if (!keep) keep = o.bucket;
        if (o.bucket === keep) cleaned.push(s);
      });
      p.stat.sources = cleaned;
      mode = keep;
    }
    p.stat.source = p.stat.sources.join('、');
    return { opts: opts, mode: mode };
  }
  function statMselHtml(p) {
    var prep = prepareStatSources(p);
    var opts = prep.opts;
    var mode = prep.mode;
    var selected = {};
    p.stat.sources.forEach(function (s) { selected[s] = true; });
    var tags = p.stat.sources.map(function (s, si) {
      var o = opts.filter(function (x) { return x.label === s; })[0];
      var text = o ? (o.kind + ' · ' + o.label) : s;
      return '<span class="tid-tag"><span title="' + esc(text) + '">' + esc(text) + '</span>' +
        '<i class="fa fa-times" onclick="event.stopPropagation();TIDM.cfStatRemoveAt(' + si + ')"></i></span>';
    }).join('');
    var rows = opts.map(function (o, i) {
      var on = !!selected[o.label];
      var blocked = !!(mode && !on && o.bucket !== mode);
      var timesTip = o.bucket === 'multi' ? (' · ' + o.times + ' 次') : '';
      return '<div class="tid-opt' + (on ? ' sel' : '') + (blocked ? ' is-blocked' : '') + '"' +
        (blocked
          ? ' title="与已选数据类型互斥：多次测量不可与单次/计算值混选"'
          : ' onclick="event.stopPropagation();TIDM.cfStatToggle(' + i + ',' + (!on) + ')"') + '>' +
        '<span class="pm-msrc-opt">' +
          '<span class="pm-msrc-kind' + (o.kind === '计算值' ? ' is-calc' : '') + '">' + esc(o.kind) + '</span>' +
          '<span class="pm-msrc-name">' + esc(o.label) + esc(timesTip) + '</span>' +
        '</span><i class="fa fa-check ck"></i></div>';
    }).join('');
    return '<div class="tid-msel" id="pmStatSrc" onclick="TIDM.cfStatOpen()">' +
      (tags || '<span class="ph">请选择数据源（可多选）</span>') +
      '<i class="fa fa-angle-down caret"></i>' +
      '<div class="tid-pop" id="pmStatSrc_pop" onclick="event.stopPropagation()">' +
        (rows || '<div class="tid-opt is-empty">暂无候选参数</div>') +
      '</div></div>';
  }
  function refreshStatMsel(keepOpen) {
    var box = $('pmStatSrc');
    if (!box || !M._cf) return;
    var open = keepOpen || box.classList.contains('open');
    box.outerHTML = statMselHtml(M._cf);
    if (open) {
      var n = $('pmStatSrc');
      var pop = $('pmStatSrc_pop');
      if (n) n.classList.add('open');
      if (pop) pop.classList.add('open');
    }
  }
  function statPanel(p) {
    return '<div class="pm-divide">对多次测量值 / 多个参数进行统计汇总</div>' +
      '<div class="pm-grid pm-form">' +
      '<div class="pm-fi"><span class="pm-lab req">数据源：</span><span class="pm-ctl">' +
        statMselHtml(p) +
        '<div class="pm-msrc-hint">可多选；测量次数&gt;1 的实测值与单次实测/计算值互斥，不可混选。</div>' +
      '</span></div>' +
      '<div class="pm-fi"><span class="pm-lab req">统计类型：</span><span class="pm-ctl">' +
      '<select onchange="TIDM.cfStat(\'kind\',this.value)">' + STAT_TYPES.map(function (k) {
        return '<option' + (k === p.stat.kind ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></span></div></div>';
  }
  function measureTimesOf(paramName) {
    var hit = findMeasureByLabel(paramName);
    if (hit) return Number(hit.times) || 1;
    if (String(paramName).indexOf('绝缘各测量点厚度') >= 0) return 6;
    if (String(paramName).indexOf('铜带厚度') >= 0) return 3;
    return 1;
  }
  /** 公式映射里是否存在「实测值且测量次数 > 1」的字段 */
  function canBindMeasureTimes(ref) {
    var mapping = (ref && ref.mapping) || {};
    var keys = Object.keys(mapping);
    for (var i = 0; i < keys.length; i++) {
      var m = mapping[keys[i]];
      if (!m || m.targetKind !== '实测值' || !m.targetName) continue;
      if (measureTimesOf(m.targetName) > 1) return true;
    }
    return false;
  }
  function exprPanel(p) {
    var ref = p.expr && p.expr.formulaRef;
    var hasF = !!(p.expr && p.expr.formula);
    if (!p.expr) p.expr = { binding: '计算参数层级', formula: '' };
    var multiOk = canBindMeasureTimes(ref);
    var bind = p.expr.binding || '计算参数层级';
    if (String(bind).indexOf('实测') >= 0) bind = '实测值测量次数';
    else bind = '计算参数层级';
    if (bind === '实测值测量次数' && !multiOk) bind = '计算参数层级';
    p.expr.binding = bind;
    return '<div class="pm-divide">从公式库引用标准公式并映射当前试验项参数</div>' +
      '<div class="pm-grid pm-form">' +
      '<div class="pm-fi"><span class="pm-lab req">引用公式：</span><span class="pm-ctl"><div class="ms-fbox">' +
      '<input type="text" id="mcF" value="' + esc((p.expr && p.expr.formula) || '') + '" placeholder="请从公式库选择公式并完成符号映射" disabled />' +
      '<button type="button" class="btn-save" onclick="TIDM.pickFromLib(false)">' + (hasF ? '更换公式' : '选择公式') + '</button>' +
      (ref && ref.formulaId ? '<button type="button" class="btn-outline" onclick="TIDM.pickFromLib(true)">编辑映射</button>' : '') +
      '</div></span></div>' +
      '<div class="pm-fi"><span class="pm-lab">绑定：</span><span class="pm-ctl">' +
        '<span class="tid-radios">' +
        '<label><input type="radio" name="mcB" value="计算参数层级"' + (bind === '计算参数层级' ? ' checked' : '') +
          ' onchange="TIDM.cfBind(this.value)" />绑定计算参数层级</label>' +
        '<label style="' + (multiOk ? '' : 'opacity:.45;cursor:not-allowed;') + '" title="' +
          (multiOk ? '' : '当前公式映射中没有测量次数>1的实测值，不可选用') + '">' +
          '<input type="radio" name="mcB" value="实测值测量次数"' + (bind === '实测值测量次数' ? ' checked' : '') +
          (multiOk ? '' : ' disabled') + ' onchange="TIDM.cfBind(this.value)" />绑定实测值测量次数</label>' +
        '</span>' +
        (!multiOk
          ? '<div style="margin-top:6px;font-size:12px;color:#94a3b8;line-height:1.6;">需先映射至少一个「测量次数 &gt; 1」的实测值后，才可选「绑定实测值测量次数」。</div>'
          : (bind === '实测值测量次数'
            ? '<div style="margin-top:6px;font-size:12px;color:#64748b;line-height:1.6;">公式中引用的实测值若测量 N 次，本计算值会对每一次实测分别计算，得到 N 个结果。</div>'
            : '')) +
      '</span></div>' +
      (ref && ref.mapping
        ? '<div class="pm-fi"><span class="pm-lab">符号映射：</span><span class="pm-ctl" style="font-size:12px;color:#475569;line-height:1.7;">' +
          Object.keys(ref.mapping).map(function (k) {
            var m = ref.mapping[k];
            return '<span class="tid-tag" style="margin:0 6px 4px 0;"><code>' + esc(k) + '</code> → ' + esc(m.targetName || '未映射') + '</span>';
          }).join('') + '</span></div>'
        : '') +
      '</div>';
  }
  M.pickFromLib = function (directMap) {
    if (!global.FormulaPicker) { U.toast('公式库组件未加载'); return; }
    var p = M._cf;
    global.FormulaPicker.open({
      slot: '计算参数',
      targetName: p.name || '未命名计算参数',
      directMap: !!directMap,
      current: (p.expr && p.expr.formulaRef) || null
    }, function (res) {
      p.expr.formula = res.formula;
      p.expr.formulaRef = res;
      var want = res.binding;
      if (String(want || '').indexOf('实测') >= 0 && canBindMeasureTimes(res)) {
        p.expr.binding = '实测值测量次数';
      } else {
        p.expr.binding = '计算参数层级';
      }
      calcModal();
    });
  };
  M.cfType = function (v) { M._cf.calcType = v; calcModal(); };
  M.cfBind = function (v) {
    if (!M._cf.expr) M._cf.expr = { formula: '' };
    if (v === '实测值测量次数' && !canBindMeasureTimes(M._cf.expr.formulaRef)) {
      U.toast('当前公式映射中没有测量次数>1的实测值');
      M._cf.expr.binding = '计算参数层级';
      calcModal();
      return;
    }
    M._cf.expr.binding = v === '实测值测量次数' ? '实测值测量次数' : '计算参数层级';
    calcModal();
  };
  M.cfStat = function (k, v) { M._cf.stat[k] = v; };
  M.cfStatOpen = function () {
    var box = $('pmStatSrc');
    var pop = $('pmStatSrc_pop');
    if (!box || !pop) return;
    var willOpen = !box.classList.contains('open');
    document.querySelectorAll('.tid-pop.open').forEach(function (el) { el.classList.remove('open'); });
    document.querySelectorAll('.tid-msel.open').forEach(function (el) { el.classList.remove('open'); });
    if (willOpen) { box.classList.add('open'); pop.classList.add('open'); }
  };
  M.cfStatRemoveAt = function (si) {
    var p = M._cf;
    if (!p) return;
    normalizeStat(p.stat);
    if (si >= 0 && si < p.stat.sources.length) p.stat.sources.splice(si, 1);
    p.stat.source = p.stat.sources.join('、');
    refreshStatMsel(true);
  };
  M.cfStatToggle = function (idx, on) {
    var p = M._cf;
    normalizeStat(p.stat);
    var opts = statSourceOptions(p.name);
    var item = opts[idx];
    if (!item) return;
    var i = p.stat.sources.indexOf(item.label);
    if (on) {
      var mode = statSelectionBucket(p.stat.sources, opts);
      if (mode && mode !== item.bucket) {
        U.toast(mode === 'multi'
          ? '已选「多次测量」参数，不能再选单次实测值或计算值'
          : '已选「单次/计算值」参数，不能再选测量次数>1 的实测值');
        refreshStatMsel(true);
        return;
      }
      if (i < 0) p.stat.sources.push(item.label);
    } else if (i >= 0) {
      p.stat.sources.splice(i, 1);
    }
    p.stat.source = p.stat.sources.join('、');
    refreshStatMsel(true);
  };
  M.cfOk = function () {
    var p = M._cf;
    if (p.calcType === '汇总统计型') {
      normalizeStat(p.stat);
      if (!p.stat.sources.length) { U.toast('请选择数据源'); return false; }
      var opts = statSourceOptions(p.name);
      if (statSelectionBucket(p.stat.sources, opts) === 'conflict') {
        U.toast('数据源不可混选：多次测量与单次/计算值请分开配置');
        return false;
      }
    }
    if (p.calcType === '算术表达式型' && !p.expr.formula) { U.toast('请从公式库选择公式并完成符号映射'); return false; }
    var tgt = groups('c')[CC.gi].params[CC.pi];
    ['calcType', 'stat', 'expr'].forEach(function (k) { tgt[k] = clone(p[k]); });
    /* 计算公式常是抽屉内唯一一层（layer=1），必须 dismissTop，不能 while length>1 */
    if (U.dismissTop) U.dismissTop(); else { var h = U.host(); if (h.lastElementChild) h.removeChild(h.lastElementChild); }
    reRender();
    return true;
  };

  /* ── 接管：子 Tab 切换与抽屉打开 ── */
  var _switch = TID.switchTab;
  TID.switchTab = function (t) {
    if (t === 'param' && (global.TIDP.sub === 'meas' || global.TIDP.sub === 'calc')) {
      TID.state._lastKind = global.TIDP.sub === 'meas' ? 'm' : 'c';
      _switch.call(TID, t); renderInto(TID.state._lastKind); return;
    }
    _switch.call(TID, t);
  };
  var _open = TID.open;
  TID.open = function (i) {
    _open.call(TID, i);
    TID.state._lastKind = 'm'; M.openSubs = {}; M._cftest = '';
  };
  // 让控制/测量/计算三个子 Tab 在抽屉里互通
  var _setSub = global.TIDP.setSub;
  global.TIDP.setSub = function (s) {
    if (s === 'ctrl') { global.TIDP.sub = 'ctrl'; _setSub(s); return; }
    global.TIDP.sub = s; TID.state._lastKind = s === 'meas' ? 'm' : 'c'; renderInto(TID.state._lastKind);
  };
  M.normalizeVisibility = normalizeVisibility;
  M.isParamVisible = isParamVisible;
  M.isParamRequired = isParamRequired;
  M.entryParamState = entryParamState;
  M.visSummary = visSummary;
})(typeof window !== 'undefined' ? window : globalThis);
