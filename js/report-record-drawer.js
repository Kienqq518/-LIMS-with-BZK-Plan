/**
 * 报告记录抽屉：编制 / 审核同款名单 + 时间线，供签发→任务完成列表共用。
 */
(function (global) {
  var CSS = [
    '#flowRecordDrawer.rr-mask { position: fixed; inset: 0; z-index: 60; background: rgba(15, 23, 42, .45); }',
    '#flowRecordDrawer.rr-mask.hidden { display: none; }',
    '#flowRecordDrawer .rr-panel { position: fixed; top: 0; right: 0; bottom: 0; z-index: 61;',
    '  width: min(920px, 96vw); background: #fff; box-shadow: -8px 0 28px rgba(15, 23, 42, .16);',
    '  display: flex; flex-direction: column; transform: translateX(100%); transition: transform .22s ease; }',
    '#flowRecordDrawer.open .rr-panel { transform: translateX(0); }',
    '#flowRecordDrawer .rr-body { flex: 1; min-height: 0; display: flex; overflow: hidden; }',
    '#flowRecordDrawer .rr-left { width: 340px; flex-shrink: 0; display: flex; flex-direction: column; min-height: 0; border-right: 1px solid #e2e8f0; background: #f8fafc; }',
    '#flowRecordDrawer .rr-left-head { padding: 12px 14px; border-bottom: 1px solid #e2e8f0; background: #fff; }',
    '#flowRecordDrawer .rr-roster-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 12px 14px; }',
    '#flowRecordDrawer .rr-right { flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; background: #fff; }',
    '#flowRecordDrawer .rr-right-head { padding: 12px 20px; border-bottom: 1px solid #f1f5f9; }',
    '#flowRecordDrawer .rr-log-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 16px 22px; }',
    '#flowRecordDrawer .rr-filter-pill { border: 1px solid #e2e8f0; background: #fff; color: #64748b; border-radius: 999px; padding: 2px 9px; font-size: 11px; line-height: 1.5; transition: all .15s; }',
    '#flowRecordDrawer .rr-filter-pill:hover { border-color: #cbd5e1; color: #334155; }',
    '#flowRecordDrawer .rr-filter-pill.is-on { border-color: #93c5fd; background: #eff6ff; color: #1d4ed8; font-weight: 500; }',
    '@media (max-width: 768px) { #flowRecordDrawer .rr-body { flex-direction: column; overflow: auto; } #flowRecordDrawer .rr-left { width: 100%; border-right: none; border-bottom: 1px solid #e2e8f0; max-height: 45vh; } }',
    '#flowRecordDrawer .audit-tl { list-style: none; margin: 0; padding: 2px 2px 0 0; }',
    '#flowRecordDrawer .audit-tl-item { display: grid; grid-template-columns: 20px 1fr; gap: 12px; }',
    '#flowRecordDrawer .audit-rail { position: relative; }',
    '#flowRecordDrawer .audit-rail::after { content: ""; position: absolute; left: 50%; top: 20px; bottom: 0; width: 2px;',
    '  transform: translateX(-50%); background: var(--audit-rail, #3b82f6); }',
    '#flowRecordDrawer .audit-tl-item:last-child .audit-rail::after { display: none; }',
    '#flowRecordDrawer .audit-dot { position: relative; z-index: 1; display: block; width: 16px; height: 16px;',
    '  margin: 2px auto 0; box-sizing: border-box; border-radius: 999px; border: 2px solid var(--audit-dot, #3b82f6);',
    '  background: var(--audit-dot, #3b82f6); }',
    '#flowRecordDrawer .audit-tl-item.is-pending .audit-dot { background: #fffbeb; }',
    '#flowRecordDrawer .audit-tl-item.is-pass { --audit-rail: #cbd5e1; --audit-dot: #2563eb; }',
    '#flowRecordDrawer .audit-tl-item.is-reject { --audit-rail: #cbd5e1; --audit-dot: #e11d48; }',
    '#flowRecordDrawer .audit-tl-item.is-pending { --audit-rail: #cbd5e1; --audit-dot: #d97706; }',
    '#flowRecordDrawer .audit-tl-item.is-return-rail { --audit-rail: #fda4af; }',
    '#flowRecordDrawer .audit-main { min-width: 0; padding: 0 0 20px; }',
    '#flowRecordDrawer .audit-tl-item:last-child .audit-main { padding-bottom: 2px; }',
    '#flowRecordDrawer .audit-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }',
    '#flowRecordDrawer .audit-title { font-size: 14px; font-weight: 500; color: #1e293b; }',
    '#flowRecordDrawer .audit-time { flex-shrink: 0; font-size: 12px; color: #94a3b8; }',
    '#flowRecordDrawer .audit-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 6px; }',
    '#flowRecordDrawer .audit-person { display: inline-flex; align-items: center; gap: 7px; font-size: 13px; color: #334155; }',
    '#flowRecordDrawer .audit-avatar { display: inline-flex; width: 22px; height: 22px; align-items: center; justify-content: center; border-radius: 999px; color: #fff; font-size: 11px; }',
    '#flowRecordDrawer .audit-status { flex-shrink: 0; display: inline-flex; align-items: center; gap: 5px; font-size: 13px; font-weight: 500; }',
    '#flowRecordDrawer .audit-status.is-muted { color: #64748b; }',
    '#flowRecordDrawer .audit-status.is-pass { color: #059669; }',
    '#flowRecordDrawer .audit-status.is-reject { color: #e11d48; }',
    '#flowRecordDrawer .audit-status.is-pending { color: #d97706; }',
    '#flowRecordDrawer .audit-legend { display: flex; flex-wrap: wrap; gap: 10px 12px; font-size: 12px; color: #94a3b8; }',
    '#flowRecordDrawer .audit-legend span { display: inline-flex; align-items: center; gap: 4px; }',
    '#flowRecordDrawer .lg-k { color: #64748b; font-weight: 600; }',
    '#flowRecordDrawer .lg-dot { display: inline-block; width: 10px; height: 10px; border-radius: 999px; border: 2px solid #2563eb; box-sizing: border-box; }',
    '#flowRecordDrawer .lg-line { display: inline-block; width: 14px; height: 2px; border-radius: 999px; background: #cbd5e1; }',
    '#flowRecordDrawer .lg-pass { border-color: #2563eb; background: #2563eb; }',
    '#flowRecordDrawer .lg-line.lg-pass { background: #cbd5e1; }',
    '#flowRecordDrawer .lg-reject { border-color: #e11d48; background: #e11d48; }',
    '#flowRecordDrawer .lg-line.lg-reject { background: #fda4af; }',
    '#flowRecordDrawer .lg-pending { border-color: #d97706; background: #fffbeb; }',
    '#flowRecordDrawer .rr-rep-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; text-align: left; background: #fff; width: 100%; transition: border-color .15s, background .15s; }',
    '#flowRecordDrawer .rr-rep-card:hover { border-color: #cbd5e1; background: #fafcff; }',
    '#flowRecordDrawer .rr-rep-card.is-on { border-color: #93c5fd; box-shadow: inset 3px 0 0 #2563eb; background: #f8fbff; }',
    '@media (prefers-reduced-motion: reduce) { #flowRecordDrawer .rr-panel { transition: none; } }'
  ].join('\n');

  var HTML = '<div id="flowRecordDrawer" class="rr-mask hidden" data-annotate="flow-record-drawer">' +
    '<aside class="rr-panel">' +
    '<div class="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-6 py-3">' +
    '<div><h3 class="text-base font-medium text-slate-800">报告记录</h3>' +
    '<p id="flowRecordSubtitle" class="mt-0.5 text-xs text-slate-500"></p></div>' +
    '<button type="button" id="flowRecordClose" class="text-slate-400 hover:text-slate-600" aria-label="关闭"><i class="fa fa-times"></i></button></div>' +
    '<div class="rr-body">' +
    '<div class="rr-left">' +
    '<div class="rr-left-head">' +
    '<div class="flex items-center justify-between text-sm">' +
    '<span class="font-medium text-slate-700"><i class="fa fa-files-o mr-1 text-blue-600"></i>报告列表 <span id="flowRecordCount" class="font-normal text-slate-400"></span></span>' +
    '<span id="flowRecordSummary" class="truncate max-w-[140px] text-xs text-slate-400"></span></div>' +
    '<div id="flowRecordTools" class="mt-2.5 hidden space-y-2">' +
    '<div class="relative"><i class="fa fa-search pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>' +
    '<input id="flowRecordSearch" type="text" placeholder="搜索报告编号…" class="w-full rounded-md border border-slate-200 bg-slate-50 py-1 pl-7 pr-2.5 text-xs text-slate-700 outline-none focus:border-blue-400 focus:bg-white" /></div>' +
    '<div id="flowRecordFilters" class="flex flex-wrap gap-1.5"></div></div></div>' +
    '<div class="rr-roster-scroll"><div id="flowRecordRoster" class="space-y-2"></div></div></div>' +
    '<div class="rr-right">' +
    '<div class="rr-right-head flex flex-wrap items-center justify-between gap-2">' +
    '<div class="flex flex-wrap items-center gap-x-3 gap-y-1">' +
    '<h4 class="flex items-center gap-2 text-sm font-medium text-slate-700">操作日志 <span id="flowLogReport" class="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700"></span></h4>' +
    '<span class="audit-legend">' +
    '<span><i class="lg-dot lg-pass"></i>通过</span>' +
    '<span><i class="lg-dot lg-reject"></i>拒绝</span>' +
    '<span><i class="lg-dot lg-pending"></i>当前</span>' +
    '<span><i class="lg-line lg-pass"></i>推进</span>' +
    '<span><i class="lg-line lg-reject"></i>回退</span></span></div>' +
    '<button type="button" id="flowLogOrderBtn" class="text-xs text-blue-600 hover:underline">时间倒序</button></div>' +
    '<div id="flowRecordLog" class="rr-log-scroll"></div></div></div></aside></div>';

  var state = { code: '', reportId: '', order: 'desc', stage: '', filter: 'all', q: '' };
  var hideTimer = null;
  var bound = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function avatarColor(name) {
    if (!name) return '#94a3b8';
    if (name.indexOf('AI') === 0 || name === '系统') return '#6366f1';
    var palette = ['#0d9488', '#38bdf8', '#34d399', '#a78bfa', '#f472b6', '#3b82f6', '#f59e0b', '#14b8a6'];
    var n = 0; for (var i = 0; i < name.length; i++) n = (n * 33 + name.charCodeAt(i)) >>> 0;
    return palette[n % palette.length];
  }
  function avatarMark(name) {
    if (!name) return '';
    if (name.indexOf('AI') === 0 || name === '系统') return '<i class="fa fa-bolt"></i>';
    return esc(String(name).charAt(0));
  }
  function toneOf(log) {
    if (log.tone === 'danger') return 'reject';
    if (log.tone === 'pending' || log.tone === 'warn') return 'pending';
    if (log.tone === 'default') return 'pass';
    return 'pass';
  }
  function logStatus(log) {
    var t = log.text || '';
    if (/退回/.test(t)) return { text: '退回', icon: 'fa-undo', tone: 'reject' };
    if (/预审结论：通过/.test(t)) return { text: '预审通过', icon: 'fa-check-circle', tone: 'pass' };
    if (/人工审核通过|审核通过/.test(t)) return { text: '审批通过', icon: 'fa-check-circle', tone: 'pass' };
    if (/提交至报告审核/.test(t)) return { text: '提交至报告审核', icon: 'fa-check-square-o', tone: 'muted' };
    if (/等待/.test(t)) return { text: '当前节点', icon: 'fa-clock-o', tone: 'pending' };
    if (/任务完成/.test(t)) return { text: '任务完成', icon: 'fa-check-circle', tone: 'pass' };
    if (/通过|归档/.test(t)) return { text: t, icon: 'fa-check-circle', tone: 'pass' };
    return { text: t, icon: 'fa-circle-o', tone: 'muted' };
  }
  function normStage(stage) {
    if (stage === '已退回审核') return '报告审核';
    return stage || '';
  }
  function stateChip(task, rep) {
    var stage = normStage(currentOfReport(task, rep));
    if (stage === '任务完成') {
      return '<span class="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700 shrink-0">任务完成</span>';
    }
    if (rep && rep.issued && stage === '报告发放') {
      return '<span class="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700 shrink-0">已发放</span>';
    }
    var isCurrent = state.stage && stage === state.stage;
    var cls = isCurrent
      ? 'border-blue-200 bg-blue-50 text-blue-700 font-medium'
      : 'border-slate-200 bg-slate-100 text-slate-500';
    var main = '<span class="rounded-full border px-2 py-0.5 text-xs shrink-0 ' + cls + '">' + esc(stage || '—') + '</span>';
    if (stage === '报告审核') {
      var sub = '<span class="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs text-amber-800 shrink-0">待复核</span>';
      return '<span class="inline-flex items-center gap-1.5 shrink-0">' + main + sub + '</span>';
    }
    return main;
  }
  function activeReturnForReport(task, rep) {
    var stage = normStage(currentOfReport(task, rep));
    var no = normNo(rep && (rep.no || rep.id));
    var list = (task.returns || []).filter(function (rec) {
      return !rec.reportNo || normNo(rec.reportNo) === no;
    });
    if (!list.length && global.ReturnStore) {
      list = ReturnStore.listByCode(task.code).filter(function (rec) {
        return !rec.reportNo || normNo(rec.reportNo) === no;
      });
    }
    if (!list.length) return null;
    list.sort(function (a, b) { return String(b.time || '').localeCompare(String(a.time || '')); });
    var latest = list[0];
    if (!latest) return null;
    var toStage = normStage(latest.to);
    if (toStage && stage && toStage !== stage) return null;
    return latest;
  }
  function reportReturnTag(task, rep) {
    if (!global.ReturnUI) return '';
    var rec = activeReturnForReport(task, rep);
    if (!rec) return '';
    var label = ReturnUI.sourceLabel ? ReturnUI.sourceLabel(rec.from, rec.kind) : '退回';
    var title = '从「' + (rec.from || '') + '」退回' + (rec.reason ? ' · ' + rec.reason : '');
    return ReturnUI.tagHtml({ label: label, title: title });
  }
  function ensure() {
    if (!document.getElementById('flowRecordDrawerStyle')) {
      var st = document.createElement('style');
      st.id = 'flowRecordDrawerStyle';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    if (!document.getElementById('flowRecordDrawer')) {
      document.body.insertAdjacentHTML('beforeend', HTML);
    }
    if (bound) return;
    bound = true;
    var drawer = document.getElementById('flowRecordDrawer');
    drawer.addEventListener('click', function (e) {
      if (e.target === drawer) close();
    });
    drawer.querySelector('.rr-panel').addEventListener('click', function (e) { e.stopPropagation(); });
    document.getElementById('flowRecordClose').addEventListener('click', close);
    document.getElementById('flowLogOrderBtn').addEventListener('click', function () {
      state.order = state.order === 'desc' ? 'asc' : 'desc';
      paintLog();
    });
    document.getElementById('flowRecordSearch').addEventListener('input', function (e) {
      state.q = (e.target.value || '').trim();
      var task = global.ReportFlowStore && ReportFlowStore.get(state.code);
      if (task) paintRoster(task);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && drawer.classList.contains('open')) close();
    });
  }
  function isCurrentReport(task, rep) {
    var stage = normStage(currentOfReport(task, rep));
    if (rep && rep.issued && stage === '报告发放') return false;
    return !!(state.stage && stage === state.stage);
  }
  function paintRoster(task) {
    var reps = task.reports || [];
    document.getElementById('flowRecordCount').textContent = '· ' + reps.length + ' 份';
    document.getElementById('flowRecordSummary').textContent = task.customer || '';
    var tools = document.getElementById('flowRecordTools');
    var showTools = reps.length >= 4;
    if (tools) tools.classList.toggle('hidden', !showTools);
    var curCount = 0, retCount = 0, otherCount = 0;
    reps.forEach(function (rep) {
      if (isCurrentReport(task, rep)) curCount++;
      else otherCount++;
      if (activeReturnForReport(task, rep)) retCount++;
    });
    var filterBox = document.getElementById('flowRecordFilters');
    if (filterBox && showTools) {
      var opts = [
        { k: 'all', label: '全部 ' + reps.length },
        { k: 'current', label: '本环节 ' + curCount },
        { k: 'return', label: '有退回 ' + retCount },
        { k: 'other', label: '其他阶段 ' + otherCount }
      ];
      filterBox.innerHTML = opts.map(function (o) {
        return '<button type="button" class="rr-filter-pill' + (state.filter === o.k ? ' is-on' : '') + '" data-rf="' + o.k + '">' + o.label + '</button>';
      }).join('');
      filterBox.querySelectorAll('[data-rf]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.filter = btn.getAttribute('data-rf');
          paintRoster(task);
        });
      });
    }
    var q = (state.q || '').toLowerCase();
    var filtered = reps.filter(function (rep) {
      if (state.filter === 'current' && !isCurrentReport(task, rep)) return false;
      if (state.filter === 'return' && !activeReturnForReport(task, rep)) return false;
      if (state.filter === 'other' && isCurrentReport(task, rep)) return false;
      if (q && String(rep.no || rep.id || '').toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    document.getElementById('flowRecordRoster').innerHTML = filtered.map(function (rep) {
      return '<button type="button" class="rr-rep-card' + (rep.id === state.reportId ? ' is-on' : '') + '" data-rid="' + esc(rep.id) + '">' +
        '<div class="flex items-center justify-between gap-2"><span class="font-semibold text-slate-800 truncate">' + esc(rep.no || rep.id) +
        reportReturnTag(task, rep) + '</span></div>' +
        '<div class="mt-1.5 flex items-center justify-between gap-2">' + stateChip(task, rep) +
        '<span class="text-[11px] text-slate-400 shrink-0">' + esc((rep.at || '').slice(0, 10)) + '</span></div>' +
        '</button>';
    }).join('') || '<p class="py-6 text-center text-xs text-slate-400">暂无匹配报告</p>';
    document.querySelectorAll('#flowRecordRoster .rr-rep-card').forEach(function (b) {
      b.addEventListener('click', function () {
        state.reportId = b.getAttribute('data-rid');
        paintRoster(task);
        paintLog();
        var logBox = document.getElementById('flowRecordLog');
        if (logBox) logBox.scrollTop = 0;
      });
    });
  }
  function normNo(s) { return String(s || '').replace(/\//g, '-'); }
  function logOwner(log, task) {
    if (log.reportNo) return log.reportNo;
    var rets = (task && task.returns) || [];
    for (var i = 0; i < rets.length; i++) {
      var rec = rets[i];
      if (!rec.reportNo) continue;
      if (rec.reason && log.reason && rec.reason === log.reason) return rec.reportNo;
      if (rec.time && rec.time === log.at && rec.by === log.by) return rec.reportNo;
    }
    return '';
  }
  function logsForReport(task, rep) {
    var no = normNo(rep && (rep.no || rep.id));
    return (task.logs || []).filter(function (log) {
      var owner = normNo(logOwner(log, task));
      return !owner || owner === no;
    });
  }
  function currentOfReport(task, rep) {
    if (rep && rep.stage) return rep.stage;
    var no = normNo(rep && (rep.no || rep.id));
    var mine = (task.returns || []).filter(function (rec) {
      return rec.reportNo && normNo(rec.reportNo) === no;
    });
    mine.sort(function (a, b) { return String(a.time) < String(b.time) ? 1 : -1; });
    if (mine.length && mine[0].to) return mine[0].to;
    var whole = (task.returns || []).filter(function (rec) { return !rec.reportNo && rec.to; });
    whole.sort(function (a, b) { return String(a.time) < String(b.time) ? 1 : -1; });
    if (whole.length) return whole[0].to;
    return task.status || '';
  }
  function paintLog() {
    var task = global.ReportFlowStore && ReportFlowStore.get(state.code);
    if (!task) {
      document.getElementById('flowRecordLog').innerHTML = '<p class="py-6 text-center text-sm text-slate-400">暂无流转记录</p>';
      return;
    }
    var rep = (task.reports || []).filter(function (r) { return r.id === state.reportId; })[0] || (task.reports || [])[0];
    var logRepEl = document.getElementById('flowLogReport');
    if (logRepEl) {
      logRepEl.textContent = rep ? (rep.no || rep.id) : '';
      logRepEl.classList.toggle('hidden', !rep);
    }
    document.getElementById('flowRecordSubtitle').textContent = (rep ? (rep.no || '') + ' · ' : '') + (task.code || '');
    var raw = logsForReport(task, rep);
    var current = normStage(currentOfReport(task, rep));
    var logs = global.AuditLog
      ? AuditLog.present(raw, state.order, current)
      : raw.slice();
    document.getElementById('flowLogOrderBtn').textContent = state.order === 'desc' ? '时间倒序' : '时间正序';
    if (!logs.length) {
      document.getElementById('flowRecordLog').innerHTML = '<p class="py-6 text-center text-sm text-slate-400">暂无流转记录</p>';
      return;
    }
    document.getElementById('flowRecordLog').innerHTML = '<ol class="audit-tl">' + logs.map(function (log) {
      return global.AuditLog ? AuditLog.itemHtml(log) : '';
    }).join('') + '</ol>';
  }
  function open(code, currentStage) {
    ensure();
    var task = global.ReportFlowStore && ReportFlowStore.get(code);
    if (!task) return false;
    state.code = code;
    state.stage = normStage(currentStage || task.status || '');
    state.reportId = (task.reports && task.reports[0]) ? task.reports[0].id : '';
    state.filter = 'all';
    state.q = '';
    var searchEl = document.getElementById('flowRecordSearch');
    if (searchEl) searchEl.value = '';
    paintRoster(task);
    paintLog();
    var drawer = document.getElementById('flowRecordDrawer');
    clearTimeout(hideTimer);
    drawer.classList.remove('hidden');
    requestAnimationFrame(function () { drawer.classList.add('open'); });
    return true;
  }
  function close() {
    var drawer = document.getElementById('flowRecordDrawer');
    if (!drawer) return;
    drawer.classList.remove('open');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () { drawer.classList.add('hidden'); }, 220);
  }

  global.ReportRecordDrawer = { open: open, close: close };
})(window);
