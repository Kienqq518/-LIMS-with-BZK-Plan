/**
 * 新增 / 编辑试验项抽屉（样品数据页 · 试验项区块）
 *
 * 对齐 LIMS 检测标准库 V1.0 PRD §3.4.1「试验信息 Tab」与真实系统截图。
 * 本轮只做第一个 Tab（试验信息）；试验参数 / 标称值 / 结果判定 / 采集配置 留占位，
 * 等 Excel 契约定下来后按迭代计划补齐——那四个 Tab 的字段就是 Excel 的列，不能先猜。
 *
 * 宿主页面需提供：currentSample() / currentModel() / CAT_META / TREES / findNode / state
 */
(function (global) {
  'use strict';

  /* ── 字典（真实系统由【数据管理-数据字典】驱动，原型内先内置一份） ───────────── */
  var DICT = {
    // 与【数据管理-数据字典 lims_detect_category】统一：叫「型式试验」，不叫「型式检验」
    category: ['例行试验', '型式试验', '抽样试验', '委托检测', '出厂检验'],
    quality: ['A', 'B', 'C'],
    coreMode: ['随机选一芯', '每芯（包括复合线）', '每芯（只检测主线）', '整缆'],
    standards: [
      'GBT 3956-2008 电缆的导体',
      'GBT 12706.1-2020 额定电压1kV(Um=1.2kV)到35kV(Um=40.5kV)挤包绝缘电力电缆及附件 第1部分',
      'GBT 12706.2-2020 额定电压1kV(Um1.2kV)到35kV(Um40.5kV)挤包绝缘电力电缆及附件 第2部分',
      'GBT 12706.3-2020 额定电压1kV(Um=1.2kV)到35kV(Um=40.5kV)挤包绝缘电力电缆及附件 第3部分',
      'GBT 2951.11-2008 电缆和光缆绝缘和护套材料通用试验方法 第11部分',
      'GBT 2951.12-2008 电缆和光缆绝缘和护套材料通用试验方法 第12部分',
      'GBT 2951.21-2008 电缆和光缆绝缘和护套材料通用试验方法 第21部分',
      'GBT 3048.4-2025 电线电缆电性能试验方法 第4部分：导体直流电阻试验',
      'GBT 3048.5-2007 电线电缆电性能试验方法 第5部分：绝缘电阻试验',
      'GBT 3048.8-2025 电线电缆电性能试验方法 第8部分：交流电压试验',
      'GBT 3048.12-2007 电线电缆电性能试验方法 第12部分：局部放电试验',
      'GBT 18380.12-2022 电缆和光缆在火焰条件下的燃烧试验 第12部分',
      'DLT 802.1-2023 电力电缆导管技术条件 第1部分：总则',
      'DLT 802.3-2023 电力电缆导管技术条件 第3部分：实壁类塑料电缆导管'
    ],
    devices: [
      '2411020108 智能型数字电桥【QJ-36】',
      '2412030104 电缆保护管力学性能试验机【YWDW-100】',
      '2412060102 中高端高低温试验箱【YRD-150A】',
      '33225991 数显千分尺【(0~25)mm/0.001mm】',
      'DF291968 台式测厚仪【(0～12.7)mm/0.001mm】',
      'YBKC-02 数显卡尺【(0～300)mm/0.01mm】',
      'YBKC-03 数显卡尺【(0～300)mm/0.01mm】',
      'LX-05 微机控制电子万能试验机【LD26504】',
      'YM-WRH-01 电缆直流电阻快速测量系统-无人化版【YWZL-G 100】',
      'YM-WRH-02 全自动绝缘厚度测试仪（无人化版）【YWD-11F】',
      'YM-WRH-03 绝缘层机械性能智能测试系统-无人化版【YWL-5D】',
      'YM-WRH-04 电缆热延伸全自动检测系统-无人化版【YWH-6D】',
      'YM-WRH-05 电缆热收缩试验智能检测系统-无人化版【YRSC-200I】',
      'YM-WRH-07 热延伸试验箱【01】',
      'YH-04 电子密度天平',
      '3236 电子天平',
      'YH-03 维卡软化点测定仪'
    ]
  };

  function deviceOptions() {
    if (global.EquipStore && typeof EquipStore.tagLabelsEnabled === 'function') {
      var live = EquipStore.tagLabelsEnabled();
      if (live && live.length) return live;
    }
    return DICT.devices;
  }

  /* ── 试验信息种子：2026-04-15 按 wz 电力电缆 YJV / YJV22 编辑试验抽屉回填 ─ */
  var STD_12706_2 = 'GBT 12706.2-2020额定电压1kV(Um1.2kV)到35kV(Um40.5kV)挤包绝缘电力电缆及附件 第2部分：额定电压6kV(Um=7.2kV)到30kV(Um=36kV)电缆';
  var STD_2951_11 = 'GBT 2951.11-2008 电缆和光缆绝缘和护套材料通用试验方法 第11部分：通用试验方法——厚度和外形尺寸测量——机械性能试验';
  var STD_3956 = 'GBT 3956-2008 电缆的导体';
  var STD_2951_21 = 'GBT 2951.21-2008 电缆和光缆绝缘和护套材料通用试验方法 第21部分：弹性体混合料专用试验方法—耐臭氧试验－热延伸试验－浸矿物油试验';
  var STD_2951_13 = 'GBT 2951.13-2008电缆和光缆绝缘和护套材料通用试验方法 第13部分：通用试验方法-密度测定方法-吸水试验-收缩试验';
  var EQ = {
    bridge: '2411020108 智能型数字电桥【QJ-36】',
    wrh01: 'YM-WRH-01 电缆直流电阻快速测量系统-无人化版【YWZL-G 100】',
    wrh02: 'YM-WRH-02 全自动绝缘厚度测试仪（无人化版）【YWD-11F】',
    wrh03: 'YM-WRH-03 绝缘层机械性能智能测试系统-无人化版【YWL-5D】',
    wrh04: 'YM-WRH-04 电缆热延伸全自动检测系统-无人化版【YWH-6D】',
    wrh05: 'YM-WRH-05 电缆热收缩试验智能检测系统-无人化版【YRSC-200I】',
    wrh07: 'YM-WRH-07 热延伸试验箱【01】',
    ybkc02: 'YBKC-02 数显卡尺【(0～300)mm/0.01mm】',
    ybkc03: 'YBKC-03 数显卡尺【(0～300)mm/0.01mm】',
    df: 'DF291968 台式测厚仪【(0～12.7)mm/0.001mm】',
    lx05: 'LX-05 微机控制电子万能试验机【LD26504】',
    oven: '2412060102 中高端高低温试验箱【YRD-150A】',
    pipe: '2412030104 电缆保护管力学性能试验机【YWDW-100】'
  };
  var PRESET = {
    '导体直流电阻': {
      code: 'dcdz', fee: '5', quality: '',
      categories: ['抽样试验', '例行试验', '型式试验'],
      basis: [{ std: STD_12706_2, clause: '' }, { std: STD_3956, clause: '' }],
      deviceMode: '设备', devices: [EQ.wrh01, EQ.bridge],
      process: '',
      req: '每根导体在20℃下1km长度的直流电阻（R₂₀）不超过GB/T 3956表1/表2规定的相应最大值',
      remark: '', hasSubItems: false, subItems: [],
      makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 1, specimenCode: '',
      coreMode: '每芯（只检测主线）'
    },
    '结构尺寸检查— 导体&绝缘厚度&金属屏蔽': {
      code: 'jgcc1', fee: '0', quality: '',
      categories: ['型式试验', '抽样试验'],
      basis: [{ std: STD_2951_11, clause: '8.1' }, { std: STD_12706_2, clause: '17.4、17.5.1-2、17.11' }, { std: STD_3956, clause: '' }],
      deviceMode: '设备', devices: [EQ.ybkc02, EQ.wrh03, EQ.df],
      process: '1.试验项-导体：导体结构-目视判断；导体单丝根数-非实心导体时逐根计数；导体直径-用游标卡尺或千分尺测量。\n2.绝缘厚度测量：沿轴向截取约100mm试样，按GB/T 2951.11第8.1节制备横截面，沿圆周均匀取6点测厚。\n3.金属屏蔽：截取约100mm试样暴露金属屏蔽层；测铜带厚度3处、铜带宽度与搭盖宽度各3处。',
      req: '导体：符合GB/T 3956规定；绝缘：最小厚度≥标称值×90%-0.1mm【第17.5.2节式(4)】；偏心率(t_max-t_min)/t_max≤0.15【式(5)】；铜带屏蔽：搭盖率平均值≥15%且每处≥5%；铜带厚度最小值≥标称值×90%；',
      remark: '',
      hasSubItems: true,
      subItems: [
        { name: '导体', code: 'jgcc1_cond', req: '符合GB/T 3956规定；' },
        { name: '绝缘厚度测量', code: 'jgcc1_t', req: '最小厚度≥标称值×90%-0.1mm【第17.5.2节式(4)】；偏心率(t_max-t_min)/t_max≤0.15【式(5)】' },
        { name: '金属屏蔽', code: 'jgcc1_p', req: '铜带屏蔽：搭盖率平均值≥15%且每处≥5%；铜带厚度最小值≥标称值×90%；' }
      ],
      makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 1, specimenCode: '',
      coreMode: '每芯（只检测主线）'
    },
    '结构尺寸检查— 导体&绝缘厚度': {
      code: 'jgcc1', fee: '12', quality: '',
      categories: ['型式试验', '抽样试验', '例行试验'],
      basis: [
        { std: STD_2951_11, clause: '8.1' },
        { std: STD_12706_2, clause: '17.4、17.5.1-2、17.11' },
        { std: STD_3956, clause: '' }
      ],
      deviceMode: '设备', devices: [EQ.wrh02, EQ.wrh03, EQ.ybkc02, EQ.ybkc03, EQ.df],
      process: '1.试验项-导体：\n导体结构-目视判断，从下拉选项中选择：实心导体 / 非紧压绞合圆形 / 紧压绞合圆形。导体单丝根数-非实心导体时，逐根计数单丝总数。导体直径-用游标卡尺或千分尺测量导体外径。\n2.试验项：绝缘厚度测量：\n沿轴向截取约 100mm 试样，按 GB/T 2951.11—2008 第8.1节制备横截面（截面需平整，切口垂直于轴向）。取 max(3根, 总芯数×10%) 中较大值（最少3根）。每根选取的绝缘线芯为 1个样段，每样段截取 1个试样。在制备好的横截面上，沿圆周均匀取6个测量点，使用投影仪或显微测厚仪逐点测量绝缘厚度 tᵢ（i=1~6），每点保留2位小数。',
      req: '导体：符合GB/T 3956规定；绝缘：最小厚度≥标称值×90%-0.1mm【第17.5.2节式(4)】；偏心率(t_max-t_min)/t_max≤0.15【式(5)】；',
      remark: '',
      hasSubItems: true,
      subItems: [
        { name: '导体', code: 'jgcc1_cond', req: '符合GB/T 3956规定；' },
        { name: '绝缘厚度测量', code: 'jgcc1_t', req: '最小厚度≥标称值×90%-0.1mm【第17.5.2节式(4)】；偏心率(t_max-t_min)/t_max≤0.15【式(5)】' }
      ],
      makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 1, specimenCode: '',
      coreMode: '每芯（只检测主线）'
    },
    '结构尺寸检查— 金属屏蔽': {
      code: 'jgcc2', fee: '0', quality: '',
      categories: ['型式试验', '抽样试验'],
      basis: [{ std: STD_12706_2, clause: '' }],
      deviceMode: '目测', devices: [],
      process: '截取约100mm试样暴露金属屏蔽层；测铜带厚度3处；按标准在样品上选5个连续节距，分别测量铜带宽度与搭盖宽度各5处；计算厚度最小值、宽度均值、五处搭盖率及平均值/最小值。',
      req: '铜带屏蔽：搭盖率平均值≥15%且每处≥5%；铜带厚度最小值≥标称值×90%（搭盖率测试结果取5次最小值）',
      remark: '铜芯：YJV、YJY；铝芯：YJLV、YJLY（无铠装，金属屏蔽单独成项）',
      hasSubItems: false, subItems: [],
      makeSample: true, sampleSegments: 1, segFlag: false, specimenQty: 1, specimenCode: '',
      coreMode: '整缆'
    },
    '结构尺寸检查— 非金属护套&钢带铠装': {
      code: 'jgcc3b', fee: '0', quality: '',
      categories: ['型式试验', '抽样试验'],
      basis: [
        { std: STD_2951_11, clause: '8.2' },
        { std: STD_12706_2, clause: '13,14.3,17.7-17.8,附录A' }
      ],
      deviceMode: '设备', devices: [EQ.ybkc02],
      process: '整缆截取约 100mm 试样，逐层剥开外护套，暴露钢带铠装层进行子项1测量；另制备截面用于外护套厚度测量（子项2）。检测对象为整缆，试样数量为 1个。\n金属铠装（钢带厚度）：\n使用具有两个直径 5mm 平测头、精度 ±0.01mm 的千分尺，沿圆周方向均匀选取 3处，逐处测量钢带厚度 t_a，保留 2位小数。\n对带宽 ≤40mm 的钢带，在宽度中央测量厚度；对更宽的带子，在距每一边缘 20mm 处测量，取平均值作为钢带厚度。（依据 GB/T 12706 第17.7.2节）\n非金属护套厚度：\n在制备好的整缆横截面上，沿圆周方向均匀选取 6个测量点，使用投影仪或显微测厚仪逐点测量外护套厚度 tₛᵢ（i=1~6），保留 2位小数。',
      req: '子项1（金属铠装—钢带）：\n钢带铠装标称厚度依据 GB/T 12706.2—2020 表11，按铠装前假设直径 D_A 查取（≤30mm→0.2mm；>30mm~≤70mm→0.5mm；>70mm→0.8mm）。钢带平均厚度实测值 t_a_avg 不应小于标称厚度的 90%，即 t_a_avg ≥ t_b × 90%。出处：GB/T 12706.2—2020 第17.8节。\n子项2（非金属护套）：\n外护套标称厚度 t_os 按公式 t_os = 0.035 × D_os + 1.0（mm）计算，3芯电缆计算值小于1.8mm时取1.8mm。外护套厚度最小测量值 t_s,min 不应小于规定标称值的80%再减去0.2mm，即 t_s,min ≥ t_os × 80% - 0.2（mm）。出处：GB/T 12706.2—2020 第14.3节、第17.5.3节、附录A。',
      remark: '铜芯：YJV22、YJV23；铝芯：YJLV22（钢带铠装代号22/23）',
      hasSubItems: true,
      subItems: [
        { name: '金属铠装', code: 'jgcc3b_kz', req: '钢带平均厚度 t_a_avg ≥ 标称厚度 t_b × 90%；间隙率平均值 ≤ 钢带铠装最大允许间隙率（≤50%）' },
        { name: '非金属护套厚度测量', code: 'jgcc3b_hthdcl', req: '外护套最小厚度 t_s,min ≥ t_os × 80% - 0.2mm' }
      ],
      makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 1, specimenCode: '',
      coreMode: '整缆'
    },
    'XLPE绝缘的收缩试验': {
      code: 'sssy', fee: '0', quality: '',
      categories: ['型式试验'],
      basis: [{ std: STD_2951_13, clause: '10' }, { std: STD_12706_2, clause: '19.18' }],
      deviceMode: '设备', devices: [EQ.wrh05, EQ.oven],
      process: '多芯电缆线芯数： 取 max(3根, 总芯数×10%) 中的较大值，每根绝缘线芯为 1个样段。试样数量： 每样段取 1个试样，在同一试样两端分别测量收缩量。\n按 GB/T 2951.13—2008 第10章制备试样：从绝缘线芯上剥去导体，制成绝缘管试样，长度约 250mm，两端各留 ≥25mm 的绝缘露出量。在绝缘管上标记标志间长 L₀ = 200 mm（两标志线距离），标志线应清晰、垂直于轴向。\n试验过程第一步：放入烘箱处理：将制备好的绝缘管试样（悬空放置，不受约束）放入已升温至 130±3℃ 的烘箱中，保持 1小时。\n第二步：处理后测量：从烘箱取出后，立即（趁热或冷却至室温后）测量两标志线之间的处理后标志间长 L₁，保留 1位小数（mm）。',
      req: '每端收缩量最大值 ≤ 4mm；出处：GB/T 12706.2—2020 第19.18.2节、表15 XLPE列',
      remark: '',
      hasSubItems: false, subItems: [],
      makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 1, specimenCode: '',
      coreMode: '每芯（只检测主线）'
    },
    '老化前绝缘的机械性能试验': {
      code: 'lhjx_insul', fee: '0', quality: '',
      categories: ['型式试验'],
      basis: [{ std: STD_12706_2, clause: '19.5' }, { std: STD_2951_11, clause: '9.1' }],
      deviceMode: '设备', devices: [EQ.lx05],
      process: '多芯电缆线芯数： 取 max(3根, 总芯数×10%) 中的较大值，最少取3根，每根绝缘线芯为1个样段。试样数量： 每个样段裁制 5个 哑铃型试片，取中间值用于判定。\n按 GB/T 2951.11—2008 第9.1节制备哑铃型试片：\n从绝缘线芯上剥取绝缘层，裁制哑铃型试片（标准哑铃型，标距长度 L₀ = 20 mm，哑铃宽度约4mm）。\n预处理： 试片在室温 23±5℃ 环境下静置不少于 16小时，然后进行拉伸试验。\n测量过程：第一步：尺寸测量\n试样宽度 L1（每组5片共测1次）：任意选取3个试件分别测量宽度，取 最小值 作为该组哑铃试件的宽度，保留1位小数。\n试样厚度 H（5片各测3次）：在每个试件拉伸区域内测量3处厚度，取 最小值 作为该试件厚度，保留1位小数。\n第二步：拉伸试验\n将哑铃试片夹持于拉力试验机，以 250±50 mm/min 的速度拉伸至断裂，逐片记录：\n断裂时最大力 F（N），保留1位小数；\n断裂时标距长度 L（mm），保留1位小数；',
      req: '老化前：抗张强度中间值≥12.5 N/mm²；断裂伸长率中间值≥200%（依据表20）',
      remark: '',
      hasSubItems: false, subItems: [],
      makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 5, specimenCode: '',
      coreMode: '每芯（只检测主线）'
    },
    '非金属护套老化前的机械性能试验': {
      code: 'lhjx_sheath', fee: '0', quality: '',
      categories: ['型式试验'],
      basis: [{ std: STD_2951_11, clause: '9.2' }, { std: STD_12706_2, clause: '19.6' }],
      deviceMode: '设备', devices: [EQ.lx05],
      process: '取样对象为整缆，取 1个样段，从成品电缆外护套上截取。\n特别说明： 若同时需进行老化后护套机械性能试验，需老化处理的试件应取自紧靠未老化试件后面的一段，老化与未老化试件的拉力试验应连续进行。\n按 GB/T 2951.11—2008 第9.2节从外护套材料上裁制哑铃型试片（标距 L₀ = 20 mm，哑铃宽度约4mm）。\n预处理： 试片在 23±5℃ 环境下静置不少于 16小时，然后进行拉伸试验。\n试样数量： 每样段制备 5个 哑铃型试片，取中间值用于判定。\n测量过程第一步：尺寸测量：\n试样宽度 W（每组5片共测1次）：任意选取 3个试件分别测量宽度，取最小值作为该组哑铃试件的宽度，保留1位小数。\n试样厚度 H（5片各测3次）：在每个试件拉伸区域内测量3处厚度，取最小值作为该试件厚度，保留1位小数。\n第二步：拉伸试验：\n将哑铃试片夹持于拉力试验机，按对应护套材质的速度拉伸至断裂，逐片记录：断裂时最大力 F（N），保留1位小数；断裂时标距长度 L（mm），保留1位小数；',
      req: '老化前：护套抗张强度和断裂伸长率中间值不低于表21规定（依据护套混合料类型：ST₁/ST₂/ST₃/ST₇/ST₈/SE₁分别对应不同限值）；出处：第19.6.4节、表21',
      remark: '',
      hasSubItems: false, subItems: [],
      makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 5, specimenCode: '',
      coreMode: '整缆'
    },
    '落锤冲击': {
      code: 'lc', fee: '0', quality: 'A',
      categories: ['型式试验', '抽样试验'],
      basis: [{ std: 'DLT 802.3-2023 电力电缆导管技术条件 第3部分：实壁类塑料电缆导管', clause: '6.5.4' }],
      deviceMode: '设备', devices: [EQ.pipe],
      process: '截取 (200±10) mm 试样 10 根，按规定锤型与落高各冲击一次，逐根记录是否破裂。',
      req: '取10个试样，每个冲击一次，至少9个不破裂',
      remark: '', hasSubItems: false, subItems: [],
      makeSample: true, sampleSegments: 1, segFlag: false, specimenQty: 10, specimenCode: '',
      coreMode: ''
    },
    '非金属护套老化前机械性能': {
      code: 'fjslh', fee: '0', quality: '',
      categories: ['型式试验'],
      basis: [{ std: STD_2951_11, clause: '9.2' }, { std: STD_12706_2, clause: '19.6' }],
      deviceMode: '设备', devices: [EQ.lx05],
      process: '取样对象为整缆，取 1个样段，从成品电缆外护套上截取。\n按 GB/T 2951.11—2008 第9.2节从外护套材料上裁制哑铃型试片（标距 L₀ = 20 mm）。',
      req: '抗张强度中间值≥12.5 N/mm²；断裂伸长率中间值≥150%', remark: '',
      hasSubItems: false, subItems: [],
      makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 5, specimenCode: '',
      coreMode: '整缆'
    },
    'XLPE绝缘的热延伸试验': {
      code: 'rysj', fee: '0', quality: '',
      categories: ['抽样试验', '型式试验', '例行试验'],
      basis: [{ std: STD_12706_2, clause: '19.10' }, { std: STD_2951_21, clause: '8' }],
      deviceMode: '设备', devices: [EQ.wrh07, EQ.wrh04],
      process: '多芯电缆线芯数： 取 max(3根, 总芯数×10%) 中的较大值，每根绝缘线芯为 1个样段。试样数量： 每样段制备 2个 哑铃型试条，取 平均值用于判定。\n按 GB/T 2951.21—2008 第8.1节（6~30kV）/ 第9.1节（1kV/3kV）从绝缘层上制备哑铃型试条：标距长度 L₀ = 20 mm/试条宽度约 4 mm/在试条中部标记原始标距。\n测量过程第一步：试片尺寸测量：\n试片宽度 W： 在每片中部量1次，保留1位小数。试片厚度 H： 在每片拉伸区域内量3处，取最小值 H_min，用于计算实际施加负荷，保留1位小数。计算试片截面积：A₀ = W × H_min，据此确定实际悬挂砝码质量（F = 0.20 × A₀ N）。\n第二步：测量施加负荷前标距：试条放入已升温至 200±3℃ 的烘箱，预热 ≥15 min 后，在烘箱内测量每根试条的施加负荷前标距 L₀，保留1位小数。\n第三步：施加负荷并测量负荷下标距，根据各试条截面积挂上对应砝码，在烘箱内保持负荷 15 min，在烘箱内直接测量每根试条的施加负荷后标距 L₁，保留1位小数。\n第四步：冷却后测量永久标距，卸去负荷，将试条在室温下自然冷却 ≥5 min 后，测量每根试条的冷却后标距 L₂，保留1位小数。',
      req: '①负荷下最大伸长率 ≤ 175%；②冷却后最大永久伸长率 ≤ 15%；出处：GB/T 12706.2—2020 表15 XLPE列',
      remark: '仅适用YJ系列',
      hasSubItems: false, subItems: [],
      makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 2, specimenCode: '',
      coreMode: '每芯（只检测主线）'
    },
    '结构尺寸检查— 非金属护套': {
      code: 'jgcc3a', fee: '0', quality: '',
      categories: ['抽样试验', '型式试验', '例行试验'],
      basis: [{ std: STD_12706_2, clause: '14.3,17.5.3,附录A' }, { std: STD_2951_11, clause: '8.2' }],
      deviceMode: '设备', devices: [EQ.ybkc02],
      process: '整缆截取约 100mm 试样，制备截面用于外护套厚度测量。检测对象为整缆，试样数量为 1个。\n在制备好的整缆横截面上，沿圆周方向均匀选取 6个测量点，使用投影仪或显微测厚仪逐点测量外护套厚度 tₛᵢ（i=1~6），保留 2位小数。',
      req: '外护套标称厚度 t_os 按公式 t_os = 0.035 × D_os + 1.0（mm）计算，3芯电缆计算值小于1.8mm时取1.8mm。无铠装电缆的 D_os 取内衬层假设直径 D_B。外护套厚度最小测量值 t_s,min 不应小于规定标称值的80%再减去0.2mm，即 t_s,min ≥ t_os × 80% - 0.2（mm）。出处：GB/T 12706.2—2020 第14.3节、第17.5.3节、附录A。',
      remark: '铜芯：YJV、YJY；铝芯：YJLV、YJLY（无铠装）',
      hasSubItems: false, subItems: [],
      makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 1, specimenCode: '',
      coreMode: '整缆'
    },
    /* 第一种配法：试样数量=端数 → 检测页多行；测量参数只配一套 */
    '线缆成组直流电阻试验': {
      code: 'jdxcz', fee: '120', quality: '',
      categories: ['例行试验'],
      basis: [{ std: 'DLT 1476-2023 电力安全工器具预防性试验规程', clause: '5.2.3.3 / 5.1.9.3.1 表16' }],
      deviceMode: '设备', devices: [],
      process: '采用电流—电压表法（直流电压降法），试验电流≥30A。环境 5℃~35℃、电缆温平衡后：每次取两个接线鼻，拉直测长度与直流电阻，算每米电阻；按端换行逐对测完。\n第一种配置：试样数量=端数（常见 3：接地端－A/B/C），检测页一行一端。',
      req: '各端每米直流电阻均小于表16对应截面限值（试验电流≥30A）',
      remark: '第一种：试样数量驱动多行；第二种才是试样数量=1、一行塞齐多端参数',
      hasSubItems: false, subItems: [],
      makeSample: true, sampleSegments: 1, segFlag: true, specimenQty: 3, specimenCode: '',
      coreMode: ''
    }
  };
  /* 线上偶发无空格写法，别名到同一份种子 */
  PRESET['结构尺寸检查—导体&绝缘厚度&金属屏蔽'] = PRESET['结构尺寸检查— 导体&绝缘厚度&金属屏蔽'];
  PRESET['结构尺寸检查—导体&绝缘厚度'] = PRESET['结构尺寸检查— 导体&绝缘厚度'];
  PRESET['结构尺寸检查 — 金属屏蔽'] = PRESET['结构尺寸检查— 金属屏蔽'];
  PRESET['结构尺寸检查—金属屏蔽'] = PRESET['结构尺寸检查— 金属屏蔽'];
  PRESET['结构尺寸检查—非金属护套&钢带铠装'] = PRESET['结构尺寸检查— 非金属护套&钢带铠装'];
  PRESET['结构尺寸检查—非金属护套'] = PRESET['结构尺寸检查— 非金属护套'];

  var DEFAULTS = {
    code: '', fee: '0', quality: '', categories: [],
    basis: [{ std: '', clause: '' }],
    deviceMode: '目测', devices: [],
    process: '', req: '', remark: '',
    hasSubItems: false, subItems: [],
    makeSample: false, sampleSegments: 1, segFlag: true, specimenQty: 1, specimenCode: '',
    coreMode: ''
  };

  /* 试验编码由后端生成，前端只回显、不允许人工编制。
   * 原型内用「已知名称映射 + 冲突加后缀」模拟，真实生成规则待与后端对齐（已列入下个迭代）。 */
  var CODE_BY_NAME = {
    '导体直流电阻': 'dcdz', '导体直流电阻测量': 'dcdzcl', '结构尺寸检查— 导体&绝缘厚度&金属屏蔽': 'jgcc',
    '结构尺寸检查— 导体&绝缘厚度': 'jgcc1', '结构尺寸检查— 金属屏蔽': 'jgcc2',
    '结构尺寸检查— 非金属护套': 'jgcc3a', '结构尺寸检查— 非金属护套&钢带铠装': 'jgcc3b',
    '老化前绝缘的机械性能': 'lhqjy', '老化前绝缘的机械性能试验': 'lhjx_insul',
    '非金属护套老化前机械性能': 'fjslh', '非金属护套老化前的机械性能试验': 'fjslh',
    'XLPE绝缘的热延伸试验': 'rexys', 'XLPE绝缘的收缩试验': 'sssy',
    '局部放电试验': 'jufd', '交流耐压试验': 'jlny',
    '绝缘电阻测量': 'jydc', '铠装层连续性试验': 'kzcxlx', '外观及尺寸': 'wgcc',
    '环刚度试验': 'hgd', '环刚度': 'hgd', '扁平试验': 'bp', '冲击试验': 'sj',
    '热变形试验': 'rbx', '压扁试验': 'yb', '落锤冲击': 'lc', '密度测量': 'mdcl',
    '颜色外观检查': 'yswg', '尺寸检查': 'cc', '维卡软化温度': 'wkrh',
    '密度比表面积': 'mdbmj', '标准稠度用水量': 'bzcdysl', '凝结时间': 'njsj',
    '安定性': 'adx', '胶砂强度': 'jsq',
    '线缆成组直流电阻试验': 'jdxcz', '外观检查': 'wgjc',
    '接地操作杆工频耐压试验': 'jdcgzgy', '接地操作杆直流耐压试验': 'jdcgzzl'
  };
  function genTestCode(name, taken) {
    var base = CODE_BY_NAME[String(name || '').trim()];
    if (!base) {   // 名称不在已知映射里：走大类内流水号
      var i = taken.length + 1, seq;
      do { seq = 'sys' + String(i++).padStart(3, '0'); } while (taken.indexOf(seq) >= 0);
      return seq;
    }
    var code = base, n = 1;
    while (taken.indexOf(code) >= 0) { n++; code = base + '_' + n; }
    return code;
  }
  function codeField(val) {
    return '<div class="tid-locked"><input type="text" value="' + esc(val) + '" disabled placeholder="保存后由系统自动生成" />' +
      '<div class="tid-locked-hint"><i class="fa fa-lock"></i> 系统自动生成，不可人工编制</div></div>';
  }

  var TID = { state: null, testIdx: -1, tab: 'info' };
  global.TID = TID;
  TID.PRESET = PRESET;
  TID.CODE_BY_NAME = CODE_BY_NAME;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function $(id) { return document.getElementById(id); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ── 从宿主页面取上下文 ─────────────────────────────────────────── */
  function context() {
    var out = { catName: '-', path: '-', sampleName: '-', modelName: '-', tests: [], sample: null, model: null, sampleId: '', modelCode: '' };
    try {
      var sample = global.currentSample();
      var pageState = global.state;
      out.sample = sample;
      out.sampleId = pageState && pageState.selectedId ? String(pageState.selectedId) : '';
      out.tests = sample.tests || [];
      var meta = global.CAT_META && pageState ? global.CAT_META[pageState.cat] : null;
      out.catName = meta ? meta.name : '-';
      if (pageState && global.TREES && global.findNode) {
        var node = global.findNode(global.TREES[pageState.cat], pageState.selectedId);
        var labels = [];
        (function walk(nodes, trail) {
          for (var i = 0; i < (nodes || []).length; i++) {
            var n = nodes[i], t = trail.concat([n.label]);
            if (n.id === pageState.selectedId) { labels = t; return true; }
            if (walk(n.children, t)) return true;
          }
          return false;
        })(global.TREES[pageState.cat], []);
        if (labels.length > 1) labels.pop();   // 叶子就是样品本身，路径只到父级
        out.path = labels.length ? labels.join('/') : (node ? node.label : '-');
      }
      out.sampleName = sample.name || '-';
      var diffYes = sample.diffModel === '是' && sample.models && sample.models.length;
      if (diffYes) {
        var model = global.currentModel(sample);
        out.model = model;
        out.modelCode = model ? String(model.code || '') : '';
        out.tests = (model && model.tests) || [];
        out.modelName = model ? (model.code + (model.name ? '（' + model.name + '）' : '')) : '-';
      } else {
        out.modelName = '—（该样品不区分型号）';
      }
    } catch (e) { /* 宿主未就绪时保持占位 */ }
    return out;
  }

  function currentTests() {
    var ctx = TID.ctx;
    return ctx.model ? (ctx.model.tests = ctx.model.tests || []) : (ctx.sample.tests = ctx.sample.tests || []);
  }

  function loadState(idx) {
    var tests = idx >= 0 ? currentTests() : [];
    var t = tests[idx];
    var base = clone(DEFAULTS);
    if (t && PRESET[t.name]) base = clone(PRESET[t.name]);
    base.name = t ? t.name : '';
    if (t) {
      if (t.code) base.code = t.code;   // 回显系统已生成的编码（只读）
      if (t.quality) base.quality = t.quality;
      if (t.category && !base.categories.length) {
        base.categories = String(t.category).split(/[、,]/).filter(function (x) { return x; });
      }
      var hit = !!PRESET[t.name];
      if (!hit || !base.basis.length) base.basis = [{ std: t.basis || '', clause: '' }];
      if (!hit && t.req) base.req = t.req;
      if (t.price != null) base.fee = String(t.price);
      /* 列表种子 qty ↔ 试验信息「试样数量」：第一种多行配法靠这里驱动检测页行数 */
      if (t.qty != null && t.qty !== '') {
        var q = parseInt(t.qty, 10);
        if (!isNaN(q) && q >= 1) base.specimenQty = q;
      }
      base.enabled = t.on !== false;
    } else {
      base.enabled = true;
    }
    if (!base.coreMode) {
      var s = TID.ctx.sample || {};
      base.coreMode = (s.isCable && s.cableStruct === '多芯') ? '每芯（只检测主线）' : '';
    }
    return base;
  }

  TID.context = function () { return context(); };

  /* 下游页面（试验检测 / 审核）无界面装载：与打开抽屉同一套种子 + 持久化回放 */
  TID.loadConfig = function (ctx, idx) {
    var prev = { ctx: TID.ctx, state: TID.state, testIdx: TID.testIdx };
    TID.ctx = ctx;
    TID.testIdx = idx;
    try {
      TID.state = loadState(idx);
      if (global.TIDPersist && typeof TIDPersist.apply === 'function') TIDPersist.apply(TID.state, TID.ctx);
      TID.state.wholeCable = TID.state.coreMode === '整缆';
      if (global.TIDP && TIDP.ensureControls) TIDP.ensureControls();
      if (global.TIDM && TIDM.groups) {
        ['m', 'c'].forEach(function (k) {
          TIDM.groups(k).forEach(function (g) { (g.params || []).forEach(TIDM.normalizeVisibility); });
        });
      }
      if (global.TIDN && TIDN.ensureGroups) TIDN.ensureGroups();
      if (global.TIDJ && TIDJ.ensureAll) TIDJ.ensureAll();
      return TID.state;
    } finally {
      TID.ctx = prev.ctx; TID.state = prev.state; TID.testIdx = prev.testIdx;
    }
  };

  /* ── 渲染 ───────────────────────────────────────────────────────── */
  function ensureShell() {
    if ($('tidMask')) return;
    var wrap = document.createElement('div');
    wrap.innerHTML =
      '<div class="tid-mask" id="tidMask" data-annotate="test-item-drawer">' +
      '  <div class="tid-drawer" role="dialog" aria-modal="true" aria-labelledby="tidTitle">' +
      '    <div class="tid-head"><h3 id="tidTitle">编辑试验</h3>' +
      '      <button type="button" class="tid-close" onclick="TID.close()" aria-label="关闭">✕</button></div>' +
      '    <div class="tid-context" id="tidCtx"></div>' +
      '    <div class="tid-tabs" id="tidTabs"></div>' +
      '    <div class="tid-body" id="tidBody"></div>' +
      '    <div class="tid-foot">' +
      '      <button type="button" class="btn-outline" onclick="TID.close()">取 消</button>' +
      '      <button type="button" class="btn-save" onclick="TID.submit()">提 交</button>' +
      '    </div>' +
      '  </div>' +
      '</div>';
    document.body.appendChild(wrap);
    $('tidMask').addEventListener('mousedown', function (e) { if (e.target === $('tidMask')) TID.close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('tidMask').classList.contains('open')) TID.close(); });
  }

  var TABS = [['info', '试验信息'], ['param', '试验参数'], ['nominal', '标称值'], ['judge', '结果判定'], ['collect', '采集配置']];

  function renderTabs() {
    $('tidTabs').innerHTML = TABS.map(function (t) {
      return '<div class="tid-tab' + (TID.tab === t[0] ? ' active' : '') + '" onclick="TID.switchTab(\'' + t[0] + '\')">' + t[1] + '</div>';
    }).join('');
  }

  function renderCtx() {
    var c = TID.ctx;
    $('tidCtx').innerHTML =
      '<div class="ttl"><i class="fa fa-info-circle"></i>基本信息</div>' +
      '<div><span class="kv">样品分类：<b>' + esc(c.path) + '</b></span>' +
      '<span class="kv">样品名称：<b>' + esc(c.sampleName) + '</b></span>' +
      ((c.sample && c.sample.agri)
        ? '<span class="kv">方法基质：<b>' + esc(c.sample.methodMatrix || '—') + '</b></span></div>'
        : '<span class="kv">型号：<b>' + esc(c.modelName) + '</b></span></div>') +
      '<div><span class="kv">试验项：<b>' + esc(TID.state.name || '新增试验') + '</b></span></div>';
  }

  function lab(text, req) {
    return '<div class="lab">' + (req ? '<span class="req">*</span>' : '') + text + '：</div>';
  }
  function item(label, req, ctlHtml, full) {
    return '<div class="tid-item' + (full ? ' tid-full' : '') + '">' + lab(label, req) + '<div class="ctl">' + ctlHtml + '</div></div>';
  }
  function clearable(id, val, ph, onchange) {
    return '<div class="tid-clearable"><input type="text" id="' + id + '" value="' + esc(val) + '" placeholder="' + (ph || '请输入') + '"' +
      (onchange ? ' oninput="' + onchange + '"' : '') + ' />' +
      '<button type="button" class="clr" title="清除" onclick="TID.clearInput(\'' + id + '\')">✕</button></div>';
  }
  function radios(name, opts, cur, handler, disabledOne) {
    return '<div class="tid-radios">' + opts.map(function (o) {
      var dis = disabledOne && disabledOne.indexOf(o) >= 0;
      return '<label' + (dis ? ' class="disabled"' : '') + '><input type="radio" name="' + name + '" value="' + esc(o) + '"' +
        (String(o) === String(cur) ? ' checked' : '') + (dis ? ' disabled' : '') +
        ' onchange="' + handler + '(\'' + esc(o) + '\')" />' + esc(o) + '</label>';
    }).join('') + '</div>';
  }

  /* 多选：检测类别 / 检测设备 */
  function msel(id, selected, options, placeholder) {
    var tags = (selected || []).map(function (v) {
      return '<span class="tid-tag"><span title="' + esc(v) + '">' + esc(v) + '</span><i class="fa fa-times" onclick="event.stopPropagation();TID.msRemove(\'' + id + '\',\'' + esc(v) + '\')"></i></span>';
    }).join('');
    return '<div class="tid-msel" id="' + id + '" onclick="TID.msToggle(\'' + id + '\')">' +
      (tags || '<span class="ph">' + (placeholder || '请选择') + '</span>') +
      '<i class="fa fa-angle-down caret"></i>' +
      '<div class="tid-pop" id="' + id + '_pop" onclick="event.stopPropagation()">' +
      options.map(function (o) {
        var sel = (selected || []).indexOf(o) >= 0;
        return '<div class="tid-opt' + (sel ? ' sel' : '') + '" onclick="TID.msPick(\'' + id + '\',\'' + esc(o) + '\')">' +
          '<span>' + esc(o) + '</span><i class="fa fa-check ck"></i></div>';
      }).join('') + '</div></div>';
  }
  function refreshMsel(id) {
    var box = $(id);
    if (!box) return;
    var key = id === 'tidCategories' ? 'categories' : 'devices';
    var opts = id === 'tidCategories' ? DICT.category : deviceOptions();
    var ph = id === 'tidCategories' ? '请选择' : '请选择检测设备';
    var popOpen = box.classList.contains('open');
    box.outerHTML = msel(id, TID.state[key], opts, ph);
    if (popOpen) { $(id).classList.add('open'); $(id + '_pop').classList.add('open'); }
  }

  function basisChoices() {
    var sample = TID.ctx && TID.ctx.sample;
    if (sample && sample.agri) return ['GB 23200.113-2018'];
    return DICT.standards;
  }

  function basisTable() {
    var rows = TID.state.basis.map(function (b, i) {
      return '<tr><td><select onchange="TID.editBasis(' + i + ',\'std\',this.value)">' +
        '<option value="">请选择标准文件</option>' +
        basisChoices().map(function (s) { return '<option value="' + esc(s) + '"' + (s === b.std ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') +
        (b.std && basisChoices().indexOf(b.std) < 0 ? '<option value="' + esc(b.std) + '" selected>' + esc(b.std) + '</option>' : '') +
        '</select></td>' +
        '<td style="width:22%"><input type="text" value="' + esc(b.clause) + '" placeholder="请输入" oninput="TID.editBasis(' + i + ',\'clause\',this.value)" /></td>' +
        '<td style="width:64px"><span class="op-del" title="移除" onclick="TID.delBasis(' + i + ')">−</span></td></tr>';
    }).join('');
    return '<div class="tid-sub" data-annotate="test-basis"><table><thead><tr>' +
      '<th>标准文件</th><th>章节</th>' +
      '<th style="width:64px">操作<span class="op-add" title="添加" onclick="TID.addBasis()">＋</span></th>' +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="3" class="tid-locked">暂无试验依据，点右上 ＋ 添加</td></tr>') +
      '</tbody></table></div>';
  }

  function subItemTable() {
    var rows = TID.state.subItems.map(function (s, i) {
      return '<tr><td style="width:20%"><input type="text" value="' + esc(s.name) + '" placeholder="请输入" oninput="TID.editSub(' + i + ',\'name\',this.value)" /></td>' +
        '<td><div class="tid-locked"><input type="text" value="' + esc(s.code) + '" disabled placeholder="保存后由系统自动生成" /></div></td>' +
        '<td class="cell-long" title="' + esc(s.req) + '"><input type="text" value="' + esc(s.req) + '" placeholder="请输入" oninput="TID.editSub(' + i + ',\'req\',this.value)" /></td>' +
        '<td style="width:64px"><span class="op-del" title="移除" onclick="TID.delSub(' + i + ')">−</span></td></tr>';
    }).join('');
    return '<div class="tid-sub" data-annotate="test-subitems"><table><thead><tr>' +
      '<th><span class="req">*</span>试验子项</th><th>试验编码</th><th>标准要求</th>' +
      '<th style="width:64px">操作<span class="op-add" title="添加" onclick="TID.addSub()">＋</span></th>' +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="4" class="tid-locked">暂无试验子项</td></tr>') + '</tbody></table></div>';
  }

  function stepper(id, val, min, handler) {
    return '<span class="tid-step"><button type="button" onclick="TID.step(\'' + id + '\',-1,' + min + ')">−</button>' +
      '<input type="text" id="' + id + '" value="' + val + '" oninput="' + handler + '(this.value)" />' +
      '<button type="button" onclick="TID.step(\'' + id + '\',1,' + min + ')">＋</button></span>';
  }

  function coreModeRow() {
    var s = TID.ctx.sample || {};
    // 联动：仅当样品「是否电缆=是」且「电缆结构=多芯」时出现（截图 图9/图10 → 图12 单芯时隐藏）
    if (!(s.isCable && s.cableStruct === '多芯')) return '';
    return item('多芯电缆试验线芯数', true, radios('tidCore', DICT.coreMode, TID.state.coreMode, 'TID.setCore'), true);
  }

  function makeSampleRows() {
    var st = TID.state;
    if (!st.makeSample) {
      return item('试样类别代码', false, '<input type="text" value="' + esc(st.specimenCode) + '" placeholder="请输入" oninput="TID.set(\'specimenCode\',this.value)" />');
    }
    return '<div class="tid-item"><div class="lab">样段：</div><div class="ctl"><div class="tid-inline">' +
      stepper('tidSeg', st.sampleSegments, 1, 'TID.setSeg') +
      '<input type="checkbox" class="flag" title="启用样段" ' + (st.segFlag ? 'checked' : '') + ' onchange="TID.set(\'segFlag\',this.checked)" />' +
      '</div></div></div>' +
      item('试样数量', true, stepper('tidQty', st.specimenQty, 1, 'TID.setQty')) +
      item('试样类别代码', false, '<input type="text" value="' + esc(st.specimenCode) + '" placeholder="请输入" oninput="TID.set(\'specimenCode\',this.value)" />');
  }

  function renderInfo() {
    var st = TID.state;
    var html = '<div class="tid-grid">' +
      item('试验名称', true, clearable('tidName', st.name, '请输入', 'TID.set(\'name\',this.value)')) +
      item('试验编码', false, codeField(st.code)) +
      item('检测费用(元)', false, clearable('tidFee', st.fee, '0', 'TID.set(\'fee\',this.value)')) +
      item('质量特性', false, '<select onchange="TID.set(\'quality\',this.value)"><option value="">请选择</option>' +
        DICT.quality.map(function (q) { return '<option' + (q === st.quality ? ' selected' : '') + '>' + q + '</option>'; }).join('') + '</select>') +
      item('检测类别', true, msel('tidCategories', st.categories, DICT.category, '请选择')) +
      item('状态', true, radios('tidEnabled', ['启用', '禁用'], st.enabled ? '启用' : '禁用', 'TID.setEnabled')) +
      '<div class="tid-item tid-full"><div class="lab">试验依据：</div><div class="ctl">' + basisTable() + '</div></div>' +
      item('检测设备', false,
        '<div class="tid-inline"><div class="tid-radios" style="margin-right:10px;flex:0 0 auto">' +
        ['目测', '设备'].map(function (m) {
          return '<label><input type="radio" name="tidDev" value="' + m + '"' + (st.deviceMode === m ? ' checked' : '') + ' onchange="TID.set(\'deviceMode\',this.value)" />' + m + '</label>';
        }).join('') + '</div>' +
        (st.deviceMode === '设备' ? '<div style="flex:1 1 320px;min-width:0">' + msel('tidDevices', st.devices, deviceOptions(), '请选择检测设备') + '</div>' : '') +
        '</div>', true) +
      item('试验过程', false, '<textarea placeholder="请输入" oninput="TID.set(\'process\',this.value)">' + esc(st.process) + '</textarea>', true) +
      item('标准要求', false, '<textarea placeholder="请输入" oninput="TID.set(\'req\',this.value)">' + esc(st.req) + '</textarea>', true) +
      item('备注', false, '<textarea placeholder="请输入" oninput="TID.set(\'remark\',this.value)">' + esc(st.remark) + '</textarea>', true) +
      item('添加试验子项', true, radios('tidSub', ['是', '否'], st.hasSubItems ? '是' : '否', 'TID.setHasSub')) +
      (st.hasSubItems ? '<div class="tid-item tid-full"><div class="lab"></div><div class="ctl">' + subItemTable() + '</div></div>' : '') +
      item('是否制样', true, radios('tidMake', ['是', '否'], st.makeSample ? '是' : '否', 'TID.setMake')) +
      coreModeRow() +
      makeSampleRows() +
      '</div>' +
      '<div class="tid-hint"><b>联动说明（原型内已生效）：</b>检测设备选「目测」时收起设备多选；' +
      '添加试验子项=是 时展开子项表格，参数须挂到具体子项下；是否制样=否 时隐藏样段与试样数量；' +
      '「多芯电缆试验线芯数」只在样品的「是否电缆=是 且 电缆结构=多芯」时出现。</div>';
    $('tidBody').innerHTML = html;
  }

  function renderTabBody() {
    if (TID.tab === 'info') { renderInfo(); return; }
    var names = { param: '试验参数', nominal: '标称值', judge: '结果判定', collect: '采集配置' };
    var why = {
      param: '控制参数（含 5 类动态映射引擎）、测量参数、计算参数（含绑定层级）——字段即 Excel 列，待抽屉定稿后补。',
      nominal: '单行 / 多行映射、6 种标称值形态、自变量固定值与区间——是「标称值多行映射」入库的关键。',
      judge: '系统判定 / 人工判定、模式 A 判定对比与模式 B 试验参数对比、IF-THEN-ELSE 逻辑树与结论映射。',
      collect: '参数编码、计算顺序、是否覆盖 LIMS 参数——下游数采的执行协议，也是唯一性校验的落点。'
    };
    $('tidBody').innerHTML = '<div class="tid-soon"><i class="fa fa-flask"></i><b>' + names[TID.tab] + ' Tab 待补齐</b>' + why[TID.tab] + '</div>';
  }

  function render() { renderCtx(); renderTabs(); renderTabBody(); }

  /* ── 对外动作 ───────────────────────────────────────────────────── */
  TID.open = function (idx) {
    ensureShell();
    TID.ctx = context();
    TID.testIdx = typeof idx === 'number' ? idx : -1;
    TID.tab = 'info';
    TID.state = loadState(TID.testIdx);
    /* 先回放持久化，再首次渲染，避免线芯数等字段仍显示种子默认值 */
    if (global.TIDPersist && typeof TIDPersist.apply === 'function') {
      TIDPersist.apply(TID.state, TID.ctx);
    }
    TID.state.wholeCable = TID.state.coreMode === '整缆';
    $('tidTitle').textContent = TID.testIdx >= 0 ? '编辑试验' : '新增试验';
    render();
    $('tidMask').classList.add('open');
    document.body.style.overflow = 'hidden';
  };

  TID.close = function () {
    $('tidMask').classList.remove('open');
    document.body.style.overflow = '';
  };

  TID.switchTab = function (t) { TID.tab = t; renderTabs(); renderTabBody(); };

  TID.set = function (k, v) {
    TID.state[k] = v;
    if (k === 'name') renderCtx();
    if (k === 'segFlag' && global.TIDPersist && TIDPersist.touch) TIDPersist.touch();
  };
  TID.clearInput = function (id) {
    var el = $(id); if (!el) return;
    el.value = '';
    var fn = el.getAttribute('oninput');
    if (fn) new Function('event', fn.replace(/this\.value/g, "''")).call(el, { target: el });
    el.focus();
  };
  TID.setEnabled = function (v) { TID.state.enabled = v === '启用'; };
  TID.setCore = function (v) {
    TID.state.coreMode = v;
    TID.state.wholeCable = v === '整缆';
    /* 整缆时结果判定「线芯」层级不可选：若已选线芯则回落到「试验」 */
    if (v === '整缆' && TID.state.judges) {
      Object.keys(TID.state.judges).forEach(function (k) {
        var j = TID.state.judges[k];
        if (j && j.level === '线芯') j.level = '试验';
      });
    }
  };
  TID.setHasSub = function (v) {
    TID.state.hasSubItems = v === '是';
    if (TID.state.hasSubItems && !TID.state.subItems.length) TID.state.subItems = [{ name: '', code: '', req: '' }];
    renderTabBody();
  };
  TID.setMake = function (v) { TID.state.makeSample = v === '是'; renderTabBody(); };

  TID.msToggle = function (id) {
    var box = $(id), pop = $(id + '_pop');
    var open = pop.classList.contains('open');
    document.querySelectorAll('.tid-pop.open').forEach(function (p) { p.classList.remove('open'); });
    document.querySelectorAll('.tid-msel.open').forEach(function (p) { p.classList.remove('open'); });
    if (!open) { pop.classList.add('open'); box.classList.add('open'); }
  };
  TID.msPick = function (id, v) {
    var key = id === 'tidCategories' ? 'categories' : 'devices';
    var arr = TID.state[key] = TID.state[key] || [];
    var i = arr.indexOf(v);
    if (i >= 0) arr.splice(i, 1); else arr.push(v);
    refreshMsel(id);
    $(id + '_pop').classList.add('open');
    $(id).classList.add('open');
  };
  TID.msRemove = function (id, v) {
    var key = id === 'tidCategories' ? 'categories' : 'devices';
    TID.state[key] = (TID.state[key] || []).filter(function (x) { return x !== v; });
    refreshMsel(id);
  };
  document.addEventListener('mousedown', function (e) {
    if (!e.target.closest || !e.target.closest('.tid-msel')) {
      document.querySelectorAll('.tid-pop.open').forEach(function (p) { p.classList.remove('open'); });
      document.querySelectorAll('.tid-msel.open').forEach(function (p) { p.classList.remove('open'); });
    }
  });

  TID.addBasis = function () { TID.state.basis.push({ std: '', clause: '' }); renderTabBody(); };
  TID.delBasis = function (i) { TID.state.basis.splice(i, 1); renderTabBody(); };
  TID.editBasis = function (i, k, v) { TID.state.basis[i][k] = v; if (k === 'std') renderTabBody(); };
  TID.addSub = function () { TID.state.subItems.push({ name: '', code: '', req: '' }); renderTabBody(); };
  TID.delSub = function (i) { TID.state.subItems.splice(i, 1); renderTabBody(); };
  TID.editSub = function (i, k, v) { TID.state.subItems[i][k] = v; };

  TID.step = function (id, d, min) {
    var el = $(id); if (!el) return;
    var v = Math.max(min, parseInt(el.value, 10) || min);
    v = Math.max(min, v + d);
    el.value = String(v);
    if (id === 'tidSeg') TID.state.sampleSegments = v; else TID.state.specimenQty = v;
  };
  TID.setSeg = function (v) { TID.state.sampleSegments = parseInt(v, 10) || 1; };
  TID.setQty = function (v) { TID.state.specimenQty = parseInt(v, 10) || 1; };

  TID.submit = function () {
    var st = TID.state;
    var miss = [];
    if (!st.name) miss.push('试验名称');
    if (!st.categories || !st.categories.length) miss.push('检测类别');
    if (st.hasSubItems) {
      st.subItems.forEach(function (s, i) { if (!s.name) miss.push('第 ' + (i + 1) + ' 行试验子项名称'); });
    }
    if (miss.length) { (global.toast || alert)(('缺少必填项：' + miss.join('、'))); return; }
    if (global.TIDJ && typeof TIDJ.validate === 'function') {
      var countErr = TIDJ.validate();
      if (countErr) { (global.toast || alert)(countErr); return; }
    }
    var tests = currentTests();
    var taken = tests.map(function (x) { return x.code; }).filter(Boolean);
    if (!st.code) st.code = genTestCode(st.name, taken);
    if (st.hasSubItems) st.subItems.forEach(function (s, i) { if (!s.code) s.code = st.code + '_' + (i + 1); });
    var row = {
      name: st.name, code: st.code, quality: st.quality,
      category: st.categories.join('、'),
      basis: (st.basis[0] && st.basis[0].std ? String(st.basis[0].std).split(' ')[0] : '') +
              (st.basis.length > 1 ? ' 等 ' + st.basis.length + ' 项' : ''),
      basisList: st.basis.map(function (b) { return b.std; }).filter(Boolean),
      req: st.req, price: st.fee, on: st.enabled
    };
    if (TID.testIdx >= 0) tests[TID.testIdx] = row; else { tests.push(row); st._added = true; }
    st.wholeCable = st.coreMode === '整缆';
    if (global.TIDPersist && typeof TIDPersist.save === 'function') TIDPersist.save(st, TID.ctx);
    TID.close();
    if (global.renderSharedPanels) global.renderSharedPanels(global.currentSample());
    if (global.renderTree) global.renderTree();
    (global.toast || alert)('试验项已保存（原型）：' + st.name + '，检测类别 ' + st.categories.join('、'));
  };
})(typeof window !== 'undefined' ? window : globalThis);
