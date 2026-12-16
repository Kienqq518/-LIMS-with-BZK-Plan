/**
 * 试验项抽屉编辑持久化（样品数据页）
 * 控制/测量/计算/标称/判定/采集等改动写入 localStorage，刷新后按「样品+型号+试验」回放。
 * 改种子结构时请升 STORAGE_KEY（见 AGENTS.md）；升版时会自动从旧 key 迁移用户改动，避免结果判定等配置丢失。
 */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'lims-test-item-persist-v9';
  /* 升版遗留 key：读库时合并进来，避免「重新部署 / 升 STORAGE_KEY」后判定条件被清空 */
  var LEGACY_KEYS = [
    'lims-test-item-persist-v8',
    'lims-test-item-persist-v7',
    'lims-test-item-persist-v6',
    'lims-test-item-persist-v5',
    'lims-test-item-persist-v4',
    'lims-test-item-persist-v3',
    'lims-test-item-persist-v2',
    'lims-test-item-persist-v1',
    'lims-test-item-persist'
  ];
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

  function judgeWeight(st) {
    if (!st || !st.judges) return 0;
    var n = 0;
    Object.keys(st.judges).forEach(function (k) {
      var j = st.judges[k];
      if (!j) return;
      n += (j.conditions && j.conditions.length) || 0;
      n += (j.conclusions && j.conclusions.length) || 0;
    });
    return n;
  }

  function preferRecord(a, b) {
    if (!a) return b;
    if (!b) return a;
    var ta = a.updatedAt || 0, tb = b.updatedAt || 0;
    if (tb > ta) return b;
    if (ta > tb) return a;
    /* 同时间戳：保留判定条件更完整的一侧（避免升版后空种子盖掉用户配置） */
    return judgeWeight(b.state) > judgeWeight(a.state) ? b : a;
  }

  function migrateLegacy(db) {
    if (!db || db._migratedAt) return db;
    var changed = false;
    LEGACY_KEYS.forEach(function (oldKey) {
      if (oldKey === STORAGE_KEY) return;
      try {
        var raw = global.localStorage.getItem(oldKey);
        if (!raw) return;
        var old = JSON.parse(raw);
        Object.keys((old && old.items) || {}).forEach(function (k) {
          var next = preferRecord(db.items[k], old.items[k]);
          if (next && next !== db.items[k]) {
            db.items[k] = next;
            changed = true;
          }
        });
      } catch (e) {}
    });
    db._migratedAt = Date.now();
    if (changed) {
      try { global.localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch (e) {}
    }
    return db;
  }

  function readDb() {
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      var db = { items: {} };
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') db = parsed;
      }
      if (!db.items || typeof db.items !== 'object') db.items = {};
      return migrateLegacy(db);
    } catch (e) {
      return migrateLegacy({ items: {} });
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
    /* 标称值备注里历史夹带的「…<x mm时取…」会在卡片 HTML 截断，回放时剥掉 */
    (st.nominals || []).forEach(function (g) {
      (g.items || []).forEach(function (it) {
        if (!it || typeof it.remark !== 'string') return;
        if (!/[＜<].*时取|修约保留/.test(it.remark)) return;
        it.remark = it.remark
          .replace(/[；;]\s*修约保留[^；;]*/g, '')
          .replace(/[；;]\s*[^；;＜<]*[＜<][^；;]*时取[^；;]*/g, '')
          .replace(/^[；;]\s*/, '')
          .replace(/[；;]\s*$/g, '')
          .trim();
      });
    });
    return true;
  }

  function touch() {
    return save();
  }

  function wrapTouch(obj, name, sliceFn) {
    if (!obj || typeof obj[name] !== 'function') return;
    var orig = obj[name];
    obj[name] = function () {
      var before = sliceFn ? JSON.stringify(sliceFn()) : null;
      var ret = orig.apply(obj, arguments);
      if (ret === false) return ret;
      if (sliceFn) {
        var after = JSON.stringify(sliceFn());
        if (after === before) return ret;
      }
      touch();
      return ret;
    };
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
      /* 回放后若屏蔽总厚度条件映射仍无规则，用种子补齐（不覆盖已有规则） */
      if (global.TIDP && typeof TIDP.enrichControlsSeed === 'function') TIDP.enrichControlsSeed();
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
    /* 标称值 / 测量参数修约弹窗确定后也落盘（不必再点一次外层保存才进 localStorage） */
    if (global.TIDM && typeof TIDM.roundOk === 'function') {
      wrapTouch(TIDM, 'roundOk', function () {
        return {
          nominals: TID.state && TID.state.nominals,
          measures: TID.state && TID.state.measures,
          calcs: TID.state && TID.state.calcs
        };
      });
    }

    /* 结果判定：条件/结论/路径改动即时落盘（不必等到抽屉底部「保存」） */
    if (global.TIDJ) {
      var judgeSlice = function () { return TID.state && TID.state.judges; };
      ['condOk', 'delCond', 'setConcl', 'delConcl', 'addConcl', 'setPath', 'setRuleMode',
        'setJRule', 'addJRule', 'delJRule', 'set', 'clearAll'].forEach(function (fn) {
        wrapTouch(TIDJ, fn, judgeSlice);
      });
    }

    /* 采集配置：顺序 / 覆盖开关 */
    if (global.TIDC) {
      var collectSlice = function () { return TID.state && TID.state.collectCfg; };
      ['setOrder', 'setCover'].forEach(function (fn) {
        wrapTouch(TIDC, fn, collectSlice);
      });
    }
  }

  global.TIDPersist = {
    STORAGE_KEY: STORAGE_KEY,
    LEGACY_KEYS: LEGACY_KEYS,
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
