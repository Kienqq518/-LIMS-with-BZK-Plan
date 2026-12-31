/**
 * 公式库数据层（localStorage 种子）
 * 遵循 AGENTS.md：修改种子结构/内容时必须同步升级 STORAGE_KEY 版本号。
 *
 * 规则：
 *   - 两层解耦：公式库存标准资产（formula + versions + symbols），引用侧存样品/试验项映射（refs）
 *   - H3：改表达式或增删符号时，已被引用 → 3 选 1；未被引用 → 2 选 1
 *   - H4：已被引用的公式既不可删除，也不可停用（必须先解除全部引用）
 */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'lims_formula_library_v13';
  var LEGACY_KEYS = [
    'lims_formula_library_v12',
    'lims_formula_library_v11',
    'lims_formula_library_v10',
    'lims_formula_library_v9',
    'lims_formula_library_v8',
    'lims_formula_library_v6',
    'lims_formula_library_v5',
    'lims_formula_library_v4',
    'lims_formula_library_v3',
    'lims_formula_library_v2',
    'lims_formula_library_v1'
  ];
  /* 脏引用特征：试验名破折号两侧空格、计算参数改名残留「线芯假设直径」等 */
  var DIRTY_TARGET_NAMES = {
    '线芯假设直径': '绝缘线芯假设直径'
  };

  var SAMPLE_CATS = [
    { id: 'dlwz', name: '电力物资类' },
    { id: 'aqgqj', name: '安全工器具类' },
    { id: 'hjjc', name: '环境检测' },
    { id: 'gcjc', name: '工程检测' },
    { id: 'ncpjc', name: '农产品检测' }
  ];
  var SAMPLE_CAT_IDS = SAMPLE_CATS.map(function (c) { return c.id; });

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function nowStr() {
    var d = new Date();
    function p(n) { return n < 10 ? '0' + n : '' + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function normSampleCat(cat) {
    return SAMPLE_CAT_IDS.indexOf(cat) >= 0 ? cat : 'dlwz';
  }

  var SEED = {
    seq: 14,
    formulas: [
      {
        id: 'F-001',
        name: '绝缘偏心率',
        standardNo: 'GB/T 3048.4-2007',
        clause: '§5.2',
        note: '电力电缆绝缘厚度偏心率标准计算式',
        status: '启用',
        currentVersion: 1,
        createdBy: '张工',
        createdAt: '2026-12-08 10:20',
        updatedAt: '2026-12-08 10:20',
        versions: [
          {
            version: 1,
            sourceMode: 'text',
            sourceText: 'e = (t_max - t_min) / t_max × 100%',
            sourceImage: '',
            normalExpr: '({绝缘厚度最大值|t_max} - {绝缘厚度最小值|t_min}) / {绝缘厚度最大值|t_max} * 100',
            humanExpr: 'e = (t_max − t_min) / t_max × 100%',
            uncertain: false,
            uncertainNote: '',
            createdAt: '2026-12-08 10:20',
            symbols: [
              { key: 't_max', kind: '参数变量', meaning: '绝缘厚度最大值', unit: 'mm', defaultType: '计算值', constValue: '', bindLevel: '', confirmed: true },
              { key: 't_min', kind: '参数变量', meaning: '绝缘厚度最小值', unit: 'mm', defaultType: '计算值', constValue: '', bindLevel: '', confirmed: true },
              { key: '100', kind: '数值', meaning: '百分比换算系数', unit: '%', defaultType: '常量', constValue: '100', bindLevel: '', confirmed: true }
            ]
          }
        ]
      },
      {
        id: 'F-002',
        name: '导体 20℃ 直流电阻换算',
        standardNo: 'GB/T 3956-2008',
        clause: '§5.1',
        note: '将实测温度下的导体直流电阻换算至 20℃ 标准温度',
        status: '启用',
        currentVersion: 1,
        createdBy: '李工',
        createdAt: '2026-12-08 14:15',
        updatedAt: '2026-12-08 14:15',
        versions: [
          {
            version: 1,
            sourceMode: 'text',
            sourceText: 'R_20 = R_t * (1000 / L) * (1 / (1 + α_20 * (T - 20)))',
            sourceImage: '',
            normalExpr: '{实测直流电阻|R_t} * (1000 / {试样长度|L}) / (1 + {20℃温度系数|α_20} * ({试验温度|T} - 20))',
            humanExpr: 'R₂₀ = Rₜ × (1000 / L) / [1 + α₂₀ × (T − 20)]',
            uncertain: false,
            uncertainNote: '',
            createdAt: '2026-12-08 14:15',
            symbols: [
              { key: 'R_t', kind: '参数变量', meaning: '实测直流电阻', unit: 'Ω', defaultType: '实测值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'L', kind: '参数变量', meaning: '试样长度', unit: 'm', defaultType: '实测值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'α_20', kind: '参数变量', meaning: '20℃温度系数', unit: '1/℃', defaultType: '预设值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'T', kind: '参数变量', meaning: '试验温度', unit: '℃', defaultType: '实测值', constValue: '', bindLevel: '', confirmed: true }
            ]
          }
        ]
      },
      {
        id: 'F-003',
        name: '浸渍法试样密度（公式2）',
        standardNo: 'GB/T 1033.1-2008',
        clause: '§5.1.5 式(2)',
        note: '试样密度大于浸渍液密度：空气中质量与浸渍表观质量直接测定',
        status: '启用',
        currentVersion: 1,
        createdBy: '王工',
        createdAt: '2026-12-09 09:30',
        updatedAt: '2026-12-18 13:00',
        versions: [
          {
            version: 1,
            sourceMode: 'text',
            sourceText: 'ρ_s = (m_S,A × ρ_IL) / (m_S,A − m_S,IL)',
            sourceImage: '',
            normalExpr: '({试样空气中质量|m_S,A} * {浸渍液密度|ρ_IL}) / ({试样空气中质量|m_S,A} - {试样浸渍液中表观质量|m_S,IL})',
            humanExpr: 'ρ_s = (m_S,A × ρ_IL) / (m_S,A − m_S,IL)',
            uncertain: false,
            uncertainNote: '',
            createdAt: '2026-12-18 13:00',
            symbols: [
              { key: 'm_S,A', kind: '下标变量', meaning: '试样空气中质量', unit: 'g', defaultType: '实测值', constValue: '', bindLevel: '试样', confirmed: true },
              { key: 'ρ_IL', kind: '参数变量', meaning: '浸渍液密度', unit: 'g/cm³', defaultType: '预设值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'm_S,IL', kind: '下标变量', meaning: '试样浸渍液中表观质量', unit: 'g', defaultType: '实测值', constValue: '', bindLevel: '试样', confirmed: true }
            ]
          }
        ]
      },
      {
        id: 'F-004',
        name: '铜带搭盖率',
        standardNo: 'GB/T 12706.2-2020',
        clause: '§16.10 / 附录 C',
        note: '绕包搭盖率：选 5 个连续节距各测 1 次，取最小值作为测试结果',
        sampleCat: 'dlwz',
        status: '启用',
        currentVersion: 1,
        createdBy: '张工',
        createdAt: '2026-12-10 11:00',
        updatedAt: '2026-12-16 12:00',
        versions: [
          {
            version: 1,
            sourceMode: 'text',
            sourceText: 'K = (b_ov / b_w) × 100%',
            sourceImage: '',
            normalExpr: '({搭盖宽度|b_ov} / {铜带宽度|b_w}) * 100',
            humanExpr: 'K = (b_ov / b_w) × 100%',
            uncertain: false,
            uncertainNote: '',
            createdAt: '2026-12-10 11:00',
            symbols: [
              { key: 'b_ov', kind: '参数变量', meaning: '搭盖宽度', unit: 'mm', defaultType: '实测值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'b_w', kind: '参数变量', meaning: '铜带宽度', unit: 'mm', defaultType: '实测值', constValue: '', bindLevel: '', confirmed: true }
            ]
          }
        ]
      },
      {
        id: 'F-005',
        name: '抗张强度计算',
        standardNo: 'GB/T 2951.11-2008',
        clause: '§9.1.7',
        note: '护套/绝缘试片老化前抗张强度中间值计算',
        status: '启用',
        currentVersion: 1,
        createdBy: '张工',
        createdAt: '2026-12-10 14:00',
        updatedAt: '2026-12-10 14:00',
        versions: [
          {
            version: 1,
            sourceMode: 'text',
            sourceText: 'σ_med = F_med / A_med',
            sourceImage: '',
            normalExpr: '{最大拉力中间值|F_med} / {试片截面积中间值|A_med}',
            humanExpr: 'σ_med = F_med / A_med',
            uncertain: false,
            uncertainNote: '',
            createdAt: '2026-12-10 14:00',
            symbols: [
              { key: 'F_med', kind: '参数变量', meaning: '最大拉力中间值', unit: 'N', defaultType: '实测值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'A_med', kind: '参数变量', meaning: '试片截面积中间值', unit: 'mm²', defaultType: '实测值', constValue: '', bindLevel: '', confirmed: true }
            ]
          }
        ]
      },
      {
        id: 'F-006',
        name: '金属屏蔽标称截面积',
        standardNo: 'GB/T 12706.2-2020',
        clause: '§10.2',
        note: '铜带金属屏蔽截面积计算，用于查取金属屏蔽层直径增量',
        status: '启用',
        currentVersion: 1,
        createdBy: '李工',
        createdAt: '2026-12-10 14:10',
        updatedAt: '2026-12-10 14:10',
        versions: [
          {
            version: 1,
            sourceMode: 'text',
            sourceText: 'S_m = n_s × t_s_nom × b_w_avg',
            sourceImage: '',
            normalExpr: '{铜带根数|n_s} * {铜带标称厚度|t_s_nom} * {铜带平均宽度|b_w_avg}',
            humanExpr: 'S_m = n_s × t_s_nom × b_w_avg',
            uncertain: false,
            uncertainNote: '',
            createdAt: '2026-12-10 14:10',
            symbols: [
              { key: 'n_s', kind: '参数变量', meaning: '铜带根数', unit: '根', defaultType: '实测值', constValue: '', bindLevel: '', confirmed: true },
              { key: 't_s_nom', kind: '参数变量', meaning: '铜带标称厚度', unit: 'mm', defaultType: '标称值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'b_w_avg', kind: '参数变量', meaning: '铜带平均宽度', unit: 'mm', defaultType: '计算值', constValue: '', bindLevel: '', confirmed: true }
            ]
          }
        ]
      },
      {
        id: 'F-007',
        name: '外护套标称厚度',
        standardNo: 'GB/T 12706.2-2020',
        clause: '§13.2',
        note: '公式型标称值：非金属外护套标称厚度计算（配合条件修约）',
        status: '启用',
        currentVersion: 1,
        createdBy: '李工',
        createdAt: '2026-12-10 14:20',
        updatedAt: '2026-12-10 14:20',
        versions: [
          {
            version: 1,
            sourceMode: 'text',
            sourceText: 't_os = 0.035 × D_os + 1.0',
            sourceImage: '',
            normalExpr: '0.035 * {挤包外护套前假设直径|D_os} + 1.0',
            humanExpr: 't_os = 0.035 × D_os + 1.0',
            uncertain: false,
            uncertainNote: '',
            createdAt: '2026-12-10 14:20',
            symbols: [
              { key: '0.035', kind: '数值', meaning: '比例系数', unit: '', defaultType: '常量', constValue: '0.035', bindLevel: '', confirmed: true },
              { key: 'D_os', kind: '参数变量', meaning: '挤包外护套前假设直径', unit: 'mm', defaultType: '计算值', constValue: '', bindLevel: '', confirmed: true },
              { key: '1.0', kind: '数值', meaning: '基础厚度常量', unit: 'mm', defaultType: '常量', constValue: '1.0', bindLevel: '', confirmed: true }
            ]
          }
        ]
      },
      {
        id: 'F-008',
        name: '浸渍法试样密度（公式3·重锤）',
        standardNo: 'GB/T 1033.1-2008',
        clause: '§5.1.5 式(3)',
        note: '试样密度小于浸渍液密度：用重锤使试样浸没后测定',
        sampleCat: 'dlwz',
        status: '启用',
        currentVersion: 1,
        createdBy: '王工',
        createdAt: '2026-12-18 13:00',
        updatedAt: '2026-12-18 13:00',
        versions: [
          {
            version: 1,
            sourceMode: 'text',
            sourceText: 'ρ_s = (m_S,A × ρ_IL) / (m_S,A + m_K,IL − m_S+K,IL)',
            sourceImage: '',
            normalExpr: '({试样空气中质量|m_S,A} * {浸渍液密度|ρ_IL}) / ({试样空气中质量|m_S,A} + {重锤在浸渍液中的表现质量|m_K,IL} - {试样加重锤在浸渍液中的表现质量|m_S+K,IL})',
            humanExpr: 'ρ_s = (m_S,A × ρ_IL) / (m_S,A + m_K,IL − m_S+K,IL)',
            uncertain: false,
            uncertainNote: '',
            createdAt: '2026-12-18 13:00',
            symbols: [
              { key: 'm_S,A', kind: '下标变量', meaning: '试样空气中质量', unit: 'g', defaultType: '实测值', constValue: '', bindLevel: '试样', confirmed: true },
              { key: 'ρ_IL', kind: '参数变量', meaning: '浸渍液密度', unit: 'g/cm³', defaultType: '预设值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'm_K,IL', kind: '下标变量', meaning: '重锤在浸渍液中的表现质量', unit: 'g', defaultType: '实测值', constValue: '', bindLevel: '试样', confirmed: true },
              { key: 'm_S+K,IL', kind: '下标变量', meaning: '试样加重锤在浸渍液中的表现质量', unit: 'g', defaultType: '实测值', constValue: '', bindLevel: '试样', confirmed: true }
            ]
          }
        ]
      },
      {
        id: 'F-009',
        name: '被测物残留量',
        standardNo: 'GB 23200.113-2018',
        clause: '原始记录计算公式 1',
        note: '芹菜农药残留原始记录：扣除试剂空白后，按提取、分取、定容体积和样品质量计算残留量',
        sampleCat: 'ncpjc',
        status: '启用',
        currentVersion: 1,
        createdBy: '系统',
        createdAt: '2026-12-23 10:30',
        updatedAt: '2026-12-23 10:30',
        versions: [
          {
            version: 1,
            sourceMode: 'text',
            sourceText: 'ω = (ρ − ρ0) × V1 × V3 / (m × V2)',
            sourceImage: '',
            normalExpr: '({试样浓度|ρ} - {试剂空白浓度|ρ0}) * {提取液体积|V1} * {定容体积|V3} / ({样品质量|m} * {分取体积|V2})',
            humanExpr: 'ω = (ρ − ρ0) × V1 × V3 / (m × V2)',
            uncertain: false,
            uncertainNote: '',
            createdAt: '2026-12-23 10:30',
            symbols: [
              { key: 'ρ', kind: '参数变量', meaning: '试样浓度', unit: 'μg/mL', defaultType: '实测值', constValue: '', bindLevel: '试样', confirmed: true },
              { key: 'ρ0', kind: '参数变量', meaning: '试剂空白浓度', unit: 'μg/mL', defaultType: '实测值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'V1', kind: '参数变量', meaning: '提取液体积', unit: 'mL', defaultType: '预设值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'V3', kind: '参数变量', meaning: '定容体积', unit: 'mL', defaultType: '预设值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'm', kind: '参数变量', meaning: '样品质量', unit: 'g', defaultType: '实测值', constValue: '', bindLevel: '试样', confirmed: true },
              { key: 'V2', kind: '参数变量', meaning: '分取体积', unit: 'mL', defaultType: '预设值', constValue: '', bindLevel: '', confirmed: true }
            ]
          }
        ]
      },
      {
        id: 'F-010',
        name: '最终报出值',
        standardNo: 'GB 23200.113-2018',
        clause: '原始记录计算公式 3',
        note: '两次平行测定残留量的平均值乘稀释倍数',
        sampleCat: 'ncpjc',
        status: '启用',
        currentVersion: 1,
        createdBy: '系统',
        createdAt: '2026-12-23 10:30',
        updatedAt: '2026-12-23 10:30',
        versions: [
          {
            version: 1,
            sourceMode: 'text',
            sourceText: 'X = ω̄ × f',
            sourceImage: '',
            normalExpr: '{平均残留量|ω̄} * {稀释倍数|f}',
            humanExpr: 'X = ω̄ × f',
            uncertain: false,
            uncertainNote: '',
            createdAt: '2026-12-23 10:30',
            symbols: [
              { key: 'ω̄', kind: '参数变量', meaning: '平均残留量', unit: 'mg/kg', defaultType: '计算值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'f', kind: '参数变量', meaning: '稀释倍数', unit: '', defaultType: '实测值', constValue: '', bindLevel: '', confirmed: true }
            ]
          }
        ]
      },
      {
        id: 'F-011',
        name: '平行测定绝对差值',
        standardNo: 'GB 23200.113-2018',
        clause: '§9 / 原始记录精密度判定',
        note: '两次独立测定残留量的绝对差值，重复性条件与重复性限比较',
        sampleCat: 'ncpjc',
        status: '启用',
        currentVersion: 1,
        createdBy: '系统',
        createdAt: '2026-12-23 10:30',
        updatedAt: '2026-12-23 10:30',
        versions: [
          {
            version: 1,
            sourceMode: 'text',
            sourceText: 'Δ = max(ω1, ω2) − min(ω1, ω2)',
            sourceImage: '',
            normalExpr: 'max({第一次残留量|ω1}, {第二次残留量|ω2}) - min({第一次残留量|ω1}, {第二次残留量|ω2})',
            humanExpr: 'Δ = |ω1 − ω2|',
            uncertain: false,
            uncertainNote: '',
            createdAt: '2026-12-23 10:30',
            symbols: [
              { key: 'ω1', kind: '下标变量', meaning: '第一次残留量', unit: 'mg/kg', defaultType: '计算值', constValue: '', bindLevel: '试样', confirmed: true },
              { key: 'ω2', kind: '下标变量', meaning: '第二次残留量', unit: 'mg/kg', defaultType: '计算值', constValue: '', bindLevel: '试样', confirmed: true }
            ]
          }
        ]
      },
      {
        id: 'F-012',
        name: '重复性限线性内插',
        standardNo: 'GB 23200.113-2018',
        clause: '附录 D / 原始记录计算公式 2',
        note: '平均残留量落在附录 D 相邻两档含量之间时线性内插。记录手写式分子写作 (r2 + r1)，线性内插按 (r2 − r1) 配置',
        sampleCat: 'ncpjc',
        status: '启用',
        currentVersion: 1,
        createdBy: '系统',
        createdAt: '2026-12-23 10:30',
        updatedAt: '2026-12-23 10:30',
        versions: [
          {
            version: 1,
            sourceMode: 'text',
            sourceText: 'r = r1 + (r2 − r1) × (ω̄ − c1) / (c2 − c1)',
            sourceImage: '',
            normalExpr: '{重复性限下限|r1} + ({重复性限上限|r2} - {重复性限下限|r1}) * ({平均残留量|ω̄} - {含量下限|c1}) / ({含量上限|c2} - {含量下限|c1})',
            humanExpr: 'r = r1 + (r2 − r1) × (ω̄ − c1) / (c2 − c1)',
            uncertain: false,
            uncertainNote: '',
            createdAt: '2026-12-23 10:30',
            symbols: [
              { key: 'r1', kind: '下标变量', meaning: '重复性限下限', unit: 'mg/kg', defaultType: '计算值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'r2', kind: '下标变量', meaning: '重复性限上限', unit: 'mg/kg', defaultType: '计算值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'ω̄', kind: '参数变量', meaning: '平均残留量', unit: 'mg/kg', defaultType: '计算值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'c1', kind: '下标变量', meaning: '含量下限', unit: 'mg/kg', defaultType: '计算值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'c2', kind: '下标变量', meaning: '含量上限', unit: 'mg/kg', defaultType: '计算值', constValue: '', bindLevel: '', confirmed: true }
            ]
          }
        ]
      },
      {
        id: 'F-013',
        name: '再现性限线性内插',
        standardNo: 'GB 23200.113-2018',
        clause: '附录 D',
        note: '复检或再现性条件下，平均残留量落在附录 D 相邻两档之间时，按与重复性限相同的线性内插得到 R',
        sampleCat: 'ncpjc',
        status: '启用',
        currentVersion: 1,
        createdBy: '系统',
        createdAt: '2026-12-23 10:30',
        updatedAt: '2026-12-23 10:30',
        versions: [
          {
            version: 1,
            sourceMode: 'text',
            sourceText: 'R = R1 + (R2 − R1) × (ω̄ − c1) / (c2 − c1)',
            sourceImage: '',
            normalExpr: '{再现性限下限|R1} + ({再现性限上限|R2} - {再现性限下限|R1}) * ({平均残留量|ω̄} - {含量下限|c1}) / ({含量上限|c2} - {含量下限|c1})',
            humanExpr: 'R = R1 + (R2 − R1) × (ω̄ − c1) / (c2 − c1)',
            uncertain: false,
            uncertainNote: '',
            createdAt: '2026-12-23 10:30',
            symbols: [
              { key: 'R1', kind: '下标变量', meaning: '再现性限下限', unit: 'mg/kg', defaultType: '计算值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'R2', kind: '下标变量', meaning: '再现性限上限', unit: 'mg/kg', defaultType: '计算值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'ω̄', kind: '参数变量', meaning: '平均残留量', unit: 'mg/kg', defaultType: '计算值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'c1', kind: '下标变量', meaning: '含量下限', unit: 'mg/kg', defaultType: '计算值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'c2', kind: '下标变量', meaning: '含量上限', unit: 'mg/kg', defaultType: '计算值', constValue: '', bindLevel: '', confirmed: true }
            ]
          }
        ]
      },
    ],
    refs: [
      {
        refKey: '电力电缆|结构尺寸检查— 导体&绝缘厚度&金属屏蔽|计算参数|偏心率',
        formulaId: 'F-001',
        version: 1,
        sampleName: '电力电缆',
        testItemName: '结构尺寸检查— 导体&绝缘厚度&金属屏蔽',
        slot: '计算参数',
        targetName: '偏心率',
        status: '有效',
        mapping: {
          t_max: { targetTest: '结构尺寸检查— 导体&绝缘厚度&金属屏蔽', targetKind: '计算值', targetName: '绝缘厚度最大值(mm)', status: '自动匹配' },
          t_min: { targetTest: '结构尺寸检查— 导体&绝缘厚度&金属屏蔽', targetKind: '计算值', targetName: '绝缘厚度最小值(mm)', status: '自动匹配' },
          '100': { targetKind: '常量', targetName: '100', status: '常量' }
        },
        updatedAt: '2026-12-08 10:30'
      },
      {
        refKey: '电力电缆|导体直流电阻|计算参数|20℃导体直流电阻',
        formulaId: 'F-002',
        version: 1,
        sampleName: '电力电缆',
        testItemName: '导体直流电阻',
        slot: '计算参数',
        targetName: '20℃导体直流电阻',
        status: '有效',
        mapping: {
          R_t: { targetTest: '导体直流电阻', targetKind: '计算值', targetName: '平均值Rt(μΩ)', status: '已映射' },
          L: { targetTest: '导体直流电阻', targetKind: '实测值', targetName: '试样长度(m)', status: '自动匹配' },
          'α_20': { targetTest: '导体直流电阻', targetKind: '预设值', targetName: '温度系数(/℃)', status: '自动匹配' },
          T: { targetTest: '导体直流电阻', targetKind: '实测值', targetName: '试验温度(℃)', status: '自动匹配' }
        },
        updatedAt: '2026-12-15 11:00'
      },
      {
        refKey: '电力电缆|非金属护套老化前机械性能|计算参数|抗张强度中间值',
        formulaId: 'F-005',
        version: 1,
        sampleName: '电力电缆',
        testItemName: '非金属护套老化前机械性能',
        slot: '计算参数',
        targetName: '抗张强度中间值',
        status: '有效',
        mapping: {
          F_med: { targetTest: '非金属护套老化前机械性能', targetKind: '实测值', targetName: '最大拉力(N)', status: '已映射' },
          A_med: { targetTest: '非金属护套老化前机械性能', targetKind: '实测值', targetName: '截面积(mm²)', status: '已映射' }
        },
        updatedAt: '2026-12-10 14:06'
      },
      {
        refKey: '电力电缆|结构尺寸检查— 非金属护套|计算参数|金属屏蔽标称截面积',
        formulaId: 'F-006',
        version: 1,
        sampleName: '电力电缆',
        testItemName: '结构尺寸检查— 非金属护套',
        slot: '计算参数',
        targetName: '金属屏蔽标称截面积',
        status: '有效',
        mapping: {
          n_s: { targetTest: '结构尺寸检查— 非金属护套', targetKind: '实测值', targetName: '金属带根数n_s(根)', status: '已映射' },
          t_s_nom: { targetTest: '结构尺寸检查— 金属屏蔽', targetKind: '标称值', targetName: '铜带标称厚度t_s_nom(mm)', status: '已映射' },
          b_w_avg: { targetTest: '结构尺寸检查— 金属屏蔽', targetKind: '计算值', targetName: '铜带宽度均值b_w_avg(mm)', status: '已映射' }
        },
        updatedAt: '2026-12-10 14:12'
      },
      {
        refKey: '电力电缆|结构尺寸检查— 非金属护套|标称值|外护套标称厚度',
        formulaId: 'F-007',
        version: 1,
        sampleName: '电力电缆',
        testItemName: '结构尺寸检查— 非金属护套',
        slot: '标称值',
        targetName: '外护套标称厚度',
        status: '有效',
        mapping: {
          '0.035': { targetKind: '常量', targetName: '0.035', status: '常量' },
          D_os: { targetTest: '结构尺寸检查— 非金属护套', targetKind: '计算值', targetName: '挤包外护套前假设直径D_os(mm)', status: '自动匹配' },
          '1.0': { targetKind: '常量', targetName: '1.0', status: '常量' }
        },
        updatedAt: '2026-12-10 14:22'
      },
      {
        refKey: '实壁类塑料电缆导管_直管|密度测量|计算参数|试样密度',
        formulaId: 'F-003', version: 1,
        sampleName: '实壁类塑料电缆导管_直管', testItemName: '密度测量',
        slot: '计算参数', targetName: '试样密度', status: '有效',
        mapping: {
          'm_S,A': { targetTest: '密度测量', targetKind: '实测值', targetName: '试样空气中质量m_S,A(g)', status: '已映射' },
          'ρ_IL': { targetTest: '密度测量', targetKind: '预设值', targetName: '浸渍液密度ρ_w(g/cm³)', status: '已映射' },
          'm_S,IL': { targetTest: '密度测量', targetKind: '实测值', targetName: '试样浸渍液中表观质量m_S,IL(g)', status: '已映射' }
        },
        updatedAt: '2026-12-18 13:00'
      },
      {
        refKey: '实壁类塑料电缆导管_直管|密度测量|计算参数|试样密度（浸渍液密度大）',
        formulaId: 'F-008', version: 1,
        sampleName: '实壁类塑料电缆导管_直管', testItemName: '密度测量',
        slot: '计算参数', targetName: '试样密度（浸渍液密度大）', status: '有效',
        mapping: {
          'm_S,A': { targetTest: '密度测量', targetKind: '实测值', targetName: '试样空气中质量m_S,A(g)', status: '已映射' },
          'ρ_IL': { targetTest: '密度测量', targetKind: '预设值', targetName: '浸渍液密度ρ_w(g/cm³)', status: '已映射' },
          'm_K,IL': { targetTest: '密度测量', targetKind: '实测值', targetName: '重锤在浸渍液中的表现质量m_K,IL(g)', status: '已映射' },
          'm_S+K,IL': { targetTest: '密度测量', targetKind: '实测值', targetName: '试样加重锤在浸渍液中的表现质量m_S+K,IL(g)', status: '已映射' }
        },
        updatedAt: '2026-12-18 13:00'
      },
      {
        refKey: '实壁类塑料电缆导管_带承口|密度测量|计算参数|试样密度',
        formulaId: 'F-003', version: 1,
        sampleName: '实壁类塑料电缆导管_带承口', testItemName: '密度测量',
        slot: '计算参数', targetName: '试样密度', status: '有效',
        mapping: {
          'm_S,A': { targetTest: '密度测量', targetKind: '实测值', targetName: '试样空气中质量m_S,A(g)', status: '已映射' },
          'ρ_IL': { targetTest: '密度测量', targetKind: '预设值', targetName: '浸渍液密度ρ_w(g/cm³)', status: '已映射' },
          'm_S,IL': { targetTest: '密度测量', targetKind: '实测值', targetName: '试样浸渍液中表观质量m_S,IL(g)', status: '已映射' }
        },
        updatedAt: '2026-12-18 13:00'
      },
      {
        refKey: '实壁类塑料电缆导管_带承口|密度测量|计算参数|试样密度（浸渍液密度大）',
        formulaId: 'F-008', version: 1,
        sampleName: '实壁类塑料电缆导管_带承口', testItemName: '密度测量',
        slot: '计算参数', targetName: '试样密度（浸渍液密度大）', status: '有效',
        mapping: {
          'm_S,A': { targetTest: '密度测量', targetKind: '实测值', targetName: '试样空气中质量m_S,A(g)', status: '已映射' },
          'ρ_IL': { targetTest: '密度测量', targetKind: '预设值', targetName: '浸渍液密度ρ_w(g/cm³)', status: '已映射' },
          'm_K,IL': { targetTest: '密度测量', targetKind: '实测值', targetName: '重锤在浸渍液中的表现质量m_K,IL(g)', status: '已映射' },
          'm_S+K,IL': { targetTest: '密度测量', targetKind: '实测值', targetName: '试样加重锤在浸渍液中的表现质量m_S+K,IL(g)', status: '已映射' }
        },
        updatedAt: '2026-12-18 13:00'
      },
      {
        refKey: '芹菜|气相色谱-质谱法测定农药残留|计算参数|被测物残留量',
        formulaId: 'F-009', version: 1,
        sampleName: '芹菜', testItemName: '气相色谱-质谱法测定农药残留',
        slot: '计算参数', targetName: '被测物残留量', status: '有效',
        mapping: {
          'ρ': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '实测值', targetName: '试样浓度ρ(μg/mL)', status: '已映射' },
          'ρ0': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '实测值', targetName: '试剂空白浓度ρ0(μg/mL)', status: '已映射' },
          'V1': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '预设值', targetName: '提取液体积V1(mL)', status: '已映射' },
          'V3': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '预设值', targetName: '定容体积V3(mL)', status: '已映射' },
          'm': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '实测值', targetName: '样品质量m(g)', status: '已映射' },
          'V2': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '预设值', targetName: '分取体积V2(mL)', status: '已映射' }
        },
        updatedAt: '2026-12-23 10:30'
      },
      {
        refKey: '芹菜|气相色谱-质谱法测定农药残留|计算参数|最终报出值',
        formulaId: 'F-010', version: 1,
        sampleName: '芹菜', testItemName: '气相色谱-质谱法测定农药残留',
        slot: '计算参数', targetName: '最终报出值', status: '有效',
        mapping: {
          'ω̄': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '计算值', targetName: '平均残留量ω̄(mg/kg)', status: '已映射' },
          'f': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '实测值', targetName: '稀释倍数f', status: '已映射' }
        },
        updatedAt: '2026-12-23 10:30'
      },
      {
        refKey: '芹菜|气相色谱-质谱法测定农药残留|计算参数|绝对差值',
        formulaId: 'F-011', version: 1,
        sampleName: '芹菜', testItemName: '气相色谱-质谱法测定农药残留',
        slot: '计算参数', targetName: '绝对差值', status: '有效',
        mapping: {
          'ω1': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '计算值', targetName: '被测物残留量ω(mg/kg)', status: '已映射' },
          'ω2': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '计算值', targetName: '被测物残留量ω(mg/kg)', status: '已映射' }
        },
        updatedAt: '2026-12-23 10:30'
      },
      {
        refKey: '芹菜|气相色谱-质谱法测定农药残留|计算参数|本次重复性限',
        formulaId: 'F-012', version: 1,
        sampleName: '芹菜', testItemName: '气相色谱-质谱法测定农药残留',
        slot: '计算参数', targetName: '本次重复性限', status: '有效',
        mapping: {
          'r1': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '计算值', targetName: '查表重复性限下限r1(mg/kg)', status: '已映射' },
          'r2': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '计算值', targetName: '查表重复性限上限r2(mg/kg)', status: '已映射' },
          'ω̄': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '计算值', targetName: '平均残留量ω̄(mg/kg)', status: '已映射' },
          'c1': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '计算值', targetName: '查表含量下限c1(mg/kg)', status: '已映射' },
          'c2': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '计算值', targetName: '查表含量上限c2(mg/kg)', status: '已映射' }
        },
        updatedAt: '2026-12-23 10:30'
      },
      {
        refKey: '芹菜|气相色谱-质谱法测定农药残留|计算参数|本次再现性限',
        formulaId: 'F-013', version: 1,
        sampleName: '芹菜', testItemName: '气相色谱-质谱法测定农药残留',
        slot: '计算参数', targetName: '本次再现性限', status: '有效',
        mapping: {
          'R1': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '计算值', targetName: '查表再现性限下限R1(mg/kg)', status: '已映射' },
          'R2': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '计算值', targetName: '查表再现性限上限R2(mg/kg)', status: '已映射' },
          'ω̄': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '计算值', targetName: '平均残留量ω̄(mg/kg)', status: '已映射' },
          'c1': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '计算值', targetName: '查表含量下限c1(mg/kg)', status: '已映射' },
          'c2': { targetTest: '气相色谱-质谱法测定农药残留', targetKind: '计算值', targetName: '查表含量上限c2(mg/kg)', status: '已映射' }
        },
        updatedAt: '2026-12-23 10:30'
      },
    ]
  };

  // 种子默认归属电力物资类（与报告判定大类 Tab 对齐）
  SEED.formulas.forEach(function (f) {
    if (!f.sampleCat) f.sampleCat = 'dlwz';
  });

  function normalizeTestItemName(name) {
    return String(name || '')
      .replace(/结构尺寸检查\s+[—–-]\s*/g, '结构尺寸检查— ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function isDirtyRef(r) {
    if (!r) return true;
    var test = String(r.testItemName || '');
    var target = String(r.targetName || '');
    if (/结构尺寸检查\s+[—–-]/.test(test)) return true;
    if (DIRTY_TARGET_NAMES[target]) return true;
    return false;
  }

  function scrubDirtyRefs(db) {
    if (!db || !Array.isArray(db.refs)) return false;
    var before = db.refs.length;
    var kept = [];
    db.refs.forEach(function (r) {
      if (isDirtyRef(r)) return;
      var copy = clone(r);
      var normTest = normalizeTestItemName(copy.testItemName);
      if (normTest !== copy.testItemName) {
        copy.testItemName = normTest;
        copy.refKey = (copy.sampleName || '') + '|' + normTest + '|' + (copy.slot || '') + '|' + (copy.targetName || '')
          + (copy.ruleId ? '|' + copy.ruleId : '');
      }
      kept.push(copy);
    });
    /* 去重：同 refKey 只留一条 */
    var seen = {};
    db.refs = kept.filter(function (r) {
      if (seen[r.refKey]) return false;
      seen[r.refKey] = true;
      return true;
    });
    return db.refs.length !== before;
  }

  function shieldNomMapping() {
    return { targetTest: '结构尺寸检查— 金属屏蔽', targetKind: '标称值', targetName: '铜带标称厚度t_s_nom(mm)', status: '已映射' };
  }
  var FORCE_REFRESH_FORMULA_IDS = { 'F-003': 1, 'F-008': 1 };
  function mergeSeedFormulas(db) {
    if (!db.formulas) db.formulas = [];
    if (!db.refs) db.refs = [];
    var byId = {};
    db.formulas.forEach(function (f) { byId[f.id] = f; });
    var changed = false;
    SEED.formulas.forEach(function (sf) {
      if (!byId[sf.id]) {
        db.formulas.push(clone(sf));
        byId[sf.id] = sf;
        changed = true;
      } else if (FORCE_REFRESH_FORMULA_IDS[sf.id]) {
        var i;
        for (i = 0; i < db.formulas.length; i++) {
          if (db.formulas[i].id === sf.id) { db.formulas[i] = clone(sf); break; }
        }
        changed = true;
      }
    });
    if (byId['F-006'] && byId['F-006'].note === '公式型标称值：铜带金属屏蔽截面积计算') {
      byId['F-006'].note = '铜带金属屏蔽截面积计算，用于查取金属屏蔽层直径增量';
      changed = true;
    }
    /* v13：F-006 的厚度改用单根金属带标称厚度；只修仍是旧种子表达式的版本 */
    var f6 = byId['F-006'];
    var f6Seed = SEED.formulas.filter(function (sf) { return sf.id === 'F-006'; })[0];
    var f6Fixed = {};
    ((f6 && f6.versions) || []).forEach(function (v) {
      var seedVer = f6Seed.versions[0];
      if (v.normalExpr === '{铜带根数|n_s} * {铜带总厚度|t_s_total} * {铜带平均宽度|b_w_avg}') {
        ['sourceText', 'normalExpr', 'humanExpr', 'symbols'].forEach(function (k) { v[k] = clone(seedVer[k]); });
        changed = true;
      }
      if (v.normalExpr === seedVer.normalExpr) f6Fixed[v.version] = 1;
    });
    db.refs.forEach(function (r) {
      if (!r || r.formulaId !== 'F-006' || !r.mapping || !r.mapping.t_s_total || !f6Fixed[r.version || 1]) return;
      var next = {};
      Object.keys(r.mapping).forEach(function (k) {
        if (k === 't_s_total') next.t_s_nom = r.mapping.t_s_nom || shieldNomMapping();
        else next[k] = r.mapping[k];
      });
      r.mapping = next;
      changed = true;
    });
    /* 旧库里仍是种子默认映射的 F-002 / F-006 引用，换成修正后的映射；用户改过的不动 */
    var STALE_REF = { 'F-002': { R_t: '正向测量(μΩ)' }, 'F-006': { n_s: '铜带根数(根)', b_w_avg: '铜带平均宽度(mm)' } };
    db.refs.forEach(function (r) {
      var stale = r && STALE_REF[r.formulaId];
      if (!stale || !r.mapping) return;
      var seedRef = (SEED.refs || []).filter(function (sr) { return sr.formulaId === r.formulaId; })[0];
      if (!seedRef || seedRef.testItemName !== r.testItemName) return;
      Object.keys(stale).forEach(function (k) {
        if (r.mapping[k] && r.mapping[k].targetName === stale[k]) {
          r.mapping[k] = clone(seedRef.mapping[k]);
          changed = true;
        }
      });
    });
    var refKeys = {};
    db.refs.forEach(function (r) { refKeys[r.refKey] = 1; });
    (SEED.refs || []).forEach(function (sr) {
      if (!refKeys[sr.refKey]) {
        db.refs.push(clone(sr));
        refKeys[sr.refKey] = 1;
        changed = true;
      } else if (sr.formulaId === 'F-003' || sr.formulaId === 'F-008') {
        var j;
        for (j = 0; j < db.refs.length; j++) {
          if (db.refs[j].refKey === sr.refKey) {
            db.refs[j] = clone(sr);
            changed = true;
            break;
          }
        }
      }
    });
    return changed;
  }
  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var legacy = !raw;
      if (!raw) {
        for (var i = 0; i < LEGACY_KEYS.length; i++) {
          raw = localStorage.getItem(LEGACY_KEYS[i]);
          if (raw) break;
        }
      }
      if (raw) {
        var db = JSON.parse(raw);
        (db.formulas || []).forEach(function (f) {
          if (!f.sampleCat) f.sampleCat = 'dlwz';
        });
        if (!Array.isArray(db.refs)) db.refs = [];
        /* v12：金属屏蔽标称截面积从标称值移到计算参数，旧引用由下方种子合并补回 */
        if (legacy) db.refs = db.refs.filter(function (r) {
          return !(r && r.formulaId === 'F-006' && r.slot === '标称值' && r.targetName === '金属屏蔽标称截面积' &&
            normalizeTestItemName(r.testItemName) === '结构尺寸检查— 非金属护套');
        });
        scrubDirtyRefs(db);
        var merged = mergeSeedFormulas(db);
        var maxSeq = db.seq || 1;
        (db.formulas || []).forEach(function (f) {
          var m = /^F-(\d+)$/.exec(f.id || '');
          if (m) maxSeq = Math.max(maxSeq, parseInt(m[1], 10) + 1);
        });
        if (maxSeq !== db.seq) {
          db.seq = maxSeq;
          merged = true;
        }
        save(db);
        return db;
      }
    } catch (e) {}
    save(SEED);
    return clone(SEED);
  }

  function save(db) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (e) {
      // 若因多张高清截图导致 localStorage 超限，剥离旧版本原图后重试，避免公式丢失
      try {
        var slim = clone(db);
        (slim.formulas || []).forEach(function (f) {
          (f.versions || []).forEach(function (v) { if (v.sourceImage && v.sourceImage.length > 60000) v.sourceImage = ''; });
        });
        localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
      } catch (e2) {}
    }
  }

  function getVer(f, verNum) {
    if (!f || !f.versions || !f.versions.length) return null;
    var n = verNum || f.currentVersion;
    for (var i = 0; i < f.versions.length; i++) {
      if (f.versions[i].version === n) return f.versions[i];
    }
    return f.versions[f.versions.length - 1];
  }

  function symbolStats(ver) {
    var syms = (ver && ver.symbols) || [];
    /* 系统转译的公式，业务含义为选填 */
    var meaningOptional = !!ver && ver.translateMode === 'system';
    var confirmed = syms.filter(function (s) { return s.confirmed && s.key && (s.meaning || meaningOptional) && s.kind; }).length;
    return { total: syms.length, confirmed: confirmed, complete: syms.length > 0 && confirmed === syms.length };
  }

  /** Unicode 下标 → ascii（Dₜ → D_t），便于与 D_f / D_c 对齐 */
  var SUB_MAP = {
    '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
    'ₐ': 'a', 'ₑ': 'e', 'ₕ': 'h', 'ᵢ': 'i', 'ⱼ': 'j', 'ₖ': 'k', 'ₗ': 'l', 'ₘ': 'm', 'ₙ': 'n',
    'ₒ': 'o', 'ₚ': 'p', 'ᵣ': 'r', 'ₛ': 's', 'ₜ': 't', 'ᵤ': 'u', 'ᵥ': 'v', 'ₓ': 'x'
  };
  function unicodeSubToAscii(s) {
    return String(s || '').replace(/[₀-₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ]+/g, function (sub) {
      var out = '';
      for (var i = 0; i < sub.length; i++) out += SUB_MAP[sub.charAt(i)] || sub.charAt(i);
      return '_' + out;
    });
  }
  function extractFromNormal(normalExpr) {
    var items = [], seen = {};
    var re = /\{([^{}|]*)\|([^{}]+)\}/g, m;
    while ((m = re.exec(String(normalExpr || ''))) !== null) {
      var meaning = String(m[1] || '').trim();
      var key = unicodeSubToAscii(String(m[2] || '').trim());
      if (!key || seen[key]) continue;
      seen[key] = true;
      items.push({ key: key, meaning: meaning });
    }
    return items;
  }
  function extractFromHuman(humanExpr) {
    var s = unicodeSubToAscii(String(humanExpr || ''));
    var items = [], seen = {};
    var re = /[A-Za-zΑ-Ωα-ω][A-Za-z0-9]*(_[A-Za-z0-9]+)+|[A-Za-zΑ-Ωα-ω][A-Za-z0-9]*/g;
    var m, skip = { sin: 1, cos: 1, tan: 1, ln: 1, lg: 1, log: 1, sqrt: 1, max: 1, min: 1, pi: 1 };
    while ((m = re.exec(s)) !== null) {
      var key = m[0];
      if (skip[key.toLowerCase()] || seen[key]) continue;
      seen[key] = true;
      items.push({ key: key, meaning: '' });
    }
    return items;
  }
  function isMathConstKey(key) {
    return key === 'π' || key === 'pi' || key === 'e' || key === 'μ' || /^[0-9]+(\.[0-9]+)?$/.test(key);
  }
  function baseOfKey(key) {
    var k = String(key || '');
    var i = k.indexOf('_');
    return i >= 0 ? k.slice(0, i) : k;
  }
  /**
   * 以规范公式 / 人可读式中的符号为准，纠偏 AI 拆错的 key（如 D→D_c、D_t→D_f），
   * 并避免把成缆系数 B 这类变量误标成常量。
   */
  function syncSymbolsWithExpr(symbols, normalExpr, humanExpr) {
    var desired = extractFromNormal(normalExpr);
    if (!desired.length) desired = extractFromHuman(humanExpr);
    if (!desired.length) return symbols || [];
    var old = symbols || [];
    var used = {};
    var assign = new Array(desired.length);

    function claim(iOld, iDes) {
      used[iOld] = true;
      var o = clone(old[iOld]);
      o.key = desired[iDes].key;
      if (desired[iDes].meaning) o.meaning = desired[iDes].meaning;
      assign[iDes] = o;
    }

    /* 1) 精确 key */
    desired.forEach(function (d, di) {
      for (var i = 0; i < old.length; i++) {
        if (used[i]) continue;
        if (old[i].key === d.key) { claim(i, di); return; }
      }
    });
    /* 2) 中文含义重叠 */
    desired.forEach(function (d, di) {
      if (assign[di] || !d.meaning) return;
      for (var i = 0; i < old.length; i++) {
        if (used[i] || !old[i].meaning) continue;
        if (old[i].meaning.indexOf(d.meaning) >= 0 || d.meaning.indexOf(old[i].meaning) >= 0) {
          claim(i, di);
          return;
        }
      }
    });
    /* 3) 同字母基（D_t↔D_f、D↔D_c）：按剩余顺序对齐，避免 D 抢先绑到 D_f */
    var desByBase = {};
    desired.forEach(function (d, di) {
      if (assign[di]) return;
      var b = baseOfKey(d.key);
      (desByBase[b] = desByBase[b] || []).push(di);
    });
    var oldByBase = {};
    old.forEach(function (s, i) {
      if (used[i]) return;
      var b = baseOfKey(s.key);
      (oldByBase[b] = oldByBase[b] || []).push(i);
    });
    Object.keys(desByBase).forEach(function (b) {
      var ds = desByBase[b];
      var os = oldByBase[b] || [];
      var n = Math.min(ds.length, os.length);
      for (var k = 0; k < n; k++) claim(os[k], ds[k]);
    });
    /* 4) 唯一前缀：仅当「旧 key 是新 key 前缀」的候选只剩 1 个时才认 */
    desired.forEach(function (d, di) {
      if (assign[di]) return;
      var cands = [];
      for (var i = 0; i < old.length; i++) {
        if (used[i]) continue;
        var ok = String(old[i].key || '');
        if (ok && d.key.indexOf(ok) === 0 && d.key.length > ok.length && d.key.charAt(ok.length) === '_') {
          cands.push(i);
        }
      }
      if (cands.length === 1) claim(cands[0], di);
    });

    function scrubConst(sym, meaning) {
      if (!sym) return sym;
      /* 仅清洗「误标常量且无固定数值」的符号；保留 t_Lb=1.5 这类具名常量 */
      var cv = String(sym.constValue == null ? '' : sym.constValue).trim();
      var hasNumConst = /^[0-9]+(\.[0-9]+)?$/.test(cv);
      if ((sym.kind === '常量' || sym.defaultType === '常量') && !isMathConstKey(sym.key) && !hasNumConst) {
        sym.kind = sym.key.indexOf('_') >= 0 ? '下标变量' : '参数变量';
        sym.defaultType = /系数/.test(meaning || sym.meaning || '') ? '预设值'
          : (sym.defaultType === '常量' ? '计算值' : (sym.defaultType || '计算值'));
        sym.constValue = '';
      }
      if (sym.meaning && (/图中定义|行级截断|参数\s/.test(sym.meaning)) && meaning) sym.meaning = meaning;
      return sym;
    }
    return desired.map(function (d, di) {
      var hit = scrubConst(assign[di], d.meaning);
      if (hit) {
        if (d.meaning && (!hit.meaning || /图中定义|行级截断|^参数\s/.test(hit.meaning))) hit.meaning = d.meaning;
        hit.key = d.key;
        return hit;
      }
      return {
        key: d.key,
        kind: d.key.indexOf('_') >= 0 ? '下标变量' : '参数变量',
        meaning: d.meaning || ('参数 ' + d.key),
        unit: '',
        defaultType: /系数/.test(d.meaning || '') ? '预设值' : '计算值',
        constValue: '',
        bindLevel: '',
        confirmed: !!d.meaning
      };
    });
  }
  /** 打开映射前纠偏并写回当前版本符号（不升版） */
  function patchSymbols(id, symbols) {
    var db = load();
    var f = db.formulas.filter(function (x) { return x.id === id; })[0];
    if (!f) return { ok: false };
    var ver = getVer(f);
    if (!ver) return { ok: false };
    ver.symbols = clone(symbols || []);
    f.updatedAt = nowStr();
    save(db);
    return { ok: true, formula: f, currentVer: ver };
  }
  function reconcileSymbols(id) {
    var item = get(id);
    if (!item || !item.currentVer) return null;
    var ver = item.currentVer;
    var next = syncSymbolsWithExpr(ver.symbols, ver.normalExpr, ver.humanExpr);
    var before = JSON.stringify(ver.symbols || []);
    var after = JSON.stringify(next);
    if (before !== after) patchSymbols(id, next);
    return next;
  }

  function list(filter) {
    var db = load();
    filter = filter || {};
    var q = String(filter.q || '').trim().toLowerCase();
    var qName = String(filter.name || '').trim().toLowerCase();
    var qId = String(filter.id || '').trim().toLowerCase();
    var qStd = String(filter.standardNo || '').trim().toLowerCase();
    var qClause = String(filter.clause || '').trim().toLowerCase();
    var qSym = String(filter.symbol || '').trim().toLowerCase();
    var status = filter.status || '';
    var sampleCat = filter.sampleCat ? normSampleCat(filter.sampleCat) : '';
    return db.formulas.filter(function (f) {
      if (sampleCat && normSampleCat(f.sampleCat) !== sampleCat) return false;
      if (status && f.status !== status) return false;
      var v = getVer(f);
      var symStr = ((v && v.symbols) || []).map(function (s) { return s.key + ' ' + s.meaning; }).join(' ').toLowerCase();
      if (qName && f.name.toLowerCase().indexOf(qName) < 0) return false;
      if (qId && f.id.toLowerCase().indexOf(qId) < 0) return false;
      if (qStd && (f.standardNo || '').toLowerCase().indexOf(qStd) < 0) return false;
      if (qClause && (f.clause || '').toLowerCase().indexOf(qClause) < 0) return false;
      if (qSym && symStr.indexOf(qSym) < 0) return false;
      if (!q) return true;
      return (
        f.id.toLowerCase().indexOf(q) >= 0 ||
        f.name.toLowerCase().indexOf(q) >= 0 ||
        (f.standardNo || '').toLowerCase().indexOf(q) >= 0 ||
        (f.clause || '').toLowerCase().indexOf(q) >= 0 ||
        symStr.indexOf(q) >= 0
      );
    }).map(function (f) {
      var v = getVer(f);
      var refs = db.refs.filter(function (r) { return r.formulaId === f.id; });
      return {
        formula: f,
        currentVer: v,
        symStats: symbolStats(v),
        refCount: refs.length,
        refs: refs
      };
    });
  }

  function get(id) {
    var db = load();
    for (var i = 0; i < db.formulas.length; i++) {
      if (db.formulas[i].id === id) {
        var f = db.formulas[i];
        var refs = db.refs.filter(function (r) { return r.formulaId === id; });
        return { formula: f, currentVer: getVer(f), refs: refs, refCount: refs.length };
      }
    }
    return null;
  }

  function normStd(s) { return String(s || '').replace(/\s+/g, '').replace(/—/g, '-').toLowerCase(); }
  function normName(s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); }

  function findByClause(standardNo, clause, excludeId) {
    if (!standardNo || !clause) return [];
    var db = load();
    var ns = normStd(standardNo), nc = normStd(clause);
    return db.formulas.filter(function (f) {
      if (excludeId && f.id === excludeId) return false;
      return normStd(f.standardNo) === ns && normStd(f.clause) === nc;
    });
  }

  function findDuplicate(standardNo, clause, name, excludeId) {
    if (!standardNo || !clause || !name) return null;
    var nn = normName(name);
    var hits = findByClause(standardNo, clause, excludeId);
    for (var i = 0; i < hits.length; i++) {
      if (normName(hits[i].name) === nn) return hits[i];
    }
    return null;
  }

  function create(payload) {
    var db = load();
    var id = 'F-' + String(db.seq++).padStart(3, '0');
    var ts = nowStr();
    var ver = {
      version: 1,
      sourceMode: payload.sourceMode || 'text',
      sourceText: payload.sourceText || '',
      sourceImage: payload.sourceImage || '',
      normalExpr: payload.normalExpr || '',
      humanExpr: payload.humanExpr || '',
      uncertain: !!payload.uncertain,
      uncertainNote: payload.uncertainNote || '',
      createdAt: ts,
      symbols: clone(payload.symbols || [])
    };
    if (payload.translateMode === 'system') ver.translateMode = 'system';
    var stats = symbolStats(ver);
    var status = payload.asDraft || !stats.complete || ver.uncertain ? '草稿' : '启用';
    var f = {
      id: id,
      name: payload.name || '未命名公式',
      standardNo: payload.standardNo || '',
      clause: payload.clause || '',
      note: payload.note || '',
      sampleCat: normSampleCat(payload.sampleCat),
      status: status,
      currentVersion: 1,
      createdBy: '当前用户',
      createdAt: ts,
      updatedAt: ts,
      versions: [ver]
    };
    db.formulas.unshift(f);
    save(db);
    return { ok: true, formula: f, currentVer: ver };
  }

  function updateMeta(id, meta) {
    var db = load();
    var f = db.formulas.filter(function (x) { return x.id === id; })[0];
    if (!f) return { ok: false, error: '公式不存在' };
    f.name = meta.name != null ? meta.name : f.name;
    f.standardNo = meta.standardNo != null ? meta.standardNo : f.standardNo;
    f.clause = meta.clause != null ? meta.clause : f.clause;
    f.note = meta.note != null ? meta.note : f.note;
    if (meta.sampleCat != null) f.sampleCat = normSampleCat(meta.sampleCat);
    f.updatedAt = nowStr();
    save(db);
    return { ok: true, formula: f };
  }

  /**
   * H3：更新表达式或符号
   * strategy:
   *   已被引用：
   *     - 'keep_refs_new_ver'    引用方不更改，保留原来的（生成新版本，旧引用仍指向旧版）
   *     - 'sync_refs_new_ver'    引用方也一同更改，保留原来的（生成新版本 + 引用切至新版）
   *     - 'sync_refs_overwrite'  引用方也一同更改，原公式不保留，直接更新
   *   未被引用：
   *     - 'new_ver'              生成新版本，旧版本保留
   *     - 'overwrite'            直接更改当前版本
   */
  function updateFormula(id, payload, strategy) {
    var db = load();
    var f = db.formulas.filter(function (x) { return x.id === id; })[0];
    if (!f) return { ok: false, error: '公式不存在' };
    var ts = nowStr();
    f.name = payload.name || f.name;
    f.standardNo = payload.standardNo != null ? payload.standardNo : f.standardNo;
    f.clause = payload.clause != null ? payload.clause : f.clause;
    f.note = payload.note != null ? payload.note : f.note;
    if (payload.sampleCat != null) f.sampleCat = normSampleCat(payload.sampleCat);
    f.updatedAt = ts;

    var cur = getVer(f);
    var nextVerData = {
      version: cur.version,
      sourceMode: payload.sourceMode || cur.sourceMode,
      sourceText: payload.sourceText != null ? payload.sourceText : cur.sourceText,
      sourceImage: payload.sourceImage != null ? payload.sourceImage : cur.sourceImage,
      normalExpr: payload.normalExpr || '',
      humanExpr: payload.humanExpr || '',
      uncertain: !!payload.uncertain,
      uncertainNote: payload.uncertainNote || '',
      createdAt: ts,
      symbols: clone(payload.symbols || [])
    };
    /* 转译方式：system = 系统规则转译；未传时沿用当前版本 */
    if ((payload.translateMode != null ? payload.translateMode : cur.translateMode) === 'system') nextVerData.translateMode = 'system';
    var stats = symbolStats(nextVerData);
    f.status = payload.asDraft || !stats.complete || nextVerData.uncertain ? '草稿' : (f.status === '停用' ? '停用' : '启用');

    var refs = db.refs.filter(function (r) { return r.formulaId === id; });

    function syncRefMapping(r, newVerObj) {
      var newMap = {};
      var allMapped = true;
      (newVerObj.symbols || []).forEach(function (sym) {
        if (sym.kind === '常量' || sym.kind === '数值' || sym.defaultType === '常量') {
          newMap[sym.key] = { targetKind: '常量', targetName: sym.constValue || sym.key, status: '常量' };
        } else if (r.mapping && r.mapping[sym.key]) {
          newMap[sym.key] = r.mapping[sym.key];
        } else {
          newMap[sym.key] = { targetKind: '', targetName: '', status: '未映射' };
          allMapped = false;
        }
      });
      r.version = newVerObj.version;
      r.mapping = newMap;
      r.status = allMapped ? '有效' : '待补映射';
      r.updatedAt = ts;
    }

    if (strategy === 'keep_refs_new_ver' || strategy === 'sync_refs_new_ver' || strategy === 'new_ver') {
      nextVerData.version = f.currentVersion + 1;
      f.versions.push(nextVerData);
      f.currentVersion = nextVerData.version;
      if (strategy === 'sync_refs_new_ver') {
        refs.forEach(function (r) { syncRefMapping(r, nextVerData); });
      }
    } else {
      // overwrite or sync_refs_overwrite
      for (var i = 0; i < f.versions.length; i++) {
        if (f.versions[i].version === cur.version) { f.versions[i] = nextVerData; break; }
      }
      if (strategy === 'sync_refs_overwrite') {
        refs.forEach(function (r) { syncRefMapping(r, nextVerData); });
      }
    }

    save(db);
    return { ok: true, formula: f, currentVer: getVer(f) };
  }

  /* ── H4：被引用时既不可删除，也不可停用 ── */
  function setStatus(id, status) {
    var db = load();
    var f = db.formulas.filter(function (x) { return x.id === id; })[0];
    if (!f) return { ok: false, error: '公式不存在' };
    var refCount = db.refs.filter(function (r) { return r.formulaId === id; }).length;
    if (status === '停用' && refCount > 0) {
      return { ok: false, error: '该公式当前被 ' + refCount + ' 处试验项引用，不可停用。请先解除全部引用后再停用。' };
    }
    if (status === '启用') {
      var st = symbolStats(getVer(f));
      if (!st.complete) return { ok: false, error: '符号清单尚未全部确认，无法启用。' };
    }
    f.status = status;
    f.updatedAt = nowStr();
    save(db);
    return { ok: true, formula: f };
  }

  function remove(id) {
    var db = load();
    var refCount = db.refs.filter(function (r) { return r.formulaId === id; }).length;
    if (refCount > 0) {
      return { ok: false, error: '该公式当前被 ' + refCount + ' 处试验项引用，不可删除。请先解除全部引用。' };
    }
    db.formulas = db.formulas.filter(function (x) { return x.id !== id; });
    save(db);
    return { ok: true };
  }

  function listRefs(formulaId) {
    var db = load();
    return db.refs.filter(function (r) { return !formulaId || r.formulaId === formulaId; });
  }

  function upsertRef(ref) {
    var db = load();
    var copy = clone(ref);
    copy.updatedAt = nowStr();
    var idx = -1;
    for (var i = 0; i < db.refs.length; i++) {
      if (db.refs[i].refKey === copy.refKey) { idx = i; break; }
    }
    if (idx >= 0) db.refs[idx] = copy; else db.refs.push(copy);
    save(db);
    return { ok: true, ref: copy };
  }

  function removeRef(refKey) {
    var db = load();
    db.refs = db.refs.filter(function (r) { return r.refKey !== refKey; });
    save(db);
    return { ok: true };
  }

  function parseFormulaTag(formulaStr) {
    var m = String(formulaStr || '').match(/\[(F-\d+)\s*v(\d+)\]/i);
    if (!m) return null;
    return { formulaId: m[1], version: parseInt(m[2], 10) || 1 };
  }

  /**
   * 从试验项持久化 / 当前抽屉扫描公式引用，补齐公式库 refs（尤其条件映射多规则）。
   * usages: [{ sampleName, testItemName, slot, targetName, ruleId, formulaId, version, mapping, formula }]
   */
  function reconcileUsageRefs(usages) {
    var db = load();
    var keepLiveKeys = {};
    var changed = scrubDirtyRefs(db);
    (usages || []).forEach(function (u) {
      if (!u) return;
      var fid = u.formulaId;
      var ver = u.version;
      if (!fid && u.formula) {
        var parsed = parseFormulaTag(u.formula);
        if (parsed) { fid = parsed.formulaId; ver = parsed.version; }
      }
      if (!fid) return;
      var sample = u.sampleName || '电力电缆';
      var test = normalizeTestItemName(u.testItemName || '');
      var slot = u.slot || '计算参数';
      var target = DIRTY_TARGET_NAMES[u.targetName] || u.targetName || '未命名';
      if (isDirtyRef({ testItemName: test, targetName: target })) return;
      var refKey = sample + '|' + test + '|' + slot + '|' + target;
      if (u.ruleId) refKey += '|' + u.ruleId;
      else if (slot === '控制参数条件映射') refKey += '|f:' + fid;
      keepLiveKeys[refKey] = true;
      var exists = false;
      for (var i = 0; i < db.refs.length; i++) {
        if (db.refs[i].refKey === refKey) {
          exists = true;
          if (db.refs[i].formulaId !== fid || db.refs[i].version !== ver) {
            db.refs[i].formulaId = fid;
            db.refs[i].version = ver || db.refs[i].version || 1;
            db.refs[i].mapping = u.mapping || db.refs[i].mapping || {};
            db.refs[i].updatedAt = nowStr();
            changed = true;
          }
          break;
        }
      }
      if (!exists) {
        db.refs.push({
          refKey: refKey,
          formulaId: fid,
          version: ver || 1,
          sampleName: sample,
          testItemName: test,
          slot: slot,
          targetName: target,
          status: '有效',
          mapping: u.mapping || {},
          ruleId: u.ruleId || '',
          updatedAt: nowStr()
        });
        changed = true;
      }
    });
    /* 清掉扫描到的活引用之外的幽灵引用（改名残留 / 已删除参数） */
    if (Object.keys(keepLiveKeys).length) {
      var next = [];
      db.refs.forEach(function (r) {
        var slot = r.slot || '';
        var isLiveSlot = slot === '控制参数条件映射' || slot === '计算参数' || slot === '标称值';
        var looksPersisted = r.sampleName && r.sampleName !== '电力电缆';
        if (isLiveSlot && looksPersisted && !keepLiveKeys[r.refKey]) {
          changed = true;
          return;
        }
        /* 即便种子样「电力电缆」，改名残留目标也要删 */
        if (isDirtyRef(r)) { changed = true; return; }
        next.push(r);
      });
      db.refs = next;
    }
    if (changed) save(db);
    return { ok: true, changed: changed, refCount: db.refs.length };
  }

  /** 扫描 TID 持久化库 + 当前抽屉，收集全部公式引用用法 */
  function collectUsagesFromTid() {
    var usages = [];
    var seenRef = {};
    var liveTests = {};
    function pushRef(sample, test, slot, target, ruleId, ref, formulaStr) {
      if (!ref && !formulaStr) return;
      var fid = (ref && ref.formulaId) || '';
      if (!fid && formulaStr) {
        var tag = parseFormulaTag(formulaStr);
        if (tag) fid = tag.formulaId;
      }
      if (!fid) return;
      test = normalizeTestItemName(test);
      target = DIRTY_TARGET_NAMES[target] || target || '未命名';
      if (isDirtyRef({ testItemName: test, targetName: target })) return;
      var key = (sample || '') + '|' + (test || '') + '|' + slot + '|' + (target || '') + '|' + (ruleId || fid);
      if (seenRef[key]) return;
      seenRef[key] = true;
      usages.push({
        sampleName: sample || '电力电缆',
        testItemName: test || '',
        slot: slot,
        targetName: target,
        ruleId: ruleId || '',
        formulaId: fid,
        version: (ref && ref.version) || (parseFormulaTag(formulaStr || '') || {}).version || 1,
        mapping: (ref && ref.mapping) || {},
        formula: formulaStr || (ref && ref.formula) || ''
      });
    }
    function walkState(st, sampleName) {
      if (!st) return;
      var test = normalizeTestItemName(st.name || '');
      var sample = sampleName || '电力电缆';
      (st.controls || []).forEach(function (c) {
        (c.rules || []).forEach(function (r, ri) {
          if (!r || r.thenMode !== '公式计算') return;
          if (!r.ruleId) r.ruleId = 'r_auto_' + String(c.name || 'ctrl').replace(/\s+/g, '') + '_' + ri;
          pushRef(sample, test, '控制参数条件映射', c.name || '控制参数', r.ruleId, r.formulaRef, r.formula);
        });
      });
      (st.calcs || []).forEach(function (g) {
        (g.params || []).forEach(function (p) {
          if (!p || !p.expr) return;
          var pname = DIRTY_TARGET_NAMES[p.name] || p.name || '未命名';
          pushRef(sample, test, '计算参数', pname, '', p.expr.formulaRef, p.expr.formula);
        });
      });
      (st.nominals || []).forEach(function (g) {
        (g.items || []).forEach(function (it) {
          if (!it || it.type !== '公式' || !it.v) return;
          pushRef(sample, test, '标称值', it.name || '未命名', '', it.v.formulaRef, it.v.formula);
        });
      });
    }
    if (global.TID && global.TID.state) {
      var liveSample = (global.TID.ctx && global.TID.ctx.sampleName) || '电力电缆';
      liveTests[global.TID.state.name || ''] = true;
      walkState(global.TID.state, liveSample);
    }
    try {
      var keys = [];
      if (global.TIDPersist && global.TIDPersist.STORAGE_KEY) keys.push(global.TIDPersist.STORAGE_KEY);
      if (global.TIDPersist && global.TIDPersist.LEGACY_KEYS) {
        keys = keys.concat(global.TIDPersist.LEGACY_KEYS);
      }
      keys = keys.concat([
        'lims-test-item-persist-v13',
        'lims-test-item-persist-v12',
        'lims-test-item-persist-v11',
        'lims-test-item-persist-v10',
        'lims-test-item-persist-v9',
        'lims-test-item-persist-v8',
        'lims-test-item-persist-v7'
      ]);
      var seen = {};
      var seenKey = {};
      keys.forEach(function (k) {
        if (seenKey[k]) return;
        seenKey[k] = true;
        var raw = global.localStorage.getItem(k);
        if (!raw) return;
        var db = JSON.parse(raw);
        Object.keys((db && db.items) || {}).forEach(function (scope) {
          if (seen[scope]) return;
          seen[scope] = true;
          var rec = db.items[scope];
          var st = rec && rec.state;
          if (!st) return;
          if (liveTests[st.name || '']) return;
          /* 待重灌的 YJV 护套旧存档不再计入引用 */
          if (normalizeTestItemName(st.name) === '结构尺寸检查— 非金属护套' && !st._seedPackRev) return;
          var sample = String(scope).split('::')[0] || '电力电缆';
          walkState(st, sample);
        });
      });
    } catch (e) {}
    return usages;
  }

  function syncRefsFromTid() {
    return reconcileUsageRefs(collectUsagesFromTid());
  }

  function scrubDirtyRefsPublic() {
    var db = load();
    var changed = scrubDirtyRefs(db);
    if (changed) save(db);
    return { ok: true, changed: changed, refCount: (db.refs || []).length };
  }

  global.FormulaStore = {
    STORAGE_KEY: STORAGE_KEY,
    SAMPLE_CATS: SAMPLE_CATS,
    list: list,
    get: get,
    getVer: getVer,
    symbolStats: symbolStats,
    syncSymbolsWithExpr: syncSymbolsWithExpr,
    reconcileSymbols: reconcileSymbols,
    patchSymbols: patchSymbols,
    findDuplicate: findDuplicate,
    findByClause: findByClause,
    create: create,
    updateMeta: updateMeta,
    updateFormula: updateFormula,
    setStatus: setStatus,
    remove: remove,
    listRefs: listRefs,
    upsertRef: upsertRef,
    removeRef: removeRef,
    parseFormulaTag: parseFormulaTag,
    reconcileUsageRefs: reconcileUsageRefs,
    collectUsagesFromTid: collectUsagesFromTid,
    syncRefsFromTid: syncRefsFromTid,
    shieldNomMapping: shieldNomMapping,
    scrubDirtyRefs: scrubDirtyRefsPublic
  };
})(typeof window !== 'undefined' ? window : globalThis);
