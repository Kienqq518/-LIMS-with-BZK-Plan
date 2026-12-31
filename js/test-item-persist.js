/**
 * 试验项抽屉编辑持久化（样品数据页）
 * 控制/测量/计算/标称/判定/采集等改动写入 localStorage，刷新后按「样品+型号+试验」回放。
 * 改种子结构时请升 STORAGE_KEY（见 AGENTS.md）；升版时会自动从旧 key 迁移用户改动，避免结果判定等配置丢失。
 */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'lims-test-item-persist-v13';
  /* 升版遗留 key：读库时合并进来，避免「重新部署 / 升 STORAGE_KEY」后判定条件被清空 */
  var LEGACY_KEYS = [
    'lims-test-item-persist-v12',
    'lims-test-item-persist-v11',
    'lims-test-item-persist-v10',
    'lims-test-item-persist-v9',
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
  /* YJV → YJV22：同名试验整份对齐；排除钢带铠装合并项与仅单侧存在的结构项 */
  var YJV22_SYNC_REV = 2;
  var YJV22_SYNC_EXCLUDE = {
    '结构尺寸检查— 非金属护套&钢带铠装': 1,
    '结构尺寸检查— 非金属护套': 1,
    '结构尺寸检查— 导体&绝缘厚度&金属屏蔽': 1
  };
  var SLICE_KEYS = [
    'name', 'code', 'fee', 'quality', 'categories', 'enabled',
    'basis', 'deviceMode', 'devices', 'process', 'req', 'remark',
    'hasSubItems', 'subItems', 'makeSample', 'sampleSegments', 'segFlag',
    'specimenQty', 'specimenCode', 'coreMode', 'wholeCable',
    'controls', 'measures', 'calcs', 'nominals', 'judges', 'collectCfg',
    '_seedPackRev', '_calcFixRev', '_added'
  ];
  /* 2026-12-17：去掉试验检测显示列、显示条件含不显示后强制重灌 */
  var SEED_PACK_REV = 19;
  var RESEED_TESTS = {
    '老化前绝缘的机械性能试验': 1,
    '老化前绝缘的机械性能': 1,
    '非金属护套老化前的机械性能试验': 1,
    '非金属护套老化前机械性能': 1,
    'XLPE绝缘的热延伸试验': 1,
    'XLPE绝缘的收缩试验': 1,
    '结构尺寸检查— 非金属护套&钢带铠装': 1,
    '结构尺寸检查—非金属护套&钢带铠装': 1,
    /* 2026-12-31：YJV 护套项按 YJV22 补全计算链，此前未打版本号的旧存档一次性重灌 */
    '结构尺寸检查— 非金属护套': 1,
    '结构尺寸检查—非金属护套': 1,
    '颜色外观检查': 1,
    '尺寸检查': 1,
    '密度测量': 1,
    '环刚度': 1,
    '30%压扁试验': 1,
    '30％压扁试验': 1,
    '落锤冲击': 1,
    '维卡软化温度': 1
  };
  var RESEED_SLICES = [
    'code', 'fee', 'quality', 'categories', 'basis', 'deviceMode', 'devices',
    'process', 'req', 'remark', 'hasSubItems', 'subItems',
    'makeSample', 'sampleSegments', 'segFlag',
    'specimenQty', 'specimenCode', 'coreMode', 'wholeCable',
    'controls', 'measures', 'calcs', 'nominals', 'judges', 'collectCfg'
  ];

  /* 2026-12-30：试验检测页按配置实时计算，一次性修正旧存档里仍是坏默认值的字段；用户改过的不动 */
  var CALC_FIX_REV = 2;
  /* 2026-12-31：S_m 改用单根金属带标称厚度；屏蔽总厚度的纵包 < 30% 分支取单根厚度、修约改 2 位。只修旧种子默认值 */
  function repairShieldCalc(st) {
    var OLD_EXPR = 'S_m = n_s × t_s_total × b_w_avg', NEW_EXPR = 'S_m = n_s × t_s_nom × b_w_avg';
    var OLD_NORMAL = '{铜带根数|n_s} * {铜带总厚度|t_s_total} * {铜带平均宽度|b_w_avg}';
    var NEW_NORMAL = '{铜带根数|n_s} * {铜带标称厚度|t_s_nom} * {铜带平均宽度|b_w_avg}';
    (st.calcs || []).forEach(function (g) {
      ((g && g.params) || []).forEach(function (p) {
        var ex = p && p.expr;
        if (!ex) return;
        var f = String(ex.formula || '').trim();
        if (f === 'n_s(根)*t_s_total(mm)*b_w_avg(mm)') { ex.formula = 'n_s(根)*t_s_nom(mm)*b_w_avg(mm)'; return; }
        var ref = ex.formulaRef;
        if (!ref || ref.formulaId !== 'F-006' || !global.FormulaStore) return;
        var item = global.FormulaStore.get('F-006');
        var ver = item && global.FormulaStore.getVer(item.formula, ref.version);
        if (!ver || ver.normalExpr !== NEW_NORMAL) return;
        [ref.mapping, ex.mapping].forEach(function (m) {
          if (!m || !m.t_s_total) return;
          if (!m.t_s_nom) m.t_s_nom = global.FormulaStore.shieldNomMapping();
          delete m.t_s_total;
        });
        if (ex.formula) ex.formula = String(ex.formula).replace(OLD_EXPR, NEW_EXPR);
        ['formula', 'humanExpr'].forEach(function (k) { if (ref[k]) ref[k] = String(ref[k]).replace(OLD_EXPR, NEW_EXPR); });
        if (ref.normalExpr === OLD_NORMAL) ref.normalExpr = NEW_NORMAL;
      });
    });
    (st.controls || []).forEach(function (c) {
      if (!c || c.symbol !== 't_s_total' || !c.rules || c.rules.length !== 3) return;
      var pristine = c.rules.every(function (r) {
        return r && !r.formulaRef && r.thenMode === '公式计算' && r.formula === '2*t_s_nom(mm)' &&
          r.round && r.round.mode === '四舍六入五成双' && Number(r.round.digits) === 1;
      });
      var low = c.rules[2];
      if (!pristine || !(low.ifs || []).some(function (x) { return x.op === '<' && Number(x.target) === 30; })) return;
      low.formula = 't_s_nom(mm)';
      c.rules.forEach(function (r) { r.round.digits = 2; });
    });
  }
  function repairCalcDefaults(st) {
    if (!st || st._calcFixRev === CALC_FIX_REV) return;
    var prev = st._calcFixRev || 0;
    st._calcFixRev = CALC_FIX_REV;
    repairShieldCalc(st);
    if (prev >= 1) return;
    var name = String(st.name || '').replace(/结构尺寸检查\s*[—–-]\s*/, '结构尺寸检查— ');
    var calcs = [], noms = [];
    (st.calcs || []).forEach(function (g) { calcs = calcs.concat((g && g.params) || []); });
    (st.nominals || []).forEach(function (g) { noms = noms.concat((g && g.items) || []); });
    function fixF(p, from, to) { if (p.expr && String(p.expr.formula || '').trim() === from) p.expr.formula = to; }
    if (/^非金属护套老化前/.test(name) && (!st.coreMode || st.coreMode === '每芯（只检测主线）')) {
      st.coreMode = '整缆'; st.wholeCable = true;
    }
    if (name === '导体直流电阻') {
      calcs.forEach(function (p) {
        if (p.code !== 'dcdz_R20' || !p.expr) return;
        var ref = p.expr.formulaRef;
        if (!ref || ref.formulaId !== 'F-002') return;
        var map = ref.mapping || p.expr.mapping;
        if (map && map.R_t && /^正向测量/.test(map.R_t.targetName || '')) {
          map.R_t = { targetTest: name, targetKind: '计算值', targetName: '平均值Rt(μΩ)', status: '已映射' };
        }
        if (map) { ref.mapping = map; delete p.expr.mapping; }
        if (p.round && !p.round.condOn && p.round.base && Number(p.round.base.digits) === 2) p.round.base.digits = 4;
      });
    }
    if (/^结构尺寸检查— 导体&绝缘厚度/.test(name)) {
      calcs.forEach(function (p) { if (p.code === 'jgcc1_ecc' && !p.unit) p.unit = '%'; });
      noms.forEach(function (it) {
        if (it.name === '偏心率标称最大值' && it.v && String(it.v.max) === '0.15') it.v.max = '15';
        (it.vars || []).forEach(function (v) {
          if (v && v.kind === '规格参数' && v.label === '导体结构') { v.kind = 'measured'; v.test = name; }
        });
      });
    }
    if (/^老化前绝缘的机械性能/.test(name)) {
      var moved = false;
      calcs.forEach(function (p) {
        fixF(p, 'F(N)/A₀(mm²)', 'Fm(N)/A₀(mm²)');
        fixF(p, '(L(mm)-L₀(mm))/L₀(mm)*100', '(Lu(mm)-L₀(mm))/L₀(mm)*100');
        if (/_med$/.test(p.code || '') && p.bind === '试验') { p.bind = '线芯'; moved = true; }
      });
      var j = st.judges && st.judges.__self__;
      if (j && j.level === '试验' && (moved || !st.calcs) && st.coreMode !== '整缆') j.level = '线芯';
    }
  }

  /* 2026-12-31：表 A.2 的 185 曾误录为 180，只修仍是该误录的那一行 */
  function repairShieldTable(st) {
    (st.controls || []).forEach(function (c) {
      var src = c && c.vars && c.vars.computed && (c.vars.computed.params || [])[0];
      if (c.symbol !== 'Δd_S' || !/金属屏蔽标称截面积/.test(src || '') || !c.rows) return;
      if (c.rows.some(function (r) { return String(r[0]) === '185'; })) return;
      c.rows.forEach(function (r) { if (String(r[0]) === '180' && Number(r[1]) === 4) r[0] = '185'; });
    });
  }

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

  /** 以 YJV 已保存配置为准，覆盖同样品下 YJV22 同名试验（排除钢带铠装等） */
  function syncYjv22FromYjv(db) {
    if (!db || !db.items) return false;
    if (db._yjv22SyncedFromYjvRev === YJV22_SYNC_REV) return false;
    var yjvBySampleName = {};
    Object.keys(db.items).forEach(function (scope) {
      var parts = String(scope).split('::');
      if (parts.length < 3 || parts[1] !== 'YJV') return;
      var st = db.items[scope] && db.items[scope].state;
      if (!st || !st.name || YJV22_SYNC_EXCLUDE[st.name]) return;
      yjvBySampleName[parts[0] + '::' + st.name] = scope;
    });
    var changed = false;
    Object.keys(db.items).forEach(function (scope) {
      var parts = String(scope).split('::');
      if (parts.length < 3 || parts[1] !== 'YJV22') return;
      var st = db.items[scope] && db.items[scope].state;
      if (!st || !st.name || YJV22_SYNC_EXCLUDE[st.name]) return;
      var srcScope = yjvBySampleName[parts[0] + '::' + st.name];
      if (!srcScope || !db.items[srcScope] || !db.items[srcScope].state) return;
      db.items[scope] = {
        updatedAt: Date.now(),
        state: clone(db.items[srcScope].state)
      };
      changed = true;
    });
    /* YJV 已有、YJV22 尚未落盘的同名试验：按 YJV 的 code/name 写入 YJV22 键 */
    Object.keys(yjvBySampleName).forEach(function (sampleNameKey) {
      var srcScope = yjvBySampleName[sampleNameKey];
      var src = db.items[srcScope];
      if (!src || !src.state) return;
      var sample = String(sampleNameKey).split('::')[0];
      var tid = String(src.state.code || src.state.name || '').trim();
      if (!tid) return;
      var dstScope = sample + '::YJV22::' + tid;
      if (db.items[dstScope]) return;
      db.items[dstScope] = {
        updatedAt: Date.now(),
        state: clone(src.state)
      };
      changed = true;
    });
    db._yjv22SyncedFromYjvRev = YJV22_SYNC_REV;
    return changed;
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
      db = migrateLegacy(db);
      if (syncYjv22FromYjv(db)) {
        try { global.localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch (e) {}
      }
      return db;
    } catch (e) {
      var empty = migrateLegacy({ items: {} });
      syncYjv22FromYjv(empty);
      return empty;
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
    /* 四项机械/热延伸/收缩：落盘时打上种子包版本，避免下次误强制重灌 */
    if (RESEED_TESTS[st.name]) st._seedPackRev = SEED_PACK_REV;
    st._calcFixRev = CALC_FIX_REV;
    var db = readDb();
    var snap = snapshot(st);
    db.items[key] = {
      updatedAt: Date.now(),
      state: snap
    };
    /* 保存 YJV 时同步镜像到 YJV22 同名试验（钢带铠装等排除项除外） */
    if (modelKey(ctx) === 'YJV' && st.name && !YJV22_SYNC_EXCLUDE[st.name]) {
      var tid = String(st.code || st.name || '').trim();
      if (tid) {
        db.items[sampleId(ctx) + '::YJV22::' + tid] = {
          updatedAt: Date.now(),
          state: clone(snap)
        };
      }
    }
    return writeDb(db);
  }

  function load(ctx, st) {
    st = st || (global.TID && global.TID.state);
    ctx = ctx || (global.TID && global.TID.ctx);
    if (!st) return null;
    var key = scopeKey(ctx, st);
    if (!key) return null;
    var db = readDb();
    var rec = db.items[key];
    if (rec && rec.state) return clone(rec.state);
    /* YJV22 无独立存档时回落 YJV 同名试验 */
    if (modelKey(ctx) === 'YJV22' && st.name && !YJV22_SYNC_EXCLUDE[st.name]) {
      var yjvKey = sampleId(ctx) + '::YJV::' + String(st.code || st.name || '').trim();
      var yjvRec = db.items[yjvKey];
      if (yjvRec && yjvRec.state && yjvRec.state.name === st.name) return clone(yjvRec.state);
      var hit = null;
      Object.keys(db.items).forEach(function (scope) {
        var parts = String(scope).split('::');
        if (parts.length < 3 || parts[1] !== 'YJV' || parts[0] !== sampleId(ctx)) return;
        var s = db.items[scope] && db.items[scope].state;
        if (s && s.name === st.name) hit = s;
      });
      if (hit) return clone(hit);
    }
    return null;
  }

  function apply(st, ctx) {
    st = st || (global.TID && global.TID.state);
    ctx = ctx || (global.TID && global.TID.ctx);
    var saved = load(ctx, st);
    if (!saved || !st) return false;
    var needReseed = !!RESEED_TESTS[st.name] && saved._seedPackRev !== SEED_PACK_REV;
    if (!needReseed) { repairCalcDefaults(saved); repairShieldTable(saved); }
    SLICE_KEYS.forEach(function (k) {
      if (needReseed && RESEED_SLICES.indexOf(k) >= 0) return;
      if (saved[k] !== undefined) st[k] = clone(saved[k]);
    });
    if (needReseed) {
      /* 丢掉旧切片，让 PRESET / SEED_M / SEED_C / SEED_N / SEED 重新灌入 */
      ['controls', 'measures', 'calcs', 'nominals', 'judges', 'collectCfg'].forEach(function (k) {
        delete st[k];
      });
      st._seedPackRev = SEED_PACK_REV;
      try { save(st, ctx); } catch (e) {}
    }
    (st.measures || []).forEach(function (g) {
      (g.params || []).forEach(function (p) {
        if (p.times != null) {
          var n = parseInt(p.times, 10);
          p.times = isNaN(n) || n < 1 ? 1 : n;
        }
      });
    });
    /* 仅一次性清理种子遗留的修约夹带备注，不改用户后来保存的文案 */
    var SEED_REMARK = { '外护套标称厚度': 't_os = 0.035×D_os + 1.0（mm）' };
    (st.nominals || []).forEach(function (g) {
      (g.items || []).forEach(function (it) {
        if (!it || !SEED_REMARK[it.name]) return;
        var r = String(it.remark || '');
        if (!/[＜<].*时取|修约保留/.test(r)) return;
        it.remark = SEED_REMARK[it.name];
      });
    });
    /* 计算参数改名残留：线芯假设直径 → 绝缘线芯假设直径 */
    var RENAME_CALC = { '线芯假设直径': '绝缘线芯假设直径' };
    (st.calcs || []).forEach(function (g) {
      (g.params || []).forEach(function (p) {
        if (!p || !RENAME_CALC[p.name]) return;
        p.name = RENAME_CALC[p.name];
      });
    });
    if (st.name && /结构尺寸检查\s+[—–-]/.test(st.name)) {
      st.name = String(st.name).replace(/结构尺寸检查\s+[—–-]\s*/g, '结构尺寸检查— ');
    }
    return true;
  }

  function touch() {
    return save();
  }

  function wrapTouch(obj, name, opts) {
    if (!obj || typeof obj[name] !== 'function') return;
    opts = opts || {};
    var orig = obj[name];
    obj[name] = function () {
      var ret = orig.apply(obj, arguments);
      if (ret === false) return ret;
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
      if (apply(TID.state, TID.ctx) && typeof TID.switchTab === 'function') {
        if (TID.state) TID.state.wholeCable = TID.state.coreMode === '整缆';
        TID.switchTab(TID.tab || 'info');
      }
      if (global.TIDP && typeof TIDP.enrichControlsSeed === 'function') TIDP.enrichControlsSeed();
    };

    /* 试验信息：线芯数 / 制样等改完即落盘 */
    ['setCore', 'setHasSub', 'setMake', 'setEnabled', 'setSeg', 'setQty', 'step'].forEach(function (fn) {
      wrapTouch(TID, fn);
    });

    if (global.TIDP) {
      /* 规则编辑只改 draft，必须等 saveEdit 写入 controls 后再落盘 */
      wrapTouch(TIDP, 'saveEdit');
      wrapTouch(TIDP, 'del');
      wrapTouch(TIDP, 'toggleShow');
    }

    if (global.TIDM) {
      wrapTouch(TIDM, 'save');
      wrapTouch(TIDM, 'cfOk');
      wrapTouch(TIDM, 'roundOk');
      wrapTouch(TIDM, 'delRow');
      wrapTouch(TIDM, 'rowDrop');
    }

    if (global.TIDN) {
      wrapTouch(TIDN, 'saveNom');
      wrapTouch(TIDN, 'delNom');
      wrapTouch(TIDN, 'clearAll');
      wrapTouch(TIDN, 'copyOk');
    }

    if (global.TIDJ) {
      ['condOk', 'delCond', 'setConcl', 'delConcl', 'addConcl', 'setPath', 'setRuleMode',
        'setJRule', 'addJRule', 'delJRule', 'set', 'clearAll', 'delOpt', 'addOpt'].forEach(function (fn) {
        wrapTouch(TIDJ, fn);
      });
    }

    if (global.TIDC) {
      ['setOrder', 'setCover', 'sortOk'].forEach(function (fn) {
        wrapTouch(TIDC, fn);
      });
    }
  }

  /** 同样品同型号下已落盘的全部试验配置（供下游页面找回用户新增的试验项） */
  function listSaved(ctx) {
    var db = readDb(), sid = sampleId(ctx), mk = modelKey(ctx), out = [];
    Object.keys(db.items).forEach(function (scope) {
      var parts = String(scope).split('::');
      if (parts[0] !== sid || parts[1] !== mk) return;
      var s = db.items[scope] && db.items[scope].state;
      if (s && s.name) out.push(clone(s));
    });
    return out;
  }

  /** 列表上的启停开关：只改 enabled，保留已存的其它配置 */
  function setEnabled(ctx, idx, on) {
    var TID = global.TID;
    if (!TID || !TID.loadConfig) return false;
    var st = TID.loadConfig(ctx, idx);
    st.enabled = !!on;
    return save(st, ctx);
  }

  /** 把已存的启停状态回填到列表行 */
  function syncEnabled(ctx, tests) {
    var saved = listSaved(ctx);
    if (!saved.length && modelKey(ctx) !== 'YJV22') return;
    (tests || []).forEach(function (t, i) {
      if (!global.TID || !TID.loadConfig) return;
      t.on = TID.loadConfig(ctx, i).enabled !== false;
    });
  }

  global.TIDPersist = {
    listSaved: listSaved,
    setEnabled: setEnabled,
    syncEnabled: syncEnabled,
    STORAGE_KEY: STORAGE_KEY,
    LEGACY_KEYS: LEGACY_KEYS,
    save: save,
    load: load,
    apply: apply,
    touch: touch,
    scopeKey: scopeKey,
    rewire: wire
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wire);
  } else {
    wire();
  }
})(typeof window !== 'undefined' ? window : globalThis);
