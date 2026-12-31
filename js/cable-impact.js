/**
 * 电缆试验项 · 跨试验项连带影响（无 DOM）
 * 从配置整理参数依赖，按退回时的实测值基线推算下游试验项的变化，
 * 并给出下游状态和原始记录单的处理结果。
 */
(function (global) {
  'use strict';

  var STATES = ['检测中', '待审核', '已审核', '已复审'];
  var RE_REVIEW = '受上游影响待重审';
  var KIND = { computed: '计算值', nominal: '标称值', preset: '预设值', measured: '实测值', conclusion: '结论' };

  function demo() { return global.CableTestEngine.IMPACT_DEMO; }
  function str(v) { return v == null ? '' : String(v); }
  function byKey(sess, k) { return sess.tests.filter(function (T) { return T.key === k; })[0] || null; }
  function shown(P) { return !P.hidden && (P.kind !== 'preset' || !!P.cfg.show); }
  function uniq(list) { return list.filter(function (x, i) { return list.indexOf(x) === i; }); }

  /* ── 依赖图 ─────────────────────────────────────────── */
  function graph(sess) {
    if (sess._graph) return sess._graph;
    var all = [], users = new Map(), rank = new Map();
    sess.tests.forEach(function (T) { all = all.concat(T.params); });
    all.forEach(function (P) {
      sess.depsOf(P).forEach(function (Q) {
        if (!users.has(Q)) users.set(Q, []);
        users.get(Q).push(P);
      });
    });
    var seen = new Set();
    function visit(P) {
      if (seen.has(P)) return;
      seen.add(P);
      sess.depsOf(P).forEach(visit);
      rank.set(P, rank.size);
    }
    all.forEach(visit);
    return (sess._graph = { all: all, users: users, rank: rank });
  }
  function reach(sess, starts) {
    var g = graph(sess), out = new Set(), todo = starts.slice();
    while (todo.length) {
      (g.users.get(todo.pop()) || []).forEach(function (P) {
        if (!out.has(P)) { out.add(P); todo.push(P); }
      });
    }
    return out;
  }
  function usesAny(sess, tb, set) { return sess.judgeDeps(tb).some(function (P) { return set.has(P); }); }
  /** 引用了这些参数（默认整个试验项的实测值）的其他试验项，含多级传递 */
  function downstream(sess, T, tables) {
    var starts = [];
    (tables || T.tables).forEach(function (tb) { starts = starts.concat(tb.measured); });
    var set = reach(sess, starts), hit = new Set(starts);
    set.forEach(function (P) { hit.add(P); });
    return sess.tests.filter(function (D) {
      if (D === T) return false;
      return D.params.some(function (P) { return set.has(P); }) || D.tables.some(function (tb) { return usesAny(sess, tb, hit); });
    });
  }
  function quote(list) { return list.map(function (T) { return '「' + T.name + '」'; }).join('、'); }
  /** 退回弹窗提示：只提示，不连带退回下游 */
  function returnNotice(sess, T, rows) {
    var tables = rows && rows.length ? uniq(rows.map(function (r) { return r.table; })) : T.tables;
    var list = downstream(sess, T, tables);
    return list.length ? '该数据被' + quote(list) + '引用，修改后将自动重算' : '';
  }

  /* ── 取值与对比 ─────────────────────────────────────── */
  function inputsOf(sess, T) {
    var out = [];
    T.tables.forEach(function (tb) {
      tb.measured.forEach(function (P) {
        tb.rows.forEach(function (row) { out.push({ P: P, row: row, key: sess.inputKey(P, row) }); });
      });
    });
    return out;
  }
  function fieldsOf(sess, T, set, withMeasured) {
    var out = [], g = graph(sess);
    T.tables.forEach(function (tb) {
      T.params.filter(function (P) {
        if (P.table !== tb) return false;
        if (P.kind === 'measured') return withMeasured;
        return set ? set.has(P) : sess.depsOf(P).length > 0;
      }).sort(function (a, b) { return g.rank.get(a) - g.rank.get(b); }).forEach(function (P) {
        var seen = {};
        tb.rows.forEach(function (row) {
          var k = P.id + '|' + sess.scopeOf(P.level, row);
          if (seen[k]) return;
          seen[k] = 1;
          out.push({ key: k, id: P.id, kind: P.kind, label: P.name, P: P, tb: tb, row: row, level: P.level, rows: [row], hidden: !shown(P) });
        });
      });
      if (sess.configured(tb.judge)) {
        var lv = sess.judgeLevel(T, tb.judge), m = {};
        tb.rows.forEach(function (row) {
          var k = 'J:' + tb.judgeKey + '|' + sess.scopeOf(lv, row);
          if (m[k]) { m[k].rows.push(row); return; }
          out.push(m[k] = { key: k, id: 'J:' + tb.judgeKey, kind: 'conclusion', label: tb.judge.param || '结论', tb: tb, row: row, level: lv, rows: [row] });
        });
      }
    });
    return out;
  }
  function read(sess, f) {
    if (f.kind === 'conclusion') return str(sess.judge(f.tb.test, f.tb.judgeKey, f.row).value);
    var c = sess.cell(f.P, f.row);
    return c.na ? '/' : str(c.text);
  }
  function limits(sess, T) {
    var out = {};
    T.tables.forEach(function (tb) {
      sess.judgeLimits(tb, tb.rows[0]).forEach(function (l, i) { out[tb.index + '|' + i] = { tb: tb, P: l.P, left: l.left, text: l.text }; });
    });
    return out;
  }
  function capture(sess, T, fields) {
    return { vals: fields.map(function (f) { return read(sess, f); }), lim: limits(sess, T) };
  }
  /** 标称值、预设值按行求值；整表或整相变化相同时合并成一条 */
  function merge(sess, list) {
    var out = [], groups = {};
    list.forEach(function (f) {
      if (f.kind !== 'nominal' && f.kind !== 'preset') { out.push(f); return; }
      var k = f.id + '|' + f.row.si;
      if (!groups[k]) { groups[k] = []; out.push({ grp: k }); }
      groups[k].push(f);
    });
    return [].concat.apply([], out.map(function (f) {
      if (!f.grp) return [f];
      var g = groups[f.grp], first = g[0];
      function fold(level, items) {
        var scope = sess.scopeOf(level, items[0].row);
        var n = first.tb.rows.filter(function (r) { return sess.scopeOf(level, r) === scope; }).length;
        var alike = items.length === n && items.every(function (x) { return x.before === items[0].before && x.after === items[0].after; });
        if (!alike) return null;
        return Object.assign({}, items[0], { level: level, rows: items.map(function (x) { return x.row; }), keys: items.map(function (x) { return x.key; }) });
      }
      var whole = fold('sample', g);
      if (whole) return [whole];
      var cores = {}, order = [];
      g.forEach(function (x) { var c = sess.scopeOf('core', x.row); if (!cores[c]) { cores[c] = []; order.push(c); } cores[c].push(x); });
      return [].concat.apply([], order.map(function (c) { var one = fold('core', cores[c]); return one ? [one] : cores[c]; }));
    }));
  }
  function compare(sess, fields, a, b) {
    var list = [];
    fields.forEach(function (f, i) {
      if (a.vals[i] !== b.vals[i]) list.push(Object.assign({}, f, { before: a.vals[i], after: b.vals[i], keys: [f.key] }));
    });
    var lim = [];
    Object.keys(b.lim).forEach(function (k) {
      var x = a.lim[k], y = b.lim[k];
      if (x && x.text !== y.text) lim.push({ tb: y.tb, P: y.P, left: y.left, before: x.text, after: y.text });
    });
    return { list: merge(sess, list), raw: list, limits: lim };
  }

  /** 从变化的参数回溯到源头实测值，优先走显示值也变了的路径 */
  function trace(sess, starts, sources, changed) {
    function search(strict) {
      var prev = new Map(), q = [];
      starts.slice().sort(function (a, b) { return (changed.has(b) ? 1 : 0) - (changed.has(a) ? 1 : 0); }).forEach(function (P) {
        if (strict && !changed.has(P) && !sources.has(P)) return;
        prev.set(P, null); q.push(P);
      });
      while (q.length) {
        var P = q.shift();
        if (sources.has(P)) {
          var path = [];
          for (var x = P; x; x = prev.get(x)) path.push(x);
          return path;
        }
        sess.depsOf(P).forEach(function (Q) {
          if (prev.has(Q) || (strict && !changed.has(Q) && !sources.has(Q))) return;
          prev.set(Q, P); q.push(Q);
        });
      }
      return null;
    }
    return search(true) || search(false) || [];
  }

  /**
   * edits: [{P,row,before,after}]；beforeRun / afterRun 在对应取值下执行 fn。
   * 返回每个受影响下游试验项的变化。
   */
  function analyze(sess, edits, beforeRun, afterRun) {
    var out = [];
    if (!edits.length) return out;
    var ups = uniq(edits.map(function (e) { return e.P.test; }));
    sess.tests.forEach(function (D) {
      var mine = edits.filter(function (e) { return e.P.test !== D; });
      if (!mine.length) return;
      var srcs = new Set(mine.map(function (e) { return e.P; }));
      var set = reach(sess, Array.from(srcs));
      var hit = new Set(srcs);
      set.forEach(function (P) { hit.add(P); });
      if (!D.params.some(function (P) { return set.has(P); }) && !D.tables.some(function (tb) { return usesAny(sess, tb, hit); })) return;
      var fields = fieldsOf(sess, D, set, false);
      /* 上游和中间试验项的变化只用于回溯路径 */
      var via = [];
      sess.tests.forEach(function (T) { if (T !== D) via = via.concat(fieldsOf(sess, T, set, false).filter(function (f) { return f.P; })); });
      var a = beforeRun(mine, function () { return { c: capture(sess, D, fields), v: via.map(function (f) { return read(sess, f); }) }; });
      var b = afterRun(mine, function () { return { c: capture(sess, D, fields), v: via.map(function (f) { return read(sess, f); }) }; });
      var r = compare(sess, fields, a.c, b.c);
      var list = r.list.filter(function (f) { return !f.hidden; });
      if (!list.length) return;
      var changed = new Set(r.raw.filter(function (f) { return f.P; }).map(function (f) { return f.P; }));
      via.forEach(function (f, i) { if (a.v[i] !== b.v[i]) changed.add(f.P); });
      var used = [];
      list.forEach(function (f) {
        var path = trace(sess, f.P ? [f.P] : sess.judgeDeps(f.tb), srcs, changed);
        var cand = mine.filter(function (e) { return e.P === path[0]; });
        f.src = cand.filter(function (e) { return e.row.si === f.row.si; })[0] || cand[0] || mine[0];
        f.path = path.length ? path : [f.src.P];
        f.cross = true;
        f.change = 'passive';
        f.causedBy = [f.src.P.name];
        f.tip = pathText(f);
        if (used.indexOf(f.src.P.test) < 0) used.push(f.src.P.test);
      });
      var concl = list.filter(function (f) { return f.kind === 'conclusion'; });
      var tables = uniq(list.map(function (f) { return f.tb; }));
      out.push({ T: D, ups: used.length ? used : ups, list: list, values: list.filter(function (f) { return f.kind !== 'conclusion'; }),
        conclusions: concl, limits: r.limits, tables: tables,
        manual: tables.some(function (tb) { return tb.judge && tb.judge.method === '人工判定'; }) });
    });
    return out;
  }
  function val(v) { return v === '' || v == null ? '空' : v; }
  function pathText(f) {
    var s = f.src, mid = f.path.slice(1, f.P ? -1 : undefined).map(function (P) {
      return (P.test !== s.P.test && P.test !== f.tb.test ? '「' + P.test.name + '」' : '') + P.name + '变化';
    });
    return ['因「' + s.P.test.name + '」' + s.P.name + '修改（' + val(s.before) + ' → ' + val(s.after) + '）'].concat(mid)
      .concat([f.P ? '本值重算' : '结论重新判定']).join(' → ');
  }

  /* ── 状态规则 ───────────────────────────────────────── */
  function outcome(prior, conclChanged) {
    if (prior === '检测中') return { status: '检测中', reReview: false, text: '随正常流程提交' };
    if (prior === '已审核' || prior === '已复审') {
      if (!conclChanged) return { status: prior, reReview: false, text: '结论未变，保持' + prior + '，仅提示变化' };
      return { status: '待审核', reReview: true,
        text: '结论变化，由' + prior + '回到待审核' + (prior === '已复审' ? '，需重新走组内审核和数据审核' : '，需重新审核') };
    }
    return { status: '待审核', reReview: false, text: conclChanged ? '结论变化，照常审核' : '照常审核' };
  }

  /* ── 会话上的本轮影响 ───────────────────────────────── */
  function isDemo(sess) { return sess.code === demo().code && !!byKey(sess, demo().up) && !!byKey(sess, demo().down); }
  function demoTarget(sess) {
    var D = demo(), T = byKey(sess, D.up);
    var row = T && T.rows.filter(function (r) { return r.specimen === D.specimen; })[0];
    var P = row && row.table.measured.filter(function (p) { return p.name === D.field; })[0];
    return P ? { T: T, row: row, P: P } : null;
  }
  /** 演示开关作用的下游子表 */
  function demoDown(sess) {
    var T = byKey(sess, demo().down);
    return T ? T.tables.filter(function (tb) { return tb.sub === demo().sub; })[0] || null : null;
  }
  function recsOf(sess, T) {
    if (!global.ReturnStore) return [];
    return ReturnStore.listByItem(sess.code, T.name).filter(function (r) {
      return r.item === T.name && (!r.sample || sess.sampleNos.indexOf(r.sample) >= 0);
    });
  }
  function hitRow(rec, row) {
    var S = global.AuditReturnScope;
    return !!S && (!rec.sample || rec.sample === row.sampleNo) && S.rowHit(rec, { specimen: row.specimen, phase: row.phase });
  }
  /** 退回时保存的基线：只记与初始值不同的实测值 */
  function baseline(sess, T) {
    if (!downstream(sess, T).length && !isDemo(sess)) return null;
    var values = {};
    inputsOf(sess, T).forEach(function (x) {
      var v = str(sess.input(x.P, x.row));
      if (v !== str(sess.collected(x.P, x.row))) values[x.key] = v;
    });
    return { values: values };
  }
  function baseOf(sess, T, x) {
    var st = sess._imp;
    if (st.demo && T.key === demo().up) return str(sess.collected(x.P, x.row));
    var rec = recsOf(sess, T).filter(function (r) { return r.baseline && hitRow(r, x.row); })[0];
    if (!rec) return null;
    var vs = rec.baseline.values || {};
    return x.key in vs ? str(vs[x.key]) : str(sess.collected(x.P, x.row));
  }
  function priorOf(sess, T) {
    var st = sess._imp;
    if (st.demo) return STATES.indexOf(sess.impact.prior) >= 0 ? sess.impact.prior : '已审核';
    return T.rows.every(function (r) { return sess.rowDone(r); }) ? '待审核' : '检测中';
  }
  function applyManual(sess) {
    var st = sess._imp;
    if (!st.demo) return;
    var tb = demoDown(sess);
    if (tb) {
      if (!tb._sys) tb._sys = tb.judge;
      var want = !!sess.impact.manual;
      if (want !== !!(tb.judge && tb.judge.method === '人工判定')) {
        sess.setJudge(tb, want ? { method: '人工判定', level: tb._sys.level, param: tb._sys.param, paramType: '下拉选项', options: ['合格', '不合格'] } : tb._sys);
      }
    }
    sess._graph = null;
  }
  /** opts: { stage:'small'|'large'|'none' } 预置演示场景 */
  function attach(sess, opts) {
    opts = opts || {};
    var st = sess._imp = { demo: isDemo(sess), stage: opts.stage || '', cache: null };
    st.on = st.demo ? st.stage !== 'none' : sess.tests.some(function (T) {
      return recsOf(sess, T).some(function (r) { return r.baseline; });
    });
    if (st.demo) {
      applyManual(sess);
      var t = demoTarget(sess);
      if (t && (st.stage === 'small' || st.stage === 'large')) sess.setInput(t.P, t.row, demo()[st.stage]);
    }
    return st;
  }
  function active(sess) { return !!(sess._imp && sess._imp.on); }
  function invalidate(sess) { if (sess._imp) sess._imp.cache = null; }
  function asBefore(list) { return list.map(function (e) { return { P: e.P, row: e.row, value: e.before }; }); }
  function asAfter(list) { return list.map(function (e) { return { P: e.P, row: e.row, value: e.after }; }); }

  function editsNow(sess) {
    var out = [];
    sess.tests.forEach(function (T) {
      inputsOf(sess, T).forEach(function (x) {
        var b = baseOf(sess, T, x);
        if (b == null) return;
        var a = str(sess.input(x.P, x.row));
        if (!sess.sameInput(a, b)) out.push({ P: x.P, row: x.row, key: x.key, before: b, after: a });
      });
    });
    return out;
  }
  function testerOf(sess, T) {
    var r = recsOf(sess, T)[0] || (global.ReturnStore && ReturnStore.latestFor(sess.code, '试验检测'));
    return (r && r.tester) || (sess._imp && sess._imp.demo ? demo().tester : '潘哲宁');
  }
  function rowKey(T, row) { return T.key + '|' + row.specimen; }
  function recordName(sess, T) { return sess.code + '-' + T.name.replace(/\s+/g, '') + '-原始记录.docx'; }
  function signature(list) { return list.map(function (f) { return f.key + '=' + f.after; }).join(';'); }

  function decorate(sess, imp) {
    imp.prior = priorOf(sess, imp.T);
    imp.rows = {};
    imp.conclusions.forEach(function (f) { f.rows.forEach(function (r) { imp.rows[r.ri] = f; }); });
    imp.outcome = outcome(imp.prior, imp.conclusions.length > 0);
    var who = testerOf(sess, imp.T);
    imp.notify = imp.manual || imp.ups.some(function (U) { return testerOf(sess, U) !== who; }) ? who : '';
    imp.sig = signature(imp.list);
    imp.record = null;
    if (imp.prior !== '检测中') {
      var done = (sess.impact.records || {})[imp.T.key];
      var ok = !!done && done.sig === imp.sig;
      imp.record = { name: recordName(sess, imp.T), invalid: !ok, regenerated: ok, at: done && done.at,
        reason: '上游' + quote(imp.ups) + '修改，本项数据重算' };
    }
    return imp;
  }
  function round(sess) {
    var st = sess._imp;
    if (!st || !st.on) return { edits: [], list: [], byTest: {}, local: {} };
    if (st.cache) return st.cache;
    var edits = editsNow(sess);
    var list = analyze(sess, edits, function (mine, fn) { return sess.withInputs(asBefore(mine), fn); }, function (mine, fn) { return fn(); })
      .map(function (imp) { return decorate(sess, imp); });
    var res = { edits: edits, list: list, byTest: {}, local: {} };
    list.forEach(function (imp) { res.byTest[imp.T.key] = imp; });
    uniq(edits.map(function (e) { return e.P.test; })).forEach(function (T) {
      var mine = edits.filter(function (e) { return e.P.test === T; });
      var fields = fieldsOf(sess, T, null, true);
      var a = sess.withInputs(asBefore(mine), function () { return capture(sess, T, fields); });
      var r = compare(sess, fields, a, capture(sess, T, fields));
      res.local[T.key] = { edits: mine, list: r.list.filter(function (f) { return !f.hidden; }),
        affects: list.filter(function (imp) { return imp.ups.indexOf(T) >= 0; }) };
    });
    return (st.cache = res);
  }
  function of(sess, T) { return round(sess).byTest[T.key] || null; }

  /** 下游某行的状态；不归本模块管的行返回 null */
  function rowState(sess, T, row) {
    var st = sess._imp;
    if (!st || !st.on) return null;
    var imp = of(sess, T);
    var managed = st.demo && T.key === demo().down;
    if (!imp && !managed) return null;
    var prior = imp ? imp.prior : priorOf(sess, T);
    if (!st.demo && prior === '检测中') return null;
    var f = imp && imp.rows[row.ri];
    var o = outcome(prior, !!f);
    var res = { status: o.status, prior: prior, reReview: o.reReview, managed: !!st.demo, affected: !!imp };
    if (o.reReview) {
      var ap = (sess.impact.approved || {})[rowKey(T, row)];
      if (ap && ap.concl === f.after) { res.status = ap.status; res.reReview = false; res.reviewed = true; }
    }
    return res;
  }
  function approve(sess, T, row, status) {
    var imp = of(sess, T), f = imp && imp.rows[row.ri];
    if (!f || !outcome(imp.prior, true).reReview) return false;
    sess.impact.approved = sess.impact.approved || {};
    sess.impact.approved[rowKey(T, row)] = { concl: f.after, status: status };
    return true;
  }
  function pending(sess, imp) {
    return imp.T.rows.some(function (r) { var s = rowState(sess, imp.T, r); return s && s.reReview; });
  }
  function regenerate(sess, T, time) {
    var imp = of(sess, T);
    if (!imp || !imp.record) return;
    sess.impact.records = Object.assign({}, sess.impact.records);
    sess.impact.records[T.key] = { sig: imp.sig, at: time };
    invalidate(sess);
  }

  /** 保存前预览：draft 为 [{P,row,value}] */
  function preview(sess, draft, fromInitial) {
    var edits = draft.map(function (d) {
      return { P: d.P, row: d.row, key: sess.inputKey(d.P, d.row), before: str(fromInitial ? sess.collected(d.P, d.row) : sess.input(d.P, d.row)), after: str(d.value) };
    }).filter(function (e) { return !sess.sameInput(e.before, e.after); });
    if (!edits.length) return { edits: edits, list: [] };
    var list = analyze(sess, edits, function (mine, fn) { return fromInitial ? sess.withInputs(asBefore(mine), fn) : fn(); },
      function (mine, fn) { return sess.withInputs(asAfter(mine), fn); });
    var st = sess._imp, tracked = active(sess) && edits.some(function (e) { return baseOf(sess, e.P.test, e) != null; });
    if (tracked) {
      /* 处理结果按退回时的基线算，和保存后页面上看到的一致 */
      var keep = st.cache;
      st.cache = null;
      /* withInputs 不能嵌套，临时把草稿写进会话再还原 */
      var saved = sess.values;
      sess.values = Object.assign({}, saved);
      edits.forEach(function (e) { sess.setInput(e.P, e.row, e.after); });
      var next;
      var done = {};
      try {
        next = round(sess);
        next.list.forEach(function (n) { if (n.outcome.reReview && !pending(sess, n)) done[n.T.key] = 1; });
      } finally { sess.values = saved; sess.withInputs([], function () {}); st.cache = keep; }
      list.forEach(function (imp) {
        var n = next.byTest[imp.T.key];
        imp.tracked = true;
        if (n) {
          imp.prior = n.prior; imp.outcome = n.outcome; imp.record = n.record; imp.notify = n.notify;
          if (done[n.T.key]) imp.outcome = { status: '', reReview: false, text: '受影响数据已重新审核' };
        }
        else {
          imp.prior = priorOf(sess, imp.T);
          imp.outcome = { status: imp.prior, reReview: false, text: '已恢复为退回前的数据，状态为' + imp.prior };
          imp.restored = true;
        }
      });
    } else list.forEach(function (imp) { imp.tracked = false; });
    return { edits: edits, list: list, tracked: tracked };
  }

  /** 变更留痕 */
  function log(sess, pv, time) {
    if (!pv || !pv.list.length) return;
    var items = [];
    pv.list.forEach(function (imp) {
      imp.list.forEach(function (f) {
        items.push({ test: imp.T.name, sub: f.tb.sub, label: f.label, kind: KIND[f.kind], before: f.before, after: f.after,
          source: f.src.P.test.name + ' · ' + f.src.P.name, path: f.path.map(function (P) { return P.name; }).join(' → ') });
      });
    });
    var by = testerOf(sess, pv.edits[0].P.test);
    sess.impact.log = [{ time: time, by: by, items: items }].concat(sess.impact.log || []).slice(0, 20);
  }
  function logOf(sess, T) {
    return (sess.impact.log || []).map(function (e) {
      return { time: e.time, by: e.by, items: e.items.filter(function (i) { return i.test === T.name; }) };
    }).filter(function (e) { return e.items.length; });
  }

  function configure(sess, patch) {
    Object.assign(sess.impact, patch);
    sess.impact.approved = {};
    sess.impact.records = {};
    applyManual(sess);
    invalidate(sess);
  }
  function resetDemo(sess) {
    sess.clearInputs();
    sess.impact = {};
    applyManual(sess);
    invalidate(sess);
  }
  function hasEdits(sess) { return editsNow(sess).length > 0; }
  /** 本轮演示是否动过任何数据或开关 */
  function touched(sess) {
    return [sess.values, sess.manual, sess.impact].some(function (o) { return Object.keys(o || {}).length > 0; });
  }

  global.CableImpact = {
    STATES: STATES, RE_REVIEW: RE_REVIEW, KIND: KIND,
    downstream: downstream, returnNotice: returnNotice, outcome: outcome, baseline: baseline,
    attach: attach, active: active, invalidate: invalidate, round: round, of: of, isDemo: isDemo, demoTarget: demoTarget, demoDown: demoDown,
    rowState: rowState, approve: approve, pending: pending, regenerate: regenerate, preview: preview,
    log: log, logOf: logOf, configure: configure, resetDemo: resetDemo, hasEdits: hasEdits, touched: touched, quote: quote, testerOf: testerOf
  };
})(typeof window !== 'undefined' ? window : globalThis);
