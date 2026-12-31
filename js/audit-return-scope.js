/**
 * 审核退回范围展开、旧记录兼容、字段新旧值对比（无 DOM）。
 */
(function (global) {
  var SCOPES = { ROW: 'row', PHASE: 'phase', SAMPLE: 'sample', ITEM: 'item', WHOLE_SAMPLE: 'wholeSample', CATEGORY: 'category' };

  function rowsOf(rec) {
    return rec && Array.isArray(rec.rows) ? rec.rows : [];
  }

  function effectiveScope(rec) {
    if (!rec) return '';
    if (rec.scope) return rec.scope;
    var rows = rowsOf(rec);
    var i;
    for (i = 0; i < rows.length; i++) {
      if (rows[i] && rows[i].phase) return 'phase';
    }
    if (rec.rows) return 'row';
    return '';
  }

  function rowHit(rec, query) {
    query = query || {};
    var rows = rowsOf(rec);
    if (!rows.length) return false;
    var i;
    if (effectiveScope(rec) === 'phase') {
      for (i = 0; i < rows.length; i++) {
        if (rows[i] && rows[i].phase === query.phase) return true;
      }
      return false;
    }
    for (i = 0; i < rows.length; i++) {
      if (rows[i] && rows[i].specimen === query.specimen) return true;
    }
    return false;
  }

  function phaseRing(rec, phase) {
    if (effectiveScope(rec) !== 'phase') return false;
    var rows = rowsOf(rec);
    var i;
    for (i = 0; i < rows.length; i++) {
      if (rows[i] && rows[i].phase === phase) return true;
    }
    return false;
  }

  function expandRows(groupRows, opts) {
    opts = opts || {};
    groupRows = Array.isArray(groupRows) ? groupRows : [];
    var scope = opts.scope;
    var hit = [];
    var i;
    var r;
    for (i = 0; i < groupRows.length; i++) {
      r = groupRows[i];
      if (!r) continue;
      if (scope === 'row') {
        if (r.specimen === opts.specimen) hit.push(r);
      } else if (scope === 'phase') {
        if (r.sampleNo === opts.sampleNo && r.phase === opts.phase) hit.push(r);
      } else if (scope === 'sample' || scope === 'wholeSample') {
        if (r.sampleNo === opts.sampleNo) hit.push(r);
      } else if (scope === 'item' || scope === 'category') {
        hit.push(r);
      }
    }
    return hit.map(function (row) {
      return { specimen: row.specimen, phase: row.phase };
    });
  }

  /** 本试验项有多个样品，且同一样品有多行时才出整样按钮（rows 传整个试验项的行，含子项表） */
  function showSampleActions(groupRows) {
    var seen = [];
    var list = Array.isArray(groupRows) ? groupRows : [];
    var multi = false;
    var i;
    var n;
    for (i = 0; i < list.length; i++) {
      n = list[i] && list[i].sampleNo;
      if (seen.indexOf(n) === -1) seen.push(n);
      else multi = true;
    }
    return seen.length > 1 && multi;
  }

  /** 传入本表的行时，同一样品同一相有多行才出整相按钮 */
  function showPhaseActions(columns, tableRows) {
    if (!Array.isArray(columns) || columns.indexOf('相别') === -1) return false;
    if (!Array.isArray(tableRows)) return true;
    var seen = {};
    return tableRows.some(function (row) {
      if (!row || !row.phase) return false;
      var k = (row.sampleNo || '') + '|' + row.phase;
      if (seen[k]) return true;
      seen[k] = true;
      return false;
    });
  }

  /** 跨试验项展开：每个命中的试验项一条 { group, rows } */
  function expandGroups(groups, opts) {
    var out = [];
    (Array.isArray(groups) ? groups : []).forEach(function (g) {
      var hit = expandRows(g && g.rows, opts);
      if (hit.length) out.push({ group: g, rows: hit });
    });
    return out;
  }

  /** 底栏两档的出现条件：本类多个样品出单样品审核，委托多类样品出本类审核 */
  function barScopes(categoryCount, sampleCount) {
    return { wholeSample: sampleCount > 1, category: categoryCount > 1 };
  }

  /** 审核进度：row.pass 为 true / false 表示已审，undefined 表示待审 */
  function progress(groups, sampleNo) {
    var p = { total: 0, done: 0, back: 0 };
    (groups || []).forEach(function (g) {
      (g.rows || []).forEach(function (r) {
        if (sampleNo && r.sampleNo !== sampleNo) return;
        p.total++;
        if (typeof r.pass === 'boolean') p.done++;
        if (r.pass === false) p.back++;
      });
    });
    return p;
  }

  /** 已审完的样品数 */
  function samplesDone(groups, sampleNos) {
    return (sampleNos || []).filter(function (no) {
      var p = progress(groups, no);
      return p.total > 0 && p.done === p.total;
    }).length;
  }

  /** 没有样品编号的行，取试样编号「-」前的部分作为样品 */
  function sampleKey(sampleNo, specimen) {
    return sampleNo || String(specimen || '').replace(/-\d+$/, '');
  }

  /**
   * 检测进度：rows 为 [{ sampleNo, done, back }]，一个样品的全部行完成才算该样品完成。
   * sampleNos 省略时按 rows 里出现的样品统计。
   */
  function detectProgress(rows, sampleNos) {
    var byKey = {}, keys = [];
    (rows || []).forEach(function (r) {
      var k = r.sampleNo;
      if (!byKey[k]) { byKey[k] = { ok: true }; keys.push(k); }
      if (r.back || !r.done) byKey[k].ok = false;
    });
    var list = sampleNos && sampleNos.length ? sampleNos : keys;
    return {
      total: list.length,
      done: list.filter(function (k) { return byKey[k] && byKey[k].ok; }).length,
      back: (rows || []).some(function (r) { return !!r.back; })
    };
  }

  function classifyField(opts) {
    opts = opts || {};
    var before = opts.before;
    var after = opts.after;
    var kind = opts.kind;
    var activeKeys = Array.isArray(opts.activeKeys) ? opts.activeKeys : [];
    var change = 'none';
    if (before !== after) {
      if (kind === 'measured') {
        change = 'active';
      } else if (kind === 'computed' || kind === 'conclusion' || kind === 'nominal' || kind === 'preset') {
        change = activeKeys.length > 0 ? 'passive' : 'orphan';
      }
    }
    return { change: change, before: before, after: after };
  }

  // Item/whole-order covers every sample. Leave sample empty so listByItem
  // does not drop the record when the detect page queries by 样品编号.
  function returnSampleKey(scope, sampleNo) {
    if (scope === 'item' || scope === 'category') return '';
    return sampleNo || '';
  }

  function collectActiveKeys(fields) {
    var keys = [];
    var i;
    var f;
    var k;
    fields = Array.isArray(fields) ? fields : [];
    for (i = 0; i < fields.length; i++) {
      f = fields[i];
      if (!f || f.kind !== 'measured') continue;
      if (String(f.before) === String(f.after)) continue;
      k = f.label || f.key;
      if (!k || keys.indexOf(k) !== -1) continue;
      keys.push(k);
    }
    return keys;
  }

  function classifyComparison(fields) {
    fields = Array.isArray(fields) ? fields : [];
    var activeKeys = collectActiveKeys(fields);
    return fields.map(function (f) {
      var cls = classifyField({
        key: f.key,
        kind: f.kind,
        before: f.before,
        after: f.after,
        activeKeys: activeKeys
      });
      return {
        key: f.key,
        kind: f.kind,
        label: f.label || f.key,
        specimen: f.specimen || '',
        causedBy: (cls.change === 'passive' || cls.change === 'orphan') ? activeKeys.slice() : [],
        change: cls.change,
        before: cls.before,
        after: cls.after
      };
    });
  }

  function buildChangeStrip(fields) {
    fields = Array.isArray(fields) ? fields : [];
    var active = [];
    var passive = [];
    var conclusions = [];
    var orphans = [];
    var i;
    var f;
    for (i = 0; i < fields.length; i++) {
      f = fields[i];
      if (!f) continue;
      if (f.kind === 'conclusion' && f.change !== 'none') {
        conclusions.push(f);
        continue;
      }
      if (f.change === 'active') active.push(f);
      if (f.change === 'passive') passive.push(f);
      if (f.change === 'orphan') orphans.push(f);
    }
    return { active: active, passive: passive, conclusions: conclusions, orphans: orphans };
  }

  var api = {
    SCOPES: SCOPES,
    effectiveScope: effectiveScope,
    rowHit: rowHit,
    phaseRing: phaseRing,
    expandRows: expandRows,
    expandGroups: expandGroups,
    barScopes: barScopes,
    progress: progress,
    samplesDone: samplesDone,
    sampleKey: sampleKey,
    detectProgress: detectProgress,
    showSampleActions: showSampleActions,
    showPhaseActions: showPhaseActions,
    classifyField: classifyField,
    collectActiveKeys: collectActiveKeys,
    classifyComparison: classifyComparison,
    returnSampleKey: returnSampleKey,
    buildChangeStrip: buildChangeStrip
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.AuditReturnScope = api;
})(typeof window !== 'undefined' ? window : globalThis);
