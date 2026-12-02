/**
 * 任务级协作与共享：只有「邀请」这一个概念，三个角色，不做逐条问题的指派。
 *
 * 为什么去掉指派：一条问题该谁答，本来就该由角色决定——能答的人都能答，
 * 谁先看到谁答。加了指派就得多出一整套东西：分堆计数、只看我的筛选、
 * 「待我 N」角标、改派回我，还要把"别人没答"变成出稿闸口。评审时这些
 * 全都要解释一遍，实际客户用不到分工到这个粒度。
 *
 * 三个角色（不可逆动作集中在负责人一人）：
 *   负责人 owner  全部：邀请/移除、转交、传料、答题、跳过、说话改稿、定稿、入库、回滚
 *   协作   member 传料、答题、跳过、说话改稿、批注、下载；不能定稿、不能入库
 *   只读   viewer 查看与下载
 * 只在同租户内共享：私有化部署与云部署都不做跨租户，外部链接不在本版范围。
 */
(function (global) {
  'use strict';
  var KEY = 'lims.wb.share.v2';   // 角色从四种并成三种、去掉 canImport 与逐条指派，必须升版本
  var esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };

  var ROLE = {
    owner:  { ti: '负责人', d: '全部动作，含定稿、入库、回滚、邀请与转交' },
    member: { ti: '协作', d: '传料、答问题、跳过、说话改稿、批注、下载' },
    viewer: { ti: '只读', d: '查看与下载，不能改任何东西' }
  };
  /* 动作 → 允许的角色。定稿 / 入库 / 回滚 / 管成员只给负责人，不再另设"入库权"开关 */
  var ACT = {
    'task.create': ['owner', 'member'],
    'file.upload': ['owner', 'member'],
    'q.answer': ['owner', 'member'],
    'q.skip': ['owner', 'member'],
    'finalize': ['owner'],
    'import': ['owner'],
    'import.auth': ['owner'],
    'rollback': ['owner'],
    'share.manage': ['owner'],
    'asset.push': ['owner']
  };
  var USERS = [
    { id: 'u_li', nm: '李工', ini: '李', dept: '我方 · 实施工程师', tenant: 'ours' },
    { id: 'u_zhang', nm: '张工', ini: '张', dept: '迈特诺 · 业务专家', tenant: 'cust' },
    { id: 'u_wang', nm: '王工', ini: '王', dept: '迈特诺 · 检测员', tenant: 'cust' },
    { id: 'u_chen', nm: '陈主任', ini: '陈', dept: '迈特诺 · 实验室主任', tenant: 'cust' }
  ];
  var SEED = {
    me: 'u_li',
    tasks: {
      0: { members: [{ id: 'u_li', role: 'owner' }, { id: 'u_zhang', role: 'member' },
                     { id: 'u_wang', role: 'member' }] },
      1: { members: [{ id: 'u_li', role: 'owner' }, { id: 'u_zhang', role: 'viewer' }] },
      2: { members: [{ id: 'u_zhang', role: 'owner' }, { id: 'u_li', role: 'member' }] }
    }
  };
  var D = load();
  function load() {
    try { var r = localStorage.getItem(KEY); if (r) { var d = JSON.parse(r); if (d && d.tasks) return d; } } catch (e) { }
    return JSON.parse(JSON.stringify(SEED));
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { } }
  function tk() {
    var i = global.TS ? TS.idx() : 0;
    if (!D.tasks[i]) D.tasks[i] = { members: [{ id: D.me, role: 'owner' }] };
    var t = D.tasks[i];
    /* 每个任务恰好一个负责人：种子或旧数据里缺了就把第一个成员提上来，否则入库永远没人能点 */
    if (!t.members.filter(function (m) { return m.role === 'owner'; }).length) t.members[0].role = 'owner';
    return t;
  }
  function user(id) { return USERS.filter(function (u) { return u.id === id; })[0] || { id: id, nm: id, ini: '?' }; }
  function mem(id) { return tk().members.filter(function (m) { return m.id === id; })[0]; }
  function myRole() { var m = mem(D.me); return m ? m.role : 'viewer'; }
  function owner() { return tk().members.filter(function (m) { return m.role === 'owner'; })[0]; }

  var SH = {
    users: USERS, ROLE: ROLE,
    me: function () { return D.me; },
    myId: function () { return D.me; },
    who: function () { return user(D.me); },
    members: function () { return tk().members; },
    roleOf: function (id) { var m = mem(id); return m ? m.role : 'viewer'; },

    can: function (act) {
      var m = mem(D.me); if (!m) return false;
      return (ACT[act] || []).indexOf(m.role) >= 0;
    },
    /* 不给布尔，给"为什么不行 + 怎么才行"，UI 才能把话说清楚 */
    why: function (act) {
      var r = ROLE[myRole()].ti, ow = owner() ? user(owner().id).nm : '负责人';
      if (act === 'import' || act === 'import.auth') {
        return '「' + r + '」不能入库：入库会把数据写进系统，是不可逆动作，只有负责人点。' +
          '本任务负责人是 ' + ow + '。';
      }
      if (act === 'finalize') return '「' + r + '」不能定稿：定稿锁版本，只有负责人点（本任务负责人 ' + ow + '）。';
      if (act === 'rollback') return '「' + r + '」不能回滚，只有负责人能撤自己写的版本。';
      if (act === 'share.manage') return '只有负责人能邀请成员、改角色或转交。';
      if (act === 'q.answer' || act === 'file.upload') return '「' + r + '」只能看和下载；要参与请让负责人把你改成协作。';
      return '当前身份「' + r + '」没有该权限。';
    },
    /* 只允许切到本任务成员：没邀请过的人不在这个任务的权限域里，
       切过去看的是「凭空的第三方」，演示不出真实差异，还会让人以为共享是全局的。 */
    switchMe: function (id) {
      if (!mem(id)) {
        if (global.WB) {
          WB.say('ai', 'AI 助手', '<b>' + esc(user(id).nm) + '</b> 还没被邀请进这个任务，切不过去。' +
            '身份切换只在本任务成员之间进行——先点顶栏<b>「邀请」</b>把 TA 拉进这个任务（协作或只读），' +
            '下拉里才会出现 TA。' +
            '<div class="rc-a"><button class="ra" onclick="SH.open()">去邀请成员</button></div>');
          WB.paintChatNow();
        }
        paint(); return;
      }
      D.me = id; save();
      if (global.TS) TS.render(); else paint();
      if (global.WB) { WB.paintChatNow(); WB.renderF3(); }
    },

    invite: function (id, role) {
      if (!SH.can('share.manage')) return;
      var t = tk();
      if (mem(id)) { SH.setRole(id, role); return; }
      t.members.push({ id: id, role: role || 'member' });
      save(); paint();
      if (global.WB) WB.say('sys', '系统', '已邀请 <b>' + esc(user(id).nm) + '</b>（同租户内）加入本任务，' +
        '身份 <b>' + ROLE[role || 'member'].ti + '</b>——' + ROLE[role || 'member'].d + '。' +
        '<span class="tg">共享按任务隔离，TA 看不到别的任务</span>');
    },
    setRole: function (id, role) {
      if (!SH.can('share.manage') || !ROLE[role]) return;
      var m = mem(id); if (!m || m.role === 'owner') return;
      m.role = role; save(); paint();
      if (global.WB) WB.say('sys', '系统', '<b>' + esc(user(id).nm) + '</b> 在本任务的身份改为 <b>' +
        ROLE[role].ti + '</b>：' + ROLE[role].d + '。');
    },
    remove: function (id) {
      if (!SH.can('share.manage')) return;
      var t = tk();
      t.members = t.members.filter(function (m) { return m.id !== id && m.role !== 'owner'; });
      save(); paint();
    },
    handover: function (id) {
      if (!SH.can('share.manage')) return;
      var t = tk(), me = mem(D.me);
      if (me) me.role = 'member';
      var m = mem(id); if (m) m.role = 'owner';
      save(); paint();
      if (global.WB) WB.say('sys', '系统', '负责人已转交给 <b>' + esc(user(id).nm) +
        '</b>。定稿、入库、回滚与成员管理跟着一起过去，你变成协作。');
    },
    ownerNm: function () { var m = owner(); return m ? user(m.id).nm : '负责人'; },
    ownerId: function () { var m = owner(); return m ? m.id : ''; },
    /* 权限不够时不是失败，是把请求说给负责人听：一个出口，不再做申请-审批流 */
    nag: function (what) {
      if (!global.WB) return;
      WB.say('sys', '系统', '已向负责人 <b>' + esc(SH.ownerNm()) + '</b> 发出<b>' + esc(what) + '</b>请求，' +
        '他打开这个任务就能看到。原型演示可以直接切到负责人身份继续走。');
      WB.paintChatNow();
    },
    askFinalize: function () { SH.nag('定稿'); },

    open: function () { var m = document.getElementById('shMask'); if (m) m.classList.add('show'); panel(); },
    close: function () { var m = document.getElementById('shMask'); if (m) m.classList.remove('show'); },
    menu: function (i, ev) {
      if (ev) { ev.stopPropagation(); ev.preventDefault(); }
      var m = document.getElementById('shMenu');
      if (m && m.getAttribute('data-i') === String(i)) { m.remove(); return; }
      if (m) m.remove();
      var box = document.createElement('div');
      box.id = 'shMenu'; box.className = 'sh-menu';
      box.innerHTML = '<div class="shmi" onclick="SH.pick(' + i + ',1)"><i class="fa fa-user-plus"></i>邀请成员</div>' +
        '<div class="shmi" onclick="SH.pick(' + i + ',2)"><i class="fa fa-link"></i>复制任务链接</div>' +
        '<div class="shmi" onclick="SH.pick(' + i + ',3)"><i class="fa fa-exchange"></i>转交负责人</div>' +
        '<div class="shmi" onclick="SH.pick(' + i + ',4)"><i class="fa fa-inbox"></i>归档任务</div>' +
        '<div class="shmcap">收起后放进<b>设置 › 数据与隐私</b>，随时可放回</div>';
      var r = ev && ev.target ? ev.target.getBoundingClientRect() : { left: 200, bottom: 120 };
      box.style.left = Math.min(r.left, window.innerWidth - 220) + 'px';
      box.style.top = (r.bottom + 6) + 'px';
      document.body.appendChild(box);
      setTimeout(function () { document.addEventListener('click', close, { once: true }); }, 0);
      function close() { var e = document.getElementById('shMenu'); if (e) e.remove(); }
    },
    pick: function (i, k) {
      var e = document.getElementById('shMenu'); if (e) e.remove();
      if (global.TS && TS.idx() !== i) TS.pick(i);
      if (k === 1 || k === 3) SH.open();
      if (k === 2 && global.WB) WB.say('sys', '系统', '任务链接已复制：<code>' +
        location.origin + location.pathname + '?task=' + i + '</code> · 同租户成员点开即进本任务。');
      if (k === 4) {
        if (global.TS && TS.isArch(i)) {
          if (global.WB) WB.say('sys', '系统', '这个任务已经归档了，项目在 <b>设置 › 数据与隐私 › 已归档的任务</b> 里。' +
            '<div class="rc-a"><button class="ra" onclick="TS.openSettings(\'archived\')">打开已归档的任务</button></div>');
          return;
        }
        var nm = global.TS ? TS.all()[i].code : '';
        if (global.TS) TS.archive(i);
        /* 归档不是删除：说清楚收去哪儿、还剩什么、怎么放回来，并把两个动作直接摆在这条回执下面 */
        if (global.WB) WB.say('sys', '系统', '已把 <b>' + esc(nm) + '</b> 归档：从「进行中」收起来了，' +
          '稿件、问答处置、入库回执都保留，点开照样能看、能下载，也不会重跑流水线。' +
          '<div class="rc-a"><button class="ra" onclick="TS.openSettings(\'archived\')">设置 › 数据与隐私 › 已归档的任务</button>' +
          '<button class="ra" onclick="TS.unarchive(' + i + ')">取消归档</button></div>');
      }
    }
  };

  /* ── 顶栏：头像堆 + 邀请 + 身份切换（原型用） ── */
  function bar() {
    var el = document.getElementById('peerBar'); if (!el) return;
    var ms = SH.members();
    el.innerHTML = '<span class="peers">' + ms.slice(0, 4).map(function (m) {
      var u = user(m.id);
      return '<span class="peer' + (m.id === D.me ? ' me' : '') + (m.role === 'owner' ? ' own' : '') +
        '" title="' + esc(u.nm + ' · ' + ROLE[m.role].ti) + '">' + esc(u.ini) + '</span>';
    }).join('') + (ms.length > 4 ? '<span class="peer more">+' + (ms.length - 4) + '</span>' : '') + '</span>' +
      '<span class="shbtn" onclick="SH.open()"><i class="fa fa-user-plus"></i>邀请</span>' +
      /* 下拉只列本任务成员（负责人 + 已邀请的人），不再列出全租户所有人。
         这颗「演示」标是刻意加的：正式页面没有这个控件，你是谁由登录态决定。 */
      '<span class="meTag">演示</span>' +
      '<select class="meSel" data-annotate="ws-mesel" onchange="SH.switchMe(this.value)" ' +
      'title="原型演示：切到本任务已邀请成员的视角看权限差异。正式页面没有这个下拉，你是谁由登录态决定。">' +
      ms.map(function (m) {
        var u = user(m.id);
        return '<option value="' + u.id + '"' + (u.id === D.me ? ' selected' : '') + '>' + esc(u.nm) + '（' +
          esc(ROLE[m.role].ti) + '）' + (m.id === D.me ? ' · 我' : '') + '</option>';
      }).join('') + '</select>' +
      (ms.length > 1 ? '' : '<span class="meTip">邀请后才能切视角</span>');
  }

  function panel() {
    var el = document.getElementById('shBody'); if (!el) return;
    var t = tk(), me = mem(D.me), isOwner = me && me.role === 'owner';
    var rows = t.members.map(function (m) {
      var u = user(m.id);
      return '<div class="shm"><span class="av">' + esc(u.ini) + '</span>' +
        '<span class="nm">' + esc(u.nm) + (m.id === D.me ? '<em>（你）</em>' : '') + '<small>' + esc(u.dept) + '</small></span>' +
        (isOwner && m.role !== 'owner'
          ? '<span class="rl"><select onchange="SH.setRole(\'' + m.id + '\',this.value)">' +
            Object.keys(ROLE).filter(function (k) { return k !== 'owner'; }).map(function (k) {
              return '<option value="' + k + '"' + (m.role === k ? ' selected' : '') + '>' + ROLE[k].ti + '</option>';
            }).join('') + '</select>' +
            '<span class="rm" onclick="SH.remove(\'' + m.id + '\')"><i class="fa fa-times"></i></span></span>'
          : '<span class="rl"><b>' + ROLE[m.role].ti + '</b>' + (m.role === 'owner' ? '<i class="ok">唯一</i>' : '') + '</span>') + '</div>';
    }).join('');
    var rest = USERS.filter(function (u) { return !mem(u.id); });
    var out = '<div class="shsec">本任务成员<span class="n">' + t.members.length + '</span></div>' + rows +
      (isOwner ? '<div class="shsec">邀请同租户成员</div>' +
        (rest.length ? rest.map(function (u) {
          return '<div class="shi"><span class="av">' + esc(u.ini) + '</span><span class="nm">' + esc(u.nm) +
            '<small>' + esc(u.dept) + '</small></span>' +
            '<button class="btn-outline xs" onclick="SH.invite(\'' + u.id + '\',\'member\')">邀请为协作</button>' +
            '<button class="btn-outline xs" onclick="SH.invite(\'' + u.id + '\',\'viewer\')">邀请为只读</button></div>';
        }).join('') : '<div class="shnone">同租户成员都已在任务里</div>') +
        '<div class="shnote"><i class="fa fa-info-circle"></i>邀请只在这一个任务里生效：TA 进来看到的是这条标准的料、' +
        '稿件、问题与留痕，看不到你别的任务。私有化与云部署都只在同租户内共享，本版不做跨租户链接；' +
        '跨客户只共享标准库的元数据与拆解成果，不共享文件本体。</div>'
        : '<div class="shnote"><i class="fa fa-lock"></i>邀请成员、改角色、转交负责人只有负责人能做。' +
        '本任务负责人是 <b>' + esc(SH.ownerNm()) + '</b>。</div>') +
      '<div class="shsec">三种身份分别能做什么</div>' +
      Object.keys(ROLE).map(function (k) {
        return '<div class="shrl"><b>' + ROLE[k].ti + '</b><span>' + ROLE[k].d + '</span>' +
          (k === 'owner' ? '<em>本任务：' + esc(SH.ownerNm()) + '</em>' : '') + '</div>';
      }).join('') +
      (isOwner && t.members.filter(function (m) { return m.role !== 'owner'; }).length
        ? '<div class="shsec">转交负责人</div><div class="shi">' +
          t.members.filter(function (m) { return m.role !== 'owner'; }).map(function (m) {
            return '<button class="btn-outline xs" onclick="SH.handover(\'' + m.id + '\')">转交给 ' + esc(user(m.id).nm) + '</button>';
          }).join('') + '</div><div class="shnote">转交后定稿、入库、回滚与成员管理一起过去，你自己降为协作。</div>'
        : '');
    el.innerHTML = out;
    var h = document.getElementById('shTitle');
    if (h) h.innerHTML = '<span class="ttl">' + (global.TS ? esc(TS.sel().code) : '本任务') +
      ' · 协作与权限</span><span class="me">' + esc(user(D.me).nm) + ' · ' + ROLE[myRole()].ti + '</span>';
  }
  function paint() {
    bar();
    var m = document.getElementById('shMask');
    if (m && m.classList.contains('show')) panel();
  }
  SH.paint = paint;
  SH.panel = panel;
  global.SH = SH;
})(window);
