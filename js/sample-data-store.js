/* 样品数据模块共享数据源
 *  - 样品分类树（对应「样品数据」左侧树：大类 › 类别 › 额定电压 › 标准 › 材质 › 样品）
 *  - 样品 Mock（型号/分类、规格参数、试验项、判定方案）
 * 由 sample-data-detail.html 抽出为单一数据源；委托登记「添加样品」弹窗同源复用，
 * 保证「样品数据里维护的型号与试验项」= 「委托登记添加样品时带出的内容」。
 */
(function (global) {
    var TREE_DLWZ = [
      { id: 'dldl', label: 'DLDL电力电缆类', code: 'DLDL', open: true, children: [
        { id: 'v1', label: '额定电压 1kV 和 3kV', open: true, children: [
          { id: 'gbt1', label: 'GBT 12706.1-2020', type: 'std', open: true, children: [
            { id: 'cu1', label: '铜芯', children: [] },
            { id: 'al1', label: '铝芯', children: [] }
          ]}
        ]},
        { id: 'v6', label: '额定电压 6kV-30kV', open: true, children: [
          { id: 'gbt2', label: 'GBT 12706.2-2020', type: 'std', open: true, children: [
            { id: 'cu6', label: '铜芯', open: true, children: [
              { id: 'cu6-3c', label: '10kV3芯电力电缆', leaf: true }
            ]},
            { id: 'al6', label: '铝芯', children: [] }
          ]}
        ]},
        { id: 'v35', label: '额定电压 35kV', open: true, children: [
          { id: 'gbt3', label: 'GB_T 12706.3-2020', type: 'std', open: true, children: [
            { id: 'cu35', label: '铜芯', children: [] },
            { id: 'al35', label: '铝芯', children: [] }
          ]}
        ]}
      ]},
      { id: 'bhg', label: 'BHG电缆保护管', code: 'BHG', open: true, children: [
        { id: 'dlt801', label: 'DLT 802.1-2023', type: 'std', open: true, children: [
          { id: 'ds', label: 'DS实壁类塑料电缆导管', open: true, children: [
            { id: 'dlt803', label: 'DLT 802.3-2023', type: 'std', open: true, children: [
              { id: 'ds-s', label: 'DS实壁类塑料电缆导管_直管', leaf: true },
              { id: 'ds-k', label: 'DS实壁类塑料电缆导管_带承口', leaf: true }
            ]}
          ]}
        ]}
      ]}
    ];

    var TREE_AQGQJ = [
      { id: 'dlt976', label: 'DLT 976-2017', type: 'std', open: true, children: [
        { id: 'rod', label: '绝缘操作杆', leaf: true },
        { id: 'ladder', label: '绝缘软梯', leaf: true },
        { id: 'hardladder', label: '绝缘硬梯', leaf: true },
        { id: 'pole', label: '绝缘杆', leaf: true },
        { id: 'blanket', label: '绝缘毯', leaf: true },
        { id: 'shield', label: '遮蔽罩', leaf: true },
        { id: 'suit', label: '10kV带电作业用绝缘服', leaf: true },
        { id: 'detector', label: '验电器', leaf: true },
        { id: 'hook', label: '吊钩（环）t', leaf: true },
        { id: 'bucket', label: '绝缘斗臂车-t', leaf: true },
        { id: 'bypass', label: '10kV旁路作业设备', leaf: true },
        { id: 'glove', label: '绝缘手套', leaf: true },
        { id: 'flyingcar', label: '导线飞车', leaf: true },
        { id: 'belt976', label: '安全带', leaf: true }
      ]},
      { id: 'dlt1476', label: 'DLT 1476-2023', type: 'std', open: true, children: [
        { id: 'rope1476', label: '安全绳', leaf: true },
        { id: 'helmet', label: '安全帽', leaf: true },
        { id: 'groundwire', label: '携带型短路接地线', leaf: true }
      ]}
    ];

    var TREE_GCJC = [
      { id: 'cement', label: '通用硅酸盐水泥', open: true, children: [
        { id: 'gb175', label: 'GB 175-2023', type: 'std', open: true, children: [
          { id: 'p', label: '硅酸盐水泥', leaf: true },
          { id: 'po', label: '普通硅酸盐水泥', leaf: true },
          { id: 'pc', label: '复合硅酸盐水泥', leaf: true }
        ]}
      ]}
    ];
    var TREE_HJJC = [];
    var TREE_NCPJC = [
      { id: 'ncp-veg', label: '蔬菜', open: true, children: [
        { id: 'qincai', label: '芹菜', leaf: true }
      ]}
    ];
    var TREES = { dlwz: TREE_DLWZ, aqgqj: TREE_AQGQJ, hjjc: TREE_HJJC, gcjc: TREE_GCJC, ncpjc: TREE_NCPJC };

    var SAMPLE_MOCK = {
      'cu6-3c': {
        name: '10kV3芯电力电缆',
        code: '',
        sort: 1,
        category: '电力电缆类 / 额定电压 6kV-30kV',
        standard: 'GBT 12706.2-2020',
        fee: '',
        cycle: 5,
        diffModel: '是',
        unit: '根',
        remark: 'YJV、YJY、YJV22、YJV23',
        isCable: true,
        cableStruct: '多芯',
        cores: '3芯',
        coreColor: '绝缘分色',
        phases: ['红', '黄', '绿'],
        sampleSpecs: [
          { name: '导体标称截面积', symbol: 'S', unit: 'mm²' },
          { name: '额定电压', symbol: 'Uo/U(Um)', unit: 'kV' }
        ],
        markRule: '[型号信息.型号][ - ][规格参数.额定电压.值][空格][样品信息.是否电缆.芯数][X][规格参数.导体标称截面积.值][空格][样品信息.标准号]',
        models: [
          {
            code: 'YJV',
            name: '交联聚乙烯绝缘聚氯乙烯护套电力电缆',
            sort: 1,
            cycle: 5,
            desc: '铜带屏蔽，无铠装层。',
            specs: [
              {
                title: '规格参数1:导体标称截面积S (mm²)',
                type: '用户选择',
                options: ['25','35','50','70','95','120','150','185','240','300','400','500','630','800','1000']
              },
              {
                title: '规格参数2:额定电压Uo/U(Um) (kV)',
                type: '用户选择',
                options: ['8.7/10']
              }
            ],
            /* YJV：无铠装；导体&绝缘厚度 与 金属屏蔽 拆开（对齐线上 10kV3芯/YJV） */
            tests: [
              { name: '导体直流电阻', quality: '', category: '抽样试验、例行试验、型式试验', basis: 'GBT 12706.2-2020、GBT 3956-2008', req: '每根导体在20℃下1km长度的直流电阻（R₂₀）不超过GB/T 3956表1/表2规定的相应最大值', on: true },
              { name: '结构尺寸检查— 导体&绝缘厚度', quality: '', category: '型式试验、抽样试验、例行试验', basis: 'GBT 2951.11-2008、GBT 12706.2-2020、GBT 3956-2008', req: '导体：符合GB/T 3956规定；绝缘：最小厚度≥标称值×90%-0.1mm【第17.5.2节式(4)】；偏心率(t_max-t_min)/t_max≤0.15【式(5)】；', on: true },
              { name: '结构尺寸检查— 金属屏蔽', quality: '', category: '型式试验、抽样试验', basis: 'GBT 12706.2-2020', req: '铜带屏蔽：搭盖率平均值≥15%且每处≥5%；铜带厚度最小值≥标称值×90%', on: true },
              { name: '结构尺寸检查— 非金属护套', quality: '', category: '抽样试验、型式试验、例行试验', basis: 'GBT 12706.2-2020、GBT 2951.11-2008', req: '外护套最小厚度 ≥ 外护套标称厚度 × 80% - 0.2mm；出处：GB/T 12706.2—2020 第14.3节、第17.5.3节、附录A', on: true },
              { name: '老化前绝缘的机械性能试验', quality: '', category: '型式试验', basis: 'GBT 2951.11-2008、GBT 12706.2-2020', req: '老化前：抗张强度中间值≥12.5 N/mm²；断裂伸长率中间值≥200%（依据表20）', on: true },
              { name: '非金属护套老化前的机械性能试验', quality: '', category: '型式试验', basis: 'GBT 2951.11-2008、GBT 12706.2-2020', req: '老化前：护套抗张强度和断裂伸长率中间值不低于表21规定（依据护套混合料类型：ST₁/ST₂/ST₃/ST₇/ST₈/SE₁分别对应不同限值）；出处：第19.6.4节、表21', on: true },
              { name: 'XLPE绝缘的热延伸试验', quality: '', category: '抽样试验、型式试验、例行试验', basis: 'GBT 12706.2-2020、GBT 2951.21-2008', req: '①负荷下最大伸长率 ≤ 175%；②冷却后最大永久伸长率 ≤ 15%；出处：GB/T 12706.2—2020 表15 XLPE列', on: true },
              { name: 'XLPE绝缘的收缩试验', quality: '', category: '型式试验', basis: 'GBT 12706.2-2020、GBT 2951.13-2008', req: '每端收缩量最大值 ≤ 4mm；出处：GB/T 12706.2—2020 第19.18.2节、表15 XLPE列', on: true }
            ],
            judges: [
              { category: '例行试验', scheme: '规则判定方案-简单合格/不合格判定' },
              { category: '出厂检验', scheme: '规则判定方案-简单合格/不合格判定' },
              { category: '抽样试验', scheme: '规则判定方案-简单合格/不合格判定' },
              { category: '型式试验', scheme: '规则判定方案-简单合格/不合格判定' }
            ]
          },
          {
            code: 'YJV22',
            name: '交联聚乙烯绝缘钢带铠装聚氯乙烯护套电力电缆',
            sort: 2,
            cycle: 5,
            desc: '铜带屏蔽，钢带铠装。',
            specs: [
              {
                title: '规格参数1:导体标称截面积S (mm²)',
                type: '用户选择',
                options: ['25','35','50','70','95','120','150','185','240','300','400','500','630','800','1000']
              },
              {
                title: '规格参数2:额定电压Uo/U(Um) (kV)',
                type: '用户选择',
                options: ['8.7/10']
              }
            ],
            /* YJV22：同名试验信息以 YJV 为准；仅「非金属护套&钢带铠装」保留型号差异 */
            tests: [
              { name: '导体直流电阻', quality: '', category: '抽样试验、例行试验、型式试验', basis: 'GBT 12706.2-2020、GBT 3956-2008', req: '每根导体在20℃下1km长度的直流电阻（R₂₀）不超过GB/T 3956表1/表2规定的相应最大值', on: true },
              { name: '结构尺寸检查— 导体&绝缘厚度', quality: '', category: '型式试验、抽样试验、例行试验', basis: 'GBT 2951.11-2008、GBT 12706.2-2020、GBT 3956-2008', req: '导体：符合GB/T 3956规定；绝缘：最小厚度≥标称值×90%-0.1mm【第17.5.2节式(4)】；偏心率(t_max-t_min)/t_max≤0.15【式(5)】；', on: true },
              { name: '结构尺寸检查— 金属屏蔽', quality: '', category: '型式试验、抽样试验', basis: 'GBT 12706.2-2020', req: '铜带屏蔽：搭盖率平均值≥15%且每处≥5%；铜带厚度最小值≥标称值×90%', on: true },
              { name: '结构尺寸检查— 非金属护套&钢带铠装', quality: '', category: '型式试验、抽样试验', basis: 'GBT 2951.11-2008、GBT 12706.2-2020', req: '子项1（金属铠装—钢带）：钢带平均厚度 t_a_avg ≥ t_b × 90%；子项2（非金属护套）：t_s,min ≥ t_os × 80% - 0.2mm', on: true },
              { name: '老化前绝缘的机械性能试验', quality: '', category: '型式试验', basis: 'GBT 2951.11-2008、GBT 12706.2-2020', req: '老化前：抗张强度中间值≥12.5 N/mm²；断裂伸长率中间值≥200%（依据表20）', on: true },
              { name: '非金属护套老化前的机械性能试验', quality: '', category: '型式试验', basis: 'GBT 2951.11-2008、GBT 12706.2-2020', req: '老化前：护套抗张强度和断裂伸长率中间值不低于表21规定（依据护套混合料类型：ST₁/ST₂/ST₃/ST₇/ST₈/SE₁分别对应不同限值）；出处：第19.6.4节、表21', on: true },
              { name: 'XLPE绝缘的热延伸试验', quality: '', category: '抽样试验、型式试验、例行试验', basis: 'GBT 12706.2-2020、GBT 2951.21-2008', req: '①负荷下最大伸长率 ≤ 175%；②冷却后最大永久伸长率 ≤ 15%；出处：GB/T 12706.2—2020 表15 XLPE列', on: true },
              { name: 'XLPE绝缘的收缩试验', quality: '', category: '型式试验', basis: 'GBT 12706.2-2020、GBT 2951.13-2008', req: '每端收缩量最大值 ≤ 4mm；出处：GB/T 12706.2—2020 第19.18.2节、表15 XLPE列', on: true }
            ],
            judges: [
              { category: '例行试验', scheme: '规则判定方案-简单合格/不合格判定' },
              { category: '出厂检验', scheme: '规则判定方案-简单合格/不合格判定' },
              { category: '抽样试验', scheme: '规则判定方案-简单合格/不合格判定' },
              { category: '型式试验', scheme: '规则判定方案-简单合格/不合格判定' }
            ]
          }
        ]
      },
    };

  /* DS 实壁类塑料电缆导管：对齐 test.wz 样品数据（直管 / 带承口）
   * - 样品代码 DS；区分型号；规格参数 公称内径/壁厚/长度/环刚度等级
   * - 型号 PVC-C / PVC-U / PVC-M / PVC-H；线上仅 PVC-C（及直管 PVC-U）配齐试验项
   * - 判定：出厂检验 + 型式试验 → ABC 质量特性分级 */
  var CONDUIT_SPEC_OPTS = {
    dn: ['70', '90', '100', '125', '150', '175', '200', '225', '250'],
    en: ['3.5', '4.0', '4.5', '5.0', '6.0', '6.5', '8.0', '9.0', '9.5', '10.0', '11.0', '12.0', '13.0', '14.0', '15.0'],
    ln: ['6000', '9000'],
    sn: ['SN8', 'SN12', 'SN16']
  };
  function conduitSpecs() {
    return [
      { title: '规格参数1:公称内径DN/ID (mm)', type: '用户选择', options: CONDUIT_SPEC_OPTS.dn.slice() },
      { title: '规格参数2:公称壁厚eₙ (mm)', type: '用户选择', options: CONDUIT_SPEC_OPTS.en.slice() },
      { title: '规格参数3:公称长度L_n (mm)', type: '用户选择', options: CONDUIT_SPEC_OPTS.ln.slice() },
      { title: '规格参数4:环刚度等级SN', type: '用户选择', options: CONDUIT_SPEC_OPTS.sn.slice() }
    ];
  }
  function conduitJudges() {
    return [
      { category: '出厂检验', scheme: '规则判定方案-ABC质量特性分级判定' },
      { category: '型式试验', scheme: '规则判定方案-ABC质量特性分级判定' }
    ];
  }
  function conduitTestsPvcC() {
    var basis13 = 'DLT 802.1-2023、DLT 802.3-2023';
    return [
      { name: '颜色外观检查', quality: 'B', category: '出厂检验、型式试验', basis: basis13,
        req: '颜色：导管颜色应均匀一致，颜色由供需双方协商确定。外观：导管内外壁不应有气泡、裂口和明显的痕纹、凹陷、杂质、分解变色线及色泽不均等缺陷；导管内壁应光滑、平整；导管端面应切割平整并与轴线垂直。', on: true },
      { name: '尺寸检查', quality: 'B', category: '出厂检验、型式试验', basis: basis13,
        req: '长度：不应有负偏差；平均内径/壁厚/不圆度符合 DL/T 802.1—2023 表3、表4；弯曲度≤0.5%（DL/T 802.3—2023）。直管无承口；带承口另检最小承口深度。', on: true },
      { name: '密度测量', quality: 'A', category: '出厂检验、型式试验', basis: 'GBT 1033.1-2008、' + basis13,
        req: 'PVC-C ≤ 1.60 g/cm³；PVC-U ≤ 1.55 g/cm³；PVC-M ≤ 1.46 g/cm³；PVC-H ≤ 1.42 g/cm³。每个样品至少进行3次测定，取平均值，结果保留小数点后三位（GB/T 1033.1 第5.1.4.5节）', on: true },
      { name: '环刚度', quality: 'A', category: '出厂检验、型式试验', basis: 'GBT 9647-2015、' + basis13,
        req: 'PVC-C:SN8≥8,SN12≥12,SN16≥16（kN/m²）（80℃条件下环刚度要求与23℃相同等级值）。注：DL/T802.3—2023表3', on: true },
      { name: '30%压扁试验', quality: 'A', category: '出厂检验、型式试验', basis: basis13,
        req: '加载至试样垂直方向变形量为原内径的30%时，记录压缩载荷和外观；试样内、外壁均无裂缝为合格。', on: true },
      { name: '落锤冲击', quality: 'A', category: '型式试验', basis: basis13,
        req: '取10个试样，每个冲击一次，至少9个不破裂。PVC-C/PVC-U：d90锤头，预处理温度(23±2)℃≥4h，试样长(200±10)mm，高度(1.2±0.01)m。', on: true },
      { name: '维卡软化温度', quality: 'A', category: '出厂检验、型式试验', basis: 'GBT 8802-2001、' + basis13,
        req: 'PVC-C ≥ 93℃；结果以至少2个试样的算术平均值表示（GB/T 1633 第7.6节）', on: true }
    ];
  }
  function conduitTestsPvcU() {
    return conduitTestsPvcC().map(function (t) {
      if (t.name === '30%压扁试验') {
        return {
          name: '压扁试验', quality: 'A', category: '出厂检验、型式试验',
          basis: 'DLT 802.1-2023、DLT 802.3-2023',
          req: 'PVC-U：加载至变形量=原内径 30% 时内外壁无裂缝；PVC-M/H：加载至两内壁接触时内外壁无裂缝',
          on: true
        };
      }
      if (t.name === '维卡软化温度') {
        return Object.assign({}, t, {
          req: 'PVC-U ≥ 80℃；PVC-M ≥ 83℃；PVC-H ≥ 93℃；至少 2 个试样算术平均值'
        });
      }
      return Object.assign({}, t);
    });
  }
  function conduitSample(id, libName, sort, spigot) {
    var markRule = spigot
      ? '[样品信息.样品代码][空格][规格参数.公称内径.值][X][规格参数.公称壁厚.值][X][规格参数.公称长度.值][空格][规格参数.环刚度等级.值][空格][型号信息.型号][空格][样品信息.标准号]'
      : '[样品信息.样品代码][空格][规格参数.公称内径.值][X][规格参数.公称壁厚.值][X][规格参数.公称长度.值][空格][规格参数.环刚度等级.值][空格][型号信息.型号][空格][DL/T802.3]';
    var models = [
      {
        code: 'PVC-C', name: '氯化聚氯乙烯实壁导管', sort: 1, cycle: 5,
        desc: spigot ? '带承口；氯化聚氯乙烯实壁导管。' : '直管/无承口；氯化聚氯乙烯实壁导管。',
        specs: conduitSpecs(), tests: conduitTestsPvcC(), judges: conduitJudges()
      },
      {
        code: 'PVC-U', name: '硬聚氯乙烯实壁导管', sort: 2, cycle: 5,
        desc: spigot ? '带承口；硬聚氯乙烯实壁导管。' : '直管/无承口；硬聚氯乙烯实壁导管。',
        /* 线上：直管 PVC-U 已配试验；带承口 PVC-U 规格/试验为空——原型直管跟线上，带承口沿用 PVC-C 试验便于演示 */
        specs: conduitSpecs(),
        tests: spigot ? conduitTestsPvcC() : conduitTestsPvcU(),
        judges: conduitJudges()
      },
      {
        code: 'PVC-M', name: '改性聚氯乙烯实壁导管', sort: 3, cycle: 5,
        desc: '改性聚氯乙烯实壁导管（线上规格/试验未配齐，原型复用 PVC-C）。',
        specs: conduitSpecs(), tests: conduitTestsPvcC(), judges: conduitJudges()
      },
      {
        code: 'PVC-H', name: '高强度聚氯乙烯实壁导管', sort: 4, cycle: 5,
        desc: '高强度聚氯乙烯实壁导管（线上规格/试验未配齐，原型复用 PVC-C）。',
        specs: conduitSpecs(), tests: conduitTestsPvcC(), judges: conduitJudges()
      }
    ];
    SAMPLE_MOCK[id] = {
      name: libName, code: 'DS', sort: sort,
      category: 'BHG电缆保护管 / DS实壁类塑料电缆导管',
      standard: 'DLT 802.3-2023', fee: '', cycle: 5, diffModel: '是', unit: '',
      remark: spigot
        ? '适用于PVC-C、PVC-U、PVC-M、PVC-H四种材质的实壁类塑料电缆导管（带承口）'
        : '适用于PVC-C、PVC-U、PVC-M、PVC-H四种材质的实壁类塑料电缆导管（直管/无承口）',
      isCable: false, cableStruct: '', cores: '', coreColor: '', phases: [],
      sampleSpecs: [
        { name: '公称内径', symbol: 'DN/ID', unit: 'mm' },
        { name: '公称壁厚', symbol: 'eₙ', unit: 'mm' },
        { name: '公称长度', symbol: 'L_n', unit: 'mm' },
        { name: '环刚度等级', symbol: 'SN', unit: '' }
      ],
      markRule: markRule,
      judges: conduitJudges(),
      models: models
    };
  }
  conduitSample('ds-s', '实壁类塑料电缆导管_直管', 1, false);
  conduitSample('ds-k', '实壁类塑料电缆导管_带承口', 2, true);

  // 安全工器具类：试验项原先散落在委托登记弹窗的 mock 里，现并入样品数据共享源（数据不变）
  function tests976(standard) {
    return [
      { name: '交流耐压试验', quality: '', category: '例行试验', basis: standard, req: '{bcz}/{sj}，应无击穿、无闪络', qty: 1, price: 40, on: true },
      { name: '外观及尺寸', quality: '', category: '例行试验', basis: standard, req: '试品应光滑洁净，无气泡、无裂纹、无明显杂质', qty: 1, price: 40, on: true },
      { name: '抗弯动负荷试验', quality: '', category: '例行试验', basis: standard, req: '在{bcz}下操作3次，要求无损伤、无变形', qty: 1, price: 40, on: true },
      { name: '抗弯静负荷试验', quality: '', category: '例行试验', basis: standard, req: '应在{bcz}下持续1min无损伤、无变形', qty: 1, price: 40, on: true }
    ];
  }
  function aqgqjSample(id, name, sort, standard) {
    SAMPLE_MOCK[id] = {
      name: name, code: '', sort: sort, category: '安全工器具类', standard: standard,
      fee: '', cycle: 5, diffModel: '否', unit: '', remark: '', isCable: false,
      cableStruct: '', cores: '', coreColor: '', phases: [], sampleSpecs: [],
      markRule: '[样品信息.样品名称][空格][样品信息.标准号]',
      models: [], tests: tests976(standard), judges: []
    };
  }
  /* 扩展：不同安全工器具的预防性试验项差别很大（耐压 / 启动电压 / 静负荷 / 泄漏电流…），
   * 不能都套绝缘操作杆那 4 项，否则详情页与原始记录的试验项就是错的。 */
  function t(name, category, standard, req, qty, price) {
    return { name: name, quality: '', category: category, basis: standard, req: req, qty: qty, price: price, on: true };
  }
  function aqSample(id, name, sort, standard, unit, tests) {
    SAMPLE_MOCK[id] = {
      name: name, code: '', sort: sort, category: '安全工器具类', standard: standard,
      fee: '', cycle: 5, diffModel: '否', unit: unit, remark: '', isCable: false,
      cableStruct: '', cores: '', coreColor: '', phases: [], sampleSpecs: [],
      markRule: '[样品信息.样品名称][空格][样品信息.标准号]',
      models: [], tests: tests, judges: []
    };
  }
  var S976 = 'DLT 976-2017';
  aqSample('blanket', '绝缘毯', 6, S976, '块', [
    t('外观检查', '例行试验', S976, '表面光滑、无气泡/裂纹/杂质', 1, 40),
    t('工频耐压试验', '例行试验', S976, '按标称电压等级耐压 1min，无击穿、无闪络', 1, 80),
    t('穿刺耐压试验', '抽样试验', S976, '穿刺点耐压通过，无贯穿性击穿', 1, 80)
  ]);
  aqSample('shield', '遮蔽罩', 7, S976, '件', [
    t('外观检查', '例行试验', S976, '无裂纹、无穿孔、表面清洁', 1, 40),
    t('工频耐压试验', '例行试验', S976, '10kV 等级耐压 1min，无击穿、无闪络', 1, 80)
  ]);
  aqSample('suit', '10kV带电作业用绝缘服', 8, S976, '套', [
    t('外观检查', '例行试验', S976, '无破损、无老化、接缝完好', 1, 40),
    t('工频耐压试验', '例行试验', S976, '12kV 耐压 1min，无击穿、无闪络', 1, 100),
    t('泄漏电流试验', '例行试验', S976, '泄漏电流不大于 0.5mA', 1, 100)
  ]);
  aqSample('detector', '验电器', 9, S976, '支', [
    t('外观检查', '例行试验', S976, '指示部分完好，绝缘杆无裂纹', 1, 40),
    t('启动电压试验', '例行试验', S976, '启动电压应在额定电压的 15%~40% 之间', 1, 80),
    t('绝缘杆工频耐压试验', '例行试验', S976, '按等级耐压 1min，无击穿、无闪络', 1, 80)
  ]);
  aqSample('pole', '绝缘杆', 10, S976, '根', [
    t('外观及尺寸', '例行试验', S976, '表面光滑洁净，长度与截面符合标称', 1, 40),
    t('工频耐压试验', '例行试验', S976, '按额定电压耐压 1min，无击穿、无闪络', 1, 80)
  ]);
  aqSample('hardladder', '绝缘硬梯', 11, S976, '架', [
    t('外观检查', '例行试验', S976, '梯梁梯级无裂纹、无变形、连接牢固', 1, 40),
    t('静负荷试验', '例行试验', S976, '施加标称负荷 1min，无损伤、无永久变形', 2, 120),
    t('工频耐压试验', '例行试验', S976, '按等级耐压 1min，无击穿、无闪络', 1, 80)
  ]);
  aqSample('hook', '吊钩（环）t', 12, S976, '只', [
    t('外观检查', '例行试验', S976, '无裂纹、无磨损、防脱卡有效', 1, 40),
    t('静负荷试验', '例行试验', S976, '2.5 倍额定载荷保持 1min，无永久变形、无裂纹', 2, 150)
  ]);
  aqSample('bucket', '绝缘斗臂车-t', 13, S976, '台', [
    t('外观检查', '例行试验', S976, '斗体绝缘层无破损，金属件无变形', 1, 60),
    t('臂件静负荷试验', '例行试验', S976, '额定载荷 1.5 倍保持 1min，无永久变形', 1, 200),
    t('工频耐压试验', '例行试验', S976, '10kV 等级耐压 1min，无击穿、无闪络', 1, 150)
  ]);
  aqSample('bypass', '10kV旁路作业设备', 14, S976, '套', [
    t('外观检查', '例行试验', S976, '屏蔽与绝缘部件完好，接头无损伤', 1, 60),
    t('工频耐压试验', '例行试验', S976, '10kV 等级耐压 1min，无击穿、无闪络', 1, 200),
    t('温升试验', '型式试验', S976, '额定电流下温升不超过标准限值', 1, 260)
  ]);
  aqSample('glove', '绝缘手套', 15, S976, '副', [
    t('外观检查', '例行试验', S976, '表面无裂纹、无发黏、无穿刺，成套无破损', 1, 40),
    t('工频耐压试验', '例行试验', S976, '8kV 耐压 1min，泄漏电流不大于 9mA', 1, 80)
  ]);
  aqSample('flyingcar', '导线飞车', 16, S976, '台', [
    t('外观检查', '例行试验', S976, '车架、卡线器、保险绳无变形裂纹，转动件灵活', 1, 60),
    t('静负荷试验', '例行试验', S976, '施加 2.5 倍额定载荷 1min，无永久变形、无滑移', 1, 200),
    t('工频耐压试验', '例行试验', S976, '按等级耐压 1min，无击穿、无闪络', 1, 150)
  ]);
  aqgqjSample('rod', '绝缘操作杆', 1, 'DLT 976-2017');
  aqSample('ladder', '绝缘软梯', 2, S976, '架', [
    t('外观检查', '例行试验', S976, '梯绳无断股、磨损，挂钩完好', 1, 40),
    t('静负荷试验', '例行试验', S976, '施加 2205N 静负荷 5min，无滑脱、无断股', 1, 120),
    t('工频耐压试验', '例行试验', S976, '按等级耐压 1min，无击穿、无闪络', 1, 80)
  ]);
  aqSample('belt976', '安全带', 3, S976, '条', [
    t('外观检查', '例行试验', S976, '带体无裂纹、无烧灼，缝线无脱线，配件完整', 1, 40),
    t('围杆带静负荷试验', '例行试验', S976, '施加 4.5kN 静负荷 5min，无滑脱、无断裂', 1, 120),
    t('整体冲击试验', '抽样试验', S976, '100kg 自由坠落冲击，带体与挂点无破损', 1, 150)
  ]);
  aqSample('rope1476', '安全绳', 4, 'DLT 1476-2023', '条', [
    t('外观检查', '例行试验', 'DLT 1476-2023', '绳体无磨损、无断股，端头固定可靠', 1, 40),
    t('静负荷试验', '例行试验', 'DLT 1476-2023', '施加标称负荷 5min，无滑移、无断裂', 1, 120)
  ]);
  aqSample('helmet', '安全帽', 5, 'DLT 1476-2023', '顶', [
    t('外观检查', '例行试验', 'DLT 1476-2023', '帽壳无裂纹、无穿孔，内衬与下颏带完好', 1, 40),
    t('冲击性能试验', '例行试验', 'DLT 1476-2023', '5kg 钢锤自 1m 冲击，头模受力不超过标准限值', 2, 120),
    t('电绝缘性能试验', '例行试验', 'DLT 1476-2023', '12kV 耐压 1min，泄漏电流不大于 1.2mA', 2, 100)
  ]);
  /* 携带型短路接地线（DL/T 1476）
   * 成组直流电阻·第一种配法（检测页多行）：试验信息「试样数量」= 端数（常见 3：接地端－A/B/C），
   * 测量参数只配一套（线鼻对/长度/电阻）；检测录入按试样数量展开多行，每行换一个端。 */
  var S1476 = 'DLT 1476-2023';
  aqSample('groundwire', '携带型短路接地线', 6, S1476, '组', [
    t('外观检查', '例行试验', S1476, '线夹完整无损坏；导线无裸露，护层均匀无龟裂（按 5.1.9.1 / 5.2.3.1）', 1, 40),
    t('线缆成组直流电阻试验', '例行试验', S1476,
      '第一种配法：试样数量=端数（演示 3）；测量参数一套。检测页展开 3 行，每行一个线鼻对，按 5.1.9.3.1 测长度/电阻并算每米电阻，均小于表16限值（≥30A）',
      3, 120),
    t('接地操作杆工频耐压试验', '例行试验', S1476, '电压加在操作杆护环与线路端线夹之间；按额定电压耐压，无击穿、闪络及明显发热（有几根杆配几）', 3, 100),
    t('接地操作杆直流耐压试验', '例行试验', S1476, '直流耐压按表18；无击穿、闪络及明显发热（有几根杆配几）', 3, 100)
  ]);
  SAMPLE_MOCK.groundwire.sampleSpecs = [
    { name: '导线截面积', symbol: 'S', unit: 'mm²' },
    { name: '额定电压', symbol: 'U', unit: 'kV' }
  ];
  SAMPLE_MOCK.groundwire.remark = '成组直流电阻用第一种配法：试样数量=端数→检测页多行；第二种才是试样数量=1、一行塞齐全部测点参数。';
  SAMPLE_MOCK.groundwire.judges = [{ category: '例行试验', scheme: '规则判定方案-简单合格/不合格判定' }];

  /* 通用硅酸盐水泥：GB 175-2023 的例行试验项，三种水泥共用一套项目、强度指标不同 */
  function cementSample(id, name, sort, strength3d, strength28d) {
    var GB = 'GB 175-2023';
    SAMPLE_MOCK[id] = {
      name: name, code: '', sort: sort, category: '工程检测', standard: GB,
      fee: '', cycle: 7, diffModel: '否', unit: '组', remark: '', isCable: false,
      cableStruct: '', cores: '', coreColor: '', phases: [], sampleSpecs: [],
      markRule: '[样品信息.样品名称][空格][样品信息.标准号]',
      models: [],
      tests: [
        { name: '标准稠度用水量', quality: '', category: '例行试验', basis: GB, req: '按 GB/T 1346 测定，记录实测值', qty: 1, price: 80, on: true },
        { name: '凝结时间', quality: '', category: '例行试验', basis: GB, req: '初凝不小于 45min，终凝不大于 600min', qty: 1, price: 120, on: true },
        { name: '安定性', quality: '', category: '例行试验', basis: GB, req: '雷氏夹法煮沸后膨胀值不大于 5.0mm', qty: 1, price: 120, on: true },
        { name: '胶砂强度', quality: '', category: '例行试验', basis: GB, req: '3d 抗压不小于 ' + strength3d + 'MPa，28d 抗压不小于 ' + strength28d + 'MPa', qty: 1, price: 260, on: true },
        { name: '密度比表面积', quality: '', category: '型式试验', basis: GB, req: '比表面积不小于 300m²/kg', qty: 1, price: 140, on: true }
      ],
      judges: [{ category: '例行试验', scheme: '规则判定方案-简单合格/不合格判定' }]
    };
  }
  cementSample('p', '硅酸盐水泥', 1, '23.0', '42.5');
  cementSample('po', '普通硅酸盐水泥', 2, '17.0', '42.5');
  cementSample('pc', '复合硅酸盐水泥', 3, '15.0', '32.5');

  /* 农产品检测演示样：业务树只到芹菜。判定分类、方法基质、精密度表和限量库分开存放。 */
  SAMPLE_MOCK.qincai = {
    name: '芹菜', code: 'QC', sort: 1,
    category: '农产品检测 / 蔬菜',
    standard: '',
    fee: '', cycle: 5, diffModel: '否', unit: 'kg',
    remark: '样品主数据只保存身份和分类。方法、精密度表和限量库分开维护。',
    isCable: false, cableStruct: '', cores: '', coreColor: '', phases: [],
    sampleSpecs: [
      { name: '基质类别', symbol: '', unit: '', options: ['蔬菜水果食用菌', '谷物油料', '茶叶香辛料', '植物油'] }
    ],
    markRule: '',
    models: [],
    agri: true,
    methodMatrix: '蔬菜水果食用菌',
    portion: '整棵，去除根',
    packageId: 'pkg-pesticide-gcms',
    judgeClasses: [
      { standard: 'GB 2763', version: '2026', foodClass: '叶菜类蔬菜 / 叶柄类', foodName: '芹菜', portion: '整棵，去除根' },
      { standard: 'GB 2762', version: '2025', foodClass: '茎类蔬菜', foodName: '芹菜', portion: '可食用部分' }
    ],
    tests: [
      { name: '气相色谱-质谱法测定农药残留', quality: '理化', category: '委托检测',
        basis: 'GB 23200.113-2018',
        req: '重复性条件下两次独立测定的绝对差值小于重复性限 r；再现性条件或复检时小于再现性限 R。结果以两次测定的算术平均值乘稀释倍数报出。',
        qty: 2, price: 180, on: true }
    ],
    judges: [{ category: '委托检测', scheme: '农残判定：方法有效性 → 结果报出 → 限量比较' }]
  };

  var AGRI = {
    packages: [
      { id: 'pkg-pesticide-gcms', name: '农药残留气质联用套餐', methodId: 'm-gb23200113', analyteIds: ['bifenthrin'] }
    ],
    methods: [
      {
        id: 'm-gb23200113',
        standard: 'GB 23200.113-2018',
        name: '植物源性食品中农药及其代谢物残留量的测定 气相色谱-质谱联用法',
        parallelQty: 2,
        controls: [
          { name: '提取液体积', symbol: 'V1', value: '10.0', unit: 'mL' },
          { name: '分取体积', symbol: 'V2', value: '2.0', unit: 'mL' },
          { name: '定容体积', symbol: 'V3', value: '1.0', unit: 'mL' }
        ],
        formulas: [
          'ω = (ρ − ρ0) × V1 × V3 / (m × V2)',
          'Δ = |ω1 − ω2|',
          'r = r1 + (r2 − r1) × (ω̄ − c1) / (c2 − c1)',
          'X = ω̄ × f'
        ],
        rules: [
          '两次均未检出时，报出 ND，并跳过精密度判定。',
          '一次检出、一次未检出时，进入复检。',
          '两次均检出时，绝对差值小于本次重复性限后，报出平均值乘稀释倍数。',
          '复检通过后，报出第一次检测数据和复检检测数据的均值。',
          '精密度不合格时，重新测定。'
        ]
      }
    ],
    analytes: [
      { id: 'bifenthrin', name: '联苯菊酯', unit: 'mg/kg' }
    ],
    precision: [
      { analyteId: 'bifenthrin', matrix: '蔬菜水果食用菌', content: '0.01', loq: '0.01', r: '0.003', R: '0.0048' },
      { analyteId: 'bifenthrin', matrix: '蔬菜水果食用菌', content: '0.1', loq: '0.01', r: '0.035', R: '0.046' },
      { analyteId: 'bifenthrin', matrix: '蔬菜水果食用菌', content: '0.5', loq: '0.01', r: '0.12', R: '0.29' },
      { analyteId: 'bifenthrin', matrix: '谷物油料', content: '0.02', loq: '0.02', r: '0.0049', R: '0.0088' },
      { analyteId: 'bifenthrin', matrix: '谷物油料', content: '0.1', loq: '0.02', r: '0.035', R: '0.046' },
      { analyteId: 'bifenthrin', matrix: '谷物油料', content: '0.5', loq: '0.02', r: '0.12', R: '0.29' },
      { analyteId: 'bifenthrin', matrix: '茶叶香辛料', content: '0.05', loq: '0.05', r: '0.011', R: '0.026' },
      { analyteId: 'bifenthrin', matrix: '茶叶香辛料', content: '0.1', loq: '0.05', r: '0.035', R: '0.046' },
      { analyteId: 'bifenthrin', matrix: '茶叶香辛料', content: '0.5', loq: '0.05', r: '0.12', R: '0.29' },
      { analyteId: 'bifenthrin', matrix: '植物油', content: '0.02', loq: '0.02', r: '0.0026', R: '0.0074' },
      { analyteId: 'bifenthrin', matrix: '植物油', content: '0.1', loq: '0.02', r: '0.035', R: '0.046' },
      { analyteId: 'bifenthrin', matrix: '植物油', content: '0.5', loq: '0.02', r: '0.12', R: '0.29' }
    ],
    limits: [],
    limitLookups: [
      {
        standard: 'GB 2763', version: '2026', analyteId: 'bifenthrin', foodName: '芹菜',
        status: '未配置',
        note: 'GB 2763-2026 表 277 未列出芹菜或叶菜类蔬菜的联苯菊酯限量。本页不填写限量值。'
      }
    ]
  };

  /* 判定方案跟随样品：同一样品下所有型号共享同一套映射，早期 mock 把它写在型号层，
   * 这里统一上提到样品层并从型号层删除，避免「样品层 / 型号层」两处真相。 */
  (function hoistJudgesToSampleLevel() {
    Object.keys(SAMPLE_MOCK).forEach(function (id) {
      var sample = SAMPLE_MOCK[id] || {};
      var seen = {};
      var merged = (sample.judges || []).slice();
      merged.forEach(function (j) { seen[j.category] = 1; });
      (sample.models || []).forEach(function (m) {
        (m.judges || []).forEach(function (j) {
          if (!seen[j.category]) { seen[j.category] = 1; merged.push(j); }
        });
        delete m.judges;
      });
      sample.judges = merged;
    });
  })();

  var CAT_LABELS = { dlwz: '电力物资类', aqgqj: '安全工器具类', hjjc: '环境检测', gcjc: '工程检测', ncpjc: '农产品检测' };

  function walk(nodes, fn, parent) {
    (nodes || []).forEach(function (n) {
      if (fn(n, parent || null) === false) return;
      walk(n.children, fn, n);
    });
  }
  function findNode(nodes, id) {
    var hit = null;
    walk(nodes, function (n) { if (n.id === id) { hit = n; return false; } });
    return hit;
  }
  function getTree(cat) { return TREES[cat] || []; }
  function getSample(id) { return id ? (SAMPLE_MOCK[id] || null) : null; }
  function leafLabel(cat, id) {
    var n = findNode(getTree(cat), id);
    return n ? n.label : (getSample(id) || {}).name || '';
  }
  // 型号列表：label = 型号-名称（与系统「型号/分类」下拉一致）
  function modelsOf(sample) {
    return ((sample && sample.models) || []).map(function (m, i) {
      return { index: i, code: m.code, name: m.name,
               label: m.code + '-' + m.name, specs: m.specs || [], tests: m.tests || [] };
    });
  }
  function modelOf(sample, code) {
    var list = ((sample && sample.models) || []);
    for (var i = 0; i < list.length; i++) { if (list[i].code === code) return list[i]; }
    return null;
  }
  function testsOf(sample, code) {
    var m = modelOf(sample, code);
    if (m) return m.tests || [];
    return (sample && sample.tests) || [];
  }
  function sampleSpecsOf(sample) { return (sample && sample.sampleSpecs) || []; }

  // 产品标记：按样品数据里维护的「产品标记规则」实时拼装
  // 规则示例：[型号信息.型号][ - ][规格参数.额定电压.值][空格][样品信息.是否电缆.芯数][X][规格参数.导体标称截面积.值][空格][样品信息.标准号]
  // 取不到值的「数据段」渲染成 /，让没填的段一眼可见（YJV22 - / 3X/ GBT 12706.2-2020）；
  // 字面量分隔符（[空格]、[ - ]、X 等）不参与占位，原样保留。
  var MARK_EMPTY = '/';
  function buildMark(sample, modelCode, specValues) {
    if (!sample || !sample.markRule) return '';
    var model = modelOf(sample, modelCode);
    function resolve(raw) {
      var t = String(raw).trim();
      if (t === '空格') return ' ';
      var v = null; // null = 不是数据段，按字面量分隔符处理
      if (t.indexOf('规格参数.') === 0) {
        var name = t.split('.')[1] || '';
        var specs = (model && model.specs) || [];
        v = '';
        for (var i = 0; i < specs.length; i++) {
          var title = String(specs[i].name || specs[i].title || '');
          if (title.indexOf(name) >= 0) { v = (specValues && specValues[i]) || ''; break; }
        }
      } else if (t === '型号信息.型号') v = model ? (model.code || '') : '';
      else if (t === '型号信息.名称') v = model ? (model.name || '') : '';
      else if (t.indexOf('芯数') >= 0) v = String(sample.cores || '').replace(/芯$/, '');
      else if (t === '样品信息.标准号') v = sample.standard || '';
      else if (t === '样品信息.样品名称') v = sample.name || '';
      else if (t === '样品信息.是否电缆') v = sample.isCable ? '是' : '否';
      if (v === null) return raw;
      return String(v).trim() === '' ? MARK_EMPTY : v;
    }
    var rule = sample.markRule, out = '', re = /\[([^\]]*)\]/g, m, last = 0;
    while ((m = re.exec(rule))) {
      out += rule.slice(last, m.index) + resolve(m[1]);
      last = m.index + m[0].length;
    }
    return out + rule.slice(last);
  }

  /* ===== 产品标记开关（图2）=====
   * 关闭：不需要配置产品标记，LIMS 其它页面也不展示「产品标记」字段；
   * 开启：必须配置产品标记规则，且所有涉及样品信息的地方，在「样品名称」与「型号/分类」之间展示「产品标记」。
   * 默认值 = 该样品是否配过规则；在样品数据页拨动开关后按叶节点持久化。
   */
  var MARK_FLAG_KEY = 'lims.sampleMarkFlags';
  function markFlags() {
    try { return JSON.parse(global.localStorage.getItem(MARK_FLAG_KEY) || '{}'); } catch (e) { return {}; }
  }
  function isMarkEnabled(id) {
    if (!id) return false;
    var f = markFlags();
    if (Object.prototype.hasOwnProperty.call(f, id)) return !!f[id];
    var sample = SAMPLE_MOCK[id];
    return !!(sample && sample.markRule);
  }
  function setMarkEnabled(id, on) {
    if (!id) return;
    var f = markFlags();
    f[id] = !!on;
    try { global.localStorage.setItem(MARK_FLAG_KEY, JSON.stringify(f)); } catch (e) { /* 原型忽略 */ }
  }
  // 统一入口：未开启返回空串，页面据此决定是否展示该字段。
  // 已生成的委托保留当时的标准号：markOf 按移动前的标准号拼装；新登记的委托用 liveMarkOf 取当前标准号。
  function markOf(id, modelCode, specValues) {
    if (!isMarkEnabled(id)) return '';
    var sample = SAMPLE_MOCK[id];
    var seed = SEED_PLACE[id];
    if (sample && seed && seed.standard !== sample.standard) {
      sample = Object.assign({}, sample, { standard: seed.standard });
    }
    return buildMark(sample, modelCode, specValues);
  }
  function liveMarkOf(id, modelCode, specValues) {
    if (!isMarkEnabled(id)) return '';
    return buildMark(SAMPLE_MOCK[id], modelCode, specValues);
  }

  // 样品名 → 样品大类：优先在样品数据树里精确命中叶节点，命中不了按关键词兜底（原型 mock 数据用）
  var CAT_KEYWORDS = [
    ['dlwz', ['电缆', '导管', '保护管', '铜芯', '铝芯', '电力']],
    ['aqgqj', ['绝缘', '安全', '遮蔽罩', '验电器', '斗臂车', '旁路', '接地线', '安全帽', '安全带', '绝缘服',
      '吊钩', '吊环', '吊带', '脚扣', '紧线器', '滑车', '梯', '绳索', '屏蔽衣']],
    ['hjjc', ['水质', '环境', '噪声', '土壤', '废气', '废水']],
    ['gcjc', ['水泥', '混凝土', '砂浆', '骨料', '钢筋']],
    ['ncpjc', ['芹菜', '蔬菜', '水果', '农产品', '农药残留', '粮食']]
  ];
  function catKeyOfName(name) {
    if (!name) return '';
    var cats = Object.keys(TREES);
    for (var i = 0; i < cats.length; i++) {
      var hit = false;
      (function walk(nodes) {
        (nodes || []).forEach(function (n) {
          if (!hit && n.leaf && n.label === name) hit = true;
          walk(n.children);
        });
      })(TREES[cats[i]]);
      if (hit) return cats[i];
    }
    for (var k = 0; k < CAT_KEYWORDS.length; k++) {
      var words = CAT_KEYWORDS[k][1];
      for (var w = 0; w < words.length; w++) { if (name.indexOf(words[w]) >= 0) return CAT_KEYWORDS[k][0]; }
    }
    return '';
  }
  // 一行里可能是「绝缘毯、安全带」多个样品名，取第一个能判定出大类的
  function catLabelOfNames(text) {
    var parts = String(text || '').split(/[、,，\\/]/);
    for (var i = 0; i < parts.length; i++) {
      var key = catKeyOfName(parts[i].trim());
      if (key) return CAT_LABELS[key];
    }
    return '';
  }

  /* 样品数据页右键「删除样品」：从分类树摘掉叶节点，并清掉对应 SAMPLE_MOCK */
  function removeLeafFromNodes(nodes, id) {
    for (var i = 0; i < (nodes || []).length; i++) {
      if (nodes[i].id === id) { nodes.splice(i, 1); return true; }
      if (removeLeafFromNodes(nodes[i].children, id)) return true;
    }
    return false;
  }
  function removeSample(id) {
    if (!id) return false;
    var removed = false;
    Object.keys(TREES).forEach(function (cat) {
      if (removeLeafFromNodes(TREES[cat], id)) removed = true;
    });
    if (SAMPLE_MOCK[id]) { delete SAMPLE_MOCK[id]; removed = true; }
    try {
      var f = markFlags();
      if (Object.prototype.hasOwnProperty.call(f, id)) {
        delete f[id];
        global.localStorage.setItem(MARK_FLAG_KEY, JSON.stringify(f));
      }
    } catch (e) { /* 原型忽略 */ }
    return removed;
  }

  /* ===== 移动样品 =====
   * 只改样品挂载的分类，样品 ID 与其下全部配置不变。
   * 标准号取路径上最近的「标准文件」节点（type === 'std'），不按名称猜。
   * 移动记录按顺序落 localStorage，各页面加载时回放，委托登记等下游看到同一棵树。 */
  var MOVE_KEY = 'lims.sampleMoves.v1';
  var SEED_PLACE = {};
  // 农产品检测的业务树不含标准节点，方法与限量标准分开维护，移动时不要求标准文件节点
  var NO_STD_CATS = { ncpjc: true };

  function pathOf(nodes, id, trail) {
    trail = trail || [];
    for (var i = 0; i < (nodes || []).length; i++) {
      var next = trail.concat([nodes[i]]);
      if (nodes[i].id === id) return next;
      var hit = pathOf(nodes[i].children, id, next);
      if (hit) return hit;
    }
    return null;
  }
  function catKeyOfId(id) {
    var cats = Object.keys(TREES);
    for (var i = 0; i < cats.length; i++) { if (findNode(TREES[cats[i]], id)) return cats[i]; }
    return '';
  }
  function isStd(n) { return !!n && n.type === 'std'; }
  function stdOfPath(path) {
    for (var i = (path || []).length - 1; i >= 0; i--) { if (isStd(path[i])) return path[i].label; }
    return '';
  }
  function pathText(path) { return (path || []).map(function (n) { return n.label; }).join(' / '); }
  function categoryOfPath(cat, path) {
    var parts = path.filter(function (n) { return !isStd(n); }).map(function (n) { return n.label; });
    if (NO_STD_CATS[cat]) parts.unshift(CAT_LABELS[cat]);
    return parts.length ? parts.join(' / ') : (CAT_LABELS[cat] || '');
  }
  function subCats(n) { return (n.children || []).filter(function (c) { return !c.leaf; }); }
  function subSamples(n) { return (n.children || []).filter(function (c) { return c.leaf; }); }
  // 样品在树里的位置：{ cat, node, parent, path(仅分类节点) }
  function locate(id) {
    var cats = Object.keys(TREES);
    for (var i = 0; i < cats.length; i++) {
      var p = pathOf(TREES[cats[i]], id);
      if (p && p.length > 1 && p[p.length - 1].leaf) {
        return { cat: cats[i], node: p[p.length - 1], parent: p[p.length - 2], path: p.slice(0, -1) };
      }
    }
    return null;
  }
  Object.keys(TREES).forEach(function (cat) {
    walk(TREES[cat], function (n, parent) {
      var s = n.leaf && SAMPLE_MOCK[n.id];
      if (s && parent) SEED_PLACE[n.id] = { parent: parent.id, standard: s.standard, category: s.category };
    });
  });

  function readMoves() {
    try {
      var d = JSON.parse(global.localStorage.getItem(MOVE_KEY) || 'null');
      return d && Array.isArray(d.moves) ? d : { moves: [] };
    } catch (e) { return { moves: [] }; }
  }
  function sortOf(node) { return Number((SAMPLE_MOCK[node.id] || {}).sort) || 0; }
  // 排序值：必填的正整数；不合法返回 0
  function parseSort(v) {
    var t = String(v == null ? '' : v).trim();
    var n = /^\d+$/.test(t) ? Number(t) : 0;
    return n >= 1 && n <= 999999999 ? n : 0;
  }
  // 按排序值从小到大插入，值相同时排在已有样品之后；返回排在其后的样品，末尾则为 null
  function nextBySort(target, sort) {
    return subSamples(target).filter(function (o) { return sortOf(o) > sort; })[0] || null;
  }
  function placeSample(loc, target, sort) {
    var from = loc.parent.children;
    from.splice(from.indexOf(loc.node), 1);
    if (!target.children) target.children = [];
    var next = nextBySort(target, sort);
    if (next) target.children.splice(target.children.indexOf(next), 0, loc.node);
    else target.children.push(loc.node);
    target.open = true;
    var s = SAMPLE_MOCK[loc.node.id];
    if (!s) return;
    var path = pathOf(TREES[loc.cat], target.id);
    var seed = SEED_PLACE[loc.node.id];
    s.standard = stdOfPath(path);
    s.category = seed && seed.parent === target.id ? seed.category : categoryOfPath(loc.cat, path);
    s.sort = sort;
  }
  var appliedMoves = 0;
  // 回放尚未应用的移动记录（含其他页签里发生的移动）；返回本次新应用的条数
  function syncMoves() {
    var moves = readMoves().moves, n = 0;
    for (; appliedMoves < moves.length; appliedMoves++) {
      var m = moves[appliedMoves];
      var loc = m && locate(m.id);
      var target = loc && findNode(TREES[loc.cat], m.to);
      if (!loc || !target || target.leaf || target === loc.parent) continue;
      placeSample(loc, target, m.sort);
      n++;
    }
    return n;
  }
  syncMoves();

  function normStd(v) { return String(v || '').toUpperCase().replace(/[\/_\s]/g, '').replace(/[—–－]/g, '-'); }
  function stdParts(v) {
    var m = normStd(v).match(/^([A-Z]+\d+(?:\.\d+)*)(?:-(\d{4}))?/);
    return m ? { base: m[1], year: m[2] || '' } : null;
  }
  function sameStd(a, b) { return normStd(a) === normStd(b); }
  function mentionsStd(text, std, ignoreYear) {
    var want = stdParts(std);
    if (!want) return false;
    var found = String(text || '').toUpperCase().match(/[A-Z]{2,}(?:[\/_]?[TZ])?\s*\d+(?:\.\d+)*(?:\s*[-—–－]\s*\d{4})?/g) || [];
    return found.some(function (f) {
      var p = stdParts(f);
      return p && p.base === want.base && (ignoreYear || !p.year || p.year === want.year);
    });
  }
  function allTests(s) {
    if (!s) return [];
    if (s.diffModel === '是') {
      return (s.models || []).reduce(function (acc, m) { return acc.concat(m.tests || []); }, []);
    }
    return s.tests || [];
  }
  function nameOf(node) { return String((SAMPLE_MOCK[node.id] || {}).name || node.label || '').trim(); }

  // 目标分类是否可挂载：返回 { ok, code, reason }
  function checkTarget(id, targetId) {
    var loc = locate(id);
    if (!loc) return { ok: false, code: 'gone', reason: '该样品已不存在' };
    var path = pathOf(TREES[loc.cat], targetId);
    var t = path && path[path.length - 1];
    if (!t || t.leaf) return { ok: false, code: 'missing', reason: '目标分类已不存在，请重新选择' };
    if (t === loc.parent) return { ok: false, code: 'current', reason: '样品已在该分类下' };
    if (subCats(t).length) return { ok: false, code: 'branch', reason: '样品只能挂在最底层分类下' };
    if (!NO_STD_CATS[loc.cat] && !stdOfPath(path)) return { ok: false, code: 'nostd', reason: '该分类及其上级没有标准文件节点，请先在「样品分类」中关联标准文件' };
    var dup = subSamples(t).some(function (o) { return nameOf(o) === nameOf(loc.node) || o.label === loc.node.label; });
    if (dup) return { ok: false, code: 'dup', reason: '目标分类下已有同名样品「' + nameOf(loc.node) + '」，请先修改样品名称' };
    return { ok: true, code: '', reason: '' };
  }

  // 编号规则中引用「层级 1 分类编号」的规则（与 system-params.html 默认规则一致）
  var NUMBERING_BY_L1 = { dlwz: ['试样编号'], aqgqj: ['委托编号', '试样编号'], hjjc: ['试样编号'], gcjc: ['试样编号'] };

  function previewMove(id, targetId) {
    var chk = checkTarget(id, targetId);
    if (!chk.ok) return chk;
    var loc = locate(id), s = SAMPLE_MOCK[id] || {};
    var toPath = pathOf(TREES[loc.cat], targetId), target = toPath[toPath.length - 1];
    var fromStd = s.standard || stdOfPath(loc.path), toStd = stdOfPath(toPath);
    var stdChanged = !sameStd(fromStd, toStd);
    var a = stdParts(fromStd), b = stdParts(toStd);
    var tests = allTests(s);
    var rule = isMarkEnabled(id) ? String(s.markRule || '') : '';
    var literals = (rule.match(/\[[^\]]*\]/g) || []).filter(function (seg) {
      return !/^\[\s*(样品信息|规格参数|型号信息)\./.test(seg) && mentionsStd(seg, fromStd, true);
    });
    var maxSort = subSamples(target).reduce(function (mx, o) { return Math.max(mx, Math.floor(sortOf(o))); }, 0);
    var l1From = loc.path[0], l1To = toPath[0];
    var numbering = null;
    if (l1From !== l1To && (l1From.code || '') !== (l1To.code || '')) {
      numbering = { rules: NUMBERING_BY_L1[loc.cat] || [], from: l1From.code || '', to: l1To.code || '' };
    }
    return {
      ok: true, cat: loc.cat, fromId: loc.parent.id, toId: target.id,
      fromPath: loc.path, toPath: toPath, fromText: pathText(loc.path), toText: pathText(toPath),
      fromStd: fromStd, toStd: toStd, stdChanged: stdChanged,
      versionOnly: !!(stdChanged && a && b && a.base === b.base),
      markUsesStd: stdChanged && /\[\s*样品信息\.标准号\s*\]/.test(rule),
      markLiterals: stdChanged && a && b && a.base !== b.base ? literals : [],
      staleBasis: stdChanged ? tests.filter(function (t) { return mentionsStd(t.basisList ? t.basisList.join('、') : t.basis, fromStd); }).length : 0,
      sort: maxSort + 1, numbering: numbering,
      kept: {
        models: s.diffModel === '是' ? (s.models || []).length : 0,
        specs: (s.sampleSpecs || []).length, tests: tests.length, judges: (s.judges || []).length
      }
    };
  }

  function nowText() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  // opts.expectFrom：打开弹窗时样品所在分类，用于发现并发移动
  // opts.sort：用户指定的排序值，不传则取目标分类最大值 +1
  function moveSample(id, targetId, opts) {
    opts = opts || {};
    syncMoves();
    var loc = locate(id);
    if (!loc) return { ok: false, code: 'gone', reason: '该样品已不存在' };
    if (opts.expectFrom && loc.parent.id !== opts.expectFrom) {
      return { ok: false, code: 'moved', reason: '该样品已被移动到「' + pathText(loc.path) + '」，请确认后重新操作' };
    }
    var pv = previewMove(id, targetId);
    if (!pv.ok) return pv;
    if (opts.sort !== undefined) {
      pv.sort = parseSort(opts.sort);
      if (!pv.sort) return { ok: false, code: 'sort', reason: '排序请输入大于 0 的整数' };
    }
    var data = readMoves();
    data.moves.push({
      id: id, name: loc.node.label, cat: loc.cat, from: pv.fromId, to: pv.toId, sort: pv.sort,
      fromPath: pv.fromText, toPath: pv.toText, fromStd: pv.fromStd, toStd: pv.toStd,
      operator: opts.operator || 'admin', time: nowText()
    });
    // 先落库再改内存：写入失败则整体不动
    try { global.localStorage.setItem(MOVE_KEY, JSON.stringify(data)); }
    catch (e) { return { ok: false, code: 'save', reason: '移动失败，样品仍在原分类下，请重试' }; }
    appliedMoves = data.moves.length;
    placeSample(loc, pv.toPath[pv.toPath.length - 1], pv.sort);
    return pv;
  }
  function moveLogs() { return readMoves().moves.slice(); }

  global.SampleDataStore = {
    catKeyOfName: catKeyOfName, catLabelOfNames: catLabelOfNames,
    isMarkEnabled: isMarkEnabled, setMarkEnabled: setMarkEnabled, markOf: markOf, liveMarkOf: liveMarkOf,
    MOVE_KEY: MOVE_KEY, catKeyOfId: catKeyOfId, locate: locate, pathOf: pathOf, pathText: pathText,
    isStd: isStd, stdOfPath: stdOfPath, checkTarget: checkTarget, previewMove: previewMove,
    parseSort: parseSort, nextBySort: nextBySort, moveSample: moveSample, syncMoves: syncMoves, moveLogs: moveLogs,
    MARK_FLAG_KEY: MARK_FLAG_KEY,
    TREES: TREES, SAMPLE_MOCK: SAMPLE_MOCK, AGRI: AGRI, CAT_LABELS: CAT_LABELS,
    getTree: getTree, getSample: getSample, findNode: findNode, leafLabel: leafLabel,
    modelsOf: modelsOf, modelOf: modelOf, testsOf: testsOf, sampleSpecsOf: sampleSpecsOf,
    buildMark: buildMark, removeSample: removeSample
  };
})(window);
