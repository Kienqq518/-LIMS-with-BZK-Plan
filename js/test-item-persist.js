/**
 * 试验项抽屉编辑持久化（样品数据页）
 * 控制/测量/计算/标称/判定/采集等改动写入 localStorage，刷新后按「样品+型号+试验」回放。
 * 改种子结构时请升 STORAGE_KEY（见 AGENTS.md）。
 */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'lims-test-item-persist-v5';
  var SLICE_KEYS = [
    'name', 'code', 'fee', 'quality', 'categories', 'enabled',
    'basis', 'deviceMode', 'devices', 'process', 'req', 'remark',
    'hasSubItems', 'subItems', 'makeSample', 'sampleSegments', 'segFlag',
    'specimenQty', 'specimenCode', 'coreMode', 'wholeCable',
    'controls', 'measures', 'calcs', 'nominals', 'judges', 'collectCfg'
  ];

  function clone(o) {
    return o == null ? o : JSON.parse(JSON.stringify(o));
  }

  function readDb() {
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { items: {} };
      var db = JSON.parse(raw);
      if (!db || typeof db !== 'object') return { items: {} };
      if (!db.items || typeof db.items !== 'object') db.items = {};
      return db;
    } catch (e) {
      return { items: {} };
    }
  }

  function writeDb(db) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
      return true;
    } catch (e) {
      return false;
    }
  }

  function sampleId(ctx) {
    if (ctx && ctx.sampleId) return String(ctx.sampleId);
    if (global.state && global.state.selectedId) return String(global.state.selectedId);
    if (ctx && ctx.sample && ctx.sample.id) return String(ctx.sample.id);
    if (ctx && ctx.sample && ctx.sample.name) return String(ctx.sample.name);
    return '';
  }

  function modelKey(ctx) {
    if (ctx && ctx.modelCode) return String(ctx.modelCode);
    if (!ctx || !ctx.model) return '_';
    return String(ctx.model.code || ctx.model.name || '_');
  }

  function scopeKey(ctx, st) {
    if (!st) return '';
    var tid = String(st.code || st.name || '').trim();
    if (!tid) return '';
    return sampleId(ctx) + '::' + modelKey(ctx) + '::' + tid;
  }

  function snapshot(st) {
    var out = {};
    SLICE_KEYS.forEach(function (k) {
      if (st[k] !== undefined) out[k] = clone(st[k]);
    });
    return out;
  }

  function save(st, ctx) {
    st = st || (global.TID && global.TID.state);
    ctx = ctx || (global.TID && global.TID.ctx);
    if (!st || !st.name) return false;
    var key = scopeKey(ctx, st);
    if (!key) return false;
    var db = readDb();
    db.items[key] = {
      updatedAt: Date.now(),
      state: snapshot(st)
    };
    return writeDb(db);
  }

  function load(ctx, st) {
    st = st || (global.TID && global.TID.state);
    ctx = ctx || (global.TID && global.TID.ctx);
    if (!st) return null;
    var key = scopeKey(ctx, st);
    if (!key) return null;
    var rec = readDb().items[key];
    return rec && rec.state ? clone(rec.state) : null;
  }

  function apply(st, ctx) {
    st = st || (global.TID && global.TID.state);
    ctx = ctx || (global.TID && global.TID.ctx);
    var saved = load(ctx, st);
    if (!saved || !st) return false;
    SLICE_KEYS.forEach(function (k) {
      if (saved[k] !== undefined) st[k] = clone(saved[k]);
    });
    /* 测量次数统一成数字，避免回放后输入框异常 */
    (st.measures || []).forEach(function (g) {
      (g.params || []).forEach(function (p) {
        if (p.times != null) {
          var n = parseInt(p.times, 10);
          p.times = isNaN(n) || n < 1 ? 1 : n;
        }
      });
    });
    return true;
  }

  function touch() {
    return save();
  }

  function wire() {
    var TID = global.TID;
    if (!TID) return;

    var _open = TID.open;
    TID.open = function (idx) {
      _open.call(TID, idx);
      /* 抽屉内若未先 apply（旧入口），这里补一次并刷新当前 Tab，确保线芯数等回显 */
      if (apply(TID.state, TID.ctx) && typeof TID.switchTab === 'function') {
        if (TID.state) TID.state.wholeCable = TID.state.coreMode === '整缆';
        TID.switchTab(TID.tab || 'info');
      }
    };

    if (global.TIDP) {
      if (typeof TIDP.saveEdit === 'function') {
        var _pSave = TIDP.saveEdit;
        TIDP.saveEdit = function () {
          _pSave.apply(TIDP, arguments);
          if (!TIDP.draft) touch();
        };
      }
      if (typeof TIDP.del === 'function') {
        var _pDel = TIDP.del;
        TIDP.del = function () {
          _pDel.apply(TIDP, arguments);
          touch();
        };
      }
    }

    if (global.TIDM && typeof TIDM.save === 'function') {
      var _mSave = TIDM.save;
      TIDM.save = function () {
        var ok = _mSave.apply(TIDM, arguments);
        /* M.save 内部已落盘；此处再 touch 一次兜底（含测量次数） */
        if (ok !== false) touch();
        return ok;
      };
    }
    if (global.TIDM && typeof TIDM.cfOk === 'function') {
      var _cfOk = TIDM.cfOk;
      TIDM.cfOk = function () {
        _cfOk.apply(TIDM, arguments);
        touch();
      };
    }

    if (global.TIDN && typeof TIDN.saveNom === 'function') {
      var _nSave = TIDN.saveNom;
      TIDN.saveNom = function () {
        var before = JSON.stringify((TID.state && TID.state.nominals) || null);
        _nSave.apply(TIDN, arguments);
        var after = JSON.stringify((TID.state && TID.state.nominals) || null);
        if (after !== before) touch();
      };
    }
  }

  global.TIDPersist = {
    STORAGE_KEY: STORAGE_KEY,
    save: save,
    load: load,
    apply: apply,
    touch: touch,
    scopeKey: scopeKey
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wire);
  } else {
    wire();
  }
})(typeof window !== 'undefined' ? window : globalThis);
