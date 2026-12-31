/**
 * 电缆试验项 · 共用渲染（试验检测可编辑 / 组内审核、数据审核只读）
 * 数据与计算全部来自 CableTestEngine。
 */
(function (global) {
  'use strict';
  var doc = global.document;
  var registry = {};
  var seq = 0;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function engine() { return global.CableTestEngine; }
  function visible(list) { return list.filter(function (P) { return !P.hidden; }); }
  function isNum(s) { return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(String(s).trim()); }
  function typeOf(P) { return P.cfg.type || '数值'; }

  /** 列头：名称在上，符号和单位在下 */
  function headLabel(P, icon) {
    var sym = P.symbol && P.name.indexOf(P.symbol) < 0 ? P.symbol : '';
    var tail = sym + (P.unit ? '(' + P.unit + ')' : '');
    icon = icon || '';
    return '<span class="ctv-hname">' + esc(P.name) + (tail ? '' : icon) + '</span>' + (tail ? '<span class="ctv-hsym">' + esc(tail) + icon + '</span>' : '');
  }
  function calcIcon(v, T, P) {
    return '<i class="fa fa-question-circle-o ctv-fx" tabindex="0" role="img" aria-label="' + esc(P.name) + '的计算方式" data-ctv-tip="' +
      T.params.indexOf(P) + '"' + attrs(v, T) + '></i>';
  }
  function plainLabel(P) {
    var sym = P.symbol && P.name.indexOf(P.symbol) < 0 ? ' ' + P.symbol : '';
    return P.name + sym + (P.unit ? '(' + P.unit + ')' : '');
  }

  function spans(rows, keyFn) {
    var out = [], i = 0;
    while (i < rows.length) {
      var k = keyFn(rows[i]), j = i + 1;
      while (j < rows.length && keyFn(rows[j]) === k) j++;
      out[i] = j - i;
      for (var n = i + 1; n < j; n++) out[n] = 0;
      i = j;
    }
    return out;
  }
  function rs(n) { return n > 1 ? ' rowspan="' + n + '" data-span="' + n + '"' : ''; }

  function tone(v) {
    if (!v) return 'wait';
    if (/不|否|失败|超/.test(v)) return 'fail';
    if (/合格|符合|通过|正常|是/.test(v)) return 'pass';
    return 'other';
  }
  /* ── 不合格原因 ───────────────────────────────────────── */
  var KIND_NAME = { measured: '实测值', computed: '计算值', nominal: '标称值', preset: '预设值', spec: '规格参数', conclusion: '子项结论', count: '计数' };
  var LOGIC_TEXT = { '当满足所有条件时': '全部条件都满足', '当满足任一条件时': '满足任意一个条件', '不满足任一条件时': '有任意一个条件不满足',
    '不满足所有条件时': '全部条件都不满足', '满足计数规则时': '计数规则满足', '不满足计数规则时': '计数规则不满足' };
  function logicText(l, e) {
    if (e && !e.count && e.conds.length === 1) return /^不满足/.test(l) ? '条件不满足' : '条件满足';
    return LOGIC_TEXT[l] || l || '全部条件都满足';
  }
  function withUnit(s, unit) { return s ? s + (unit ? (unit === '%' ? '' : ' ') + unit : '') : ''; }
  function needText(x) { return x.need ? (x.ranged ? '在 ' + withUnit(x.need, x.unit) + ' 内' : withUnit(x.need, x.unit)) : ''; }
  function whereOf(x) {
    if (!x.multi) return '';
    return x.level === 'core' && x.row.phase ? x.row.phase + '相' : x.level === 'seg' ? (x.row.phase ? x.row.phase + '相 ' : '') + '样段' + (x.row.gi + 1) : x.row.specimen;
  }
  function limitFrom(x) {
    if (x.expr) return x.expr + (x.calc ? '（' + x.calc + '）' : '');
    return x.right && x.right.kind !== 'const' ? x.right.name + (x.calc ? '（' + x.calc + '）' : '') : '';
  }
  function whyTipHtml(e) {
    var h = '<div class="ctv-tip-t"><span><i class="fa fa-exclamation-circle"></i> ' + esc(e.value || '不合格') + '原因</span><em>' + esc(e.method) + '</em></div>';
    if (e.manual) return h + '<div class="ctv-why-m">' + esc(e.why || '未填写不合格原因') + '</div>';
    if (!e.fails.length) return h + '<div class="ctv-why-m">' + esc(e.why || (e.hit ? '命中结论规则：' + logicText(e.hit.logic, e) : '未找到具体原因')) + '</div>';
    var max = 4;
    h += '<ul class="ctv-why-l">' + e.fails.slice(0, max).map(function (x) {
      var where = whereOf(x), from = limitFrom(x);
      function line(k, val) { return val ? '<span class="ctv-tip-k">' + k + '</span><span>' + val + '</span>' : ''; }
      return '<li><div class="ctv-why-h"><span class="ctv-why-no">条件 ' + x.no + '</span><b>' + esc((where ? where + ' · ' : '') + (x.lexpr || x.left.name)) + '</b>' +
        '<i>' + (x.ok ? '已满足' : '不满足') + '</i></div><div class="ctv-tip-g">' +
        line(KIND_NAME[x.left.kind] || '当前值', '<strong>' + esc(withUnit(x.actual, x.unit)) + '</strong>' + (x.gap ? '<span class="ctv-why-gap">' + esc(withUnit(x.gap, x.unit)) + '</span>' : '')) +
        line('要求', esc(needText(x))) + line('限值来源', esc(from)) + line('适用情形', esc(x.when || '')) + '</div></li>';
    }).join('') + '</ul>';
    if (e.fails.length > max) h += '<div class="ctv-why-f">另有 ' + (e.fails.length - max) + ' 项，点「判定规则」查看全部</div>';
    if (e.hit) h += '<div class="ctv-why-f">' + esc(logicText(e.hit.logic, e)) + '，判定为' + esc(e.value) + '</div>';
    return h;
  }
  /** draft：编辑弹窗里的预览，原因按草稿值预先算好 */
  function whyIcon(v, T, jk, row, r, draft) {
    var e = draft ? v.sess.explain(T, jk, row) : null;
    var label = '不合格原因：' + (r.why || '悬停查看');
    var j = T.cfg.judges[jk], canEdit = v.edit && !draft && j && j.method === '人工判定';
    return '<i class="fa fa-question-circle ctv-why" tabindex="0" role="' + (canEdit ? 'button' : 'img') + '" aria-label="' + esc(label) + '" data-ctv-why="' + esc(jk) + '"' + attrs(v, T, row) +
      (e ? ' data-html="' + esc(whyTipHtml(e)) + '"' : '') + (canEdit ? ' data-ctv-act="why"' : '') + '></i>';
  }
  function conclHtml(v, T, jk, row, draft) {
    var r = v.sess.judge(T, jk, row);
    if (r.none) return '<span class="ctv-muted">—</span>';
    var t = tone(r.value);
    return '<span class="ctv-concl is-' + t + '">' + esc(r.value || '待判定') + '</span>' +
      (t === 'fail' ? ' ' + whyIcon(v, T, jk, row, r, draft) : '');
  }
  function phaseChip(ph, ring) {
    return global.ReturnUI ? ReturnUI.phaseChip(ph, ring) : esc(ph);
  }
  function statusTag(text, extra) {
    return global.DetectStatus ? DetectStatus.statusTag(text, extra) : esc(text);
  }
  function valueHtml(c) {
    if (c.muted) return '<span class="ctv-muted">/</span>';
    if (c.v == null) {
      return c.err ? '<span class="ctv-err" title="' + esc(c.err) + '"><i class="fa fa-exclamation-triangle"></i> 无法计算</span>'
        : '<span class="ctv-muted">—</span>';
    }
    return c.list.length > 3 ? esc(c.text).replace(/\|/g, '|<wbr>') : '<span class="ctv-nw">' + esc(c.text) + '</span>';
  }

  /* ── 字段模型（快照、对比、导出共用） ─────────────────── */
  function judgeCol(tb) { return (tb.judge && tb.judge.param) || '结论'; }
  function fieldKey(tb, name) { return (tb.sub ? tb.sub + '·' : '') + name; }
  function rowFields(sess, row) {
    var tb = row.table, T = tb.test, out = [];
    visible(tb.measured).concat(visible(tb.computed)).forEach(function (P) {
      out.push({ key: fieldKey(tb, P.label), id: P.id, kind: P.kind, label: P.name, level: P.level, value: sess.cell(P, row).text });
    });
    if (sess.configured(tb.judge)) {
      out.push({ key: fieldKey(tb, '结论'), id: 'J:' + tb.judgeKey, kind: 'conclusion', label: judgeCol(tb),
        level: sess.judgeLevel(T, tb.judge), value: sess.judge(T, tb.judgeKey, row).value });
    }
    return out;
  }
  function snapshot(sess, rows) {
    return rows.map(function (row) {
      var f = { '样品编号': row.sampleNo, '试样编号': row.specimen };
      if (row.phase) f['相别'] = row.phase;
      rowFields(sess, row).forEach(function (x) { f[x.key] = x.value == null ? '' : String(x.value); });
      return { specimen: row.specimen, fields: f };
    });
  }
  function scopeName(sess, level, row) {
    var many = sess.sampleNos.length > 1;
    if (level === 'row') return row.specimen;
    var parts = [];
    if (many || level === 'sample') parts.push(row.sampleNo);
    if (level !== 'sample' && row.phase) parts.push(row.phase + '相');
    if (level === 'seg') parts.push('样段' + (row.gi + 1));
    return parts.join(' ') || row.specimen;
  }
  /** 对比快照与当前值；合并格只算一次 */
  function diff(sess, T, snap, meta) {
    var S = global.AuditReturnScope, out = { byKey: {}, strip: { active: [], passive: [], conclusions: [], orphans: [] } };
    if (!S || !snap || !snap.length) return out;
    meta = meta || {};
    var bySpec = {}, list = [], seen = {};
    snap.forEach(function (s) { if (s && s.specimen) bySpec[s.specimen] = s.fields || {}; });
    T.rows.forEach(function (row) {
      var f = bySpec[row.specimen];
      if (!f) return;
      rowFields(sess, row).forEach(function (x) {
        if (!(x.key in f)) return;
        var ck = x.id + '|' + sess.scopeOf(x.level, row);
        if (seen[ck]) return;
        seen[ck] = 1;
        var where = scopeName(sess, x.level, row);
        var label = (row.table.sub ? row.table.sub + '·' : '') + x.label;
        list.push({ specimen: where, key: ck, kind: x.kind, label: x.kind === 'conclusion' ? where + ' ' + label : label,
          before: String(f[x.key]), after: String(x.value == null ? '' : x.value) });
      });
    });
    var cls = S.classifyComparison(list);
    var cause = cls.filter(function (c) { return c.change === 'active'; })[0];
    cls.forEach(function (c) {
      if (c.change === 'none') return;
      if (cause) { c.causeBefore = cause.before; c.causeAfter = cause.after; }
      c.by = meta.by || ''; c.time = meta.time || ''; c.reason = meta.reason || '';
      out.byKey[c.key] = c;
    });
    out.strip = S.buildChangeStrip(cls);
    return out;
  }
  /** 演示：返回上一轮快照，并把演示试样改成复核后的值 */
  function stageDemo(sess) {
    var D = engine().DEMO;
    var T = sess.tests.filter(function (t) { return t.key === D.test; })[0];
    if (!T) return null;
    var row = T.rows.filter(function (r) { return r.specimen === D.specimen; })[0];
    var P = row && row.table.measured.filter(function (p) { return p.name === D.field; })[0];
    if (!P) return null;
    var snap = snapshot(sess, [row]);
    sess.setInput(P, row, D.after);
    return { test: T, snapshot: snap };
  }
  function demoTest(sess) {
    var D = engine().DEMO;
    if (sess.code !== D.code) return null;
    return sess.tests.filter(function (t) { return t.key === D.test; })[0] || null;
  }

  /* ── 跨试验项连带影响 ─────────────────────────────────── */
  function imp() { return global.CableImpact; }
  function tracked(v) { return !!(imp() && imp().active(v.sess)); }
  function shownVal(x) { return x === '' || x == null ? '空' : x; }
  function arrow(f) { return '<span class="diff-old">' + esc(shownVal(f.before)) + '</span> → <b>' + esc(shownVal(f.after)) + '</b>'; }
  function shortName(T) { var p = T.name.split(/[—–]/); return (p[p.length - 1] || T.name).trim(); }
  function cellRef(T, f) { return T.index + '~' + f.row.ri + '~' + (f.P ? T.params.indexOf(f.P) : 'j'); }

  /** 把连带变化并入本试验项的对比结果 */
  function mergeDiff(v, T, d) {
    if (!tracked(v)) return d;
    var sess = v.sess, R = imp().round(sess), loc = R.local[T.key], x = R.byTest[T.key];
    if (!loc && !x) return d;
    var out = { byKey: {}, strip: { active: [], passive: [], conclusions: [], orphans: [] }, impact: x, local: loc };
    var rec = returnsOf(sess, T)[0] || {}, D = engine().IMPACT_DEMO, isD = imp().isDemo(sess);
    var meta = { by: imp().testerOf(sess, T), time: isD ? (sess.impact.editedAt || D.editTime) : '', reason: rec.reason ? '退回原因：' + rec.reason : '' };
    if (d) {
      Object.keys(d.byKey).forEach(function (k) { out.byKey[k] = d.byKey[k]; });
      ['active', 'passive', 'conclusions', 'orphans'].forEach(function (k) { out.strip[k] = (d.strip[k] || []).slice(); });
    }
    if (loc) {
      var cause = loc.edits[0];
      loc.list.forEach(function (f) {
        if (out.byKey[f.key]) return;
        var where = scopeName(sess, f.level, f.row), label = (f.tb.sub ? f.tb.sub + '·' : '') + f.label;
        var act = f.kind === 'measured';
        var c = { key: f.key, kind: f.kind, specimen: where, label: f.kind === 'conclusion' ? where + ' ' + label : label,
          change: act ? 'active' : 'passive', before: f.before, after: f.after, causedBy: act ? [] : [cause.P.name],
          causeBefore: cause.before, causeAfter: cause.after, by: meta.by, time: meta.time, reason: meta.reason };
        f.keys.forEach(function (k) { out.byKey[k] = c; });
        out.strip[f.kind === 'conclusion' ? 'conclusions' : act ? 'active' : 'passive'].push(c);
      });
      if (loc.affects.length) {
        out.strip.extraHtml = '<i class="fa fa-link"></i> 同时影响：' + loc.affects.map(function (a) {
          var first = a.list[0], more = a.values.length - 1;
          return '<button type="button" class="ctv-link" data-ctv-act="goto"' + attrs(v, a.T) + ' data-to="' + cellRef(a.T, first) + '">' +
            esc(shortName(a.T) + ' · ' + first.label) + '</button>' + (more > 0 ? ' 等 ' + a.values.length + ' 项' : '') +
            (a.conclusions.length ? ' <span class="ctv-imp-bad">结论 ' + esc(shownVal(a.conclusions[0].before)) + ' → ' + esc(shownVal(a.conclusions[0].after)) + '</span>' : '');
        }).join('；');
      }
    }
    if (x) {
      var gone = {};
      x.list.forEach(function (f, i) {
        var c = Object.assign({}, f, { before: shownVal(f.before), after: shownVal(f.after),
          attr: ' data-ctv-src="' + i + '"' + attrs(v, T) + ' data-ctv-act="src" tabindex="0" role="button" aria-label="' + esc(f.tip + '，点击回到源头') + '"' });
        f.keys.forEach(function (k) {
          /* 本项也有人工修改时，快照里的旧值才是退回前的值 */
          var old = out.byKey[k];
          if (old && out.strip.active.length) { c.before = old.before; }
          if (old) gone[old.key] = 1;
          out.byKey[k] = c;
        });
      });
      ['passive', 'conclusions', 'orphans'].forEach(function (k) { out.strip[k] = out.strip[k].filter(function (c) { return !gone[c.key]; }); });
    }
    return out;
  }
  function diffFor(v, T) {
    if (v._diffs && T.key in v._diffs) return v._diffs[T.key];
    var d = mergeDiff(v, T, v.o.diff ? v.o.diff(T) : null);
    if (v._diffs) v._diffs[T.key] = d;
    return d;
  }

  function chipsHtml(v, x, link) {
    var multi = x.tables.length > 1;
    return '<div class="ctv-imp-list">' + x.values.map(function (f) {
      var where = (multi && f.tb.sub ? f.tb.sub + '·' : '') + (f.tb.rows.length > 1 && f.level !== 'sample' ? scopeName(v.sess, f.level, f.row) + ' ' : '');
      var inner = '<em>' + imp().KIND[f.kind] + '</em>' + esc(where + f.label) + ' ' + arrow(f);
      return link ? '<button type="button" class="ctv-imp-i" data-ctv-act="goto"' + attrs(v, x.T) + ' data-to="' + cellRef(x.T, f) + '" title="' + esc(f.tip) + '">' + inner + '</button>'
        : '<span class="ctv-imp-i" title="' + esc(f.tip) + '">' + inner + '</span>';
    }).join('') + '</div>';
  }
  function conclLine(v, x) {
    var lim = x.limits.map(function (l) { return esc(l.left) + '判定限值 ' + arrow(l); }).join('；');
    if (x.conclusions.length) {
      return '<div class="ctv-imp-concl"><i class="fa fa-exclamation-circle"></i> 结论变化：' + x.conclusions.map(function (f) {
        var where = (f.tb.sub ? f.tb.sub + ' ' : '') + (x.conclusions.length > 1 ? scopeName(v.sess, f.level, f.row) + ' ' : '');
        return esc(where + f.label) + ' ' + arrow(f);
      }).join('；') + (lim ? '<span class="ctv-imp-lim">' + lim + '</span>' : '') + '</div>';
    }
    if (x.manual) return '<div class="ctv-imp-manual"><i class="fa fa-hand-pointer-o"></i> 本项为人工判定，请确认结论</div>';
    return '<div class="ctv-imp-same">结论未变' + (lim ? '（' + lim + '）' : '') + '</div>';
  }
  function outcomeLine(x, done) {
    if (!x.tracked && !done) return '';
    var o = x.outcome, bits = [];
    var text = o.text.replace(/^结论未变，/, '');
    if (x.manual) text = text.replace(/，仅提示变化$/, '');
    bits.push(o.reReview ? '<span class="ctv-imp-tag">' + imp().RE_REVIEW + '</span>' + esc(text) : '处理：' + esc(text));
    if (x.record && x.record.invalid && !done) bits.push('覆盖本项的原始记录单将失效，需重新生成');
    if (x.notify) bits.push((done ? '已通知' : '保存后将通知') + '检测员' + esc(x.notify) + '确认');
    return '<div class="ctv-imp-out">' + bits.filter(Boolean).join('<span class="ctv-sep">|</span>') + '</div>';
  }
  function impactStrip(v, T, d) {
    var x = d && d.impact;
    if (!x) return '';
    var ups = esc(imp().quote(x.ups)), src = x.list[0].src;
    var back = '<button type="button" class="ctv-link" data-ctv-act="goto"' + attrs(v, src.P.test) + ' data-to="' + cellRef(src.P.test, src) + '"><i class="fa fa-level-up"></i> 查看来源</button>';
    var head = v.edit ? '以下数据因' + ups + '修改而重算'
      : '<b>本轮变更</b><span>' + (d.strip.active.length ? '以下变化来自' + ups : '本项无人工修改，以下变化来自' + ups) + '</span>';
    var logs = imp().logOf(v.sess, T);
    var h = '<div class="ctv-imp' + (x.conclusions.length ? ' is-bad' : '') + (stripHost(d) ? ' is-box' : '') + '" data-imp-strip="' + esc(T.key) + '">' +
      '<div class="ctv-imp-h"><i class="fa fa-link"></i><span class="ctv-imp-t">' + head + '</span>' + back +
      (logs.length ? '<button type="button" class="ctv-link" data-ctv-act="implog"' + attrs(v, T) + '><i class="fa fa-history"></i> 变更记录</button>' : '') + '</div>' +
      conclLine(v, x) + chipsHtml(v, x, true);
    if (x.outcome.reReview && !imp().pending(v.sess, x)) h += '<div class="ctv-imp-out">处理：受影响数据已重新审核</div>';
    else h += outcomeLine(x, true);
    if (x.record) {
      h += '<div class="ctv-imp-rec' + (x.record.invalid ? ' is-bad' : '') + '" data-imp-rec><i class="fa fa-file-word-o"></i> ' + esc(x.record.name) +
        (x.record.invalid ? ' <span class="ctv-imp-stale">已失效</span> 数据已重算，需重新生成' +
          (v.edit ? ' <button type="button" class="ctv-imp-btn" data-ctv-act="regen"' + attrs(v, T) + '>重新生成</button>'
            : v.o.onRecords ? ' <button type="button" class="ctv-link" data-ctv-act="records"' + attrs(v, T) + '>查看原始记录表</button>' : '')
          : ' <span class="ctv-imp-ok">有效</span> 已于 ' + esc(x.record.at) + ' 重新生成') + '</div>';
    }
    return h + '</div>';
  }
  /** 只影响一个试验子项时，提示条放在该子表上方 */
  function stripHost(d) {
    var x = d && d.impact;
    return x && x.tables.length === 1 && x.T.tables.length > 1 ? x.tables[0] : null;
  }
  function summaryHtml(v) {
    if (v.edit || !tracked(v)) return '';
    var R = imp().round(v.sess);
    if (!R.list.length) return '';
    var again = R.list.filter(function (x) { return imp().pending(v.sess, x); }).length;
    var stale = R.list.filter(function (x) { return x.record && x.record.invalid; }).length;
    return '<div class="ctv-imp-sum" data-imp-sum><i class="fa fa-link"></i><b>本轮 ' + R.edits.length + ' 处修改，影响 ' + R.list.length + ' 个试验项</b>' +
      R.list.map(function (x) {
        return '<button type="button" class="ctv-link" data-ctv-act="jump"' + attrs(v, x.T) + '>' + esc(x.T.name) + '</button>';
      }).join('') +
      (again ? '<span class="ctv-imp-tag">' + again + ' 项' + imp().RE_REVIEW + '</span>' : '<span class="ctv-imp-note">' + (R.list.some(function (x) { return x.conclusions.length; }) ? '无需额外重审' : '结论未变，仅提示') + '</span>') +
      (stale ? '<span class="ctv-imp-note">' + stale + ' 份原始记录单已失效</span>' : '') + '</div>';
  }
  function previewHtml(v, T, list, fromInitial) {
    var downs = imp() ? imp().downstream(v.sess, T) : [];
    if (!downs.length) return '';
    var pv = imp().preview(v.sess, list.filter(function (x) { return !x.chk.err; }), fromInitial);
    var h = '<h5>对其他试验项的影响</h5>';
    if (!pv.edits.length) return h + '<p class="ctv-imp-none"><i class="fa fa-link"></i> 本项数据被' + esc(imp().quote(downs)) + '引用，修改后在这里预览影响。</p>';
    if (!pv.list.length) return h + '<p class="ctv-imp-none">下游试验项修约后的结果没有变化，不受影响。</p>';
    return h + pv.list.map(function (x) {
      return '<div class="ctv-imp is-box' + (x.conclusions.length ? ' is-bad' : '') + '" data-imp-prev="' + esc(x.T.key) + '">' +
        '<div class="ctv-imp-h"><i class="fa fa-link"></i><span class="ctv-imp-t">' + esc(x.T.name) + '</span>' +
        (x.tracked ? '<span class="ctv-imp-note">原状态：' + esc(x.prior) + '</span>' : '') + '</div>' +
        conclLine(v, x) + chipsHtml(v, x, false) + outcomeLine(x, false) + '</div>';
    }).join('');
  }
  function impStatus(v, T, row, rec) {
    if (!tracked(v) || rec) return '';
    var s = imp().rowState(v.sess, T, row);
    if (!s || !s.managed) return '';
    return impTag(s);
  }
  function impTag(s) {
    if (!s.reReview) return statusTag(s.status);
    return '<span class="ctv-imp-st">' + statusTag(s.status) + '<span class="ctv-imp-tag" title="原状态：' + esc(s.prior) + '">' + imp().RE_REVIEW + '</span></span>';
  }
  function demoBar(v) {
    if (!v.edit || !tracked(v) || !imp().isDemo(v.sess)) return '';
    var D = engine().IMPACT_DEMO, t = imp().demoTarget(v.sess);
    if (!t) return '';
    var s = v.sess.impact, prior = s.prior || '已审核', a = attrs(v, t.T);
    var R = imp().round(v.sess);
    var page = R.list.some(function (x) { return imp().pending(v.sess, x); }) ? 'group' : 'data';
    function btn(k, label) {
      return '<button type="button" class="ctv-imp-btn' + (k === 'large' ? ' is-bad' : '') + '" data-ctv-act="demo" data-k="' + k + '"' + a + '>' +
        esc(D.field) + ' 改为 ' + D[k] + '（' + label + '）</button>';
    }
    return '<div class="ctv-demo" data-annotate="demo-switch"><div class="ctv-demo-r"><b>原型演示 · 跨试验项影响</b>' +
      '<span>修改「金属屏蔽」的铜带宽度，观察「非金属护套&amp;钢带铠装」的连带变化。</span>' + btn('small', '结论不变') + btn('large', s.manual ? '数值大改' : '结论变化') + '</div>' +
      '<div class="ctv-demo-r"><label>下游原状态 <select class="ctv-in ctv-sel" data-ctv-imp="prior"' + a + '>' +
      imp().STATES.map(function (x) { return '<option' + (x === prior ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label>' +
      '<label>下游判定方式 <select class="ctv-in ctv-sel" data-ctv-imp="manual"' + a + '><option value="">系统判定</option><option value="1"' + (s.manual ? ' selected' : '') + '>人工判定</option></select></label>' +
      '<button type="button" class="ctv-link" data-ctv-act="demoreset"' + a + '><i class="fa fa-undo"></i> 重置演示</button>' +
      '<span class="ctv-imp-note">刷新或重新进入本页会恢复初始数据</span>' +
      '<a class="ctv-link ctv-demo-go" data-ctv-flow href="test-audit-edit.html?type=' + page + '&code=' + encodeURIComponent(v.sess.code) + '&impact=' + (imp().touched(v.sess) ? 'live' : 'large') + '">查看重审页 <i class="fa fa-angle-right"></i></a></div>' +
      demoEffect(v, R) + '</div>';
  }
  /* 下游子表在首屏之外，开关的效果在演示栏里同步显示一份 */
  function demoEffect(v, R) {
    var tb = imp().demoDown(v.sess);
    if (!tb || !tb.judge) return '';
    var T = tb.test, row = tb.rows[0], s = imp().rowState(v.sess, T, row), x = R.byTest[T.key];
    var manual = tb.judge.method === '人工判定';
    var note = x ? (x.manual && !x.conclusions.length ? '数据已重算，请确认结论' : x.outcome.reReview && !imp().pending(v.sess, x) ? '受影响数据已重新审核' : x.outcome.text)
      : manual ? '结论改由检测员手工选择，选「不合格」需填写原因' : '结论由系统按判定规则自动给出';
    return '<div class="ctv-demo-r ctv-demo-fx" data-demo-fx aria-live="polite"><span class="ctv-imp-note">下游当前效果</span>' +
      '<b>' + esc(shortName(T) + ' / ' + tb.sub) + '</b>' +
      '<span class="ctv-demo-kv" data-fx="prior">状态 ' + (s ? impTag(s) : '—') + '</span>' +
      '<span class="ctv-demo-kv" data-fx="manual">' + esc(judgeCol(tb)) + '（' + esc(tb.judge.method || '系统判定') + '） ' + judgeInner(v, T, tb.judgeKey, tb.judge, row, null) + '</span>' +
      '<span class="ctv-imp-note">' + esc(note) + '</span>' +
      '<button type="button" class="ctv-link ctv-demo-loc" data-ctv-act="locate"' + attrs(v, T, row) + '>定位到表格 <i class="fa fa-arrow-down"></i></button></div>';
  }
  function flash(el) {
    if (!el) return;
    el.classList.remove('ctv-flash');
    void el.offsetWidth;
    el.classList.add('ctv-flash');
    setTimeout(function () { el.classList.remove('ctv-flash'); }, 2400);
  }
  function locate(v, T, row) {
    var g = doc.getElementById(v.id + '-g' + T.index), sub = g && g.querySelectorAll('.ctv-sub')[row.table.index];
    if (!sub) return;
    jump(v, T, true, sub);
    var tr = sub.querySelector('tr[data-specimen="' + row.specimen + '"]');
    flash(tr && tr.querySelector('td.ctv-j'));
    flash(tr && tr.querySelector('td.ctv-st'));
  }
  /* 演示单每次重新进入或刷新检测页都从初始数据开始，只在检测页和审核页之间来回切换时保留 */
  var FLOW_KEY = 'lims-cable-demo-flow';
  function flow(val) {
    try {
      if (val === undefined) return global.sessionStorage.getItem(FLOW_KEY) || '';
      if (val) global.sessionStorage.setItem(FLOW_KEY, val); else global.sessionStorage.removeItem(FLOW_KEY);
    } catch (e) { /* 原型忽略 */ }
    return '';
  }
  function keepDemo(page) {
    var nav = global.performance && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    var type = nav ? nav.type : 'navigate', f = flow();
    var keep = type === 'back_forward' ? !!f : type === 'reload' ? page === 'audit' && !!f : f === 'go';
    flow(keep ? 'on' : '');
    return keep;
  }
  function gotoCell(v, ref) {
    var p = String(ref).split('~'), T = v.sess.tests[Number(p[0])], row = T && T.rows[Number(p[1])];
    var g = T && doc.getElementById(v.id + '-g' + T.index);
    if (!g || !row) return;
    var sub = g.querySelectorAll('.ctv-sub')[row.table.index], el = null;
    function find(attr, name) {
      var list = Array.prototype.filter.call(sub.querySelectorAll('[' + attr + ']'), function (e) { return e.getAttribute(attr) === name; });
      return list.filter(function (e) { var tr = e.closest('tr'); return tr && tr.getAttribute('data-specimen') === row.specimen; })[0] ||
        list.filter(function (e) { return e.hasAttribute('data-diff-change'); })[0] || list[0];
    }
    if (p[2] === 'j') el = sub.querySelector('td.ctv-diff-concl') || sub.querySelector('td.ctv-j');
    else {
      var P = T.params[Number(p[2])];
      if (P) el = find(P.kind === 'preset' ? 'data-pre' : P.kind === 'nominal' ? 'data-nom' : 'data-col', P.name);
    }
    hideTip();
    (el || sub || g).scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    flash(el);
  }
  function srcOf(el) {
    var c = ctxOf(el), x = c && imp() && imp().of(c.v.sess, c.T);
    return x ? x.list[Number(el.getAttribute('data-ctv-src'))] : null;
  }
  function srcTipHtml(f) {
    var s = f.src;
    var steps = ['<li class="is-src"><em>「' + esc(s.P.test.name) + '」</em>' + esc(s.P.name) + ' 修改 <b>' + esc(shownVal(s.before)) + ' → ' + esc(shownVal(s.after)) + '</b></li>'];
    var prev = s.P.test;
    f.path.slice(1, f.P ? -1 : undefined).forEach(function (P) {
      steps.push('<li>' + (P.test !== prev ? '<em>「' + esc(P.test.name) + '」</em>' : '') + esc(P.name) + ' 变化</li>');
      prev = P.test;
    });
    steps.push('<li class="is-end">' + (f.tb.test !== prev ? '<em>「' + esc(f.tb.test.name) + '」</em>' : '') + esc(f.label) + (f.P ? ' 重算' : ' 重新判定') +
      ' <b>' + esc(shownVal(f.before)) + ' → ' + esc(shownVal(f.after)) + '</b></li>');
    return '<div class="ctv-tip-t">连带变化来源<em>点击回到源头</em></div><ol class="ctv-path">' + steps.join('') + '</ol>';
  }
  function openLog(v, T) {
    var body = imp().logOf(v.sess, T).map(function (e) {
      return '<h5>' + esc(e.time) + ' · ' + esc(e.by) + ' 修改「' + esc(e.items[0].source) + '」</h5><table class="ctv-table ctv-sync"><thead><tr><th>参数</th><th>变化</th><th>传递路径</th></tr></thead><tbody>' +
        e.items.map(function (i) {
          return '<tr><td>' + esc(i.label) + '</td><td class="ctv-nw">' + arrow(i) + '</td><td>' + esc(i.path) + '</td></tr>';
        }).join('') + '</tbody></table>';
    }).join('');
    openModal('变更记录 · ' + T.name, body, '<button type="button" class="ctv-btn is-main" data-ctv-close>关闭</button>');
  }
  /** 写入前记下这次修改的连带影响，写入后留痕并提示 */
  function beforeEdit(v, list, fromInitial) { return tracked(v) ? imp().preview(v.sess, list, fromInitial) : null; }
  function afterEdit(v, pv) {
    if (pv && pv.tracked) {
      var t = nowText().slice(0, 16);
      imp().log(v.sess, pv, t);
      v.sess.impact.editedAt = t;
    }
    commit(v);
    if (pv && pv.tracked && pv.list.length) {
      var again = pv.list.filter(function (x) { return x.outcome && x.outcome.reReview; });
      toast('已保存，' + imp().quote(pv.list.map(function (x) { return x.T; })) + '已重算' + (again.length ? '，结论变化需重审' : ''));
    }
  }

  /* ── 退回记录 ─────────────────────────────────────────── */
  function returnsOf(sess, T) {
    if (!global.ReturnStore) return [];
    return ReturnStore.listByItem(sess.code, T.name).filter(function (r) { return r.item === T.name; });
  }
  function returnOf(recs, row) {
    var S = global.AuditReturnScope;
    if (!S) return null;
    for (var i = 0; i < recs.length; i++) {
      var r = recs[i];
      if (r.sample && r.sample !== row.sampleNo) continue;
      if (S.rowHit(r, { specimen: row.specimen, phase: row.phase })) return r;
    }
    return null;
  }
  function ringOf(recs, row) {
    var S = global.AuditReturnScope;
    return !!(S && row.phase && recs.some(function (r) {
      return (!r.sample || r.sample === row.sampleNo) && S.phaseRing(r, row.phase);
    }));
  }

  /* ── 页头 ─────────────────────────────────────────────── */
  function specText(sess) {
    return sess.specs.filter(function (s) { return s.value; }).map(function (s) { return s.value + (s.unit ? ' ' + s.unit : ''); }).join(' / ');
  }
  function configHref(sess) {
    var st = global.SampleDataStore, cat = 'dlwz';
    Object.keys(st.TREES || {}).forEach(function (k) { if (st.findNode(st.TREES[k], sess.sampleId)) cat = k; });
    return 'sample-data-detail.html?cat=' + encodeURIComponent(cat) + '&id=' + encodeURIComponent(sess.sampleId) +
      '&model=' + encodeURIComponent(sess.modelCode);
  }
  function syncBtn(sess) {
    var v = Object.keys(registry).map(function (k) { return registry[k]; }).filter(function (x) { return x.sess === sess; })[0];
    var on = v && sess.tests.length;
    var tip = !on ? '没有可同步的试验项' : '同步数采系统回传的试验数据' + (sess.syncedAt ? '（最近同步：' + sess.syncedAt + '）' : '');
    return '<button type="button" class="ctv-link" data-ctv-act="sync"' + (v ? ' data-ctv="' + v.id + '"' : '') +
      (on ? '' : ' disabled') + ' title="' + esc(tip) + '"><i class="fa fa-exchange"></i> 同步</button>';
  }
  function headHtml(sess) {
    var n = sess.specs.length;
    var h = '<div class="ctv-head" data-annotate="cable-head">';
    if (n) {
      h += '<div class="ctv-scroll"><table class="ctv-table ctv-spec"><thead>' +
        '<tr><th colspan="' + n + '">规格参数</th><th rowspan="2">下发状态</th><th rowspan="2">下发时间</th><th rowspan="2">操作</th></tr>' +
        '<tr>' + sess.specs.map(function (s) { return '<th>' + esc(s.label) + '</th>'; }).join('') + '</tr></thead><tbody><tr>' +
        sess.specs.map(function (s) { return '<td>' + esc(s.value || '—') + '</td>'; }).join('') +
        '<td><span class="ctv-issued">已下发</span></td><td>' + esc((sess.receiveDate || '—') + (sess.receiveDate ? ' 09:30:00' : '')) + '</td>' +
        '<td>' + syncBtn(sess) + '</td>' +
        '</tr></tbody></table></div>';
    }
    var facts = [['委托编号', sess.code], ['样品名称', sess.mark || sess.name], ['型号', sess.modelCode || '—'],
      ['规格', specText(sess) || '—'], ['数量', sess.qty + (sess.unit ? ' ' + sess.unit : '')]];
    h += '<div class="ctv-facts">' + facts.map(function (f) {
      return '<span><em>' + f[0] + '：</em><strong>' + esc(f[1]) + '</strong></span>';
    }).join('') + '</div>';
    return h + '</div>';
  }

  /* ── 视图实例 ─────────────────────────────────────────── */
  /**
   * o: { mode:'edit'|'audit', tableClass, groupClass, meta(T), status(T,row,rec), ops(T,row),
   *      phaseCell(T,row,d), phaseOps(T,row), hasPhaseOps(T,rows), sampleOps(T,row), hasSampleOps(T), diff(T), footer(T), onChange() }
   */
  function create(sess, o) {
    var v = { id: 'ctv' + (++seq), sess: sess, o: o || {}, edit: (o || {}).mode === 'edit' };
    registry[v.id] = v;
    v.html = function () { return bodyHtml(v); };
    v.mount = function (el) { v.el = el; el.innerHTML = bodyHtml(v); pin(el); };
    v.refresh = function () { refresh(v); };
    v.doneCount = function (T) { return doneCount(v, T); };
    v.progressRows = function () {
      var out = [];
      sess.tests.forEach(function (T) {
        var recs = returnsOf(sess, T);
        T.rows.forEach(function (r) { out.push({ sampleNo: r.sampleNo, done: sess.rowDone(r), back: !!returnOf(recs, r) }); });
      });
      return out;
    };
    bind();
    return v;
  }
  function detectTime(sess) { return sess.receiveDate ? sess.receiveDate + ' 14:20' : ''; }
  function doneCount(v, T) {
    var recs = returnsOf(v.sess, T);
    return T.rows.filter(function (r) { return !returnOf(recs, r) && v.sess.rowDone(r); }).length;
  }
  function attrs(v, T, row) { return ' data-ctv="' + v.id + '" data-t="' + T.index + '"' + (row ? ' data-r="' + row.ri + '"' : ''); }

  function navHtml(v) {
    var sess = v.sess;
    if (sess.tests.length < 2) return '';
    return '<nav class="ctv-nav" aria-label="试验项导航"><span class="ctv-nav-k">试验项 ' + sess.tests.length + ' 项</span>' +
      order(v).map(function (T) {
        var flag = navFlag(v, T), x = tracked(v) && imp().of(v.sess, T);
        var mark = x ? '<span class="ctv-nav-m' + (x.conclusions.length ? ' is-bad' : '') + '"><i class="fa fa-link"></i> ' + (imp().pending(v.sess, x) ? '待重审' : '已重算') + '</span>' : '';
        return '<button type="button" class="ctv-nav-i' + (flag ? ' is-' + flag : '') + '" data-ctv-act="jump"' + attrs(v, T) + '>' + esc(T.name) + mark + '</button>';
      }).join('') + '</nav>';
  }
  function navFlag(v, T) {
    var sess = v.sess;
    if (v.edit && returnsOf(sess, T).some(function (r) { return T.rows.some(function (row) { return returnOf([r], row); }); })) return 'back';
    var d = diffFor(v, T);
    if (d && d.impact && !d.strip.active.length) return d.impact.conclusions.length ? 'fail' : 'imp';
    if (d && Object.keys(d.byKey).length) return 'back';
    var bad = T.tables.some(function (tb) {
      return tb.rows.some(function (r) { return tone(sess.judge(T, tb.judgeKey, r).value) === 'fail'; });
    });
    return bad ? 'fail' : '';
  }
  /* 有本轮变更的试验项排在最前，审核员进页即可看到 */
  function order(v) {
    if (tracked(v) && (!v.edit || imp().isDemo(v.sess))) {
      /* 受影响的试验项紧跟在被修改的试验项后面 */
      var R = imp().round(v.sess), out = [];
      var put = function (T) { if (out.indexOf(T) < 0) out.push(T); };
      v.sess.tests.forEach(function (T) {
        var loc = R.local[T.key], d = v.o.diff && v.o.diff(T);
        var changed = loc || (d && Object.keys(d.byKey).length && !R.byTest[T.key]) || (v.edit && returnsOf(v.sess, T).length);
        if (!changed) return;
        put(T);
        if (loc) loc.affects.forEach(function (a) { put(a.T); });
        else if (v.edit) imp().downstream(v.sess, T).forEach(put);
      });
      R.list.forEach(function (a) { put(a.T); });
      v.sess.tests.forEach(put);
      return out;
    }
    if (!v.o.diff) return v.sess.tests;
    function has(T) { var d = v.o.diff(T); return d && Object.keys(d.byKey).length ? 0 : 1; }
    return v.sess.tests.slice().sort(function (a, b) { return has(a) - has(b) || a.index - b.index; });
  }
  function bodyHtml(v) {
    var sess = v.sess;
    if (!sess.tests.length) {
      return '<div class="ctv-empty">该样品型号下没有启用的试验项。<a class="ctv-link" href="' + esc(configHref(sess)) + '" target="_blank" rel="noopener">去样品数据配置</a></div>';
    }
    v._diffs = {};
    var h = '<div class="ctv-root ' + (v.edit ? 'is-edit' : 'is-audit') + '" data-ctv-root="' + v.id + '">' + demoBar(v) + summaryHtml(v) + navHtml(v) +
      order(v).map(function (T) { return groupHtml(v, T); }).join('') + '</div>';
    v._diffs = null;
    return h;
  }

  function groupMeta(v, T) {
    if (v.o.meta) return v.o.meta(T);
    var who = global.ReturnUI ? ReturnUI.testerMeta(v.sess.code, T.name, '', detectTime(v.sess)) + '<span class="ctv-sep">|</span>' : '';
    return who + '已完成 ' + doneCount(v, T) + ' / ' + T.rows.length;
  }
  function groupHtml(v, T) {
    var sess = v.sess, d = diffFor(v, T), recs = returnsOf(sess, T);
    var isDemo = demoTest(sess) === T;
    var isUp = imp() && imp().isDemo(v.sess) && T.key === engine().IMPACT_DEMO.up;
    var h = '<section class="test-group ctv-group" id="' + v.id + '-g' + T.index + '" data-test="' + esc(T.key) + '"' +
      (isDemo ? ' data-ctv-demo="1"' : '') + '>';
    h += '<div class="test-group-header"><div class="group-title"' + (isUp ? ' data-annotate="cable-impact"' : isDemo ? ' data-annotate="cable-demo"' : '') + '>' +
      (v.edit ? '<span class="sample-tag">' + esc(sess.name) + '</span><span class="divider">/</span>' : '') +
      '<span>' + esc(T.name) + '</span></div>' +
      '<div class="' + (v.edit ? 'group-meta' : 'group-tester') + '" data-ctv-meta>' + groupMeta(v, T) + '</div></div>';
    if (d && global.ReturnUI) h += ReturnUI.diffStripHtml(d.strip) || '';
    if (!stripHost(d)) h += impactStrip(v, T, d);
    h += '<div class="ctv-body">';
    T.tables.forEach(function (tb) { h += tableHtml(v, T, tb, recs, d); });
    h += '</div>';
    if (v.o.footer) h += v.o.footer(T);
    return h + '</section>';
  }

  function sortRank(P) { var n = parseFloat(P.cfg.sort); return isNaN(n) ? Infinity : n; }
  function presetHtml(v, tb, d) {
    var list = tb.preset.filter(function (P) { return P.cfg.show; }).slice()
      .sort(function (a, b) { return (sortRank(a) - sortRank(b)) || 0; });
    if (!list.length) return '';
    return '<div class="ctv-preset" data-ctv-live data-annotate="cable-preset"><em>预设值</em>' + list.map(function (P) {
      var vals = [];
      tb.rows.forEach(function (r) { var c = v.sess.cell(P, r); if (!vals.some(function (x) { return x.text === c.text; })) vals.push(c); });
      var shown = vals.length > 1 ? esc(vals.map(function (c) { return c.text || '—'; }).join(' / ')) : valueHtml(vals[0]);
      var f = null;
      if (d) tb.rows.some(function (r) { f = diffOf(v, d, P.id, P.level, r); return !!f; });
      if (f) {
        return '<span class="ctv-chip is-diff" data-pre="' + esc(P.name) + '"' + (f.attr || ' title="' + esc(f.tip || '') + '"') + ' data-diff-change="passive">' +
          '<span class="diff-badge diff-badge-passive">算</span>' + esc(plainLabel(P)) + '：' + arrow(f) + '</span>';
      }
      return '<span class="ctv-chip" data-pre="' + esc(P.name) + '"' + (P.cfg.remark ? ' title="' + esc(P.cfg.remark) + '"' : '') + '>' + esc(plainLabel(P)) + '：<b>' + shown + '</b></span>';
    }).join('') + '</div>';
  }

  function ruleLink(v, T, jk, j) {
    if (!v.sess.configured(j)) return '';
    return '<button type="button" class="ctv-link" data-ctv-act="rule" data-annotate="cable-rule"' + attrs(v, T) + ' data-j="' + esc(jk) + '"><i class="fa fa-eye"></i> 判定规则</button>';
  }
  function diffOf(v, d, id, level, row) { return d ? d.byKey[id + '|' + v.sess.scopeOf(level, row)] || null : null; }
  function diffAttrs(f) {
    if (!f) return { cls: '', attr: '' };
    var mark = f.kind === 'conclusion' ? 'conclusion' : f.change;
    return { cls: mark === 'conclusion' ? 'ctv-diff-concl' : ReturnUI.diffTdClass(f.change), attr: ' data-diff-change="' + esc(mark) + '"' };
  }

  /** 每个标称值参数一列；整张表都不适用的参数不出列 */
  function nomCols(sess, tb) {
    return tb.nominal.filter(function (P) {
      return tb.rows.some(function (r) { return !sess.cell(P, r).na; });
    });
  }
  function nomHtml(c) {
    return c.na ? '<span class="ctv-muted" title="当前条件下不适用">/</span>' : valueHtml(c);
  }
  function nomSpans(sess, tb, P, d) {
    var sig = tb.rows.map(function (r) {
      var c = sess.cell(P, r), f = d && d.byKey[P.id + '|' + sess.scopeOf(P.level, r)];
      return nomHtml(c) + (f ? '<' + f.before : '');
    });
    function uniform(level) {
      var m = {};
      return tb.rows.every(function (r, i) {
        var k = sess.scopeOf(level, r);
        if (m[k] == null) m[k] = sig[i];
        return m[k] === sig[i];
      });
    }
    var level = uniform('sample') ? 'sample' : uniform('core') ? 'core' : 'row';
    return spans(tb.rows, function (r) { return sess.scopeOf(level, r); });
  }

  function inputHtml(P, val, extra) {
    var t = typeOf(P), a = ' aria-label="' + esc(plainLabel(P)) + '" ' + extra;
    if (t === '下拉选项') {
      var opts = (P.cfg.options || []).slice();
      if (val && opts.indexOf(val) < 0) opts.push(val);
      return '<select class="ctv-in ctv-sel"' + a + '>' + (val ? '' : '<option value="">请选择</option>') +
        opts.map(function (o) { return '<option' + (o === val ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>';
    }
    var ph = P.times > 1 ? new Array(P.times + 1).join('1|').slice(0, -1) : '请输入';
    return '<input type="text" autocomplete="off" class="ctv-in" value="' + esc(val) + '" placeholder="' + ph + '"' +
      (t === '数值' ? ' inputmode="decimal"' : '') + (P.times > 1 ? ' title="共 ' + P.times + ' 次测量，用 | 分隔"' : '') + a + ' />';
  }
  function checkInput(P, val) {
    val = String(val == null ? '' : val).trim();
    if (typeOf(P) !== '数值' || !val) return { value: val, err: '' };
    var parts = val.split(/[|｜,，、\s]+/).filter(Boolean);
    for (var i = 0; i < parts.length; i++) if (!isNum(parts[i])) return { value: val, err: '「' + parts[i] + '」不是数值' };
    if (parts.length > P.times) return { value: val, err: P.times > 1 ? '最多录入 ' + P.times + ' 个值' : '只能录入 1 个值' };
    return { value: parts.join('|'), err: '', short: parts.length < P.times ? '还需录入 ' + (P.times - parts.length) + ' 个值' : '' };
  }

  function judgeInner(v, T, jk, j, row, f) {
    var r = v.sess.judge(T, jk, row);
    var why = tone(r.value) === 'fail' ? whyIcon(v, T, jk, row, r) : '';
    if (f) return '<span class="ctv-jdiff is-' + tone(r.value) + '">' + ReturnUI.diffCellHtml(f) + why + '</span>';
    if (v.edit && j && j.method === '人工判定') {
      var a = ' data-ctv-judge="' + esc(jk) + '"' + attrs(v, T, row) + ' aria-label="' + esc(j.param || '结论') + '"';
      var ctl = j.paramType === '文本' ? '<input type="text" class="ctv-in" style="--w:120px" value="' + esc(r.value) + '" placeholder="请输入"' + a + ' />'
        : '<select class="ctv-in ctv-sel is-' + tone(r.value) + '"' + a + '>' + (r.value ? '' : '<option value="">待判定</option>') +
          (j.options || []).map(function (o) { return '<option' + (o === r.value ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>';
      return why ? '<span class="ctv-jman">' + ctl + why + '</span>' : ctl;
    }
    return conclHtml(v, T, jk, row);
  }

  function tableHtml(v, T, tb, recs, d) {
    var sess = v.sess, o = v.o;
    var M = visible(tb.measured), C = visible(tb.computed), hasN = tb.nominal.length > 0, N = nomCols(sess, tb), seg = T.segs > 1;
    var jl = sess.judgeLevel(T, tb.judge), hasJ = sess.configured(tb.judge);
    var h = '<div class="ctv-sub" data-sub="' + esc(tb.sub) + '">';
    if (tb.sub) h += '<h4 class="ctv-sub-t">试验子项：' + esc(tb.sub) + '</h4>';
    if (stripHost(d) === tb) h += impactStrip(v, T, d);
    h += presetHtml(v, tb, d);
    if (!M.length && !C.length && !hasN && !hasJ) return h + '<div class="ctv-empty">该试验项尚未配置实测值、计算值或判定规则。</div></div>';

    var two = ' rowspan="2"';
    var pOps = !!(o.phaseOps && T.hasPhase && o.hasPhaseOps(T, tb.rows));
    var sOps = !!(o.sampleOps && o.hasSampleOps(T));
    var opCols = 1 + (pOps ? 1 : 0) + (sOps ? 1 : 0);
    /* 操作列分栏时，记下本栏右侧还有几栏，供冻结定位 */
    function opCls(k) { return 'ctv-op' + (k ? ' ctv-op-k' + k : ''); }
    h += '<div class="ctv-scroll"><table class="ctv-table ' + (o.tableClass || '') + (opCols > 1 ? ' has-op-cols' : '') + '" data-noms="' +
      N.map(function (P) { return tb.nominal.indexOf(P); }).join(',') + '"><thead><tr>' +
      '<th' + two + '>样品编号</th><th' + two + '>试样编号</th>' + (T.hasPhase ? '<th' + two + '>相别</th>' : '') + (seg ? '<th' + two + '>样段</th>' : '') +
      (N.length ? '<th class="ctv-g-n" colspan="' + N.length + '">标称值</th>' : '') +
      (M.length ? '<th class="ctv-g-m" colspan="' + M.length + '">实测值</th>' : '') +
      (C.length ? '<th class="ctv-g-c" colspan="' + C.length + '"><span data-annotate="cable-calc">计算值</span></th>' : '') +
      '<th class="ctv-g-j ctv-pin-j">结果判定' + (hasJ ? '<span class="ctv-hsym">（' + esc(tb.judge.method || '系统判定') + '）</span>' : '') + '</th>' +
      '<th class="ctv-pin-s"' + two + '>状态</th>' +
      (opCols > 1 ? '<th class="ctv-pin-o" colspan="' + opCols + '">操作</th>' : '<th class="ctv-op"' + two + '>操作</th>') + '</tr><tr>' +
      N.map(function (P) { return '<th class="ctv-g-n">' + headLabel(P, sess.calcInfo(P) ? calcIcon(v, T, P) : '') + '</th>'; }).join('') +
      M.map(function (P) {
        return '<th class="ctv-g-m">' + headLabel(P) +
          (P.times > 1 ? '<span class="ctv-times">测 ' + P.times + ' 次</span>' : '') + '</th>';
      }).join('') +
      C.map(function (P) {
        return '<th class="ctv-g-c">' + headLabel(P, calcIcon(v, T, P)) + '</th>';
      }).join('') +
      '<th class="ctv-pin-j">' + esc(judgeCol(tb)) + (hasJ ? '<div>' + ruleLink(v, T, tb.judgeKey, tb.judge) + '</div>' : '') + '</th>' +
      (opCols > 1 ? '<th class="' + opCls(opCols - 1) + '">本行</th>' : '') +
      (pOps ? '<th class="' + opCls(sOps ? 1 : 0) + ' ctv-op-p">整相</th>' : '') +
      (sOps ? '<th class="ctv-op ctv-op-s">整样</th>' : '') + '</tr></thead><tbody>';

    var sS = spans(tb.rows, function (r) { return r.si; });
    var sP = spans(tb.rows, function (r) { return sess.scopeOf('core', r); });
    var sG = spans(tb.rows, function (r) { return sess.scopeOf('seg', r); });
    var sC = C.map(function (P) { return spans(tb.rows, function (r) { return sess.scopeOf(P.level, r); }); });
    var sN = N.map(function (P) { return nomSpans(sess, tb, P, d); });
    var sJ = spans(tb.rows, function (r) { return sess.scopeOf(jl, r); });

    tb.rows.forEach(function (row, i) {
      var rec = returnOf(recs, row), hit = v.edit && !!rec;
      h += '<tr data-specimen="' + esc(row.specimen) + '" data-sample-no="' + esc(row.sampleNo) + '" data-phase="' + esc(row.phase) + '"' +
        (hit ? ' class="ret-row" data-annotate="ret-row"' : '') + '>';
      if (sS[i]) h += '<td class="ctv-fixed"' + rs(sS[i]) + '>' + esc(row.sampleNo) + '</td>';
      h += '<td class="ctv-spec-no">' + esc(row.specimen) + '</td>';
      if (T.hasPhase && sP[i]) {
        var ring = ringOf(recs, row);
        if (o.phaseCell) {
          var pc = o.phaseCell(T, row, phaseChip(row.phase, ring), jl === 'core' ? diffOf(v, d, 'J:' + tb.judgeKey, jl, row) : null);
          h += '<td class="ctv-fixed"' + rs(sP[i]) + (pc.attr || '') + '>' + pc.html + '</td>';
        } else h += '<td class="ctv-fixed"' + rs(sP[i]) + '>' + phaseChip(row.phase, ring) + '</td>';
      }
      if (seg && sG[i]) h += '<td class="ctv-fixed"' + rs(sG[i]) + '>' + (row.gi + 1) + '</td>';
      N.forEach(function (P, k) {
        if (!sN[k][i]) return;
        var f = diffOf(v, d, P.id, P.level, row), da = diffAttrs(f);
        h += '<td class="ctv-n' + (f ? ' ' + da.cls : '') + '" data-nom="' + esc(P.name) + '"' + rs(sN[k][i]) + da.attr + '>' +
          (f ? ReturnUI.diffCellHtml(f) : nomHtml(sess.cell(P, row))) + '</td>';
      });
      M.forEach(function (P) {
        /* 表内实测值（含下拉类型）只展示值，统一在编辑弹窗录入 */
        var c = sess.cell(P, row);
        var f = diffOf(v, d, P.id, P.level, row), da = diffAttrs(f), shown = f ? ReturnUI.diffCellHtml(f) : valueHtml(c);
        var short = v.edit && !c.muted && c.v != null ? checkInput(P, sess.input(P, row)).short : '';
        if (short) shown = '<span class="ctv-short" title="' + esc(short) + '">' + shown + '</span>';
        h += '<td class="ctv-m ' + da.cls + '" data-col="' + esc(P.name) + '"' + da.attr + '>' + shown + '</td>';
      });
      C.forEach(function (P, k) {
        if (!sC[k][i]) return;
        var f = diffOf(v, d, P.id, P.level, row), da = diffAttrs(f);
        h += '<td class="ctv-c ' + da.cls + '" data-col="' + esc(P.name) + '"' + rs(sC[k][i]) + da.attr + '>' +
          (f ? ReturnUI.diffCellHtml(f) : valueHtml(sess.cell(P, row))) + '</td>';
      });
      if (sJ[i]) {
        var jf = diffOf(v, d, 'J:' + tb.judgeKey, jl, row), ja = diffAttrs(jf);
        h += '<td class="ctv-j ctv-pin-j ' + ja.cls + '"' + rs(sJ[i]) + ja.attr + '>' + judgeInner(v, T, tb.judgeKey, tb.judge, row, jf) + '</td>';
      }
      var st = o.status ? o.status(T, row, rec)
        : impStatus(v, T, row, rec) || (hit ? statusTag('已退回', global.ReturnUI ? ReturnUI.warnIcon(rec.reason, rec) : '')
          : statusTag(sess.rowDone(row) ? '已完成' : '检测中'));
      h += '<td class="ctv-st ctv-pin-s">' + st + '</td>';
      h += '<td class="' + opCls(opCols - 1) + '">' + (o.ops ? o.ops(T, row) : editOps(v, T, row)) + '</td>' +
        (pOps && sP[i] ? '<td class="' + opCls(sOps ? 1 : 0) + ' ctv-op-p"' + rs(sP[i]) + '>' + o.phaseOps(T, row) + '</td>' : '') +
        (sOps && sS[i] ? '<td class="ctv-op ctv-op-s"' + rs(sS[i]) + '>' + o.sampleOps(T, row) + '</td>' : '') + '</tr>';
    });
    return h + '</tbody></table></div></div>';
  }

  function peers(v, row) {
    var T = row.table.test, lv = T.hasPhase ? 'core' : 'sample', k = v.sess.scopeOf(lv, row);
    return row.table.rows.filter(function (r) { return r !== row && v.sess.scopeOf(lv, r) === k; });
  }
  function editOps(v, T, row) {
    var a = attrs(v, T, row), n = peers(v, row).length;
    var tip = '复制到' + (T.hasPhase ? '同相' : '同样品') + '其它试样';
    return '<button type="button" class="op-btn" title="编辑" aria-label="编辑 ' + esc(row.specimen) + '" data-ctv-act="edit"' + a + '><i class="fa fa-pencil"></i></button>' +
      (n ? '<button type="button" class="op-btn" title="' + tip + '" aria-label="' + tip + '" data-ctv-act="copy"' + a + '><i class="fa fa-files-o"></i></button>' : '');
  }

  /* ── 试验项导航吸顶，并标出当前所在的试验项 ───────────── */
  var navHeld = '', navRaf = 0;
  function navLayout(root, nav) {
    var tabs = doc.getElementById('pageTabs');
    var top = tabs && global.getComputedStyle(tabs).position === 'sticky' ? tabs.offsetHeight : 0;
    root.style.setProperty('--nav-top', top + 'px');
    return (parseFloat(global.getComputedStyle(nav).top) || top) + nav.offsetHeight;
  }
  function markNav(nav, id) {
    Array.prototype.forEach.call(nav.querySelectorAll('.ctv-nav-i'), function (b) {
      var on = b.getAttribute('data-ctv') + '-g' + b.getAttribute('data-t') === id;
      b.classList.toggle('is-cur', on);
      if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
  }
  function syncNav() {
    navRaf = 0;
    Array.prototype.forEach.call(doc.querySelectorAll('.ctv-root'), function (root) {
      var nav = root.querySelector('.ctv-nav');
      if (!nav || !nav.offsetHeight) return;
      var off = navLayout(root, nav);
      var r = nav.getBoundingClientRect(), k = r.height / nav.offsetHeight || 1;
      var sc = doc.getElementById('pa-scroll') || doc.scrollingElement || doc.documentElement;
      var y0 = sc.id === 'pa-scroll' ? sc.getBoundingClientRect().top : 0;
      var stuck = sc.scrollTop > 0 && (r.bottom - y0) / k <= off + 1;
      nav.classList.toggle('is-stuck', stuck);
      var cur = '';
      if (navHeld && doc.getElementById(navHeld) && root.contains(doc.getElementById(navHeld))) { markNav(nav, navHeld); return; }
      if (stuck) {
        var groups = root.querySelectorAll('.ctv-group');
        Array.prototype.forEach.call(groups, function (g) { if (g.getBoundingClientRect().top <= r.bottom + 24 * k) cur = g.id; });
        /* 滚到底时最后几项顶不到导航下方，取最后一项 */
        if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2 && groups.length) cur = groups[groups.length - 1].id;
      }
      markNav(nav, cur);
    });
  }
  function navSoon() {
    if (navRaf || !global.requestAnimationFrame) return;
    navRaf = global.requestAnimationFrame(syncNav);
  }

  /* 右侧结论、状态、操作三列冻结，按实际列宽定位 */
  function pin(scope) {
    navSoon();
    Array.prototype.forEach.call((scope || doc).querySelectorAll('.ctv-root table.ctv-table'), function (t) {
      var os = t.querySelectorAll('th.ctv-op'), s = t.querySelector('th.ctv-pin-s');
      if (!os.length || !s || !os[0].offsetWidth) return;
      var ow = 0;
      for (var k = 0; k < os.length; k++) {
        if (k) t.style.setProperty('--off-o' + k, ow + 'px');
        ow += os[os.length - 1 - k].getBoundingClientRect().width;
      }
      t.style.setProperty('--off-s', ow + 'px');
      t.style.setProperty('--off-j', (ow + s.getBoundingClientRect().width) + 'px');
    });
  }
  function pinSoon() { setTimeout(function () { pin(); }, 0); }

  /* ── 就地刷新：保留正在输入的控件和横向滚动位置 ────────── */
  function shape(tbody) {
    return Array.prototype.map.call(tbody.rows, function (tr) {
      return Array.prototype.map.call(tr.cells, function (td) { return td.rowSpan; }).join(',');
    }).join(';');
  }
  function refresh(v) {
    var root = doc.querySelector('[data-ctv-root="' + v.id + '"]');
    if (!root) return;
    var tmp = doc.createElement('div');
    tmp.innerHTML = bodyHtml(v);
    var next = tmp.firstChild;
    if (tracked(v)) {
      /* 连带影响会增删提示条和单元格标记，整体替换并保留横向滚动 */
      var lefts = {};
      var keyOf = function (el) { return el.closest('.ctv-group').id + '|' + el.closest('.ctv-sub').getAttribute('data-sub'); };
      Array.prototype.forEach.call(root.querySelectorAll('.ctv-scroll'), function (el) { lefts[keyOf(el)] = el.scrollLeft; });
      hideTip();
      root.parentNode.replaceChild(next, root);
      pin(next);
      Array.prototype.forEach.call(next.querySelectorAll('.ctv-scroll'), function (el) { if (lefts[keyOf(el)]) el.scrollLeft = lefts[keyOf(el)]; });
      if (global.PrototypeAnnotation && PrototypeAnnotation.refresh) PrototypeAnnotation.refresh();
      return;
    }
    var a = root.querySelector('.ctv-nav'), b = next.querySelector('.ctv-nav');
    if (a && b) a.innerHTML = b.innerHTML;
    var act = doc.activeElement;
    Array.prototype.forEach.call(root.querySelectorAll('.ctv-group'), function (g, gi) {
      var ng = next.querySelectorAll('.ctv-group')[gi];
      g.querySelector('[data-ctv-meta]').innerHTML = ng.querySelector('[data-ctv-meta]').innerHTML;
      var lives = g.querySelectorAll('[data-ctv-live]'), nl = ng.querySelectorAll('[data-ctv-live]');
      Array.prototype.forEach.call(lives, function (el, i) {
        if (nl[i] && !(act && el.contains(act) && act.tagName === 'INPUT')) el.innerHTML = nl[i].innerHTML;
      });
      var bodies = g.querySelectorAll('tbody'), nb = ng.querySelectorAll('tbody');
      Array.prototype.forEach.call(bodies, function (body, bi) {
        var nbody = nb[bi], t = body.parentNode, nt = nbody.parentNode;
        /* 适用的标称值列变了，表头跟着换 */
        if (t.getAttribute('data-noms') !== nt.getAttribute('data-noms')) {
          if (tipIcon && t.contains(tipIcon)) hideTip();
          t.setAttribute('data-noms', nt.getAttribute('data-noms'));
          t.tHead.innerHTML = nt.tHead.innerHTML;
          body.innerHTML = nbody.innerHTML;
          return;
        }
        if (shape(body) !== shape(nbody)) { body.innerHTML = nbody.innerHTML; return; }
        Array.prototype.forEach.call(body.rows, function (tr, ri) {
          var ntr = nbody.rows[ri];
          Array.prototype.forEach.call(tr.cells, function (td, ci) {
            var ntd = ntr.cells[ci];
            if (td.classList.contains('ctv-op') || td.classList.contains('ctv-fixed')) return;
            if (act && td.contains(act) && act.tagName === 'INPUT') return;
            if (td.innerHTML !== ntd.innerHTML) td.innerHTML = ntd.innerHTML;
          });
        });
      });
    });
    pin(root);
  }
  function commit(v) {
    if (imp()) imp().invalidate(v.sess);
    v.sess.save();
    refresh(v);
    if (v.o.onChange) v.o.onChange(v);
  }

  /* ── 弹窗 ─────────────────────────────────────────────── */
  var modal = null;
  function closeModal() {
    if (!modal) return;
    var back = modal.back;
    hideTip();
    modal.el.remove();
    modal = null;
    if (back && doc.contains(back)) back.focus();
  }
  function openModal(title, body, foot, onOk) {
    var back = doc.activeElement;
    closeModal();
    hideTip();
    var el = doc.createElement('div');
    el.className = 'ctv-mask';
    el.innerHTML = '<div class="ctv-dlg" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="ctv-dlg-h"><h3>' + esc(title) + '</h3><button type="button" data-ctv-close aria-label="关闭"><i class="fa fa-times"></i></button></div>' +
      '<div class="ctv-dlg-b">' + body + '</div><div class="ctv-dlg-f">' + foot + '</div></div>';
    doc.body.appendChild(el);
    modal = { el: el, back: back };
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.closest('[data-ctv-close]')) { closeModal(); return; }
      if (e.target.closest('[data-ctv-ok]') && onOk && onOk(el) !== false) closeModal();
    });
    var first = el.querySelector('.ctv-dlg-b input, .ctv-dlg-b select, .ctv-dlg-b textarea') || el.querySelector('.ctv-dlg-f button');
    if (first) first.focus();
    return el;
  }
  /* ── 判定规则弹窗 ─────────────────────────────────────── */
  function okTone(ok) { return ok === true ? 'pass' : ok === false ? 'fail' : ok === 'skip' ? 'skip' : 'wait'; }
  function okTag(ok) {
    var m = { pass: ['check-circle', '满足'], fail: ['times-circle', '不满足'], skip: ['minus-circle', '不适用'], wait: ['clock-o', '待判定'] }[okTone(ok)];
    return '<span class="ctv-ok is-' + okTone(ok) + '"><i class="fa fa-' + m[0] + '"></i> ' + m[1] + '</span>';
  }
  function conclPill(val) { return '<span class="ctv-pill is-' + tone(val) + '">' + esc(val || '待判定') + '</span>'; }
  function fxOf(v, P) {
    if (!P || (P.kind !== 'computed' && P.kind !== 'nominal')) return '';
    return v.sess.calcInfo(P) ? calcIcon(v, P.test, P) : '';
  }
  function levelText(e) {
    if (e.level === 'core') return '每个相别各出一个结论';
    return e.levelName === '线芯' ? '整缆检测，每个样品出一个结论' : '每个样品出一个结论';
  }
  function paramCell(v, x) {
    var L = x.left;
    return '<div class="ctv-rl-p"><b>' + esc(x.lexpr || L.name) + '</b>' + (L.symbol ? '<span class="ctv-rl-sym">' + esc(L.symbol) + '</span>' : '') + fxOf(v, L.P) +
      (KIND_NAME[L.kind] ? '<span class="ctv-kind">' + KIND_NAME[L.kind] + '</span>' : '') + '</div>';
  }
  function needCell(v, x) {
    var R = x.right || {}, src = x.expr || (R.kind !== 'const' ? R.name : '');
    var top = x.need ? '<b>' + esc(withUnit(x.need, x.unit)) + '</b>'
      : x.na ? '<span class="ctv-muted">当前条件下无对应限值</span>'
      : '<span class="ctv-muted">' + esc(x.ranged ? '在范围内' : x.op || '—') + '</span>';
    return '<div class="ctv-rl-need">' + top + '</div>' + (src ? '<div class="ctv-rl-src">' + esc(src) + fxOf(v, R.P) +
      (x.calc ? '<span class="ctv-rl-calc">' + esc(x.calc + (x.expr && x.need ? ' = ' + x.need.slice(x.op.length).trim() : '')) + '</span>' : '') + '</div>' : '');
  }
  function actualCell(x) {
    if (x.actual === '' || x.actual == null) return '<span class="ctv-muted">—</span>';
    return '<b class="ctv-rl-act is-' + okTone(x.ok) + '">' + esc(withUnit(x.actual, x.unit)) + '</b>' +
      (x.gap ? '<div class="ctv-rl-gap">' + esc(withUnit(x.gap, x.unit)) + '</div>' : '');
  }
  function itemRows(v, items, lead) {
    var out = '', i = 0;
    while (i < items.length) {
      var x = items[i], grp = [x];
      while (x.multi && items[i + grp.length] && items[i + grp.length].multi && items[i + grp.length].left.name === x.left.name) grp.push(items[i + grp.length]);
      var same = grp.every(function (g) { return g.need === x.need && g.calc === x.calc; });
      grp.forEach(function (g, k) {
        var span = ' rowspan="' + grp.length + '"';
        out += '<tr class="is-' + okTone(g.ok) + '">' + (i === 0 && k === 0 ? lead : '') +
          (k === 0 ? '<td class="ctv-rl-c1"' + span + '>' + (x.link ? '<span class="ctv-rl-join">' + x.link + '</span>' : '') + paramCell(v, x) + '</td>' : '') +
          (k === 0 && same ? '<td' + span + '>' + needCell(v, x) + '</td>' : same ? '' : '<td>' + needCell(v, g) + '</td>') +
          '<td>' + (g.multi ? '<span class="ctv-rl-where">' + esc(whereOf(g)) + '</span>' : '') + actualCell(g) + '</td><td class="ctv-rl-ok">' + okTag(g.ok) + '</td></tr>';
      });
      i += grp.length;
    }
    return out;
  }
  function whenText(b) { return b.other ? '其他情况' : '当 ' + b.when + ' 时'; }
  function otherBranch(b) {
    return '<li><span class="ctv-rl-when">' + esc(whenText(b)) + '</span><span>' + b.items.map(function (x, i) {
      var src = x.expr || (x.right.kind !== 'const' ? x.right.name : x.need.slice(x.op.length).trim());
      return (i ? ' ' + (x.link || '且') + ' ' : '') + esc(x.lexpr || x.left.name) + ' ' + (x.ranged ? '在 ' + esc(src) + ' 范围内' : esc(x.op) + ' ' + esc(src));
    }).join('') + '</span></li>';
  }
  function condBody(v, c) {
    var no = function (n) { return '<td class="ctv-rl-no" rowspan="' + n + '"><span class="is-' + okTone(c.ok) + '">' + c.no + '</span></td>'; };
    if (c.type !== 'branch') return '<tbody data-cond="' + c.no + '">' + itemRows(v, c.items, no(c.items.length)) + '</tbody>';
    var hit = c.branches.filter(function (b) { return b.hit; }), rest = c.branches.filter(function (b) { return !b.hit; });
    var n = c.items.length + Math.max(1, hit.length) + (hit.length && rest.length ? 1 : 0);
    var h = '<tbody data-cond="' + c.no + '" class="is-branch">';
    if (!hit.length) {
      return h + '<tr>' + no(1) + '<td colspan="3"><div class="ctv-rl-case">' + (c.ok === 'skip' ? '当前数据不在以下任何适用情形内，本条件不参与判定' : '适用情形所需的数据尚未录入') +
        (rest[0] && rest[0].now ? '<em>当前 ' + esc(rest[0].now) + '</em>' : '') + '</div><ul class="ctv-rl-other">' + rest.map(otherBranch).join('') + '</ul></td>' +
        '<td class="ctv-rl-ok">' + okTag(c.ok) + '</td></tr></tbody>';
    }
    hit.forEach(function (b, i) {
      h += '<tr class="ctv-rl-caserow">' + (i ? '' : no(n)) + '<td colspan="4"><div class="ctv-rl-case"><i class="fa fa-code-fork"></i> 适用情形：<b>' + esc(whenText(b)) + '</b>' +
        (b.now ? '<em>当前 ' + esc(b.now) + '</em>' : '') + '</div></td></tr>' + itemRows(v, b.items, '');
    });
    if (rest.length) h += '<tr><td colspan="4"><details class="ctv-rl-more"><summary>其他 ' + rest.length + ' 种情形（当前不适用）</summary><ul class="ctv-rl-other">' + rest.map(otherBranch).join('') + '</ul></details></td></tr>';
    return h + '</tbody>';
  }
  function basisHtml(b) {
    var m = /^([A-Za-z][A-Za-z\/]*\s*[\d.]+(?:\s*[-—–]\s*\d{4})?)\s*(.*)$/.exec(b.std.trim());
    return '<li><b>' + esc(m ? m[1] : b.std) + '</b><span>' + esc(m ? m[2] : '') + '</span>' +
      (b.clause ? '<em>条款 ' + esc(b.clause.replace(/\s*[,，]\s*/g, '、')) + '</em>' : '') + '</li>';
  }
  function ruleSummary(e) {
    if (e.manual) return '由检测员人工给出结论';
    var live = e.conds.filter(function (c) { return c.ok !== 'skip'; });
    var n = function (ok) { return live.filter(function (c) { return c.ok === ok; }).length; };
    if (!live.length) return '当前数据没有适用的判定条件';
    if (live.length === 1) return live[0].ok === true ? '判定条件满足' : live[0].ok === false ? '判定条件不满足' : '判定条件待判定';
    var bits = ['共 ' + live.length + ' 个条件'];
    if (n(true)) bits.push(n(true) === live.length ? '全部满足' : n(true) + ' 个满足');
    if (n(false)) bits.push(n(false) + ' 个不满足');
    if (n(null)) bits.push(n(null) + ' 个待判定');
    return bits.join('，');
  }
  function ruleBody(v, T, jk, scopes, cur) {
    var sess = v.sess, row = scopes[cur], e = sess.explain(T, jk, row);
    var facts = [['判定方式', e.method, e.manual ? '检测员给出结论' : '系统按规则自动判定'], ['判定层级', e.levelName, levelText(e)]];
    if (!e.manual) facts.push(['判定路径', e.path, e.count ? '统计条数后与阈值比较' : '逐条比对参数与限值']);
    else facts.push(['结论形式', e.paramType || '下拉选项', e.paramType === '文本' ? '自由填写' : '从可选项中选择']);
    var h = '<div class="ctv-rl-top is-' + tone(e.value) + '"><div class="ctv-rl-res"><span>' + esc(scopeName(sess, e.level, row)) + ' 当前' + esc(e.param) + '</span>' +
      '<strong>' + esc(e.value || '待判定') + '</strong><small>' + esc(ruleSummary(e)) + '</small></div><dl class="ctv-rl-facts">' +
      facts.map(function (f) { return '<div><dt>' + f[0] + '</dt><dd>' + esc(f[1]) + (f[2] ? '<small>' + esc(f[2]) + '</small>' : '') + '</dd></div>'; }).join('') + '</dl></div>';
    if (scopes.length > 1) {
      h += '<div class="ctv-rl-scopes" role="tablist" aria-label="切换判定对象">' + scopes.map(function (r, i) {
        var val = sess.judge(T, jk, r).value;
        return '<button type="button" role="tab" aria-selected="' + (i === cur) + '" data-scope="' + i + '" class="' + (i === cur ? 'is-on' : '') + '"><i class="is-' + tone(val) + '"></i>' +
          esc(scopeName(sess, e.level, r)) + '<span>' + esc(val || '待判定') + '</span></button>';
      }).join('') + '</div>';
    }
    if (e.manual) {
      h += '<h5>判定说明</h5><div class="ctv-rl-manual"><p>本项由检测员根据试验情况人工给出' + esc(e.param) + '，系统不做自动比对。判为不合格时须填写不合格原因。</p>' +
        (e.paramType !== '文本' && e.options.length ? '<div><span>可选结论</span>' + e.options.map(conclPill).join('') + '</div>' : '') +
        (tone(e.value) === 'fail' ? '<div><span>不合格原因</span><b>' + esc(e.why || '未填写') + '</b></div>' : '') + '</div>';
    } else {
      h += '<h5>判定条件' + (e.conds.some(function (c) { return c.ok === 'skip'; }) ? '<small>不适用的条件不计入</small>' : '') + '</h5>' +
        '<div class="ctv-rl-wrap"><table class="ctv-rl"><colgroup><col style="width:44px"><col style="width:30%"><col><col style="width:21%"><col style="width:92px"></colgroup>' +
        '<thead><tr><th>#</th><th>判定参数</th><th>要求</th><th>当前值</th><th>结果</th></tr></thead>' +
        e.conds.map(function (c) { return condBody(v, c); }).join('') + '</table></div>';
      h += '<h5>结论规则' + (e.concls.length > 2 ? '<small>按顺序匹配，取第一条命中的结论</small>' : '') + '</h5><ol class="ctv-rl-concls">' + e.concls.map(function (c) {
        return '<li class="' + (c.hit ? 'is-hit is-' + tone(c.value) : '') + '"><span>' + esc(logicText(c.logic, e)) + '</span><i class="fa fa-long-arrow-right"></i>' + conclPill(c.value) +
          (c.hit ? '<em><i class="fa fa-check"></i> 当前命中</em>' : '') + '</li>';
      }).join('') + '</ol>';
    }
    if (e.req || e.basis.length) {
      h += '<h5>标准要求与依据</h5><div class="ctv-rl-std">' + (e.req ? '<p>' + esc(e.req) + '</p>' : '') +
        (e.basis.length ? '<ul>' + e.basis.map(basisHtml).join('') + '</ul>' : '') + '</div>';
    }
    return h;
  }
  function openRule(v, T, jk) {
    var sess = v.sess, j = T.cfg.judges[jk];
    if (!sess.configured(j)) return;
    var tb = T.tables.filter(function (t) { return t.judgeKey === jk; })[0] || T.tables[0];
    var lv = sess.judgeLevel(T, j), seen = {}, scopes = tb.rows.filter(function (r) {
      var k = sess.scopeOf(lv, r);
      if (seen[k]) return false;
      return (seen[k] = true);
    });
    /* 默认展示第一个不合格的对象 */
    var cur = 0;
    scopes.some(function (r, i) { if (tone(sess.judge(T, jk, r).value) === 'fail') { cur = i; return true; } return false; });
    var name = jk === '__self__' ? T.name : T.name + ' / ' + jk;
    var el = openModal('判定规则 · ' + name, ruleBody(v, T, jk, scopes, cur),
      '<a class="ctv-link ctv-rl-cfg" href="' + esc(configHref(sess)) + '" target="_blank" rel="noopener"><i class="fa fa-cog"></i> 前往样品数据查看配置</a>' +
      '<button type="button" class="ctv-btn is-main" data-ctv-close>关闭</button>');
    el.querySelector('.ctv-dlg').classList.add('is-rule');
    el.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-scope]');
      if (!b) return;
      hideTip();
      cur = Number(b.getAttribute('data-scope'));
      el.querySelector('.ctv-dlg-b').innerHTML = ruleBody(v, T, jk, scopes, cur);
      el.querySelector('[data-scope="' + cur + '"]').focus();
    });
  }
  /** 人工判定为不合格时必须填写原因 */
  function openReason(v, T, jk, row, value) {
    var sess = v.sess, j = T.cfg.judges[jk], r = sess.judge(T, jk, row);
    var body = '<div class="ctv-rule-meta"><span>试验项：<b>' + esc(T.name + (jk === '__self__' ? '' : ' / ' + jk)) + '</b></span>' +
      '<span>判定对象：<b>' + esc(scopeName(sess, sess.judgeLevel(T, j), row)) + '</b></span><span>' + esc(j.param || '结论') + '：' + conclPill(value) + '</span></div>' +
      '<label class="ctv-f ctv-reason"><span><i class="ctv-star">*</i>不合格原因</span><textarea class="ctv-in" maxlength="200" rows="4" placeholder="请填写判定为' + esc(value) + '的原因，审核时可悬停查看">' +
      esc(r.value === value ? r.why : '') + '</textarea><small class="ctv-f-err"></small></label>';
    var el = openModal('填写不合格原因', body,
      '<button type="button" class="ctv-btn" data-ctv-close>取消</button><button type="button" class="ctv-btn is-main" data-ctv-ok>确定</button>',
      function (m) {
        var ta = m.querySelector('textarea'), why = ta.value.trim();
        if (!why) { m.querySelector('.ctv-f-err').textContent = '请填写不合格原因'; ta.focus(); return false; }
        sess.setManual(T, jk, row, value, why);
        commit(v);
      });
    el.querySelector('.ctv-dlg').classList.add('is-narrow');
    el.querySelector('textarea').addEventListener('input', function () { el.querySelector('.ctv-f-err').textContent = ''; });
  }
  /* fill：快捷演示预填的值，影响预览从初始值算起 */
  function openEdit(v, T, row, fill) {
    var sess = v.sess, tb = row.table, M = visible(tb.measured);
    function draft(el) {
      return Array.prototype.map.call(el.querySelectorAll('[data-f]'), function (x) {
        var P = tb.measured[Number(x.getAttribute('data-f'))];
        return { P: P, row: row, el: x, chk: checkInput(P, x.value), value: checkInput(P, x.value).value };
      });
    }
    function preview(el) {
      var list = draft(el);
      sess.withInputs(list, function () {
        list.forEach(function (x) {
          var c = sess.cell(x.P, row), box = x.el.closest('.ctv-f');
          box.classList.toggle('is-off', !!c.muted);
          box.querySelector('.ctv-f-err').textContent = c.muted ? '' : (x.chk.err || x.chk.short || '');
        });
        var C = visible(tb.computed);
        if (tipIcon && el.contains(tipIcon)) hideTip();
        el.querySelector('.ctv-prev').innerHTML = C.map(function (P) {
          return '<div><span>' + esc(plainLabel(P)) + calcIcon(v, T, P) + '</span><b>' + valueHtml(sess.cell(P, row)) + '</b></div>';
        }).join('') + '<div><span>' + esc(judgeCol(tb)) + '</span><b>' + conclHtml(v, T, tb.judgeKey, row, true) + '</b></div>';
      });
      if (side) el.querySelector('[data-imp-slot]').innerHTML = previewHtml(v, T, list, !!fill);
    }
    var side = !!(imp() && imp().downstream(sess, T).length);
    var body = '<div class="ctv-rule-meta"><span>样品编号：<b>' + esc(row.sampleNo) + '</b></span><span>试样编号：<b>' + esc(row.specimen) + '</b></span>' +
      (row.phase ? '<span>相别：' + phaseChip(row.phase) + '</span>' : '') + '</div>' +
      '<h5>实测值</h5><div class="ctv-form">' + (M.length ? M.map(function (P) {
        return '<label class="ctv-f"><span>' + (P.cfg.required !== false ? '<i class="ctv-star">*</i>' : '') + esc(plainLabel(P)) +
          (P.times > 1 ? '<small>（' + P.times + ' 次，用 | 分隔）</small>' : '') + '</span>' +
          inputHtml(P, fill && fill.P === P ? fill.value : sess.input(P, row), 'data-f="' + tb.measured.indexOf(P) + '"') + '<small class="ctv-f-err"></small></label>';
      }).join('') : '<span class="ctv-muted">无可录入的实测值</span>') + '</div><h5>计算与判定</h5><div class="ctv-prev"></div>';
    if (side) body = '<div class="ctv-split"><div>' + body + '</div><div class="ctv-split-r" data-imp-slot aria-live="polite"></div></div>';
    var el = openModal('编辑 · ' + T.name + (tb.sub ? ' / ' + tb.sub : ''), body,
      '<button type="button" class="ctv-btn" data-ctv-close>取消</button><button type="button" class="ctv-btn is-main" data-ctv-ok>保存</button>',
      function (m) {
        var list = draft(m).filter(function (x) { return !x.el.closest('.ctv-f').classList.contains('is-off'); });
        var bad = list.filter(function (x) { return x.chk.err; })[0];
        if (bad) { bad.el.focus(); return false; }
        var pv = beforeEdit(v, list, !!fill);
        list.forEach(function (x) { if (x.value !== String(sess.input(x.P, row))) sess.setInput(x.P, row, x.value); });
        afterEdit(v, pv);
      });
    el.addEventListener('input', function () { preview(el); });
    el.addEventListener('change', function () { preview(el); });
    if (side) el.querySelector('.ctv-dlg').classList.add('is-wide');
    preview(el);
    if (fill) {
      var box = el.querySelector('[data-f="' + tb.measured.indexOf(fill.P) + '"]');
      if (box) { box.focus(); box.classList.add('is-fill'); }
    }
  }
  function openCopy(v, T, row) {
    var list = peers(v, row);
    openModal('复制实测值', '<p>将试样 <b>' + esc(row.specimen) + '</b> 的实测值复制到' + (T.hasPhase ? '同相' : '同样品') + '其它 ' + list.length +
      ' 个试样（' + esc(list.map(function (r) { return r.specimen; }).join('、')) + '），原有数据会被覆盖。</p>',
    '<button type="button" class="ctv-btn" data-ctv-close>取消</button><button type="button" class="ctv-btn is-main" data-ctv-ok>确认复制</button>',
    function () {
      var todo = [];
      visible(row.table.measured).forEach(function (P) {
        var val = v.sess.input(P, row);
        list.forEach(function (r) { todo.push({ P: P, row: r, value: val }); });
      });
      var pv = beforeEdit(v, todo);
      todo.forEach(function (x) { v.sess.setInput(x.P, x.row, x.value); });
      afterEdit(v, pv);
    });
  }

  var toastTimer = 0;
  function toast(msg) {
    var old = doc.querySelector('.ctv-toast');
    if (old) old.remove();
    var el = doc.createElement('div');
    el.className = 'ctv-toast';
    el.setAttribute('role', 'status');
    el.innerHTML = '<i class="fa fa-check-circle"></i> ' + esc(msg);
    doc.body.appendChild(el);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.remove(); }, 3000);
  }
  function nowText() {
    var d = new Date();
    function p(n) { return n < 10 ? '0' + n : String(n); }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function openSync(v) {
    var sess = v.sess, plan = sess.syncPlan(), cells = 0, changes = [];
    plan.forEach(function (g) { cells += g.cells; changes = changes.concat(g.changes); });
    function names(list) { return esc(list.map(function (P) { return P.name; }).join('、')); }
    var body = '<p>从数采系统拉取该样品的试验数据。各试验项「采集配置」中开启「是否覆盖LIMS参数」的实测值会被回传数据覆盖，其余参数保留当前值；同步后计算值和结论自动重算。</p>' +
      '<div class="ctv-rule-meta ctv-sync-meta"><span>样品：<b>' + esc(sess.mark || sess.name) + '</b></span><span>最近同步：<b>' + esc(sess.syncedAt || '尚未同步') + '</b></span></div>' +
      '<table class="ctv-table ctv-sync"><thead><tr><th>试验项</th><th>同步参数</th><th>保留当前值</th><th>待更新</th></tr></thead><tbody>' +
      plan.map(function (g) {
        var keep = g.kept.concat(g.missing);
        return '<tr><td>' + esc(g.T.name) + '</td><td title="' + names(g.synced) + '">' + g.synced.length + ' 项</td>' +
          '<td' + (keep.length ? ' title="' + names(keep) + '"' : '') + '>' + (keep.length ? keep.length + ' 项' : '<span class="ctv-muted">—</span>') + '</td>' +
          '<td>' + (g.changes.length ? '<b class="ctv-sync-n">' + g.changes.length + ' 处</b>' : '<span class="ctv-muted">' + (g.cells ? '已一致' : '—') + '</span>') + '</td></tr>';
      }).join('') + '</tbody></table>';
    if (!cells) body += '<p class="ctv-sync-note">没有可同步的实测值，请检查各试验项的采集配置。</p>';
    else if (!changes.length) body += '<p class="ctv-sync-note">当前 ' + cells + ' 处实测值与数采系统回传数据一致。</p>';
    else {
      body += '<h5>待更新 ' + changes.length + ' 处</h5><table class="ctv-table ctv-sync"><thead><tr><th>试验项</th><th>试样编号</th><th>参数</th><th>当前值</th><th>同步后</th></tr></thead><tbody>' +
        changes.slice(0, 50).map(function (x) {
          return '<tr><td>' + esc(x.g.T.name) + '</td><td>' + esc(x.row.specimen) + '</td><td>' + esc(plainLabel(x.P)) + '</td>' +
            '<td class="ctv-sync-old">' + esc(x.before || '—') + '</td><td><b>' + esc(x.value) + '</b></td></tr>';
        }).join('') + '</tbody></table>' +
        (changes.length > 50 ? '<p class="ctv-sync-note">仅列出前 50 处，确认后全部更新。</p>' : '');
    }
    if (!cells) { openModal('同步试验数据', body, '<button type="button" class="ctv-btn is-main" data-ctv-close>关闭</button>'); return; }
    openModal('同步试验数据', body,
      '<button type="button" class="ctv-btn" data-ctv-close>取消</button><button type="button" class="ctv-btn is-main" data-ctv-ok>确认同步</button>',
      function () {
        var pv = beforeEdit(v, changes);
        if (pv && pv.tracked) imp().log(sess, pv, nowText().slice(0, 16));
        sess.applySync(plan, nowText());
        commit(v);
        var b = doc.querySelector('[data-ctv-act="sync"][data-ctv="' + v.id + '"]');
        if (b) b.title = '同步数采系统回传的试验数据（最近同步：' + sess.syncedAt + '）';
        toast(changes.length ? '同步成功，已更新 ' + changes.length + ' 处实测值' : '同步成功，' + cells + ' 处实测值已是最新');
      });
  }

  /* ── 计算列 / 公式型标称值列头悬停说明 ─────────────────── */
  var tipEl = null, tipIcon = null, tipAt = null;
  function calcTipHtml(P, d) {
    function line(k, val) { return val ? '<span class="ctv-tip-k">' + k + '</span><span>' + esc(val) + '</span>' : ''; }
    var h = '<div class="ctv-tip-t">' + esc(plainLabel(P)) + '<em>' + (d.type === 'stat' ? '汇总统计' : '计算公式') + '</em></div>';
    if (d.type === 'stat') {
      h += '<div class="ctv-tip-f">汇总方式：' + esc(d.kind) + '</div><div class="ctv-tip-g">' +
        line('数据源', d.sources.join('、') || '未选择数据源');
    } else {
      h += '<div class="ctv-tip-f">' + esc(d.formula || '未配置公式') + '</div>' +
        (d.err && d.formula ? '<div class="ctv-tip-e">' + esc(d.err) + '</div>' : '') + '<div class="ctv-tip-g">' +
        d.vars.map(function (x) { return x[0] && x[0] !== x[1] ? line(esc(x[0]), x[1]) : ''; }).join('') +
        line('公式来源', d.source) + line('计算方式', d.perMeasure ? '按每次测量分别计算' : '');
    }
    return h + line('绑定层级', d.bind) + line('修约', d.round) + '</div>';
  }
  function hideTip() { if (tipEl) tipEl.hidden = true; tipIcon = null; }
  function placeTip() {
    var r = tipIcon.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    var x = r.left + r.width / 2, y1 = r.top, y2 = r.bottom, vw = global.innerWidth;
    /* 批注画布带缩放，fixed 定位以画布为原点，需换算回画布坐标 */
    var cv = tipEl.parentNode && tipEl.parentNode.id === 'pa-canvas' ? tipEl.parentNode : null;
    if (cv && cv.offsetWidth) {
      var b = cv.getBoundingClientRect(), k = b.width / cv.offsetWidth || 1;
      x = (x - b.left) / k; y1 = (y1 - b.top) / k; y2 = (y2 - b.top) / k; vw = cv.offsetWidth;
    }
    var left = Math.max(8, Math.min(vw - w - 8, x - w / 2));
    var top = y1 - h - 8;
    if (top < 8) top = y2 + 8;
    tipEl.style.left = Math.round(left) + 'px';
    tipEl.style.top = Math.round(top) + 'px';
  }
  /* 键盘聚焦会带着页面滚动，说明跟着图标走；鼠标移开后收起 */
  function followTip() {
    if (!tipIcon) return;
    var under = tipAt && doc.elementFromPoint(tipAt[0], tipAt[1]);
    if (doc.contains(tipIcon) && (tipAt ? under && tipIcon.contains(under) : doc.activeElement === tipIcon)) placeTip();
    else hideTip();
  }
  function showTip(icon) {
    var c = ctxOf(icon);
    if (!c) return;
    var html = '';
    if (icon.hasAttribute('data-ctv-why')) {
      html = icon.getAttribute('data-html');
      if (!html) {
        var e = c.v.sess.explain(c.T, icon.getAttribute('data-ctv-why'), c.row);
        if (e) html = whyTipHtml(e) + (icon.hasAttribute('data-ctv-act') ? '<div class="ctv-why-f">点击修改原因</div>' : '');
      }
    } else if (icon.hasAttribute('data-ctv-src')) {
      var src = srcOf(icon);
      if (src) html = srcTipHtml(src);
    } else {
      var P = c.T.params[Number(icon.getAttribute('data-ctv-tip'))], info = P && c.v.sess.calcInfo(P);
      if (info) html = calcTipHtml(P, info);
    }
    if (!html) return;
    if (!tipEl) {
      tipEl = doc.createElement('div');
      tipEl.className = 'ctv-tip';
      tipEl.setAttribute('role', 'tooltip');
      (doc.getElementById('pa-canvas') || doc.body).appendChild(tipEl);
    }
    tipEl.classList.toggle('is-why', icon.hasAttribute('data-ctv-why'));
    tipEl.innerHTML = html;
    tipEl.hidden = false;
    tipIcon = icon;
    placeTip();
  }
  function tipOf(e) { return e.target && e.target.closest ? e.target.closest('[data-ctv-tip],[data-ctv-src],[data-ctv-why]') : null; }

  /* ── 事件 ─────────────────────────────────────────────── */
  function ctxOf(el) {
    var v = registry[el.getAttribute('data-ctv')];
    if (!v) return null;
    var T = v.sess.tests[Number(el.getAttribute('data-t'))];
    return { v: v, T: T, row: el.hasAttribute('data-r') ? T.rows[Number(el.getAttribute('data-r'))] : null };
  }
  function jump(v, T, smooth, target) {
    var el = doc.getElementById(v.id + '-g' + T.index);
    if (!el) return;
    var nav = el.parentNode.querySelector('.ctv-nav'), off = 40;
    if (nav) {
      off = navLayout(el.parentNode, nav);
      markNav(nav, el.id);
      /* 点选的试验项保持高亮，直到用户自己滚动 */
      navHeld = el.id;
    }
    if (target) el = target;
    else if (el.querySelector('[data-imp-strip].is-box')) el = el.querySelector('[data-imp-strip].is-box').parentNode;
    /* 停在吸顶导航下方；批注画布有缩放，按比例换算 */
    var sc = doc.getElementById('pa-scroll'), box = sc ? sc.getBoundingClientRect() : { top: 0 };
    var k = sc && sc.offsetWidth ? box.width / sc.offsetWidth : 1;
    var y = (sc ? sc.scrollTop : global.pageYOffset) + (el.getBoundingClientRect().top - box.top) / k - off - 8;
    (sc || global).scrollTo({ top: Math.max(0, y), behavior: smooth ? 'smooth' : 'auto' });
  }
  var bound = false;
  function bind() {
    if (bound) return;
    bound = true;
    pinSoon();
    global.addEventListener('load', pinSoon);
    global.addEventListener('resize', pinSoon);
    doc.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('.pa-toggle, .pa-stage-btn, [data-ratio]')) setTimeout(pin, 300); });
    doc.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-ctv-flow]')) flow('go');
      var b = e.target.closest && e.target.closest('[data-ctv-act]');
      if (!b) return;
      var c = ctxOf(b), act = b.getAttribute('data-ctv-act');
      if (!c) return;
      if (act === 'sync') openSync(c.v);
      else if (act === 'jump') jump(c.v, c.T, true);
      else if (act === 'rule') openRule(c.v, c.T, b.getAttribute('data-j'));
      else if (act === 'why') { var jk = b.getAttribute('data-ctv-why'); openReason(c.v, c.T, jk, c.row, c.v.sess.judge(c.T, jk, c.row).value); }
      else if (act === 'edit') openEdit(c.v, c.T, c.row);
      else if (act === 'copy') openCopy(c.v, c.T, c.row);
      else if (act === 'locate') locate(c.v, c.T, c.row);
      else if (act === 'goto') gotoCell(c.v, b.getAttribute('data-to'));
      else if (act === 'src') { var f = srcOf(b); if (f) gotoCell(c.v, cellRef(f.src.P.test, f.src)); }
      else if (act === 'implog') openLog(c.v, c.T);
      else if (act === 'records') c.v.o.onRecords(c.T);
      else if (act === 'regen') {
        var x = imp().of(c.v.sess, c.T);
        imp().regenerate(c.v.sess, c.T, nowText());
        commit(c.v);
        toast('已重新生成「' + x.record.name + '」');
      } else if (act === 'demo') {
        var t = imp().demoTarget(c.v.sess);
        openEdit(c.v, t.T, t.row, { P: t.P, value: engine().IMPACT_DEMO[b.getAttribute('data-k')] });
      } else if (act === 'demoreset') { imp().resetDemo(c.v.sess); commit(c.v); toast('演示数据已重置'); }
    });
    ['mouseover', 'focusin', 'click'].forEach(function (ev) {
      doc.addEventListener(ev, function (e) {
        var i = tipOf(e);
        if (i) { tipAt = ev === 'focusin' ? null : [e.clientX, e.clientY]; showTip(i); } else if (ev === 'click') hideTip();
      });
    });
    ['mouseout', 'focusout'].forEach(function (ev) {
      doc.addEventListener(ev, function (e) { var i = tipOf(e); if (i && !(e.relatedTarget && i.contains(e.relatedTarget))) hideTip(); });
    });
    doc.addEventListener('scroll', followTip, true);
    doc.addEventListener('scroll', navSoon, true);
    ['wheel', 'touchmove', 'keydown', 'mousedown'].forEach(function (ev) {
      doc.addEventListener(ev, function (e) {
        if (e.target.closest && e.target.closest('.ctv-nav')) return;
        navHeld = '';
      }, { capture: true, passive: true });
    });
    doc.addEventListener('change', function (e) {
      var el = e.target;
      if (!el.hasAttribute) return;
      if (el.hasAttribute('data-ctv-imp')) {
        var m = ctxOf(el), key = el.getAttribute('data-ctv-imp'), patch = {};
        patch[key] = key === 'manual' ? !!el.value : el.value;
        if (key === 'manual') { m.v.sess.manual = {}; m.v.sess.reasons = {}; }
        imp().configure(m.v.sess, patch);
        commit(m.v);
        var down = imp().demoDown(m.v.sess);
        flash(doc.querySelector('[data-ctv-root="' + m.v.id + '"] [data-fx="' + key + '"]'));
        if (down) toast(key === 'manual' ? '「' + down.sub + '」已切换为' + (patch.manual ? '人工判定' : '系统判定') : '「' + shortName(down.test) + '」原状态已切换为' + patch.prior);
        return;
      }
      if (el.hasAttribute('data-ctv-judge')) {
        var k = ctxOf(el), jk = el.getAttribute('data-ctv-judge'), val = el.value.trim();
        var prev = k.v.sess.judge(k.T, jk, k.row);
        if (tone(val) === 'fail') {
          /* 原因确认前先退回原结论，取消即保持不变 */
          el.value = prev.value;
          openReason(k.v, k.T, jk, k.row, val);
          return;
        }
        k.v.sess.setManual(k.T, jk, k.row, val);
        commit(k.v);
      }
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') hideTip();
      if (e.key === 'Escape' && modal) { closeModal(); return; }
      if (e.key === 'Enter' && e.target.matches && e.target.matches('input[data-ctv-judge]')) e.target.blur();
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-ctv-src], [data-ctv-act="why"]')) { e.preventDefault(); e.target.click(); }
    });
  }

  /* ── 试验检测页适配 ───────────────────────────────────── */
  function detectSamples(code, onChange) {
    if (!engine()) return [];
    return engine().cableSamples(code).map(function (o, i) {
      var sess = engine().createSession(o);
      if (imp() && imp().isDemo(sess)) {
        imp().attach(sess);
        if (!keepDemo('detect')) { imp().resetDemo(sess); sess.save(); }
      } else if (imp()) imp().attach(sess);
      var s = { id: 'cable' + i, name: sess.name, model: sess.modelCode, category: '电网物资', templateKey: 'cable', qty: sess.qty, groups: [] };
      function sync() {
        s.groups = sess.tests.map(function (T) {
          return { key: T.key, title: T.name, columns: ['试样编号', '样品编号', '相别', '状态', '操作'],
            rows: T.rows.map(function (r) { return [r.specimen, r.sampleNo, r.phase, sess.rowDone(r) ? '已完成' : '检测中']; }) };
        });
      }
      sync();
      s.cable = create(sess, { mode: 'edit', tableClass: 'detect-table', onChange: function () { sync(); if (onChange) onChange(); } });
      return s;
    });
  }

  function annotation(tag) {
    var edit = tag === '试验检测';
    return {
      id: 'cable-config-driven', selector: '[data-annotate="cable-head"] .ctv-facts', position: 'top-right',
      title: '电缆试验项按样品数据配置生成', wide: true, tag: tag,
      content: '<strong>需求逻辑：</strong>电缆样品的试验检测、组内审核、数据审核共用「样品数据」里该型号的试验项配置，配置改完刷新本页即生效。<br>' +
        '<strong>展示规则：</strong>规格列取规格参数，样品名称按产品标记规则生成；只展示启用的试验项，每个试验子项一张表。按芯检测展开红黄绿 × 试样数量，整缆只展开一组且不显示相别。' +
        '参数列依次为标称值、实测值、计算值，每个参数单独一列，同类参数的先后跟随样品数据里各页签的顺序。三类参数的表头和数值使用统一配色，只靠分组表头区分。整张表都不适用的标称值不出列，部分试样不适用时显示 /，取值相同的标称值按样品或线芯合并。多次测量用 | 分隔，显示条件为「不显示」的参数不出列，只有开启「试验检测显示」的预设值才放在表上方。计算值和结论按绑定层级合并单元格。<br>' +
        '<strong>交互逻辑：</strong>' + (edit ? '表内实测值（含下拉类型）只以文本展示，点编辑在弹窗中录入或选择；保存后计算值、标称值和结论即时重算；录入不全时状态为检测中。' : '审核页只读，数值与试验检测页一致。') +
        '试验项多于 1 个时顶部显示试验项导航，向下滚动后吸顶并标出当前所在的试验项，点击跳到对应试验项。悬停计算列头的问号查看汇总方式或计算公式；公式型标称值的列头同样显示问号，悬停查看计算公式、符号对应的参数、公式来源和修约，其他类型的标称值不显示问号。<br>' +
        '<strong>同步：</strong>拉取数采系统回传的试验数据。按各试验项「采集配置」的「是否覆盖LIMS参数」决定哪些实测值被覆盖，确认前可预览将更新的值，同步后计算值和结论自动重算。'
    };
  }

  function presetAnnotation(tag) {
    return {
      id: 'cable-preset-show', selector: '[data-annotate="cable-preset"]', position: 'top-left', dynamic: true,
      title: '预设值 · 仅展示开启显示的参数', wide: true, tag: tag,
      content: '<strong>需求逻辑：</strong>试验表上方的「预设值」区域由样品数据 › 试验项 › 试验参数 › 控制参数里的<strong>「试验检测显示」开关</strong>控制：<strong>只有开启该开关的预设值才在这里展示</strong>。关闭的预设值不展示，但仍照常参与计算和判定。<br>' +
        '<strong>展示规则：</strong>预设值区位于试验表上方，有试验子项时放在所属子项的标题下、子表上方。每个预设值显示为「名称 符号(单位)：值」，按配置的「排序」从小到大排列，未填排序的排在最后。同一预设值在表内各行取值不同时，用 / 并列展示。该表没有开启显示的预设值时，整个预设值区不显示。试验检测、组内审核、数据审核三处规则一致。<br>' +
        '<strong>交互逻辑：</strong>预设值只读，不能在本页修改；配置了备注的，悬停可查看备注。依赖实测值或计算值的预设值随录入结果重算。在样品数据中切换开关后，重新打开或刷新本页生效。'
    };
  }

  function calcVisAnnotation(tag) {
    var edit = tag === '试验检测';
    return {
      id: 'cable-calc-visibility', selector: '[data-annotate="cable-calc"]', position: 'right', dynamic: true,
      title: '计算值 · 按显示条件展示', wide: true, tag: tag,
      content: '<strong>需求逻辑：</strong>试验表中的「计算值」列由样品数据 › 试验项 › 试验参数 › 计算参数里的<strong>「显示条件」</strong>控制。<strong>配置为「不显示」的计算参数在这里不展示</strong>。<br>' +
        '<strong>展示规则：</strong>' +
        '· <b>始终显示</b>：单独占一列，展示计算结果。<br>' +
        '· <b>按条件显示</b>：逐行判断配置的下拉实测值是否满足条件，实测值为空时按它的默认值判断。满足时正常计算展示；不满足时该列保留，单元格置灰显示 /，这一格不计算、不参与判定，引用它的公式结果同样显示 /。<br>' +
        '· <b>不显示</b>：<strong>整列不出现</strong>' + (edit ? '，编辑弹窗的「计算与判定」区也不展示' : '') + '。该参数仍在后台照常计算，引用它的公式和判定规则不受影响。<br>' +
        '一张表的计算参数全部为「不显示」时，整个「计算值」分组不出现。试验检测、组内审核、数据审核三处规则一致。<br>' +
        '<strong>交互逻辑：</strong>计算值只读。' + (edit ? '在编辑弹窗中修改作为条件的下拉实测值后，相关计算值随之在结果和 / 之间切换。' : '') + '在样品数据中修改显示条件后，重新打开或刷新本页生效。'
    };
  }

  function impactAnnotation(tag) {
    var edit = tag === '试验检测';
    return {
      id: 'cable-impact', selector: edit ? '[data-annotate="cable-impact"]' : ['[data-imp-sum]', '[data-annotate="cable-impact"]'], position: 'right', dynamic: true,
      title: '跨试验项连带影响', wide: true, tag: tag,
      content: '<strong>需求逻辑：</strong>一个试验项的数据被其他试验项引用时，修改后下游数据自动重算。依赖关系取自公式映射、汇总数据源、条件映射和判定规则，可多级传递。只看修约后的显示值，下游结果没变就不提示。公式型标称值和随数据变化的预设值也参与对比。<br>' +
        '<strong>展示规则：</strong>检测中：提示变化，随正常流程提交。待审核：显示新旧值，照常审核。已审核、已复审：结论未变时保持原状态，仅提示；结论变化时回到待审核并标记「受上游影响待重审」，已复审的需重新走组内审核和数据审核。下游数值一变，覆盖它的原始记录单即失效，需重新生成，与是否重审无关。下游为人工判定时注明「本项为人工判定，请确认结论」。<br>' +
        (edit ? '保存后下游试验项在导航上标记，表上方列出重算内容。' : '重审时页顶汇总影响，受影响的试验项紧跟被修改的试验项。') +
        '下游变化格标蓝色「算」。<br>' +
        '<strong>交互逻辑：</strong>' + (edit
          ? '编辑弹窗在保存前列出受影响的试验项、参数和新旧值，结论变化突出显示。'
          : '退回被引用的数据时弹窗提示影响范围，下游不随之退回。上下游试验项可互相跳转。') +
        '悬停下游变化格查看来源路径，点击回到源头。'
    };
  }

  /** 只为方便演示而放在页面上的控件，单独一条批注说明 */
  function demoAnnotation(tag, kind) {
    var edit = tag === '试验检测', D = engine().IMPACT_DEMO;
    var items, acts;
    if (edit) {
      items = ['试验项导航上方的<b>「原型演示 · 跨试验项影响」虚线框整块</b>，包括：',
        '· 「' + D.field + ' 改为 ' + D.small + ' / ' + D.large + '」两个快捷改数按钮',
        '· 「下游原状态」下拉：正式系统里状态取自下游数据的实际流转状态',
        '· 「下游判定方式」下拉：正式系统里判定方式取自样品数据的试验项配置',
        '· 「重置演示」和「刷新或重新进入本页会恢复初始数据」提示',
        '· 「查看重审页」链接',
        '· 「下游当前效果」一行及「定位到表格」',
        '· 切换上述下拉、点「重置演示」时弹出的提示',
        '· 点快捷按钮后编辑弹窗里预填的值和输入框的黄色底色'];
      acts = '快捷按钮打开编辑弹窗并预填数值；切换下拉后在「下游当前效果」即时看到变化，点「定位到表格」跳到下游子表。刷新或从列表重新进入检测页时演示数据恢复初始状态，只在检测页和审核页之间往返时保留；正式系统的数据正常保存。检测页把被退回的试验项和它的下游排在最前，也只是演示安排。';
    } else if (kind === 'impact') {
      items = ['页头右侧的<b>「原型演示」区域整块</b>，包括：',
        '· 「首次审核 / 仅提示 / 强制重审 / 我的修改」场景切换',
        '· 「查看试验检测页」链接'];
      acts = '切换场景查看同一张演示单在不同情况下的效果，从列表进入默认展示「强制重审」；在检测页改过数再过来时多出「我的修改」。本演示单在审核页的退回不落库。正式系统按实际数据展示，没有这些入口。';
    } else {
      items = ['页头右侧的<b>「原型演示」区域整块</b>，包括：',
        '· 「首次审核 / 退回后重审」场景切换',
        '· 「查看试验检测页」链接'];
      acts = '在同一张演示单的首次审核和退回后重审之间切换。正式系统按实际数据展示，没有这些入口。';
    }
    return {
      id: 'cable-demo-only', selector: '[data-annotate="demo-switch"]', position: edit ? 'top-right' : 'left', dynamic: true,
      title: '原型演示专用（不属于页面设计）', wide: true, tag: '原型演示',
      content: '<strong>需求逻辑：</strong>以下内容<b>只为方便原型演示而加，不属于页面设计，正式开发不需要实现</b>。除此之外页面上的内容均为正式设计。<br>' +
        '<strong>展示规则：</strong>' + items.join('<br>') + '<br>' +
        '<strong>交互逻辑：</strong>' + acts
    };
  }

  function judgeAnnotation(tag) {
    var edit = tag === '试验检测';
    return {
      id: 'cable-judge-rule', selector: '[data-annotate="cable-rule"]', position: 'top-left', dynamic: true,
      title: '结果判定 · 不合格原因与判定规则', wide: true, tag: tag,
      content: '<strong>需求逻辑：</strong>结论为不合格时，旁边显示问号，悬停说明不合格的原因；点「判定规则」对照当前数据查看判定过程。<br>' +
        '<strong>展示规则：</strong>系统判定逐条列出导致不合格的条件，含条件序号、参数、当前值、要求、偏差和限值来源，超过 4 条时提示到判定规则里查看。人工判定展示检测员填写的不合格原因。' +
        '判定规则弹窗依次为当前结论与判定设置、逐条条件的要求和结果、结论规则、标准要求与依据。分情形的条件展开当前适用的情形，其余情形折叠。<br>' +
        '<strong>交互逻辑：</strong>' + (edit ? '人工判定选择不合格时弹出原因填写框，必填，取消则保持原结论；点击问号可修改原因。' : '') +
        '一张表有多个判定对象时，弹窗默认展示第一个不合格的对象，可切换查看。'
    };
  }

  global.CableTestView = {
    impTag: impTag, impactAnnotation: impactAnnotation, demoAnnotation: demoAnnotation, judgeAnnotation: judgeAnnotation, keepDemo: keepDemo,
    create: create, headHtml: headHtml, detectSamples: detectSamples, snapshot: snapshot, diff: diff,
    stageDemo: stageDemo, demoTest: demoTest, returnsOf: returnsOf, detectTime: detectTime, pin: pin, annotation: annotation, presetAnnotation: presetAnnotation, calcVisAnnotation: calcVisAnnotation
  };
})(window);
