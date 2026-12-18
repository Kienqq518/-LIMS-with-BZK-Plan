/**
 * 样品台账：一行一件样品。实物路径一律排到最后的退样/留样节点，还样完成后二选一落地。
 * STORAGE_KEY 升版本后浏览器才会吃到新种子。
 */
(function (global) {
  var STORAGE_KEY = 'lims-sample-ledger-v12';
  var QUERY_KEY = 'lims-sample-ledger-query-v4';

  var TASK_STEPS = [
    '委托登记', '样品收样', '委托确认', '费用审核', '样品制备', '样品发样',
    '试样分发', '试验检测', '组内审核', '数据审核', '报告编制', '报告审核',
    '报告签发', '报告处理', '收费审批', '报告发放', '任务归档', '任务完成'
  ];
  var SPINE = ['委托登记', '收样', '制备', '发样', '试样分发', '领样', '检测', '还样'];
  /** 样品状态（原「流转状态」）：待接收 / 待检 / 在检 / 检毕 / 留样 / 退回。 */
  var LIST_FILTERS = ['待接收', '待检', '在检', '检毕', '留样', '退回'];
  var SAMPLE_STATUSES = LIST_FILTERS;
  /** 检测状态：未收样 / 待检测 / 检测中 / 已检测 / 已审核（完成组内审核）/ 已复审（完成数据审核）。 */
  var DETECT_STATUSES = ['未收样', '待检测', '检测中', '已检测', '已审核', '已复审'];
  var RESULT_FILTERS = ['合格', '不合格', '已过期', '/'];
  var PHASES = ['委托登记', '收样', '发样', '领样', '检测中', '检测完成', '待退样', '留库', '退回客户'];
  var FLOW_NODES = TASK_STEPS.slice();
  var SIGN_STEP = 13;

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function step(name, state, who, time, place, note, extra) {
    var row = { name: name, direction: 'forward', state: state, who: who, time: time, place: place, note: note };
    if (extra) Object.keys(extra).forEach(function (k) { row[k] = extra[k]; });
    return row;
  }
  function done(name, who, time, place, note, extra) { return step(name, '已完成', who, time, place, note, extra); }
  function doing(name, who, time, place, note, extra) { return step(name, '进行中', who, time, place, note, extra); }
  function pending(name) { return step(name, '未开始', '—', '', '—', '未发生'); }
  function back(name, who, time, place, note) {
    return { name: name, direction: 'back', state: '已完成', who: who, time: time, place: place, note: note };
  }

  function buildLedger(happened, afterReturn) {
    var byName = {};
    happened.forEach(function (row) {
      if (!byName[row.name]) byName[row.name] = [];
      byName[row.name].push(row);
    });
    var spine = [];
    SPINE.forEach(function (name) {
      if (name === '制备' && !byName[name]) return;
      var list = byName[name];
      if (list && list.length) spine = spine.concat(list);
      else spine.push(pending(name));
    });
    if (afterReturn === 'keep') {
      spine = spine.concat(byName['留样'] && byName['留样'].length ? byName['留样'] : [pending('留样')]);
    } else if (afterReturn === 'client') {
      spine = spine.concat(byName['退样'] && byName['退样'].length ? byName['退样'] : [pending('退样')]);
    } else {
      /* 还没选（含尚未还样）：一律补一个灰色节点「退样/留样」，台账永远排到最终去向 */
      spine.push(pending('退样/留样'));
    }
    var pendingRows = spine.filter(function (r) { return r.state === '未开始'; });
    var live = spine.filter(function (r) { return r.state !== '未开始'; }).concat(
      happened.filter(function (r) { return r.direction === 'back'; })
    );
    live.sort(function (a, b) { return (a.time || '').localeCompare(b.time || ''); });
    return live.concat(pendingRows);
  }

  function tPass(name, owner, at, specimen) { return { name: name, owner: owner, state: '已完成', result: '合格', finishedAt: at, specimen: specimen || '', remark: '' }; }
  function tFail(name, owner, at, remark, specimen) { return { name: name, owner: owner, state: '已完成', result: '不合格', finishedAt: at, specimen: specimen || '', remark: remark }; }
  function tWait(name, owner, state, specimen, remark) { return { name: name, owner: owner, state: state || '未开始', result: null, finishedAt: '', specimen: specimen || '', remark: remark || '' }; }

  var RES = '交流耐压试验';
  var BEND = '抗弯动负荷试验';
  var APP = '外观检查';

  var SEED = [
    {
      sampleNo: 'SC2026/0356-01', code: 'SC2026/0356', name: '绝缘操作杆', alias: '10kV操作杆',
      customer: '杭州应敏科技有限公司', spec: '10kV', model: '绝缘操作杆', mark: '10kV',
      status: '合格', taskStep: 18, taskType: '材料（安全工具器类）',
      recheckAt: '2027-04-18', returnApplied: false, afterReturn: 'keep',
      receiver: '赵工', receivedAt: '2026-10-16', orderDate: '2026-10-16', due: '2026-10-20',
      qty: '2 根', category: '委托试验', plant: '远东工器具', plantAddr: '江苏省宜兴市远东大道 1 号',
      manufacturer: '远东工器具', manufacturerAddr: '江苏省宜兴市远东大道 1 号',
      place: '留样室', resultAt: '2026-10-18 16:20',
      sender: '王客户', senderPhone: '13800003601', sendWay: '送样', receiveStatus: '完好',
      contact: '王客户', phone: '13800003601',
      photos: ['外观正面', '铭牌'],
      reportNo: 'SC2026/0356-01', reportStatus: '已签发',
      reportGeneratedAt: '2026-10-18 16:50', compiler: 'admin', compiledAt: '2026-10-18',
      reviewer: '周审核', reviewedAt: '2026-10-18', signer: '周签发', signedAt: '2026-10-18',
      tests: [tPass(RES, '王工', '2026-10-18 11:20', 'SC2026/0356-01-01'), tPass(BEND, '陈工', '2026-10-18 16:20', 'SC2026/0356-01-02')],
      ledger: buildLedger([
        done('委托登记', '李工', '2026-10-16 09:12', '业务室', '委托已受理'),
        done('收样', '赵工', '2026-10-16 10:40', '收样台', '到样完好'),
        done('制备', '张三', '2026-10-16 11:20', '制备间', '按任务单制样'),
        done('发样', '赵工', '2026-10-16 13:05', '样品库 A-03', '样品库发给实验室'),
        done('试样分发', '周主任', '2026-10-16 14:20', '试样分发台', '交流耐压试样分发给王工'),
        done('试样分发', '周主任', '2026-10-16 14:30', '试样分发台', '抗弯试样分发给陈工'),
        done('领样', '王工', '2026-10-17 08:30', '检测室 2', '领取交流耐压试样', { specimen: 'SC2026/0356-01-01' }),
        done('领样', '陈工', '2026-10-17 09:15', '检测室 1', '领取抗弯试样', { specimen: 'SC2026/0356-01-02' }),
        done('检测', '王工', '2026-10-18 13:40', '检测室 2', '交流耐压已完成'),
        done('检测', '陈工', '2026-10-18 16:20', '检测室 1', '抗弯已完成'),
        done('还样', '王工', '2026-10-18 16:40', '样品库 A-03', '剩余样品已还回样品库'),
        done('留样', '赵工', '2026-10-18 17:00', '留样室', '留样 90 天')
      ], 'keep')
    },
    {
      sampleNo: 'SC2026/0356-02', code: 'SC2026/0356', name: '绝缘硬梯', alias: '折叠式硬梯',
      customer: '杭州应敏科技有限公司', spec: '10kV', model: '绝缘硬梯', mark: '10kV',
      status: '检测中', taskStep: 8, taskType: '材料（安全工具器类）',
      recheckAt: '', returnApplied: false, afterReturn: '',
      receiver: '赵工', receivedAt: '2026-10-16', orderDate: '2026-10-16', due: '2026-11-25',
      qty: '1 架', category: '委托试验', plant: '远东工器具', plantAddr: '江苏省宜兴市远东大道 1 号',
      manufacturer: '远东工器具', manufacturerAddr: '江苏省宜兴市远东大道 1 号',
      place: '检测室 2', resultAt: '',
      sender: '王客户', senderPhone: '13800003601', sendWay: '送样', receiveStatus: '完好',
      contact: '王客户', phone: '13800003601',
      photos: ['外观正面'],
      reportNo: '', reportStatus: '',
      tests: [tPass(RES, '王工', '2026-11-19 11:40', 'SC2026/0356-02-01'), tWait(BEND, '王工', '检测中', 'SC2026/0356-02-02')],
      ledger: buildLedger([
        done('委托登记', '李工', '2026-10-16 09:12', '业务室', '与 01 同一委托'),
        done('收样', '赵工', '2026-10-16 10:46', '收样台', '到样完好'),
        done('发样', '赵工', '2026-10-16 11:12', '样品库 A-04', '无需制备，直接发样'),
        done('试样分发', '周主任', '2026-10-16 14:10', '试样分发台', '交流耐压、抗弯试样分发给王工'),
        done('领样', '王工', '2026-11-19 08:20', '检测室 2', '领取交流耐压、抗弯试样', { specimen: 'SC2026/0356-02-01、-02' }),
        doing('检测', '王工', '2026-11-19 09:00', '检测室 2', '交流耐压已完成，抗弯检测中')
      ], '')
    },
    {
      sampleNo: 'SC2026/0368-01', code: 'SC2026/0368', name: '安全带', alias: '围杆式安全带',
      customer: '宇宙设想有限公司', spec: '围杆式', model: '安全带', mark: '',
      status: '待收样', taskStep: 2, taskType: '材料（安全工具器类）',
      recheckAt: '', returnApplied: false, afterReturn: '',
      receiver: '尚未收样', receivedAt: '—', orderDate: '2026-11-18', due: '2026-11-30',
      qty: '1 条', category: '例行试验', plant: '杭工', plantAddr: '杭州市余杭区工一路 8 号',
      manufacturer: '杭工', manufacturerAddr: '杭州市余杭区工一路 8 号',
      place: '—', resultAt: '',
      sender: '', senderPhone: '', sendWay: '', receiveStatus: '',
      contact: '孙倩', phone: '13600001234',
      photos: [],
      reportNo: '', reportStatus: '',
      tests: [tWait(APP, '待分配'), tWait(RES, '待分配')],
      ledger: buildLedger([
        done('委托登记', '李工', '2026-11-18 14:08', '业务室', '委托已受理')
      ], '')
    },
    {
      sampleNo: 'SC2026/0341-01', code: 'SC2026/0341', name: '绝缘操作杆', alias: '10kV操作杆',
      customer: '东集西造有限公司', spec: '10kV', model: '绝缘操作杆', mark: '10kV',
      status: '不合格', taskStep: 12, taskType: '材料（安全工具器类）',
      recheckAt: '', returnApplied: false, afterReturn: 'client',
      receiver: '赵工', receivedAt: '2026-10-08', orderDate: '2026-10-08', due: '2026-10-18',
      qty: '1 根', category: '委托试验', plant: '杭工', plantAddr: '杭州市余杭区工一路 8 号',
      manufacturer: '杭工', manufacturerAddr: '杭州市余杭区工一路 8 号',
      place: '已退回客户', resultAt: '2026-10-17 15:10',
      sender: '刘工', senderPhone: '13700003410', sendWay: '送样', receiveStatus: '完好',
      contact: '刘工', phone: '13700003410',
      photos: ['外观正面', '端部'],
      reportNo: 'SC2026/0341-01', reportStatus: '审核中',
      reportGeneratedAt: '2026-10-17 16:30', compiler: 'admin', compiledAt: '2026-10-17',
      reviewer: '周审核', reviewedAt: '', signer: '', signedAt: '',
      tests: [tFail(RES, '王工', '2026-10-17 11:00', '泄漏电流超标', 'SC2026/0341-01-01'), tPass(BEND, '陈工', '2026-10-17 15:10', 'SC2026/0341-01-02')],
      ledger: buildLedger([
        done('委托登记', '李工', '2026-10-08 09:00', '业务室', '委托已受理'),
        done('收样', '赵工', '2026-10-08 10:20', '收样台', '到样完好'),
        done('制备', '张三', '2026-10-08 11:00', '制备间', '按任务单制样'),
        done('发样', '赵工', '2026-10-08 13:30', '样品库 B-01', '样品库发给实验室'),
        done('试样分发', '周主任', '2026-10-08 14:10', '试样分发台', '全部试样分发给王工'),
        done('领样', '王工', '2026-10-09 08:40', '检测室 2', '领取全部试样', { specimen: 'SC2026/0341-01-01、-02' }),
        done('检测', '王工', '2026-10-17 15:10', '检测室 2', '交流耐压不合格'),
        done('还样', '王工', '2026-10-17 16:00', '样品库 B-01', '余样还库'),
        done('退样', '赵工', '2026-10-20 10:30', '收样台', '退回客户，快递 SF20261020001')
      ], 'client')
    },
    {
      sampleNo: 'SC2026/0088-01', code: 'SC2026/0088', name: '10kV3芯电力电缆', alias: '',
      customer: '杭州应敏科技有限公司', spec: 'YJV-8.7/10 3×35', model: 'YJV-交联聚乙烯绝缘聚氯乙烯护套电力电缆', mark: 'YJV-8.7/10 3×35',
      status: '已过期', taskStep: 8, taskType: '材料（电线电缆、金具、金属材料类）',
      recheckAt: '', returnApplied: false, afterReturn: '',
      receiver: '李工', receivedAt: '2026-09-20', orderDate: '2026-09-20', due: '2026-09-28',
      qty: '1 根', category: '抽样试验', plant: '远东电缆', plantAddr: '江苏省宜兴市电缆工业园',
      manufacturer: '远东电缆', manufacturerAddr: '江苏省宜兴市电缆工业园',
      place: '检测室 2', resultAt: '',
      sender: '李客户', senderPhone: '13600000880', sendWay: '上门', receiveStatus: '完好',
      contact: '李客户', phone: '13600000880',
      photos: ['电缆盘', '截面'],
      reportNo: '', reportStatus: '',
      tests: [tWait(RES, '王工', '检测中', 'SC2026/0088-01-01'), tWait(APP, '王工', '', '', '外观试样未切取')],
      ledger: buildLedger([
        done('委托登记', '李工', '2026-09-20 09:05', '业务室', '委托已受理'),
        done('收样', '李工', '2026-09-20 10:18', '收样台', '到样完好'),
        done('发样', '李工', '2026-09-20 10:40', '样品库 B-02', '样品库发给实验室'),
        done('试样分发', '周主任', '2026-09-20 11:05', '试样分发台', '电缆试样分发给王工'),
        done('领样', '王工', '2026-09-26 08:30', '检测室 2', '已领样'),
        doing('检测', '王工', '2026-09-27 10:30', '检测室 2', '超过要求检测日期仍未完成')
      ], '')
    },
    {
      sampleNo: 'SC2026/0320-01', code: 'SC2026/0320', name: '绝缘操作杆', alias: '10kV操作杆',
      customer: '杭州数蚕智能科技有限公司', spec: '10kV', model: '绝缘操作杆', mark: '10kV',
      status: '检测中', taskStep: 8, taskType: '材料（安全工具器类）',
      recheckAt: '', returnApplied: false, afterReturn: '',
      receiver: '李工', receivedAt: '2026-11-10', orderDate: '2026-11-10', due: '2026-11-20',
      qty: '1 根', category: '委托试验', plant: '杭工', plantAddr: '杭州市余杭区工一路 8 号',
      manufacturer: '杭工', manufacturerAddr: '杭州市余杭区工一路 8 号',
      place: '检测室 2', resultAt: '',
      sender: '陈工', senderPhone: '13900003200', sendWay: '送样', receiveStatus: '完好',
      contact: '陈工', phone: '13900003200',
      photos: ['外观正面'],
      reportNo: '', reportStatus: '',
      tests: [tWait(RES, '王工', '检测中', 'SC2026/0320-01-01'), tWait(BEND, '陈工', '', '', '待陈工领样')],
      ledger: buildLedger([
        done('委托登记', '李工', '2026-11-10 09:05', '业务室', '委托已受理'),
        done('收样', '李工', '2026-11-10 10:18', '收样台', '到样完好'),
        done('发样', '李工', '2026-11-10 10:40', '样品库 B-02', '样品库发给实验室'),
        done('试样分发', '周主任', '2026-11-10 11:20', '试样分发台', '交流耐压、抗弯试样分发给王工'),
        back('退回试样分发', '王工', '2026-11-12 15:40', '试样分发台', '接收时发现试样与委托规格不符，退回试样分发人，未领样'),
        done('试样分发', '周主任', '2026-11-13 09:20', '试样分发台', '核对规格后重新分发给王工'),
        done('领样', '王工', '2026-11-13 10:05', '检测室 2', '领取核对后的试样', { specimen: 'SC2026/0320-01-01' }),
        doing('检测', '王工', '2026-11-13 10:30', '检测室 2', '复测中')
      ], '')
    },
    {
      sampleNo: 'SC2026/0377-01', code: 'SC2026/0377', name: '绝缘手套', alias: '10kV绝缘手套',
      customer: '温州南方电缆有限公司', spec: '10kV', model: '绝缘手套', mark: '10kV',
      status: '检测中', taskStep: 9, taskType: '材料（安全工具器类）',
      recheckAt: '', returnApplied: false, afterReturn: '',
      receiver: '赵工', receivedAt: '2026-11-20', orderDate: '2026-11-20', due: '2026-12-12',
      qty: '2 双', category: '委托试验', plant: '杭工', plantAddr: '杭州市余杭区工一路 8 号',
      manufacturer: '杭工', manufacturerAddr: '杭州市余杭区工一路 8 号',
      place: '样品库 B-03', resultAt: '',
      sender: '吴客户', senderPhone: '13800007700', sendWay: '送样', receiveStatus: '完好',
      contact: '吴客户', phone: '13800007700',
      photos: ['外观正面'],
      reportNo: '', reportStatus: '',
      tests: [tPass(RES, '王工', '2026-11-24 10:20', 'SC2026/0377-01-01'), tPass(APP, '王工', '2026-11-24 11:05', 'SC2026/0377-01-02')],
      ledger: buildLedger([
        done('委托登记', '李工', '2026-11-20 09:10', '业务室', '委托已受理'),
        done('收样', '赵工', '2026-11-20 10:20', '收样台', '到样完好'),
        done('发样', '赵工', '2026-11-20 14:00', '样品库 B-03', '样品库发给实验室'),
        done('试样分发', '周主任', '2026-11-20 15:10', '试样分发台', '交流耐压、外观试样分发给王工'),
        done('领样', '王工', '2026-11-21 08:40', '检测室 2', '领取交流耐压、外观试样', { specimen: 'SC2026/0377-01-01、-02' }),
        done('检测', '王工', '2026-11-24 11:05', '检测室 2', '两项试验均已完成，待组内审核'),
        doing('还样', '王工', '2026-11-24 11:30', '样品库 B-03', '余样已交回，待还样确认')
      ], '')
    },
    {
      sampleNo: 'SC2026/0381-01', code: 'SC2026/0381', name: '验电器', alias: '高压验电器',
      customer: '杭州应敏科技有限公司', spec: '10kV', model: '验电器', mark: '10kV',
      status: '检测中', taskStep: 10, taskType: '材料（安全工具器类）',
      recheckAt: '', returnApplied: false, afterReturn: '',
      receiver: '赵工', receivedAt: '2026-11-14', orderDate: '2026-11-14', due: '2026-12-18',
      qty: '1 支', category: '委托试验', plant: '远东工器具', plantAddr: '江苏省宜兴市远东大道 1 号',
      manufacturer: '远东工器具', manufacturerAddr: '江苏省宜兴市远东大道 1 号',
      place: '样品库 A-01', resultAt: '',
      sender: '王客户', senderPhone: '13800003601', sendWay: '送样', receiveStatus: '完好',
      contact: '王客户', phone: '13800003601',
      photos: ['外观正面'],
      reportNo: '', reportStatus: '',
      tests: [tPass(RES, '陈工', '2026-11-18 09:40', 'SC2026/0381-01-01'), tPass(BEND, '陈工', '2026-11-18 15:20', 'SC2026/0381-01-02')],
      ledger: buildLedger([
        done('委托登记', '李工', '2026-11-14 09:00', '业务室', '委托已受理'),
        done('收样', '赵工', '2026-11-14 10:30', '收样台', '到样完好'),
        done('制备', '张三', '2026-11-14 11:20', '制备间', '按任务单制样'),
        done('发样', '赵工', '2026-11-14 15:00', '样品库 A-01', '样品库发给实验室'),
        done('试样分发', '周主任', '2026-11-14 16:10', '试样分发台', '交流耐压、抗弯试样分发给陈工'),
        done('领样', '陈工', '2026-11-15 08:30', '检测室 1', '领取交流耐压、抗弯试样', { specimen: 'SC2026/0381-01-01、-02' }),
        done('检测', '陈工', '2026-11-18 15:20', '检测室 1', '两项试验均已完成'),
        done('还样', '陈工', '2026-11-18 16:00', '样品库 A-01', '余样还库')
      ], '')
    },
    {
      sampleNo: 'SC2026/0399-01', code: 'SC2026/0399', name: '携带型短路接地线', alias: '接地线',
      customer: '杭州数蚕智能科技有限公司', spec: '10kV · 25mm²', model: '组合式', mark: '10kV',
      leafId: 'groundwire', standard: 'DLT 1476-2023',
      status: '在检', taskStep: 8, taskType: '材料（安全工器具类）',
      recheckAt: '', returnApplied: false, afterReturn: '',
      receiver: '赵工', receivedAt: '2026-11-26', orderDate: '2026-11-26', due: '2026-12-20',
      qty: '1 组', category: '委托试验', plant: '杭工', plantAddr: '杭州市余杭区工一路 8 号',
      manufacturer: '杭工', manufacturerAddr: '杭州市余杭区工一路 8 号',
      place: '样品库 A-02', resultAt: '',
      sender: '林客户', senderPhone: '13800009900', sendWay: '送样', receiveStatus: '完好',
      contact: '林客户', phone: '13800009900',
      photos: ['外观正面'],
      reportNo: '', reportStatus: '',
      tests: [
        tWait('外观检查', '王工', '已完成', 'SC2026/0399-01-01'),
        tWait('线缆成组直流电阻试验', '王工', '检测中', 'SC2026/0399-01-01、-02、-03',
          '第一种：试样数量=3（端数）→ 检测页 3 行'),
        tWait('接地操作杆工频耐压试验', '王工', '未开始', 'SC2026/0399-01-04、-05、-06')
      ],
      ledger: buildLedger([
        done('委托登记', '李工', '2026-11-26 09:20', '业务室', '委托已受理'),
        done('收样', '赵工', '2026-11-26 10:30', '收样台', '到样完好'),
        done('发样', '赵工', '2026-11-27 09:10', '样品库 A-02', '样品库发给实验室'),
        done('试样分发', '周主任', '2026-11-27 10:00', '试样分发台', '成组电阻 + 操作杆耐压已分发'),
        done('领样', '王工', '2026-11-28 08:40', '检测室 2', '领取成组电阻 3 个端试样', { specimen: 'SC2026/0399-01-01、-02、-03' }),
        doing('检测', '王工', '2026-11-28 09:10', '检测室 2', '成组直流电阻：试样数量=3，一行一端录入中')
      ], '')
    }
  ];

  function load() {
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved && saved.items && saved.items.length) return saved.items;
      }
    } catch (e) { /* ignore */ }
    return clone(SEED);
  }
  function save(items) {
    try { global.localStorage.setItem(STORAGE_KEY, JSON.stringify({ items: items })); } catch (e) { /* ignore */ }
  }

  var items = load();

  function get(sampleNo) {
    var compact = String(sampleNo || '').replace(/\s/g, '');
    for (var i = 0; i < items.length; i++) {
      if (items[i].sampleNo === compact) return items[i];
    }
    return null;
  }

  function isReceived(s) { return s.receivedAt && s.receivedAt !== '—'; }
  function testsDone(s) { return s.tests.length > 0 && s.tests.every(function (t) { return t.state === '已完成'; }); }

  function dueOffset(due, day) {
    day = day || today();
    var a = day.split('-').map(Number);
    var b = due.split('-').map(Number);
    return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
  }
  function dueUrgency(due, status) {
    if (status === '合格' || status === '不合格') return { tone: 'normal', days: 0, text: '' };
    var left = dueOffset(due);
    if (left < 0) return { tone: 'overdue', days: Math.max(1, -left), text: '' };
    if (left <= 2) return { tone: 'soon', days: left, text: '' };
    return { tone: 'normal', days: left, text: '' };
  }

  function taskNode(s) {
    return TASK_STEPS[(s.taskStep || 1) - 1] || '—';
  }
  function isSigned(s) {
    return (s.taskStep || 0) >= SIGN_STEP;
  }
  function signOverdue(s) {
    if (isSigned(s)) {
      var at = String(s.signedAt || '').slice(0, 10);
      if (!at) return { overdue: false, days: 0, text: '' };
      var late = dueOffset(s.due, at);
      if (late >= 0) return { overdue: false, days: 0, text: '' };
      var n = Math.max(1, -late);
      return { overdue: true, days: n, text: '逾期' + n + '天' };
    }
    var left = dueOffset(s.due);
    if (left >= 0) return { overdue: false, days: 0, text: '' };
    var days = Math.max(1, -left);
    return { overdue: true, days: days, text: '逾期' + days + '天' };
  }
  function resultLabel(s) {
    if (s.status === '合格') return '合格';
    if (s.status === '不合格') return '不合格';
    if (s.status === '已过期') return '已过期';
    return '/';
  }
  /**
   * 样品状态：只看实物与试验走到哪，不看结论。
   * 待接收→待检→在检→检毕，还样后二选一落 留样 / 退回（退样＝退回客户）。
   * 回退（检测员接收时退回试样分发人）不单独成态，状态按退回后实际所处环节走。
   */
  function flowStatus(s) {
    if (!isReceived(s)) return '待接收';
    if (s.afterReturn === 'keep') return '留样';
    if (s.afterReturn === 'client') return '退回';
    if (testsDone(s)) return '检毕';
    var testing = (s.tests || []).some(function (t) { return t.state === '检测中' || t.state === '已完成'; });
    if (testing || s.taskStep >= 8) return '在检';
    return '待检';
  }
  function receiveNote(s) {
    var rows = (s.ledger || []).filter(function (r) { return r.name === '收样' && r.state === '已完成'; });
    return rows.length ? rows[rows.length - 1].note : '';
  }
  function receiveTime(s) {
    var rows = (s.ledger || []).filter(function (r) { return r.name === '收样' && r.state === '已完成'; });
    if (rows.length && rows[rows.length - 1].time) return rows[rows.length - 1].time;
    return s.receivedAt && s.receivedAt !== '—' ? s.receivedAt : '—';
  }
  /**
   * 检测状态：未收样 / 待检测 / 检测中 / 已检测 / 已审核（完成组内审核）/ 已复审（完成数据审核）。
   * 组内审核＝⑨、数据审核＝⑩，taskStep 是当前在办节点，故 >=10 即组内审核已完成、>=11 即数据审核已完成。
   */
  /**
   * 试验项「状态」列取检测状态六档口径：单项自身进度 + 样品审核进度。
   * 未收样＝样品尚未收样；待检测＝该项未开始；检测中＝该项在办；
   * 已检测＝该项已完成（不论合格与否，结果看检测结论）；
   * 已审核＝该项完成且样品已过 ⑨ 组内审核；已复审＝该项完成且样品已过 ⑩ 数据审核。
   */
  function testStateLabel(s, t) {
    if (!isReceived(s)) return '未收样';
    if (t && t.state === '检测中') return '检测中';
    if (!t || t.state !== '已完成') return '待检测';
    if (s.taskStep >= 11) return '已复审';
    if (s.taskStep >= 10) return '已审核';
    return '已检测';
  }

  /**
   * 试验项「状态」列取检测状态六档口径：单项自身进度 + 样品审核进度。
   * 未收样＝样品尚未收样；待检测＝该项未开始；检测中＝该项在办；
   * 已检测＝该项已完成（不论合格与否，结果看检测结论）；
   * 已审核＝该项完成且样品已过 ⑨ 组内审核；已复审＝该项完成且样品已过 ⑩ 数据审核。
   */
  function testStateLabel(s, t) {
    if (!isReceived(s)) return '未收样';
    if (t && t.state === '检测中') return '检测中';
    if (!t || t.state !== '已完成') return '待检测';
    if (s.taskStep >= 11) return '已复审';
    if (s.taskStep >= 10) return '已审核';
    return '已检测';
  }

  function labelDetectStatus(s) {
    if (!isReceived(s)) return '未收样';
    if (s.taskStep >= 11) return '已复审';
    if (s.taskStep >= 10) return '已审核';
    if (testsDone(s)) return '已检测';
    var started = (s.tests || []).some(function (t) { return t.state === '检测中' || t.state === '已完成'; });
    if (started || s.taskStep >= 8) return '检测中';
    return '待检测';
  }
  function dash(v) {
    v = String(v == null ? '' : v).trim();
    return v && v !== '—' ? v : '—';
  }
  function specModel(s) {
    var model = String((s && s.model) || '').trim();
    var spec = String((s && s.spec) || '').trim();
    if (model && spec && model !== spec) return model + ' ' + spec;
    return dash(model || spec);
  }
  /**
   * 名单「规格型号」列取值：样品数据页的产品标记开关开启 -> 显示产品标记；
   * 未开启（或开启但没配出值）-> 显示型号 + 规格拼接。
   * 开关按样品名称在样品数据分类树里找到叶节点后取 isMarkEnabled；找不到叶节点时按「产品标记有值即视为开启」兜底。
   */
  function specModelCell(s) {
    var st = global.SampleDataStore;
    var mark = String((s && s.mark) || '').trim();
    var on = !!mark;
    if (st && st.TREES && st.isMarkEnabled && st.getTree) {
      var leaf = '';
      Object.keys(st.TREES).forEach(function (cat) {
        if (leaf) return;
        (function walk(nodes) {
          (nodes || []).forEach(function (n) {
            if (!leaf && n.leaf && n.label === s.name) leaf = n.id;
            walk(n.children);
          });
        })(st.getTree(cat));
      });
      if (leaf) on = !!st.isMarkEnabled(leaf);
    }
    if (on && mark) return mark;
    return specModel(s);
  }

  function contactOf(s) { return dash((s && (s.contact || s.sender)) || ''); }
  function phoneOf(s) { return dash((s && (s.phone || s.senderPhone)) || ''); }
  function testersOf(s) {
    var names = [];
    ((s && s.tests) || []).forEach(function (t) {
      var who = String((t && t.owner) || '').trim();
      if (!who || who === '待分配') return;
      if (names.indexOf(who) < 0) names.push(who);
    });
    return names.length ? names.join('、') : '—';
  }
  function detectAt(s) {
    var last = '';
    ((s && s.tests) || []).forEach(function (t) {
      if (t && t.finishedAt && t.finishedAt > last) last = t.finishedAt;
    });
    return dash(last || (s && s.resultAt) || '');
  }
  function returnAt(s) {
    var rows = ((s && s.ledger) || []).filter(function (r) {
      return r.name === '退样' && r.state === '已完成' && r.time;
    });
    return rows.length ? rows[rows.length - 1].time : '—';
  }

  function currentFlow(s) {
    var active = (s.ledger || []).filter(function (r) { return r.state === '进行中'; });
    if (active.length) return active[active.length - 1];
    var doneRows = (s.ledger || []).filter(function (r) { return r.state === '已完成'; });
    if (doneRows.length) return doneRows[doneRows.length - 1];
    return (s.ledger || [])[0] || { name: '—', state: '未开始', who: '—', place: '—', direction: 'forward' };
  }
  function flowLabel(stepRow) {
    if (stepRow.name === '检测' && stepRow.state === '进行中') return '检测中';
    return stepRow.name;
  }
  function flowActor(stepRow) {
    var who = stepRow.who === '—' ? '' : stepRow.who;
    var place = stepRow.place === '—' ? '' : stepRow.place;
    if (who && place) return who + '·' + place;
    return who || place || stepRow.note || '暂无';
  }

  /**
   * 去向句：按台账实际处置生成，不写死。
   * 留样 / 退样已完成 → 「还样后走留样 / 退样。」；还样已完成但还没选 → 「余样待办理留样或退样。」；尚未还样 → 「余样待还样。」
   */
  function dispositionCopy(s) {
    var done = function (name) {
      return (s.ledger || []).some(function (r) { return r.name === name && r.state === '已完成'; });
    };
    if (s.afterReturn === 'keep' || done('留样')) return '还样后走留样。';
    if (s.afterReturn === 'client' || done('退样')) return '还样后走退样。';
    return done('还样') ? '余样待办理留样或退样。' : '余样待还样。';
  }

  /*
   * 结论说明＝四段拼接：结论句 +（不合格项句）+（出具时间句）+（去向句）。
   * 判定一律按实际数据推导（是否收样 / 检测结论 / 试验项完成度），不读老的 status 字符串，
   * 避免出现「已完成 2/2 项」却写「检测尚未完成」这类自相矛盾。
   */
  function resultCopy(s) {
    var doneN = (s.tests || []).filter(function (t) { return t.state === '已完成'; }).length;
    var total = (s.tests || []).length;
    if (!isReceived(s)) return '样品尚未收样，暂无检测结果。';
    var res = resultLabel(s);
    if (res === '合格') return '检测结论为合格。出具时间 ' + dash(s.resultAt) + '。' + dispositionCopy(s);
    if (res === '不合格') {
      var names = (s.tests || []).filter(function (t) { return t.result === '不合格'; }).map(function (t) { return t.name; }).join('、');
      return '检测结论为不合格。不合格项：' + (names || '—') + '。出具时间 ' + dash(s.resultAt) + '。' + dispositionCopy(s);
    }
    if (res === '已过期') return '已超过要求检测日期 ' + s.due + '，检测未完成，不能出具结论。';
    if (testsDone(s)) return '试验已全部完成，检测结论待组内审核与报告环节出具。已完成 ' + doneN + '/' + total + ' 项。';
    return '检测尚未完成，暂不出具合格或不合格结论。已完成 ' + doneN + '/' + total + ' 项。';
  }

  function matchesListFilter(s, filter) {
    if (!filter || filter === '全部') return true;
    if (filter === '待收样') return flowStatus(s) === '待接收';
    return flowStatus(s) === filter;
  }

  function inRange(date, from, to) {
    if (!date || date === '—') return !from && !to;
    if (from && date < from) return false;
    if (to && date > to) return false;
    return true;
  }

  function matchesPhase(s, phase) {
    if (phase === '委托登记') return !isReceived(s);
    if (phase === '收样') return isReceived(s);
    if (phase === '发样') return s.taskStep > 6;
    if (phase === '领样') {
      var picks = (s.ledger || []).filter(function (r) { return r.name === '领样'; });
      return picks.length > 0 && picks.every(function (r) { return r.state === '已完成'; });
    }
    if (phase === '检测中') return s.status === '检测中' || s.tests.some(function (t) { return t.state === '检测中'; });
    if (phase === '检测完成') return testsDone(s);
    /* 旧九档已并入六档样品状态（App 批注同一张映射）：待退样→检毕、留库→留样、退回客户→退回 */
    if (phase === '待退样') return flowStatus(s) === '检毕';
    if (phase === '留库') return flowStatus(s) === '留样';
    return flowStatus(s) === '退回';
  }

  function matchesQuery(s, q) {
    q = q || {};
    var keyword = (q.keyword || '').trim().toLowerCase().replace(/-/g, '');
    if (keyword) {
      /* 别名参与匹配：页首名称位显示的是别名，业务员就会拿别名来搜 */
      var hay = (s.sampleNo + ' ' + s.code + ' ' + s.name + ' ' + (s.alias || '') + ' ' + s.customer).toLowerCase().replace(/-/g, '');
      if (hay.indexOf(keyword) < 0) return false;
    }
    if (q.code && s.code.indexOf(q.code.trim()) < 0) return false;
    if (q.sampleNo && s.sampleNo.indexOf(q.sampleNo.trim()) < 0) return false;
    if (q.name) {
      var nameKey = q.name.trim();
      if (s.name.indexOf(nameKey) < 0 && String(s.alias || '').indexOf(nameKey) < 0) return false;
    }
    if (q.customer && s.customer.indexOf(q.customer.trim()) < 0) return false;
    var date = q.dateKind === 'receive' ? s.receivedAt : s.orderDate;
    if (!inRange(date, q.from || '', q.to || '')) return false;
    var nodes = q.nodes;
    if (!nodes && q.node) nodes = Array.isArray(q.node) ? q.node : [q.node];
    if (nodes && nodes.length) {
      var cur = taskNode(s);
      var hit = false;
      for (var i = 0; i < nodes.length; i++) { if (nodes[i] && nodes[i] === cur) { hit = true; break; } }
      if (!hit) return false;
    }
    if (q.result) {
      if (resultLabel(s) !== q.result) return false;
    }
    var overdue = signOverdue(s).overdue;
    if (q.timeliness === '逾期' && !overdue) return false;
    if (q.timeliness === '未逾期' && overdue) return false;
    if (q.detectStatus && labelDetectStatus(s) !== q.detectStatus) return false;
    if (q.phase && !matchesPhase(s, q.phase)) return false;
    if (!matchesListFilter(s, q.status || q.chip)) return false;
    return true;
  }

  function compareDate(a, b, desc) {
    var emptyA = !a || a === '—';
    var emptyB = !b || b === '—';
    if (emptyA !== emptyB) return emptyA ? 1 : -1;
    if (a === b) return 0;
    var order = a < b ? -1 : 1;
    return desc ? -order : order;
  }
  function queryList(q) {
    q = q || {};
    return items.filter(function (s) { return matchesQuery(s, q); }).sort(function (a, b) {
      return compareDate(a.sampleNo, b.sampleNo, true);
    });
  }

  function persistQuery(q) {
    try { global.sessionStorage.setItem(QUERY_KEY, JSON.stringify(q || {})); } catch (e) { /* ignore */ }
  }
  function loadQuery() {
    try {
      var raw = global.sessionStorage.getItem(QUERY_KEY);
      if (raw) return JSON.parse(raw) || {};
    } catch (e) { /* ignore */ }
    return {};
  }

  /** 试验项的试样编码：优先取试验项自身，缺失时回退同一检测员最近一条领样记录；都没有返回空串（页面显示 —）。 */
  function testSpecimen(s, t) {
    var code = String((t && t.specimen) || '').trim();
    if (code) return code;
    var owner = (t && t.owner) || '';
    var picks = ((s && s.ledger) || []).filter(function (r) {
      return r.name === '领样' && r.specimen && (r.who === owner || r.who === '—');
    });
    return picks.length ? String(picks[picks.length - 1].specimen) : '';
  }

  function recordsOf(s) {
    return (s.tests || []).filter(function (t) { return t.state === '已完成'; }).map(function (t, i) {
      return {
        id: 'ledger-' + s.sampleNo + '-' + i,
        fileName: s.sampleNo + ' ' + s.name + ' ' + t.name + '记录单',
        specimenIds: [s.sampleNo],
        modeKey: 'specimen-each',
        createdAt: t.finishedAt,
        invalid: false
      };
    });
  }

  function progressText(s) {
    var done = (s.tests || []).filter(function (t) { return t.state === '已完成'; }).length;
    var fail = (s.tests || []).filter(function (t) { return t.result === '不合格'; }).length;
    var txt = done + '/' + (s.tests || []).length;
    if (fail) txt += '（不合格 ' + fail + ' 项）';
    return txt;
  }

  /** 检测进度：试验项按状态计数，供「检测信息」进度条取数（进度只看状态，结果另算）。 */
  function testProgress(s) {
    var tests = (s && s.tests) || [];
    var out = { total: tests.length, done: 0, doing: 0, wait: 0, pass: 0, fail: 0, pct: 0, lastDoneAt: '' };
    tests.forEach(function (t) {
      if (t.state === '已完成') {
        out.done += 1;
        if (t.result === '不合格') out.fail += 1; else out.pass += 1;
        if (t.finishedAt && t.finishedAt > out.lastDoneAt) out.lastDoneAt = t.finishedAt;
      } else if (t.state === '检测中') {
        out.doing += 1;
      } else {
        out.wait += 1;
      }
    });
    out.pct = out.total ? Math.round(out.done / out.total * 100) : 0;
    return out;
  }

  function hasBack(s) {
    return (s.ledger || []).some(function (r) { return r.direction === 'back'; });
  }

  function titleName(s) {
    var alias = String((s && s.alias) || '').trim();
    var name = String((s && s.name) || '').trim();
    if (alias && alias !== name) return alias + '（' + name + '）';
    return name;
  }

  var LEDGER_AS_TASK = {
    '委托登记': '委托登记',
    '收样': '样品收样',
    '制备': '样品制备',
    '发样': '样品发样',
    '领样': '试样分发',
    '检测': '试验检测'
  };

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function stampMs(raw) {
    var t = String(raw || '').replace('T', ' ').trim();
    var m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (!m) return 0;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  }

  function formatStamp(ms) {
    var d = new Date(ms);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()) +
      ' ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) + ':' + pad2(d.getUTCSeconds());
  }

  function defaultWho(stepName, s) {
    var map = {
      '委托登记': '李工',
      '样品收样': (s.receiver && s.receiver !== '尚未收样') ? s.receiver : '赵工',
      '委托确认': 'admin',
      '费用审核': 'admin',
      '样品制备': '张三',
      '样品发样': '赵工',
      '试样分发': '王工',
      '试验检测': '王工',
      '组内审核': 'admin',
      '数据审核': 'admin',
      '报告编制': s.compiler || 'admin',
      '报告审核': s.reviewer || '周审核',
      '报告签发': s.signer || '周签发',
      '报告处理': 'admin',
      '收费审批': 'admin',
      '报告发放': 'admin',
      '任务归档': 'admin',
      '任务完成': 'admin'
    };
    return map[stepName] || 'admin';
  }

  function normalizeStamp(raw) {
    var t = String(raw || '').trim();
    if (!t) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t + ' 09:00:00';
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(t)) return t + ':00';
    return t;
  }

  /** 委托 18 步时间轴，口径与顶栏「合同流程」弹窗一致。 */
  function taskFlowOf(s) {
    if (!s) return [];
    var hits = {};
    (s.ledger || []).forEach(function (r) {
      var key = LEDGER_AS_TASK[r.name];
      if (!key || r.state === '未开始' || !r.time) return;
      if (!hits[key]) hits[key] = { user: r.who || defaultWho(key, s), time: normalizeStamp(r.time) };
    });
    if (s.reportGeneratedAt || s.compiledAt) {
      hits['报告编制'] = {
        user: s.compiler || 'admin',
        time: normalizeStamp(s.reportGeneratedAt || s.compiledAt)
      };
    }
    if (s.reviewedAt) {
      hits['报告审核'] = { user: s.reviewer || '周审核', time: normalizeStamp(s.reviewedAt) };
    }
    if (s.signedAt) {
      hits['报告签发'] = { user: s.signer || '周签发', time: normalizeStamp(s.signedAt) };
    }
    var cur = Math.max(1, Number(s.taskStep) || 1);
    var allDone = cur >= TASK_STEPS.length;
    var startMs = stampMs((s.ledger && s.ledger[0] && s.ledger[0].time) || s.orderDate || '2026-01-01');
    if (!startMs) startMs = stampMs('2026-01-01 09:00:00');
    var prevMs = 0;
    return TASK_STEPS.map(function (name, i) {
      var done = (i + 1) < cur || allDone;
      if (!done) return { name: name, user: '', time: '' };
      var hit = hits[name];
      var ms = hit ? stampMs(hit.time) : 0;
      if (!ms || ms <= prevMs) ms = prevMs ? prevMs + 12 * 60 * 1000 + 30 * 1000 : startMs;
      prevMs = ms;
      return { name: name, user: (hit && hit.user) || defaultWho(name, s), time: formatStamp(ms) };
    });
  }

  /** 台账节点名 -> 对应的委托任务流程节点（18 步）。实物动作不在 18 步内，单独给文案。 */
  var LEDGER_TO_TASK = {
    '委托登记': { step: 1 },
    '收样': { step: 2 },
    '制备': { step: 5 },
    '发样': { step: 6, actor: '样品管理员发给实验室主任' },
    '试样分发': { step: 7, actor: '实验室主任发给检测员' },
    '领样': { step: 7, tail: '检测员签收' },
    '检测': { step: 8 },
    '还样': { text: '实物动作·⑧ 之后' },
    '留样': { text: '实物动作·还样后二选一' },
    '退样': { text: '实物动作·还样后二选一' },
    '退样/留样': { text: '实物动作·还样后二选一' }
  };
  var CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];
  function taskStepLabel(step) {
    return (CIRCLED[step - 1] || String(step)) + ' ' + TASK_STEPS[step - 1];
  }
  /** 返回如「⑥ 样品发样」；回退行「退回试样分发」返回「回退至 ⑦ 试样分发」；无对应返回 ''。 */
  function ledgerTaskLabel(name) {
    var n = String(name || '').trim();
    if (!n) return '';
    if (n.indexOf('退回') === 0) {
      var to = ledgerTaskLabel(n.slice(2));
      return to ? '回退至 ' + to : '回退';
    }
    var m = LEDGER_TO_TASK[n];
    if (!m) return '';
    if (m.text) return m.text;
    if (!m.step) return '';
    return taskStepLabel(m.step) + (m.tail ? '·' + m.tail : '');
  }

  function byCode(code) {
    var c = String(code || '').replace(/\s/g, '');
    return items.filter(function (s) { return s.code === c; });
  }

  global.SampleLedger = {
    STORAGE_KEY: STORAGE_KEY,
    TASK_STEPS: TASK_STEPS,
    LIST_FILTERS: LIST_FILTERS,
    SAMPLE_STATUSES: SAMPLE_STATUSES,
    DETECT_STATUSES: DETECT_STATUSES,
    RESULT_FILTERS: RESULT_FILTERS,
    PHASES: PHASES,
    FLOW_NODES: FLOW_NODES,
    items: function () { return items; },
    get: get,
    query: queryList,
    currentFlow: currentFlow,
    flowLabel: flowLabel,
    flowActor: flowActor,
    dueUrgency: dueUrgency,
    signOverdue: signOverdue,
    taskNode: taskNode,
    flowStatus: flowStatus,
    ledgerTaskLabel: ledgerTaskLabel,
    taskStepLabel: taskStepLabel,
    resultLabel: resultLabel,
    receiveNote: receiveNote,
    receiveTime: receiveTime,
    labelDetectStatus: labelDetectStatus,
    testStateLabel: testStateLabel,
    testStateLabel: testStateLabel,
    specModel: specModel,
    specModelCell: specModelCell,
    contactOf: contactOf,
    phoneOf: phoneOf,
    testersOf: testersOf,
    detectAt: detectAt,
    returnAt: returnAt,
    isSigned: isSigned,
    testsDone: testsDone,
    testSpecimen: testSpecimen,
    resultCopy: resultCopy,
    dispositionCopy: dispositionCopy,
    recordsOf: recordsOf,
    progressText: progressText,
    testProgress: testProgress,
    hasBack: hasBack,
    titleName: titleName,
    taskFlowOf: taskFlowOf,
    byCode: byCode,
    persistQuery: persistQuery,
    loadQuery: loadQuery,
    today: today
  };
})(window);
