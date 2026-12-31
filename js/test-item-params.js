/**
 * 试验项抽屉 · 第二个 Tab「试验参数」——控制参数（预设值）
 *
 * 严格对齐真实系统截图：列表 + 筛选 + 新增/编辑预设值弹窗 + 5 种映射类型
 * （离散 / 区间 / 连续 / 组合 / 条件）+ 添加规则弹窗 + 编辑修约规则弹窗。
 * 测量参数 / 计算参数 两个子 Tab 本轮未做，留占位（等下一批截图）。
 *
 * 依赖 js/test-item-drawer.js 暴露的 window.TID。
 */
(function (global) {
  'use strict';
  var TID = global.TID, TIDP_UTIL = null;
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function $(id) { return document.getElementById(id); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ── 枚举 ───────────────────────────────────────────────────────── */
  var MAP_TYPES = ['离散映射', '区间映射', '连续映射', '条件映射', '组合映射'];
  var ROUND_MODES = ['四舍五入', '四舍六入五成双', '全进位（向上取整）', '全舍弃（向零取整/截断）', '指定间隔修约', '直接取值'];
  var ROUND_HELP = {
    '四舍五入': '传统算法：拟舍数字&lt;5舍去，≥5进一',
    '四舍六入五成双': '国标推荐算法：拟舍数字&lt;5舍去，&gt;5进一，=5时看保留末尾奇偶（奇进偶舍）',
    '全进位（向上取整）': '向正无穷方向取整：只要舍弃部分有非零数字即进位',
    '全舍弃（向零取整/截断）': '向零方向取整（截断）：直接舍去所有多余数字',
    '指定间隔修约': '按指定间隔修约：结果为间隔值的整数倍',
    '直接取值': '直接取值为指定数字'
  };
  var INTERVALS = ['0.01', '0.02', '0.05', '0.1', '0.2', '0.5', '1', '5'];
  var OPS_NUM = ['=', '!=', '<', '≤', '>', '≥', 'in', 'not in', 'between', 'is null', 'is not null'];
  /* 文字/下拉实测值对比：对齐线上判定侧，用符合/不符合（不再用包含/不包含） */
  var OPS_TEXT = ['符合', '不符合'];
  var OPS_ENUM = ['符合', '不符合'];
  var VAR_KINDS = ['规格参数', '预设值', '实测值', '计算值', '标称值'];
  var JOIN_OPS = ['且', '或'];
  var LOGIC = ['当满足所有条件时', '当满足任一条件时', '按条件连接'];

  /* ── 参数池：自变量候选（真实系统来自各试验项已保存的参数） ───────── */
  var PARAM_POOL = {
    '结构尺寸检查— 导体&绝缘厚度&金属屏蔽': {
      measured: ['导体单丝根数(根)', '导体直径(mm)', '绝缘各测量点厚度(mm)', '导体结构', '铜带厚度(mm)',
        '铜带宽度 1b_w1(mm)', '搭盖宽度 1b_ov1(mm)', '铜带宽度 2b_w2(mm)', '搭盖宽度 2b_ov2(mm)',
        '铜带宽度 3b_w3(mm)', '搭盖宽度 3b_ov3(mm)', '铜带宽度 4b_w4(mm)', '搭盖宽度 4b_ov4(mm)',
        '铜带宽度 5b_w5(mm)', '搭盖宽度 5b_ov5(mm)'],
      computed: ['导体单丝平均直径(mm)', '绝缘厚度最小值(mm)', '绝缘厚度平均值(mm)', '偏心率(%)',
        '铜带厚度最小值t_s,min(mm)', '铜带宽度均值b_w_avg(mm)',
        '搭盖率 1η1(%)', '搭盖率 2η2(%)', '搭盖率 3η3(%)', '搭盖率 4η4(%)', '搭盖率 5η5(%)',
        '搭盖率平均值η_avg(%)', '搭盖率最小值η_min(%)'],
      preset: ['导体假设直径d_L(mm)', '线缆成缆系数K', '屏蔽总厚度t_s_total(mm)', '金属屏蔽层直径增量Δd_S(mm)'],
      nominal: ['导体最少单线数量(根)', '导体最大直径（铜芯，实心/非紧压绞合）(mm)', '导体最小直径（铜芯，实心）(mm)',
        '导体最大最小直径（紧压绞合圆型）(mm)', '绝缘标称厚度t_n(mm)', '偏心率标称最大值(%)',
        '铜带标称厚度t_s_nom(mm)', '铜带标称搭盖率η_nom(%)', '铜带最小搭盖率η_min(%)']
    },
    '结构尺寸检查— 导体&绝缘厚度': {
      measured: ['导体结构', '导体单丝根数(根)', '导体直径(mm)', '绝缘各测量点厚度(mm)'],
      computed: ['绝缘厚度最小值(mm)', '绝缘厚度最大值(mm)', '偏心率(%)'],
      /* 线上该试验「导体」子项无控制参数 */
      preset: [],
      nominal: ['导体最少单线数量(根)', '导体最大直径（铜芯，实心/非紧压绞合）(mm)', '导体最小直径（铜芯，实心）(mm)',
        '导体最大最小直径（紧压绞合圆型）(mm)', '绝缘标称厚度t_n(mm)', '偏心率标称最大值(%)']
    },
    '结构尺寸检查— 金属屏蔽': {
      measured: ['铜带厚度t_s(mm)',
        '铜带宽度 1b_w1(mm)', '搭盖宽度 1b_ov1(mm)', '铜带宽度 2b_w2(mm)', '搭盖宽度 2b_ov2(mm)',
        '铜带宽度 3b_w3(mm)', '搭盖宽度 3b_ov3(mm)', '铜带宽度 4b_w4(mm)', '搭盖宽度 4b_ov4(mm)',
        '铜带宽度 5b_w5(mm)', '搭盖宽度 5b_ov5(mm)'],
      computed: ['铜带厚度最小值t_s_min(mm)', '铜带宽度均值b_w_avg(mm)',
        '搭盖率 1η1(%)', '搭盖率 2η2(%)', '搭盖率 3η3(%)', '搭盖率 4η4(%)', '搭盖率 5η5(%)',
        '搭盖率平均值η_avg(%)', '搭盖率最小值η_min(%)'],
      preset: [],
      nominal: ['铜带标称搭盖率η_nom(%)', '铜带最小搭盖率η_min(%)', '铜带标称厚度t_s_nom(mm)']
    },
    '导体直流电阻': {
      /* 与测量/计算/预设种子一致：正向/反向测量，不再用旧的「导体直流电阻实测值」 */
      measured: ['试样长度L(m)', '试验温度T(℃)', '正向测量R_fwd(μΩ)', '反向测量R_rev(μΩ)', '导体类型'],
      computed: ['平均值Rt(μΩ)', '20℃导体直流电阻R₂₀(Ω/km)'],
      preset: ['温度系数α(/℃)'],
      nominal: ['导体直流电阻限值（铜芯）R₂₀_max(Ω/km)']
    },
    /* 名称一律「名称+符号(单位)」，与判定侧引用的字符串同源，否则弹窗回显不上 */
    '非金属护套老化前机械性能': {
      measured: ['试片原始标距L₀(mm)', '试片宽度W(mm)', '试样厚度测量值H(mm)', '断裂时最大力F(N)', '断裂时标距长度Lu(mm)'],
      computed: ['试样最小厚度H_min(mm)', '试片截面积A₀(mm²)', '抗张强度σ(N/mm²)', '抗张强度中间值σ_med(N/mm²)',
        '断裂伸长率ε(%)', '断裂伸长率中间值ε_med(%)'],
      preset: ['拉伸速度(mm/min)', '预处理温度(℃)'],
      nominal: ['护套抗张强度最小值（老化前）(N/mm²)', '护套断裂伸长率下限（老化前）(%)']
    },
    'XLPE绝缘的热延伸试验': {
      measured: ['施加负荷前标距L₀(mm)', '试片宽度W(mm)', '试片厚度测量值H(mm)', '施加负荷15min后标距L₁(mm)', '冷却后标距L₂(mm)'],
      computed: ['试片厚度最小值H_min(mm)', '试片截面积A₀(mm²)', '试验负载F(N)', '负荷下伸长率ε_load(%)',
        '负荷下伸长率平均值ε_load_avg(%)', '冷却后永久伸长率ε_perm(%)', '冷却后永久伸长率平均值ε_perm_avg(%)'],
      preset: ['烘箱温度(℃)', '预热时间(min)', '施加负荷时间(min)', '冷却时间(min)', '负荷应力σ_load(N/mm²)'],
      nominal: ['负荷下最大伸长率(%)', '冷却后最大永久伸长率(%)']
    },
    'XLPE绝缘的收缩试验': {
      measured: ['处理后标志间长L₁(mm)'],
      computed: ['绝缘收缩率(%)'],
      preset: ['标志间长L₀(mm)', '处理温度(℃)', '处理时间(h)'],
      nominal: ['最大允许收缩率上限(%)']
    },
    '结构尺寸检查— 非金属护套': {
      measured: ['金属屏蔽层金属带包裹方式', '金属带根数n_s(根)', '外护套各测量点厚度tₛᵢ(mm)'],
      computed: ['金属屏蔽标称截面积S_m(mm²)', '绝缘线芯假设直径D_c(mm)', '缆芯假设直径D_f(mm)', '内衬层假设直径D_B(mm)',
        '挤包外护套前假设直径D_os(mm)', '外护套厚度最小值t_s,min(mm)'],
      preset: ['导体假设直径d_L(mm)', '线缆成缆系数K', '屏蔽总厚度t_s_total(mm)', '金属屏蔽层直径增量Δd_S(mm)',
        '绝缘标称厚度t_in(mm)', '内衬层厚度系数t_B(mm)'],
      nominal: ['外护套标称厚度t_os(mm)']
    },
    '结构尺寸检查— 非金属护套&钢带铠装': {
      measured: ['钢带实测厚度t_a(mm)', '铠装宽度(mm)', '钢带间隙宽度 1(mm)', '钢带间隙宽度 2(mm)', '钢带间隙宽度 3(mm)',
        '钢带间隙宽度 4(mm)', '钢带间隙宽度 5(mm)', '金属屏蔽层金属带包裹方式', '金属带根数n_s(根)', '外护套各测量点厚度tₛᵢ(mm)'],
      computed: ['钢带平均厚度t_a_avg(mm)', '间隙率 1(%)', '间隙率 2(%)', '间隙率 3(%)', '间隙率 4(%)', '间隙率 5(%)', '间隙率平均值(%)',
        '金属屏蔽标称截面积S_m(mm²)', '绝缘线芯假设直径D_c(mm)', '缆芯假设直径D_f(mm)', '内衬层假设直径D_B(mm)',
        '隔离套标称厚度t_ss(mm)', '隔离套假设直径D_s(mm)', '包带垫层假设直径D_Lb(mm)', '铠装前综合假设直径D_A(mm)',
        '铠装后假设直径D_after(mm)', '挤包外护套前假设直径D_os(mm)', '外护套厚度最小值t_s,min(mm)'],
      preset: ['导体假设直径d_L(mm)', '线缆成缆系数K', '屏蔽总厚度t_s_total(mm)', '金属屏蔽层直径增量Δd_S(mm)',
        '绝缘标称厚度t_in(mm)', '内衬层厚度系数t_B(mm)', '附加垫层直径增量ΔD_pad(mm)'],
      nominal: ['钢带铠装标称厚度t_b(mm)', '钢带铠装最大允许间隙率(%)', '外护套标称厚度t_os(mm)']
    },
    /* DL/T 1476 成组直流电阻·第一种：一套测量参数；多端靠试样数量展开行 */
    '线缆成组直流电阻试验': {
      measured: ['线鼻对', '电缆长度L(m)', '直流电阻R(mΩ)'],
      computed: ['每米电阻r(mΩ/m)'],
      preset: ['试验电流I(A)'],
      nominal: ['每米直流电阻限值r_lim(mΩ/m)']
    }
  };
  PARAM_POOL['非金属护套老化前的机械性能试验'] = PARAM_POOL['非金属护套老化前机械性能'];
  PARAM_POOL['老化前绝缘的机械性能试验'] = {
    measured: ['试样宽度W(mm)', '试样厚度H(mm)', '断裂时最大力Fm(N)', '断裂时标距长度Lu(mm)'],
    computed: ['试样厚度最小值H_min(mm)', '试片截面积A₀(mm²)', '抗张强度σ(N/mm²)', '抗张强度中间值σ_med(N/mm²)',
      '断裂伸长率ε(%)', '断裂伸长率中间值ε_med(%)'],
    preset: ['试片原始标距长度L₀(mm)', '拉伸速度(mm/min)', '预处理温度(℃)'],
    nominal: ['抗张强度最小值（老化前）(N/mm²)', '断裂伸长率最小值（老化前）(%)']
  };
  /** 名称+符号(单位)；符号已写在 name 里则不重复拼接 */
  function fmtPoolName(p) {
    if (!p) return '';
    var name = String(p.name || '');
    if (!name) return '';
    var sym = String(p.symbol || '').trim();
    if (sym) {
      var escaped = sym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!new RegExp(escaped).test(name)) name += sym;
    }
    return name + (p.unit ? '(' + p.unit + ')' : '');
  }
  function barePoolName(p) {
    if (!p) return '';
    return String(p.name || '') + (p.unit ? '(' + p.unit + ')' : '');
  }
  /** 存量「名称(单位)」与新「名称符号(单位)」互认 */
  function matchParamLabel(stored, p) {
    if (!p) return false;
    var s = String(stored || '');
    if (!s) return false;
    return s === fmtPoolName(p) || s === barePoolName(p) || s === String(p.name || '') ||
      (p.name && s.indexOf(p.name) === 0);
  }
  /** 把存量选中值归一到候选池里带符号的展示串 */
  function resolvePoolLabel(stored, pool) {
    var list = pool || [];
    var s = String(stored || '');
    if (!s) return '';
    if (list.indexOf(s) >= 0) return s;
    var bare = s.replace(/\s+/g, '').replace(/\([^)]*\)$/, '');
    for (var i = 0; i < list.length; i++) {
      var n = list[i];
      var nb = String(n).replace(/\s+/g, '').replace(/\([^)]*\)$/, '');
      if (n === s || nb === bare) return n;
      if (bare && (nb.indexOf(bare) === 0 || bare.indexOf(nb) === 0)) return n;
    }
    return s;
  }
  /** 优先用当前抽屉里已装载的测量/计算/预设/标称，避免 PARAM_POOL 与试验参数 Tab 脱节 */
  function livePool(testName) {
    var st = TID && TID.state;
    if (!st || !testName || st.name !== testName) return null;
    var measured = [], computed = [], preset = [], nominal = [];
    if (global.TIDM && TIDM.groups) { try { TIDM.groups('m'); TIDM.groups('c'); } catch (e) {} }
    /* 未打开过标称值 Tab 时也装载种子，供修约/条件映射选「标称值」 */
    if (global.TIDN && typeof TIDN.ensureGroups === 'function') {
      try { TIDN.ensureGroups(); } catch (e2) {}
    }
    (st.measures || []).forEach(function (g) {
      (g.params || []).forEach(function (p) { var n = fmtPoolName(p); if (n) measured.push(n); });
    });
    (st.calcs || []).forEach(function (g) {
      (g.params || []).forEach(function (p) { var n = fmtPoolName(p); if (n) computed.push(n); });
    });
    (st.controls || []).forEach(function (c) {
      var n = fmtPoolName(c); if (n) preset.push(n);
    });
    (st.nominals || []).forEach(function (g) {
      (g.items || []).forEach(function (it) { var n = fmtPoolName(it); if (n) nominal.push(n); });
    });
    if (!measured.length && !computed.length && !preset.length && !nominal.length) return null;
    return { measured: measured, computed: computed, preset: preset, nominal: nominal };
  }
  function poolFor(testName) {
    var live = livePool(testName);
    var fallback = PARAM_POOL[testName] || { measured: ['实测参数 1(mm)', '实测参数 2(mm)'], computed: ['计算参数 1(%)'], preset: ['预设参数 1'], nominal: [] };
    if (!live) return fallback;
    /* live 缺标称值时回落 PARAM_POOL，避免未打开过标称值 Tab 时映射池为空 */
    if (!(live.nominal && live.nominal.length) && fallback.nominal && fallback.nominal.length) {
      live.nominal = fallback.nominal.slice();
    }
    return live;
  }

  /* 线上离散映射：导体假设直径（15 条 / 2 页）、金属屏蔽层直径增量（10 条） */
  var ROWS_DL = [
    ['25', '5.6'], ['35', '6.7'], ['50', '8.0'], ['70', '9.4'], ['95', '11.0'],
    ['120', '12.4'], ['150', '13.8'], ['185', '15.3'], ['240', '17.5'], ['300', '19.5'],
    ['400', '22.6'], ['500', '25.2'], ['630', '28.3'], ['800', '31.9'], ['1000', '35.7']
  ];
  var ROWS_DS = [
    ['25', '1.2'], ['35', '1.4'], ['50', '1.7'], ['70', '2.0'], ['95', '2.4'],
    ['120', '2.7'], ['150', '3.0'], ['185', '4.0'], ['240', '5.0'], ['300', '6.0']
  ];
  /* GB/T 12706.2 表 A.2：Δd_S 按本项「金属屏蔽标称截面积」离散映射，YJV / YJV22 共用；介于两档之间取较大一档；
     屏蔽总厚度 < 0.15 mm 时取 0（两条判断都在 cable-test-engine.js 里硬编码） */
  var ROWS_SM_DS = [
    ['1.5', '0.5'], ['2.5', '0.5'], ['4', '0.5'], ['6', '0.6'], ['10', '0.8'], ['16', '1.1'],
    ['25', '1.2'], ['35', '1.4'], ['50', '1.7'], ['70', '2.0'], ['95', '2.4'],
    ['120', '2.7'], ['150', '3.0'], ['185', '4.0'], ['240', '5.0'], ['300', '6.0']
  ];
  function mapSpecS(rows) {
    return {
      mappingOn: true, mappingType: '离散映射',
      vars: { spec: ['导体标称截面积S(mm²)'], preset: { test: '', params: [] }, measured: { test: '', params: [] }, computed: { test: '', params: [] } },
      rows: rows.map(function (r) { return r.slice(); })
    };
  }
  function mapComputed(rows, testName, paramName) {
    return {
      mappingOn: true, mappingType: '离散映射',
      vars: { spec: [], preset: { test: '', params: [] }, measured: { test: '', params: [] },
        computed: { test: testName || '', params: paramName ? [paramName] : [] } },
      rows: rows.map(function (r) { return r.slice(); })
    };
  }
  /** 屏蔽总厚度 · 条件映射规则：纵包且搭盖率 < 30% 取单根厚度，其余取两倍；保留 2 位小数以便与 0.15 比较 */
  function shieldThicknessCondRules(wrapTest, rateTest) {
    var wrap = wrapTest || '结构尺寸检查— 非金属护套';
    var rate = rateTest || '结构尺寸检查— 金属屏蔽';
    var round = { mode: '四舍六入五成双', digits: 2, interval: '0.01', direct: '' };
    return [
      {
        logic: '当满足所有条件时',
        ifs: [{
          test: wrap, kind: '实测值', varName: '金属屏蔽层金属带包裹方式', op: '符合',
          targets: ['单根金属带重叠绕包', '双层金属带间隙绕包'],
          target: '单根金属带重叠绕包、双层金属带间隙绕包'
        }],
        thenVar: '屏蔽总厚度', thenMode: '公式计算', thenValue: '', formula: '2*t_s_nom(mm)', round: Object.assign({}, round)
      },
      {
        logic: '按条件连接',
        ifs: [
          {
            test: wrap, kind: '实测值', varName: '金属屏蔽层金属带包裹方式', op: '符合',
            targets: ['金属带纵包'], target: '金属带纵包'
          },
          {
            join: '且', test: rate, kind: '计算值', varName: '搭盖率平均值η_avg(%)', op: '≥', target: '30'
          }
        ],
        thenVar: '屏蔽总厚度', thenMode: '公式计算', thenValue: '', formula: '2*t_s_nom(mm)', round: Object.assign({}, round)
      },
      {
        logic: '按条件连接',
        ifs: [
          {
            test: wrap, kind: '实测值', varName: '金属屏蔽层金属带包裹方式', op: '符合',
            targets: ['金属带纵包'], target: '金属带纵包'
          },
          {
            join: '且', test: rate, kind: '计算值', varName: '搭盖率平均值η_avg(%)', op: '<', target: '30'
          }
        ],
        thenVar: '屏蔽总厚度', thenMode: '公式计算', thenValue: '', formula: 't_s_nom(mm)', round: Object.assign({}, round)
      }
    ];
  }
  function shieldThicknessCond(extra) {
    return Object.assign({
      name: '屏蔽总厚度', symbol: 't_s_total', unit: 'mm', show: true, remark: '',
      mappingOn: true, mappingType: '条件映射', fixedValue: '',
      rules: shieldThicknessCondRules(),
      rows: [],
      vars: { spec: [], preset: { test: '', params: [] }, measured: { test: '', params: [] }, computed: { test: '', params: [] } }
    }, extra || {});
  }

  /** 内衬层厚度系数 t_B：D_f ≤ 40 取 0.4，> 40 取 0.6（GB/T 12706.2 附录 A.2.4） */
  function innerCoveringCond(testName, extra) {
    function rule(op, val) {
      return {
        logic: '当满足所有条件时',
        ifs: [{ test: testName, kind: '计算值', varName: '缆芯假设直径D_f(mm)', op: op, target: '40' }],
        thenVar: '内衬层厚度系数', thenMode: '固定值', thenValue: val, formula: '',
        round: { mode: '四舍六入五成双', digits: 1, interval: '0.01', direct: '' }
      };
    }
    return Object.assign({ name: '内衬层厚度系数', symbol: 't_B', unit: 'mm', show: true, remark: '',
      mappingOn: true, mappingType: '条件映射', fixedValue: '', rows: [],
      vars: { spec: [], preset: { test: '', params: [] }, measured: { test: '', params: [] },
        computed: { test: testName, params: ['缆芯假设直径D_f(mm)'] } },
      rules: [rule('≤', '0.4'), rule('>', '0.6')] }, extra || {});
  }

  /* ── 演示种子：与真实系统截图 / 参数配置文档一致 ─────────────────── */
  var SEED = {
    '结构尺寸检查— 导体&绝缘厚度&金属屏蔽': [
      Object.assign({ name: '导体假设直径', subItem: '导体', symbol: 'd_L', unit: 'mm', show: true, sort: 3, remark: '' },
        mapSpecS(ROWS_DL)),
      { name: '线缆成缆系数', subItem: '导体', symbol: 'K', unit: '', show: true, sort: 4, remark: '',
        mappingOn: false, fixedValue: '2.16', rows: [] },
      { name: '屏蔽总厚度', subItem: '金属屏蔽', symbol: 't_s_total', unit: 'mm', show: true, sort: 5, remark: '',
        mappingOn: false, fixedValue: '1', rows: [] },
      Object.assign({ name: '金属屏蔽层直径增量', subItem: '金属屏蔽', symbol: 'Δd_S', unit: 'mm', show: true, sort: 7, remark: '' },
        mapSpecS(ROWS_DS))
    ],
    '导体直流电阻': [
      /* 线上采集配置：名称「温度系数」、符号 α、单位 /℃；计算顺序=2 */
      { name: '温度系数', symbol: 'α', unit: '/℃', show: true, sort: 2, remark: '铜 0.00393 / 铝 0.00403',
        mappingOn: false, fixedValue: '0.00393', rows: [] }
    ],
    /* 线上落锤冲击采集配置：冲击高度 / 冲锤质量 / 锤头型号d */
    '落锤冲击': [
      { name: '冲击高度', symbol: '', unit: 'm', show: true, sort: 1, remark: '',
        mappingOn: false, fixedValue: '', rows: [] },
      { name: '冲锤质量', symbol: '', unit: 'kg', show: true, sort: 2, remark: '',
        mappingOn: false, fixedValue: '', rows: [] },
      { name: '锤头型号d', symbol: '', unit: '', show: true, sort: 3, remark: '',
        mappingOn: false, fixedValue: '', rows: [] }
    ],
    /* DL/T 1476 表16：试验电流 ≥30A */
    '线缆成组直流电阻试验': [
      { name: '试验电流', symbol: 'I', unit: 'A', show: true, sort: 1,
        remark: 'DL/T 1476 表16：试验电流 ≥30A；环境 5℃~35℃、电缆温平衡后测量',
        mappingOn: false, fixedValue: '30', rows: [] }
    ],
    /* YJV「结构尺寸检查— 非金属护套」：沿用 YJV22 到内衬层为止的控制参数，无铠装故不设附加垫层 */
    '结构尺寸检查— 非金属护套': [
      Object.assign({ name: '导体假设直径', symbol: 'd_L', unit: 'mm', show: true, sort: 4, remark: '' },
        mapSpecS(ROWS_DL)),
      { name: '线缆成缆系数', symbol: 'K', unit: '', show: true, sort: 5, remark: '',
        mappingOn: false, fixedValue: '2.16', rows: [] },
      shieldThicknessCond({ sort: 6 }),
      Object.assign({ name: '金属屏蔽层直径增量', symbol: 'Δd_S', unit: 'mm', show: true, sort: 8, remark: '' },
        mapComputed(ROWS_SM_DS, '结构尺寸检查— 非金属护套', '金属屏蔽标称截面积S_m(mm²)')),
      { name: '绝缘标称厚度', symbol: 't_in', unit: 'mm', show: true, sort: 9, remark: '',
        mappingOn: false, fixedValue: '4.5', rows: [] },
      innerCoveringCond('结构尺寸检查— 非金属护套', { sort: 12 })
    ],
    /* 线上 YJV「结构尺寸检查— 导体&绝缘厚度」：导体子项无控制参数 */
    '结构尺寸检查— 导体&绝缘厚度': [],
    '结构尺寸检查— 金属屏蔽': [],
    'XLPE绝缘的收缩试验': [
      { name: '标志间长', symbol: 'L₀', unit: 'mm', show: true, sort: 2,
        remark: '固定值：200（mm）。按表13：收缩试验标志间长（GB/T 2951.13—2008 第10章）',
        mappingOn: false, fixedValue: '200', rows: [] },
      { name: '处理温度', symbol: '', unit: '℃', show: false, sort: 3,
        remark: '固定值：130（℃，偏差±3K）。表13：XLPE绝缘收缩试验处理温度',
        mappingOn: false, fixedValue: '130', rows: [] },
      { name: '处理时间', symbol: '', unit: 'h', show: false, sort: 4, remark: '固定值：1（h）',
        mappingOn: false, fixedValue: '1', rows: [] }
    ],
    /* 线上 YJV/YJV22 老化前绝缘机械性能控制参数 */
    '老化前绝缘的机械性能试验': [
      { name: '试片原始标距长度', symbol: 'L₀', unit: 'mm', show: true, sort: 3,
        remark: '固定值：20（mm）。GB/T 2951.11—2008 哑铃型试片标距',
        mappingOn: false, fixedValue: '20', rows: [] },
      { name: '拉伸速度', symbol: '', unit: 'mm/min', show: true, sort: 4,
        remark: '固定值：250（mm/min，偏差±50）',
        mappingOn: false, fixedValue: '250', rows: [] },
      { name: '预处理温度', symbol: '', unit: '℃', show: true, sort: 5,
        remark: '固定值：23（℃，偏差±5）',
        mappingOn: false, fixedValue: '23', rows: [] }
    ],
    '非金属护套老化前的机械性能试验': [
      { name: '拉伸速度', symbol: '', unit: 'mm/min', show: true, sort: 4,
        remark: '按护套混合料类型取值；演示默认 250',
        mappingOn: false, fixedValue: '250', rows: [] },
      { name: '预处理温度', symbol: '', unit: '℃', show: true, sort: 5,
        remark: '固定值：23（℃，偏差±5）',
        mappingOn: false, fixedValue: '23', rows: [] }
    ],
    '非金属护套老化前机械性能': [
      { name: '拉伸速度', symbol: '', unit: 'mm/min', show: true, sort: 4,
        remark: '按护套混合料类型取值；演示默认 250',
        mappingOn: false, fixedValue: '250', rows: [] },
      { name: '预处理温度', symbol: '', unit: '℃', show: true, sort: 5,
        remark: '固定值：23（℃，偏差±5）',
        mappingOn: false, fixedValue: '23', rows: [] }
    ],
    'XLPE绝缘的热延伸试验': [
      { name: '烘箱温度', symbol: '', unit: '℃', show: true, sort: 3,
        remark: '固定值：200（℃，偏差±3）',
        mappingOn: false, fixedValue: '200', rows: [] },
      { name: '预热时间', symbol: '', unit: 'min', show: true, sort: 4,
        remark: '固定值：15（min，下限）',
        mappingOn: false, fixedValue: '15', rows: [] },
      { name: '施加负荷时间', symbol: '', unit: 'min', show: true, sort: 5,
        remark: '固定值：15（min）',
        mappingOn: false, fixedValue: '15', rows: [] },
      { name: '冷却时间', symbol: '', unit: 'min', show: true, sort: 6,
        remark: '固定值：5（min，下限）',
        mappingOn: false, fixedValue: '5', rows: [] },
      { name: '负荷应力', symbol: 'σ_load', unit: 'N/mm²', show: true, sort: 12,
        remark: '固定值：0.20（N/mm²）',
        mappingOn: false, fixedValue: '0.20', rows: [] }
    ],
    /* 线上 YJV22「结构尺寸检查—非金属护套&钢带铠装」控制参数（挂非金属护套厚度测量子项） */
    '结构尺寸检查— 非金属护套&钢带铠装': [
      Object.assign({ name: '导体假设直径', subItem: '非金属护套厚度测量', symbol: 'd_L', unit: 'mm', show: true, sort: 8, remark: '' },
        mapSpecS(ROWS_DL)),
      { name: '线缆成缆系数', subItem: '非金属护套厚度测量', symbol: 'K', unit: '', show: true, sort: 9, remark: '',
        mappingOn: false, fixedValue: '2.16', rows: [] },
      shieldThicknessCond({
        subItem: '非金属护套厚度测量', sort: 10,
        /* 绕包方式为本项实测；纵包分支仍参考金属屏蔽搭盖率均值 */
        rules: [
          {
            logic: '当满足所有条件时',
            ifs: [{
              test: '结构尺寸检查— 非金属护套&钢带铠装', kind: '实测值',
              varName: '金属屏蔽层金属带包裹方式', op: '符合',
              targets: ['单根金属带重叠绕包', '双层金属带间隙绕包'],
              target: '单根金属带重叠绕包、双层金属带间隙绕包'
            }],
            thenVar: '屏蔽总厚度', thenMode: '公式计算', thenValue: '',
            formula: '2*t_s_nom(mm)', round: { mode: '四舍六入五成双', digits: 2, interval: '0.01', direct: '' }
          },
          {
            logic: '按条件连接',
            ifs: [
              {
                test: '结构尺寸检查— 非金属护套&钢带铠装', kind: '实测值',
                varName: '金属屏蔽层金属带包裹方式', op: '符合',
                targets: ['金属带纵包'], target: '金属带纵包'
              },
              {
                join: '且', test: '结构尺寸检查— 金属屏蔽', kind: '计算值',
                varName: '搭盖率平均值η_avg(%)', op: '≥', target: '30'
              }
            ],
            thenVar: '屏蔽总厚度', thenMode: '公式计算', thenValue: '',
            formula: '2*t_s_nom(mm)', round: { mode: '四舍六入五成双', digits: 2, interval: '0.01', direct: '' }
          },
          {
            logic: '按条件连接',
            ifs: [
              {
                test: '结构尺寸检查— 非金属护套&钢带铠装', kind: '实测值',
                varName: '金属屏蔽层金属带包裹方式', op: '符合',
                targets: ['金属带纵包'], target: '金属带纵包'
              },
              {
                join: '且', test: '结构尺寸检查— 金属屏蔽', kind: '计算值',
                varName: '搭盖率平均值η_avg(%)', op: '<', target: '30'
              }
            ],
            thenVar: '屏蔽总厚度', thenMode: '公式计算', thenValue: '',
            formula: 't_s_nom(mm)', round: { mode: '四舍六入五成双', digits: 2, interval: '0.01', direct: '' }
          }
        ]
      }),
      Object.assign({ name: '金属屏蔽层直径增量', subItem: '非金属护套厚度测量', symbol: 'Δd_S', unit: 'mm', show: true, sort: 12, remark: '' },
        mapComputed(ROWS_SM_DS, '结构尺寸检查— 非金属护套&钢带铠装', '金属屏蔽标称截面积S_m(mm²)')),
      { name: '绝缘标称厚度', subItem: '非金属护套厚度测量', symbol: 't_in', unit: 'mm', show: true, sort: 13, remark: '',
        mappingOn: false, fixedValue: '4.5', rows: [] },
      { name: '内衬层厚度系数', subItem: '非金属护套厚度测量', symbol: 't_B', unit: 'mm', show: true, sort: 16, remark: '',
        mappingOn: true, mappingType: '条件映射', fixedValue: '', rows: [],
        vars: { spec: [], preset: { test: '', params: [] }, measured: { test: '', params: [] },
          computed: { test: '结构尺寸检查— 非金属护套&钢带铠装', params: ['缆芯假设直径D_f(mm)'] } },
        rules: [
          {
            logic: '当满足所有条件时',
            ifs: [{ test: '结构尺寸检查— 非金属护套&钢带铠装', kind: '计算值', varName: '缆芯假设直径D_f(mm)', op: '≤', target: '40' }],
            thenVar: '内衬层厚度系数', thenMode: '固定值', thenValue: '0.4', formula: '',
            round: { mode: '四舍六入五成双', digits: 1, interval: '0.01', direct: '' }
          },
          {
            logic: '当满足所有条件时',
            ifs: [{ test: '结构尺寸检查— 非金属护套&钢带铠装', kind: '计算值', varName: '缆芯假设直径D_f(mm)', op: '>', target: '40' }],
            thenVar: '内衬层厚度系数', thenMode: '固定值', thenValue: '0.6', formula: '',
            round: { mode: '四舍六入五成双', digits: 1, interval: '0.01', direct: '' }
          }
        ] },
      { name: '附加垫层直径增量', subItem: '非金属护套厚度测量', symbol: 'ΔD_pad', unit: 'mm', show: true, sort: 21, remark: '',
        mappingOn: true, mappingType: '条件映射', fixedValue: '', rows: [],
        vars: { spec: [], preset: { test: '', params: [] }, measured: { test: '', params: [] },
          computed: { test: '结构尺寸检查— 非金属护套&钢带铠装', params: ['包带垫层假设直径D_Lb(mm)'] } },
        rules: [
          {
            logic: '当满足所有条件时',
            ifs: [{ test: '结构尺寸检查— 非金属护套&钢带铠装', kind: '计算值', varName: '包带垫层假设直径D_Lb(mm)', op: '≤', target: '29.0' }],
            thenVar: '附加垫层直径增量', thenMode: '固定值', thenValue: '1.0', formula: '',
            round: { mode: '四舍六入五成双', digits: 1, interval: '0.01', direct: '' }
          },
          {
            logic: '当满足所有条件时',
            ifs: [{ test: '结构尺寸检查— 非金属护套&钢带铠装', kind: '计算值', varName: '包带垫层假设直径D_Lb(mm)', op: '>', target: '29.0' }],
            thenVar: '附加垫层直径增量', thenMode: '固定值', thenValue: '1.6', formula: '',
            round: { mode: '四舍六入五成双', digits: 1, interval: '0.01', direct: '' }
          }
        ] }
    ]
  };

  function blank() {
    return { name: '', unit: '', symbol: '', subItem: '', show: true,
      mappingOn: true, mappingType: '离散映射', outOfRange: '返回边界值', remark: '', sort: '',
      fixedValue: '', rules: [],
      vars: { spec: [], preset: { test: '', params: [] }, measured: { test: '', params: [] }, computed: { test: '', params: [] } },
      rows: [] };
  }

  /* ── 修约引擎（十进制安全，结果与截图一致） ─────────────────────── */
  function shift(n, d) { return Number(n + 'e' + d); }
  function roundBy(v, cfg) {
    if (v === '' || v == null || isNaN(Number(v))) return '';
    var neg = Number(v) < 0, n = Math.abs(Number(v));
    var mode = cfg.mode, out;
    if (mode === '直接取值') {
      out = cfg.direct === '' || cfg.direct == null ? '' : Number(cfg.direct);
      if (out === '') return '';
    } else if (mode === '指定间隔修约') {
      var iv = Number(cfg.interval || 0.01);
      out = Number((Math.round(n / iv) * iv).toPrecision(12));
    } else {
      var d = Number(cfg.digits == null ? 2 : cfg.digits);
      var s = shift(n, d), fl = Math.floor(s), fr = s - fl;
      if (mode === '四舍五入') out = Math.round(s);
      else if (mode === '全进位（向上取整）') out = Math.ceil(s);
      else if (mode === '全舍弃（向零取整/截断）') out = fl;
      else { // 四舍六入五成双：=5 且 5 后无数字 → 看奇偶；5 后有非 0 数字 → 进一
        var tail = String(shift(n, d)).split('.')[1] || '';
        var isHalf = fr === 0.5 && /^50*$/.test(tail);
        if (isHalf) out = (fl % 2 === 0) ? fl : fl + 1;
        else out = fr > 0.5 ? fl + 1 : fl;
      }
      out = Number(shift(out, -d));
    }
    return neg ? -out : out;
  }

  /* ── 规格参数：从当前型号 / 样品解析出可选项 ─────────────────────── */
  function specList() {
    var ctx = TID.ctx, s = ctx.sample || {}, out = [];
    var src = (ctx.model && ctx.model.specs) ? ctx.model.specs : (s.sampleSpecs || []);
    (src || []).forEach(function (sp) {
      var title = sp.title || (sp.name ? sp.name + (sp.symbol ? sp.symbol : '') : '');
      var name = title.replace(/^规格参数\d+:/, '').replace(/\s+/g, '');
      if (!name) return;
      out.push({ name: name, options: sp.options || [] });
    });
    if (!out.length) {
      out = [{ name: '导体标称截面积S(mm²)', options: ['25', '35', '50', '70', '95', '120', '150', '185', '240', '300', '400', '500', '630', '800', '1000'] },
             { name: '额定电压Uo/U(Um)(kV)', options: ['8.7/10'] }];
    }
    return out;
  }
  function testList() {
    var t = (TID.ctx && TID.ctx.model ? TID.ctx.model.tests : (TID.ctx && TID.ctx.sample ? TID.ctx.sample.tests : [])) || [];
    return t.map(function (x) { return x.name; }).filter(Boolean);
  }
  function subItemList() {
    var st = TID.state || {};
    return (st.subItems || []).map(function (s) { return s.name; }).filter(Boolean);
  }

  TIDP_UTIL = { esc: esc, $: $, clone: clone, roundBy: roundBy, ROUND_MODES: ROUND_MODES,
    ROUND_HELP: ROUND_HELP, INTERVALS: INTERVALS, OPS_NUM: OPS_NUM, OPS_TEXT: OPS_TEXT,
    OPS_ENUM: OPS_ENUM, VAR_KINDS: VAR_KINDS, JOIN_OPS: JOIN_OPS, LOGIC: LOGIC, poolFor: poolFor, specList: specList,
    specOptions: specOptions, testList: testList, subItemList: subItemList, allVarsOf: allVarsOf,
    fmtPoolName: fmtPoolName, barePoolName: barePoolName, matchParamLabel: matchParamLabel,
    resolvePoolLabel: resolvePoolLabel,
    modalShell: function (t, i, ok, l, layer, boxClass) { modalShell(t, i, ok, l, layer, boxClass); },
    host: host, closeTo: closeTo, dismissTop: dismissTop,
    toast: function (m) { (global.toast || alert)(m); } };

  var P = { list: [], idx: -1, draft: null, sub: 'ctrl', page: 1, mpage: 1, _rin: '7.325', _rout: '', q: { name: '', symbol: '' } };
  global.TIDP = P;
  global.TIDPU = TIDP_UTIL;
  P.SEED = SEED;
  P.PARAM_POOL = PARAM_POOL;

  function normalize(r) {
    var d = blank();
    Object.keys(d).forEach(function (k) { if (r[k] === undefined) r[k] = d[k]; });
    if (!r.vars) r.vars = d.vars;
    ['preset', 'measured', 'computed'].forEach(function (k) {
      if (!r.vars[k]) r.vars[k] = { test: '', params: [] };
      if (!r.vars[k].params) r.vars[k].params = [];
    });
    if (!r.spec) r.spec = [];
    if (!r.rules) r.rules = [];
    if (!r.rows) r.rows = [];
    if (r.mappingType === undefined) r.mappingType = d.mappingType;
    return r;
  }

  function cur() { return P.draft; }
  function store() {
    var t = TID.state;
    if (!t.controls) t.controls = null;
    return t.controls || (t.controls = []);
  }

  /* ══════════════ Tab：试验参数 ══════════════ */
  function renderTab() {
    var body = $('tidBody');
    var subs = [['ctrl', '控制参数'], ['meas', '测量参数'], ['calc', '计算参数']];
    var head =
      '<div style="font-size:14px;font-weight:600;color:#1e293b;margin-bottom:8px">试验项控制参数（预设值）</div>' +
      '<p style="font-size:12px;color:#94a3b8;line-height:1.8;margin:0 0 16px">在试验开始前需预先设定与该试验项有关的关键样品参数或试验参数（一般用于计算参数的计算），' +
      '用于确保试验条件符合标准要求，并保障结果的可重复性与有效性。请根据对应产品标准或试验规程准确配置。</p>' +
      '<div class="pm-subs">' + subs.map(function (s) {
        return '<span class="pm-sub' + (P.sub === s[0] ? ' active' : '') + '" onclick="TIDP.setSub(\'' + s[0] + '\')">' + s[1] + '</span>';
      }).join('') + '</div>';
    if (P.sub !== 'ctrl') {
      /* 测量/计算两个子 Tab 由 test-item-measure.js 整块接管，这里直接让位给它渲染，
         不再画早已过期的占位，也避免两边先后写同一个容器 */
      if (global.TIDM && global.TIDM.render) global.TIDM.render(P.sub === 'meas' ? 'm' : 'c');
      return;
    }
    var list = store();
    var rows = list.filter(function (r) {
      return (!P.q.name || (r.name || '').indexOf(P.q.name) >= 0) && (!P.q.symbol || (r.symbol || '').indexOf(P.q.symbol) >= 0);
    });
    /* 按「排序」升序展示，未填的排在最后 */
    function rank(r) { var n = parseFloat(r.sort); return isNaN(n) ? Infinity : n; }
    rows.sort(function (a, b) { return (rank(a) - rank(b)) || list.indexOf(a) - list.indexOf(b); });
    var hasSub = subItemList().length > 0;
    var cols = ['名称', hasSub ? '试验子项' : null, '符号', '值', '试验检测显示', '排序', '备注', '操作'].filter(Boolean);
    body.innerHTML = head +
      '<div class="pm-bar">' +
      '<label>预设值名称：</label><input type="text" id="pmQ1" value="' + esc(P.q.name) + '" placeholder="请输入" />' +
      '<label>预设值符号：</label><input type="text" id="pmQ2" value="' + esc(P.q.symbol) + '" placeholder="请输入" />' +
      '<button class="btn-save" onclick="TIDP.query()">查 询</button>' +
      '<button class="btn-outline" onclick="TIDP.reset()">重 置</button>' +
      '<button class="btn-primary pm-add" onclick="TIDP.openEdit(-1)"><i class="fa fa-plus"></i> 试验项预设值</button>' +
      '</div>' +
      '<table class="data-table pm-table"><thead><tr>' + cols.map(function (c) { return c === '试验检测显示' ? '<th><span data-annotate="preset-show">' + c + '</span></th>' : '<th>' + c + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (rows.length ? rows.map(function (r, i) {
        var real = list.indexOf(r);
        var valCell = r.mappingOn
          ? '<span class="pm-map" onmouseenter="TIDP.peek(event,' + real + ')" onmouseleave="TIDP.peekOut()">' + esc(r.mappingType) + '</span>'
          : esc(r.fixedValue);
        return '<tr>' +
          '<td>' + esc(r.name) + '</td>' +
          (hasSub ? '<td>' + esc(r.subItem) + '</td>' : '') +
          '<td>' + esc(r.symbol) + '</td>' +
          '<td>' + valCell + '</td>' +
          '<td><label class="toggle"><input type="checkbox" ' + (r.show ? 'checked' : '') + ' onchange="TIDP.toggleShow(' + real + ',this.checked)" /><span class="toggle-slider"></span></label></td>' +
          '<td>' + esc(r.sort) + '</td>' +
          '<td>' + esc(r.remark) + '</td>' +
          '<td class="whitespace-nowrap"><a class="link mr-2" onclick="TIDP.openEdit(' + real + ')"><i class="fa fa-pencil"></i> 编辑</a>' +
          '<a class="link danger" onclick="TIDP.del(' + real + ')"><i class="fa fa-trash"></i> 删除</a></td></tr>';
      }).join('') : '<tr><td colspan="' + cols.length + '"><div class="empty-table"><i class="fa fa-inbox"></i>暂无数据</div></td></tr>') +
      '</tbody></table>' +
      (rows.length ? '<div class="pager tid-pager"><span>共' + rows.length + '条</span>' +
        '<span class="pg disabled">‹</span><span class="pg active">1</span><span class="pg disabled">›</span>' +
        '<select class="tid-page-size" aria-label="每页条数"><option>10条/页</option><option>20条/页</option><option>30条/页</option><option>50条/页</option></select></div>' : '');
  }
  TID.renderParams = renderTab;

  P.setSub = function (s) { P.sub = s; renderTab(); };
  P.query = function () { P.q.name = $('pmQ1').value.trim(); P.q.symbol = $('pmQ2').value.trim(); renderTab(); };
  P.reset = function () { P.q = { name: '', symbol: '' }; renderTab(); };
  P.toggleShow = function (i, v) { store()[i].show = v; };
  P.del = function (i) {
    if (!confirm('确认删除预设值「' + store()[i].name + '」？')) return;
    store().splice(i, 1); renderTab();
  };
  P.peek = function (ev, i) {
    var r = store()[i], box = document.createElement('div');
    box.className = 'pm-pop'; box.id = 'pmPeek';
    var head = allVarsOf(r).map(function (v) { return '<th>' + esc(v.label) + '</th>'; }).join('');
    box.innerHTML = '<div class="pm-pop-t">' + esc(r.mappingType) + ' · ' + esc(r.name) + '</div>' +
      '<table><thead><tr>' + head + '<th>' + esc(r.name + (r.symbol || '')) + (r.unit ? '(' + r.unit + ')' : '') + '</th></tr></thead><tbody>' +
      (r.rows || []).slice(0, 8).map(function (row) {
        return '<tr>' + row.slice(0, -1).map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') +
          '<td><b>' + esc(row[row.length - 1]) + '</b></td></tr>';
      }).join('') + '</tbody></table>' +
      ((r.rows || []).length > 8 ? '<div class="pm-pop-m">仅预览前 8 行，共 ' + r.rows.length + ' 行</div>' : '');
    document.body.appendChild(box);
    var b = ev.target.getBoundingClientRect();
    box.style.left = Math.max(8, b.left) + 'px';
    box.style.top = (b.bottom + 6) + 'px';
  };
  P.peekOut = function () { var e = $('pmPeek'); if (e) e.remove(); };
  function allVarsOf(r) {
    var out = [];
    r.vars.spec.forEach(function (n) { out.push({ kind: '规格参数', label: n }); });
    ['preset', 'measured', 'computed'].forEach(function (k) {
      (r.vars[k].params || []).forEach(function (n) { out.push({ kind: k, label: n }); });
    });
    return out;
  }

  /* ══════════════ 新增 / 编辑 试验预设值 ══════════════ */
  P.openEdit = function (i) {
    var list = store();
    P.idx = i;
    P.draft = normalize(i >= 0 ? clone(list[i]) : blank());
    if (i < 0) { var subs = subItemList(); if (subs.length) P.draft.subItem = subs[0]; }
    P.mpage = 1;
    P.ensureRowWidth();
    renderModal();
  };
  P.closeEdit = function () { var h = host(); while (h.firstChild) h.removeChild(h.firstChild); P.draft = null; };

  P.ensureRowWidth = function () {
    var d = cur();
    if (d.mappingType === '条件映射') return;
    var n = allVarsOf(d).length + 1;   // 自变量列 + 因变量列
    if (!d.rows.length) d.rows = [new Array(n).fill('')];
    d.rows = d.rows.map(function (r) {
      var out = r.slice(0, n);
      while (out.length < n) out.push('');
      return out;
    });
  };

  /* 三层弹窗统一挂在 #pmLayers 容器里，按位置（而非 id）分层，
   * 重绘某层时只清掉它自己及更上层——连点或 alert 打断都不会叠出两层。 */
  var Z = [90, 100, 110];
  function host() {
    var h = $('pmLayers');
    if (!h) { h = document.createElement('div'); h.id = 'pmLayers'; document.body.appendChild(h); }
    return h;
  }
  function modalShell(title, inner, onOk, okLabel, layer, boxClass) {
    var h = host(), li = layer || 0;
    // 同层重绘也必须先摘掉旧的那一层，否则会叠出两层同名弹窗
    for (var k = h.children.length - 1; k >= 0; k--) {
      if (Number(h.children[k].getAttribute('data-layer')) >= li) h.removeChild(h.children[k]);
    }
    var wrap = document.createElement('div');
    wrap.className = 'pm-mask'; wrap.setAttribute('data-layer', String(li));
    wrap.style.zIndex = String(Z[li]);
    wrap.innerHTML = '<div class="pm-box' + (boxClass ? ' ' + boxClass : '') + '" role="dialog" aria-modal="true">' +
      '<div class="pm-h"><h4>' + title + '</h4><button class="tid-close" onclick="TIDP.closeTop()">✕</button></div>' +
      '<div class="pm-b">' + inner + '</div>' +
      '<div class="pm-f"><button class="btn-outline" onclick="TIDP.closeTop()">取 消</button>' +
      '<button class="btn-save" onclick="' + (onOk || 'TIDP.saveEdit()') + '">' + (okLabel || '确 定') + '</button></div></div>';
    h.appendChild(wrap);
  }
  /* 关掉顶层弹窗。keepMaxLayer：保留 data-layer ≤ 该值的层；-1=全关。
   * 注意：不能用「while (length > 1)」——抽屉内直接打开的 layer=1 弹窗只有一层，会关不掉。 */
  function closeTo(keepMaxLayer) {
    var h = host();
    if (keepMaxLayer == null) keepMaxLayer = -1;
    while (h.lastElementChild) {
      var li = Number(h.lastElementChild.getAttribute('data-layer'));
      if (!(li > keepMaxLayer)) break;
      h.removeChild(h.lastElementChild);
    }
  }
  function dismissTop() {
    var h = host();
    if (h.lastElementChild) h.removeChild(h.lastElementChild);
  }
  P.closeTo = closeTo;
  P.dismissTop = dismissTop;
  P.closeTop = function () {
    var h = host(), top = h.lastElementChild;
    if (!top) return;
    var li = Number(top.getAttribute('data-layer'));
    h.removeChild(top);
    if (li <= 0) { P.draft = null; return; }          // 关的是预设值弹窗本体
    if (li === 2 && h.children.length === 2) openRuleModal(TIDP._rule);
  };

  function fitem(lab, req, ctl, w) {
    return '<div class="pm-fi' + (w ? ' ' + w : '') + '"><span class="pm-lab' + (req ? ' req' : '') + '">' + lab + '：</span><span class="pm-ctl">' + ctl + '</span></div>';
  }
  function txt(key, val, ph) {
    return '<input type="text" value="' + esc(val) + '" placeholder="' + (ph || '请输入') + '" oninput="TIDP.setD(\'' + key + '\',this.value)" />';
  }
  function sw(key, val) {
    return '<label class="toggle"><input type="checkbox" ' + (val ? 'checked' : '') + ' onchange="TIDP.setD(\'' + key + '\',this.checked)" /><span class="toggle-slider"></span></label>';
  }

  function varPanel() {
    var d = cur(), specs = specList();
    var single = d.mappingType !== '组合映射';
    var rows =
      '<div class="pm-vrow"><span class="pm-vlab">规格参数：</span><span class="pm-vbox">' +
      specs.map(function (sp) {
        var on = d.vars.spec.indexOf(sp.name) >= 0;
        return '<label class="pm-ck"><input type="' + (single ? 'radio' : 'checkbox') + '" name="pmVar" ' + (on ? 'checked' : '') +
          ' onchange="TIDP.pickSpec(\'' + esc(sp.name) + '\',this.checked)" />' + esc(sp.name) + '</label>';
      }).join('') + '</span></div>';
    [['preset', '预设值'], ['measured', '实测值'], ['computed', '计算值']].forEach(function (p) {
      var v = d.vars[p[0]];
      rows += '<div class="pm-vrow"><span class="pm-vlab">' + p[1] + '：</span><span class="pm-vbox">' +
        '<select class="pm-vtest" onchange="TIDP.varTest(\'' + p[0] + '\',this.value)">' +
        '<option value="">' + (v.test ? esc(v.test) : '请选择试验项') + '</option>' +
        testList().map(function (t) { return '<option' + (t === v.test ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') +
        '</select>' +
        '<select class="pm-vpick" ' + (v.test ? '' : 'disabled') + ' onchange="TIDP.varPick(\'' + p[0] + '\',this.value)">' +
        '<option value="">请选择</option>' +
        (v.test ? poolFor(v.test)[p[0]].map(function (n) {
          return '<option value="' + esc(n) + '"' + ((v.params || []).indexOf(n) >= 0 ? ' selected' : '') + '>' + esc(n) + '</option>';
        }).join('') : '') + '</select>' +
        '<span class="pm-vtags">' + (v.params || []).map(function (n) {
          return '<span class="tid-tag"><span>' + esc(n) + '</span><i class="fa fa-times" onclick="TIDP.varUnpick(\'' + p[0] + '\',\'' + esc(n) + '\')"></i></span>';
        }).join('') + '</span></span></div>';
    });
    return '<div class="pm-vars"><div class="pm-vhead"><span class="req">*</span> 请勾选自变量：</div><div class="pm-vbody">' + rows + '</div></div>';
  }

  function mapTable() {
    var d = cur(), vars = allVarsOf(d);
    if (!vars.length) return '<div class="pm-need">请先勾选至少一个自变量</div>';
    var varCols = d.mappingType === '组合映射' ? vars : vars.slice(0, 1);
    var head = d.mappingType === '区间映射'
      ? '<th>范围下限（闭区间）</th><th>范围上限（闭区间）</th>'
      : varCols.map(function (v, vi) {
          return '<th class="pm-colh' + (d.mappingType === '组合映射' ? ' draggable' : '') + '"' +
            (d.mappingType === '组合映射' ? ' draggable="true" ondragstart="TIDP.colDrag(' + vi + ',event)" ondragover="TIDP.colOver(event)" ondrop="TIDP.colDrop(' + vi + ')"' : '') +
            '>' + (d.mappingType === '组合映射' ? '<i class="pm-grip" title="拖动调整自变量列顺序"></i> ' : '<span class="req">*</span> ') + esc(v.label) + '</th>';
        }).join('');
    var dep = '<th id="pmDepTh">' + esc((d.name || '') + (d.symbol || '')) + (d.unit ? '(' + esc(d.unit) + ')' : '') + '</th>';
    var per = 10, total = Math.max(1, Math.ceil(d.rows.length / per));
    if (P.mpage > total) P.mpage = total;
    var page = d.rows.slice((P.mpage - 1) * per, P.mpage * per);

    function cell(v, ri, ci, opts) {
      var call = 'TIDP.setRow(' + ri + ',' + ci + ',this.value)';
      if (opts && opts.length) {
        return '<td><select onchange="' + call + '"><option value="">请选择</option>' +
          opts.map(function (o) { return '<option' + (String(o) === String(v) ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select></td>';
      }
      return '<td><input type="text" value="' + esc(v) + '" placeholder="请输入" oninput="' + call + '" /></td>';
    }
    var rows = page.map(function (r, rpi) {
      var ri = (P.mpage - 1) * per + rpi, cells = '';
      if (d.mappingType === '区间映射') {
        cells = cell(r[0], ri, 0) + cell(r[1], ri, 1) + cell(r[2], ri, 2);
      } else {
        var n = varCols.length;
        for (var ci = 0; ci < n; ci++) cells += cell(r[ci], ri, ci, enumOptionsForVar(varCols[ci], d));
        cells += cell(r[n], ri, n);
      }
      return '<tr>' + cells + '<td class="pm-op"><span class="op-del" onclick="TIDP.delRow(' + ri + ')">\u2212</span></td></tr>';
    }).join('');
    var span = (d.mappingType === '区间映射' ? 3 : varCols.length + 1) + 1;
    var pg = total <= 1 ? '' : ('<div class="pager tid-pager" style="margin-top:8px">' +
      '<span>共' + d.rows.length + '条</span>' +
      '<span class="pg' + (P.mpage <= 1 ? ' disabled' : '') + '" onclick="TIDP.page(-1)">\u2039</span>' +
      Array.apply(null, Array(total)).map(function (_, i) {
        return '<span class="pg' + (P.mpage === i + 1 ? ' active' : '') + '" onclick="TIDP.goto(' + (i + 1) + ')">' + (i + 1) + '</span>';
      }).join('') +
      '<span class="pg' + (P.mpage >= total ? ' disabled' : '') + '" onclick="TIDP.page(1)">\u203a</span></div>');
    return '<div class="pm-mapwrap"><table class="data-table pm-maptable"><thead><tr>' + head + dep +
      '<th class="pm-op">操作<span class="op-add" onclick="TIDP.addRow()">\uff0b</span></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="' + span + '"><div class="tid-locked" style="padding:14px;text-align:center">请至少配置一行映射数据</div></td></tr>') +
      '</tbody></table>' + pg + '</div>';
  }

  function specOptions(name) {
    var hit = specList().filter(function (s) { return s.name === name; })[0];
    return hit && hit.options.length ? hit.options : null;
  }
  /** 映射表自变量列：规格参数 / 下拉实测值 → 可选项；否则 null（自由输入） */
  function enumOptionsForVar(v, d) {
    if (!v) return null;
    if (v.kind === '规格参数') {
      var so = specOptions(v.label);
      return so && so.length ? so : null;
    }
    if (v.kind === 'measured') {
      var testName = (d && d.vars && d.vars.measured && d.vars.measured.test) ||
        (TID.state && TID.state.name) || '';
      var p = findMeasureParam(testName, v.label);
      if (p && p.type === '下拉选项' && p.options && p.options.length) return p.options.slice();
    }
    return null;
  }

  /** 行间且/或：首条无 join；旧数据按全局 logic 回填 */
  function normalizeRuleJoins(r) {
    if (!r || !Array.isArray(r.ifs)) return r;
    var fallback = r.logic === '当满足任一条件时' ? '或' : '且';
    r.ifs.forEach(function (c, i) {
      if (i === 0) { delete c.join; return; }
      if (c.join !== '且' && c.join !== '或') c.join = fallback;
    });
    return r;
  }
  function syncRuleLogic(r) {
    if (!r || !Array.isArray(r.ifs)) return;
    var joins = r.ifs.slice(1).map(function (c) { return c.join || '且'; });
    if (!joins.length || joins.every(function (j) { return j === '且'; })) r.logic = '当满足所有条件时';
    else if (joins.every(function (j) { return j === '或'; })) r.logic = '当满足任一条件时';
    else r.logic = '按条件连接';
  }
  function formatIfsSummary(r) {
    return (r.ifs || []).map(function (c, i) {
      var body = '[' + [c.test, c.kind, c.varName, c.op, c.target].filter(Boolean).join(' ') + ']';
      return (i === 0 ? '' : ' ' + (c.join || '且') + ' ') + body;
    }).join('');
  }
  function ruleBlock() {
    var d = cur();
    if (!d.rules.length) return '<div class="pm-rules"><span class="pm-lab req">规则：</span><a class="link" onclick="TIDP.addRule()"><i class="fa fa-plus"></i> 规则</a></div>';
    return '<div class="pm-rules"><span class="pm-lab req">规则：</span><a class="link" onclick="TIDP.addRule()"><i class="fa fa-plus"></i> 规则</a></div>' +
      '<div class="pm-rulelist">' + d.rules.map(function (r, i) {
        normalizeRuleJoins(r); syncRuleLogic(r);
        return '<div class="pm-rule"><div class="pm-rule-h"><b>规则 ' + (i + 1) + '</b>' +
          '<a class="link mr-2" onclick="TIDP.editRule(' + i + ')"><i class="fa fa-pencil"></i> 编辑</a>' +
          '<a class="link danger" onclick="TIDP.delRule(' + i + ')"><i class="fa fa-trash"></i> 删除</a></div>' +
          '<div class="pm-rule-b"><span class="pm-k">如果</span>' + formatIfsSummary(r) +
          '<br><span class="pm-k">则</span>' + esc(r.thenVar) + ' = ' + esc(r.thenMode) + (r.thenMode === '固定值' ? ' ' + esc(r.thenValue) : '') +
          (r.thenMode === '公式计算' && r.round && r.round.mode ? '（修约：' + esc(r.round.mode) + '）' : '') + '</div></div>';
      }).join('') + '</div>';
  }

  function renderModal() {
    var d = cur(); if (!d) return;
    var subs = subItemList();
    var inner =
      '<div class="pm-grid">' +
      fitem('名称', true, txt('name', d.name)) + fitem('单位', false, txt('unit', d.unit)) + fitem('符号', false, txt('symbol', d.symbol)) +
      fitem('试验检测显示', false, sw('show', d.show)) +
      (subs.length ? fitem('试验子项', true, '<select onchange="TIDP.setD(\'subItem\',this.value)"><option value="">请选择</option>' +
        subs.map(function (s) { return '<option' + (s === d.subItem ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select>') : '') +
      '</div>' +
      '<div class="pm-divide">试验预设值配置区域</div>' +
      '<div class="pm-grid pm-mapsw"><div class="pm-fi pm-wide">' + fitemInline('是否开启映射配置', false, sw('mappingOn', d.mappingOn)) + '</div></div>' +
      (d.mappingOn ? renderMapping() : '<div class="pm-grid">' + fitem('固定值', true, txt('fixedValue', d.fixedValue)) +
        fitem('备注', false, txt('remark', d.remark)) + fitem('排序', false, txt('sort', d.sort)) + '</div>');
    modalShell(P.idx >= 0 ? '编辑试验预设值' : '新增试验预设值', inner, 'TIDP.saveEdit()', '确 定', 0);
  }

  function fitemInline(lab, req, ctl) {
    return '<span class="pm-lab' + (req ? ' req' : '') + '">' + lab + '：</span><span class="pm-ctl">' + ctl + '</span>';
  }

  function renderMapping() {
    var d = cur();
    var row1 = '<div class="pm-grid">' +
      fitem('映射类型', true, '<select onchange="TIDP.setMap(this.value)">' + MAP_TYPES.map(function (m) {
        return '<option' + (m === d.mappingType ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select>') +
      (d.mappingType === '连续映射' ? fitem('超出范围处理', true, '<span class="pm-rr">' +
        ['返回边界值', '报错'].map(function (o) { return '<label><input type="radio" name="pmOOR" value="' + o + '"' +
          (o === d.outOfRange ? ' checked' : '') + ' onchange="TIDP.setD(\'outOfRange\',this.value)" />' + o + '</label>'; }).join('') + '</span>') : '') +
      fitem('备注', false, txt('remark', d.remark)) +
      fitem('排序', false, txt('sort', d.sort)) +
      '</div>';
    if (d.mappingType === '条件映射') {
      return row1.replace('</div>', '</div>') + ruleBlock();
    }
    var tip = d.mappingType === '连续映射'
      ? '<div class="pm-tip"><i class="fa fa-info-circle"></i> <b>线性插值：</b>它通过连接两个相邻的数据点形成一条直线，并在这条直线上找到所需的估计值。适用于变化相对平稳的数据集，不需要考虑复杂的曲线拟合。</div>'
      : '';
    return row1 + tip + varPanel() + mapTable();
  }

  function depHeader() {
    var d = cur(), th = $('pmDepTh');
    if (th) th.textContent = (d.name || '') + (d.symbol || '') + (d.unit ? '(' + d.unit + ')' : '');
  }
  P.setD = function (k, v) {
    var d = cur(); d[k] = v;
    if (k === 'mappingOn') { P.ensureRowWidth(); renderModal(); }
    else if (k === 'name' || k === 'symbol' || k === 'unit') depHeader();
  };
  P.setMap = function (m) {
    var d = cur(); d.mappingType = m;
    if (m === '组合映射') {
      var n = allVarsOf(d).length;
      if (n < 2) { (global.toast || alert)('组合映射需勾选 2 个及以上自变量'); }
    } else if (allVarsOf(d).length > 1) {
      d.vars.spec = d.vars.spec.slice(0, 1);
      ['preset', 'measured', 'computed'].forEach(function (k) { d.vars[k].params = d.vars[k].params.slice(0, 1); });
    }
    P.ensureRowWidth(); renderModal();
  };
  P.pickSpec = function (name, on) {
    var d = cur();
    if (d.mappingType !== '组合映射') {
      d.vars.spec = on ? [name] : [];
      ['preset', 'measured', 'computed'].forEach(function (k) { d.vars[k].params = []; });
    } else {
      var i = d.vars.spec.indexOf(name);
      if (on && i < 0) d.vars.spec.push(name); else if (!on) d.vars.spec.splice(i, 1);
    }
    P.ensureRowWidth(); renderModal();
  };
  P.varTest = function (k, v) { var d = cur(); d.vars[k].test = v; d.vars[k].params = []; P.ensureRowWidth(); renderModal(); };
  P.varPick = function (k, v) {
    if (!v) return;
    var d = cur(), arr = d.vars[k];
    if (d.mappingType !== '组合映射') { arr.test = arr.test; arr.params = [v]; }
    else if (arr.params.indexOf(v) < 0) arr.params.push(v);
    P.ensureRowWidth(); renderModal();
  };
  P.varUnpick = function (k, v) {
    var d = cur(); d.vars[k].params = d.vars[k].params.filter(function (x) { return x !== v; });
    P.ensureRowWidth(); renderModal();
  };
  P.setRow = function (ri, ci, v) { cur().rows[ri][ci] = v; };
  P.addRow = function () {
    var d = cur(), n = d.mappingType === '区间映射' ? 3 : allVarsOf(d).length + 1;
    d.rows.push(new Array(n).fill(''));
    var total = Math.ceil(d.rows.length / 10); P.mpage = total; renderModal();
  };
  P.delRow = function (ri) {
    var d = cur(); if (d.rows.length === 1) { (global.toast || alert)('至少保留一行'); return; }
    d.rows.splice(ri, 1); renderModal();
  };
  P._coldrag = -1;
  P.colDrag = function (i, ev) { P._coldrag = i; ev.dataTransfer.effectAllowed = 'move'; };
  P.colOver = function (ev) { ev.preventDefault(); };
  P.colDrop = function (i) {
    var d = cur(), from = P._coldrag;
    if (from < 0 || from === i) return;
    function move(arr) { var x = arr.splice(from, 1)[0]; arr.splice(i, 0, x); }
    move(d.vars.spec);
    // 规格参数之外的自变量按出现顺序一起挪，保证列与数据对齐
    var order = allVarsOf(d);
    d.rows = d.rows.map(function (r) {
      var out = r.slice(); var x = out.splice(from, 1)[0]; out.splice(i, 0, x); return out;
    });
    P._coldrag = -1; renderModal();
  };

  P.page = function (dv) {
    var total = Math.max(1, Math.ceil(cur().rows.length / 10));
    P.mpage = Math.min(total, Math.max(1, P.mpage + dv)); renderModal();
  };
  P.goto = function (n) { P.mpage = n; renderModal(); };
  P.delRule = function (i) {
    var d = cur();
    var r = d.rules[i];
    if (r && r.refKey && global.FormulaStore && FormulaStore.removeRef) FormulaStore.removeRef(r.refKey);
    else if (r && r.ruleId && r.formulaRef && r.formulaRef.formulaId && global.FormulaStore && FormulaStore.removeRef) {
      var sample = (TID.ctx && TID.ctx.sampleName) || '电力电缆';
      var test = (TID.state && TID.state.name) || '';
      FormulaStore.removeRef(sample + '|' + test + '|控制参数条件映射|' + (d.name || '控制参数') + '|' + r.ruleId);
    }
    d.rules.splice(i, 1);
    renderModal();
  };
  P.editRule = function (i) { P.ruleIdx = i; openRuleModal(cur().rules[i]); };
  P.addRule = function () { P.ruleIdx = -1; openRuleModal({ logic: '当满足所有条件时', ifs: [{ test: (TID.state && TID.state.name) || '' }], thenVar: cur().name, thenMode: '固定值', thenValue: '', round: { mode: '四舍五入', digits: 2, interval: '0.01', direct: '' } }); };

  P.saveEdit = function () {
    var d = cur(), miss = [];
    if (!d.name) miss.push('名称');
    if (subItemList().length && !d.subItem) miss.push('试验子项');
    if (d.mappingOn) {
      /* 条件映射：参数在规则「如果」里选，不要求勾选自变量 */
      if (d.mappingType === '条件映射') {
        if (!d.rules.length) miss.push('规则');
      } else {
        if (!allVarsOf(d).length) miss.push('自变量');
        if (d.mappingType === '组合映射' && allVarsOf(d).length < 2) miss.push('组合映射需 ≥2 个自变量');
      }
    } else if (!d.fixedValue) miss.push('固定值');
    if (miss.length) { (global.toast || alert)('缺少必填项：' + miss.join('、')); return false; }
    var list = store();
    if (P.idx >= 0) list[P.idx] = clone(d); else list.push(clone(d));
    P.closeEdit(); renderTab();
    return true;
  };

  /* ══════════════ 添加规则（条件映射） ══════════════ */
  function openRuleModal(r) {
    var rr = normalizeRuleJoins(clone(r));
    syncRuleLogic(rr);
    TIDP._rule = rr;
    var inner =
      '<div class="pm-sec"><span class="pm-lab req">如果：</span></div>' +
      '<div class="pm-ifbar">' +
      '<span class="pm-ifhint">条件按行间「且 / 或」连接（左结合）</span>' +
      '<button class="btn-save" onclick="TIDP.ruleAddIf()"><i class="fa fa-plus"></i> 条件</button></div>' +
      '<div class="pm-iflist">' + rr.ifs.map(function (c, i) { return ifRow(c, i); }).join('') + '</div>' +
      '<div class="pm-sec" style="margin-top:18px"><span class="pm-lab req">则：</span></div>' +
      '<div class="pm-then">' +
      '<select onchange="TIDP.ruleSet(\'thenVar\',this.value)">' +
      '<option value="">请选择</option>' +
      [cur().name].concat(allVarsOf(cur()).map(function (v) { return v.label; })).map(function (n) {
        return '<option' + (n === rr.thenVar ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>' +
      '<span class="pm-eq">=</span>' +
      '<select onchange="TIDP.ruleThenMode(this.value)"><option' + (rr.thenMode === '固定值' ? ' selected' : '') + '>固定值</option><option' + (rr.thenMode === '公式计算' ? ' selected' : '') + '>公式计算</option></select>' +
      (rr.thenMode === '固定值'
        ? '<input type="text" value="' + esc(rr.thenValue) + '" placeholder="请输入" oninput="TIDP.ruleSet(\'thenValue\',this.value)" />' +
          '<a class="link pm-ed" onclick="TIDP.ruleDelIf(-1)"><i class="fa fa-trash"></i> 删除</a>'
        : '<input type="text" value="' + esc(rr.formula || '') + '" placeholder="请从公式库选择公式" disabled />' +
          '<a class="link pm-ed" onclick="TIDP.openFormula()"><i class="fa fa-pencil"></i> 选择公式</a>') +
      '</div>' +
      (rr.thenMode === '公式计算'
        ? '<div class="pm-then" style="margin-top:10px"><span class="pm-lab">修约规则：</span>' +
          '<input type="text" value="' + esc(rr.round && rr.round.mode ? rr.round.mode : '') + '" placeholder="" disabled />' +
          '<a class="link pm-ed" onclick="TIDP.openRound()"><i class="fa fa-pencil"></i> 编辑</a></div>'
        : '');
    modalShell('添加规则', inner, 'TIDP.ruleOk()', '确 定', 1, 'pm-src-drop');
  }
  /** 条件映射「如果」：变量是否为下拉选项（实测值 / 带可选项的规格参数） */
  function findMeasureParam(testName, label) {
    if (!label) return null;
    var hit = null;
    function scan(groups) {
      (groups || []).forEach(function (g) {
        (g.params || []).forEach(function (p) {
          if (hit) return;
          if (matchParamLabel(label, p) || fmtPoolName(p) === label || barePoolName(p) === label || p.name === label) hit = p;
        });
      });
    }
    var st = TID.state;
    if (st && (!testName || st.name === testName)) scan(st.measures);
    if (!hit && global.TIDM && typeof TIDM.groups === 'function' && st && st.name === testName) {
      try { scan(TIDM.groups('m')); } catch (e) {}
    }
    return hit;
  }
  function ifVarIsEnum(c) {
    if (!c || !c.varName) return false;
    if (c.kind === '规格参数') {
      var opts = specOptions(c.varName);
      return !!(opts && opts.length);
    }
    if (c.kind === '实测值') {
      var p = findMeasureParam(c.test, c.varName);
      return !!(p && p.type === '下拉选项');
    }
    return false;
  }
  function opsForIf(c) {
    /* 仅下拉枚举用符合/不符合；数值类（计算值/预设值/标称值/普通实测/规格）用对比符号 */
    if (ifVarIsEnum(c)) return OPS_ENUM;
    if (c.kind === '规格参数' || c.kind === '实测值' || c.kind === '预设值' ||
        c.kind === '计算值' || c.kind === '标称值') return OPS_NUM;
    return OPS_TEXT;
  }
  function enumOptionsForIf(c) {
    if (!ifVarIsEnum(c)) return null;
    if (c.kind === '规格参数') return specOptions(c.varName);
    var p = findMeasureParam(c.test, c.varName);
    return (p && p.options && p.options.length) ? p.options : null;
  }
  /** 下拉目标值统一为 targets[]；target 同步为顿号拼接串（列表摘要兼容） */
  function normalizeIfTargets(c) {
    if (!c) return [];
    if (!Array.isArray(c.targets)) {
      var raw = String(c.target || '');
      c.targets = raw ? raw.split(/[、,，]/).map(function (s) { return s.trim(); }).filter(Boolean) : [];
    }
    c.targets = c.targets.map(function (s) { return String(s || '').trim(); }).filter(Boolean);
    c.target = c.targets.join('、');
    return c.targets;
  }
  function enumTargetMsel(c, i, enumOpts) {
    normalizeIfTargets(c);
    var selected = {};
    c.targets.forEach(function (t) { selected[t] = true; });
    var tags = c.targets.map(function (t, ti) {
      return '<span class="tid-tag"><span title="' + esc(t) + '">' + esc(t) + '</span>' +
        '<i class="fa fa-times" onclick="event.stopPropagation();TIDP.ruleIfRemove(' + i + ',' + ti + ')"></i></span>';
    }).join('');
    var rows = enumOpts.map(function (o, oi) {
      var on = !!selected[o];
      return '<div class="tid-opt' + (on ? ' sel' : '') + '" onclick="event.stopPropagation();TIDP.ruleIfToggle(' + i + ',' + oi + ')">' +
        '<span>' + esc(o) + '</span><i class="fa fa-check ck"></i></div>';
    }).join('');
    return '<div class="tid-msel pm-if-msel" id="pmIfMsel' + i + '" onclick="TIDP.ruleIfOpen(' + i + ')">' +
      (tags || '<span class="ph">请选择（可多选）</span>') +
      '<i class="fa fa-angle-down caret"></i>' +
      '<div class="tid-pop" id="pmIfMsel' + i + '_pop" onclick="event.stopPropagation()">' +
        (rows || '<div class="tid-opt is-empty">暂无可选项</div>') +
      '</div></div>';
  }
  function ifRow(c, i) {
    c.kind = c.kind || '';
    var pool = poolFor(c.test);
    var names = c.kind === '规格参数' ? specList().map(function (s) { return s.name; })
      : c.kind === '预设值' ? pool.preset : c.kind === '实测值' ? pool.measured
      : c.kind === '计算值' ? pool.computed
      : c.kind === '标称值' ? (pool.nominal || []) : ['（先选类型）'];
    var ops = opsForIf(c);
    if (c.op && ops.indexOf(c.op) < 0) c.op = '';
    var enumOpts = enumOptionsForIf(c);
    var targetCtl = (c.op === 'is null' || c.op === 'is not null')
      ? '<span class="pm-none"></span>'
      : (enumOpts
        ? enumTargetMsel(c, i, enumOpts)
        : ('<input type="text" value="' + esc(c.target || '') + '" placeholder="请输入" oninput="TIDP.ruleIf(' + i + ',\'target\',this.value)" />'));
    var joinCtl = i === 0
      ? '<span class="pm-ifjoin-ph" aria-hidden="true"></span>'
      : ('<select class="pm-ifjoin" onchange="TIDP.ruleIfJoin(' + i + ',this.value)" title="与上一条件的关系">' +
        JOIN_OPS.map(function (j) {
          return '<option' + ((c.join || '且') === j ? ' selected' : '') + '>' + j + '</option>';
        }).join('') + '</select>');
    return '<div class="pm-ifrow">' + joinCtl +
      '<select onchange="TIDP.ruleIf(' + i + ',\'test\',this.value)">' +
      testList().map(function (t) { return '<option' + (t === c.test ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>' +
      '<select onchange="TIDP.ruleIf(' + i + ',\'kind\',this.value)"><option value="">请选择类型</option>' +
      VAR_KINDS.map(function (k) { return '<option' + (k === c.kind ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select>' +
      '<select onchange="TIDP.ruleIf(' + i + ',\'varName\',this.value)"><option value="">请选择</option>' +
      names.map(function (n) { return '<option' + (n === c.varName ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>' +
      '<select onchange="TIDP.ruleIf(' + i + ',\'op\',this.value)"><option value="">请选择</option>' +
      ops.map(function (o) { return '<option' + (o === c.op ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>' +
      targetCtl +
      '<a class="link danger pm-ed" onclick="TIDP.ruleDelIf(' + i + ')"><i class="fa fa-trash"></i> 删除</a></div>';
  }
  TIDP.ruleSet = function (k, v) { TIDP._rule[k] = v; openRuleModal(TIDP._rule); };
  P.ruleIfJoin = function (i, v) {
    if (!TIDP._rule || !TIDP._rule.ifs[i] || i === 0) return;
    TIDP._rule.ifs[i].join = (v === '或') ? '或' : '且';
    syncRuleLogic(TIDP._rule);
  };
  P.ruleThenMode = function (v) { TIDP._rule.thenMode = v; openRuleModal(TIDP._rule); };
  P.openFormula = function () {
    if (!global.FormulaPicker) { (global.toast || alert)('公式库组件未加载'); return; }
    var rule = TIDP._rule;
    if (!rule.ruleId) rule.ruleId = 'r_' + Date.now().toString(36);
    global.FormulaPicker.open({
      slot: '控制参数条件映射',
      targetName: (cur() && cur().name) || '控制参数',
      ruleId: rule.ruleId,
      current: rule.formulaRef || null
    }, function (res) {
      rule.formula = res.formula;
      rule.formulaRef = res;
      rule.refKey = res.refKey || '';
      openRuleModal(rule);
    });
  };
  P.ruleAddIf = function () {
    TIDP._rule.ifs.push({ test: (TID.state && TID.state.name) || '', join: '且' });
    normalizeRuleJoins(TIDP._rule);
    openRuleModal(TIDP._rule);
  };
  P.ruleDelIf = function (i) {
    if (i < 0) { (global.toast || alert)('规则本身删除请在列表里操作'); return; }
    if (TIDP._rule.ifs.length === 1) { (global.toast || alert)('至少保留一个条件'); return; }
    TIDP._rule.ifs.splice(i, 1);
    normalizeRuleJoins(TIDP._rule);
    openRuleModal(TIDP._rule);
  };
  P.ruleIf = function (i, k, v) {
    var c = TIDP._rule.ifs[i]; c[k] = v;
    if (k === 'target') return; /* 文本输入就地记录，不重绘 */
    if (k === 'op') { openRuleModal(TIDP._rule); return; }
    if (k === 'kind' || k === 'test') { c.varName = ''; c.op = ''; c.target = ''; c.targets = []; }
    if (k === 'varName') {
      c.target = ''; c.targets = [];
      var ops = opsForIf(c);
      if (c.op && ops.indexOf(c.op) < 0) c.op = '';
    }
    openRuleModal(TIDP._rule);
  };
  P.ruleIfOpen = function (i) {
    var box = $('pmIfMsel' + i);
    var pop = $('pmIfMsel' + i + '_pop');
    if (!box || !pop) return;
    var willOpen = !box.classList.contains('open');
    document.querySelectorAll('.tid-pop.open').forEach(function (el) { el.classList.remove('open'); });
    document.querySelectorAll('.tid-msel.open').forEach(function (el) { el.classList.remove('open'); });
    if (willOpen) { box.classList.add('open'); pop.classList.add('open'); }
  };
  function refreshIfMsel(i, keepOpen) {
    var c = TIDP._rule && TIDP._rule.ifs[i];
    var enumOpts = enumOptionsForIf(c);
    var box = $('pmIfMsel' + i);
    if (!c || !enumOpts || !box) { openRuleModal(TIDP._rule); return; }
    var open = keepOpen || box.classList.contains('open');
    box.outerHTML = enumTargetMsel(c, i, enumOpts);
    if (open) {
      var n = $('pmIfMsel' + i);
      var pop = $('pmIfMsel' + i + '_pop');
      if (n) n.classList.add('open');
      if (pop) pop.classList.add('open');
    }
  }
  P.ruleIfToggle = function (i, oi) {
    var c = TIDP._rule.ifs[i];
    var enumOpts = enumOptionsForIf(c) || [];
    var v = enumOpts[oi];
    if (!v) return;
    normalizeIfTargets(c);
    var idx = c.targets.indexOf(v);
    if (idx >= 0) c.targets.splice(idx, 1); else c.targets.push(v);
    c.target = c.targets.join('、');
    refreshIfMsel(i, true);
  };
  P.ruleIfRemove = function (i, ti) {
    var c = TIDP._rule.ifs[i];
    normalizeIfTargets(c);
    if (ti >= 0 && ti < c.targets.length) c.targets.splice(ti, 1);
    c.target = c.targets.join('、');
    refreshIfMsel(i, true);
  };
  P.ruleOk = function () {
    var r = TIDP._rule;
    normalizeRuleJoins(r);
    syncRuleLogic(r);
    r.ifs.forEach(function (c) {
      if (enumOptionsForIf(c)) normalizeIfTargets(c);
    });
    var bad = r.ifs.some(function (c) {
      if (!c.kind || !c.varName || !c.op) return true;
      if (c.op === 'is null' || c.op === 'is not null') return false;
      if (enumOptionsForIf(c)) return !normalizeIfTargets(c).length;
      return !c.target;
    });
    if (bad) { (global.toast || alert)('请补全「如果」里的类型、变量、对比符号与目标值'); return false; }
    if (r.thenMode === '公式计算' && r.formula && !r.ruleId) r.ruleId = 'r_' + Date.now().toString(36);
    /* 保存规则时再兜底登记引用，避免只改文案未走选择器导致引用数仍为 0 */
    if (r.thenMode === '公式计算' && global.FormulaStore && (r.formulaRef || r.formula)) {
      var sample = (TID.ctx && TID.ctx.sampleName) || '电力电缆';
      var test = (TID.state && TID.state.name) || '';
      var fid = (r.formulaRef && r.formulaRef.formulaId) || '';
      var ver = (r.formulaRef && r.formulaRef.version) || 1;
      if (!fid && FormulaStore.parseFormulaTag) {
        var tag = FormulaStore.parseFormulaTag(r.formula);
        if (tag) { fid = tag.formulaId; ver = tag.version; }
      }
      if (fid) {
        var refKey = sample + '|' + test + '|控制参数条件映射|' + ((cur() && cur().name) || '控制参数') + '|' + r.ruleId;
        FormulaStore.upsertRef({
          refKey: refKey,
          formulaId: fid,
          version: ver,
          sampleName: sample,
          testItemName: test,
          slot: '控制参数条件映射',
          targetName: (cur() && cur().name) || '控制参数',
          status: '有效',
          mapping: (r.formulaRef && r.formulaRef.mapping) || {},
          ruleId: r.ruleId
        });
        r.refKey = refKey;
        if (!r.formulaRef) r.formulaRef = { formulaId: fid, version: ver, formula: r.formula, mapping: {}, refKey: refKey, ruleId: r.ruleId };
        else { r.formulaRef.refKey = refKey; r.formulaRef.ruleId = r.ruleId; }
      }
    }
    var d = cur();
    if (P.ruleIdx >= 0) d.rules[P.ruleIdx] = r; else d.rules.push(r);
    closeTo(0);
    renderModal();
    return true;
  };

  /* ══════════════ 编辑修约规则 ══════════════ */
  P.openRound = function () {
    var r = TIDP._rule.round || (TIDP._rule.round = { mode: '四舍五入', digits: 2, interval: '0.01', direct: '' });
    var isInterval = r.mode === '指定间隔修约', isDirect = r.mode === '直接取值';
    var inner =
      '<div class="pm-divide">修约配置</div>' +
      '<div class="pm-round">' +
      '<div class="pm-rrow"><span class="pm-lab">修约方式：</span><select onchange="TIDP.setRound(\'mode\',this.value)">' +
      ROUND_MODES.map(function (m) { return '<option' + (m === r.mode ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></div>' +
      '<div class="pm-rhelp">' + ROUND_HELP[r.mode] + '</div>' +
      (isDirect
        ? '<div class="pm-rrow"><span class="pm-lab">直接取值为：</span><input type="text" value="' + esc(r.direct) + '" oninput="TIDP.setRound(\'direct\',this.value)" /></div>'
        : isInterval
        ? '<div class="pm-rrow"><span class="pm-lab">精度设置：</span><span class="pm-mut">修约间隔</span><select onchange="TIDP.setRound(\'interval\',this.value)">' +
          INTERVALS.map(function (v) { return '<option' + (v === r.interval ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select></div>'
        : '<div class="pm-rrow"><span class="pm-lab">精度设置：</span><span class="pm-mut">保留小数位数</span>' +
          '<span class="tid-step"><button onclick="TIDP.setRound(\'digits\',' + (Number(r.digits) - 1) + ')">−</button>' +
          '<input type="text" value="' + esc(r.digits) + '" oninput="TIDP.setRound(\'digits\',this.value)" />' +
          '<button onclick="TIDP.setRound(\'digits\',' + (Number(r.digits) + 1) + ')">＋</button></span> 位</div>') +
      // PRD §3.4.2.3.3：选「直接取值」时整个边界条件处理模块隐藏
      (isDirect ? '' : '<div class="pm-rrow"><span class="pm-lab">边界条件处理：</span>负数按绝对值修约（对称修约）' +
        '<input type="checkbox" class="flag" checked disabled title="系统强制，不可取消" /></div>') +
      '<div class="pm-divide" style="margin-top:14px">预览效果</div>' +
      '<div class="pm-rrow"><span class="pm-lab">输入值：</span><input type="text" id="pmRin" value="' + esc(P._rin) + '" oninput="TIDP.previewRound()" /></div>' +
      '<div class="pm-rrow"><span class="pm-lab">修约后：</span><input type="text" id="pmRout" value="' + esc(P._rout) + '" disabled /></div>' +
      '</div>';
    modalShell('编辑修约规则', inner, 'TIDP.roundOk()', '确 定', 2, 'pm-narrow');
    P.previewRound();
  };
  P.setRound = function (k, v) {
    var r = TIDP._rule.round;
    if (k === 'digits') {
      // 步进按钮传数字（需要重绘数字框），手工输入传字符串（只刷新预览，避免丢焦点）
      r.digits = Math.max(0, Math.min(10, parseInt(v, 10) || 0));
      if (typeof v === 'number') { P.openRound(); return; }
    } else r[k] = v;
    if (k === 'mode') P.openRound(); else P.previewRound();
  };
  P.previewRound = function () {
    var i = $('pmRin'), o = $('pmRout'); if (!i || !o) return;
    P._rin = i.value;
    var v = roundBy(i.value, { mode: TIDP._rule.round.mode, digits: TIDP._rule.round.digits, interval: Number(TIDP._rule.round.interval), direct: TIDP._rule.round.direct });
    P._rout = v === '' ? '' : String(v);
    o.value = P._rout;
  };
  P.roundOk = function () {
    closeTo(1);
    openRuleModal(TIDP._rule);
  };
  P.toast = function (m) { (global.toast || alert)(m); };

  /** 本地已持久化但规则为空时，回填屏蔽总厚度条件映射种子（不覆盖用户已配规则） */
  function enrichControlsSeed(list, testName) {
    var seeded = (SEED[testName] || []).filter(function (x) { return x.name === '屏蔽总厚度'; })[0];
    if (!seeded || !seeded.rules || !seeded.rules.length) return;
    (list || []).forEach(function (c) {
      if (!c || c.name !== '屏蔽总厚度') return;
      if (c.rules && c.rules.length) return;
      c.mappingOn = true;
      c.mappingType = '条件映射';
      c.fixedValue = '';
      c.rules = clone(seeded.rules);
      if (!c.vars) {
        c.vars = { spec: [], preset: { test: '', params: [] }, measured: { test: '', params: [] }, computed: { test: '', params: [] } };
      }
    });
  }
  P.enrichControlsSeed = function () {
    if (!TID.state) return;
    enrichControlsSeed(TID.state.controls, TID.state.name);
    (TID.state.controls || []).forEach(normalize);
  };

  /* ── 挂到抽屉：Tab 切换时渲染；打开抽屉时按试验项装载 controls ── */
  var _switch = TID.switchTab, _open = TID.open;
  TID.switchTab = function (t) { _switch.call(TID, t); if (t === 'param') renderTab(); };
  P.ensureControls = function () {
    var name = TID.state && TID.state.name;
    if (!TID.state.controls) TID.state.controls = name && SEED[name] ? clone(SEED[name]) : [];
    P.enrichControlsSeed();
    return TID.state.controls;
  };
  TID.open = function (idx) {
    _open.call(TID, idx);
    P.ensureControls();
    P.sub = 'ctrl'; P.q = { name: '', symbol: '' }; P._rin = '7.325'; P._rout = '';
    if (TID.tab === 'param') renderTab();
  };
})(typeof window !== 'undefined' ? window : globalThis);
