/**
 * 试验项抽屉 · 标称值 / 结果判定 / 采集配置 三个 Tab
 * 对齐真实系统截图；依赖 TID（drawer）、TIDPU（共用工具）、TIDM（修约与公式编辑器）。
 */
(function (global) {
  'use strict';
  var TID = global.TID, U = global.TIDPU, TIDM = global.TIDM, TIDN_UTIL = null;
  var esc = U.esc, $ = U.$, clone = U.clone;

  var NOM_TYPES = ['单值', '公差', '范围', '最大值', '最小值', '公式'];
  var MIN_OPS = ['>', '≥'], MAX_OPS = ['<', '≤'];
  /* 区间自变量两侧开闭：a ≤ X ≤ b / a < X ≤ b 等，对齐线上 LIMS */
  var IV_OPS = ['<', '≤'];
  var CMP_OPS_NUM = ['=', '!=', '<', '≤', '>', '≥'];
  /* 实测值为下拉选项/文字时，非标称值对比用符合/不符合（对齐线上） */
  var CMP_OPS_ENUM = ['符合', '不符合'];
  var CMP_CONFORM = '满足';
  /* ── 符号区口径（只有一条规则）──────────────────────────────────
   * 对比符号 = 被对比标称值「自带的上下限符号」，不让配置人员判断方向：
   *   单值 / 公式     没有自带方向 → 人工选 = != < ≤ > ≥（「满足」不可选）
   *   最大值          锁定它的 maxOp（产品标准里通常是 ≤）
   *   最小值          锁定它的 minOp（通常是 ≥）
   *   范围 / 公差     两端同时约束，单个符号表达不了 → 锁定「满足」
   *   上下限符号没填  空态，提示去标称值里补，绝不给默认值
   * 「满足」只承担一个精确定义：区间两端同时成立；它不是「非单值」的同义词。
   * 措辞迭代：原系统写「符合」，语义不准——不是"符合标准"，而是"满足该标称值给出的区间约束"，
   * 统一改为「满足」。
   * 百分比修饰符只有 单值 / 公式 可配：修饰符的用途是把「基准值」推导成「阈值」
   *   （GB/T 12706.2 式(4) t_min ≥ 0.9t_n − 0.1，t_n 是表8 的标称厚度=单值）。
   *   最大/最小值 本身已是阈值，范围/公差 是阈值区间，再打折会造出标准里不存在的判据；
   *   真需要折减应新增一条标称值条目，保留名称与来源条款，可追溯。 */
  function findMeasureParam(name) {
    var k = nameKey(name), hit = null;
    if (!k) return null;
    try { if (global.TIDM && TIDM.groups) TIDM.groups('m'); } catch (e) {}
    ((TID.state || {}).measures || []).forEach(function (g) {
      (g.params || []).forEach(function (p) {
        if (hit) return;
        var label = U && U.fmtPoolName ? U.fmtPoolName(p) : (p.name + (p.unit ? '(' + p.unit + ')' : ''));
        if (nameKey(p.name) === k || nameKey(label) === k) hit = p;
      });
    });
    return hit;
  }
  function leftValueKind(leftType, leftName) {
    if (leftType === '计算值') return 'num';
    var p = findMeasureParam(leftName);
    if (!p) return 'num';
    if (p.type === '下拉选项') return 'enum';
    if (p.type === '文字') return 'text';
    return 'num';
  }
  function isEnumOrTextLeft(leftType, leftName) {
    var k = leftValueKind(leftType, leftName);
    return k === 'enum' || k === 'text';
  }
  /** 存量「包含/不包含/=」在枚举/文字对比里归一到「符合/不符合」 */
  function normalizeEnumCmp(op) {
    if (op === '包含' || op === 'in' || op === '=' || op === '==') return '符合';
    if (op === '不包含' || op === 'not in' || op === '!=' || op === '≠') return '不符合';
    return op;
  }
  function cmpSpec(nomName, side, leftCtx) {
    leftCtx = leftCtx || {};
    if (side !== '标称值对比') {
      if (isEnumOrTextLeft(leftCtx.leftType || '实测值', leftCtx.left)) {
        return { kind: 'pick', ops: CMP_OPS_ENUM };
      }
      return { kind: 'pick', ops: CMP_OPS_NUM };
    }
    if (!nomName) return { kind: 'empty' };
    var it = nomItemOf(nomName);
    if (!it) return { kind: 'pick', ops: CMP_OPS_NUM };   // 跨项/历史引用，清单里查不到 → 退回人工选
    var v = it.v || {};
    if (it.type === '单值' || it.type === '公式') return { kind: 'pick', ops: CMP_OPS_NUM };
    if (it.type === '范围' || it.type === '公差') return { kind: 'locked', op: CMP_CONFORM };
    /* 多行映射的标称值没有 v.minOp / v.maxOp——上下限符号逐行落在因变量列里，
       所以符号要从行数据取，取不到才算「未填」，绝不能因为读错位置而报「未选符号」 */
    if (it.multi) return multiOpSpec(it);
    if (it.type === '最大值') return v.maxOp ? { kind: 'locked', op: v.maxOp } : { kind: 'unset', miss: '上限符号' };
    return v.minOp ? { kind: 'locked', op: v.minOp } : { kind: 'unset', miss: '下限符号' };
  }
  /* 多行映射标称值的符号：同一列各行语义上应一致。
     全部为空 → unset（提示去标称值补）；出现两种以上 → mixed（禁止判定侧随便挑一个） */
  function multiOpSpec(it) {
    var miss = it.type === '最大值' ? '上限符号' : '下限符号';
    var col = ((DEP_COLS[it.type] || [])[0]) || { k: 'v' };
    if (col.k !== 'op') return { kind: 'unset', miss: miss };
    var off = (it.vars || []).length, seen = [];
    (it.rows || []).forEach(function (r) {
      var o = depVal(col, r[off]).op;
      if (o && seen.indexOf(o) < 0) seen.push(o);
    });
    if (!seen.length) return { kind: 'unset', miss: miss };
    if (seen.length > 1) return { kind: 'mixed', ops: seen };
    return { kind: 'locked', op: seen[0] };
  }
  function cmpForcedOp(nomName, side, leftCtx) {
    var sp = cmpSpec(nomName, side, leftCtx);
    return sp.kind === 'locked' ? sp.op : '';
  }
  /** 当前可选对比符号；枚举侧顺带把存量非法符号清掉 */
  function syncCmpToSpec(m) {
    if (!m) return;
    var side = m.side || m._side || '标称值对比';
    var sp = cmpSpec(m.right, side, m);
    if (sp.kind === 'locked') { m.cmp = sp.op; return; }
    if (sp.kind !== 'pick') return;
    if (sp.ops === CMP_OPS_ENUM) m.cmp = normalizeEnumCmp(m.cmp);
    if (m.cmp && sp.ops.indexOf(m.cmp) < 0) m.cmp = '';
  }
  /* 修饰符门槛：只有单值/公式（以及还没选标称值时）渲染，选了收窄类型就整段不渲染 */
  function modAllowed(nomName, side) {
    if (side !== '标称值对比') return true;
    var it = nomItemOf(nomName);
    if (!it) return true;
    return it.type === '单值' || it.type === '公式';
  }
  /* 判定式自检：锁定态必须等于推导值，人工态不许出现「满足」 */
  function thenCmpErr(t) {
    var side = t.side || '标称值对比';
    var sp = cmpSpec(t.right, side, t);
    if (sp.kind === 'mixed') return '被对比标称值各行符号（' + sp.ops.join('/') + '）不一致，请先在标称值里统一';
    if (sp.kind === 'unset') return '被对比标称值还没选' + sp.miss + '，请先到标称值里补上';
    if (sp.kind === 'locked' && t.cmp !== sp.op) return '对比符号由被对比标称值推导为「' + sp.op + '」，不可改成「' + (t.cmp || '空') + '」';
    if (sp.kind === 'pick' && t.cmp === CMP_CONFORM) {
      return side === '标称值对比'
        ? '被对比标称值是单值/公式，对比符号请用 = != < ≤ > ≥，不可用「满足」'
        : '下拉/文字实测值请用「符合 / 不符合」，数值请用 = != < ≤ > ≥，不可用「满足」';
    }
    if (sp.kind === 'pick' && t.cmp && sp.ops.indexOf(t.cmp) < 0) {
      return isEnumOrTextLeft(t.leftType || '实测值', t.left)
        ? '下拉选项/文字实测值的对比符号请用「符合 / 不符合」'
        : '数值参数的对比符号请用 = != < ≤ > ≥';
    }
    return '';
  }
  TIDN_UTIL = { cmpSpec: cmpSpec, cmpForcedOp: cmpForcedOp, modAllowed: modAllowed, thenCmpErr: thenCmpErr,
    nomItemOf: nomItemOf, nomTypeOf: function (n) { return nomTypeOf(n); } };
  global.TIDNU = TIDN_UTIL;
  /* 判定路径两档（方案 B）：
   * - 条件判定：上条件树、下多结论逻辑（旧形态）
   * - 计数判定：上只配一套计数规则，下结论固定「满足→合格 / 不满足→不合格」互补，不配两遍 */
  var CONCL_LOGIC = ['当满足所有条件时', '当满足任一条件时', '不满足任一条件时', '不满足所有条件时'];
  var COUNT_LOGIC_LEGACY = ['计数型：满足条数达标', '计数型：不满足条数超限'];
  var COUNT_PASS = '满足计数规则时';
  var COUNT_FAIL = '不满足计数规则时';
  var COUNT_OPS = ['≥', '>', '≤', '<'];
  var COUNT_FIELD_ROW = '行结论';
  var JUDGE_PATHS = ['条件判定', '计数判定'];
  function isCountLegacy(c) {
    return !!c && (COUNT_LOGIC_LEGACY.indexOf(c.logic) >= 0 || c.logic === COUNT_PASS || c.logic === COUNT_FAIL);
  }
  function emptyCountRule(j) {
    return { obj: levelOf(j), field: '', target: '', op: '≥', n: '' };
  }
  function normalizeRule(r, j) {
    if (LEVELS.indexOf(r.obj) < 0 || levelBlock(r.obj)) r.obj = levelOf(j);
    if (r.field == null) r.field = '';
    if (r.target == null) r.target = '';
    if (!r.op) r.op = '≥';
    if (r.n == null) r.n = '';
    return r;
  }
  /* 计数规则挂在判定对象 j 上（条件区），不再塞进单条结论 */
  function judgeCountRules(j) {
    if (!j.countRules || !j.countRules.length) {
      var legacy = (j.conclusions || []).filter(isCountLegacy)[0];
      if (legacy && (legacy.countRules || legacy.agg)) {
        j.countRules = legacy.countRules && legacy.countRules.length
          ? clone(legacy.countRules)
          : [clone(legacy.agg)];
      } else {
        j.countRules = [emptyCountRule(j)];
      }
    }
    j.countRules.forEach(function (r) { normalizeRule(r, j); });
    return j.countRules;
  }
  function ensureCountConclusions(j) {
    var opts = j.options && j.options.length ? j.options : ['合格', '不合格'];
    var pass = opts[0] || '合格';
    var fail = opts[1] || opts[0] || '不合格';
    j.conclusions = [
      { value: pass, logic: COUNT_PASS },
      { value: fail, logic: COUNT_FAIL }
    ];
  }
  function pathOf(j) {
    if (j.path === '计数判定' || j.path === '条件判定') return j.path;
    if ((j.conclusions || []).some(isCountLegacy) || (j.countRules && j.countRules.length)) {
      j.path = '计数判定';
      judgeCountRules(j);
      ensureCountConclusions(j);
      return j.path;
    }
    j.path = '条件判定';
    return j.path;
  }
  function countFieldPool() {
    if (global.TIDM && typeof TIDM.groups === 'function') {
      try { TIDM.groups('m'); TIDM.groups('c'); } catch (e) { /* 未挂载时忽略 */ }
    }
    var out = [{ name: COUNT_FIELD_ROW, options: ['合格', '不合格'] }];
    function add(groups) {
      (groups || []).forEach(function (g) {
        (g.params || []).forEach(function (p) {
          if (p.type === '下拉选项') {
            out.push({ name: p.name, options: (p.options || []).slice() });
          }
        });
      });
    }
    add(TID.state && TID.state.measures);
    add(TID.state && TID.state.calcs);
    return out;
  }
  function optionsOfField(field) {
    var pool = countFieldPool();
    for (var i = 0; i < pool.length; i++) if (pool[i].name === field) return pool[i].options;
    return [];
  }
  /* 判断层级只有两档：线芯 / 试验。
   * 「试样」「样段」永久下线——无论样品「是否制样」取何值都不出现，选项本身不再渲染。
   * 「是否制样」不影响判断层级，只决定样品是否走制备环节、以及试验信息里是否展示样段与试样数量。
   *
   * 线芯可用性（Story202701-01-01 §6）：
   *   - 「是否电缆=是」&&「电缆结构=多芯」→ 展示「线芯」
   *   - 同时「多芯电缆试验线芯数=整缆」→ 展示但不可选（整缆按整项结论，不按相别）
   *   - 线芯数取其它值 → 允许选中「线芯」
   *   - 非电缆 / 单芯 → 不展示「线芯」 */
  var LEVELS = ['线芯', '试验'];
  function levelHide(m) {
    if (m !== '线芯') return '';
    var s = (TID.ctx && TID.ctx.sample) || {};
    if (!s.isCable) return '样品「是否电缆=否」，不存在线芯';
    if (s.cableStruct === '单芯') return '样品「是否电缆=是」且「电缆结构=单芯」，不存在线芯';
    return '';
  }
  function levelDisabled(m) {
    if (m !== '线芯') return '';
    if (levelHide(m)) return '';
    var st = TID.state || {};
    if (st.coreMode === '整缆' || st.wholeCable) {
      return '试验信息「多芯电缆试验线芯数=整缆」时按整项判定，线芯层级不可选';
    }
    return '';
  }
  /* 兼容旧名：隐藏或禁用都算不可选用 */
  function levelBlock(m) { return levelHide(m) || levelDisabled(m); }
  /* 展示档位：仅隐藏的不渲染；禁用的仍展示但不可点 */
  function levelPool() { return LEVELS.filter(function (m) { return !levelHide(m); }); }
  /* 当前样品可选用的第一档（跳过隐藏与禁用），也是新建默认层级 */
  function levelDefault() {
    for (var i = 0; i < LEVELS.length; i++) {
      if (!levelHide(LEVELS[i]) && !levelDisabled(LEVELS[i])) return LEVELS[i];
    }
    return LEVELS[LEVELS.length - 1];
  }
  /* 兜住历史值：试样 / 样段 / 隐藏或禁用的线芯，一律回落到可选用档 */
  function levelOf(j) {
    var m = j && j.level;
    return (LEVELS.indexOf(m) >= 0 && !levelHide(m) && !levelDisabled(m)) ? m : levelDefault();
  }
  var LEVEL_HINT = {
    '线芯': '每个相别各判一个结论（合格/不合格），3 芯即产出 3 条结论',
    '试验': '整个试验项只判一个结论'
  };

  function norm() { return (TID.state.subItems || []).map(function (s) { return s.name; }).filter(Boolean); }
  function hasSubs() { return norm().length > 0; }

  /* GB/T 3956-2008 表C.2 紧压绞合圆形导体最大/最小直径（线上 10 条/页共 2 页：25–300 + 400–630） */
  var SEED_COMPACT_DIA_ROWS = [
    ['紧压绞合圆形', '25', '5.6', '6.5'], ['紧压绞合圆形', '35', '6.6', '7.5'],
    ['紧压绞合圆形', '50', '7.7', '8.6'], ['紧压绞合圆形', '70', '9.3', '10.2'],
    ['紧压绞合圆形', '95', '11.0', '12.0'], ['紧压绞合圆形', '120', '12.3', '13.5'],
    ['紧压绞合圆形', '150', '13.7', '15.0'], ['紧压绞合圆形', '185', '15.3', '16.8'],
    ['紧压绞合圆形', '240', '17.6', '19.2'], ['紧压绞合圆形', '300', '19.7', '21.6'],
    ['紧压绞合圆形', '400', '22.3', '24.6'], ['紧压绞合圆形', '500', '25.3', '27.6'],
    ['紧压绞合圆形', '630', '28.7', '32.5']
  ];
  function seedCompactDia(testName) {
    return { name: '导体最大最小直径（紧压绞合圆型）', symbol: '', unit: 'mm',
      remark: 'GB/T 3956-2008 表C.2', multi: true, type: '范围',
      vars: [{ kind: 'measured', label: '导体结构', mode: 'fixed', test: testName },
             { kind: '规格参数', label: '导体标称截面积S(mm²)', mode: 'fixed' }],
      rows: SEED_COMPACT_DIA_ROWS.map(function (r) { return r.slice(); }) };
  }

  /* ══════════════ 一、标称值 ══════════════ */
  var SEED_N = {
    /* DL/T 1476 表16：携带型短路接地线线缆成组直流电阻限值（按导线截面积） */
    '线缆成组直流电阻试验': [
      { sub: '', items: [
        { name: '每米直流电阻限值', symbol: 'r_lim', unit: 'mΩ/m',
          remark: 'DL/T 1476—2023 表16；平均每米电阻应小于表列值',
          multi: true, type: '最大值',
          vars: [{ kind: '规格参数', label: '导线截面积S(mm²)', mode: 'fixed' }],
          rows: [
            ['25', '0.79'], ['35', '0.56'], ['50', '0.40'],
            ['70', '0.28'], ['95', '0.21'], ['120', '0.16']
          ] }
      ] }
    ],
    /* GB/T 3956-2008 表2 第2种绞合导体 20℃ 最大直流电阻（不镀/镀金属退火铜线，25–1000 mm²；线上 10 条/页共 3 页） */
    '导体直流电阻': [
      { sub: '', items: [
        { name: '导体直流电阻限值（铜芯）', symbol: 'R₂₀_max', unit: 'Ω/km', remark: 'GB/T 3956-2008 表2', multi: true, type: '最大值',
          vars: [{ kind: 'measured', label: '导体类型', mode: 'fixed', test: '导体直流电阻' },
                 { kind: '规格参数', label: '导体标称截面积S(mm²)', mode: 'fixed' }],
          rows: (function () {
            var un = '不镀金属退火铜线', pl = '镀金属退火铜线';
            return [
              [un, '25', '0.727'], [un, '35', '0.524'], [un, '50', '0.387'], [un, '70', '0.268'], [un, '95', '0.193'],
              [un, '120', '0.153'], [un, '150', '0.124'], [un, '185', '0.0991'], [un, '240', '0.0754'], [un, '300', '0.0601'],
              [un, '400', '0.0470'], [un, '500', '0.0366'], [un, '630', '0.0283'], [un, '800', '0.0221'], [un, '1000', '0.0176'],
              [pl, '25', '0.734'], [pl, '35', '0.529'], [pl, '50', '0.391'], [pl, '70', '0.270'], [pl, '95', '0.195'],
              [pl, '120', '0.154'], [pl, '150', '0.126'], [pl, '185', '0.100'], [pl, '240', '0.0762'], [pl, '300', '0.0607'],
              [pl, '400', '0.0475'], [pl, '500', '0.0369'], [pl, '630', '0.0286'], [pl, '800', '0.0224'], [pl, '1000', '0.0177']
            ];
          })() }
      ] }
    ],
    /* 图3：GB/T 2951.11-2008 表5 护套老化前机械性能下限 */
    '非金属护套老化前机械性能': [
      { sub: '', items: [
        { name: '护套抗张强度最小值（老化前）', symbol: 'sig_sh_min', unit: 'N/mm²', remark: 'GB/T 2951.11-2008 表5', multi: false, type: '最小值',
          v: { minOp: '≥', min: '12.5' } },
        { name: '护套断裂伸长率下限（老化前）', symbol: 'eps_sh_min', unit: '%', remark: 'GB/T 2951.11-2008 表5', multi: false, type: '最小值',
          v: { minOp: '≥', min: '150' } }
      ] }
    ],
    /* 图5：GB/T 12706.2-2020 表 热延伸限值（XLPE 绝缘） */
    'XLPE绝缘的热延伸试验': [
      { sub: '', items: [
        { name: '负荷下最大伸长率', symbol: 'e_load_max', unit: '%', remark: 'GB/T 12706.2-2020 表10', multi: false, type: '最大值',
          v: { maxOp: '≤', max: '175' } },
        { name: '冷却后最大永久伸长率', symbol: 'e_perm_max', unit: '%', remark: 'GB/T 12706.2-2020 表10', multi: false, type: '最大值',
          v: { maxOp: '≤', max: '15' } }
      ] }
    ],
    /* YJV：S_m 移到计算参数供 Δd_S 查表；只留外护套标称厚度，带条件修约 */
    '结构尺寸检查— 非金属护套': [
      { sub: '', items: [
        { name: '外护套标称厚度', symbol: 't_os', unit: 'mm',
          remark: 't_os = 0.035×D_os + 1.0（mm）',
          multi: false, type: '公式',
          v: { formula: '[F-007 v1] 外护套标称厚度：t_os = 0.035 × D_os + 1.0',
               formulaRef: { formulaId: 'F-007', version: 1, formulaName: '外护套标称厚度',
                 mapping: {
                   '0.035': { targetKind: '常量', targetName: '0.035', status: '常量' },
                   D_os: { targetTest: '结构尺寸检查— 非金属护套', targetKind: '计算值', targetName: '挤包外护套前假设直径D_os(mm)', status: '自动匹配' },
                   '1.0': { targetKind: '常量', targetName: '1.0', status: '常量' }
                 } },
               round: { condOn: true, base: { mode: '四舍六入五成双', digits: 1, interval: '0.01', direct: '' }, rules: [
                 { logic: '当满足所有条件时', ifs: [{ kind: '标称值', varName: '外护套标称厚度t_os(mm)', op: '<', target: '1.8' }],
                   then: { mode: '直接取值', digits: 1, interval: '0.01', direct: '1.8' } },
                 { logic: '当满足所有条件时', ifs: [{ kind: '标称值', varName: '外护套标称厚度t_os(mm)', op: '≥', target: '1.8' }],
                   then: { mode: '四舍六入五成双', digits: 1, interval: '0.01', direct: '' } }
               ] } } }
      ] }
    ],
    /* 线上 YJV22：抗张≥12.5、断裂伸长率≥200（表20 / 对齐标准要求文案） */
    '老化前绝缘的机械性能': [
      { sub: '', items: [
        { name: '抗张强度最小值（老化前）', symbol: '', unit: 'N/mm²', remark: 'GBT 12706.2-2020 表20 / GBT 2951.11-2008', multi: false, type: '最小值', v: { minOp: '≥', min: '12.5' } },
        { name: '断裂伸长率最小值（老化前）', symbol: '', unit: '%', remark: 'GBT 12706.2-2020 表20（≥200%）', multi: false, type: '最小值', v: { minOp: '≥', min: '200' } }
      ] }
    ],
    '结构尺寸检查— 导体&绝缘厚度&金属屏蔽': [
      { sub: '导体', items: [
        { name: '导体最少单线数量', symbol: '', unit: '根', remark: '', multi: true, type: '最小值',
          vars: [{ kind: 'measured', label: '导体结构', mode: 'fixed', test: '结构尺寸检查— 导体&绝缘厚度&金属屏蔽' },
                 { kind: '规格参数', label: '导体标称截面积S(mm²)', mode: 'interval' }],
          rows: [['非紧压绞合圆形', { a: '25', b: '35' }, '7'], ['非紧压绞合圆形', { a: '50', b: '95' }, '19'],
                 ['非紧压绞合圆形', { a: '120', b: '240' }, '37'], ['非紧压绞合圆形', { a: '630', b: '1000' }, '91'],
                 ['紧压绞合圆形', { a: '25', b: '50' }, '6'], ['紧压绞合圆形', { a: '70', b: '95' }, '15'],
                 ['紧压绞合圆形', { a: '120', b: '150' }, '18'], ['紧压绞合圆形', { a: '150', b: '185' }, '30'],
                 ['紧压绞合圆形', { a: '240', b: '300' }, '34']] },
        seedCompactDia('结构尺寸检查— 导体&绝缘厚度&金属屏蔽'),
        { name: '导体最大直径（铜芯，实心/非紧压绞合）', symbol: '', unit: 'mm', remark: '', multi: true, type: '最大值',
          vars: [{ kind: 'measured', label: '导体结构', mode: 'fixed', test: '结构尺寸检查— 导体&绝缘厚度&金属屏蔽' }, { kind: '规格参数', label: '导体标称截面积S(mm²)', mode: 'fixed' }],
          rows: (function (flat, w) { var o = []; for (var i = 0; i < flat.length; i += w) o.push(flat.slice(i, i + w)); return o; })(
            '实心导体|25|5.7|实心导体|35|6.7|实心导体|50|7.8|实心导体|70|9.4|实心导体|95|11.0|实心导体|120|12.4|实心导体|150|13.8|实心导体|185|15.4|实心导体|240|17.6|实心导体|300|19.8'.split('|'), 3) },
        { name: '导体最小直径（铜芯，实心）', symbol: '', unit: 'mm', remark: '', multi: true, type: '最小值',
          vars: [{ kind: 'measured', label: '导体结构', mode: 'fixed', test: '结构尺寸检查— 导体&绝缘厚度&金属屏蔽' }, { kind: '规格参数', label: '导体标称截面积S(mm²)', mode: 'fixed' }],
          rows: (function (flat, w) { var o = []; for (var i = 0; i < flat.length; i += w) o.push(flat.slice(i, i + w)); return o; })(
            '实心导体|25|5.5|实心导体|35|6.5|实心导体|50|7.5|实心导体|70|9.1|实心导体|95|10.7|实心导体|120|12.1|实心导体|150|13.5|实心导体|185|15.0|实心导体|240|17.2|实心导体|300|19.3'.split('|'), 3) }
      ] },
      { sub: '绝缘厚度测量', items: [
        /* GB/T 12706.2 表8 的「绝缘标称厚度」是固定基准值 → 单值；
           式(4) t_min ≥ 0.9t_n − 0.1 的下限由判定侧的百分比修饰符推导，不写在标称值里 */
        { name: '绝缘标称厚度', symbol: 't_n', unit: 'mm', remark: 'GBT 12706.2 表8', multi: false, type: '单值', v: { single: '3.4' } },
        { name: '偏心率标称最大值', symbol: '', unit: '%', remark: '', multi: false, type: '最大值', v: { maxOp: '≤', max: '15' } }
      ] },
      { sub: '金属屏蔽', items: [
        { name: '铜带标称厚度', symbol: 't_s_nom', unit: 'mm', remark: '', multi: false, type: '单值', v: { single: '0.10' } },
        { name: '铜带标称搭盖率', symbol: 'η_nom', unit: '%', remark: '', multi: false, type: '最小值', v: { minOp: '≥', min: '15' } },
        { name: '铜带最小搭盖率', symbol: 'η_min', unit: '%', remark: '', multi: false, type: '最小值', v: { minOp: '≥', min: '5' } }
      ] }
    ],
    /* 标称值顺序对齐线上采集配置：最少单线 → 最大直径 → 最小直径 → 紧压直径范围 → 绝缘/偏心 */
    '结构尺寸检查— 导体&绝缘厚度': [
      { sub: '导体', items: [
        { name: '导体最少单线数量', symbol: '', unit: '根', remark: '', multi: true, type: '最小值',
          vars: [{ kind: 'measured', label: '导体结构', mode: 'fixed', test: '结构尺寸检查— 导体&绝缘厚度' },
                 { kind: '规格参数', label: '导体标称截面积S(mm²)', mode: 'interval' }],
          rows: [['非紧压绞合圆形', { a: '25', b: '35' }, '7'], ['非紧压绞合圆形', { a: '50', b: '95' }, '19'],
                 ['非紧压绞合圆形', { a: '120', b: '240' }, '37'], ['非紧压绞合圆形', { a: '630', b: '1000' }, '91'],
                 ['紧压绞合圆形', { a: '25', b: '50' }, '6'], ['紧压绞合圆形', { a: '70', b: '95' }, '15'],
                 ['紧压绞合圆形', { a: '120', b: '150' }, '18'], ['紧压绞合圆形', { a: '150', b: '185' }, '30'],
                 ['紧压绞合圆形', { a: '240', b: '300' }, '34']] },
        { name: '导体最大直径（铜芯，实心/非紧压绞合）', symbol: '', unit: 'mm', remark: '', multi: true, type: '最大值',
          vars: [{ kind: 'measured', label: '导体结构', mode: 'fixed', test: '结构尺寸检查— 导体&绝缘厚度' }, { kind: '规格参数', label: '导体标称截面积S(mm²)', mode: 'fixed' }],
          rows: (function (flat, w) { var o = []; for (var i = 0; i < flat.length; i += w) o.push(flat.slice(i, i + w)); return o; })(
            '实心导体|25|5.7|实心导体|35|6.7|实心导体|50|7.8|实心导体|70|9.4|实心导体|95|11.0|实心导体|120|12.4|实心导体|150|13.8|实心导体|185|15.4|实心导体|240|17.6|实心导体|300|19.8'.split('|'), 3) },
        { name: '导体最小直径（铜芯，实心）', symbol: '', unit: 'mm', remark: '', multi: true, type: '最小值',
          vars: [{ kind: 'measured', label: '导体结构', mode: 'fixed', test: '结构尺寸检查— 导体&绝缘厚度' }, { kind: '规格参数', label: '导体标称截面积S(mm²)', mode: 'fixed' }],
          rows: (function (flat, w) { var o = []; for (var i = 0; i < flat.length; i += w) o.push(flat.slice(i, i + w)); return o; })(
            '实心导体|25|5.5|实心导体|35|6.5|实心导体|50|7.5|实心导体|70|9.1|实心导体|95|10.7|实心导体|120|12.1|实心导体|150|13.5|实心导体|185|15.0|实心导体|240|17.2|实心导体|300|19.3'.split('|'), 3) },
        seedCompactDia('结构尺寸检查— 导体&绝缘厚度')
      ] },
      { sub: '绝缘厚度测量', items: [
        { name: '绝缘标称厚度', symbol: 't_n', unit: 'mm', remark: 'GBT 12706.2 表8', multi: false, type: '单值', v: { single: '3.4' } },
        { name: '偏心率标称最大值', symbol: '', unit: '%', remark: '', multi: false, type: '最大值', v: { maxOp: '≤', max: '15' } }
      ] }
    ],
    /* 线上标称：搭盖率均值≥15、每处≥5、厚度 0.10 */
    '结构尺寸检查— 金属屏蔽': [
      { sub: '', items: [
        { name: '铜带标称搭盖率', symbol: 'η_nom', unit: '%', remark: '', multi: false, type: '最小值', v: { minOp: '≥', min: '15' } },
        { name: '铜带最小搭盖率', symbol: 'η_min', unit: '%', remark: '', multi: false, type: '最小值', v: { minOp: '≥', min: '5' } },
        { name: '铜带标称厚度', symbol: 't_s_nom', unit: 'mm', remark: '', multi: false, type: '单值', v: { single: '0.10' } }
      ] }
    ],
    'XLPE绝缘的收缩试验': [
      { sub: '', items: [
        { name: '最大允许收缩率上限', symbol: '', unit: '%', remark: 'GB/T 12706.2—2020 表15 XLPE列（线上标称按收缩率配置）',
          multi: false, type: '最大值', v: { maxOp: '≤', max: '4' } }
      ] }
    ],
    /* 线上 YJV22 jgcc3b：钢带铠装标称厚度按 D_A 查表；另有最大允许间隙率 */
    '结构尺寸检查— 非金属护套&钢带铠装': [
      { sub: '金属铠装', items: [
        { name: '钢带铠装标称厚度', symbol: 't_b', unit: 'mm',
          remark: '按铠装前综合假设直径 D_A 查 GB/T 12706.2 表11：D_A≤30→0.2；30<D_A≤70→0.5；D_A>70→0.8',
          multi: false, type: '单值', v: { single: '0.5' } },
        { name: '钢带铠装最大允许间隙率', symbol: '', unit: '%', remark: '',
          multi: false, type: '最大值', v: { maxOp: '≤', max: '50' } }
      ] },
      { sub: '非金属护套厚度测量', items: [
        { name: '外护套标称厚度', symbol: 't_os', unit: 'mm',
          remark: 't_os = 0.035×D_os + 1.0（mm）',
          multi: false, type: '公式',
          v: { formula: '[F-007 v1] 外护套标称厚度：t_os = 0.035 × D_os + 1.0',
               formulaRef: { formulaId: 'F-007', version: 1, formulaName: '外护套标称厚度',
                 mapping: {
                   '0.035': { targetKind: '常量', targetName: '0.035', status: '常量' },
                   D_os: { targetTest: '结构尺寸检查— 非金属护套&钢带铠装', targetKind: '计算值', targetName: '挤包外护套前假设直径D_os(mm)', status: '自动匹配' },
                   '1.0': { targetKind: '常量', targetName: '1.0', status: '常量' }
                 } },
               round: { condOn: true, base: { mode: '四舍六入五成双', digits: 1, interval: '0.01', direct: '' }, rules: [
                 { logic: '当满足所有条件时', ifs: [{ kind: '标称值', varName: '外护套标称厚度t_os(mm)', op: '<', target: '1.8' }],
                   then: { mode: '直接取值', digits: 1, interval: '0.01', direct: '1.8' } },
                 { logic: '当满足所有条件时', ifs: [{ kind: '标称值', varName: '外护套标称厚度t_os(mm)', op: '≥', target: '1.8' }],
                   then: { mode: '四舍六入五成双', digits: 1, interval: '0.01', direct: '' } }
               ] } } }
      ] }
    ]
  };
  SEED_N['老化前绝缘的机械性能试验'] = SEED_N['老化前绝缘的机械性能'];
  SEED_N['非金属护套老化前的机械性能试验'] = SEED_N['非金属护套老化前机械性能'];

  /**
   * 仅清理「种子遗留」的修约夹带文案；禁止在每次渲染时改写用户已保存备注，
   * 否则会出现「备注保存成功但一刷新/一重绘又被改掉」的假失败。
   * HTML 截断风险由 nomSummary 里的 esc() 兜住。
   */
  var SEED_REMARK_SCRUB = {
    '外护套标称厚度': 't_os = 0.035×D_os + 1.0（mm）'
  };
  function scrubLegacySeedRemarks(groups) {
    (groups || []).forEach(function (g) {
      (g.items || []).forEach(function (it) {
        if (!it || !SEED_REMARK_SCRUB[it.name]) return;
        var r = String(it.remark || '');
        if (!/[＜<].*时取|修约保留/.test(r)) return;
        it.remark = SEED_REMARK_SCRUB[it.name];
      });
    });
  }
  function nomGroups() {
    var st = TID.state;
    if (!st.nominals) {
      var seed = SEED_N[st.name];
      st.nominals = seed ? clone(seed) : (hasSubs() ? norm().map(function (s) { return { sub: s, items: [] }; }) : [{ sub: '', items: [] }]);
      scrubLegacySeedRemarks(st.nominals);
    }
    return st.nominals;
  }
  var N = { rail: 0, pages: {}, NOM_PER: 10, ensureGroups: nomGroups };
  function nomPageKey(gi, ii) { return gi + '-' + ii; }
  function nomCurPage(gi, ii, rowCount) {
    var per = N.NOM_PER, totalP = Math.max(1, Math.ceil(rowCount / per));
    var p = N.pages[nomPageKey(gi, ii)] || 1;
    if (p > totalP) p = totalP;
    if (p < 1) p = 1;
    N.pages[nomPageKey(gi, ii)] = p;
    return p;
  }
  function nomPagerHtml(gi, ii, rowCount) {
    var per = N.NOM_PER, totalP = Math.max(1, Math.ceil(rowCount / per));
    if (totalP <= 1) return '';
    var cur = nomCurPage(gi, ii, rowCount);
    return '<div class="pager tid-pager"><span class="pg' + (cur <= 1 ? ' disabled' : '') + '"' +
      (cur <= 1 ? '' : ' onclick="TIDN.nomPage(' + gi + ',' + ii + ',-1)"') + '>‹</span>' +
      Array.apply(null, Array(totalP)).map(function (_, i) {
        var n = i + 1;
        return '<span class="pg' + (cur === n ? ' active' : '') + '" onclick="TIDN.nomGoto(' + gi + ',' + ii + ',' + n + ')">' + n + '</span>';
      }).join('') +
      '<span class="pg' + (cur >= totalP ? ' disabled' : '') + '"' +
      (cur >= totalP ? '' : ' onclick="TIDN.nomPage(' + gi + ',' + ii + ',1)"') + '>›</span></div>';
  }

  function railHtml(active, onChange) {
    if (!hasSubs()) return '';
    // 标称值等：左侧只列试验子项（主项名已在基本信息）
    return '<div class="nv-rail"><div class="nv-rail-t"><i class="nv-bar"></i>试验子项</div>' +
      norm().map(function (s, i) {
        return '<div class="nv-item' + (i === active ? ' on' : '') + '" onclick="' + onChange + '(' + i + ')">' + esc(s) + '</div>';
      }).join('') + '</div>';
  }
  /* 结果判定：左侧含「整项」+ 各子项。rail 0=整项，1..n=子项 */
  function judgeRailHtml(active) {
    if (!hasSubs()) return '';
    var name = (TID.state && TID.state.name) || '本试验项';
    var short = name.length > 14 ? name.slice(0, 13) + '…' : name;
    return '<div class="nv-rail"><div class="nv-rail-t"><i class="nv-bar"></i>判定范围</div>' +
      '<div class="nv-item nv-item-parent' + (active === 0 ? ' on' : '') + '" onclick="TIDJ.pickRail(0)" title="' + esc(name) + '">' + esc(short) + '</div>' +
      norm().map(function (s, i) {
        return '<div class="nv-item nv-item-child' + (active === i + 1 ? ' on' : '') + '" onclick="TIDJ.pickRail(' + (i + 1) + ')">' + esc(s) + '</div>';
      }).join('') + '</div>';
  }
  function isItemRail() { return hasSubs() && J.rail === 0; }
  function isSubRail() { return hasSubs() && J.rail > 0; }
  function judgeKey() {
    if (!hasSubs()) return '__self__';
    if (J.rail === 0) return '__item__';
    return norm()[J.rail - 1] || ('#' + (J.rail - 1));
  }
  function applyJudgeSeed(j0, seed, asItem) {
    if (!seed) return j0;
    j0.conditions = clone(seed.conditions || []);
    j0.conclusions = clone(seed.conclusions || []);
    if (seed.level) j0.level = seed.level;
    if (seed.method) j0.method = seed.method;
    if (seed.path) j0.path = seed.path;
    if (seed.ruleMode) j0.ruleMode = seed.ruleMode;
    if (seed.countRules) j0.countRules = clone(seed.countRules);
    if (!asItem && j0.ruleMode === '判定对比') j0.ruleMode = '试验参数对比';
    j0.level = levelOf(j0);
    pathOf(j0);
    return j0;
  }
  function blankJudge(asItem) {
    return { param: '结论', paramType: '下拉选项', options: ['合格', '不合格'], method: '系统判定',
      level: levelDefault(),
      ruleMode: asItem ? '判定对比' : '试验参数对比',
      conditions: [], conclusions: [] };
  }
  /* 有子项时一次性灌入整项+各子项种子，避免整项提示「子项未配置」时其实种子已有 */
  function hydrateAllJudgeSeeds() {
    if (!hasSubs() || !TID.state) return;
    var seedBag = SEED_J[TID.state.name];
    if (!seedBag) return;
    if (!TID.state.judges) TID.state.judges = {};
    var bag = TID.state.judges;
    if (!bag.__item__) bag.__item__ = applyJudgeSeed(blankJudge(true), seedBag.__item__, true);
    norm().forEach(function (s) {
      if (!bag[s]) bag[s] = applyJudgeSeed(blankJudge(false), seedBag[s], false);
    });
  }
  function subJudgeConfigured(subName) {
    hydrateAllJudgeSeeds();
    var sj = ((TID.state && TID.state.judges) || {})[subName];
    if (!sj) return false;
    if (sj.method === '人工判定') return true;
    return !!(sj.conclusions && sj.conclusions.length);
  }
  function missingSubJudges() {
    return norm().filter(function (s) { return !subJudgeConfigured(s); });
  }

  /* 区间形态的自变量按国标写法渲染：25≤S≤35 / 30<D_A≤70，中间取该规格的符号（取名称里最后一段拉丁字母） */
  /* 自变量形态只有 fixed / interval 两个值（与种子、入库契约一致）；
     兼容历史数据里出现过的中文写法，避免弹窗按形态分支走错导致整列值渲染为空 */
  function isIV(v) { return v && (v.mode === 'interval' || v.mode === '区间'); }
  function varSymbol(v) {
    var s = String((v && v.label) || '');
    var m = s.match(/([A-Za-zΑ-Ωα-ω][A-Za-z0-9_Α-Ωα-ω]*)\s*(?:\(|（)/);
    if (m) return m[1];
    m = s.match(/([A-Za-z][A-Za-z0-9_]*)/);
    return m ? m[1] : 'X';
  }
  function ivCell(c) {
    if (c && typeof c === 'object') {
      return {
        a: c.a == null ? '' : String(c.a).trim(),
        b: c.b == null ? '' : String(c.b).trim(),
        opL: c.opL || '≤',
        opR: c.opR || '≤'
      };
    }
    return { a: c == null || c === '' ? '' : String(c).trim(), b: '', opL: '≤', opR: '≤' };
  }
  /* 单侧区间：空侧不拼比较符。例 30≤D_A / 30<D_A≤70 / 70<D_A（对齐线上） */
  function cellText(c, varDef) {
    if (c && typeof c === 'object') {
      var x = ivCell(c);
      var sym = varSymbol(varDef);
      var left = x.a !== '' ? (x.a + (x.opL || '≤')) : '';
      var right = x.b !== '' ? ((x.opR || '≤') + x.b) : '';
      return left + sym + right;
    }
    return c == null ? '' : String(c);
  }
  function ivOpSelectHtml(ri, vi, which, cur, visible) {
    return '<select class="nv-iop" data-side="' + which + '" title="' + (which === 'opL' ? '下限' : '上限') + '开闭"' +
      (visible ? '' : ' hidden') +
      ' onchange="TIDN.setNRow(' + ri + ',' + vi + ',\'' + which + '\',this.value)">' +
      IV_OPS.map(function (op) { return '<option' + (op === cur ? ' selected' : '') + '>' + op + '</option>'; }).join('') +
      '</select>';
  }
  /* 图1-图6：多行映射下因变量列随标称值类型变化
   *  单值 → 一列（列头留空）；公差 → 基准单值 / (-) 负偏差 / (+) 正偏差；
   *  范围 → 最小值 + 最大值（各带比较符号）；最大值 / 最小值 → 一列（带比较符号）；
   *  公式 → 系统明确禁止开启多行映射 */
  var DEP_COLS = {
    '单值': [{ k: 'v', h: '' }],
    '公差': [{ k: 'v', h: '基准单值' }, { k: 'v', h: '(-) 负偏差' }, { k: 'v', h: '(+) 正偏差' }],
    '范围': [{ k: 'op', h: '最小值', ops: MIN_OPS, defOp: '≥' }, { k: 'op', h: '最大值', ops: MAX_OPS, defOp: '≤' }],
    '最大值': [{ k: 'op', h: '最大值', ops: MAX_OPS, defOp: '≤' }],
    '最小值': [{ k: 'op', h: '最小值', ops: MIN_OPS, defOp: '≥' }]
  };
  function depCols(type) { return (DEP_COLS[type] || [{ k: 'v', h: type }]).map(function (c) { return c.h; }); }
  /* 因变量单元格取值归一：种子可以只写数值，这里按列的默认符号补成 { op, val }，
     卡片与编辑弹窗共用同一个归一，避免「卡片有值、弹窗空白」两套口径 */
  function depVal(col, x) {
    if (col.k !== 'op') return x == null ? '' : String(x);
    if (x && typeof x === 'object') return { op: x.op || '', val: x.val == null ? '' : String(x.val) };
    if (x == null || x === '') return { op: '', val: '' };
    return { op: col.defOp || '', val: String(x) };
  }

  /* 线上展示：名称+符号(单位)，与试验参数 / 参数池同源（无空格） */
  function unitParen(u) { return u ? '(' + u + ')' : ''; }
  function withUnit(name, unit) { return String(name || '') + unitParen(unit); }
  function nomLabel(it) {
    if (U && U.fmtPoolName) return U.fmtPoolName(it);
    var s = (it && it.name) || '';
    if (it && it.symbol) {
      var escaped = String(it.symbol).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!new RegExp(escaped).test(s)) s += it.symbol;
    }
    if (it && it.unit) s += unitParen(it.unit);
    return s;
  }

  function nomCard(it, gi, ii) {
    var head = '<div class="nv-card-h"><b>' + (ii + 1) + '.' + esc(nomLabel(it)) + '</b>' +
      '<span class="nv-tag">' + esc(it.type) + '</span><span class="nv-ops">' +
      '<a class="link" onclick="TIDN.editNom(' + gi + ',' + ii + ')"><i class="fa fa-pencil"></i></a>' +
      '<a class="link danger" onclick="TIDN.delNom(' + gi + ',' + ii + ')"><i class="fa fa-trash"></i></a></span></div>';
    var body;
    if (!it.multi) {
      body = '<div class="nv-line">' + nomSummary(it) + '</div>';
    } else {
      var cols = (it.vars || []).map(function (v) { return '<th>' + esc(v.label) + '</th>'; }).join('') +
        depCols(it.type).map(function (c) { return '<th>' + (c || '&nbsp;') + '</th>'; }).join('');
      var off = (it.vars || []).length, cols2 = DEP_COLS[it.type] || [{ k: 'v', h: it.type }];
      var allRows = it.rows || [], per = N.NOM_PER, cur = nomCurPage(gi, ii, allRows.length);
      var pageRows = allRows.slice((cur - 1) * per, cur * per);
      var rows = pageRows.map(function (r) {
        return '<tr>' + (it.vars || []).map(function (v, vi) { return '<td>' + esc(cellText(r[vi], v)) + '</td>'; }).join('') +
          cols2.map(function (c, ci) {
            var o = depVal(c, r[off + ci]);
            return '<td>' + esc(c.k === 'op' ? o.op + o.val : o) + '</td>';
          }).join('') + '</tr>';
      }).join('');
      body = '<div class="nv-map"><table class="data-table"><thead><tr>' + cols + '</tr></thead><tbody>' + rows + '</tbody></table>' +
        nomPagerHtml(gi, ii, allRows.length) + '</div>';
    }
    return '<div class="nv-card">' + head + body + '</div>';
  }
  function nomSummary(it) {
    var v = it.v || {}, p1 = '';
    if (it.type === '单值') p1 = '1.单值：' + esc(v.single || '');
    else if (it.type === '最小值') p1 = '1.最小值：' + esc(v.minOp || '≥') + esc(v.min || '');
    else if (it.type === '最大值') p1 = '1.最大值：' + esc(v.maxOp || '≤') + esc(v.max || '');
    else if (it.type === '范围') p1 = '1.最小值：' + esc(v.minOp || '>') + esc(v.min || '') + '　2.最大值：' + esc(v.maxOp || '<') + esc(v.max || '');
    else if (it.type === '公差') p1 = '1.单值：' + esc(v.single || '') + '　2.偏差：' +
      (v.negOn ? '-' + esc(v.neg) : '') + ' / ' + (v.posOn ? '+' + esc(v.pos) : '');
    else if (it.type === '公式') {
      p1 = '1.公式：' + esc(v.formula || '');
      if (v.round && (v.round.condOn || v.round.base)) {
        p1 += '　2.修约规则：' + esc(roundSum(v.round, { detail: true, paramName: it.name || '该参数' }));
      }
      return p1 + '　3.备注：' + esc(it.remark || '/');
    }
    var remNo = (it.type === '范围' || it.type === '公差') ? '' : '2.';
    return p1 + '　' + remNo + '备注：' + esc(it.remark || '/');
  }
  function roundThenText(b) {
    if (!b) return '';
    if (b.mode === '直接取值') return '直接取值为：' + (b.direct != null ? b.direct : '');
    if (b.mode === '指定间隔修约') return '指定间隔修约，间隔 ' + (b.interval || '');
    return (b.mode || '') + '，保留' + (b.digits != null ? b.digits : '') + '位小数';
  }
  /** 卡片展示用：条件映射展开为「如果…；则…修约规则是：…」；编辑框仍可用短摘要 */
  function roundSum(rc, opts) {
    if (!rc) return '';
    opts = opts || {};
    if (rc.condOn) {
      var rules = rc.rules || [];
      if (!opts.detail) return '条件映射 ' + rules.length + ' 条';
      if (!rules.length) return '条件映射（未配置规则）';
      var thenLead = (opts.paramName || '该参数') + '修约规则是：';
      return rules.map(function (r) {
        var ifs = (r.ifs || []).map(function (c, i) {
          var body = String(c.varName || c.kind || '') + String(c.op || '') + String(c.target || '');
          return (i === 0 ? '' : (c.join || '且')) + body;
        }).join('');
        return '如果' + ifs + '；则' + thenLead + roundThenText(r.then);
      }).join('；');
    }
    var b = rc.base || {};
    if (b.mode === '直接取值') return '直接取值 ' + (b.direct || '');
    if (b.mode === '指定间隔修约') return '指定间隔 ' + (b.interval || '');
    return (b.mode || '') + '，保留 ' + (b.digits != null ? b.digits : '') + ' 位';
  }

  function renderNom() {
    var body = $('tidBody'), gs = nomGroups();
    var gi = N.rail = Math.min(N.rail, gs.length - 1);
    body.innerHTML = '<div class="nv-wrap">' + railHtml(gi, 'TIDN.pickRail') +
      '<div class="nv-main"><div class="nv-tools">' +
      '<button class="btn-outline" onclick="TIDN.copyDlg()"><i class="fa fa-copy"></i> 复制标称值</button>' +
      '<button class="btn-primary" onclick="TIDN.editNom(' + gi + ',-1)"><i class="fa fa-plus"></i> 试验项标称值</button>' +
      '<button class="btn-outline nv-del" onclick="TIDN.clearAll()">删 除</button></div>' +
      (gs[gi].items.length ? gs[gi].items.map(function (it, ii) { return nomCard(it, gi, ii); }).join('')
        : '<div class="empty-table"><i class="fa fa-inbox"></i>该试验子项下暂无标称值</div>') +
      '</div></div>';
  }
  N.pickRail = function (i) { N.rail = i; renderNom(); };
  N.nomPage = function (gi, ii, d) {
    var it = nomGroups()[gi].items[ii], n = (it.rows || []).length;
    var cur = nomCurPage(gi, ii, n);
    N.pages[nomPageKey(gi, ii)] = Math.max(1, Math.min(Math.ceil(n / N.NOM_PER) || 1, cur + d));
    renderNom();
  };
  N.nomGoto = function (gi, ii, p) {
    N.pages[nomPageKey(gi, ii)] = p;
    renderNom();
  };
  N.clearAll = function () {
    var gs = nomGroups(), g = gs[N.rail];
    if (!g.items.length) { U.toast('当前试验子项下没有标称值'); return false; }
    if (!confirm('确认清空「' + (g.sub || '本试验项') + '」下全部 ' + g.items.length + ' 条标称值？')) return false;
    g.items = []; renderNom();
    return true;
  };
  N.delNom = function (gi, ii) {
    var it = nomGroups()[gi].items[ii];
    if (!confirm('删除标称值「' + it.name + '」？')) return false;
    // PRD 高危联动阻断：被结果判定引用的标称值不允许删除
    var used = false;
    var judges = TID.state.judges || {};
    Object.keys(judges).forEach(function (jk) {
      ((judges[jk] && judges[jk].conditions) || []).forEach(function (c) {
        var r = nameKey(c.right);
        if (r && (r === nameKey(it.name) || r === nameKey(withUnit(it.name, it.unit)) || r === nameKey(nomLabel(it)))) used = true;
      });
    });
    if (used) { U.toast('删除失败！该标称值已被结果判定规则引用，请先解除绑定。'); return false; }
    nomGroups()[gi].items.splice(ii, 1); renderNom();
    return true;
  };

  var ND = null;
  N.editNom = function (gi, ii) {
    var g = nomGroups()[gi];
    ND = { gi: gi, ii: ii, d: ii >= 0 ? clone(g.items[ii]) : blankNom(gi) };
    // 种子数据没写 sub 时按所属分组回填，否则「试验子项」下拉匹配不到会错显成第一项
    if (!ND.d.sub) ND.d.sub = g.sub || norm()[gi] || '';
    nomModal();
  };
  function blankNom(gi) {
    return { name: '', symbol: '', unit: '', remark: '', sub: norm()[N.rail] || '', multi: false, type: '单值',
      v: { single: '', minOp: '≥', min: '', maxOp: '≤', max: '', negOn: false, neg: '', posOn: false, pos: '', formula: '', round: null },
      vars: [], rows: [] };
  }
  function nomModal() {
    var d = ND.d;
    if (!d.v) d.v = { single: '', minOp: '≥', min: '', maxOp: '≤', max: '', negOn: false, neg: '', posOn: false, pos: '', formula: '', round: null };
    /* 历史误把 round 写进 round.round 时摊平，避免摘要/保存读到旧值 */
    if (d.v.round && d.v.round.round && d.v.round.round.base) d.v.round = d.v.round.round;
    if (!d.rows) d.rows = [];
    if (!d.vars) d.vars = [];
    var inner = '<div class="pm-context"><span class="pm-ctx-ttl"><i class="fa fa-info-circle"></i>基本信息</span>' +
      '<span class="kv">样品：<b>' + esc((TID.ctx && TID.ctx.sampleName) || '') + '</b></span>' +
      '<span class="kv">试验项：<b>' + esc(TID.state.name || '新增试验') + '</b></span>' +
      '<span class="kv">型号：<b>' + esc((TID.ctx && TID.ctx.modelName) || '') + '</b></span></div>' +
      '<div class="pm-grid">' +
      f('标称值名称', true, ti('name', d.name)) + f('符号', false, ti('symbol', d.symbol)) + f('单位', true, ti('unit', d.unit)) +
      (hasSubs() ? f('试验子项', true, '<select onchange="TIDN.setN(\'sub\',this.value)">' + norm().map(function (s) {
        return '<option' + (s === d.sub ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select>') : '') +
      f('备注', false, ti('remark', d.remark)) +
      '</div>' +
      '<div class="pm-grid pm-mapsw"><div class="pm-fi pm-wide">' +
      '<span class="pm-lab req">多行映射：</span><span class="pm-ctl"><label class="toggle"><input type="checkbox" ' + (d.multi ? 'checked' : '') +
      ' onchange="TIDN.setMulti(this.checked)" /><span class="toggle-slider"></span></label></span></div></div>' +
      '<div class="pm-grid"><div class="pm-fi">' +
      '<span class="pm-lab req">标称值类型：</span><span class="pm-ctl"><select onchange="TIDN.setN(\'type\',this.value)">' +
      NOM_TYPES.map(function (t) { return '<option' + (t === d.type ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></span></div></div>' +
      (d.multi ? nomVarsPanel(d) : nomTypeFields(d));
    U.modalShell(ND.ii >= 0 ? '编辑试验项标称值' : '新增试验项标称值', inner, 'TIDN.saveNom()', '确 定', 0);
  }
  function f(lab, req, ctl) { return '<div class="pm-fi"><span class="pm-lab' + (req ? ' req' : '') + '">' + lab + '：</span><span class="pm-ctl">' + ctl + '</span></div>'; }
  function ti(k, v) {
    return '<input id="nvF_' + k + '" type="text" value="' + esc(v) + '" placeholder="请输入" oninput="TIDN.setN(\'' + k + '\',this.value)" />';
  }
  /** 确定前从输入框回读，避免粘贴/自动填充未触发 oninput 导致备注等字段丢改 */
  function syncNomFieldsFromDom() {
    if (!ND || !ND.d) return;
    ['name', 'symbol', 'unit', 'remark'].forEach(function (k) {
      var el = document.getElementById('nvF_' + k);
      if (el) ND.d[k] = el.value;
    });
  }

  function nomTypeFields(d) {
    var v = d.v;
    if (d.type === '单值') return '<div class="pm-grid">' + f('单值', true, '<input type="text" value="' + esc(v.single) + '" placeholder="请输入" oninput="TIDN.setV(\'single\',this.value)" />') + '</div>';
    if (d.type === '最小值') return '<div class="pm-grid">' + f('最小值', true, opPair('minOp', v.minOp, MIN_OPS, 'min', v.min)) + '</div>';
    if (d.type === '最大值') return '<div class="pm-grid">' + f('最大值', true, opPair('maxOp', v.maxOp, MAX_OPS, 'max', v.max)) + '</div>';
    if (d.type === '范围') return '<div class="pm-grid">' + f('最小值', true, opPair('minOp', v.minOp, MIN_OPS, 'min', v.min)) + f('最大值', true, opPair('maxOp', v.maxOp, MAX_OPS, 'max', v.max)) + '</div>';
    if (d.type === '公差') return '<div class="pm-grid">' + f('单值', true, '<input type="text" value="' + esc(v.single) + '" placeholder="请输入" oninput="TIDN.setV(\'single\',this.value)" />') +
      '</div><div class="pm-grid"><div class="pm-fi pm-wide"><span class="pm-lab req">偏差：</span><span class="pm-ctl"><div class="nv-tol">' +
      '<label><input type="checkbox" ' + (v.negOn ? 'checked' : '') + ' onchange="TIDN.setV(\'negOn\',this.checked)" />(-) 负偏差</label><input type="text" value="' + esc(v.neg) + '" placeholder="请输入" oninput="TIDN.setV(\'neg\',this.value)" /></div>' +
      '<div class="nv-tol"><label><input type="checkbox" ' + (v.posOn ? 'checked' : '') + ' onchange="TIDN.setV(\'posOn\',this.checked)" />(+) 正偏差</label><input type="text" value="' + esc(v.pos) + '" placeholder="请输入" oninput="TIDN.setV(\'pos\',this.value)" /></div></span></div></div>';
    return '<div class="pm-grid">' +
      f('公式', true, '<div class="ms-fbox"><input type="text" value="' + esc(v.formula) + '" placeholder="请输入" disabled /><a class="link ms-ed" onclick="TIDN.formula()"><i class="fa fa-pencil"></i></a></div>') +
      f('修约规则', false, '<div class="ms-fbox"><input type="text" value="' + esc(v.round ? roundSum(v.round) : '') + '" placeholder="请输入" disabled /><a class="link ms-ed" onclick="TIDN.round()"><i class="fa fa-pencil"></i></a></div>') +
      '</div>';
  }
  function opPair(opK, opV, ops, valK, valV) {
    return '<span class="nv-pair"><select onchange="TIDN.setV(\'' + opK + '\',this.value)">' +
      '<option value="">请选择</option>' + ops.map(function (o) { return '<option' + (o === opV ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>' +
      '<input type="text" value="' + esc(valV) + '" placeholder="请输入" oninput="TIDN.setV(\'' + valK + '\',this.value)" /></span>';
  }
  function nomVarsPanel(d) {
    var specs = U.specList();
    if (d.type === '公式') return '';
    d.varsByKind = d.varsByKind || {};
    var pick = '<div class="pm-vars"><div class="pm-vhead"><span class="req">*</span> 请勾选自变量：</div><div class="pm-vbody">' +
      '<div class="pm-vrow"><span class="pm-vlab">规格参数：</span><span class="pm-vbox">' +
      specs.map(function (sp) {
        var on = d.vars.some(function (x) { return x.label === sp.name; });
        return '<label class="pm-ck"><input type="checkbox" ' + (on ? 'checked' : '') +
          ' onchange="TIDN.pickVar(\'' + esc(sp.name) + '\',this.checked)" />' + esc(sp.name) + '</label>';
      }).join('') + '</span></div>' +
      ['preset|预设值', 'measured|实测值', 'computed|计算值'].map(function (t) {
        var k = t.split('|')[0], lab = t.split('|')[1];
        var sel = d.varsByKind[k];
        if (!sel) {
          /* 种子只存 vars 不存 varsByKind：试验项从已选变量反推，否则回显成「请选择试验项」 */
          var first = d.vars.filter(function (v) { return v.kind === k; })[0];
          sel = d.varsByKind[k] = { test: (first && first.test) || '' };
        }
        var chosen = [];
        d.vars.forEach(function (v, vi) { if (v.kind === k) chosen.push({ label: v.label, vi: vi }); });
        var pool = sel.test ? (U.poolFor(sel.test)[k] || []) : [];
        var rest = pool.filter(function (n) { return !chosen.some(function (c) { return c.label === n; }); });
        return '<div class="pm-vrow"><span class="pm-vlab">' + lab + '：</span><span class="pm-vbox">' +
          '<select class="pm-vtest" onchange="TIDN.varTest(\'' + k + '\',this.value)"><option value="">请选择试验项</option>' +
          U.testList().map(function (x) { return '<option' + (x === sel.test ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>' +
          '<span class="pm-vpick ms-tagbox">' +
          chosen.map(function (c) {
            return '<span class="tid-tag"><span>' + esc(c.label) + '</span>' +
              '<i class="fa fa-times" title="移除该参数" onclick="TIDN.unpickVar(\'' + k + '\',' + c.vi + ',event)"></i></span>';
          }).join('') +
          '<select class="pm-vadd"' + (sel.test ? '' : ' disabled') + ' onchange="TIDN.varPick(\'' + k + '\',this.value)">' +
          '<option value="">' + (sel.test ? '请选择' : '先选试验项') + '</option>' +
          rest.map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('') + '</select></span></div>';
      }).join('') + '</div></div>';
    if (!d.vars.length) return pick + '<div class="pm-need">请先勾选至少一个自变量</div>';
    var off = d.vars.length, cols = DEP_COLS[d.type] || [{ k: 'v', h: d.type }];
    /* 固定值列下拉 = 规格参数定义的选项 ∪ 该列已录入的行值。
       种子/导入数据里的取值（如 导体结构 = 实心导体）未必在当前型号的规格选项里，
       不并入的话编辑弹窗会把已有值显示成「请选择」，看起来像被清空 */
    var colOpts = d.vars.map(function (v, vi) {
      var base = (specs.filter(function (x) { return x.name === v.label; })[0] || {}).options || [];
      var out = base.slice();
      d.rows.forEach(function (r) {
        var c = r[vi];
        if (typeof c === 'string' && c && out.indexOf(c) < 0) out.push(c);
      });
      return out;
    });
    var head = d.vars.map(function (v, vi) {
      return '<th class="nv-vh"><i class="pm-grip"></i><span>' + esc(v.label) + '</span>' +
        '<div class="nv-mode">' +
          '<button type="button" class="nv-toggle' + (isIV(v) ? ' on' : '') + '" title="自变量类型" onclick="TIDN.toggleModeMenu(' + vi + ',event)">' +
            '<i class="fa fa-angle-down"></i></button>' +
          '<div class="nv-mode-menu" id="nvModeMenu' + vi + '" hidden onclick="event.stopPropagation()">' +
            '<label class="nv-mode-opt"><input type="radio" name="nvMode' + vi + '"' + (!isIV(v) ? ' checked' : '') +
              ' onchange="TIDN.varMode(' + vi + ',\'fixed\')" />固定值</label>' +
            '<label class="nv-mode-opt"><input type="radio" name="nvMode' + vi + '"' + (isIV(v) ? ' checked' : '') +
              ' onchange="TIDN.varMode(' + vi + ',\'interval\')" />区间</label>' +
          '</div></div></th>';
    }).join('') + cols.map(function (c) { return '<th>' + (c.h ? esc(c.h) : '&nbsp;') + '</th>'; }).join('') +
      '<th class="ms-op">操作<span class="op-add" onclick="TIDN.addNRow()">＋</span></th>';
    var body = d.rows.map(function (r, ri) {
      var cells = d.vars.map(function (v, vi) {
        if (isIV(v)) {
          var c = ivCell(r[vi]);
          var sym = esc(varSymbol(v));
          return '<td><span class="nv-int">' +
            '<input type="text" value="' + esc(c.a) + '" placeholder="下限(可空)" ' +
              'oninput="TIDN.setNRow(' + ri + ',' + vi + ',\'a\',this.value);TIDN.syncIvSide(this,\'L\')" />' +
            ivOpSelectHtml(ri, vi, 'opL', c.opL, c.a !== '') +
            '<span class="nv-isym">' + sym + '</span>' +
            ivOpSelectHtml(ri, vi, 'opR', c.opR, c.b !== '') +
            '<input type="text" value="' + esc(c.b) + '" placeholder="上限(可空)" ' +
              'oninput="TIDN.setNRow(' + ri + ',' + vi + ',\'b\',this.value);TIDN.syncIvSide(this,\'R\')" />' +
            '</span></td>';
        }
        /* 固定值：规格参数有离散选项时用下拉；计算值/实测值等自由量用输入框（对齐线上） */
        var fixedVal = (r[vi] == null || typeof r[vi] === 'object') ? '' : String(r[vi]);
        if (colOpts[vi].length) {
          return '<td><select onchange="TIDN.setNRow(' + ri + ',' + vi + ',\'v\',this.value)"><option value="">请选择</option>' +
            colOpts[vi].map(function (o) { return '<option' + (o === fixedVal ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select></td>';
        }
        return '<td><input type="text" value="' + esc(fixedVal) + '" placeholder="请输入" oninput="TIDN.setNRow(' + ri + ',' + vi + ',\'v\',this.value)" /></td>';
      }).join('');
      cells += cols.map(function (c, ci) {
        var p = off + ci, o = depVal(c, r[off + ci]);
        if (c.k === 'op') {
          return '<td><span class="nv-pair"><select onchange="TIDN.setNOp(' + ri + ',' + p + ',this.value)"><option value="">符..</option>' +
            c.ops.map(function (q) { return '<option' + (q === o.op ? ' selected' : '') + '>' + q + '</option>'; }).join('') + '</select>' +
            '<input type="text" value="' + esc(o.val) + '" placeholder="请输入" oninput="TIDN.setNVal(' + ri + ',' + p + ',this.value)" /></span></td>';
        }
        return '<td><input type="text" value="' + esc(o) + '" placeholder="请输入" oninput="TIDN.setNRow(' + ri + ',' + p + ',\'v\',this.value)" /></td>';
      }).join('');
      return '<tr>' + cells + '<td class="ms-op"><span class="op-del" onclick="TIDN.delNRow(' + ri + ')">−</span></td></tr>';
    }).join('');
    return pick + '<table class="data-table nv-edit"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table>';
  }
  /* 自变量列与行数据同步：d.vars 是唯一来源，列顺序 = 下标，因变量列一律排在自变量之后 */
  function addVar(d, kind, label) {
    if (!label || d.vars.some(function (x) { return x.label === label; })) return false;
    d.vars.push({ kind: kind, label: label, mode: 'fixed' });
    d.rows.forEach(function (r) { r.splice(d.vars.length - 1, 0, ''); });   // 新列插到因变量列之前
    return true;
  }
  function delVar(d, vi) {
    if (vi < 0 || vi >= d.vars.length) return;
    d.vars.splice(vi, 1);
    d.rows.forEach(function (r) { r.splice(vi, 1); });
  }
  N.varTest = function (k, v) { ND.d.varsByKind[k] = { test: v }; nomModal(); };
  N.varPick = function (k, v) { if (v) addVar(ND.d, k, v); nomModal(); };
  N.unpickVar = function (k, vi, ev) {
    if (ev) ev.stopPropagation();
    var d = ND.d;
    if (d.vars[vi] && d.vars[vi].kind === k) delVar(d, vi);
    nomModal();
  };
  /* 因变量列绝对下标 → 列定义 */
  function depColAt(ci) {
    var d = ND.d, cols = DEP_COLS[d.type] || [{ k: 'v', h: d.type }];
    return cols[ci - d.vars.length] || { k: 'v' };
  }
  /* 就地升级成 {op,val}：裸值先按 depVal 归一，符号和数值都不许在编辑另一格时被抹掉 */
  function depCell(ri, ci) {
    var r = ND.d.rows[ri];
    if (r[ci] && typeof r[ci] === 'object') return r[ci];
    var n = depVal(depColAt(ci), r[ci]);
    r[ci] = { op: n.op || '', val: n.val || '' };
    return r[ci];
  }
  N.setNOp = function (ri, ci, v) { depCell(ri, ci).op = v; };
  N.setNVal = function (ri, ci, v) { depCell(ri, ci).val = v; };

  N.setN = function (k, v) {
    ND.d[k] = v;
    if (k === 'type') {
      // 图6：公式类型与多行映射互斥
      if (v === '公式' && ND.d.multi) { ND.d.multi = false; U.toast('标称值类型为公式时，不允许开启多行映射'); }
      ND.d.rows = [];
      if (ND.d.multi) N.addNRow(true);
      nomModal();
    }
  };
  N.setV = function (k, v) { ND.d.v[k] = v; if (k === 'negOn' || k === 'posOn') nomModal(); };
  N.setMulti = function (v) {
    if (v && ND.d.type === '公式') { U.toast('标称值类型为公式时，不允许开启多行映射'); ND.d.multi = false; nomModal(); return; }
    ND.d.multi = v;
    if (v && !ND.d.rows.length) N.addNRow(true);
    if (!v) ND.d.rows = [];
    nomModal();
  };
  N.pickVar = function (name, on) {
    var d = ND.d;
    if (on) addVar(d, '规格参数', name);
    else { var vi = -1; d.vars.forEach(function (x, i) { if (x.label === name) vi = i; }); delVar(d, vi); }
    nomModal();
  };
  N.toggleModeMenu = function (vi, ev) {
    if (ev) { ev.preventDefault(); ev.stopPropagation(); }
    var el = document.getElementById('nvModeMenu' + vi);
    if (!el) return;
    var open = el.hasAttribute('hidden');
    document.querySelectorAll('.nv-mode-menu').forEach(function (m) { m.setAttribute('hidden', ''); });
    if (open) el.removeAttribute('hidden');
  };
  if (!N._modeMenuBound) {
    N._modeMenuBound = true;
    document.addEventListener('click', function () {
      document.querySelectorAll('.nv-mode-menu').forEach(function (m) { m.setAttribute('hidden', ''); });
    });
  }
  N.varMode = function (vi, m) {
    var d = ND.d; d.vars[vi].mode = m;
    d.rows.forEach(function (r) {
      if (m === 'interval' || m === '区间') {
        r[vi] = ivCell(typeof r[vi] === 'object' ? r[vi] : { a: r[vi] || '', b: '' });
      } else if (typeof r[vi] === 'object') {
        r[vi] = r[vi].a || '';
      }
    });
    nomModal();
  };
  N.addNRow = function (quiet) {
    var d = ND.d, cols = DEP_COLS[d.type] || [{ k: 'v', h: d.type }];
    d.rows.push(new Array(d.vars.length + cols.length).fill('').map(function (x, i) {
      if (d.vars[i] && isIV(d.vars[i])) return { a: '', b: '', opL: '≤', opR: '≤' };
      if (i >= d.vars.length && cols[i - d.vars.length] && cols[i - d.vars.length].k === 'op') return { op: '', val: '' };
      return x;
    }));
    if (!quiet) nomModal();
  };
  N.delNRow = function (ri) { ND.d.rows.splice(ri, 1); nomModal(); };
  N.setNRow = function (ri, ci, which, v) {
    var r = ND.d.rows[ri];
    if (which === 'a' || which === 'b' || which === 'opL' || which === 'opR') {
      r[ci] = ivCell(r[ci]);
      r[ci][which] = v;
    } else r[ci] = v;
  };
  /* 空侧隐藏比较符；填入后显示并默认 ≤ */
  N.syncIvSide = function (inp, side) {
    if (!inp) return;
    var wrap = inp.parentNode;
    if (!wrap) return;
    var sel = wrap.querySelector('select.nv-iop[data-side="op' + side + '"]');
    if (!sel) return;
    var has = String(inp.value || '').trim() !== '';
    if (has) {
      sel.removeAttribute('hidden');
      if (!sel.value) sel.value = '≤';
    } else {
      sel.setAttribute('hidden', '');
    }
  };
  N.formula = function () {
    if (global.FormulaPicker) {
      global.FormulaPicker.open({
        slot: '标称值',
        targetName: ND.d.name || '公式型标称值',
        current: ND.d.v.formulaRef || null
      }, function (res) {
        ND.d.v.formula = res.formula;
        ND.d.v.formulaRef = res;
        nomModal();
      });
      return;
    }
    TIDM.editFormula({ binding: '计算参数层级', formula: ND.d.v.formula || '' }, function (f2) { ND.d.v.formula = f2.formula; nomModal(); });
  };
  N.round = function () {
    ND.d.v.round = ND.d.v.round || { condOn: false, base: { mode: '四舍五入', digits: 2, interval: '0.01', direct: '' }, rules: [] };
    /* editRound 约定传入持有 .round 的对象（会写回 holder.round），不能直接传 round 本体 */
    TIDM.editRound(ND.d.v, function () { nomModal(); });
  };
  N.saveNom = function () {
    syncNomFieldsFromDom();
    var d = ND.d, miss = [];
    if (!d.name) miss.push('标称值名称');
    if (!d.unit) miss.push('单位');
    if (hasSubs() && !d.sub) miss.push('试验子项');
    if (!d.multi) {
      var v = d.v;
      if (d.type === '单值' && !v.single) miss.push('单值');
      if (d.type === '公差' && !v.single) miss.push('单值');
      if (d.type === '最小值' && (!v.minOp || !v.min)) miss.push('最小值符号与数值');
      if (d.type === '最大值' && (!v.maxOp || !v.max)) miss.push('最大值符号与数值');
      if (d.type === '范围' && (!v.min || !v.max)) miss.push('范围的最小值与最大值（必须成对）');
      if (d.type === '公式' && !v.formula) miss.push('公式');
    } else if (!d.vars.length) miss.push('自变量');
    if (d.multi && !d.rows.length) miss.push('映射数据行');
    if (miss.length) { U.toast('缺少必填项：' + miss.join('、')); return false; }
    var g = nomGroups()[ND.gi];
    var out = clone(d);
    if (ND.ii >= 0) g.items[ND.ii] = out; else g.items.push(out);
    U.host().innerHTML = '';
    renderNom();
    if (global.TIDPersist && typeof TIDPersist.touch === 'function') TIDPersist.touch();
    return true;
  };
  /* 图4 只是示意：真实粒度是「单条标称值」。下拉按左侧样品树的层级展示
   *  大类 → 样品 → 型号 → 试验项 → 标称值，分组节点置灰不可选。 */
  N.copyDlg = function () {
    var rows = [];
    function push(d, label, sel) { rows.push({ d: d, t: label, sel: sel || null }); }
    Object.keys(global.SampleDataStore.TREES).forEach(function (cat) {
      var leaves = [];
      (function walk(ns) { (ns || []).forEach(function (n) { if (n.leaf) leaves.push(n); walk(n.children); }); })(global.SampleDataStore.TREES[cat]);
      leaves.forEach(function (lf) {
        var sm = global.SampleDataStore.SAMPLE_MOCK[lf.id]; if (!sm) return;
        push(0, CAT_META[cat] ? CAT_META[cat].name : cat);
        push(1, sm.name);
        var models = (sm.models && sm.models.length) ? sm.models : [{ code: '（不区分型号）', tests: sm.tests || [] }];
        models.forEach(function (md) {
          push(2, md.code);
          (md.tests || []).forEach(function (t) {
            (SEED_N[t.name] || []).forEach(function (g) {
              if (!g.items.length) return;
              push(3, t.name + (g.sub ? ' — ' + g.sub : ''));
              g.items.forEach(function (it) {
                push(4, it.unit ? nomLabel(it) : (it.name + '(无单位)'),
                  { test: t.name, sub: g.sub, item: it.name });
              });
            });
          });
        });
      });
    });
    N._copyRows = rows;
    // 对齐真实系统：普通单行下拉 + 「请选择」占位，弹窗收窄，不再铺 14 行列表框和层级说明
    var inner = '<div class="pm-grid pm-form pm-form-wide-lab"><div class="pm-fi">' +
      '<span class="pm-lab req">请选择要复制的标称值：</span><span class="pm-ctl">' +
      '<select id="nvCopy" style="width:320px;max-width:100%"><option value="">请选择</option>' + rows.map(function (n, i) {
        return '<option value="' + i + '"' + (n.sel ? '' : ' disabled') + '>' + Array(n.d + 1).join('　') + (n.sel ? '' : '▾ ') + esc(n.t) + '</option>';
      }).join('') + '</select></span></div></div>';
    U.modalShell('复制标称值', inner, 'TIDN.copyOk()', '确 定', 1, 'pm-narrow');
  };
  N.copyOk = function () {
    var s = $('nvCopy');
    if (!s || !s.value) { U.toast('请选择一条标称值'); return false; }
    var hit = N._copyRows[Number(s.value)];
    if (!hit || !hit.sel) { U.toast('分组节点不可复制，请选择到具体标称值'); return false; }
    var src = hit.sel, found = null;
    (SEED_N[src.test] || []).forEach(function (g) {
      if (g.sub !== src.sub) return;
      g.items.forEach(function (it) { if (it.name === src.item) found = clone(it); });
    });
    if (!found) { U.toast('原型内仅预置了「结构尺寸检查— 导体&绝缘厚度&金属屏蔽」的标称值数据'); return false; }
    found.sub = norm()[N.rail] || found.sub;
    nomGroups()[N.rail].items.push(found);
    U.host().innerHTML = ''; renderNom();
    U.toast('已复制「' + src.test + ' / ' + found.name + '」到当前试验子项');
    return true;
  };

  /* ══════════════ 二、结果判定 ══════════════ */
  /* 结果判定按「试验子项」各存一份：左侧切 导体 / 绝缘厚度测量 / 金属屏蔽 就是切数据，
   * 无子项的试验项用固定键 __self__。历史结构 st.judges 是单对象，检测到就迁移到第一位。 */
  /** 判定左右侧标签归一到「名称+符号(单位)」，存量无符号串也能回显 */
  function resolveLeftLabel(stored, leftType) {
    if (!stored) return '';
    try { if (global.TIDM && TIDM.groups) { TIDM.groups('m'); TIDM.groups('c'); } } catch (e) {}
    if (!U || !U.resolvePoolLabel || !U.poolFor) return stored;
    var pool = U.poolFor(TID.state.name) || {};
    var list = leftType === '实测值' ? (pool.measured || []) : (pool.computed || []);
    return U.resolvePoolLabel(stored, list);
  }
  function resolveRightLabel(stored, side) {
    if (!stored) return '';
    var hit = nomItemOf(stored);
    if (hit) return nomLabel(hit);
    if (!U || !U.resolvePoolLabel || !U.poolFor) return stored;
    var pool = U.poolFor(TID.state.name) || {};
    if (side === '非标称值对比') {
      var all = (pool.measured || []).concat(pool.computed || []).concat(pool.nominal || []);
      return U.resolvePoolLabel(stored, all);
    }
    return U.resolvePoolLabel(stored, pool.nominal || []);
  }
  function normalizeOneCond(c) {
    if (!c) return;
    if (c.branch) {
      (c.branches || []).forEach(function (b) {
        (b.ifs || []).forEach(function (f) {
          if (f && (f.type === '实测值' || f.type === '规格参数') && isEnumOrTextLeft(f.type === '计算值' ? '计算值' : '实测值', f.v)) {
            f.op = normalizeEnumCmp(f.op) || f.op;
          }
        });
        (b.thens || []).forEach(function (t) {
          if (t.left) t.left = resolveLeftLabel(t.left, t.leftType || '计算值');
          if (t.right) t.right = resolveRightLabel(t.right, t.side || '标称值对比');
          syncCmpToSpec(t);
        });
      });
      return;
    }
    if (c.left) c.left = resolveLeftLabel(c.left, c.leftType || '计算值');
    if (c.right) c.right = resolveRightLabel(c.right, c.side || '标称值对比');
    syncCmpToSpec(c);
  }
  function normalizeJudgeLabels(j) {
    if (!j || !j.conditions) return j;
    j.conditions.forEach(normalizeOneCond);
    return j;
  }
  function judge() {
    var st = TID.state;
    if (!st.judges) st.judges = {};
    if (st.judges.conditions) {                     // 旧结构迁移
      var legacy = st.judges; st.judges = {};
      st.judges[hasSubs() ? (norm()[0] || '#0') : '__self__'] = legacy;
    }
    if (hasSubs()) hydrateAllJudgeSeeds();
    var key = judgeKey();
    if (!st.judges[key]) {
      var bag = SEED_J[st.name];
      var seed = hasSubs() ? (bag && bag[key]) : bag;
      var j0 = blankJudge(key === '__item__');
      if (seed && (seed.conditions || seed.conclusions || seed.countRules || seed.path || seed.ruleMode)) {
        applyJudgeSeed(j0, seed, key === '__item__');
      } else {
        j0.level = levelOf(j0);
        pathOf(j0);
      }
      st.judges[key] = j0;
    }
    return normalizeJudgeLabels(st.judges[key]);
  }
  /* 种子按真实系统截图：结构尺寸检查按三个试验子项各一套；无子项的试验项直接给 conditions */
  var SEED_J = {
    /* 图2：R₂₀ ≤ 表2 限值；层级=试验 */
    '导体直流电阻': {
      level: '试验',
      conditions: [
        { side: '标称值对比', leftType: '计算值', left: '20℃导体直流电阻R₂₀(Ω/km)', cmp: '≤',
          right: '导体直流电阻限值（铜芯）R₂₀_max(Ω/km)', rightKind: '最大值' }
      ],
      conclusions: [{ value: '合格', logic: '当满足所有条件时' }, { value: '不合格', logic: '不满足任一条件时' }]
    },
    /* 线上：中间值 ≥ 护套下限；层级=试验 */
    '非金属护套老化前机械性能': {
      level: '试验',
      conditions: [
        { side: '标称值对比', leftType: '计算值', left: '抗张强度中间值σ_med(N/mm²)', cmp: '≥',
          right: '护套抗张强度最小值（老化前）(N/mm²)', rightKind: '最小值' },
        { side: '标称值对比', leftType: '计算值', left: '断裂伸长率中间值ε_med(%)', cmp: '≥',
          right: '护套断裂伸长率下限（老化前）(%)', rightKind: '最小值' }
      ],
      conclusions: [{ value: '合格', logic: '当满足所有条件时' }, { value: '不合格', logic: '不满足任一条件时' }]
    },
    /* 线上：平均值 ≤ 最大伸长率；层级=线芯 */
    'XLPE绝缘的热延伸试验': {
      level: '线芯',
      conditions: [
        { side: '标称值对比', leftType: '计算值', left: '负荷下伸长率平均值ε_load_avg(%)', cmp: '≤',
          right: '负荷下最大伸长率(%)', rightKind: '最大值' },
        { side: '标称值对比', leftType: '计算值', left: '冷却后永久伸长率平均值ε_perm_avg(%)', cmp: '≤',
          right: '冷却后最大永久伸长率(%)', rightKind: '最大值' }
      ],
      conclusions: [{ value: '合格', logic: '当满足所有条件时' }, { value: '不合格', logic: '不满足任一条件时' }]
    },
    /* 图14：t_s,min ≥ 外护套标称厚度 ×80% −0.2（公式型标称值 + 百分比修饰符）；层级=试验 */
    '结构尺寸检查— 非金属护套': {
      level: '试验',
      conditions: [
        { side: '标称值对比', leftType: '计算值', left: '外护套厚度最小值t_s,min(mm)', cmp: '≥',
          right: '外护套标称厚度(mm)', rightKind: '公式',
          rightPct: { pct: '80', sign: '-', val: '0.2' } }
      ],
      conclusions: [{ value: '合格', logic: '当满足所有条件时' }, { value: '不合格', logic: '不满足任一条件时' }]
    },
    '结构尺寸检查— 导体&绝缘厚度&金属屏蔽': {
      /* 图1 / 图2 / 图3：导体——条件1 单分支，条件2 一个 IF + 两个 ELSE IF，THEN 侧两条用 and 连接 */
      '导体': {
        conditions: [
          { branch: true, _side: '标称值对比', branches: [
            { kind: 'IF', ifs: [{ type: '实测值', v: '导体结构', op: '不符合', values: ['实心导体'], join: 'and' }],
              thens: [{ side: '标称值对比', leftType: '实测值', left: '导体单丝根数(根)', cmp: '≥',
                        rightType: '最小值', right: '导体最少单线数量(根)', join: 'and' }] }
          ] },
          { branch: true, _side: '标称值对比', branches: [
            { kind: 'IF', ifs: [{ type: '实测值', v: '导体结构', op: '符合', values: ['实心导体'], join: 'and' }],
              thens: [{ side: '标称值对比', leftType: '实测值', left: '导体直径(mm)', cmp: '≤',
                        rightType: '最大值', right: '导体最大直径（铜芯，实心/非紧压绞合）(mm)', join: 'and' },
                      { side: '标称值对比', leftType: '实测值', left: '导体直径(mm)', cmp: '≥',
                        rightType: '最小值', right: '导体最小直径（铜芯，实心）(mm)', join: 'and' }] },
            { kind: 'ELSE IF', ifs: [{ type: '实测值', v: '导体结构', op: '符合', values: ['非紧压绞合圆形'], join: 'and' }],
              thens: [{ side: '标称值对比', leftType: '实测值', left: '导体直径(mm)', cmp: '≤',
                        rightType: '最大值', right: '导体最大直径（铜芯，实心/非紧压绞合）(mm)', join: 'and' }] },
            { kind: 'ELSE IF', ifs: [{ type: '实测值', v: '导体结构', op: '符合', values: ['紧压绞合圆形'], join: 'and' }],
              thens: [{ side: '标称值对比', leftType: '实测值', left: '导体直径(mm)', cmp: '满足',
                        rightType: '范围', right: '导体最大最小直径（紧压绞合圆型）(mm)', join: 'and' }] }
          ] }
        ],
        conclusions: [{ value: '合格', logic: '当满足所有条件时' }, { value: '不合格', logic: '不满足任一条件时' }]
      },
      /* 图5：绝缘厚度测量——最小厚度 ≥ 标称×90%−0.1；偏心率 ≤ 标称最大值 */
      '绝缘厚度测量': {
        conditions: [
          { side: '标称值对比', leftType: '计算值', left: '绝缘厚度最小值(mm)', cmp: '≥',
            right: '绝缘标称厚度t_n(mm)', rightKind: '单值',
            rightPct: { pct: '90', sign: '-', val: '0.1' } },
          { side: '标称值对比', leftType: '计算值', left: '偏心率(%)', cmp: '≤',
            right: '偏心率标称最大值(%)', rightKind: '最大值' }
        ],
        conclusions: [{ value: '合格', logic: '当满足所有条件时' }, { value: '不合格', logic: '不满足任一条件时' }]
      },
      /* 金属屏蔽：厚度≥标称×90%；均值≥15%；五处搭盖率及最小值 ≥ 最小搭盖率 */
      '金属屏蔽': {
        conditions: [
          { side: '标称值对比', leftType: '计算值', left: '铜带厚度最小值t_s,min(mm)', cmp: '≥',
            right: '铜带标称厚度t_s_nom(mm)', rightKind: '单值',
            rightPct: { pct: '90', sign: '', val: '' } },
          { side: '标称值对比', leftType: '计算值', left: '搭盖率平均值η_avg(%)', cmp: '≥',
            right: '铜带标称搭盖率η_nom(%)', rightKind: '最小值' },
          { side: '标称值对比', leftType: '计算值', left: '搭盖率最小值η_min(%)', cmp: '≥',
            right: '铜带最小搭盖率η_min(%)', rightKind: '最小值' },
          { side: '标称值对比', leftType: '计算值', left: '搭盖率 1η1(%)', cmp: '≥',
            right: '铜带最小搭盖率η_min(%)', rightKind: '最小值' },
          { side: '标称值对比', leftType: '计算值', left: '搭盖率 2η2(%)', cmp: '≥',
            right: '铜带最小搭盖率η_min(%)', rightKind: '最小值' },
          { side: '标称值对比', leftType: '计算值', left: '搭盖率 3η3(%)', cmp: '≥',
            right: '铜带最小搭盖率η_min(%)', rightKind: '最小值' },
          { side: '标称值对比', leftType: '计算值', left: '搭盖率 4η4(%)', cmp: '≥',
            right: '铜带最小搭盖率η_min(%)', rightKind: '最小值' },
          { side: '标称值对比', leftType: '计算值', left: '搭盖率 5η5(%)', cmp: '≥',
            right: '铜带最小搭盖率η_min(%)', rightKind: '最小值' }
        ],
        conclusions: [{ value: '合格', logic: '当满足所有条件时' }, { value: '不合格', logic: '不满足任一条件时' }]
      }
    },
    '结构尺寸检查— 金属屏蔽': {
      level: '试验',
      conditions: [
        { side: '标称值对比', leftType: '计算值', left: '铜带厚度最小值t_s_min(mm)', cmp: '≥',
          right: '铜带标称厚度t_s_nom(mm)', rightKind: '单值',
          rightPct: { pct: '90', sign: '', val: '' } },
        { side: '标称值对比', leftType: '计算值', left: '搭盖率平均值η_avg(%)', cmp: '≥',
          right: '铜带标称搭盖率η_nom(%)', rightKind: '最小值' },
        { side: '标称值对比', leftType: '计算值', left: '搭盖率最小值η_min(%)', cmp: '≥',
          right: '铜带最小搭盖率η_min(%)', rightKind: '最小值' },
        { side: '标称值对比', leftType: '计算值', left: '搭盖率 1η1(%)', cmp: '≥',
          right: '铜带最小搭盖率η_min(%)', rightKind: '最小值' },
        { side: '标称值对比', leftType: '计算值', left: '搭盖率 2η2(%)', cmp: '≥',
          right: '铜带最小搭盖率η_min(%)', rightKind: '最小值' },
        { side: '标称值对比', leftType: '计算值', left: '搭盖率 3η3(%)', cmp: '≥',
          right: '铜带最小搭盖率η_min(%)', rightKind: '最小值' },
        { side: '标称值对比', leftType: '计算值', left: '搭盖率 4η4(%)', cmp: '≥',
          right: '铜带最小搭盖率η_min(%)', rightKind: '最小值' },
        { side: '标称值对比', leftType: '计算值', left: '搭盖率 5η5(%)', cmp: '≥',
          right: '铜带最小搭盖率η_min(%)', rightKind: '最小值' }
      ],
      conclusions: [{ value: '合格', logic: '当满足所有条件时' }, { value: '不合格', logic: '不满足任一条件时' }]
    },
    'XLPE绝缘的收缩试验': {
      level: '试样',
      conditions: [
        { side: '标称值对比', leftType: '计算值', left: '绝缘收缩率(%)', cmp: '≤',
          right: '最大允许收缩率上限(%)', rightKind: '最大值' }
      ],
      conclusions: [{ value: '合格', logic: '当满足所有条件时' }, { value: '不合格', logic: '不满足任一条件时' }]
    },
    '结构尺寸检查— 非金属护套&钢带铠装': {
      '金属铠装': {
        conditions: [
          { side: '标称值对比', leftType: '计算值', left: '钢带平均厚度t_a_avg(mm)', cmp: '≥',
            right: '钢带铠装标称厚度(mm)', rightKind: '单值',
            rightPct: { pct: '90', sign: '', val: '' } },
          { side: '标称值对比', leftType: '计算值', left: '间隙率平均值(%)', cmp: '≤',
            right: '钢带铠装最大允许间隙率(%)', rightKind: '最大值' }
        ],
        conclusions: [{ value: '合格', logic: '当满足所有条件时' }, { value: '不合格', logic: '不满足任一条件时' }]
      },
      '非金属护套厚度测量': {
        conditions: [
          { side: '标称值对比', leftType: '计算值', left: '外护套厚度最小值t_s,min(mm)', cmp: '≥',
            right: '外护套标称厚度(mm)', rightKind: '公式',
            rightPct: { pct: '80', sign: '-', val: '0.2' } }
        ],
        conclusions: [{ value: '合格', logic: '当满足所有条件时' }, { value: '不合格', logic: '不满足任一条件时' }]
      }
    },
    '老化前绝缘的机械性能': {
      level: '线芯',
      conditions: [
        { side: '标称值对比', leftType: '计算值', left: '抗张强度中间值σ_med(N/mm²)', cmp: '≥', right: '抗张强度最小值（老化前）(N/mm²)', rightKind: '最小值' },
        { side: '标称值对比', leftType: '计算值', left: '断裂伸长率中间值ε_med(%)', cmp: '≥', right: '断裂伸长率最小值（老化前）(%)', rightKind: '最小值' }
      ],
      conclusions: [{ value: '合格', logic: '当满足所有条件时' }, { value: '不合格', logic: '不满足任一条件时' }]
    },
    /* 落锤冲击：方案 B——一套计数规则在条件区，结论互补只读（线上选项：未破裂|破裂） */
    '落锤冲击': {
      level: '试验',
      path: '计数判定',
      countRules: [{ obj: '试验', field: '各试样冲击结果', target: '未破裂', op: '≥', n: '9' }],
      conditions: [],
      conclusions: [
        { value: '合格', logic: '满足计数规则时' },
        { value: '不合格', logic: '不满足计数规则时' }
      ]
    },
    /* DL/T 1476·第一种：每行试样各自 r < 表16 限值；任一行超限则该试样不合格 */
    '线缆成组直流电阻试验': {
      level: '试样',
      path: '条件判定',
      conditions: [
        { side: '标称值对比', leftType: '计算值', left: '每米电阻r(mΩ/m)', cmp: '<',
          right: '每米直流电阻限值r_lim(mΩ/m)', rightKind: '最大值' }
      ],
      conclusions: [
        { value: '合格', logic: '当满足所有条件时' },
        { value: '不合格', logic: '不满足任一条件时' }
      ]
    }
  };
  SEED_J['结构尺寸检查— 导体&绝缘厚度'] = {
    /* 整项：判定对比 —— 各子项结论都合格才整项合格 */
    '__item__': {
      level: '线芯',
      path: '条件判定',
      ruleMode: '判定对比',
      conditions: [
        { source: '导体-结论', op: '包含', values: ['合格'] },
        { source: '绝缘厚度测量-结论', op: '包含', values: ['合格'] }
      ],
      conclusions: [
        { value: '合格', logic: '当满足所有条件时' },
        { value: '不合格', logic: '不满足任一条件时' }
      ]
    },
    '导体': SEED_J['结构尺寸检查— 导体&绝缘厚度&金属屏蔽']['导体'],
    '绝缘厚度测量': SEED_J['结构尺寸检查— 导体&绝缘厚度&金属屏蔽']['绝缘厚度测量']
  };
  /* 三子项版：整项同样用判定对比收口 */
  SEED_J['结构尺寸检查— 导体&绝缘厚度&金属屏蔽'].__item__ = {
    level: '线芯',
    path: '条件判定',
    ruleMode: '判定对比',
    conditions: [
      { source: '导体-结论', op: '包含', values: ['合格'] },
      { source: '绝缘厚度测量-结论', op: '包含', values: ['合格'] },
      { source: '金属屏蔽-结论', op: '包含', values: ['合格'] }
    ],
    conclusions: [
      { value: '合格', logic: '当满足所有条件时' },
      { value: '不合格', logic: '不满足任一条件时' }
    ]
  };
  SEED_J['结构尺寸检查— 非金属护套&钢带铠装'].__item__ = {
    level: '试验',
    path: '条件判定',
    ruleMode: '判定对比',
    conditions: [
      { source: '金属铠装-结论', op: '包含', values: ['合格'] },
      { source: '非金属护套厚度测量-结论', op: '包含', values: ['合格'] }
    ],
    conclusions: [
      { value: '合格', logic: '当满足所有条件时' },
      { value: '不合格', logic: '不满足任一条件时' }
    ]
  };
  SEED_J['老化前绝缘的机械性能试验'] = SEED_J['老化前绝缘的机械性能'];
  SEED_J['非金属护套老化前的机械性能试验'] = SEED_J['非金属护套老化前机械性能'];
  var J = { rail: 0 };

  function renderJudge() {
    var j = judge(), body = $('tidBody');
    j.level = levelOf(j);
    if (isSubRail() && j.ruleMode === '判定对比') j.ruleMode = '试验参数对比';
    var path = pathOf(j);
    var isCountPath = path === '计数判定';
    var manual = j.method === '人工判定';
    var onItem = isItemRail();
    var scopeHint = onItem
      ? '<div class="jd-scope-tip">当前编辑<strong>整项</strong>结论收口。可切换判定路径；条件判定下再选「判定对比 / 试验参数对比」。</div>'
      : (isSubRail()
        ? '<div class="jd-scope-tip">当前编辑子项「' + esc(judgeKey()) + '」；子项只配本项参数条件或计数，不出现「判定对比」。</div>'
        : '');
    var inner = scopeHint + '<div class="pm-grid jd-form" style="grid-template-columns:1fr">' +
      '<div class="pm-fi"><span class="pm-lab req">判定参数：</span><span class="pm-ctl"><div class="tid-clearable">' +
      '<input type="text" value="' + esc(j.param) + '" oninput="TIDJ.set(\'param\',this.value)" />' +
      '<button class="clr" onclick="TIDJ.set(\'param\',\'\')">✕</button></div></span></div>' +
      '<div class="pm-fi"><span class="pm-lab req">判定参数类型：</span><span class="pm-ctl">' +
      '<select onchange="TIDJ.set(\'paramType\',this.value)"><option>文本</option><option' + (j.paramType === '下拉选项' ? ' selected' : '') + '>下拉选项</option></select></span></div>' +
      (j.paramType === '下拉选项' ? '<div class="pm-fi"><span class="pm-lab">可选项：</span><span class="pm-ctl">' + tagbox(j) + '</span></div>' : '') +
      '<div class="pm-fi"><span class="pm-lab req">判定方式：</span><span class="pm-ctl"><span class="tid-radios">' +
      ['人工判定', '系统判定'].map(function (m) { return '<label><input type="radio" name="jdM" value="' + m + '"' + (j.method === m ? ' checked' : '') + ' onchange="TIDJ.set(\'method\',this.value)" />' + m + '</label>'; }).join('') + '</span></span></div>' +
      '<div class="pm-fi"><span class="pm-lab req">判断层级：</span><span class="pm-ctl">' +
      '<span class="tid-radios jd-level-radios">' +
      levelPool().map(function (m) {
        var dis = levelDisabled(m);
        return '<label class="' + (dis ? 'disabled' : '') + '" title="' + esc(dis) + '">' +
          '<input type="radio" name="jdL" value="' + m + '"' +
          (j.level === m ? ' checked' : '') +
          (dis ? ' disabled' : '') +
          (dis ? '' : ' onchange="TIDJ.set(\'level\',this.value)"') +
          ' />' + m + '</label>';
      }).join('') +
      '</span>' +
      (function () {
        var disTip = levelDisabled('线芯');
        if (disTip && !levelHide('线芯')) {
          return '<span class="nv-hint" style="color:#b45309">' + esc(disTip) + '</span>';
        }
        return LEVEL_HINT[j.level] ? '<span class="nv-hint">' + esc(LEVEL_HINT[j.level]) + '</span>' : '';
      })() +
      '</span></div>' +
      '</div>';
    if (manual) {
      inner += '<div class="pm-need" style="margin-top:16px">判定方式=人工判定：检测员手工录入结论，系统不执行逻辑校验，下方判定规则面板整体隐藏。</div>';
    } else {
      inner += '<div class="jd-rules" id="jd-concl-logic" data-annotate="judge-item-mode">' +
        '<div class="jd-rules-h"><span class="pm-lab req">判定规则：</span>' +
        '<span class="jd-cap"><i class="nv-bar"></i>判定路径</span>' +
        '<span class="tid-radios">' +
        JUDGE_PATHS.map(function (m) {
          return '<label><input type="radio" name="jdPath" value="' + m + '"' +
            (path === m ? ' checked' : '') + ' onchange="TIDJ.setPath(this.value)" />' + m + '</label>';
        }).join('') +
        '</span></div>';
      if (isCountPath) {
        inner += '<div class="jd-panel">' +
          '<div class="jd-panel-h"><span class="jd-cap"><i class="nv-bar"></i>判定条件（计数规则）</span></div>' +
          '<div class="jd-panel-b">' + countBlock(j) + '</div></div>' +
          '<div class="jd-panel">' +
          '<div class="jd-panel-h"><span class="jd-cap"><i class="nv-bar"></i>结论</span>' +
          '<span class="nv-hint">满足规则 → 合格；不满足自动为不合格，无需再配一遍</span></div>' +
          '<div class="jd-panel-b">' + countConclCards(j) + '</div></div>';
      } else {
        inner += '<div class="jd-panel">' +
          '<div class="jd-panel-h">' +
          '<span class="jd-cap"><i class="nv-bar"></i>判定条件</span>' +
          (onItem
            ? ['判定对比', '试验参数对比'].map(function (m) {
                return '<label><input type="radio" name="jdR" value="' + m + '"' + (j.ruleMode === m ? ' checked' : '') + ' onchange="TIDJ.setRuleMode(this.value)" />' + m + '</label>';
              }).join('')
            : '<span class="nv-hint">' + (hasSubs() ? '子项仅「试验参数对比」' : '无试验子项，仅「试验参数对比」') + '</span>') +
          '<button class="btn-save jd-add" onclick="TIDJ.addCond()"><i class="fa fa-plus"></i> 条件</button></div>' +
          '<div class="jd-panel-b">' + ruleModeHint(j) +
          j.conditions.map(function (c, i) { return condCard(c, i); }).join('') + '</div></div>' +
          '<div class="jd-panel">' +
          '<div class="jd-panel-h"><span class="jd-cap"><i class="nv-bar"></i>结论</span>' +
          '<button class="btn-save jd-add" onclick="TIDJ.addConcl()"><i class="fa fa-plus"></i> 结论</button></div>' +
          '<div class="jd-panel-b">' +
          j.conclusions.map(function (c, i) {
            return '<div class="jd-concl"><div class="jd-chd"><b>结论' + (i + 1) + '</b>' +
              '<a class="link danger jd-del-r" onclick="TIDJ.delConcl(' + i + ')"><i class="fa fa-trash"></i> 删除</a></div>' +
              '<div class="jd-concl-b"><select onchange="TIDJ.setConcl(' + i + ',\'value\',this.value)">' +
              j.options.map(function (o) { return '<option' + (o === c.value ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>' +
              '<select id="jd-logic-' + i + '" onchange="TIDJ.setConcl(' + i + ',\'logic\',this.value)">' +
              CONCL_LOGIC.map(function (o) { return '<option' + (o === c.logic ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></div></div>';
          }).join('') + '</div></div>';
      }
      inner += '</div>';
    }
    body.innerHTML = '<div class="nv-wrap">' + judgeRailHtml(J.rail) +
      '<div class="nv-main"><div class="nv-tools"><button class="btn-outline nv-del" onclick="TIDJ.clearAll()">删 除</button></div>' + inner + '</div></div>';
  }
  function ruleModeHint(j) {
    if (!isItemRail() || pathOf(j) === '计数判定') return '';
    if (j.ruleMode === '判定对比') {
      var miss = missingSubJudges();
      if (miss.length) {
        return '<div class="jd-count-tip jd-warn-tip">判定对比依赖各子项结论。尚未配置结果判定的子项：' +
          miss.map(function (s) { return '「' + esc(s) + '」'; }).join('、') +
          '——请先到左侧点子项配好条件与结论。</div>';
      }
      return '<div class="jd-count-tip">判定对比：用各子项的判定结论（如「导体-结论 包含 合格」）编排整项结论；各子项结果判定已就绪。</div>';
    }
    return '<div class="jd-count-tip">试验参数对比：整项直接引用各子项实测/计算参数与标称值编排结论；子项内<strong>不必</strong>配置结论。</div>';
  }
  function countConclCards(j) {
    ensureCountConclusions(j);
    return j.conclusions.map(function (c, i) {
      return '<div class="jd-concl jd-concl-ro"><div class="jd-chd"><b>结论' + (i + 1) + '</b></div>' +
        '<div class="jd-concl-b">' +
        '<span class="jd-ro-val">' + esc(c.value) + '</span>' +
        '<span class="jd-ro-logic">' + esc(c.logic) + '</span>' +
        '</div></div>';
    }).join('');
  }
  /* 计数规则在判定条件区：计数对象 / 被计数字段 / 目标值 / 比较符 / 阈值 */
  function countBlock(j) {
    var rules = judgeCountRules(j);
    var pool = countFieldPool();
    return '<div class="jd-count" id="jd-count-anchor" data-annotate="count-judge">' +
      '<div class="jd-count-lead">按数据行统计「被计数字段 = 目标值」的条数，与阈值比较；满足则取可选项第一项（通常为合格），否则取第二项。</div>' +
      rules.map(function (a, ri) {
        var opts = a.field ? optionsOfField(a.field) : [];
        var fieldSel = '<select onchange="TIDJ.setJRule(' + ri + ',\'field\',this.value)">' +
          '<option value="">请选择</option>' +
          pool.map(function (f) {
            return '<option value="' + esc(f.name) + '"' + (f.name === a.field ? ' selected' : '') + '>' + esc(f.name) + '</option>';
          }).join('') + '</select>';
        var targetSel = a.field
          ? ('<select onchange="TIDJ.setJRule(' + ri + ',\'target\',this.value)">' +
            '<option value="">请选择</option>' +
            opts.map(function (o) {
              return '<option' + (o === a.target ? ' selected' : '') + '>' + esc(o) + '</option>';
            }).join('') + '</select>')
          : '<select disabled><option>请先选择被计数字段</option></select>';
        return '<div class="jd-crow">' +
          '<span class="pm-mut">计数对象</span><select onchange="TIDJ.setJRule(' + ri + ',\'obj\',this.value)">' +
          levelPool().map(function (o) {
            var dis = levelDisabled(o);
            return '<option' + (o === a.obj ? ' selected' : '') + (dis ? ' disabled' : '') +
              (dis ? ' title="' + esc(dis) + '"' : '') + '>' + o + '</option>';
          }).join('') + '</select>' +
          '<span class="pm-mut">被计数字段</span>' + fieldSel +
          '<span class="pm-mut">目标值</span>' + targetSel +
          '<span class="pm-mut">的条数</span><select class="jd-op" onchange="TIDJ.setJRule(' + ri + ',\'op\',this.value)">' +
          COUNT_OPS.map(function (o) {
            return '<option' + (o === a.op ? ' selected' : '') + '>' + o + '</option>';
          }).join('') + '</select>' +
          '<input class="jd-n" type="number" min="1" step="1" value="' + esc(a.n) + '" placeholder="阈值" oninput="TIDJ.setJRule(' + ri + ',\'n\',this.value)" />' +
          (rules.length > 1
            ? '<a class="link danger jd-rule-del" onclick="TIDJ.delJRule(' + ri + ')" title="删除本条规则"><i class="fa fa-trash"></i></a>'
            : '') +
          '</div>';
      }).join('') +
      '<div class="jd-count-foot">' +
      '<button type="button" class="btn-outline jd-add-rule" onclick="TIDJ.addJRule()"><i class="fa fa-plus"></i> 添加计数规则</button>' +
      '<span class="jd-chint">' +
      (rules[0] && rules[0].obj === '线芯' ? '每相分别计数，各出一个结论；' : '整个试验项计数，出一个结论；') +
      '读法：<b>若 ' +
      rules.map(function (a) {
        return esc(a.field || '…') + '=' + esc(a.target || '…') + ' 的条数 ' + esc(a.op || '≥') + ' ' + esc(a.n || '…');
      }).join(' 且 ') +
      ' → 合格，否则不合格</b></span></div></div>';
  }
  function tagbox(j) {
    return '<div class="ms-tagbox">' + j.options.map(function (o, i) {
      return '<span class="tid-tag"><span>' + esc(o) + '</span><i class="fa fa-times" onclick="TIDJ.delOpt(' + i + ',event)"></i></span>';
    }).join('') + '<input type="text" class="ms-opt-add" placeholder="回车添加" onkeydown="TIDJ.addOpt(event)" /></div>';
  }
  function tag(t) { return '<span class="jd-tag">' + esc(t) + '</span>'; }
  /* 符号字形与弹窗推导框同源，一律 ≥ ≤，不再在卡片侧翻成 >= <= 造成两套写法 */
  function cmpSym(c) { return c || ''; }
  function branchCard(c, i) {
    return '<div class="jd-cond jd-branch"><div class="jd-chd"><b>条件' + (i + 1) + '</b><span class="jd-side">判断条件</span>' +
      '<span class="nv-ops"><a class="link" onclick="TIDJ.editCond(' + i + ')"><i class="fa fa-pencil"></i> 编辑</a>' +
      '<a class="link danger" onclick="TIDJ.delCond(' + i + ')"><i class="fa fa-trash"></i> 删除</a></span></div>' +
      (c.branches || []).map(function (b) {
        return '<div class="jd-brow"><div class="jd-bkey' + (b.kind === 'IF' ? '' : ' is-else') + '">' + b.kind + '</div>' +
          (b.ifs || []).map(function (f) {
            return '<div class="jd-bline">' +
              '<div class="jd-bc"><b>' + esc(f.v) + '</b><span class="jd-btags">' + tag(f.type) + (isEnumVar(f) ? tag('下拉选项') : '') + '</span></div>' +
              '<span class="jd-bop">' + esc(f.op) + '</span>' +
              '<div class="jd-bc"><b>' + esc((f.values || []).join('、')) + '</b></div></div>';
          }).join('') +
          '<div class="jd-bkey is-then">THEN</div>' +
          (b.thens || []).map(function (t, ti) {
            return (ti > 0 ? '<div class="jd-bjoin">' + esc(t.join || 'and') + '</div>' : '') +
              '<div class="jd-bline">' +
                '<div class="jd-bc"><b>' + esc(t.left) + esc(pctExpr(t.leftPct)) + '</b><span class="jd-btags">' + tag(t.side || '标称值对比') + tag(t.leftType === '实测值' ? '实测参数' : '计算参数') + '</span></div>' +
                '<span class="jd-bop">' + cmpSym(t.cmp) + '</span>' +
                '<div class="jd-bc"><b>' + esc(t.rightWhat === '自定义数值' ? (t.rightVal || '') : (t.right || '')) + esc(pctExpr(t.rightPct)) + '</b><span class="jd-btags">' + tag(t.rightWhat === '自定义数值' ? '自定义数值' : (t.rightType || (t.side === '非标称值对比' ? '参数' : '标称值'))) + '</span></div></div>';
          }).join('') + '</div>';
      }).join('') + '</div>';
  }
  function isEnumVar(f) {
    var hit = findMeasureParam(f && f.v);
    return !!(hit && (hit.type === '下拉选项' || hit.type === '文字'));
  }
  function condCard(c, i) {
    if (c.branch) return branchCard(c, i);
    var left = c.source
      ? '<div class="jd-c"><div class="jd-bc"><b>' + esc(c.source) + '</b><span class="jd-btags">' + tag('下拉选项') + '</span></div>' +
        '<span class="jd-bop">' + esc(c.op) + '</span><div class="jd-bc"><b>' + esc((c.values || []).join('、')) + '</b></div></div>'
      : '<div class="jd-c"><div class="jd-bc"><b>' + esc(c.left) + esc(pctExpr(c.leftPct)) + '</b><span class="jd-btags">' +
          tag(c.leftType === '实测值' ? '实测参数' : '计算参数') + '</span></div>' +
        '<span class="jd-bop">' + cmpSym(c.cmp) + '</span>' +
        '<div class="jd-bc"><b>' + esc(c.rightWhat === '自定义数值' ? (c.rightVal || '') : (c.right || '')) + esc(pctExpr(c.rightPct)) + '</b>' +
          '<span class="jd-btags">' + tag(c.rightWhat === '自定义数值' ? '自定义数值' : (c.rightKind || (c.side === '非标称值对比' ? '参数' : '标称值'))) + '</span></div></div>';
    return '<div class="jd-cond"><div class="jd-chd"><b>条件' + (i + 1) + '</b>' +
      (c.source ? '' : '<span class="jd-side">' + esc(c.side || '标称值对比') + '</span>') +
      '<span class="nv-ops"><a class="link" onclick="TIDJ.editCond(' + i + ')"><i class="fa fa-pencil"></i> 编辑</a>' +
      '<a class="link danger" onclick="TIDJ.delCond(' + i + ')"><i class="fa fa-trash"></i> 删除</a></span></div>' + left + '</div>';
  }
  /* 无界面装载全部判定范围，口径与逐个点开左侧判定范围一致 */
  J.ensureAll = function () {
    var keep = J.rail, n = hasSubs() ? norm().length + 1 : 1;
    for (var i = 0; i < n; i++) {
      J.rail = i;
      var j = judge();
      j.level = levelOf(j);
      if (isSubRail() && j.ruleMode === '判定对比') j.ruleMode = '试验参数对比';
      if (pathOf(j) === '计数判定') { judgeCountRules(j); ensureCountConclusions(j); }
    }
    J.rail = keep;
    return TID.state.judges;
  };
  J.pickRail = function (i) { J.rail = i; renderJudge(); };
  J.set = function (k, v) {
    if (k === 'ruleMode') { J.setRuleMode(v); return; }
    judge()[k] = v;
    renderJudge();
  };
  J.setRuleMode = function (v) {
    var j = judge();
    if (!isItemRail()) { j.ruleMode = '试验参数对比'; renderJudge(); return; }
    var prev = j.ruleMode;
    j.ruleMode = v;
    if (prev !== v && (j.conditions || []).length) {
      j.conditions = v === '判定对比'
        ? j.conditions.filter(function (c) { return !!c.source; })
        : j.conditions.filter(function (c) { return !c.source; });
    }
    /* 切回判定对比且条件被滤空时，尝试恢复整项种子 */
    if (v === '判定对比' && !(j.conditions || []).length) {
      var seed = SEED_J[TID.state.name] && SEED_J[TID.state.name].__item__;
      if (seed && seed.conditions && seed.conditions.length) {
        j.conditions = clone(seed.conditions);
        if (seed.conclusions && seed.conclusions.length) j.conclusions = clone(seed.conclusions);
      }
    }
    renderJudge();
  };
  J.addOpt = function (ev) { if (ev.key !== 'Enter') return; var v = ev.target.value.trim(); if (v && judge().options.indexOf(v) < 0) judge().options.push(v); renderJudge(); };
  J.delOpt = function (i, ev) { ev.stopPropagation(); judge().options.splice(i, 1); renderJudge(); };
  J.addCond = function () { J._ci = -1; condModal(); };
  J.editCond = function (i) { J._ci = i; condModal(); };
  J.delCond = function (i) { judge().conditions.splice(i, 1); renderJudge(); };
  J.addConcl = function () { judge().conclusions.push({ value: judge().options[0] || '合格', logic: CONCL_LOGIC[0] }); renderJudge(); };
  J.delConcl = function (i) { judge().conclusions.splice(i, 1); renderJudge(); };
  J.setConcl = function (i, k, v) {
    var j = judge(), c = j.conclusions[i];
    c[k] = v;
    renderJudge();
  };
  J.setPath = function (v) {
    var j = judge();
    j.path = v;
    if (v === '计数判定') {
      judgeCountRules(j);
      ensureCountConclusions(j);
    } else if ((j.conclusions || []).some(isCountLegacy)) {
      j.conclusions = [
        { value: (j.options && j.options[0]) || '合格', logic: CONCL_LOGIC[0] },
        { value: (j.options && j.options[1]) || '不合格', logic: CONCL_LOGIC[2] }
      ];
    }
    renderJudge();
  };
  J.setJRule = function (ri, k, v) {
    var j = judge(), rules = judgeCountRules(j), a = rules[ri];
    if (!a) return;
    a[k] = v;
    if (k === 'obj' && levelBlock(v)) { U.toast(levelBlock(v)); a.obj = levelOf(j); }
    if (k === 'field') {
      var opts = optionsOfField(v);
      a.target = opts.indexOf(a.target) >= 0 ? a.target : (opts[0] || '');
    }
    renderJudge();
  };
  J.addJRule = function () {
    var j = judge();
    judgeCountRules(j).push(emptyCountRule(j));
    renderJudge();
  };
  J.delJRule = function (ri) {
    var j = judge(), rules = judgeCountRules(j);
    if (rules.length <= 1) { U.toast('至少保留一条计数规则'); return; }
    rules.splice(ri, 1);
    renderJudge();
  };
  /* 兼容旧调用名 */
  J.setRule = function (ci, ri, k, v) { J.setJRule(ri, k, v); };
  J.setAgg = function (i, k, v) { J.setJRule(0, k, v); };
  J.addRule = function () { J.addJRule(); };
  J.delRule = function (ci, ri) { J.delJRule(ri); };
  J.validate = function () {
    var st = TID.state || {};
    var bag = st.judges || {};
    var itemJ = bag.__item__;
    if (itemJ && pathOf(itemJ) !== '计数判定' && itemJ.ruleMode === '判定对比') {
      var miss = missingSubJudges();
      if (miss.length) {
        return '整项「判定对比」要求各子项先配置结果判定，缺少：' + miss.join('、');
      }
    }
    var keys = Object.keys(bag);
    for (var ki = 0; ki < keys.length; ki++) {
      var j = bag[keys[ki]];
      if (!j) continue;
      if (pathOf(j) !== '计数判定') continue;
      var rules = judgeCountRules(j);
      if (!rules.length) return '计数判定需至少一条计数规则';
      for (var ri = 0; ri < rules.length; ri++) {
        var r = rules[ri];
        if (!r.obj || !r.field || !r.target || !r.op || r.n === '' || r.n == null) {
          return '请补全计数规则（计数对象、被计数字段、目标值、比较符、阈值）';
        }
        if (!/^[1-9]\d*$/.test(String(r.n).trim())) return '计数阈值须为正整数';
        var opts = optionsOfField(r.field);
        if (!opts.length) return '被计数字段「' + r.field + '」不是下拉型参数或行结论';
        if (opts.indexOf(r.target) < 0) return '目标值「' + r.target + '」不在「' + r.field + '」的可选项中';
      }
    }
    return '';
  };
  J.clearAll = function () {
    var j = judge();
    var empty = !j.conditions.length && !j.conclusions.length && !(j.countRules && j.countRules.length);
    if (empty) { U.toast('当前没有可清除的判定规则'); return; }
    if (!confirm('确认清除本试验项的全部判定条件与结论？')) return;
    j.conditions = []; j.conclusions = []; j.countRules = []; j.path = '条件判定';
    renderJudge();
  };

  /* 符号区：条件行与分支 THEN 共用，杜绝两处规则不一致 */
  /* 标称值清单与参数池互不相交：切换对比口径后右值在新清单里不存在就必须清掉，
     否则「非标称值对比」的参数下拉里会挂着一个标称值名，存下去就是脏数据 */
  function sideRightValid(side, right, pool) {
    if (!right) return true;
    if (side === '标称值对比') return !!nomItemOf(right);
    return pool.some(function (n) { return nameKey(n) === nameKey(right); });
  }
  function sepHtml(side, rightName, cur, onSet, leftCtx) {
    var sp = cmpSpec(rightName, side, leftCtx);
    if (sp.kind === 'empty') return '<div class="jd-derived is-off"><b>—</b><span>选定标称值后自动推导符号</span></div>';
    if (sp.kind === 'unset') return '<div class="jd-derived is-off"><b>—</b><span>该标称值未选' + esc(sp.miss) + '，请先去标称值里补</span></div>';
    if (sp.kind === 'mixed') return '<div class="jd-derived is-off"><b>—</b><span>该标称值各行' + esc(sp.ops.join('/')) + '不一致，请先在标称值里统一</span></div>';
    if (sp.kind === 'locked') return '<div class="jd-derived"><b>' + esc(sp.op) + '</b></div>';
    return '<select onchange="' + onSet + '"><option value="">请选择</option>' +
      sp.ops.map(function (o) { return '<option' + (o === cur ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>';
  }

  /* ± 符号下拉：两边共用，避免三处写法漂移。默认「请选择」= 不叠加百分比修饰符 */
  function sgnSel(v, on) {
    return '<select class="jd-sgn" onchange="' + on + '"><option value=""' + (!v ? ' selected' : '') + '>请选择</option>' +
      '<option' + (v === '+' ? ' selected' : '') + '>+</option><option' + (v === '-' ? ' selected' : '') + '>-</option></select>';
  }
  /* 阈值表达式：基准 × 百分比% ± 偏移，两段各自可缺省。
   *   90 + (-,0.1) → *90%-0.1    90 → *90%    仅偏移 → -0.1    都没配 → 空
   * 卡片回显与弹窗编辑共用同一个函数，保证口径唯一。 */
  function pctExpr(p) {
    if (!p) return '';
    var a = p.pct ? ('*' + p.pct + '%') : '';
    var b = (p.sign && p.val) ? (p.sign + p.val) : '';
    return a + b;
  }
  /* 比较区（参数 | 符号 | 标称值/参数）——分支 THEN 与非分支条件共用，杜绝两处漂移。
   * 对齐口径（图2 / 图3 / 图4）：
   *   标称值对比    左 = 参数：/ 类型下拉 / 控件行    右 = 标称值：+类型标签 / 控件行
   *   非标称值对比  左 = 参数：/ 控件行（无类型下拉）  右 = 参数·自定义数值 / 控件行
   *   三格底边对齐，控件行永远落在同一行。
   * on(field) 生成 onchange 片段，poolFn(kind) 生成参数候选池。 */
  function cmpGrid(m, on, poolFn) {
    var side = m._side || m.side || '标称值对比';
    var isNom = side === '标称值对比';
    m.leftPct = m.leftPct || { pct: '', sign: '', val: '' };
    m.rightPct = m.rightPct || { pct: '', sign: '', val: '' };
    m.rightParamType = m.rightParamType || '实测值';
    /* 类型下拉：参数侧（左右都要）只有 实测值 / 计算值 两档 */
    function typeSel(val, k) {
      return '<select onchange="' + on(k) + '"><option' + (val === '计算值' ? ' selected' : '') + '>计算值</option>' +
        '<option' + (val !== '计算值' ? ' selected' : '') + '>实测值</option></select>';
    }
    function opt(pool, cur) {
      /* 括号宽窄 / 是否拼符号 等差异：先 resolvePoolLabel，再按归一键找；仍无则补进候选 */
      var list = pool.slice();
      var hit = null;
      if (U && U.resolvePoolLabel && cur) {
        var resolved = U.resolvePoolLabel(cur, list);
        if (list.indexOf(resolved) >= 0) hit = resolved;
      }
      for (var i = 0; i < list.length && !hit; i++) if (nameKey(list[i]) === nameKey(cur)) hit = list[i];
      if (!hit && cur) { list.unshift(cur); hit = cur; }
      return '<option value="">请选择</option>' + list.map(function (n) {
        return '<option' + (n === hit ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('');
    }
    function modTail(p, k) {
      /* 对齐真实系统：百分比就是一个输入框，框内灰字「百分比 %」即提示，不再另设标签 */
      return '<span class="jd-star">*</span>' +
        '<input class="jd-pctin" type="text" value="' + esc(p.pct) + '" placeholder="百分比 %" oninput="' + on(k + '.pct') + '" />' +
        sgnSel(p.sign, on(k + '.sign')) +
        '<input class="jd-off" type="text" value="' + esc(p.val) + '" placeholder="输入数值" oninput="' + on(k + '.val') + '" />';
    }
    var leftRow = '<select class="jd-pname" onchange="' + on('left') + '">' + opt(poolFn(m.leftType), m.left) + '</select>' + modTail(m.leftPct, 'leftPct');
    var rightTypeSlot = '';
    var rightTop, rightRow;
    if (isNom) {
      rightTop = '<span class="pm-mut">标称值：</span>' + (m.right ? tag(nomTypeOf(m.right)) : '');
      rightRow = '<select class="jd-pname" onchange="' + on('right') + '">' + opt(nomNames(), m.right) + '</select>' +
        (modAllowed(m.right, side) ? modTail(m.rightPct, 'rightPct') : '');
    } else {
      var custom = m.rightWhat === '自定义数值';
      rightTop = '<select class="jd-rwhat" onchange="' + on('rightWhat') + '"><option' + (custom ? '' : ' selected') + '>参数</option><option' + (custom ? ' selected' : '') + '>自定义数值</option></select>';
      rightRow = custom
        ? '<input class="jd-free" type="text" value="' + esc(m.rightVal || '') + '" placeholder="请输入" oninput="' + on('rightVal') + '" />'
        : '<select class="jd-pname" onchange="' + on('right') + '">' + opt(poolFn(m.rightParamType), m.right) + '</select>' + modTail(m.rightPct, 'rightPct');
      /* 自定义数值是手填常量，没有参数类型可选，所以只有「参数」形态才出类型下拉 */
      if (!custom) rightTypeSlot = typeSel(m.rightParamType, 'rightParamType');
    }
    return '<div class="jd-cmpgrid">' +
      '<div class="jd-cg-cell"><div class="jd-type"><span class="pm-mut">参数：</span></div>' +
        '<div class="jd-type">' + typeSel(m.leftType, 'leftType') + '</div>' +
        '<div class="jd-row">' + leftRow + '</div></div>' +
      '<div class="jd-sep">' + sepHtml(side, m.right, m.cmp, on('cmp'), m) + '</div>' +
      '<div class="jd-cg-cell"><div class="jd-type">' + rightTop + '</div>' +
        (rightTypeSlot ? '<div class="jd-type">' + rightTypeSlot + '</div>' : '') +
        '<div class="jd-row">' + rightRow + '</div></div>' +
      '</div>';
  }

  var CD = null;
  function condModal() {
    var j = judge();
    CD = J._ci >= 0 ? clone(j.conditions[J._ci]) : (j.ruleMode === '判定对比'
      ? { source: (norm()[0] || '') + '-结论', op: '包含', values: ['合格'] }
      : { side: '标称值对比', leftType: '计算值', left: '', leftPct: { pct: '', sign: '', val: '' }, cmp: '', rightKind: '标称值', right: '', rightParamType: '实测值', rightPct: { pct: '', sign: '', val: '' }, branch: false });
    CD._side = CD.side || '标称值对比';
    CD.leftPct = CD.leftPct || { pct: '', sign: '', val: '' };
    CD.rightPct = CD.rightPct || { pct: '', sign: '', val: '' };
    CD._bi = 0;
    condRender();
  }
  function condRender() {
    var j = judge(), isConcl = j.ruleMode === '判定对比';
    if (CD.branch) return branchCondRender();
    var inner = '<div class="pm-grid pm-mapsw"><div class="pm-fi pm-wide">' +
      '<span class="pm-lab">切换为判断条件：</span><span class="pm-ctl"><label class="toggle"><input type="checkbox" ' + (CD.branch ? 'checked' : '') +
      ' onchange="TIDJ.setC(\'branch\',this.checked)" /><span class="toggle-slider"></span></label>' +
      '<span class="nv-hint">开启后本条条件升级为 IF-THEN-ELSE 判断逻辑树</span></span></div></div>';
    if (isConcl) {
      inner += '<div class="jd-cmpbox"><div class="pm-grid" style="grid-template-columns:1.2fr .6fr 1fr">' +
        '<div class="pm-fi"><span class="pm-mut">判定参数：</span><span class="pm-ctl"><select onchange="TIDJ.setC(\'source\',this.value)">' +
        norm().map(function (s) { return '<option' + (s + '-结论' === CD.source ? ' selected' : '') + '>' + esc(s) + '-结论</option>'; }).join('') + '</select></span></div>' +
        '<div class="pm-fi"><span class="pm-ctl"><select onchange="TIDJ.setC(\'op\',this.value)"><option>包含</option><option>不包含</option></select></span></div>' +
        '<div class="pm-fi"><span class="pm-ctl">' + tagboxOf(CD) + '</span></div></div></div>';
    } else {
      var side = CD._side;
      inner += '<div class="jd-cmpbox"><div class="jd-sides">' +
        ['标称值对比', '非标称值对比'].map(function (s) {
          return '<span class="jd-side-tab' + (s === side ? ' on' : '') + '" onclick="TIDJ.side(\'' + s + '\')">' + s + '</span>'; }).join('') + '</div>' +
        cmpGrid(CD, function (f) { return "TIDJ.setC('" + f + "',this.value)"; }, paramNames) + '</div>';
    }
    U.modalShell(J._ci >= 0 ? '编辑条件' : '添加条件', inner, 'TIDJ.condOk()', '确 定', 1);
  }
  function tagboxOf(c) {
    return '<div class="ms-tagbox">' + (c.values || []).map(function (v, i) {
      return '<span class="tid-tag"><span>' + esc(v) + '</span><i class="fa fa-times" onclick="TIDJ.delVal(' + i + ',event)"></i></span>'; }).join('') +
      '<select onchange="TIDJ.addVal(this.value)"><option value="">合格</option>' + judge().options.map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') + '</select></div>';
  }
  function paramNames(t) {
    var pool = U.poolFor(TID.state.name);
    return t === '实测值' ? pool.measured : pool.computed;
  }
  function nameKey(n) { return String(n || '').replace(/\uff08/g, '(').replace(/\uff09/g, ')').replace(/\s+/g, '').trim(); }
  function nomItemOf(name) {
    var k = nameKey(name), hit = null;
    if (!k) return null;
    nomGroups().forEach(function (g) { g.items.forEach(function (it) {
      if (nameKey(withUnit(it.name, it.unit)) === k || nameKey(nomLabel(it)) === k || nameKey(it.name) === k) hit = it; }); });
    return hit;
  }
  function nomTypeOf(name) { var hit = nomItemOf(name); return hit ? hit.type : '单值'; }
  function nomNames() {
    var out = [];
    nomGroups().forEach(function (g) { g.items.forEach(function (it) {
      out.push(U && U.fmtPoolName ? U.fmtPoolName(it) : nomLabel(it));
    }); });
    return out;
  }
  /* ══ 判断条件：IF / ELSE IF / ELSE 树编辑器（图4-图6）══ */
  function varPool(kind) {
    if (kind === '规格参数') return U.specList().map(function (x) { return x.name; });
    if (kind === '标称值') return nomNames();
    var pool = U.poolFor(TID.state.name);
    if (kind === '实测值') return pool.measured.concat(measuredAll());
    if (kind === '预设值') return pool.preset;
    return pool.computed;
  }
  function measuredAll() {
    var out = [];
    ((TID.state || {}).measures || []).forEach(function (g) { g.params.forEach(function (p) {
      out.push(U && U.fmtPoolName ? U.fmtPoolName(p) : (p.name + (p.unit ? '(' + p.unit + ')' : '')));
    }); });
    return out.length ? out : U.poolFor(TID.state.name).measured;
  }
  function newCond() { return { type: '实测值', v: '', op: '符合', values: [], join: 'and' }; }
  function newThen() { return { side: '标称值对比', leftType: '实测值', left: '', leftPct: { pct: '', sign: '', val: '' },
    cmp: '', rightType: '', right: '', rightParamType: '实测值', rightPct: { pct: '', sign: '', val: '' }, join: 'and' }; }
  function blankBranch(kind) { return { kind: kind, ifs: [newCond()], thens: [newThen()] }; }
  function toBranches() {
    var b = blankBranch('IF');
    b.thens = [{ side: CD._side || '标称值对比', leftType: CD.leftType || '实测值', left: CD.left || '',
      leftPct: CD.leftPct || { pct: '', sign: '', val: '' }, cmp: CD.cmp || '', rightType: CD.rightType || '',
      right: CD.right || '', rightPct: CD.rightPct || { pct: '', sign: '', val: '' }, join: 'and' }];
    if (CD.source) { b.ifs = [{ type: '下拉选项', v: CD.source, op: CD.op || '包含', values: (CD.values || []).slice(), join: 'and' }]; }
    return [b];
  }
  function branchCondRender() {
    var bi = CD._bi = Math.min(CD._bi || 0, CD.branches.length - 1);
    var b = CD.branches[bi];
    (b.thens || []).forEach(function (t) {
      t.leftPct = t.leftPct || { pct: '', sign: '', val: '' };
      t.rightPct = t.rightPct || { pct: '', sign: '', val: '' };
    });
    (b.ifs || []).forEach(function (f) { f.values = f.values || []; });
    var tabs = CD.branches.map(function (x, i) {
      return '<span class="jd-btab' + (i === bi ? ' on' : '') + '" onclick="TIDJ.pickBranch(' + i + ')">' + x.kind +
        (x.kind === 'IF' ? '' : '<i class="fa fa-times" onclick="event.stopPropagation();TIDJ.delBranch(' + i + ')"></i>') + '</span>';
    }).join('');
    var hasElse = CD.branches.some(function (x) { return x.kind === 'ELSE'; });
    var btns = '<button class="btn-save" onclick="TIDJ.addBranch(\'ELSE IF\')"><i class="fa fa-plus"></i> ELSE IF</button>' +
      (hasElse ? '' : '<button class="btn-save" onclick="TIDJ.addBranch(\'ELSE\')"><i class="fa fa-plus"></i> ELSE</button>');
    var inner = '<div class="pm-grid pm-mapsw"><div class="pm-fi pm-wide">' +
      '<span class="pm-lab">切换为判断条件：</span><span class="pm-ctl"><label class="toggle"><input type="checkbox" checked ' +
      'onchange="TIDJ.setC(\'branch\',this.checked)" /><span class="toggle-slider"></span></label></span></div></div>' +
      '<div class="jd-btabs">' + tabs + '<span class="jd-btabs-r">' + btns + '</span></div>' +
      (b.kind === 'ELSE' ? '' :
        '<div class="jd-cmpbox">' + b.ifs.map(function (f, i) { return ifBranchRow(f, i, b.ifs.length); }).join('') +
        '<div class="jd-joins"><button onclick="TIDJ.addIf(\'and\')">＋ and</button><button onclick="TIDJ.addIf(\'or\')">＋ or</button></div></div>') +
      '<div class="jd-thenlab">THEN</div>' +
      b.thens.map(function (t, i) { return thenBlock(t, i, b.thens.length); }).join('') +
      '<div class="jd-joins"><button onclick="TIDJ.addThen(\'and\')">＋ and</button><button onclick="TIDJ.addThen(\'or\')">＋ or</button></div>';
    U.modalShell(J._ci >= 0 ? '编辑条件' : '添加条件', inner, 'TIDJ.condOk()', '确 定', 1);
  }
  function ifBranchRow(f, i, n) {
    var pool = varPool(f.type);
    var enumish = f.type === '规格参数' || isEnumOrTextLeft(f.type === '计算值' ? '计算值' : '实测值', f.v) || /结构|类型/.test(f.v || '');
    if (enumish) f.op = normalizeEnumCmp(f.op) || f.op;
    var valCell = enumish
      ? '<span class="ms-tagbox">' + (f.values || []).map(function (v, vi) {
          return '<span class="tid-tag"><span>' + esc(v) + '</span><i class="fa fa-times" onclick="TIDJ.delIfVal(' + i + ',' + vi + ')"></i></span>'; }).join('') +
        '<select onchange="TIDJ.addIfVal(' + i + ',this.value)"><option value="">请选择</option>' +
        enumVals(f.v).map(function (v) { return '<option>' + esc(v) + '</option>'; }).join('') + '</select></span>'
      : '<input type="text" value="' + esc(f.target || '') + '" placeholder="请输入" oninput="TIDJ.setIf(' + i + ',\'target\',this.value)" />';
    return '<div class="jd-brow1">' +
      '<span class="jd-jchip">' + (i > 0 ? esc(f.join || 'and') : '') + '</span>' +
      '<select onchange="TIDJ.setIf(' + i + ',\'type\',this.value)">' +
      ['实测值', '计算值', '规格参数', '预设值', '标称值'].map(function (t) { return '<option' + (t === f.type ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select>' +
      '<select onchange="TIDJ.setIf(' + i + ',\'v\',this.value)"><option value="">请选择</option>' +
      pool.map(function (x) { return '<option' + (x === f.v ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>' +
      '<select onchange="TIDJ.setIf(' + i + ',\'op\',this.value)">' +
      (enumish ? CMP_OPS_ENUM : ['=', '!=', '<', '≤', '>', '≥', 'in', 'not in', 'between', 'is null', 'is not null'])
        .map(function (o) { return '<option' + (o === f.op ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>' +
      valCell +
      '<span class="jd-delc">' + (n > 1 ? '<i class="fa fa-trash" title="删除本行" onclick="TIDJ.delIf2(' + i + ')"></i>' : '') + '</span>' +
      '</div>';
  }
  function enumVals(v) {
    var hit = null;
    (TID.state.measures || []).forEach(function (g) { g.params.forEach(function (p) { if (p.name === v) hit = p; }); });
    if (hit && hit.options) return hit.options;
    var sp = U.specList().filter(function (x) { return x.name === v; })[0];
    return sp ? sp.options : [];
  }
  function thenBlock(t, i, n) {
    return '<div class="jd-cmpbox"><div class="jd-sides">' +
      ['标称值对比', '非标称值对比'].map(function (sd) {
        return '<span class="jd-side-tab' + (sd === (t.side || '标称值对比') ? ' on' : '') + '" onclick="TIDJ.setThen(' + i + ',\'_side\',\'' + sd + '\')">' + sd + '</span>'; }).join('') +
      (n > 1 ? '<span class="jd-bjoin-r"><span class="jd-jsegw">' +
        ['and', 'or'].map(function (o) {
          return '<button class="jd-jseg' + ((t.join || 'and') === o ? ' on' : '') + '" onclick="TIDJ.setThen(' + i + ',\'join\',\'' + o + '\')">' + o + '</button>'; }).join('') +
        '</span><a class="link danger" onclick="TIDJ.delThen(' + i + ')"><i class="fa fa-trash"></i> 删除</a></span>' : '') +
      '</div>' +
      cmpGrid(t, function (f) { return "TIDJ.setThen(" + i + ",'" + f + "',this.value)"; }, varPool) + '</div>';
  }
  J.pickBranch = function (i) { CD._bi = i; branchCondRender(); };
  J.addBranch = function (kind) {
    CD.branches.push(blankBranch(kind)); CD._bi = CD.branches.length - 1; branchCondRender();
  };
  J.delBranch = function (i) {
    if (CD.branches.length <= 1) { U.toast('至少保留一个 IF 分支'); return; }
    CD.branches.splice(i, 1); CD._bi = 0; branchCondRender();
  };
  J.setIf = function (i, k, v) {
    var f = CD.branches[CD._bi].ifs[i]; f[k] = v;
    if (k === 'type' || k === 'v') {
      f.values = []; f.target = '';
      var enumish = f.type === '规格参数' || isEnumOrTextLeft(f.type === '计算值' ? '计算值' : '实测值', f.v);
      if (enumish) f.op = normalizeEnumCmp(f.op);
      if (enumish && CMP_OPS_ENUM.indexOf(f.op) < 0) f.op = '符合';
      if (!enumish && (f.op === '符合' || f.op === '不符合')) f.op = '=';
    }
    branchCondRender();
  };
  J.addIf = function (j) { var n = newCond(); n.join = j; CD.branches[CD._bi].ifs.push(n); branchCondRender(); };
  J.delIf2 = function (i) { CD.branches[CD._bi].ifs.splice(i, 1); branchCondRender(); };
  J.addIfVal = function (i, v) { if (v) { CD.branches[CD._bi].ifs[i].values.push(v); branchCondRender(); } };
  J.delIfVal = function (i, vi) { CD.branches[CD._bi].ifs[i].values.splice(vi, 1); branchCondRender(); };
  J.setThen = function (i, k, v) {
    var t = CD.branches[CD._bi].thens[i], ps = k.split('.');
    if (ps.length > 1) { t[ps[0]] = t[ps[0]] || {}; t[ps[0]][ps[1]] = v; } else t[k] = v;
    if (k === 'leftType') t.left = '';
    if (k === 'rightParamType') t.right = '';
    if (k === 'rightWhat') t.right = t.rightWhat === '自定义数值' ? '' : t.right;
    if (k === 'right' || k === 'side' || k === 'left' || k === 'leftType' || k === '_side' || k === 'rightParamType') {
      if (k === '_side') {
        t.side = v;
        if (!sideRightValid(v, t.right, varPool(t.rightParamType))) { t.right = ''; t.rightVal = ''; }
      }
      syncCmpToSpec(t);
    }
    branchCondRender();
  };
  J.addThen = function (j) { var n = newThen(); n.join = j; CD.branches[CD._bi].thens.push(n); branchCondRender(); };
  J.delThen = function (i) { CD.branches[CD._bi].thens.splice(i, 1); branchCondRender(); };

  J.setC = function (k, v) {
    var parts = k.split('.'), o = CD;
    for (var i = 0; i < parts.length - 1; i++) o = o[parts[i]];
    o[parts[parts.length - 1]] = v;
    if (k === 'branch') {
      if (v) { CD.branches = toBranches(); CD._bi = 0; branchCondRender(); }
      else {
        var b = CD.branches[0], t = (b.thens || [])[0] || {};
        CD.branch = false; delete CD.branches;
        CD.side = t.side; CD._side = t.side; CD.leftType = t.leftType; CD.left = t.left;
        CD.cmp = t.cmp; CD.right = t.right; CD.rightType = t.rightType;
        CD.leftPct = t.leftPct; CD.rightPct = t.rightPct;
        condRender();
      }
      return;
    }
    if (k === 'leftType') CD.left = '';
    if (k === 'rightParamType') CD.right = '';
    if (k === 'rightWhat') CD.right = CD.rightWhat === '自定义数值' ? '' : CD.right;
    if (k === 'left' || k === 'leftType' || k === 'rightWhat' || k === 'right' || k === 'rightParamType') {
      syncCmpToSpec(CD);
      condRender();
    }
  };
  J.side = function (s) {
    CD._side = s; CD.side = s;
    if (!sideRightValid(s, CD.right, paramNames(CD.rightParamType))) { CD.right = ''; CD.rightVal = ''; }
    syncCmpToSpec(CD);
    condRender();
  };
  J.addVal = function (v) { if (v && CD.values.indexOf(v) < 0) CD.values.push(v); condRender(); };
  J.delVal = function (i, ev) { ev.stopPropagation(); CD.values.splice(i, 1); condRender(); };
  J.condOk = function () {
    var j = judge();
    if (CD.branch) {
      for (var bi = 0; bi < CD.branches.length; bi++) {
        var b = CD.branches[bi];
        if (b.kind !== 'ELSE' && (!b.ifs.length || b.ifs.some(function (f) { return !f.v || !f.op || (!(f.values || []).length && !f.target); }))) {
          U.toast('分支「' + b.kind + '」的条件没填全（变量、对比符号、目标值都必填）'); return;
        }
        for (var ti = 0; ti < b.thens.length; ti++) {
          var th = b.thens[ti];
          if (!th.left || !th.cmp || !th.right) {
            U.toast('分支「' + b.kind + '」第 ' + (ti + 1) + ' 条 THEN 没填全（参数、对比符号、标称值都必填）'); return;
          }
          var err = thenCmpErr(th);
          if (err) { U.toast('分支「' + b.kind + '」第 ' + (ti + 1) + ' 条 THEN：' + err); return; }
        }
      }
      var out = { branch: true, branches: clone(CD.branches) };
      if (J._ci >= 0) j.conditions[J._ci] = out; else j.conditions.push(out);
      U.host().innerHTML = ''; renderJudge(); return;
    }
    if (j.ruleMode === '判定对比') { if (!CD.source || !CD.op || !CD.values.length) { U.toast('请补全判定参数、对比符号与目标结论'); return; } }
    else {
      if (CD._side === '标称值对比' && CD.right) {
        var err = thenCmpErr({ right: CD.right, side: CD._side, cmp: CD.cmp });
        if (err) { U.toast(err); return; }
      }
      var rightOk = CD.right || (CD.rightWhat === '自定义数值' && CD.rightVal);
      if (!CD.left || !CD.cmp || !rightOk) { U.toast('请补全参数、对比符号与被对比值'); return; }
    }
    var out = clone(CD); delete out._side;
    if (J._ci >= 0) j.conditions[J._ci] = out; else j.conditions.push(out);
    if (U.dismissTop) U.dismissTop(); else { var h = U.host(); if (h.lastElementChild) h.removeChild(h.lastElementChild); }
    renderJudge();
  };

  /* ══════════════ 三、采集配置 ══════════════ */
  /* 计算顺序 / 是否覆盖：按线上采集配置 Tab 扒取（展示即按此升序） */
  var SEED_COLLECT = {
    /* 线上 YJV / YJV22 导体直流电阻采集配置（计算顺序 1–9） */
    '导体直流电阻': {
      '标称值|导体直流电阻限值（铜芯）': { order: 1, cover: false },
      '预设值|温度系数': { order: 2, cover: false },
      '测量参数|试样长度': { order: 3, cover: true },
      '测量参数|试验温度': { order: 4, cover: true },
      '测量参数|正向测量': { order: 5, cover: true },
      '测量参数|反向测量': { order: 6, cover: true },
      '测量参数|导体类型': { order: 7, cover: true },
      '计算参数|平均值': { order: 8, cover: false },
      '计算参数|20℃导体直流电阻': { order: 9, cover: false }
    },
    /* 线上 YJV「结构尺寸检查— 导体&绝缘厚度」采集配置共 13 条（无预设值/控制参数） */
    '结构尺寸检查— 导体&绝缘厚度': {
      '标称值|导体最少单线数量': { order: 1, cover: false },
      '标称值|导体最大直径（铜芯，实心/非紧压绞合）': { order: 2, cover: false },
      '标称值|导体最小直径（铜芯，实心）': { order: 3, cover: false },
      '标称值|导体最大最小直径（紧压绞合圆型）': { order: 4, cover: false },
      '标称值|绝缘标称厚度': { order: 5, cover: false },
      '标称值|偏心率标称最大值': { order: 6, cover: false },
      '测量参数|导体结构': { order: 7, cover: true },
      '测量参数|导体单丝根数': { order: 8, cover: true },
      '测量参数|导体直径': { order: 9, cover: true },
      '测量参数|绝缘各测量点厚度': { order: 10, cover: true },
      '计算参数|绝缘厚度最小值': { order: 11, cover: false },
      '计算参数|绝缘厚度最大值': { order: 12, cover: false },
      '计算参数|偏心率': { order: 13, cover: false }
    },
    /* YJV「结构尺寸检查— 金属屏蔽」采集配置（5 节距） */
    '结构尺寸检查— 金属屏蔽': {
      '标称值|铜带标称搭盖率': { order: 1, cover: false },
      '标称值|铜带最小搭盖率': { order: 2, cover: false },
      '标称值|铜带标称厚度': { order: 3, cover: false },
      '测量参数|铜带厚度': { order: 4, cover: true },
      '测量参数|铜带宽度 1': { order: 5, cover: true },
      '测量参数|搭盖宽度 1': { order: 6, cover: true },
      '测量参数|铜带宽度 2': { order: 7, cover: true },
      '测量参数|搭盖宽度 2': { order: 8, cover: true },
      '测量参数|铜带宽度 3': { order: 9, cover: true },
      '测量参数|搭盖宽度 3': { order: 10, cover: true },
      '测量参数|铜带宽度 4': { order: 11, cover: true },
      '测量参数|搭盖宽度 4': { order: 12, cover: true },
      '测量参数|铜带宽度 5': { order: 13, cover: true },
      '测量参数|搭盖宽度 5': { order: 14, cover: true },
      '计算参数|铜带厚度最小值': { order: 15, cover: false },
      '计算参数|铜带宽度均值': { order: 16, cover: false },
      '计算参数|搭盖率 1': { order: 17, cover: false },
      '计算参数|搭盖率 2': { order: 18, cover: false },
      '计算参数|搭盖率 3': { order: 19, cover: false },
      '计算参数|搭盖率 4': { order: 20, cover: false },
      '计算参数|搭盖率 5': { order: 21, cover: false },
      '计算参数|搭盖率平均值': { order: 22, cover: false },
      '计算参数|搭盖率最小值': { order: 23, cover: false }
    },
    /* 线上 DS实壁_直管 尺寸检查（1–17）；带承口另有 18–20 */
    '尺寸检查': {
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
      '计算参数|间隙的最大值': { order: 16, cover: false },
      '计算参数|间隙最大值': { order: 16, cover: false },
      '计算参数|弯曲度': { order: 17, cover: false },
      '标称值|最小承口深度': { order: 18, cover: false },
      '测量参数|实测承口深度': { order: 19, cover: true },
      '计算参数|承口深度均值': { order: 20, cover: false }
    },
    /* 线上 DS实壁 落锤冲击：预设值参数→预设值；测量「各试样冲击结果」 */
    '落锤冲击': {
      '预设值|冲击高度': { order: 1, cover: false },
      '预设值|冲锤质量': { order: 2, cover: false },
      '预设值|锤头型号d': { order: 3, cover: false },
      '测量参数|各试样冲击结果': { order: 4, cover: true },
      '测量参数|冲击结果': { order: 4, cover: true }
    },
    /* 线上 YJV22 老化前绝缘机械性能采集配置（标称→预设→测量/计算按 sort） */
    '老化前绝缘的机械性能试验': {
      '标称值|抗张强度最小值（老化前）': { order: 1, cover: false },
      '标称值|断裂伸长率最小值（老化前）': { order: 2, cover: false },
      '预设值|试片原始标距长度': { order: 3, cover: true },
      '预设值|拉伸速度': { order: 4, cover: true },
      '预设值|预处理温度': { order: 5, cover: true },
      '测量参数|试样宽度': { order: 6, cover: true },
      '测量参数|试样厚度': { order: 7, cover: true },
      '计算参数|试样厚度最小值': { order: 8, cover: true },
      '计算参数|试片截面积': { order: 9, cover: true },
      '测量参数|断裂时最大力': { order: 10, cover: true },
      '测量参数|断裂时标距长度': { order: 11, cover: true },
      '计算参数|抗张强度': { order: 12, cover: true },
      '计算参数|抗张强度中间值': { order: 13, cover: true },
      '计算参数|断裂伸长率': { order: 14, cover: true },
      '计算参数|断裂伸长率中间值': { order: 15, cover: true }
    },
    '非金属护套老化前的机械性能试验': {
      '标称值|护套抗张强度最小值（老化前）': { order: 1, cover: false },
      '标称值|护套断裂伸长率下限（老化前）': { order: 2, cover: false },
      '测量参数|试片原始标距': { order: 3, cover: true },
      '预设值|拉伸速度': { order: 4, cover: false },
      '预设值|预处理温度': { order: 5, cover: false },
      '测量参数|试片宽度': { order: 6, cover: true },
      '测量参数|试样厚度测量值': { order: 7, cover: true },
      '计算参数|试样最小厚度': { order: 8, cover: false },
      '计算参数|试片截面积': { order: 9, cover: false },
      '测量参数|断裂时最大力': { order: 10, cover: true },
      '测量参数|断裂时标距长度': { order: 11, cover: true },
      '计算参数|抗张强度': { order: 12, cover: false },
      '计算参数|抗张强度中间值': { order: 13, cover: false },
      '计算参数|断裂伸长率': { order: 14, cover: false },
      '计算参数|断裂伸长率中间值': { order: 15, cover: false }
    },
    '非金属护套老化前机械性能': {
      '标称值|护套抗张强度最小值（老化前）': { order: 1, cover: false },
      '标称值|护套断裂伸长率下限（老化前）': { order: 2, cover: false },
      '测量参数|试片原始标距': { order: 3, cover: true },
      '预设值|拉伸速度': { order: 4, cover: false },
      '预设值|预处理温度': { order: 5, cover: false },
      '测量参数|试片宽度': { order: 6, cover: true },
      '测量参数|试样厚度测量值': { order: 7, cover: true },
      '计算参数|试样最小厚度': { order: 8, cover: false },
      '计算参数|试片截面积': { order: 9, cover: false },
      '测量参数|断裂时最大力': { order: 10, cover: true },
      '测量参数|断裂时标距长度': { order: 11, cover: true },
      '计算参数|抗张强度': { order: 12, cover: false },
      '计算参数|抗张强度中间值': { order: 13, cover: false },
      '计算参数|断裂伸长率': { order: 14, cover: false },
      '计算参数|断裂伸长率中间值': { order: 15, cover: false }
    },
    'XLPE绝缘的热延伸试验': {
      '标称值|负荷下最大伸长率': { order: 1, cover: false },
      '标称值|冷却后最大永久伸长率': { order: 2, cover: false },
      '预设值|烘箱温度': { order: 3, cover: false },
      '预设值|预热时间': { order: 4, cover: false },
      '预设值|施加负荷时间': { order: 5, cover: false },
      '预设值|冷却时间': { order: 6, cover: false },
      '测量参数|施加负荷前标距': { order: 7, cover: true },
      '测量参数|试片宽度': { order: 8, cover: true },
      '测量参数|试片厚度测量值': { order: 9, cover: true },
      '计算参数|试片厚度最小值': { order: 10, cover: false },
      '计算参数|试片截面积': { order: 11, cover: false },
      '预设值|负荷应力': { order: 12, cover: false },
      '计算参数|试验负载': { order: 13, cover: false },
      '测量参数|施加负荷15min后标距': { order: 14, cover: true },
      '计算参数|负荷下伸长率': { order: 15, cover: false },
      '计算参数|负荷下伸长率平均值': { order: 16, cover: false },
      '测量参数|冷却后标距': { order: 17, cover: true },
      '计算参数|冷却后永久伸长率': { order: 18, cover: false },
      '计算参数|冷却后永久伸长率平均值': { order: 19, cover: false }
    },
    'XLPE绝缘的收缩试验': {
      '标称值|最大允许收缩率上限': { order: 1, cover: false },
      '预设值|标志间长': { order: 2, cover: false },
      '预设值|处理温度': { order: 3, cover: false },
      '预设值|处理时间': { order: 4, cover: false },
      '测量参数|处理后标志间长': { order: 5, cover: true },
      '计算参数|绝缘收缩率': { order: 6, cover: true }
    },
    /* 非金属护套：标称值置顶，其余沿用 YJV22 护套子项的依赖顺序 */
    '结构尺寸检查— 非金属护套': {
      '标称值|外护套标称厚度': { order: 1, cover: false },
      '测量参数|金属屏蔽层金属带包裹方式': { order: 2, cover: true },
      '测量参数|金属带根数': { order: 3, cover: true },
      '预设值|导体假设直径': { order: 4, cover: false },
      '预设值|线缆成缆系数': { order: 5, cover: false },
      '预设值|屏蔽总厚度': { order: 6, cover: false },
      '计算参数|金属屏蔽标称截面积': { order: 7, cover: false },
      '预设值|金属屏蔽层直径增量': { order: 8, cover: false },
      '预设值|绝缘标称厚度': { order: 9, cover: false },
      '计算参数|绝缘线芯假设直径': { order: 10, cover: false },
      '计算参数|缆芯假设直径': { order: 11, cover: false },
      '预设值|内衬层厚度系数': { order: 12, cover: false },
      '计算参数|内衬层假设直径': { order: 13, cover: false },
      '计算参数|挤包外护套前假设直径': { order: 14, cover: false },
      '测量参数|外护套各测量点厚度': { order: 15, cover: true },
      '计算参数|外护套厚度最小值': { order: 16, cover: false }
    },
    /* 非金属护套&钢带铠装：标称值置顶，按子项分组，组内沿用线上的依赖顺序 */
    '结构尺寸检查— 非金属护套&钢带铠装': {
      '标称值|钢带铠装标称厚度': { order: 1, cover: false },
      '标称值|钢带铠装最大允许间隙率': { order: 2, cover: false },
      '标称值|外护套标称厚度': { order: 3, cover: false },
      '测量参数|钢带实测厚度': { order: 4, cover: true },
      '计算参数|钢带平均厚度': { order: 5, cover: false },
      '测量参数|铠装宽度': { order: 6, cover: true },
      '测量参数|钢带间隙宽度 1': { order: 7, cover: true },
      '测量参数|钢带间隙宽度 2': { order: 8, cover: true },
      '测量参数|钢带间隙宽度 3': { order: 9, cover: true },
      '测量参数|钢带间隙宽度 4': { order: 10, cover: true },
      '测量参数|钢带间隙宽度 5': { order: 11, cover: true },
      '计算参数|间隙率 1': { order: 12, cover: false },
      '计算参数|间隙率 2': { order: 13, cover: false },
      '计算参数|间隙率 3': { order: 14, cover: false },
      '计算参数|间隙率 4': { order: 15, cover: false },
      '计算参数|间隙率 5': { order: 16, cover: false },
      '计算参数|间隙率平均值': { order: 17, cover: false },
      '测量参数|金属屏蔽层金属带包裹方式': { order: 18, cover: true },
      '测量参数|金属带根数': { order: 19, cover: true },
      '预设值|导体假设直径': { order: 20, cover: false },
      '预设值|线缆成缆系数': { order: 21, cover: false },
      '预设值|屏蔽总厚度': { order: 22, cover: false },
      '计算参数|金属屏蔽标称截面积': { order: 23, cover: false },
      '预设值|金属屏蔽层直径增量': { order: 24, cover: false },
      '预设值|绝缘标称厚度': { order: 25, cover: false },
      '计算参数|绝缘线芯假设直径': { order: 26, cover: false },
      '计算参数|缆芯假设直径': { order: 27, cover: false },
      '预设值|内衬层厚度系数': { order: 28, cover: false },
      '计算参数|内衬层假设直径': { order: 29, cover: false },
      '计算参数|隔离套标称厚度': { order: 30, cover: false },
      '计算参数|隔离套假设直径': { order: 31, cover: false },
      '计算参数|包带垫层假设直径': { order: 32, cover: false },
      '预设值|附加垫层直径增量': { order: 33, cover: false },
      '计算参数|铠装前综合假设直径': { order: 34, cover: false },
      '计算参数|铠装后假设直径': { order: 35, cover: false },
      '计算参数|挤包外护套前假设直径': { order: 36, cover: false },
      '测量参数|外护套各测量点厚度': { order: 37, cover: true },
      '计算参数|外护套厚度最小值': { order: 38, cover: false }
    }
  };
  /* ── 计算顺序：标称值置顶；同类参数跟随各自 Tab 的顺序；被依赖的参数排在前面 ── */
  var COLLECT_RANK = { '标称值': 0, '预设值': 1, '测量参数': 2, '计算参数': 3 };
  var COLLECT_KIND = { '预设值': '预设值', '控制参数': '预设值', preset: '预设值', '实测值': '测量参数', '测量参数': '测量参数', measured: '测量参数',
    '计算值': '计算参数', '计算参数': '计算参数', computed: '计算参数', '标称值': '标称值', nominal: '标称值' };
  var COLLECT_SUBS = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };
  function collectSym(s) {
    return String(s || '').replace(/[₀-₉]/g, function (c) { return COLLECT_SUBS[c]; }).replace(/[_,\s]/g, '');
  }
  function collectTest(s) { return nameKey(s).replace(/[—–-]/g, '-'); }
  function presetRank(c) { var n = parseFloat(c && c.sort); return isNaN(n) ? Infinity : n; }

  /** 返回 { key: [依赖的 key] }，只算本试验项内的依赖 */
  function collectDeps(rows, st) {
    var self = collectTest(st.name), cache = {};
    function bare(s) { return nameKey(s).replace(/\([^()]*\)$/, ''); }
    function byLabel(lbl, kind) {
      var k = nameKey(lbl);
      if (!k || /规格/.test(kind || '') || kind === 'spec') return null;
      var want = COLLECT_KIND[kind];
      var pool = want ? rows.filter(function (r) { return r.type === want; }) : rows;
      var hit = pool.filter(function (r) { return nameKey(r.name) === k || nameKey(r.name + r.symbol + unitParen(r.unit)) === k || nameKey(r.name + unitParen(r.unit)) === k; })[0];
      if (hit) return hit;
      var b = bare(lbl), best = null;
      pool.forEach(function (r) {
        var n = nameKey(r.name);
        if (!n || b.indexOf(n) !== 0) return;
        var rest = b.slice(n.length);
        if (rest && rest !== nameKey(r.symbol) && /[\u4e00-\u9fa5(]/.test(rest)) return;
        if (rest && /^\d/.test(rest) && rest !== nameKey(r.symbol)) return;
        if (!best || n.length > nameKey(best.name).length) best = r;
      });
      return best || (want ? byLabel(lbl, '') : null);
    }
    function bySym(sym) {
      var k = collectSym(sym);
      return rows.filter(function (r) { return r.symbol && r.type !== '标称值' && collectSym(r.symbol) === k; })[0] || null;
    }
    var tokens = [];
    rows.forEach(function (r) {
      if (r.name) tokens.push({ s: String(r.name), r: r });
      if (r.symbol && r.type !== '标称值') tokens.push({ s: String(r.symbol), r: r });
    });
    tokens.sort(function (a, b) { return b.s.length - a.s.length; });
    function scan(src, add) {
      var s = String(src || ''), i = 0;
      var eq = s.search(/[=＝]/);
      if (eq >= 0) s = s.slice(eq + 1);
      while (i < s.length) {
        var hit = null;
        for (var t = 0; t < tokens.length; t++) {
          var w = tokens[t].s;
          if (s.substr(i, w.length) !== w) continue;
          if (/[A-Za-z0-9_]$/.test(w) && /[A-Za-z0-9_]/.test(s.charAt(i + w.length))) continue;
          if (/^[A-Za-z_]/.test(w) && i > 0 && /[A-Za-z_]/.test(s.charAt(i - 1))) continue;
          hit = tokens[t]; break;
        }
        if (!hit) { i++; continue; }
        add(hit.r);
        i += hit.s.length;
        var unit = /^\([^()]*\)/.exec(s.slice(i));
        if (unit) i += unit[0].length;
      }
    }
    var out = {};
    rows.forEach(function (r) {
      var deps = out[r.key] = [];
      function add(d) { if (d && d !== r && deps.indexOf(d.key) < 0) deps.push(d.key); }
      function ref(test, kind, lbl) {
        if (test && collectTest(test) !== self && (U.testList() || []).some(function (n) { return collectTest(n) === collectTest(test); })) return;
        add(byLabel(lbl, kind));
      }
      function formula(h) {
        if (!h) return;
        var f = String(h.formula || ''), fr = h.formulaRef || null, tag = /^\[(F-\d+)\s*v(\d+)\]/i.exec(f);
        var fid = (fr && fr.formulaId) || (tag && tag[1]);
        var maps = [(fr && fr.mapping) || null, h.mapping || null], item = null;
        if (fid && global.FormulaStore) {
          if (!(fid in cache)) { try { cache[fid] = FormulaStore.get(fid); } catch (e) { cache[fid] = null; } }
          item = cache[fid];
          var live = item && (item.refs || []).filter(function (x) { return x.targetName === r.name && collectTest(x.testItemName) === self; })[0];
          if (live) maps.push(live.mapping);
        }
        var map = maps.filter(function (m) { return m && Object.keys(m).length; })[0];
        if (map) {
          Object.keys(map).forEach(function (k) {
            var m = map[k];
            if (m && m.targetName && m.status !== '常量' && m.targetKind !== '常量') ref(m.targetTest, m.targetKind, m.targetName);
          });
          return;
        }
        if (fid) {
          var ver = item && FormulaStore.getVer(item.formula, (fr && fr.version) || (tag && Number(tag[2])));
          ((ver && ver.symbols) || []).forEach(function (sy) {
            if (sy.kind === '常量') return;
            add(bySym(sy.key) || byLabel(sy.meaning, sy.defaultType));
          });
          return;
        }
        scan(f, add);
      }
      var p = r.src;
      if (r.type === '计算参数') {
        if (p.calcType === '算术表达式型') formula(p.expr);
        else if (p.stat) {
          var srcs = p.stat.sources && p.stat.sources.length ? p.stat.sources : String(p.stat.source || '').split('、');
          srcs.forEach(function (s) { add(byLabel(s, '')); });
        }
      } else if (r.type === '预设值' && p.mappingOn) {
        if (p.mappingType === '条件映射') {
          (p.rules || []).forEach(function (ru) {
            (ru.ifs || []).forEach(function (c) { ref(c.test, c.kind, c.varName); });
            if (ru.thenMode === '公式计算') formula(ru);
          });
        } else {
          ['preset', 'measured', 'computed'].forEach(function (k) {
            var v = (p.vars || {})[k];
            ((v && v.params) || []).forEach(function (l) { ref(v.test, k, l); });
          });
          /* 硬编码依赖：屏蔽总厚度 < 0.15 mm 时直径增量取 0（见 cable-test-engine.js） */
          var cv = (p.vars || {}).computed, src = cv && (cv.params || [])[0];
          if (src && (r.symbol === 'Δd_S' || (/直径(的)?增(量|加值)/.test(r.name) && /屏蔽|同心导体/.test(r.name)) ||
              /(金属屏蔽|同心导体).*截面积/.test(src))) {
            add(bySym('t_s_total') || rows.filter(function (x) { return /屏蔽(层)?总厚度/.test(x.name); })[0]);
          }
        }
      }
    });
    return out;
  }
  /** 稳定拓扑排序：依赖排在后面的，把依赖提到当前参数之前 */
  function topoCollect(list, deps) {
    var byKey = {}, done = {}, busy = {}, out = [];
    list.forEach(function (r) { byKey[r.key] = r; });
    function visit(r) {
      if (done[r.key] || busy[r.key]) return;
      busy[r.key] = true;
      (deps[r.key] || []).map(function (k) { return byKey[k]; }).filter(Boolean)
        .sort(function (a, b) { return list.indexOf(a) - list.indexOf(b); }).forEach(visit);
      done[r.key] = true;
      out.push(r);
    }
    list.forEach(visit);
    return out;
  }
  function autoOrderCollect(rows, deps, seed) {
    function rank(a, b) { return COLLECT_RANK[a.type] - COLLECT_RANK[b.type] || a.idx - b.idx; }
    var base = rows.slice().sort(rank);
    if (seed) {
      var known = base.filter(function (r) { return seed[r.key]; }).sort(function (a, b) { return seed[a.key].order - seed[b.key].order || rank(a, b); });
      base.filter(function (r) { return !seed[r.key]; }).forEach(function (r) { insertCollect(known, r, deps); });
      base = known;
    }
    /* 同类参数占用的位置不变，位置内按各自 Tab 的顺序填 */
    var queues = {};
    base.slice().sort(rank).forEach(function (r) { (queues[r.type] = queues[r.type] || []).push(r); });
    base = base.map(function (r) { return queues[r.type].shift(); });
    var noms = base.filter(function (r) { return r.type === '标称值'; });
    return noms.concat(topoCollect(base.filter(function (r) { return r.type !== '标称值'; }), deps));
  }
  /** 新参数插到同类最后一个参数之后，且在其依赖之后、依赖它的参数之前 */
  function insertCollect(list, r, deps) {
    var at = -1;
    list.forEach(function (x, i) { if (x.type === r.type) at = i + 1; });
    if (at < 0) {
      at = 0;
      list.forEach(function (x, i) { if (COLLECT_RANK[x.type] < COLLECT_RANK[r.type]) at = i + 1; });
    }
    if (r.type !== '标称值') {
      var first = -1;
      list.forEach(function (x, i) { if (first < 0 && (deps[x.key] || []).indexOf(r.key) >= 0) first = i; });
      if (first >= 0 && first < at) at = first;
      list.forEach(function (x, i) { if ((deps[r.key] || []).indexOf(x.key) >= 0 && i >= at) at = i + 1; });
    }
    list.splice(at, 0, r);
  }
  function collectRows() {
    var st = TID.state, cfg = st.collectCfg || (st.collectCfg = {}), rows = [], seen = {};
    var seed = SEED_COLLECT[st.name] || null;
    if (global.TIDM && TIDM.groups) { TIDM.groups('m'); TIDM.groups('c'); }   // 统一视图：先把两个子 Tab 的参数装载出来
    function mk(type, p, code, bind, coverDef) {
      var key = type + '|' + p.name;
      if (!p.name || seen[key]) return;
      seen[key] = 1;
      var hit = cfg[key] || (cfg[key] = {}), s = seed && seed[key];
      if (hit.cover == null && s && s.cover != null) hit.cover = s.cover;
      rows.push({ type: type, name: p.name, code: code || '—', bind: bind || '—', unit: p.unit || '', symbol: p.symbol || '',
        order: hit.order, cover: hit.cover != null ? hit.cover : coverDef, key: key, src: p, idx: rows.length });
    }
    nomGroups().forEach(function (g) { (g.items || []).forEach(function (it) { mk('标称值', it, it.symbol || (st.code || 'bcz') + '_' + String(it.name || '').slice(0, 4), '', false); }); });
    (st.controls || []).map(function (c, i) { return { c: c, i: i }; })
      .sort(function (a, b) { return (presetRank(a.c) - presetRank(b.c)) || a.i - b.i; })
      .forEach(function (x) { mk('预设值', x.c, x.c.code, '', false); });
    (st.measures || []).forEach(function (g) { (g.params || []).forEach(function (p) { mk('测量参数', p, p.code, '', p.type !== '文字'); }); });
    (st.calcs || []).forEach(function (g) { (g.params || []).forEach(function (p) { mk('计算参数', p, p.code, p.bind, false); }); });
    var deps = collectDeps(rows, st), ordered;
    if (cfg._manual) {
      ordered = rows.filter(function (r) { return r.order != null; }).sort(function (a, b) { return a.order - b.order || a.idx - b.idx; });
      var fresh = rows.filter(function (r) { return r.order == null; });
      fresh.forEach(function (r) { insertCollect(ordered, r, deps); });
      if (fresh.length) ordered.forEach(function (r, i) { r.order = i + 1; });
    } else {
      ordered = autoOrderCollect(rows, deps, seed);
      ordered.forEach(function (r, i) { r.order = i + 1; });
    }
    ordered.forEach(function (r) { cfg[r.key].order = r.order; });
    return ordered;
  }
  var C = { page: 1, q: { type: '', name: '', code: '', symbol: '', cover: '' } };
  function renderCollect() {
    var all = collectRows();
    var rows = all.filter(function (r) {
      return (!C.q.type || r.type === C.q.type) && (!C.q.name || r.name.indexOf(C.q.name) >= 0) &&
        (!C.q.code || String(r.code).indexOf(C.q.code) >= 0) && (!C.q.symbol || String(r.bind).indexOf(C.q.symbol) >= 0) &&
        (!C.q.cover || (C.q.cover === '开启') === r.cover);
    });
    var per = 10, total = Math.max(1, Math.ceil(rows.length / per));
    if (C.page > total) C.page = total;
    var page = rows.slice((C.page - 1) * per, C.page * per);
    $('tidBody').innerHTML =
      '<div style="font-size:14px;font-weight:600;color:#1e293b;margin-bottom:8px">采集配置</div>' +
      '<p class="nv-desc"><b>计算顺序：</b>请在该页面对应试验项内试验参数的计算顺序，LIMS系统试验检测页面在完成计算值上传或者输入后按该页面配置顺序进行其他预设值/计算值/标称值的计算。默认标称值排在最前，同类参数跟随各自页签内的顺序，被依赖的参数排在前面。<br>' +
      '<b>是否覆盖LIMS参数：</b>请在该页面进行LIMS系统跟数据采集系统直连模式下，数采系统回传给LIMS系统试验数据时的参数配置。如果开启覆盖，则数采回传的试验参数将覆盖LIMS系统内该参数原有配置值。如果不开启覆盖，则该值不会被数采回传数据覆盖。</p>' +
      '<div class="pm-bar nv-filt">' +
      '<label>类型：</label><select id="cqT"><option value="">请选择</option>' + ['预设值', '测量参数', '计算参数', '标称值'].map(function (t) { return '<option' + (t === C.q.type ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select>' +
      '<label>参数名称：</label><input id="cqN" value="' + esc(C.q.name) + '" placeholder="请输入" />' +
      '<label>参数编码：</label><input id="cqC" value="' + esc(C.q.code) + '" placeholder="请输入" />' +
      '<label>符号：</label><input id="cqS" value="' + esc(C.q.symbol) + '" placeholder="请输入" />' +
      '<label>是否覆盖：</label><select id="cqV"><option value="">请选择</option><option' + (C.q.cover === '开启' ? ' selected' : '') + '>开启</option><option' + (C.q.cover === '关闭' ? ' selected' : '') + '>关闭</option></select>' +
      '<button class="btn-save" onclick="TIDC.query()">查 询</button><button class="btn-outline" onclick="TIDC.reset()">重 置</button></div>' +
      '<table class="data-table"><thead><tr><th>序号</th><th>类型</th><th>参数名称</th><th>参数编码</th><th>绑定层级</th><th>符号</th><th>单位</th><th>计算顺序</th><th>是否覆盖LIMS参数</th><th>操作</th></tr></thead><tbody>' +
      (page.length ? page.map(function (r, i) {
        return '<tr><td>' + ((C.page - 1) * per + i + 1) + '</td><td>' + esc(r.type) + '</td><td>' + esc(r.name) + '</td><td>' + esc(r.code) + '</td>' +
          '<td>' + esc(r.bind) + '</td><td>' + esc(r.symbol) + '</td><td>' + esc(r.unit) + '</td>' +
          '<td><input type="text" class="nv-ord" value="' + r.order + '" oninput="TIDC.setOrder(\'' + esc(r.key) + '\',this.value)" /></td>' +
          '<td><label class="toggle"><input type="checkbox" ' + (r.cover ? 'checked' : '') + ' onchange="TIDC.setCover(\'' + esc(r.key) + '\',this.checked)" /><span class="toggle-slider"></span></label></td>' +
          '<td><a class="link" onclick="TIDC.sortDlg(\'' + esc(r.key) + '\')"><i class="fa fa-pencil"></i> 排序</a></td></tr>';
      }).join('') : '<tr><td colspan="10"><div class="empty-table"><i class="fa fa-inbox"></i>暂无数据</div></td></tr>') +
      '</tbody></table>' +
      '<div class="pager tid-pager"><span>共' + rows.length + '条</span><span class="pg" onclick="TIDC.page(-1)">‹</span>' +
      Array.apply(null, Array(total)).map(function (_, i) { return '<span class="pg' + (C.page === i + 1 ? ' active' : '') + '" onclick="TIDC.goto(' + (i + 1) + ')">' + (i + 1) + '</span>'; }).join('') +
      '<span class="pg" onclick="TIDC.page(1)">›</span>' +
      '<select class="tid-page-size" aria-label="每页条数"><option>10条/页</option><option>20条/页</option><option>30条/页</option><option>50条/页</option></select></div>';
  }
  /* 下游页面读取「是否覆盖LIMS参数」，口径与采集配置 Tab 一致 */
  C.coverOf = function (st, type, name, def) {
    var k = type + '|' + name, hit = (st.collectCfg || {})[k], seed = (SEED_COLLECT[st.name] || {})[k];
    if (hit && hit.cover != null) return !!hit.cover;
    return seed && seed.cover != null ? !!seed.cover : def;
  };
  C.query = function () { C.q = { type: $('cqT').value, name: $('cqN').value.trim(), code: $('cqC').value.trim(), symbol: $('cqS').value.trim(), cover: $('cqV').value }; C.page = 1; renderCollect(); };
  C.reset = function () { C.q = { type: '', name: '', code: '', symbol: '', cover: '' }; C.page = 1; renderCollect(); };
  C.page = function (d) { C.page += d; renderCollect(); };
  C.goto = function (n) { C.page = n; renderCollect(); };
  C.rows = collectRows;
  C.setOrder = function (k, v) { cfg(k).order = parseInt(v, 10) || 1; TID.state.collectCfg._manual = true; };
  C.setCover = function (k, v) { cfg(k).cover = v; };
  function cfg(k) { var st = TID.state; return (st.collectCfg || (st.collectCfg = {}))[k] || (st.collectCfg[k] = {}); }
  C.sortDlg = function (k) {
    var rows = collectRows(), cur = 0;
    rows.forEach(function (r, i) { if (r.key === k) cur = i; });
    var inner = '<div class="pm-grid pm-form"><div class="pm-fi">' +
      '<span class="pm-lab">目标序号：</span><span class="pm-ctl"><input type="text" id="csN" value="' + (cur + 1) + '" /></span></div></div>' +
      '<p class="nv-desc">调整计算顺序：运算引擎按序号升序依次解析预设值映射、计算公式与判定规则，被依赖的参数必须排在前面。</p>';
    U.modalShell('调整计算顺序', inner, 'TIDC.sortOk(\'' + k + '\')', '确 定', 0);
  };
  C.sortOk = function (k) {
    var n = Math.max(1, parseInt($('csN').value, 10) || 1), rows = collectRows();
    var hit = null; rows.forEach(function (r) { if (r.key === k) hit = r; });
    if (!hit) { U.host().innerHTML = ''; renderCollect(); return false; }
    rows.splice(rows.indexOf(hit), 1);
    rows.splice(Math.min(n - 1, rows.length), 0, hit);
    rows.forEach(function (r, i) { cfg(r.key).order = i + 1; });
    TID.state.collectCfg._manual = true;
    U.host().innerHTML = '';
    renderCollect();
    return true;
  };

  /* ══════════════ 通用：公式编辑器（供标称值复用） ══════════════ */
  TIDM.editFormula = function (expr, done) {
    var e = clone(expr);
    function render() {
      var inner = '<div class="pm-grid pm-form pm-form-wide-lab">' +
        '<div class="pm-fi"><span class="pm-lab">绑定：</span><span class="pm-ctl"><span class="tid-radios">' +
        [['计算参数层级', '绑定计算参数层级'], ['实测值测量次数', '绑定实测值测量次数']].map(function (pair) {
          var cur = (e.binding && String(e.binding).indexOf('实测') >= 0) ? '实测值测量次数' : '计算参数层级';
          if (!e.binding) e.binding = '计算参数层级';
          return '<label><input type="radio" name="efB" value="' + pair[0] + '"' + (cur === pair[0] ? ' checked' : '') + ' onchange="TIDN._ef(\'binding\',this.value)" />' + pair[1] + '</label>';
        }).join('') + '</span></span></div>' +
        '<div class="pm-fi"><span class="pm-lab">计算公式：</span><span class="pm-ctl"><div class="ms-fbox">' +
        '<input type="text" id="efF" value="' + esc(e.formula) + '" placeholder="请输入计算公式" disabled />' +
        '<button class="btn-outline" onclick="TIDN._efBack()">退 回</button><button class="btn-outline" onclick="TIDN._efClear()">清 除</button></div></span></div>' +
        '<div class="pm-fi"><span class="pm-lab">请选择试验：</span><span class="pm-ctl"><select onchange="TIDN._efT(this.value)"><option value="">请选择</option>' +
        U.testList().map(function (t) { return '<option' + (t === (TID.state.name) ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></span></div>' +
        '<div class="pm-fi"><span class="pm-lab">请选择参数：</span><span class="pm-ctl"><div class="ms-frow">' +
        '<select id="efP"><option value="">请选择参数</option>' + paramNames('实测值').concat(paramNames('计算值')).map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('') +
        '</select><button class="btn-outline" onclick="TIDN._efIns(\'#efP\')">插 入</button></div></span></div>' +
        '<div class="pm-fi"><span class="pm-lab">插入数值：</span><span class="pm-ctl"><div class="ms-frow"><input id="efN" placeholder="请输入" /><button class="btn-outline" onclick="TIDN._efIns(\'#efN\')">插 入</button></div></span></div>' +
        '<div class="pm-fi"><span class="pm-lab">规格参数：</span><span class="pm-ctl"><div class="ms-frow"><select id="efS"><option value="">请选择规格参数</option>' +
        U.specList().map(function (s) { return '<option>' + esc(s.name) + '</option>'; }).join('') + '</select><button class="btn-outline" onclick="TIDN._efIns(\'#efS\')">插 入</button></div></span></div>' +
        '<div class="pm-fi"><span class="pm-lab">数学常数：</span><span class="pm-ctl"><span class="ms-ops">' +
        ['e', 'π'].map(function (k) { return '<button onclick="TIDN._efRaw(\'' + k + '\')">' + k + '</button>'; }).join('') + '</span></span></div>' +
        '<div class="pm-fi"><span class="pm-lab">插入次方：</span><span class="pm-ctl"><div class="ms-frow"><input id="efE" placeholder="请输入" /><button class="btn-outline" onclick="TIDN._efExp()">插 入</button></div></span></div>' +
        '<div class="pm-fi"><span class="pm-lab">运算符快捷按钮：</span><span class="pm-ctl"><span class="ms-ops">' +
        ['+', '-', '*', '/', '(', ')', '^', '.', '√', 'ln', 'lg', '%'].map(function (k) {
          return '<button onclick="TIDN._efRaw(\'' + k + '\')">' + k + '</button>'; }).join('') + '</span></span></div></div>';
      U.modalShell('编辑计算公式', inner, 'TIDN._efOk()', '确 定', 1);
    }
    N._ef = function (k, v) { e[k] = v; render(); };
    N._efT = function () {};
    N._efIns = function (sel) { var x = $(sel.slice(1)); if (x && x.value) e.formula = (e.formula || '') + x.value; paint(); };
    N._efRaw = function (k) { e.formula = (e.formula || '') + k; paint(); };
    N._efExp = function () { var x = $('efE'); if (x && x.value.trim()) { e.formula = (e.formula || '') + '^(' + x.value.trim() + ')'; paint(); } };
    N._efBack = function () { e.formula = String(e.formula || '').slice(0, -1); paint(); };
    N._efClear = function () { e.formula = ''; paint(); };
    N._efOk = function () {
      if (!e.formula) { U.toast('计算公式不能为空'); return; }
      if (U.dismissTop) U.dismissTop(); else { var h = U.host(); if (h.lastElementChild) h.removeChild(h.lastElementChild); }
      done(e);
    };
    function paint() { var f2 = $('efF'); if (f2) f2.value = e.formula; }
    render();
  };

  /* ══════════════ 接管抽屉 Tab ══════════════ */
  var RENDERERS = { nominal: renderNom, judge: renderJudge, collect: renderCollect };
  var _switch = TID.switchTab;
  TID.switchTab = function (t) {
    _switch.call(TID, t);
    if (RENDERERS[t]) RENDERERS[t]();
  };
  var _open = TID.open;
  TID.open = function (i) { _open.call(TID, i); N.rail = 0; J.rail = 0; C.page = 1; };
  global.TIDN = N; global.TIDJ = J; global.TIDC = C; global.TIDNU = TIDN_UTIL;
  N.SEED_N = SEED_N;
  N.SEED_J = SEED_J;
  N.SEED_COLLECT = SEED_COLLECT;
})(typeof window !== 'undefined' ? window : globalThis);
