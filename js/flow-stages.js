/**
 * LIMS 流程阶段常量（与系统参数-流程设置对齐）
 */
(function (global) {
  /** 完整流程顺序 */
  var FLOW_ORDER = [
    '委托登记', '样品收样', '委托确认', '费用审核', '样品制备', '样品发样', '试样分发',
    '试验检测', '组内审核', '数据审核', '报告编制', '报告审核', '报告签发',
    '报告处理', '收费审批', '报告发放', '任务归档', '任务完成'
  ];

  /** 报告签发及后续流程（含报告签发） */
  var POST_SIGN_STAGES = [
    '报告签发', '报告处理', '收费审批', '报告发放', '任务归档', '任务完成'
  ];

  /** 报告签发之前的流程 */
  var PRE_SIGN_STAGES = FLOW_ORDER.filter(function (s) {
    return POST_SIGN_STAGES.indexOf(s) === -1;
  });

  /** 列表/历史别名 → 标准节点名（筛选用） */
  var PROGRESS_ALIAS = {
    '样品准备': '样品制备',
    '样品入库': '样品发样',
    '样品发放': '样品发样',
    '检测检验': '试验检测'
  };

  var HIDDEN_KEY = 'lims.flow.hidden.v1';

  function readHidden() {
    try {
      var store = global.localStorage;
      var raw = store && store.getItem(HIDDEN_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.map(String) : [];
    } catch (e) {
      return [];
    }
  }

  /** 写入被流程设置关掉的节点名（固定节点不应出现在此列表） */
  function setHidden(names) {
    var store = global.localStorage;
    if (!store) return;
    var list = (names || []).map(String).filter(function (n) {
      return FLOW_ORDER.indexOf(n) !== -1;
    });
    store.setItem(HIDDEN_KEY, JSON.stringify(list));
  }

  function isHidden(name) {
    return readHidden().indexOf(String(name || '')) !== -1;
  }

  /** 当前启用、可供筛选/展示的节点（隐藏结点不出现） */
  function visibleOrder() {
    return FLOW_ORDER.filter(function (n) { return !isHidden(n); });
  }

  function canonicalProgress(name) {
    var n = String(name || '').trim();
    if (!n) return '';
    if (PROGRESS_ALIAS[n]) return PROGRESS_ALIAS[n];
    return n;
  }

  function progressIndex(name) {
    var canon = canonicalProgress(name);
    var i = FLOW_ORDER.indexOf(canon);
    return i;
  }

  /** 行上的进度文案是否等于下拉选中的标准节点（含别名） */
  function progressMatches(rowProgress, selectedNode) {
    if (!selectedNode) return true;
    var a = progressIndex(rowProgress);
    var b = progressIndex(selectedNode);
    if (a < 0 || b < 0) return String(rowProgress || '') === String(selectedNode || '');
    return a === b;
  }

  function isPostReportSign(status) {
    return POST_SIGN_STAGES.indexOf(status) !== -1;
  }

  /** 样品是否判定合格（未提供 judgment 时兼容旧数据：默认视为合格） */
  function isJudgmentPassed(item) {
    if (!item) return false;
    if (item.judgment == null || item.judgment === '') return true;
    return item.judgment === '合格' || item.judgment === 'pass' || item.judgment === true;
  }

  /** 是否展示/允许打印合格证：报告签发及后续 + 判定合格 + 短链未作废 */
  function canShowCert(item) {
    if (!item || !isPostReportSign(item.status)) return false;
    if (item.certRevoked) return false;
    if (!isJudgmentPassed(item)) return false;
    return true;
  }

  global.FlowStages = {
    FLOW_ORDER: FLOW_ORDER,
    POST_SIGN_STAGES: POST_SIGN_STAGES,
    PRE_SIGN_STAGES: PRE_SIGN_STAGES,
    PROGRESS_ALIAS: PROGRESS_ALIAS,
    HIDDEN_KEY: HIDDEN_KEY,
    readHidden: readHidden,
    setHidden: setHidden,
    isHidden: isHidden,
    visibleOrder: visibleOrder,
    canonicalProgress: canonicalProgress,
    progressIndex: progressIndex,
    progressMatches: progressMatches,
    isPostReportSign: isPostReportSign,
    isJudgmentPassed: isJudgmentPassed,
    canShowCert: canShowCert
  };
})(window);
