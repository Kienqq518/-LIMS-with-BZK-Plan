/**
 * 委托变更在途单：同一张委托同一时刻只允许一张未审批变更单。
 * 变更申请名单 / 编辑页 / 变更审批名单共用这一份口径。
 */
(function (global) {
  var STORAGE_KEY = 'lims_change_inflight_v1';

  var SEED_PENDING = [
    'SC2026/0068',
    'SC2026/0067',
    'SC2026/0055',
    'SC2026/0053',
    'SC2026/0051',
    'SC2026/0049',
    'SC2026/0047',
    'SC2026/0045',
    'SC2026/0043'
  ];

  function changeNoOf(code) {
    var m = String(code || '').match(/^SC(\d{4})\/(\d+)$/);
    return m ? ('BG' + m[1] + '/' + m[2]) : ('BG-' + String(code || ''));
  }

  function seedRecords() {
    var out = {};
    SEED_PENDING.forEach(function (code) {
      out[code] = { changeNo: changeNoOf(code), status: 'pending', applyTime: '' };
    });
    return out;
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
    if (!state || typeof state !== 'object' || !state.records) {
      state = { records: seedRecords() };
      save(state);
      return state;
    }
    var seeds = seedRecords();
    var dirty = false;
    Object.keys(seeds).forEach(function (code) {
      if (!state.records[code]) {
        state.records[code] = seeds[code];
        dirty = true;
      }
    });
    if (dirty) save(state);
    return state;
  }

  function get(code) {
    var rec = load().records[String(code || '')];
    return rec ? { code: String(code), changeNo: rec.changeNo, status: rec.status, applyTime: rec.applyTime || '' } : null;
  }

  function isPending(code) {
    var rec = get(code);
    return !!(rec && rec.status === 'pending');
  }

  function isRejected(code) {
    var rec = get(code);
    return !!(rec && rec.status === 'rejected');
  }

  function pendingList() {
    var records = load().records;
    return Object.keys(records).filter(function (code) {
      return records[code] && records[code].status === 'pending';
    }).map(function (code) {
      return get(code);
    });
  }

  function submit(code, extra) {
    if (isPending(code)) return get(code);
    var state = load();
    var now = extra && extra.applyTime;
    if (!now) {
      var d = new Date();
      function pad(n) { return (n < 10 ? '0' : '') + n; }
      now = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
        ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    }
    state.records[code] = {
      changeNo: changeNoOf(code),
      status: 'pending',
      applyTime: now
    };
    save(state);
    return get(code);
  }

  function resolve(code, status) {
    var state = load();
    var rec = state.records[code];
    if (!rec || rec.status !== 'pending') return rec || null;
    rec.status = status === 'rejected' ? 'rejected' : 'passed';
    save(state);
    return get(code);
  }

  function hint(code) {
    var rec = get(code);
    if (!rec || rec.status !== 'pending') return '';
    return '该委托已有未审批变更单 ' + rec.changeNo + '，审批完成前不可再次申请';
  }

  global.ChangeInflight = {
    STORAGE_KEY: STORAGE_KEY,
    changeNoOf: changeNoOf,
    get: get,
    isPending: isPending,
    isRejected: isRejected,
    pendingList: pendingList,
    submit: submit,
    resolve: resolve,
    hint: hint
  };
})(window);
