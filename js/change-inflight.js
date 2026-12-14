/**
 * 委托变更申请：一张申请只对应一种变动，同一委托允许同时有多张待审申请。
 * 变更审批按委托编号收口，不按申请单拆行。
 */
(function (global) {
  var STORAGE_KEY = 'lims_change_inflight_v3';

  var SEED = [
    { id: 'chg-0068-info', code: 'SC2026/0068', kind: 'info', type: 'modify', sample: '', content: '客户要求完成日期 从 2026-06-12 修改为 2026-06-20', why: '客户延期', applyTime: '2026-06-05 09:10:00', status: 'pending' },
    { id: 'chg-0068-add', code: 'SC2026/0068', kind: 'add', type: 'add', sample: '绝缘操作杆', content: '新增样品「绝缘操作杆」，数量 1', why: '现场增补检测', applyTime: '2026-06-05 11:20:00', status: 'pending' },
    { id: 'chg-0067-del', code: 'SC2026/0067', kind: 'del', type: 'del', sample: '绝缘操作杆', content: '删除样品「绝缘操作杆」，数量 1', why: '客户取消该项', applyTime: '2026-10-24 09:00:00', status: 'pending' },
    { id: 'chg-0055-info', code: 'SC2026/0055', kind: 'info', type: 'modify', sample: '', content: '业务员 从 梁倩 修改为 业务员A', why: '11', applyTime: '2026-09-20 09:15:00', status: 'pending' },
    { id: 'chg-0053-info', code: 'SC2026/0053', kind: 'info', type: 'modify', sample: '', content: '客户联系人 从 何宇 修改为 林晓', why: '客户更换对接人', applyTime: '2026-09-16 14:30:00', status: 'pending' },
    { id: 'chg-0051-modify', code: 'SC2026/0051', kind: 'modify', type: 'modify', sample: '遮蔽罩', content: '修改样品「遮蔽罩」规格 从 10kV 修改为 35kV', why: '现场规格更正', applyTime: '2026-09-11 10:20:00', status: 'pending' },
    { id: 'chg-0049-add', code: 'SC2026/0049', kind: 'add', type: 'add', sample: '安全帽', content: '新增样品「安全帽」，数量 1', why: '补测', applyTime: '2026-09-05 16:45:00', status: 'pending' },
    { id: 'chg-0047-info', code: 'SC2026/0047', kind: 'info', type: 'modify', sample: '', content: '报告传送方式 从 邮寄 修改为 自取', why: '客户改自取', applyTime: '2026-09-02 11:00:00', status: 'pending' },
    { id: 'chg-0045-modify', code: 'SC2026/0045', kind: 'modify', type: 'modify', sample: '10kV单芯电力电缆', content: '修改样品「10kV单芯电力电缆」试验项目', why: '试验项调整', applyTime: '2026-08-22 08:50:00', status: 'pending' },
    { id: 'chg-0043-del', code: 'SC2026/0043', kind: 'del', type: 'del', sample: '安全帽', content: '删除样品「安全帽」，数量 3', why: '客户取消该项', applyTime: '2026-08-16 15:10:00', status: 'pending' }
  ];

  function nowText() {
    var d = new Date();
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function seedApps() {
    return SEED.map(clone);
  }

  function readRaw() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch (e) {
      return null;
    }
  }

  function save(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function load() {
    var state = readRaw();
    if (!state || typeof state !== 'object' || !Array.isArray(state.apps)) {
      state = { apps: seedApps() };
      save(state);
      return state;
    }
    return state;
  }

  function apps() {
    return load().apps;
  }

  function pendingApps(code) {
    var key = String(code || '');
    return apps().filter(function (a) {
      return a && a.code === key && a.status === 'pending';
    }).sort(function (a, b) {
      return String(a.applyTime || '').localeCompare(String(b.applyTime || ''));
    }).map(clone);
  }

  function pendingCount(code) {
    return pendingApps(code).length;
  }

  function latestPendingTime(code) {
    var list = pendingApps(code);
    if (!list.length) return '';
    return list[list.length - 1].applyTime || '';
  }

  function get(code) {
    var key = String(code || '');
    var pending = pendingApps(key);
    if (pending.length) {
      return { code: key, status: 'pending', applyTime: latestPendingTime(key), pendingCount: pending.length };
    }
    var rejected = apps().filter(function (a) {
      return a && a.code === key && a.status === 'rejected';
    });
    if (rejected.length) {
      return { code: key, status: 'rejected', applyTime: rejected[rejected.length - 1].applyTime || '', pendingCount: 0 };
    }
    return null;
  }

  function isPending(code) {
    return pendingCount(code) > 0;
  }

  function isRejected(code) {
    var rec = get(code);
    return !!(rec && rec.status === 'rejected');
  }

  function pendingList() {
    var seen = {};
    apps().forEach(function (a) {
      if (a && a.status === 'pending' && a.code) seen[a.code] = true;
    });
    return Object.keys(seen).map(function (code) {
      return get(code);
    });
  }

  function conflict(code, payload) {
    var kind = payload && payload.kind;
    var sample = String((payload && payload.sample) || '');
    var pending = pendingApps(code);
    if (kind === 'info') {
      if (pending.some(function (a) { return a.kind === 'info'; })) {
        return '该委托已有待审批的基本信息变更，请待该笔审批完成后再提交。';
      }
      return '';
    }
    if (kind === 'modify' || kind === 'del') {
      if (!sample) return '请指定要变更的样品。';
      if (pending.some(function (a) {
        return a.sample === sample && (a.kind === 'modify' || a.kind === 'del');
      })) {
        return '样品「' + sample + '」已有待审批的修改或删除，请待该笔审批完成后再操作。';
      }
    }
    if (kind === 'del') {
      var total = Number(payload && payload.sampleCount);
      var pendingDel = pending.filter(function (a) { return a.kind === 'del'; }).length;
      if (total > 0 && pendingDel + 1 >= total) {
        return '不允许删除完该委托的全部样品 / 全部试验项';
      }
    }
    return '';
  }

  function submit(code, extra) {
    var payload = extra || {};
    var reason = conflict(code, payload);
    if (reason) return { ok: false, reason: reason, app: null };
    var kind = payload.kind;
    if (kind !== 'info' && kind !== 'add' && kind !== 'modify' && kind !== 'del') {
      return { ok: false, reason: '一张变更申请只对应一种变动。', app: null };
    }
    var type = kind === 'add' ? 'add' : kind === 'del' ? 'del' : 'modify';
    var state = load();
    var app = {
      id: 'chg-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      code: String(code || ''),
      kind: kind,
      type: type,
      sample: String(payload.sample || ''),
      content: String(payload.content || ''),
      why: String(payload.why || ''),
      applyTime: payload.applyTime || nowText(),
      status: 'pending',
      reject: ''
    };
    state.apps.push(app);
    save(state);
    return { ok: true, reason: '', app: clone(app) };
  }

  function resolveIds(ids, status) {
    var want = {};
    (ids || []).forEach(function (id) { want[String(id)] = true; });
    var next = status === 'rejected' ? 'rejected' : 'passed';
    var state = load();
    var changed = [];
    state.apps.forEach(function (a) {
      if (!a || a.status !== 'pending' || !want[a.id]) return;
      a.status = next;
      changed.push(clone(a));
    });
    save(state);
    return changed;
  }

  function hint(code) {
    var n = pendingCount(code);
    if (!n) return '';
    return '委托编号 ' + code + ' 有 ' + n + ' 笔待审批变更';
  }

  global.ChangeInflight = {
    STORAGE_KEY: STORAGE_KEY,
    get: get,
    isPending: isPending,
    isRejected: isRejected,
    pendingList: pendingList,
    pendingApps: pendingApps,
    pendingCount: pendingCount,
    submit: submit,
    conflict: conflict,
    resolveIds: resolveIds,
    hint: hint
  };
})(window);
