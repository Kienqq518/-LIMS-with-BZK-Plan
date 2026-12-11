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

  var STORAGE_KEY = 'lims_formula_library_v1';

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function nowStr() {
    var d = new Date();
    function p(n) { return n < 10 ? '0' + n : '' + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  var SEED = {
    seq: 5,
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
        name: '浸渍法密度测定',
        standardNo: 'GB/T 1033.1-2008',
        clause: '§5.1',
        note: '含下标与多次测量条件变量示例',
        status: '启用',
        currentVersion: 1,
        createdBy: '王工',
        createdAt: '2026-12-09 09:30',
        updatedAt: '2026-12-09 09:30',
        versions: [
          {
            version: 1,
            sourceMode: 'text',
            sourceText: 'ρ = (m_S,A × ρ_w) / (m_S,A - m_S,IL)',
            sourceImage: '',
            normalExpr: '({试样空气中质量|m_S,A} * {23℃水的密度|ρ_w}) / ({试样空气中质量|m_S,A} - {试样浸渍液中表观质量|m_S,IL})',
            humanExpr: 'ρ = (m_S,A × ρ_w) / (m_S,A − m_S,IL)',
            uncertain: false,
            uncertainNote: '',
            createdAt: '2026-12-09 09:30',
            symbols: [
              { key: 'm_S,A', kind: '下标变量', meaning: '试样空气中质量', unit: 'g', defaultType: '实测值', constValue: '', bindLevel: '试样三次测量 [a]/[b]/[c]', confirmed: true },
              { key: 'ρ_w', kind: '参数变量', meaning: '23℃水的密度', unit: 'g/cm³', defaultType: '预设值', constValue: '', bindLevel: '', confirmed: true },
              { key: 'm_S,IL', kind: '下标变量', meaning: '试样浸渍液中表观质量', unit: 'g', defaultType: '实测值', constValue: '', bindLevel: '试样三次测量 [a]/[b]/[c]', confirmed: true }
            ]
          }
        ]
      },
      {
        id: 'F-004',
        name: '铜带搭盖率',
        standardNo: 'GB/T 12706.2-2020',
        clause: '§10.2',
        note: '草稿示例：尚有符号未确认，抽屉里不可选',
        status: '草稿',
        currentVersion: 1,
        createdBy: '张工',
        createdAt: '2026-12-10 11:00',
        updatedAt: '2026-12-10 11:00',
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
              { key: 'b_w', kind: '参数变量', meaning: '', unit: 'mm', defaultType: '实测值', constValue: '', bindLevel: '', confirmed: false }
            ]
          }
        ]
      }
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
      }
    ]
  };

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    save(SEED);
    return clone(SEED);
  }

  function save(db) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch (e) {}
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
    var confirmed = syms.filter(function (s) { return s.confirmed && s.key && s.meaning && s.kind; }).length;
    return { total: syms.length, confirmed: confirmed, complete: syms.length > 0 && confirmed === syms.length };
  }

  function list(filter) {
    var db = load();
    var q = String((filter && filter.q) || '').trim().toLowerCase();
    var status = (filter && filter.status) || '';
    return db.formulas.filter(function (f) {
      if (status && f.status !== status) return false;
      if (!q) return true;
      var v = getVer(f);
      var symStr = ((v && v.symbols) || []).map(function (s) { return s.key + ' ' + s.meaning; }).join(' ').toLowerCase();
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

  function findDuplicate(standardNo, clause, excludeId) {
    if (!standardNo || !clause) return null;
    var db = load();
    var ns = normStd(standardNo), nc = normStd(clause);
    for (var i = 0; i < db.formulas.length; i++) {
      var f = db.formulas[i];
      if (excludeId && f.id === excludeId) continue;
      if (normStd(f.standardNo) === ns && normStd(f.clause) === nc) return f;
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
    var stats = symbolStats(ver);
    var status = payload.asDraft || !stats.complete || ver.uncertain ? '草稿' : '启用';
    var f = {
      id: id,
      name: payload.name || '未命名公式',
      standardNo: payload.standardNo || '',
      clause: payload.clause || '',
      note: payload.note || '',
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

  global.FormulaStore = {
    STORAGE_KEY: STORAGE_KEY,
    list: list,
    get: get,
    getVer: getVer,
    symbolStats: symbolStats,
    findDuplicate: findDuplicate,
    create: create,
    updateMeta: updateMeta,
    updateFormula: updateFormula,
    setStatus: setStatus,
    remove: remove,
    listRefs: listRefs,
    upsertRef: upsertRef,
    removeRef: removeRef
  };
})(typeof window !== 'undefined' ? window : globalThis);
