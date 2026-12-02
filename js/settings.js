/**
 * 设置 · 数据与隐私
 *
 * 这一页只留「数据与隐私」一组：导入与导出 / 已归档的任务 / 存储与清理。
 * 归档的项目从建模工作台左栏收进这里（参考 ChatGPT 的 设置 › 数据与隐私 › 已归档的聊天）——
 * 业务列表不为归档让位，但入口和条数一直在工作台上。
 *
 * 「已归档的任务」和「存储与清理」真读写建模工作台那一份任务表（js/ai-sample-tasks.js 的 KEY），
 * 在这边取消归档，回到工作台左栏立刻排回来；其余面板只存本机隐私口径（lims.privacy.v1）。
 */
(function (global) {
  'use strict';

  var TASK_KEY = 'lims.wb.tasks.v12';        // 当前版本；工作台升版由 taskKey() 兜住
  var PRIV_KEY = 'lims.privacy.v1';          // 只放隐私口径（对话与处置留存时长）
  var WB = 'ai-sample-workbench.html';
  var doc = global.document;
  var esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };

  var NAV = [
    { grp: '数据与隐私', items: [
      { id: 'import', ti: '导入与导出', ic: 'fa-download' },
      { id: 'archived', ti: '已归档的任务', ic: 'fa-inbox', count: true },
      { id: 'storage', ti: '存储与清理', ic: 'fa-hdd-o' }
    ] }
  ];
  var CUR = 'archived';
  var Q = '';                                 // 已归档列表的过滤词

  /* ── 任务表读写（与建模工作台共用一份数据） ──
     工作台改种子就必须升存储键版本号，这里不跟着一版一改：认 lims.wb.tasks.v* 里版本号最大的那个，
     两边升版脱节时设置页照样读到真数据，不至于把「已归档」显示成空的。 */
  function taskKey() {
    try { if (localStorage.getItem(TASK_KEY) != null) return TASK_KEY; } catch (e) { }
    var best = 0, name = TASK_KEY;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i) || '';
        var m = /^lims\.wb\.tasks\.v(\d+)$/.exec(k);
        if (m && +m[1] > best) { best = +m[1]; name = k; }
      }
    } catch (e) { }
    return name;
  }
  function readTasks() {
    try {
      var raw = localStorage.getItem(taskKey());
      if (!raw) return null;
      var d = JSON.parse(raw);
      return (d && d.list && d.list.length) ? d : null;
    } catch (e) { return null; }
  }
  function writeTasks(d) { try { localStorage.setItem(taskKey(), JSON.stringify(d)); } catch (e) { } }
  function arcRows() {
    var d = readTasks(); if (!d) return [];
    var out = [];
    d.list.forEach(function (t, i) { if (t.arch) out.push({ t: t, i: i }); });
    /* 最近归档的排前面：找回来的时候，人找的是刚刚收起来的那一个 */
    return out.sort(function (a, b) { return String(b.t.arcAt || '').localeCompare(String(a.t.arcAt || '')); });
  }

  /* ── 隐私口径 ── */
  function priv() {
    var o = { retention: '180' };
    try {
      var p = JSON.parse(localStorage.getItem(PRIV_KEY) || 'null');
      if (p && p.retention) o.retention = p.retention;
    } catch (e) { }
    return o;
  }
  function savePriv(o) { try { localStorage.setItem(PRIV_KEY, JSON.stringify(o)); } catch (e) { } }

  /* ── 跳转：在壳里让外壳换 iframe，单独打开时本页跳 ── */
  function goto(href, title) {
    try {
      if (global.parent && global.parent !== global) {
        global.parent.postMessage({ type: 'lims-pa-nav', href: href, title: title || '建模工作台' }, '*');
        return;
      }
    } catch (e) { /* 跨域退回本页跳转 */ }
    global.location.href = href;
  }

  /* ── 小控件 ── */
  function sw(on, fn, disabled) {
    return '<button type="button" class="sw' + (on ? ' on' : '') + '"' + (disabled ? ' disabled aria-disabled="true"' : '') +
      ' role="switch" aria-checked="' + (!!on) + '" onclick="' + fn + '"></button>';
  }
  function sel(opts, val, on) {   // on 传整句：onchange="SET.setRetention(this.value)"
    return '<select class="sel" aria-label="选择" onchange="' + on + '">' + opts.map(function (o) {
      return '<option value="' + esc(o.v) + '"' + (o.v === val ? ' selected' : '') + '>' + esc(o.t) + '</option>';
    }).join('') + '</select>';
  }
  function row(ti, de, ctl, cls) {
    return '<div class="row' + (cls ? ' ' + cls : '') + '"><div class="rl"><b>' + ti + '</b>' +
      (de ? '<p>' + de + '</p>' : '') + '</div><div class="rc">' + (ctl || '') + '</div></div>';
  }
  function card(ti, ic, right, body) {
    return '<div class="card"><div class="card-t"><i class="fa ' + ic + '"></i><b>' + ti + '</b>' +
      (right ? '<span>' + right + '</span>' : '') + '</div>' + (body || '') + '</div>';
  }
  function toast(html) {
    var el = doc.getElementById('stToast'); if (!el) return;
    el.innerHTML = html; el.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(function () { el.hidden = true; }, 4200);
  }
  function kb(n) { return n > 1048576 ? (n / 1048576).toFixed(2) + ' MB' : (n / 1024).toFixed(1) + ' KB'; }

  /* ── 确认框：删除 / 重置这类不可逆动作一律先确认 ── */
  var dlgCb = null;
  function confirmDlg(o, cb) {
    var m = doc.createElement('div');
    m.className = 'st-mask';
    m.innerHTML = '<div class="st-dlg" role="dialog" aria-modal="true" aria-label="' + esc(o.ti) + '">' +
      '<h3>' + esc(o.ti) + '</h3><p>' + o.de + '</p>' +
      (o.code ? '<div class="dl-code">' + esc(o.code) + '</div>' : '') +
      '<div class="st-dlg-f"><button type="button" class="btn-g" data-no>取消</button>' +
      '<button type="button" class="btn-p' + (o.danger ? ' btn-d' : '') + '" data-yes>' + esc(o.ok || '确定') + '</button></div></div>';
    doc.body.appendChild(m);
    dlgCb = cb;
    m.addEventListener('click', function (ev) {
      if (ev.target === m || (ev.target.hasAttribute && ev.target.hasAttribute('data-no'))) { m.remove(); return; }
      if (ev.target.hasAttribute && ev.target.hasAttribute('data-yes')) { m.remove(); if (dlgCb) dlgCb(); }
    });
    var yes = m.querySelector('[data-yes]'); if (yes) yes.focus();
  }

  /* ── ⋯ 菜单 ── */
  function menu(i, ev) {
    if (ev) { ev.stopPropagation(); ev.preventDefault(); }
    var m = doc.getElementById('stMenu');
    if (!m.hidden && m.getAttribute('data-i') === String(i)) { m.hidden = true; return; }
    m.innerHTML = '<div class="mi" onclick="SET.openTask(' + i + ',event)"><i class="fa fa-external-link"></i>打开这个任务</div>' +
      '<div class="mi" onclick="SET.unarchive(' + i + ')"><i class="fa fa-level-up"></i>取消归档</div>' +
      '<div class="cap">取消后回到建模工作台左栏「进行中」，稿件与处置不变</div>' +
      '<div class="mi danger" onclick="SET.delAsk(' + i + ')"><i class="fa fa-trash-o"></i>彻底删除</div>';
    m.setAttribute('data-i', String(i));
    var r = ev && ev.target ? ev.target.getBoundingClientRect() : { left: 240, bottom: 200 };
    m.hidden = false;
    var w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(12, Math.min(r.left - w + 26, global.innerWidth - w - 12)) + 'px';
    m.style.top = (r.bottom + 6 + h > global.innerHeight ? Math.max(12, r.top - h - 6) : r.bottom + 6) + 'px';
    setTimeout(function () { doc.addEventListener('click', closeMenu, { once: true }); }, 0);
  }
  function closeMenu() { var m = doc.getElementById('stMenu'); if (m) m.hidden = true; }

  /* ══════════════════ 面板：已归档的任务（本页的主角） ══════════════════ */
  function paneArchived() {
    var rows = arcRows();
    var kw = Q.trim().toLowerCase();
    var hit = rows.filter(function (o) {
      if (!kw) return true;
      return (o.t.code + ' ' + o.t.nm + ' ' + (o.t.status || '') + ' ' + (o.t.samples || []).join(' ')).toLowerCase().indexOf(kw) >= 0;
    });
    var body;
    if (!rows.length) {
      body = '<div class="empty"><i class="fa fa-inbox"></i><p>没有已归档的任务</p>' +
        '<p class="sub">在建模工作台的任务卡右上「⋯」→「归档任务」，走完入库的标准就收到这里，不再占着左栏。</p>' +
        '<p class="sub"><span class="lnk" onclick="SET.goWb()">去建模工作台</span></p></div>';
    } else {
      body = '<div class="arc-bar"><div class="arc-q"><i class="fa fa-search"></i>' +
        '<input type="search" placeholder="搜索标准号 / 样品 / 状态" aria-label="搜索已归档的任务" value="' + esc(Q) +
        '" oninput="SET.search(this.value)"></div>' +
        '<button type="button" class="btn-g" onclick="SET.unarchiveAll()"' + (rows.length ? '' : ' disabled') + '>全部取消归档</button></div>' +
        '<div class="arc-sum">' + hit.length + ' / ' + rows.length + ' 条</div>' +
        (hit.length ? '<div class="arc-list">' + hit.map(function (o) {
          var t = o.t;
          var meta = esc(t.status || '已入库') + ' <em>·</em> ' + esc(t.nm || '') +
            ' <em>·</em> ' + (t.files ? t.files.length : 0) + ' 份料 <em>·</em> ' + (t.outputs ? t.outputs.length : 0) + ' 产出';
          return '<div class="arc-row" role="button" tabindex="0" onclick="SET.openTask(' + o.i + ',event)"' +
            ' onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();SET.openTask(' + o.i + ',event)}"' +
            ' aria-label="' + esc(t.code) + ' · 已归档">' +
            '<i class="fa fa-inbox fi"></i>' +
            '<div class="arc-nm"><b>' + esc(t.code) + '</b><span>' + meta + '</span></div>' +
            '<div class="arc-at">' + esc(t.arcAt || '归档时间未知') + '</div>' +
            '<button type="button" class="arc-more" aria-label="更多操作" title="更多操作"' +
            ' onclick="event.stopPropagation();SET.menu(' + o.i + ',event)"><i class="fa fa-ellipsis-h"></i></button></div>';
        }).join('') + '</div>'
          : '<div class="empty"><i class="fa fa-search"></i><p>没有匹配「' + esc(Q) + '」的已归档任务</p>' +
            '<p class="sub"><span class="lnk" onclick="SET.search(\'\')">清空搜索</span></p></div>');
    }
    return '<div class="pane-crumb">数据与隐私 › <b>已归档的任务</b></div>' +
      '<div class="pane-h"><h2>已归档的任务</h2><p>归档只是<b>从建模工作台左栏收起</b>，不是删除：稿件版本、问答处置、' +
      '入库回执都完整保留，随时能看、能下载、能取消归档放回列表。这里集中放那些已经走完、但不该一直占着工作台的标准。</p></div>' +
      card('归档动了什么、没动什么', 'fa-info-circle', rows.length ? rows.length + ' 项已归档' : '',
        '<div class="facts">' +
        '<div class="fact"><i class="fa fa-check"></i><div><b>收起列表项</b>：左栏「进行中」不再显示，任务进度与对话都不丢</div></div>' +
        '<div class="fact"><i class="fa fa-check"></i><div><b>保留成果</b>：稿件各版本、问题箱处置、入库回执照常可看可下载</div></div>' +
        '<div class="fact"><i class="fa fa-check"></i><div><b>可逆</b>：取消归档即回到「进行中」，版本号接着走</div></div>' +
        '<div class="fact no"><i class="fa fa-times"></i><div><b>不重跑流水线</b>：归档/取消都不会触发重新拆解或重新入库</div></div>' +
        '</div>') +
      '<div class="card">' + body + '</div>' +
      '<p class="hint">入口在建模工作台左栏底部「已归档的任务」，也可以从任务卡右上「⋯」→「归档任务」把任务收进来。' +
      '<span class="lnk" onclick="SET.goWb()">打开建模工作台</span></p>';
  }

  /* ══════════════════ 面板：导入与导出（含数据留存口径） ══════════════════ */
  function paneImport() {
    var d = readTasks();
    var n = d ? d.list.length : 0, a = d ? d.list.filter(function (t) { return t.arch; }).length : 0;
    var p = priv();
    return '<div class="pane-crumb">数据与隐私 › <b>导入与导出</b></div>' +
      '<div class="pane-h"><h2>导入与导出</h2><p>原型阶段的任务、对话与处置都存在这台浏览器的本地存储里；' +
      '导出一份 JSON 就能把演示现场搬到另一台机器，稿件 Excel 请在工作台逐份下载。</p></div>' +
      card('我的任务数据', 'fa-exchange', n + ' 个任务 · ' + a + ' 个已归档',
        '<div class="card-b">' +
        row('导出', '包含任务卡、对话记录、问答处置与稿件版本清单（不含上传的原件）',
          '<button type="button" class="btn-g" onclick="SET.exportJson()"' + (n ? '' : ' disabled') + '>导出 JSON</button>') +
        row('导入', '导入会<b>覆盖</b>本机现有任务数据，覆盖前会再确认一次',
          '<button type="button" class="btn-g" onclick="SET.pickImport()">选择文件</button>') +
        '</div>') +
      '<input type="file" id="stImp" accept=".json,application/json" hidden />' +
      card('数据留存', 'fa-shield', '',
        '<div class="card-b">' +
        row('对话与处置留存', '到期自动清理，稿件与入库回执不受影响',
          sel([{ v: '90', t: '90 天' }, { v: '180', t: '180 天' }, { v: '365', t: '365 天' }, { v: 'forever', t: '永久（本租户）' }],
            p.retention, 'SET.setRetention(this.value)')) +
        row('用于模型优化', '本租户的拆解问答不用于训练公共模型', sw(0, 'SET.noop()', true), 'locked') +
        row('操作留痕', '拆解、定稿、入库、归档与取消归档都写入日志管理',
          '<a class="btn-g" style="display:inline-flex;align-items:center" href="log-operation.html" target="_blank">查看日志</a>') +
        '</div>');
  }

  /* ══════════════════ 面板：存储与清理 ══════════════════ */
  function paneStorage() {
    var keys = [], total = 0;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i); if (!k) continue;
        var v = localStorage.getItem(k) || '';
        var s = (k.length + v.length) * 2;
        if (/^lims\./.test(k)) keys.push({ k: k, s: s });
        total += s;
      }
    } catch (e) { }
    keys.sort(function (a, b) { return b.s - a.s; });
    var lims = keys.reduce(function (n, o) { return n + o.s; }, 0);
    var cap = 5 * 1048576;
    return '<div class="pane-crumb">数据与隐私 › <b>存储与清理</b></div>' +
      '<div class="pane-h"><h2>存储与清理</h2><p>原型把所有 mock 台账放在本机 localStorage，换浏览器就是换一家实验室。' +
      '清理只影响这台设备上的演示数据，正式环境的数据在服务端。</p></div>' +
      card('本机占用', 'fa-hdd-o', kb(lims) + ' / 约 5 MB',
        '<div class="card-b">' +
        '<div class="meter"><i style="width:' + Math.min(100, Math.max(2, lims / cap * 100)).toFixed(1) + '%"></i></div>' +
        '<p class="hint" style="margin:0 0 6px">业务演示数据（lims.* 前缀）' + kb(lims) +
          '，本机全部站点数据 ' + kb(total) + '。批注开关等站点键不计入左列。</p>' +
        (keys.length ? keys.map(function (o) {
          return '<div class="store-r"><span class="k">' + esc(o.k) + '</span><span class="v">' + kb(o.s) + '</span></div>';
        }).join('') : '<p class="hint">还没有写入过演示数据。</p>') +
        '</div>') +
      card('清理', 'fa-trash-o', '',
        '<div class="card-b">' +
        row('重置建模工作台', '清掉任务、对话与问答处置，回到内置种子现场（已归档的任务一起清空）',
          '<button type="button" class="btn-g btn-d" onclick="SET.resetWb()">重置</button>') +
        row('清除本机隐私口径', '对话与处置留存时长恢复默认 180 天',
          '<button type="button" class="btn-g" onclick="SET.resetPriv()">清除</button>') +
        '</div>') +
      '<p class="hint">彻底删除单个任务请回到「已归档的任务」，在任务行右上「⋯」里做——' +
      '删除前会说明这次动作影响哪些稿件与入库回执。</p>';
  }

  var PANES = { import: paneImport, archived: paneArchived, storage: paneStorage };

  /* ── 渲染 ── */
  function paintNav() {
    var host = doc.getElementById('stNav'); if (!host) return;
    var n = arcRows().length;
    host.innerHTML = NAV.map(function (g) {
      return '<div class="st-grp">' + esc(g.grp) + '</div>' + g.items.map(function (it) {
        var badge = it.count ? '<span class="badge' + (n ? '' : ' zero') + '">' + n + '</span>' : '';
        return '<button type="button" class="st-item' + (it.id === CUR ? ' on' : '') + '" data-id="' + it.id +
          '" aria-current="' + (it.id === CUR) + '" onclick="SET.go(\'' + it.id + '\')"><i class="fa ' + it.ic + '"></i>' +
          esc(it.ti) + badge + '</button>';
      }).join('');
    }).join('');
  }
  function paintPane() {
    var host = doc.getElementById('stPane'); if (!host) return;
    host.innerHTML = (PANES[CUR] || paneArchived)();
    var q = doc.querySelector('.arc-q input');
    if (q && Q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  }
  function paint() { paintNav(); paintPane(); }

  /* ── 动作 ── */
  var SET = {
    init: function () {
      var h = (global.location.hash || '').replace('#', '');
      if (PANES[h]) CUR = h;
      paint();
      doc.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') closeMenu(); });
    },
    go: function (id) {
      CUR = id; try { global.location.replace('#' + id); } catch (e) { }
      paint();
      var sc = doc.querySelector('.st-scroll'); if (sc) sc.scrollTop = 0;
    },
    noop: function () { },
    goWb: function () { goto(WB); },
    close: function () {
      if (global.history.length > 1) global.history.back();
      else goto('dashboard.html', '工作台');
    },
    openTask: function (i, ev) { if (ev) ev.stopPropagation(); closeMenu(); goto(WB + '?task=' + i); },
    search: function (v) { Q = v || ''; paintPane(); },
    menu: menu, arcRows: arcRows, paint: paint,

    /* 取消归档：改的是同一份任务表，回到工作台立刻看得见 */
    unarchive: function (i) {
      var d = readTasks(); if (!d || !d.list[i]) return;
      d.list[i].arch = 0; d.list[i].arcAt = null; d.sel = i;
      writeTasks(d); closeMenu(); paint();
      toast('已取消归档 <b style="font-family:var(--mono)">' + esc(d.list[i].code) + '</b>，回到「进行中」' +
        '<a onclick="SET.openTask(' + i + ')">打开任务</a>');
    },
    unarchiveAll: function () {
      var rows = arcRows(); if (!rows.length) return;
      confirmDlg({ ti: '全部取消归档', de: '把 <b>' + rows.length + '</b> 个已归档任务放回建模工作台左栏「进行中」。稿件、问答处置与入库回执都不受影响，之后还能再逐个归档。', ok: '全部取消归档' },
        function () {
          var d = readTasks(); if (!d) return;
          d.list.forEach(function (t) { if (t.arch) { t.arch = 0; t.arcAt = null; } });
          writeTasks(d); paint();
          toast('已把 ' + rows.length + ' 个任务放回「进行中」<a onclick="SET.goWb()">回建模工作台</a>');
        });
    },
    delAsk: function (i) {
      var d = readTasks(); var t = d && d.list[i]; if (!t) return;
      closeMenu();
      confirmDlg({
        ti: '彻底删除这个任务？', danger: 1, ok: '彻底删除', code: t.code + ' · ' + (t.nm || ''),
        de: '删除的是<b>这台浏览器里的演示数据</b>：' + (t.files ? t.files.length : 0) + ' 份上传记录、' +
          (t.outputs ? t.outputs.length : 0) + ' 个稿件版本、问答处置与入库回执一起消失，<b>不可恢复</b>。' +
          '已入库到标准成果库与样品数据的成果<b>不会被回滚</b>，要撤销入库请在工作台走版本回滚。'
      }, function () {
        var dd = readTasks(); if (!dd) return;
        dd.list.splice(i, 1);
        if (dd.sel >= dd.list.length) dd.sel = Math.max(0, dd.list.length - 1);
        writeTasks(dd); paint();
        toast('已删除 <b style="font-family:var(--mono)">' + esc(t.code) + '</b> 的本地任务数据');
      });
    },

    setRetention: function (v) { savePriv({ retention: v }); paintPane(); toast('已保存留存策略'); },

    /* 导入导出 / 清理 */
    exportJson: function () {
      var d = readTasks(); if (!d) return;
      var blob = new Blob([JSON.stringify({ app: 'lims-wb', key: taskKey(), exportedAt: new Date().toISOString(), data: d }, null, 2)],
        { type: 'application/json' });
      var a = doc.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'lims-tasks-' + new Date().toISOString().slice(0, 10) + '.json';
      doc.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      toast('已导出 ' + d.list.length + ' 个任务');
    },
    pickImport: function () {
      var el = doc.getElementById('stImp');
      if (!el) { el = doc.createElement('input'); el.type = 'file'; el.id = 'stImp'; el.accept = '.json,application/json'; doc.body.appendChild(el); }
      el.onchange = function () {
        var f = el.files && el.files[0]; el.value = '';
        if (!f) return;
        var fRead = new FileReader();
        fRead.onload = function () {
          var obj;
          try { obj = JSON.parse(fRead.result); } catch (e) { toast('这个文件不是合法的 JSON'); return; }
          var d = obj && obj.data && obj.data.list ? obj.data : obj;
          if (!d || !d.list || !d.list.length) { toast('文件里没有任务列表，导入取消'); return; }
          confirmDlg({ ti: '导入并覆盖本机任务数据？', ok: '覆盖导入',
            de: '文件里有 <b>' + d.list.length + '</b> 个任务（其中 ' + d.list.filter(function (t) { return t.arch; }).length +
              ' 个已归档）。导入会<b>替换</b>这台浏览器现在的 ' +
              ((readTasks() || { list: [] }).list.length) + ' 个任务，原件与稿件文件不包含在内。' },
          function () { writeTasks({ list: d.list, sel: d.sel || 0 }); paint(); toast('已导入 ' + d.list.length + ' 个任务'); });
        };
        fRead.readAsText(f);
      };
      el.click();
    },
    resetWb: function () {
      confirmDlg({ ti: '重置建模工作台演示数据？', danger: 1, ok: '重置',
        de: '清掉任务表、对话与问答处置、共享与演示状态，回到内置种子现场。<b>已归档的任务会一起清空</b>。' +
          '标准成果库里写回的成果保留。' },
      function () {
        ['lims.wb.inbox.v1', 'lims.wb.share.v1', 'lims.wb.demo.v1', 'lims.wb.tasks.v3', 'lims.wb.tasks.v4',
          'lims.wb.tasks.v5', 'lims.wb.tasks.v6', 'lims.wb.tasks.v7', 'lims.wb.tasks.v8', 'lims.wb.tasks.v9',
          'lims.wb.tasks.v10', 'lims.wb.tasks.v11', taskKey()].forEach(function (k) {
            try { localStorage.removeItem(k); } catch (e) { }
          });
        paint(); toast('已重置 <a onclick="SET.goWb()">打开建模工作台</a>');
      });
    },
    resetPriv: function () {
      confirmDlg({ ti: '清除本机隐私口径？', ok: '清除', de: '「对话与处置留存」恢复默认 180 天。任务数据不受影响。' },
        function () { try { localStorage.removeItem(PRIV_KEY); } catch (e) { } paintPane(); toast('留存策略已恢复默认'); });
    }
  };
  global.SET = SET;
})(window);
