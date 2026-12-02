/**
 * 建模工作台 · F1/F2/F3 一体
 * 数据 = scripts/excel-contract/contract.py 对 DS 实壁类塑料电缆导管真实转换产出的 C0 待定项（112 条）。
 * 设计依据 docs/ai-workbench-page-design-v0.1.md 第四、五节。
 */
(function (global) {
  'use strict';
  /* v2：问答处置改由「任务自己那份快照」持有（见 save / hydrate），全局桶只留展开态、
     协作授权与演示产物。版本号必须升，否则老浏览器里两个任务的处置还会互相覆盖。 */
  var KEY = 'lims.wb.inbox.v2';
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };
  var SHEET_CN = {
    '05_系统对齐': '系统对齐', '20_样品': '样品', '50_试验项': '试验项', '61_映射明细': '映射明细', '70_测量参数': '测量参数',
    '80_计算参数': '计算参数', 'A1_判定条件': '判定条件', '41_型号规格赋值': '型号规格赋值',
    '90_标称值': '标称值', '60_控制参数': '控制参数', 'B0_采集配置': '采集配置'
  };
  var TASKS = [
    { code: 'DL/T 802.3—2023', nm: '实壁类塑料电缆导管', stage: 2, q: 112, done: 0, st: '校稿中' },
    { code: 'GB/T 12706.2—2020', nm: '中压电力电缆（6kV~30kV）', stage: 1, q: 0, done: 0, st: '待补料' },
    { code: 'EN 50306-2:2020', nm: '铁路机车车辆电缆', stage: 3, q: 0, done: 0, st: '已定稿' }
  ];

  /* dec.c: 命中已有编码的样品 → 'new' 新增一条 / 'patch' 在已有样品上直接改
     dec.s: 停用条目 → 'keep' 保留（默认）/ 'del' 删除 */
  var S = { answers: {}, collapsed: {}, chat: [], run: 0, task: 0, generated: 0, qopen: 0, stage: 'f1', notified: 0, auth: 0, qstage: '', qskip: 0, base: '', dec: { c: {}, s: {} }, rounds: [] };
  function mode(id) { var a = S.answers[id]; return a ? (a.mode || 'answer') : ''; }
  function cnt(f) { var n = 0; for (var k in S.answers) if (f(S.answers[k])) n++; return n; }
  function rawLeft() { var n = 0; RAW.forEach(function (q) { if (!S.answers[q.id]) n++; }); return n; }
  function skipCnt() { return RAW.filter(function (q) { return mode(q.id) === 'skip'; }).length; }
  function aiCnt() { return RAW.filter(function (q) { return mode(q.id) === 'ai'; }).length; }
  var RAW = [], GROUPS = [], SCOPE = [], SCOPE_G = [], MERGE = {};

  /* ── 数据安全第一原则：AI 拆解的数据只新增，不覆盖人工配置 ──
     判定口径 = 样品名称完全一致。命中重名时 AI 另起一条新增记录，
     命名规则：原样品名 + （AI拆解·稿件版本），版本递增、后缀只增不改。
     人工配置的数据 AI 永不删除；要替换由用户自己删，或走「改已入库」（F2 改稿 + F3 重放）。 */
  var SYS_SAMPLES = ['DS实壁类电缆导管_直管', '中压电力电缆_交联聚乙烯绝缘',
    'EN 50382-2 · 无卤低烟阻燃电缆', 'EN 50264-1 · 交联聚烯烃绝缘电缆', '铁路机车用通讯电缆'];
  function bareName(s) { return String(s || '').replace(/^S\d+\s*/, '').replace(/\s*（AI拆解[^）]*）/, '').trim(); }
  function aiName(name, ver) { return bareName(name) + '（AI拆解·' + (ver || 'v1-draft') + '）'; }
  function nameCollisions(t) {
    var list = (t && t.samples) || [];
    return list.filter(function (x) { var n = bareName(x); return SYS_SAMPLES.some(function (y) { return bareName(y) === n; }); });
  }

  /* ── 同因合并：把「某某」这类实例名抹掉后同形的问题并成一条 ── */
  function causeKey(q) { return String(q || '').replace(/「[^」]*」/g, '◎').replace(/\d+/g, 'n').slice(0, 90); }
  function build() {
    var by = {}, order = [];
    RAW.forEach(function (q) {
      var k = q.sheet + '|' + q.col + '|' + causeKey(q.q);
      if (q.lv === '范围') {
        if (!by[k]) { by[k] = { key: k, sheet: q.sheet, col: q.col, rep: q, items: [], scope: 1 }; SCOPE_G.push(by[k]); }
        by[k].items.push(q); SCOPE.push(q); return;
      }
      if (!by[k]) { by[k] = { key: k, sheet: q.sheet, col: q.col, rep: q, items: [] }; order.push(k); }
      by[k].items.push(q);
    });
    SCOPE_G.forEach(function (m) { MERGE[m.rep.id] = idsOf(m); });
    GROUPS = [];
    var gs = {};
    order.forEach(function (k) {
      var m = by[k];
      MERGE[m.rep.id] = idsOf(m);
      if (!gs[m.sheet]) { gs[m.sheet] = { sheet: m.sheet, members: [] }; GROUPS.push(gs[m.sheet]); }
      gs[m.sheet].members.push(m);
    });
  }
  function optsOf(q) {
    var raw = String(q.cand || '').split('、').map(function (s) { return s.trim(); }).filter(Boolean);
    return raw.length ? raw : [];
  }
  function confCls(c) { c = Number(c || 0); return c <= 0 ? 'c0' : c < 0.35 ? 'c1' : c < 0.6 ? 'c2' : 'c3'; }
  function confTxt(c) { c = Number(c || 0); return c <= 0 ? '无来源' : c < 0.35 ? 'AI推断' : c < 0.6 ? '未验证' : '冲突'; }

  function answeredCount(list) { return list.filter(function (q) { return S.answers[q.id]; }).length; }
  function memberAnswered(m) { return answeredCount(m.items); }

  /* ── 渲染 ── */
  /* 顶栏 / 进度条 / 产物卡都跟着「当前选中的任务」走：
     演示任务读实时流水线，其余任务读它自己的存档，互不串台。 */
  /* 两层权限取交集：角色 + 单独授予。没权限就给一句"为什么"，不静默禁用 */
  function ok(act) { return global.SH ? SH.can(act) : true; }
  function noPerm(act) {
    if (!global.SH) return false;
    var oid = SH.ownerId ? SH.ownerId() : '';
    var swap = (oid && oid !== SH.myId())
      ? '<button class="ra" onclick="SH.switchMe(\'' + oid + '\')">切到负责人（原型演示）</button>' : '';
    say('sys', '系统', '<span class="np"><i class="fa fa-user-times"></i>' + SH.why(act) + '</span>' +
      (act === 'import' || act === 'import.auth'
        ? '<div class="rc-a"><button class="ra" onclick="SH.nag(\'入库\')">请负责人入库</button>' + swap + '</div>'
        : act === 'finalize'
          ? '<div class="rc-a"><button class="ra" onclick="SH.nag(\'定稿\')">请负责人定稿</button>' + swap + '</div>' : ''));
    paintChat(); return true;
  }

  /* 切任务 = 把这个任务自己的状态灌进流水线：料、稿件版本、问答处置、对话记录。
     不再有"演示任务能跑、别的任务只读"这回事。 */
  /* 出稿前必须确认完：必答没答完、字段级没处置，都不给出稿。
     不再看"这条挂在谁名下"——去掉指派后，能答题的人都能答，谁先看到谁答 */
  function publishBlock() {
    var un = 0;
    RAW.forEach(function (q) { if (!S.answers[q.id]) un++; });
    return un ? { n: un } : null;
  }
  /* 必答答完 → 自动把字段级摊开并给默认值，不再要人再点一次 */
  function afterAnswer() {
    if (S.qstage !== 'scope') return;
    if (SCOPE.some(function (q) { return !S.answers[q.id]; })) return;
    S.qstage = 'field'; save();
    var blk = publishBlock();
    say('ai', 'AI 助手', '必答答完了。剩下 <b>' + (blk ? blk.n : 0) + '</b> 处字段级我都给了默认值——' +
      '逐条改，或者<b>一键同意系统默认</b>，我就出稿。' +
      '<div class="rc-a"><button class="ra" onclick="WB.adoptAll()">一键同意默认并出稿</button>' +
      '<button class="ra" onclick="WB.goNext(\'any\')">逐条看</button></div>');
    paintChat();
  }

  function hydrate(t) {
    var outs = t.outputs || [];
    var top = outs[0] || {};
    S.generated = outs.length ? 1 : 0;
    S.finalized = /-final/.test(top.ver || '') ? 1 : 0;
    S.imported = top.imported ? 1 : 0;
    S.qopen = t.pend === 'answering' ? 1 : S.generated;
    S.qskip = 0; S.base = '';
    /* 追加问题箱（第 N 轮）也归任务所有：F2/F3 问出来的东西切回来还在，不重发也不丢 */
    S.rounds = Array.isArray(t.rounds) ? t.rounds : [];
    global.ORCver = t.ver || parseInt(String(top.ver || 'v1').replace(/[^0-9]/g, ''), 10) || 1;
    if (S.generated && !/-final/.test(top.ver || '')) S.finalized = 0;
    S.answers = {};
    /* 处置快照归任务所有：任务存过的答案优先，ansN 只给从没跑过的种子任务兜底。
       以前不管存没存过都按 ansN 重播一遍，于是「答完 98 条 → 出稿 → 切走再切回来 / 刷新」
       会退化成稿已出、问题箱还剩 64 条的自相矛盾状态。 */
    var known = {}; RAW.forEach(function (q) { known[q.id] = 1; });
    var saved = (t.answers && typeof t.answers === 'object') ? t.answers : null;
    var hit = !!saved && Object.keys(saved).some(function (k) { return known[k] && saved[k]; });
    if (hit) {
      Object.keys(saved).forEach(function (k) { if (known[k]) S.answers[k] = saved[k]; });
    } else {
      var n = Number(t.ansN || 0), sk = Number(t.skipN || 0), i = 0;
      var ord = RAW.filter(function (q) { return q.lv === '范围'; }).concat(
                RAW.filter(function (q) { return q.lv !== '范围'; }));
      ord.forEach(function (q) {
        if (i >= n) return;
        S.answers[q.id] = { choice: String(q.cand || '').split('、')[0].trim() || '按系统现状', other: '',
          mode: i >= n - sk ? 'skip' : 'answer' }; i++;
      });
    }
    /* 硬不变量：问题箱没清零就不该有稿。真看到「稿已出 + 还有几条没确认」，
       说明出稿那一刻它们是确认过的（旧存档 / 别的入口），按系统默认补齐落定——
       「生成初稿 已出」与「问题箱 N 条待处置」绝不允许同屏。 */
    if (S.generated) {
      RAW.forEach(function (q) {
        if (S.answers[q.id]) return;
        S.answers[q.id] = { choice: String(q.cand || '').split('、')[0].trim() || '按系统现状',
          other: '', batch: 1 };
      });
    }
    // 种子对话是 [谁, 文本] 数组，离开时存下来的是消息对象。
    // 注意数组也是 object，必须用 Array.isArray 分辨，否则 m.at 会拿到原生 Array.prototype.at。
    S.chat = (t.chat || []).map(function (m) {
      if (Array.isArray(m) && m[0] === 'card') return { who: 'ai', name: 'AI 助手', at: '', text: artShell(m[1], {}, 1) };
      if (Array.isArray(m)) {
        var who = m[0] === 'me' ? whoMe() : null;   // 种子脚本里的"我"就是当前这个人
        return { who: m[0], name: who ? who.nm : (NAME[m[0]] || 'AI 助手'),
          ini: who ? who.ini : '', text: m[1], at: m[2] || '' };
      }
      return m && m.text ? { who: m.who, name: m.name || NAME[m.who] || 'AI 助手', text: m.text, at: m.at || '' } : null;
    }).filter(Boolean);
    /* 留痕：任务自己存过的用它自己的；否则从它的稿件版本反推出动作史 */
    if (global.ORC && ORC.loadTraces) {
      var saved = global.TS && TS.tracesOf ? TS.tracesOf() : null;   // 不带参数 = 当前选中任务
      if (saved && saved.length) ORC.loadTraces(saved);
      else {
        var hist = [];
        (t.outputs || []).slice().reverse().forEach(function (o) {
          var fin = /-final/.test(o.ver || '');
          if (!fin) hist.push({ intent: '出稿', kind: 'draft', at: o.at || '', text: '拆解产出 ' + o.ver + '（' + (o.sheets || 23) +
            ' sheet · ' + (o.rows || '') + '）', patches: [], blocks: [], who: 'AI 助手', verLabel: o.ver, d0: '出稿不跑预检' });
          else hist.push({ intent: '定稿', kind: 'finalize', at: o.at || '',
            text: '锁定 ' + o.ver + ' 不可变' + (libRec() ? '，拆解成果与范围级问答回写标准成果库'
              : '（标准成果库里暂无这份标准的建档记录，未回写）'), patches: [], blocks: [], who: '李工 · 负责人', verLabel: o.ver, d0: '真缺陷 0 · 通过' });
          if (o.imported) hist.push({ intent: '入库', kind: 'import', at: o.impAt || o.at || '',
            text: '按定稿分块写入系统 · ' + (t.samples ? t.samples.length : 1) + ' 个样品块 · ' + o.ver,
            patches: [], blocks: (t.samples || []).slice(), who: '李工 · 负责人', verLabel: o.ver, d0: '真缺陷 0 · 通过' });
        });
        ORC.loadTraces(hist);
      }
    }
    /* 种子脚本没写卡片占位时兜底补一张收件箱卡，保证问题看得见 */
    var need = S.qopen || S.generated;
    var has = S.chat.some(function (m) { return /wb-art|问题收件箱/.test(String(m.text || '')); });
    if (need && !has) { OPEN.inbox = 1; S.chat.push({ who: 'ai', name: 'AI 助手', at: '', text: artShell('inbox', {}, 1) }); }
    save();
  }
  var NAME = { ai: 'AI 助手', me: '我', sys: '系统' };
  function paintHeader() {
    var el = document.getElementById('wbDoc'); if (!el) return;
    var left = SCOPE.filter(function (q) { return !S.answers[q.id]; }).length;
    var fLeft = rawLeft(), sk = skipCnt(), ai = aiCnt(), ver = global.ORCver || 1, ro = roundOpen();
    /* 跨任务续改：问答沿用库内沉淀，不再报"剩几处必答"——那 92 条上一个任务已经答完了 */
    if (S.qskip) {
      el.innerHTML = '稿件 <b style="color:#6d28d9">跨任务续改</b> · 起点 <b>' + esc(S.base || '库内已入库版本') + '</b>' +
        (S.generated ? ' · <b>v' + ver + (S.finalized ? '-final 已定稿' : S.imported ? '-final 已入库' : '-draft 待你说改动') + '</b>'
                     : ' · 选「跨任务续改」即跳过 F1，直接 F2 改稿 + F3 入库') +
        ' · 能力裁剪沿用库里那次结果，能力表不用重传';
      var dl = document.getElementById('btnDl'); if (dl) dl.disabled = !S.generated;
      return;
    }
    // 稿件没生成，问题就还不存在——这时候报"7 处必答"是把内存里的种子当结论
    if (!S.generated && !S.finalized && !S.imported) {
      var nf = (global.DEMO && DEMO.list) ? DEMO.list().length : 0;
      var miss = global.TS ? TS.missing() : [];
      el.innerHTML = '稿件 <b style="color:#94a3b8">' + (S.qopen ? '拆解中' : '未开始') + '</b> · ' +
        (miss.length ? '输入 ' + nf + ' 份 · 还缺 ' + esc(miss.join(' / '))
          : S.qopen ? '问题答了一部分，答完才出稿'
          : (nf ? '输入 ' + nf + ' 份 · 可以开始拆解' : '等待上传检测能力表与标准文件'));
      return;
    }
    // 顶栏只报一个主状态，按流水线取最高位：已入库 > 已定稿 > 已生成 > 未生成
    var top = (global.TS ? (TS.sel().outputs || [])[0] : null) || {};
    var vlab = top.ver || 'v' + ver + (S.finalized ? '-final' : '-draft');
    var main = S.imported ? '<b style="color:#6d28d9">' + esc(vlab) + (S.imported === 2 ? ' 已重放' : ' 已入库') + (ai ? '（自决 ' + ai + ' 处已通知）' : '') + '</b>'
      : S.finalized ? '<b style="color:#15803d">' + esc(vlab) + ' 已定稿</b>'
      : S.generated ? '<b style="color:#15803d">' + esc(vlab) + ' 已生成</b>'
      : '<b style="color:#1e293b">未生成</b>';
    var tail = S.imported
      ? (fLeft || sk ? ' · <span style="color:#b45309">仍有 ' + (fLeft + sk) + ' 处未闭环，下次入库会再拦</span>' : ' · 待定项已闭环')
      : (left ? ' · 范围级剩 ' + left + ' 处必答'
        : (fLeft ? ' · 未处置 ' + fLeft + ' 处'
          : (ro ? ' · 追加问题 <b class=warn>' + ro + '</b> 条待裁决'
            : (sk ? ' · 跳过 ' + sk + ' 处待 F3 再问' : ' · 待定项已清零'))));
    el.innerHTML = '稿件 ' + main + tail;
    var dl = document.getElementById('btnDl'); if (dl) dl.disabled = !S.generated;
  }

  function renderInbox() {
    paintHeader();
    if (S.qskip) {
      var s9 = document.getElementById('wbStats');
      if (s9) s9.innerHTML = '<span class="wb-stat"><i class="fa fa-fast-forward"></i>跨任务续改 · 跳过 F1 拆解与问题确认</span>' +
        '<span class="wb-stat">问答沿用库内 <b>' + esc(S.base || 'vN-final') + '</b> 的沉淀</span>';
      var sc9 = document.getElementById('wbScope');
      if (sc9) sc9.innerHTML = '<div class="empty-q"><i class="fa fa-fast-forward"></i><b>这次不重新提问</b>' +
        '这份标准在库里已经拆过并入库（' + esc(S.base || 'vN-final') + '），92 条问答已经沉淀在标准成果库里。' +
        '要改数据直接说改动，或者线下改完传回来；想从头重拆一遍就说「重新拆解」。</div>';
      var gr9 = document.getElementById('wbGroups'); if (gr9) gr9.innerHTML = '';
      var gh9 = document.getElementById('wbGroupsHead'); if (gh9) gh9.innerHTML = '';
      var bk9 = document.getElementById('wbBlock');
      if (bk9) { bk9.innerHTML = '跳过 · 复用库内问答'; bk9.className = 'wb-block clear'; }
      var br9 = document.getElementById('btnRun'); if (br9) { br9.disabled = true; br9.textContent = '生成稿件 v1-draft'; }
      gate(0, '');
      return;
    }
    if (!S.qopen && !S.generated) {                  // 问题还没抛出来，别把内存里的种子当结论
      var s0 = document.getElementById('wbStats');
      var nf0 = (global.DEMO && DEMO.list) ? DEMO.list().length : 0, ms0 = TS.missing();
      if (s0) s0.innerHTML = '<div class="wb-prog"><i style="width:' + (nf0 && !ms0.length ? 12 : 0) + '%"></i></div>' +
        '<span class="wb-prog-lab"><b>0</b> / 0 已处置</span>' +
        (ms0.length ? '<span class="wb-stat alert"><i class="fa fa-exclamation-triangle"></i>缺 ' + esc(ms0.join(' / ')) + '</span>'
                    : '<span class="wb-stat"><i class="fa fa-inbox"></i>还没有问题</span>');
      var sc0 = document.getElementById('wbScope');
      if (sc0) sc0.innerHTML = '<div class="empty-q"><i class="fa fa-inbox"></i><b>' +
        (ms0.length ? '还缺 ' + esc(ms0.join(' / ')) : '还没有问题') + '</b>' +
        (ms0.length ? '补齐检测依据标准文件才会开始拆，拆完才会生成问题' : '说「生成初版稿件」我就开始拆，拆的过程里会把拿不准的转成问题') +
        '</div>';
      var gr0 = document.getElementById('wbGroups'); if (gr0) gr0.innerHTML = '';
      var bk0 = document.getElementById('wbBlock');
      if (bk0) { bk0.innerHTML = ms0.length ? '缺输入 · 问不了' : '还没开始拆'; bk0.className = 'wb-block'; }
      var br0 = document.getElementById('btnRun');
      if (br0) { br0.disabled = true; br0.textContent = ms0.length ? '补齐输入后可生成' : '生成稿件 v1-draft'; }
      return;
    }
    var br = document.getElementById('btnRun'); if (br) br.textContent = '生成稿件 v1-draft';
    var scopeLeft = SCOPE.filter(function (q) { return !S.answers[q.id]; }).length;
    var skipN = skipCnt();
    var fieldAll = [], GROUPED = [];
    GROUPS.forEach(function (g) { g.members.forEach(function (m) { m.items.forEach(function (q) { fieldAll.push(q); }); }); });
    var fAns = answeredCount(fieldAll);

    statsInto(document.getElementById('wbStats'), scopeLeft, answeredCount(fieldAll), SCOPE.length + fieldAll.length);

    document.getElementById('wbBlock').innerHTML = scopeLeft
      ? '范围级 ' + scopeLeft + ' 条必答' : '范围级已答完';
    document.getElementById('wbBlock').className = 'wb-block' + (scopeLeft ? '' : ' clear');
    var unAll = RAW.filter(function (q) { return !S.answers[q.id]; }).length;
    gate(unAll, unAll ? ('还有 ' + unAll + ' 条没确认（含必答 ' + scopeLeft + ' 条），确认完才能出稿') : '');
    /* 页内不再摊开稿件，定稿入口就放在收件箱底部：出稿前是"生成稿件"，出稿后换成"按这一版定稿" */
    var bf = document.getElementById('btnFinal'), br2 = document.getElementById('btnRun');
    if (bf && br2) {
      if (S.generated) {
        bf.style.display = ''; bf.textContent = S.finalized ? '已定稿 · 下载定稿' : '按这一版定稿 v' + (global.ORCver || 1) + '-final';
        bf.onclick = S.finalized ? function () { var f = global.DEMO ? DEMO.download() : null; if (f) { var a = document.createElement('a'); a.href = f.url; a.download = f.name; a.click(); } } : WB.finalize;
        bf.className = 'btn-save' + (S.finalized ? ' done' : '');
        br2.style.display = 'none';
      } else { bf.style.display = 'none'; br2.style.display = ''; br2.textContent = '生成稿件 v1-draft'; }
    }
    var gh = document.getElementById('wbGroupsHead');
    if (gh) gh.innerHTML = fieldHeadHtml();

    document.getElementById('wbScope').innerHTML =
      SCOPE_G.map(scopeCard).join('') || '<div class="wb-hint">本次没有范围级问题。</div>';
    document.getElementById('wbGroups').innerHTML = GROUPS.map(groupCard).join('');
  }
  /* 字段级总闸口：一个按钮管全部，不用一组一组点 */
  function fieldHeadHtml() {
    var fieldAll = [];
    GROUPS.forEach(function (g) { g.members.forEach(function (m) { m.items.forEach(function (q) { fieldAll.push(q); }); }); });
    var un = fieldAll.filter(function (q) { return !S.answers[q.id]; }).length;
    var sk = fieldAll.filter(function (q) { return mode(q.id) === 'skip'; }).length;
    if (!fieldAll.length) return '';
    return '<div class="fg-head' + (un ? '' : ' clear') + '"><b>非必答（字段级）' + fieldAll.length + ' 处</b>' +
      '<span>' + (un ? '<b class="warn-n">' + un + '</b> 处还没确认' : '已全部确认' + (sk ? '（其中 ' + sk + ' 处显式跳过，F3 再问）' : '')) + '</span>' +
      (un ? '<button class="btn-save" data-annotate="ws-adoptfield" onclick="WB.adoptAll()">一键采用全部默认值并出稿</button>'
          : '<button class="btn-save" onclick="DEMO.publish()">生成稿件 v1-draft</button>') +
      '</div>';
  }
  function render(keep) { renderInbox(); renderF1u(); paintChat(keep); }
  /* 统计条单独重算：卡片外的东西，改了不动输入焦点 */
  function statsInto(el, scopeLeft, fAns, total) {
    if (!el) return;
    var done = SCOPE.length - scopeLeft + fAns;
    el.innerHTML =
      '<div class="wb-prog"><i style="width:' + (total ? Math.round(done * 100 / total) : 0) + '%"></i></div>' +
      '<span class="wb-prog-lab"><b>' + done + '</b> / ' + total + ' 已处置</span>' +
      (scopeLeft ? '<span class="wb-stat alert"><i class="fa fa-lock"></i><b>' + scopeLeft + '</b> 条必答</span>' : '') +
      (skipCnt() ? '<span class="wb-stat alert"><i class="fa fa-clock-o"></i><b>' + skipCnt() + '</b> 条待 F3</span>' : '') +
      (aiCnt() ? '<span class="wb-stat alert"><i class="fa fa-magic"></i><b>' + aiCnt() + '</b> 处 AI 自决</span>' : '') +
      (S.generated ? '<span class="wb-stat alert" style="color:var(--ok);background:var(--ok-soft)"><i class="fa fa-check"></i><b style="color:var(--ok)">v' + (global.ORCver || 1) + '</b> 稿件</span>' : '') +
      (S.imported ? '<span class="wb-stat alert" style="color:var(--acc);background:var(--acc-soft)"><i class="fa fa-database"></i><b style="color:var(--acc)">已入库</b></span>' : '');
  }
  function fieldAnswered() {
    var all = []; GROUPS.forEach(function (g) { g.members.forEach(function (m) { m.items.forEach(function (q) { all.push(q); }); }); });
    return answeredCount(all);
  }
  /* 只刷数字与进度节点，不重绘对话、不搬卡片：正在输入时也能安全调用 */
  function statsOnly() {
    var sl = SCOPE.filter(function (q) { return !S.answers[q.id]; }).length;
    statsInto(document.getElementById('wbStats'), sl, fieldAnswered(), SCOPE.length + RAW.length - SCOPE.length);
    paintHeader(); renderArtNav();
  }
  /* 收件箱内容 + 卡片副本一起刷新（用于点选项这类不新增对话消息的操作），
     但不重建消息，所以视口留在原地 */
  function syncInbox() {
    renderInbox(); paintHeader(); syncSlots(); renderArtNav();
  }
  function stat(lab, val, cls, sub) {
    return '<div class="wb-stat">' + lab + '<b class="' + cls + '">' + esc(val) + '</b>' +
      '<span style="font-size:11px">' + esc(sub) + '</span></div>';
  }
  function scopeCard(m) {
    var q = m.rep, a = S.answers[q.id], o = optsOf(q), multi = m.items.length > 1;
    return '<div class="wb-group wb-scope' + (a ? ' clear' : '') + '" data-q="' + esc(q.id) + '" style="margin-bottom:8px">' +
      '<div class="wb-gb" style="padding-top:10px">' +
      '<div class="wb-q-h"><div class="wb-q-t">' + esc(q.q) + '</div>' +
      (multi ? '<span class="wb-merge" onclick="WB.rows(\'' + esc(m.key) + '\')">同因合并 ' + m.items.length + ' 条 ▾</span>' : '') +
      '<span class="wb-conf ' + confCls(q.conf) + '" data-annotate="ws-conf">' + confTxt(q.conf) + '</span></div>' +
      (multi ? '<div class="wb-rows" id="rows_' + esc(m.key) + '">' +
        m.items.map(function (x) { return '<code>' + esc(x.row) + ' · ' + esc(x.col) + '</code>'; }).join('') + '</div>' : '') +
      optRow(q, o) + qFoot(q) + '</div></div>';
  }
  function groupCard(g) {
    var total = 0, ans = 0;
    g.members.forEach(function (m) { total += m.items.length; ans += memberAnswered(m); });
    var col = S.collapsed[g.sheet];
    var vis = 0; g.members.forEach(function (m) { vis += m.items.length; });
    return '<div class="wb-group' + (col ? ' collapsed' : '') + (vis ? '' : ' fo') + '">' +
      '<div class="wb-gh" onclick="WB.toggle(\'' + esc(g.sheet) + '\')">' +
      '<i class="fa fa-caret-down caret"></i><span class="sh">' + esc(g.sheet) + '</span>' +
      '<span class="cn">' + (SHEET_CN[g.sheet] || '') + ' · ' + g.members.length + ' 类问题 / ' + total + ' 处</span>' +
      '<div class="prog"><i style="width:' + (total ? Math.round(ans * 100 / total) : 0) + '%"></i></div>' +
      '<span class="cn" id="gn_' + esc(g.sheet) + '">' + ans + '/' + total + '</span>' +
      '<button class="btn-outline" style="font-size:11.5px;padding:2px 9px" onclick="WB.adoptGroup(event,\'' + esc(g.sheet) + '\')">整组采纳默认值</button>' +
      '</div><div class="wb-gb">' + g.members.map(memberCard).join('') + '</div></div>';
  }
  function memberCard(m) {
    var q = m.rep, multi = m.items.length > 1, a = S.answers[q.id];
    var o = optsOf(q);
    return '<div class="wb-q' + (a ? ' answered' : '') + '" id="q_' + esc(q.id) + '" data-q="' + esc(q.id) + '">' +
      '<div class="wb-q-h"><div class="wb-q-t">' + esc(q.q) + '</div>' +
      (multi ? '<span class="wb-merge" onclick="WB.rows(\'' + esc(m.key) + '\')">涉及 ' + m.items.length + ' 处 ▾</span>' : '') +
      '<span class="wb-conf ' + confCls(q.conf) + '">' + confTxt(q.conf) + '</span></div>' +
      (multi ? '<div class="wb-rows" id="rows_' + esc(m.key) + '">' +
        m.items.map(function (x) { return '<code>' + esc(x.row) + ' · ' + esc(x.col) + '</code>'; }).join('') + '</div>' : '') +
      optRow(q, o) + qFoot(q) + '</div>';
  }
  function optInner(q, o) {
    var a = S.answers[q.id];
    if (!o.length) {
      return '<div class="wb-other show" style="margin-top:9px"><input placeholder="无候选项，直接回答：" value="' +
        esc(a ? a.other : '') + '" oninput="WB.other(\'' + esc(q.id) + '\',this.value)" /></div>';
    }
    return '<div class="wb-opts">' + o.map(function (x, i) {
      var chk = a ? (a.choice === x && !a.other) : false;
      return '<label class="wb-opt"><input type="radio" name="o_' + esc(q.id) + '" ' + (chk ? 'checked' : '') +
        ' onchange="WB.pick(\'' + esc(q.id) + '\',\'' + esc(x).replace(/'/g, '') + '\')" />' + esc(x) +
        (i === 0 ? '<span class="def">默认</span>' : '') + '</label>';
    }).join('') +
      '<label class="wb-opt wb-opt-other" data-annotate="ws-other"><input type="radio" name="o_' + esc(q.id) + '" ' + (a && a.other ? 'checked' : '') +
      ' onchange="WB.otherOn(\'' + esc(q.id) + '\')" />其他' +
      '<input class="oth" id="oth_' + esc(q.id) + '" placeholder="自己写一条：" value="' + esc(a ? a.other : '') +
      '" oninput="WB.otherFill(\'' + esc(q.id) + '\',this.value,this)" ' +
      'onclick="this.parentNode.querySelector(\'input[type=radio]\').checked=true" /></label></div>';
  }
  function optRow(q, o) { return optInner(q, o); }
  function qFoot(q) {
    var a = S.answers[q.id];
    return '<div class="wb-q-f"><span class="src">' + esc(q.src) + '</span>' +
      '<span class="wb-loc" onclick="WB.loc(\'' + esc(q.sheet) + '\',\'' + esc(q.row) + '\',\'' + esc(q.col) + '\')">这一格在哪</span>' +
      (a && a.mode !== 'skip'
        ? '<span class="wb-ans"><i class="fa fa-check"></i> ' + esc(a.other || a.choice) + '</span>' +
          (a.mode === 'ai' ? '<span class="wb-ai">AI 自决落库</span>' : '') +
          (a.fromLib ? '<span class="wb-lib" title="上一个任务里人工确认过的答案，本次续改直接沿用">沿用库内确认</span>' : '')
        : (a ? '<span class="wb-skip">已跳过 · F3 会再问一次</span>' : '<span style="color:#cbd5e1">未处置</span>')) +
      '<span class="wb-undo" onclick="WB.undo(\'' + esc(q.id) + '\')">撤销</span>' +
      (a || q.lv === '范围' ? '' : '<span class="wb-skipbtn" data-annotate="ws-skip" onclick="WB.skip(\'' + esc(q.id) + '\')">跳过</span>') +
      (q.lv === '范围' && !a ? '<span class="wb-must" data-annotate="ws-must">必答 · 不可跳过</span>' : '') + '</div>';
  }
  /* keep=true：在收件箱里点选项、展开收起、整组采纳时，只刷新内容，
     不许把视口甩到页面最下方（用户正在逐条答，跳走就找不到位置了）。 */
  function paintChat(keep) {
    var b = document.querySelector('.wb-conv') || document.querySelector('.wb-body');
    var y = b ? b.scrollTop : 0;
    var el = document.getElementById('wbChat');
    el.innerHTML = S.chat.map(chatRow).join('');
    remount(); renderArtNav();
    if (b) b.scrollTop = keep ? y : b.scrollHeight;
  }
  var AV = { ai: '<i class="fa fa-magic"></i>', sys: '<i class="fa fa-circle-notch"></i>' };
  function chatRow(c) {
    var av = c.who === 'me' ? '<span class="av who">' + esc(c.ini || (c.name || '我').slice(0, 1)) + '</span>'
      : '<span class="av">' + (AV[c.who] || 'AI') + '</span>';
    var head = c.who === 'ai' ? '' : '<div class="who">' + esc(c.name) + (c.at ? ' · ' + esc(c.at) : '') + '</div>';
    return '<div class="wb-msg ' + c.who + '">' + av + '<div class="col">' + head +
      '<div class="bd">' + c.text + '</div></div></div>';
  }

  /* ── 交互 ── */
  function idsOf(m) { return m.items.map(function (x) { return x.id; }); }
  function groupOf(id) { return MERGE[id] || [id]; }
  function allMembers() { var a = []; GROUPS.forEach(function (g) { a = a.concat(g.members); }); return a; }
  function now() { var d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  /* 库里到底有没有这份标准的档：回执只能说真话。
     回写只在有档时发生；没建档时说「已回写」就是编的。 */
  function libRec() {
    if (!global.STDLib || !global.TS) return null;
    try { return STDLib.get(TS.sel().code); } catch (e) { return null; }
  }
  function libTail(kind) {
    if (libRec()) {
      return '拆解成果已回写标准成果库' + (kind === 'import' ? '，复用记录与变更记录已追加。' : '。');
    }
    return '标准成果库里还没有 <code>' + esc(global.TS ? TS.sel().code : '') +
      '</code> 的建档记录，这次<b>没有回写</b>——要先上传这份正文建档才谈得上复用；' +
      '稿件、问答处置与入库回执本身不受影响。';
  }
  /* 拆解成果是复利来源：生成 / 定稿 / 入库都必须回写标准成果库，两边读写同一份数据 */
  function writeback(kind) {
    if (!global.STDLib) return;
    /* 用任务的标准号，不用文件名形态：库那边按「DL/T802.3-2023」建键，
       fileCode() 给的是「DLT-802.3-2023」，两边永远对不上——回写其实一次都没落过。 */
    var code = (global.TS ? TS.sel().code : ((global.WBTasks && WBTasks[0] && WBTasks[0].code) || ''));
    var st = (global.SHEET_SEED || {}), cnt = function (sh) { return (st[sh] && st[sh].rows.length) || 0; };
    var nparam = cnt('60_控制参数') + cnt('70_测量参数') + cnt('80_计算参数') + cnt('90_标称值');
    var cover = '2 个样品 / 8 个型号 / ' + (st.tests ? Object.keys(st.tests).length : 16) + ' 个试验项 / ' +
      nparam + ' 个参数 / ' + cnt('A1_判定条件') + ' 条判定条件';
    var qa = RAW.filter(function (q) { return q.lv === '范围' && S.answers[q.id]; })
      .map(function (q) { var a = S.answers[q.id]; return { q: q.q.slice(0, 40), a: a.other || a.choice }; });
    var ver = 'v' + (global.ORCver || 1) + '-' + (kind === 'draft' ? 'draft' : 'final');
    var rec = null;
    if (kind === 'draft') rec = STDLib.onDraft(code, { ver: ver, cover: cover, precheck: '真缺陷 0 · 阻断 0', open: RAW.length });
    else if (kind === 'final') rec = STDLib.onFinalize(code, { ver: ver, by: '李工（业务专家）', precheck: '真缺陷 0 · 阻断 0', qa: qa });
    else rec = STDLib.onImport(code, { tenant: '迈特诺技术股份有限公司检测中心', deploy: '云部署',
      ver: ver, blocks: 2, rows: nparam + cnt('A1_判定条件') + cnt('A2_结论映射') + cnt('61_映射明细'), how: '首次拆解' });
    if (rec) {
      say('sys', '系统', '已回写<b>标准成果库</b>：' + esc(code) + ' 的拆解成果更新为 <b>' + esc(ver) + '</b>' +
        (kind === 'import' ? '，复用记录与变更记录已追加' : kind === 'final' ? '，沉淀范围级问答 ' + qa.length + ' 条（下次拆同一份标准直接跳过）' : '，待定项 ' + RAW.length + ' 条') +
        ' <span class="wb-loc" onclick="window.open(\'standard-library.html\')">打开标准成果库看</span>');
    }
  }
  function whoMe() { return global.SH ? SH.who() : { nm: '你', ini: '我' }; }
  function say(who, name, text) {
    var m = { who: who, name: who === 'me' ? whoMe().nm : name, text: text, at: now() };
    if (who === 'me') m.ini = whoMe().ini;
    S.chat.push(m); return m;
  }

  /* 只重画一张卡与相关计数，避免整树重渲染丢滚动位置与焦点（112 条规模下必须） */
  function paintCard(id) {
    var q = RAW.filter(function (x) { return x.id === id; })[0];
    var card = document.getElementById('q_' + id), box = card;
    if (!card) {  // 范围级卡没有 id，退化为找它所在容器
      var sc = document.querySelectorAll('#wbScope .wb-group');
      for (var i = 0; i < sc.length; i++) {
        if (sc[i].innerText.indexOf(q.q.slice(0, 18)) >= 0) { box = sc[i]; card = sc[i]; break; }
      }
    }
    if (box) {
      var a = S.answers[id];
      box.classList.toggle('answered', !!a && a.mode !== 'skip');
      box.classList.toggle('clear', !!a && box.parentNode.id === 'wbScope');
      var f = box.querySelector('.wb-q-f'); if (f) f.innerHTML = qFoot(q);
      if (box) box.classList.toggle('skipped', !!a && a.mode === 'skip');
      var wrap = box.querySelector('.wb-opts') || box.querySelector('.wb-other');
      if (wrap) { var tmp = document.createElement('div'); tmp.innerHTML = optInner(q, optsOf(q));
        wrap.parentNode.replaceChild(tmp.firstChild, wrap); }
      var inp = box.querySelector('.wb-other input'); if (inp) inp.value = a ? (a.other || '') : '';
    }
    if (q.lv === '范围') { renderScopeMeta(); return; }
    // 组进度
    var grp = card && card.closest ? card.closest('.wb-group') : null;
    if (grp) {
      var sh = grp.querySelector('.sh'), sheet = sh ? sh.textContent : '';
      var g2 = GROUPS.filter(function (x) { return x.sheet === sheet; })[0];
      if (g2) {
        var t = 0, an = 0;
        g2.members.forEach(function (m) { t += m.items.length; an += memberAnswered(m); });
        var prog = grp.querySelector('.prog i'); if (prog) prog.style.width = (t ? Math.round(an * 100 / t) : 0) + '%';
        var num = document.getElementById('gn_' + sheet); if (num) num.textContent = an + '/' + t;
      }
    }
    refreshMeta();
  }
  function renderScopeMeta() {
    var left = SCOPE.filter(function (q) { return !S.answers[q.id]; }).length;
    document.getElementById('wbBlock').innerHTML = left
      ? '<i class="fa fa-exclamation-circle"></i><b>范围级还有 ' + left + ' 条未回答，稿件不能生成。</b>范围级决定输出结构，不允许跳过。'
      : '<i class="fa fa-check-circle"></i>范围级已全部回答，可以生成稿件 v1-draft 了。';
    document.getElementById('wbBlock').className = 'wb-block' + (left ? '' : ' clear');
    gate(left, '先回答 ' + left + ' 条必答');
    var st = document.querySelectorAll('#wbStats .wb-stat');
    if (st[0]) st[0].innerHTML = (left ? '范围级待答' : '范围级已答') + '<b class="' + (left ? 'warn' : 'ok') + '">' +
      (SCOPE.length - left) + ' / ' + SCOPE.length + '</b><span style="font-size:11px">' +
      SCOPE_G.length + ' 类问题</span>';
    refreshMeta();
  }
  function refreshMeta() {
    var fieldAll = []; GROUPS.forEach(function (g) { g.members.forEach(function (m) { m.items.forEach(function (q) { fieldAll.push(q); }); }); });
    var fAns = answeredCount(fieldAll), cards = GROUPS.reduce(function (a, g) { return a + g.members.length; }, 0);
    var st = document.querySelectorAll('#wbStats .wb-stat');
    if (st[1]) st[1].innerHTML = '字段级已答<b class="' + (fAns === fieldAll.length ? 'ok' : '') + '">' + fAns + ' / ' + fieldAll.length +
      '</b><span style="font-size:11px">' + GROUPS.length + ' 张 sheet</span>';
    if (st[3]) st[3].innerHTML = '已跳过待 F3 再问<b class="' + (skipCnt() ? 'warn' : '') + '">' + skipCnt() +
      '</b><span style="font-size:11px">延迟决策，不阻塞出稿</span>';
    if (st[4]) st[4].innerHTML = 'AI 自决落库<b>' + aiCnt() + '</b><span style="font-size:11px">二次仍跳过，已生成自决清单</span>';
    paintHeader();
  }

  /* ════════ 产物卡：F1/F2/F3 变成对话里可展开的对象 ════════ */
  var ARTS = {
    upload: { ic: 'fa-upload', ti: '上传与拆解', stage: 'wbF1u', sum: function () {
        var n = (global.DEMO && DEMO.list) ? DEMO.list().length : 0, ms = global.TS ? TS.missing() : [];
        return ms.length ? '还缺 ' + ms.join(' / ') : (n ? n + ' 份料已齐' : '未上传'); } },
    inbox:  { ic: 'fa-inbox', ti: '问题收件箱', stage: 'wbInbox', sum: function () {
        if (!S.qopen && !S.generated) return '未开始';
        var l = WB.unanswered ? WB.unanswered() : 0, s = WB.scopeLeft ? WB.scopeLeft() : 0;
        return l ? l + ' 条待处置' + (s ? ' · 其中 ' + s + ' 条必答' : '') : '已全部处置'; } },
    f3:     { ic: 'fa-database', ti: '预检与入库', stage: 'wbF3', sum: function () {
        return S.imported ? '已入库' : S.finalized ? '待入库' : '不可入库'; } }
  };
  var OPEN = {};
  function artShell(kind, opt, open) {
    var a = ARTS[kind]; if (!a) return '';
    opt = opt || {}; if (open) OPEN[kind] = 1;
    return '<div class="wb-art' + (OPEN[kind] ? ' open' : '') + (opt.cls ? ' ' + opt.cls : '') + '" id="art_' + kind + '">' +
      '<div class="wb-art-h" onclick="WB.toggleArt(\'' + kind + '\')">' +
      '<span class="ic"><i class="fa ' + a.ic + '"></i></span><span class="ti">' + esc(opt.ti || a.ti) + '</span>' +
      '<span class="su">' + esc(opt.su != null ? opt.su : a.sum()) + '</span><span class="sp"></span>' +
      (opt.pin ? '<span class="pin">' + esc(opt.pin) + '</span>' : '') +
      '<i class="fa fa-chevron-right caret"></i></div>' +
      '<div class="wb-art-b"><div data-mount="' + kind + '"></div></div></div>';
  }
  /* 产物内容不搬节点：真实节点常驻 #dock，展开位只放副本。
     搬进对话消息会被下一次 paintChat 连根销毁 —— 这个坑踩过两次。 */
  function syncSlots() {
    var hosts = [];
    Object.keys(ARTS).forEach(function (k) {
      var card = document.getElementById('art_' + k);
      if (card && card.classList.contains('open')) {
        var slot = card.querySelector('[data-mount="' + k + '"]');
        if (slot) hosts.push([slot, k]);
      }
    });
    hosts.forEach(function (h) {
      var stage = document.getElementById(ARTS[h[1]].stage);
      if (!stage) return;
      /* 副本剥掉 id：否则 getElementById 会命中对话里的那份，写入全跑偏 */
      h[0].innerHTML = stage.innerHTML.replace(/\s+id="[^"]*"/g, '');
    });
  }
  var BUSY = false;
  function remount() { if (BUSY) return; BUSY = true; try { syncSlots(); } finally { BUSY = false; } }
  function renderStage(k) {
    if (k === 'inbox') renderInbox();
    else if (k === 'f3') renderF3();
    else if (k === 'upload') renderF1u();
    syncSlots();
  }
  /* 左下只有一套：进度节点。产物卡该不该展开，由节点状态自己说 */
  function renderArtNav() { if (global.TS && TS.progress) TS.progress(); }
  var _wb = {
    toggleArt: function (k) { OPEN[k] = !OPEN[k]; var c = document.getElementById('art_' + k);
      if (c) c.classList.toggle('open', !!OPEN[k]); renderStage(k); renderArtNav(); },
    openArt: function (k) {
      OPEN[k] = 1;                       // 先置展开，否则新生成的卡片是折叠态、副本不会同步
      var c = document.getElementById('art_' + k);
      if (!c) { say('ai', 'AI 助手', artShell(k, {})); paintChat(); renderStage(k); }
      else { c.classList.add('open'); renderStage(k); c.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
      renderArtNav();
    },
    jumpArt: function (k) { WB.openArt(k); },
    /* 右侧只剩「文件 / 预览」两页，收起就是回到文件页签 */
    closeSide: function () {
      if (global.TS) TS.tab('files');
      syncSlots();
    }
  };
  var WB = {
    toggle: function (sh) { S.collapsed[sh] = !S.collapsed[sh]; save(); render(true); },
    rows: function (k) {
      /* 展开/收起是纯本地状态，别重绘对话，否则视口会被甩到底 */
      var e = document.querySelectorAll('#rows_' + CSS.escape(k));
      if (!e.length) { var one = document.getElementById('rows_' + k); if (one) one.classList.toggle('show'); return; }
      [].forEach.call(e, function (x) { x.classList.toggle('show'); });
    },
    pick: function (id, v) {
      var q = RAW.filter(function (x) { return x.id === id; })[0];
      groupOf(id).forEach(function (x) { S.answers[x] = { choice: v, other: '', mode: 'answer' }; });
      /* 选答案就是选答案，不在对话里冒充一条人工发言：卡片上已经写了落定值 */
      save(); paintCard(id); syncInbox();
      afterAnswer(id);
    },
    otherOn: function (id) {
      groupOf(id).forEach(function (x) { S.answers[x] = { choice: '', other: '', open: 1 }; });
      save();
      /* 只把焦点交给"其他"后面的输入框，不重绘整页 */
      var box = document.getElementById('q_' + id) || document.getElementById('oth_' + id);
      var inp = box ? box.querySelector('.wb-other input') : null;
      if (inp) { inp.focus(); }
      var f = document.querySelector('#q_' + id + ' .wb-q-f'); if (f) f.innerHTML = qFoot(RAW.filter(function (x) { return x.id === id; })[0]);
    },
    /* 输入即作答：不用先点单选，也不用重绘整页 */
    otherFill: function (id, v, el) {
      var val = String(v || '');
      groupOf(id).forEach(function (x) {
        S.answers[x] = S.answers[x] || { choice: '', other: '', open: 1 };
        S.answers[x].other = val; S.answers[x].open = 1;
        if (!val) delete S.answers[x];
      });
      save();
      var q = RAW.filter(function (x) { return x.id === id; })[0];
      /* 只就地更新这一条的落定状态与统计数字，不搬卡片，输入焦点不丢。
         对话里的卡片是副本、id 被剥掉了，所以优先用事件元素往上找。 */
      var card = el && el.closest ? (el.closest('.wb-q') || el.closest('.wb-group')) : null;
      if (card) { var cf = card.querySelector('.wb-q-f'); if (cf) cf.innerHTML = qFoot(q); }
      else {
        var fs = document.querySelectorAll('#q_' + id + ' .wb-q-f, #wbScope .wb-q-f');
        [].forEach.call(fs, function (f) {
          var t = f.parentNode && f.parentNode.querySelector('.wb-q-t');
          if (q && t && t.textContent.slice(0, 12) === String(q.q).slice(0, 12)) f.innerHTML = qFoot(q);
        });
      }
      statsOnly();
    },
    other: function (id, v) {
      groupOf(id).forEach(function (x) {
        S.answers[x] = S.answers[x] || { choice: '', other: '', open: 1 };
        S.answers[x].other = v; S.answers[x].open = 1;
      });
      save();
      var f = document.getElementById('q_' + id);
      if (f) { var b = f.querySelector('.wb-q-f'); if (b) b.innerHTML = qFoot(RAW.filter(function (x) { return x.id === id; })[0]); }
    },
    skip: function (id) {
      var q = RAW.filter(function (x) { return x.id === id; })[0];
      if (q && q.lv === '范围') {
        say('sys', '系统', '<b>范围级问题不能跳过。</b>它决定最终输出的结构（拆几个任务、型号归谁、试验项挂哪层），' +
          '交给 AI 自决等于把整块数据的层级押上去，回改要推翻已入库内容。请回答，或补料后再回答。<span class="tg">V24b</span>');
        render(); return;
      }
      var n = groupOf(id).length;
      groupOf(id).forEach(function (x) { S.answers[x] = { choice: '', other: '', mode: 'skip' }; });
      mini('skip', n, { v: (optsOf(q)[0] || '—'), c: n });
      save(); render(true); paintSkipCard(); syncSlots();
    },
    undo: function (id) {
      groupOf(id).forEach(function (x) { delete S.answers[x]; });
      say('sys', '系统', '撤销了这一类问题的回答（共 ' + groupOf(id).length + ' 处）'); save();
      var q = RAW.filter(function (x) { return x.id === id; })[0];
      if (q && q.lv === '范围') { render(true); } else { paintCard(id); syncInbox(); }
      paintSkipCard(); syncSlots(); paintChat(true);
    },
    adoptGroup: function (ev, sh) {
      ev.stopPropagation();
      var g = GROUPS.filter(function (x) { return x.sheet === sh; })[0], n = 0;
      g.members.forEach(function (m) {
        var o = optsOf(m.rep); if (!o.length) return;
        idsOf(m).forEach(function (id) { S.answers[id] = { choice: o[0], other: '', batch: 1 }; n++; });
      });
      say('sys', '系统', '<b>整组采纳</b>「' + esc(sh) + '」默认值，落定 ' + n + ' 条（' + g.members.length + ' 类问题合并处理）' +
        '<span class="tg">可撤销</span>');
      save(); render(true);
    },
    adoptAll: function () {
      /* 第一道门：必答（范围级）必须逐条回答，一键默认不覆盖它们 */
      var sl = SCOPE.filter(function (q) { return !S.answers[q.id]; }).length;
      if (sl) {
        say('sys', '系统', '<b>还有 ' + sl + ' 条必答没回答，一键默认管不到它们。</b>' +
          '必答决定拆出来的结构（任务范围、对齐基准、归属层级、计数对象），' +
          '答错整批数据要回改，所以只能逐条选。');
        S.qstage = 'scope'; save(); render(); paintChat();
        if (global.DEMO) DEMO.publish();      // 顺带把"还有几条没确认"报出来
        return;
      }
      var blk = publishBlock();
      var n = 0;
      allMembers().forEach(function (m) {
        var o = optsOf(m.rep); if (!o.length) return;
        idsOf(m).forEach(function (id) { if (!S.answers[id]) { S.answers[id] = { choice: o[0], other: '', batch: 1 }; n++; } });
      });
      S.qstage = 'field';
      say('sys', '系统', '<b>已同意系统默认</b>，落定 ' + n + ' 条字段级问题。低置信度的条目卡片上有颜色标记，建议抽查。');
      save(); render();
      if (global.DEMO) DEMO.publish();
    },
    /* 页内不展示稿件格子，所以没有"定位到表格"：给到 sheet · 行 · 列 的坐标，让用户在下载稿里一眼找到 */
    loc: function (sh, row, col) {
      say('sys', '系统', '这一条落在稿件的 <span class="tg">' + esc(sh) + '</span><span class="tg">' + esc(row) +
        '</span><span class="tg">' + esc(col) + '</span>。稿件不在页内展示细节，' +
        (S.generated ? '点稿件卡上的<b>下载</b>就能看到这一格（色标与这里一致）。' : '出稿后点稿件卡上的<b>下载</b>就能看到这一格。'));
      paintChat(true);
    },
    batch: function (val) {
      var p = parseBatch(val);
      if (!p) { document.getElementById('wbPreview').classList.remove('show'); return; }
      var el = document.getElementById('wbPreview');
      el.innerHTML = '命中 <b>' + p.ids.length + '</b> 处（' + p.members.length + ' 类问题）：' + esc(p.desc) +
        '<br>将统一填为 <b>' + esc(p.value) + '</b>' +
        '<div style="margin-top:7px"><button class="btn-save" onclick="WB.batchApply()">应 用</button>' +
        '<button class="btn-outline" onclick="document.getElementById(\'wbPreview\').classList.remove(\'show\')">取 消</button></div>';
      el.classList.add('show');
      S.pending = p;
    },
    batchApply: function () {
      var p = S.pending; if (!p) return;
      p.ids.forEach(function (id) { S.answers[id] = { choice: p.value, other: '', batch: 1 }; });
      say('me', '业务专家', '批量指令：' + esc(p.raw));
      say('sys', '系统', '批量落定 ' + p.ids.length + ' 处 → <b>' + esc(p.value) + '</b>（' + esc(p.desc) + '）' +
        '<span class="tg">可撤销</span>');
      document.getElementById('wbPreview').classList.remove('show');
      document.getElementById('wbBatch').value = '';
      S.pending = null; save(); render();
    },
    run: function () {
      /* 必答没答完、字段级没确认完，都交给 publish 说清楚为什么不出稿 */
      if (global.DEMO) { DEMO.publish(); return; }
      var el = document.getElementById('wbRun'); el.classList.add('show');
      var stages = [['识别标准文件', 'DL/T 802.3—2023 · 命中库内 v3 成果'],
      ['任务发现', '1 个任务 · 2 个样品 / 8 个型号'],
      ['逐 sheet 生成', ((global.STDLib && STDLib.contract) ? STDLib.contract().sheets : 23) + ' 张 · 200 参数 / 16 试验项'],
      ['跑 D0 校验', '真缺陷 0 · 阻断 2（待答即消除）']];
      var i = 0;
      document.getElementById('wbStages').innerHTML = stages.map(function (s) {
        return '<div class="wb-stage"><span class="dot"></span>' + esc(s[0]) + '<span class="out"></span></div>';
      }).join('');
      var nodes = document.querySelectorAll('#wbStages .wb-stage');
      (function step() {
        if (i > 0) { nodes[i - 1].className = 'wb-stage done'; nodes[i - 1].querySelector('.out').textContent = stages[i - 1][1]; }
        if (i >= nodes.length) {
          say('sys', '系统', '稿件 <b>v1-draft</b> 已生成，可下载给专家线下改。剩余字段级未答 ' +
            left() + ' 条；定稿前需清零或显式忽略。');
          S.generated = 1; writeback('draft'); render(); return;
        }
        nodes[i].className = 'wb-stage on'; i++; setTimeout(step, 780);
      })();
    },
    answers: function () { return S.answers; },
    reset: function () { S = { answers: {}, collapsed: {}, chat: [], run: 0, task: 0, generated: 0, stage: 'f1', notified: 0, rounds: [] };
      OPEN = {}; global.ORCver = 1; if (global.DEMO) DEMO.reset && DEMO.reset();
      try { localStorage.removeItem('lims.stdlib.v2'); } catch (e) { }
      save(); WB.boot(); },
    boot: function () {
      S.chat = []; OPEN = { upload: 1 };
      say('ai', 'AI 助手', '把检测能力范围表、检测依据标准文件放进来。我拆成可下载的 Excel 稿件，再落进样品数据。' +
        artShell('upload', { su: '拖拽或点击上传' }, 1));
      paintChat(); render();
      if (global.DEMO) { DEMO.mountQuick(); renderChipsSafe(); }
    },
    /* 恢复会话：展开状态与 demo 产物都要跟着回来 */
    restore: function (d) {
      OPEN = d.o || {};
      if (global.DEMO && d.d) DEMO.load(d.d);
      if (global.DEMO) { DEMO.mountQuick(); renderChipsSafe(); }
    }
  };
  function left() {
    var n = 0; allMembers().forEach(function (m) { m.items.forEach(function (q) { if (!S.answers[q.id]) n++; }); });
    return n;
  }
  function parseBatch(v) {
    v = String(v || '').trim(); if (v.length < 2) return null;
    var kw = v.match(/下拉选项|可选项/), rnd = v.match(/修约/), cat = v.match(/检测类别/), nom = v.match(/判定条件|自然语言/);
    var value = (v.match(/按[是为:：]?\s*([^，,。]+)$/) || [])[1] || '';
    var members = allMembers().filter(function (m) {
      if (kw) return m.rep.col === '可选项';
      if (rnd) return m.rep.col === '修约方式';
      if (cat) return m.rep.col === '检测类别';
      if (nom) return m.rep.col.indexOf('键') > 0 && m.rep.sheet === 'A1_判定条件';
      return m.rep.q.indexOf(v) >= 0;
    });
    if (!members.length) return null;
    var ids = []; members.forEach(function (m) { ids = ids.concat(idsOf(m)); });
    return {
      ids: ids, members: members, raw: v, value: value || (optsOf(members[0].rep)[0] || ''),
      desc: kw ? '下拉选项型参数的可选项' : rnd ? '修约方式映射' : cat ? '检测类别字典命中' : nom ? '判定条件的键匹配' : '文本匹配'
    };
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ a: S.answers, c: S.collapsed, ch: S.chat.slice(-40), o: OPEN, dc: S.dec, qs: S.qskip, bs: S.base, d: global.DEMO ? DEMO.state() : null })); } catch (e) { }
    /* 对话与处置同时落回「当前任务」自己那份：切走或刷新都按任务快照恢复，不再拿种子重播 */
    if (global.TS && TS.saveSession) {
      TS.saveSession(S.chat, S.answers,
        { gen: S.generated, fin: S.finalized, imp: S.imported, ver: global.ORCver || 1 },
        { rounds: S.rounds });
    }
  }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }

  function boot() {
    var d = load();
    S.answers = d.a || {}; S.collapsed = d.c || {}; S.chat = d.ch || [];
    var un = 0; allMembers().forEach(function (m) { m.items.forEach(function (q) { if (S.answers[q.id]) un++; }); });
    render();
  }

  /* ══════════ 追加问题箱（第 N 轮）══════════
     F1 的问题箱答完就封版：那批答案是「这一版稿件凭什么这么拆」的证据，定稿与入库都要引用它，
     重开等于把已确认的结论再问一遍，进度与留痕还会往回跳。
     F2/F3 里新冒出来的问题（线下稿与标准文件冲突、算写操作计划才发现会动到在流转的数据）
     一律新发一轮问题箱：自己的编号、自己的闸口、自己的留痕。 */
  var ROUND_CN = { f2: 'F2 校稿', f3: 'F3 入库' };
  function roundLeft(r) { return r.items.filter(function (x) { return !x.ans; }).length; }
  function roundOpen() { var n = 0; S.rounds.forEach(function (r) { n += roundLeft(r); }); return n; }
  /* 人工承担 D0 冲突的处数：定稿回执要点名，不能悄悄吞掉 */
  function manualCnt() {
    var n = 0;
    S.rounds.forEach(function (r) {
      r.items.forEach(function (x) { if (x.ans && /保留/.test(x.ans.v)) n++; });
    });
    return n;
  }
  function openRound(stage) {
    for (var i = S.rounds.length - 1; i >= 0; i--)
      if (S.rounds[i].stage === stage && roundLeft(S.rounds[i])) return S.rounds[i];
    return null;
  }
  function firstOpenRound() {
    for (var i = 0; i < S.rounds.length; i++) if (roundLeft(S.rounds[i])) return S.rounds[i];
    return null;
  }
  function roundCard(r) {
    var cn = ROUND_CN[r.stage] || r.stage;
    return '<div class="rc" data-anchor="round-' + r.id + '">' +
      '<div class="rc-t"><i class="fa fa-inbox"></i>问题箱 · 第 ' + r.no + ' 轮（' + cn + '）' +
      '<b>' + r.items.length + ' 条</b><span class="rc-m">' + esc(r.why) + ' · ' + esc(r.at || '') + '</span></div>' +
      '<div class="rc-l"><p style="margin:0 0 10px;color:#475569">这一轮是<b>新发的</b>：F1 已确认的 ' +
      RAW.length + ' 条问答原样封着，不回滚、不重问。这一轮答完才让' +
      (r.stage === 'f3' ? '入库' : '定稿') + '；要出第三版直接说改动，我开新版本。</p>' +
      r.items.map(function (x) {
        return '<div class="wb-ask' + (x.ans ? ' done' : '') + '"><div class="t">' + esc(x.q) +
          (x.loc ? '<span class="wb-merge" style="margin-left:6px">' + esc(x.loc) + '</span>' : '') + '</div>' +
          (x.prev !== undefined && x.prev !== null
            ? '<div class="ai">上一版 <b>' + esc(String(x.prev === '' ? '∅' : x.prev)) + '</b> → 本次 <b>' +
              esc(x.next) + '</b>　为什么算问题：' + esc(x.why || '') + '</div>'
            : (x.why ? '<div class="ai">' + esc(x.why) + '</div>' : '')) +
          '<div class="ops">' + (x.ans
            ? '<span class="wb-ans"><i class="fa fa-check"></i>已裁决：' + esc(x.ans.v) + '</span>' +
              '<span class="rc-m">' + esc(x.ans.at || '') + '</span>'
            : (x.cand || []).map(function (v) {
              return '<button class="btn-outline" onclick="WB.roundAnswer(\'' + r.id + '\',\'' + x.id +
                '\',\'' + String(v).replace(/'/g, '') + '\')">' + esc(v) + '</button>';
            }).join('')) + '</div></div>';
      }).join('') + '</div></div>';
  }
  function paintRound(r) {
    var m = null, i;
    for (i = 0; i < S.chat.length; i++) if (S.chat[i] && S.chat[i].rid === r.id) { m = S.chat[i]; break; }
    if (m) { m.text = roundCard(r); return m; }
    m = say('ai', 'AI 助手', roundCard(r)); m.rid = r.id; return m;
  }
  WB.raiseRound = function (stage, why, items) {
    items = (items || []).filter(Boolean);
    if (!items.length) return null;
    var cn = ROUND_CN[stage] || stage, r = openRound(stage);
    if (r) {
      var have = {}; r.items.forEach(function (x) { have[x.id] = 1; });
      var add = items.filter(function (x) { return !have[x.id]; });
      if (!add.length) { paintRound(r); save(); renderArtNav(); return r; }
      r.items = r.items.concat(add);
      say('sys', '系统', '<b>问题箱 · 第 ' + r.no + ' 轮（' + cn + '）</b>又追加 <b>' + add.length +
        '</b> 条（' + esc(why || '') + '）。仍并到这一轮，不另起一箱，也不回滚 F1 已确认的 ' + RAW.length + ' 条。');
    } else {
      r = { id: 'R' + (S.rounds.length + 1), no: S.rounds.length + 1, stage: stage,
        why: why || '', at: now(), items: items };
      S.rounds.push(r);
      say('ai', 'AI 助手', '<b>' + cn + '</b> 这一步我又碰到 <b>' + items.length +
        '</b> 条要你定的问题。它们在 F1 拆解时看不到——' + (stage === 'f2'
          ? '得等线下改好的稿件传回来，才知道哪几格与检测依据标准文件对不上'
          : '得等算写操作计划，才知道哪几处会动到已经在流转的数据') +
        '——所以<b>新发一轮问题箱</b>，不是把 F1 那 ' + RAW.length + ' 条重开：');
    }
    paintRound(r);
    save(); paintChat(); renderArtNav(); paintHeader();
    return r;
  };
  WB.roundAnswer = function (rid, iid, v) {
    var r = null, i;
    for (i = 0; i < S.rounds.length; i++) if (S.rounds[i].id === rid) { r = S.rounds[i]; break; }
    if (!r) return;
    var x = null;
    for (i = 0; i < r.items.length; i++) if (r.items[i].id === iid) { x = r.items[i]; break; }
    if (!x || x.ans) return;
    var cn = ROUND_CN[r.stage] || r.stage;
    x.ans = { v: v, at: now() };
    /* 裁决要落回稿件：线下稿冲突按选择采用/回退；D0 真缺陷要么写回原值，要么留痕人工承担 */
    if (x.eff && x.eff.kind === 'orc' && global.ORC) {
      if (/回退/.test(v)) ORC.undoCell(x.eff.k, x.eff.from);
      else if (/保留/.test(v)) ORC.keepCell(x);
    } else if (x.eff && x.eff.k && global.F2 && F2.decide) F2.decide(x.eff.k, v);
    /* 点选项就是点选项，不在对话里冒充一条人工发言：答案落在卡片上（与 F1 问题箱同一口径），
       没答完时也不逐条刷屏，只有整轮清零才给一条回执 */
    paintRound(r);
    var left = roundLeft(r);
    if (!left) {
      say('sys', '系统', '<b>问题箱 · 第 ' + r.no + ' 轮（' + cn + '）' + r.items.length +
        ' 条全部裁决完</b>，冲突清零。现在可以' + (r.stage === 'f3' ? '入库。' : '按这一版定稿。') +
        '<div class="rc-a"><button class="ra" onclick="WB.confirmFinalize()">按这一版定稿</button>' +
        '<button class="ra" onclick="WB.openArt(\'f3\')">去预检入库</button></div>');
    }
    save(); paintChat(); renderArtNav(); paintHeader();
  };
  WB.roundOpen = roundOpen;
  WB.rounds = function () { return S.rounds; };

  /* ══════════ F3：预检 · 跳过项二次确认 · AI 自决落库 ══════════ */
  function skippedMembers() {
    var out = [];
    SCOPE_G.concat(GROUPS.reduce(function (a, g) { return a.concat(g.members); }, []))
      .forEach(function (m) { if (mode(m.rep.id) === 'skip') out.push(m); });
    return out;
  }
  function aiPicks(m) {
    var q = m.rep, o = optsOf(q);
    return { value: o.length ? o[0] : '（无默认值，需人工）',
             basis: q.conf > 0 ? '同类先例 + 上下文推断' : '标准文件条款就近匹配' };
  }
  /* ── 系统对齐：F1 的产出不是"新建"，是"对齐"。
     每个实体最终落到哪个写操作动词，由对齐基准 + 人工答案共同决定。 ── */
  var VERB = {
    新建: { ic: 'fa-plus', c: '', ti: '新建', d: '系统里没有这个样品，按稿件新增一条', mv: '不动已有数据' },
    挂载: { ic: 'fa-paper-plane-o', c: '', ti: '挂载', d: '上级样品已存在，只挂新型号 / 新试验项', mv: '不动已有数据' },
    复用: { ic: 'fa-link', c: 'good', ti: '复用', d: '命中系统已有编码，沿用不重编；命中的是样品时要你选：新增一条，还是直接改已有样品', mv: '样品需你确认' },
    变更: { ic: 'fa-exchange', c: 'bad', ti: '变更', d: '在系统已有的样品或配置上直接改值', mv: '动已有数据 · 需授权' },
    停用: { ic: 'fa-pause', c: 'bad', ti: '停用', d: '标注为不在本实验室能力范围，默认保留不删除', mv: '动已有数据 · 需你确认' },
    删除: { ic: 'fa-trash-o', c: 'bad', ti: '删除', d: '按你显式选择删掉这条已有配置，AI 不自动删', mv: '动已有数据 · 需授权' },
    待确认: { ic: 'fa-question-circle', c: 'bad', ti: '待确认', d: '对齐还没裁决，回答完才定得下来', mv: '阻塞入库' }
  };
  /* 人工答案 → 写操作动词。答完才定得下来，所以动词是算出来的不是存出来的 */
  function verbOf(r) {
    var v = r['对齐动词'];
    var a = function (id) { var x = S.answers[id]; return x ? String(x.other || x.choice || '') : ''; };
    var q96 = a('Q096'), q97 = a('Q097'), q98 = a('Q098'), q99 = a('Q099'), q100 = a('Q100');
    if (v === '待确认') {
      if (r['实体类型'] === '型号') return /^不是/.test(q96) ? '新建' : (q96 ? '复用' : '待确认');
      if (r['实体键'] === 'S01-M01-T02') return /^型号层新建/.test(q98) ? '新建' : (/^按基线挂型号层/.test(q98) ? '变更' : (q98 ? '复用' : '待确认'));
      return /^不是/.test(q97) ? '新建' : (/^同一个，把方法标准号/.test(q97) ? '变更' : (q97 ? '复用' : '待确认'));
    }
    if (v === '变更') return /^保留/.test(q99) ? '复用' : (q99 ? '变更' : '待确认');
    if (v === '停用') return /^保留启用/.test(q100) ? '复用' : (q100 ? '停用' : '待确认');
    return v;
  }
  function alignPlan() {
    var blk = (global.SHEET_SEED || {})['05_系统对齐'];
    if (!blk) return { n: 0, by: {}, risky: [], need: [], safe: [], undecided: 0 };
    var by = {}, risky = [], need = [], safe = [], pending = 0;
    blk.rows.forEach(function (r) {
      var v = verbOf(r), key = r['实体键'] || (r['实体类型'] + '|' + r['实体名称']);
      var isSample = r['实体类型'] === '样品';
      if (v === '复用' && isSample) {
        var c = S.dec.c[key];
        if (c === 'patch') v = '变更'; else if (c === 'new') v = '新建'; else { v = '待确认'; pending++; }
        need.push([r, v, key, 'sample', !c]);
      } else if (v === '停用') {
        var st = S.dec.s[key];
        /* 还没点"保留/删除"的停用项只算进"还没裁决"，不重复算进"动已有数据" */
        if (!st) { v = '待确认'; pending++; } else v = st === 'del' ? '删除' : '停用';
        need.push([r, v === '待确认' ? '停用' : v, key, 'stop', !st]);
      } else if (v === '待确认') { need.push([r, v, key, 'align', true]); pending++; }
      else safe.push([r, v]);
      (by[v] = by[v] || { n: 0, rows: [] }); by[v].n++; by[v].rows.push([r, v]);
      if (v === '变更' || v === '停用' || v === '删除' || v === '待确认') risky.push([r, v]);
    });
    /* 三个互不重叠的桶：A 不动已有数据 / B 动已有数据 / C 还没裁决。
       没裁决的条目只算进 C，不再同时算进 A 或 B，所以 A+B+C 正好等于条目总数。 */
    var g2 = function (k) { return (by[k] || {}).n || 0; };
    return { n: blk.rows.length, by: by, risky: risky, need: need, safe: safe,
      undecided: pending, bucketA: g2('新建') + g2('挂载') + g2('复用'),
      bucketB: g2('变更') + g2('停用') + g2('删除'), bucketC: g2('待确认') };
  }
  function riskyRow(r, v, safe) {
    var verb = VERB[v] || VERB['复用'];
    return '<div class="wrow' + (safe ? ' sf' : '') + '"><span class="wv ' + verb.c + '"><i class="fa ' + verb.ic + '"></i>' + v + '</span>' +
      '<span class="wn">' + esc(r['实体类型']) + ' · ' + esc(r['实体名称']) + '</span>' +
      '<span class="wb">' + esc(r['对齐目标编码'] || '—') + '</span>' +
      '<span class="wz">' + esc(r['对齐依据']) + '</span></div>';
  }
  function kAttr(k) { return String(k).replace(/[^A-Za-z0-9_\-]/g, '_'); }
  /* 需要确认的行：命中已有样品 → 新增 / 直接改；停用 → 保留（默认）/ 删除；还没定的 → 去回答 */
  function needRow(r, v, key, kind, todo) {
    var cur = kind === 'sample' ? (S.dec.c[key] || '') : kind === 'stop' ? (S.dec.s[key] || '') : '';
    var ver = 'v' + (global.ORCver || 1) + (S.finalized ? '-final' : '-draft');
    var title = kind === 'sample' ? '命中已有样品' : kind === 'stop' ? '停用项' : '对齐没裁决';
    var seg, hint;
    if (kind === 'sample') {
      seg = '<span class="seg' + (cur === 'patch' ? ' alt' : '') + '">' +
        '<button class="' + (cur !== 'patch' ? 'on' : '') + '" onclick="WB.decideConflict(\'' + esc(key) + '\',\'new\')">新增一条</button>' +
        '<button class="' + (cur === 'patch' ? 'on' : '') + '" onclick="WB.decideConflict(\'' + esc(key) + '\',\'patch\')">直接改已有样品</button>' +
        '</span><span class="seg-def">默认新增一条</span>';
      hint = cur === 'patch' ? '已选直接改：当前版本基线 Excel 已存档，可逐格回滚'
        : cur === 'new' ? '已选新增：落库名 ' + esc(aiName(r['实体名称'], ver)) + '，人工那条不动'
        : '系统里已有同名样品，两条路都不丢数据——区别只是人工那条动不动';
    } else if (kind === 'stop') {
      seg = '<span class="seg' + (cur === 'del' ? ' alt' : '') + '">' +
        '<button class="' + (cur !== 'del' ? 'on' : '') + '" onclick="WB.decideStop(\'' + esc(key) + '\',\'keep\')">保留</button>' +
        '<button class="' + (cur === 'del' ? 'on' : '') + '" onclick="WB.decideStop(\'' + esc(key) + '\',\'del\')">删除</button>' +
        '</span><span class="seg-def">默认保留</span>';
      hint = cur === 'del' ? '已选删除：这条配置将从系统移除（人工显式决定）'
        : cur === 'keep' ? '已选保留：只标注不在能力范围，记录与历史数据不动'
        : '这条配置超出能力表量程：保留还是删除？';
    } else {
      seg = '<button class="seg-jump" onclick="WB.stage(\'f1\')">去回答问题<i class="fa fa-arrow-right"></i></button>';
      hint = esc(r['对齐依据'] || '回答完这一条，动词才算得出来');
    }
    return '<div class="dec' + (todo ? '' : ' done') + '"><div class="dec-top">' +
      '<span class="dec-kind">' + title + '</span><b class="dec-obj">' + esc(r['实体名称']) + '</b>' +
      '<code class="dec-code">' + esc(r['对齐目标编码'] || '待生成') + '</code>' +
      '<span class="dec-state">' + (todo ? '<em>待你确认</em>' : '<i class="fa fa-check"></i>已确认') + '</span></div>' +
      '<div class="dec-b"><span class="dec-why">' + hint + '</span><span class="dec-act">' + seg + '</span></div></div>';
  }

  /* 一键按默认：命中样品=新增；停用=保留 */
  function decideDefaults() {
    var blk = ((global.SHEET_SEED || {})['05_系统对齐'] || {}).rows || [];
    var n = 0;
    blk.forEach(function (r) {
      var v = verbOf(r), key = r['实体键'] || (r['实体类型'] + '|' + r['实体名称']);
      if (v === '复用' && r['实体类型'] === '样品' && !S.dec.c[key]) { S.dec.c[key] = 'new'; n++; }
      if (v === '停用' && !S.dec.s[key]) { S.dec.s[key] = 'keep'; n++; }
    });
    save();
    say('sys', '系统', '<b>已按默认处理 ' + n + ' 处</b>：命中已有样品的<b>另起新增</b>（样品名带「AI拆解·稿件版本」后缀，人工配置那条不动），' +
      '停用项<b>保留不删除</b>。要改哪一处，点该行按钮即可。变更/停用仍要下面那条逐条授权才放行入库。');
    renderF3(); paintChat();
  }
  function renderAlign() {
    var el = document.getElementById('wbF3W'); if (!el) return;
    var pl = alignPlan();
    var ks = ['新建', '挂载', '复用', '变更', '停用', '删除', '待确认'].filter(function (k) { return pl.by[k]; });
    var g = function (k) { return (pl.by[k] || {}).n || 0; };
    var untouched = g('新建') + g('挂载') + g('复用');
    var touched = g('变更') + g('停用') + g('删除');
    var verbRows = ks.map(function (k) {
      return '<li class="vb ' + (VERB[k].c || 'n') + '"><span class="v-name"><i class="fa ' + VERB[k].ic +
        '"></i>' + k + '<b>' + pl.by[k].n + '</b></span><span class="v-desc">' + esc(VERB[k].d) +
        '</span><span class="v-tag">' + esc(VERB[k].mv) + '</span></li>';
    }).join('');
    el.innerHTML =
      '<div class="f3-plan-h"><h4>写操作计划</h4><span class="f3-cap">' + pl.n +
      ' 个样品 / 条目 · 对齐基准：标准骨架取结构 → 逐个对齐本环境</span>' +
      '<button class="btn-outline xs" data-annotate="ws-decide" onclick="WB.decideDefaults()"' +
      (pl.undecided ? '' : ' disabled title="没有需要你确认的条目"') + '>一键按默认处理</button></div>' +
      '<ol class="verb-list" data-annotate="ws-verbs">' + verbRows + '</ol>' +
      '<div class="f3-note" data-annotate="ws-noverify"><i class="fa fa-shield"></i><span>' +
      '<b>默认只新增。</b>命中已有样品、停用项删不删，都要你点一下才落；AI 不自动覆盖，也不自动删人工配置的数据。</span></div>' +
      (pl.need.length ? '<div class="f3-block need"><div class="f3-block-h"><i class="fa fa-exclamation-circle"></i>' +
        '<b>需要你确认</b><span class="n">' + pl.undecided + ' 处没定</span></div>' +
        pl.need.map(function (x) { return needRow(x[0], x[1], x[2], x[3], x[4]); }).join('') + '</div>'
        : '<div class="f3-block ok"><div class="f3-block-h"><i class="fa fa-check-circle"></i><b>需要你确认</b>' +
        '<span class="n">都定好了</span></div><p class="f3-inline">这一批不需要你裁决的条目。</p></div>') +
      '<details class="f3-fold"><summary><i class="fa fa-check-circle"></i><b>不用确认</b>' +
      '<span class="n">' + pl.safe.length + ' 处</span><span class="s">只新增、挂载或沿用已有编码的非样品条目，不动已有数据</span>' +
      '<span class="cnt">不动 ' + untouched + ' · 要授权 ' + touched + '</span></summary>' +
      '<div class="f3-fold-b">' + pl.safe.map(function (x) { return riskyRow(x[0], x[1], 1); }).join('') +
      '<p class="f3-tip">逐条核对请下载稿件——页内不展示格子明细。</p></div></details>' +
      (touched ? '<label class="wauth' + (ok('import.auth') ? '' : ' off') + '" data-annotate="ws-auth">' +
        '<input type="checkbox" id="cbAuth" ' + (S.auth ? 'checked' : '') + (ok('import.auth') ? '' : ' disabled') +
        ' onchange="WB.authorize(this.checked)" /><span>我已逐条确认 <b>' + g('变更') + '</b> 处变更、<b>' +
        (g('停用') + g('删除')) + '</b> 处停用/删除会影响在流转的检测任务</span></label>' : '');
  }

  /* 没有要二次确认的跳过项时整块不显示：不占位、也不写"本次没有" */
  function paintSkipCard() {
    var el = document.getElementById('wbF3Skip'); if (!el) return;
    var pend = skippedMembers().length, ai = aiCnt();
    if (!pend && !ai) { el.innerHTML = ''; el.style.display = 'none'; return; }
    el.style.display = '';
    el.innerHTML = '<h4>上一轮跳过的问题 · 入库前再确认一次<span class="cn">' +
      pend + ' 类 / ' + RAW.filter(function (q) { return mode(q.id) === 'skip'; }).length + ' 处</span></h4>' +
      '<p class="f3-lead">跳过不阻塞出稿与定稿（算已处置，只是先不定值），但不能把缺口带进系统。' +
      '每条都带着 AI 的拟取值与依据：<b>选一个</b>按你的答案落库；<b>仍跳过</b>由 AI 自决落库，' +
      '并生成自决清单（写明取值、依据、回改路径，本页可撤销）。</p>' +
      skippedMembers().map(askCard).join('') +
      (ai ? '<h4 style="margin-top:16px">AI 自决清单（本页可查 · 可撤销）<span class="cn" style="margin-left:8px;font-size:11.5px;color:#6d28d9">' +
        aiMembers().length + ' 类 / ' + ai + ' 处</span></h4>' + aiMembers().map(noticeRow).join('') : '');
  }
  function renderF3() {
    renderAlign();
    var pend = skippedMembers().length, ai = aiCnt();
    var pl = alignPlan(), g = function (k) { return (pl.by[k] || {}).n || 0; };
    var risky = g('变更') + g('停用') + g('删除'), hold = pl.undecided;
    var untouched = g('新建') + g('挂载') + g('复用');
    var waitN = pl.undecided + pend;
    document.getElementById('wbF3Sum').innerHTML =
      '<div class="f3-hero' + (waitN || (risky && !S.auth) ? ' blocked' : '') + '">' +
        '<span class="f3-badge"><i class="fa ' + (waitN || (risky && !S.auth) ? 'fa-exclamation-circle' : 'fa-check-circle') + '"></i>' +
        (waitN ? '还差 ' + waitN + ' 处你点头' : (risky && !S.auth ? '还差逐条授权' : '可以入库')) + '</span>' +
        '<span class="f3-pre" title="一条校验规则 = D0_校验规则 里的一个约束（按 sheet + 列计），不是按试验项计">' +
        '整包预检 <b>' + d0Count() + '</b> 条校验规则 · 真缺陷 <b>0</b>' +
        '<em>写操作 ' + pl.n + ' 个样品 / 条目 · 下面三个数按条目分，互不重叠，相加 = ' + pl.n + '</em></span>' +
        '<span class="f3-stats">' +
          stat('不动已有数据', String(pl.bucketA), 'ok', '新增 / 挂载 / 沿用编码') +
          stat('动已有数据', String(pl.bucketB), pl.bucketB ? 'warn' : '', '变更 / 停用 / 删除 · 需授权') +
          stat('还没裁决', String(pl.bucketC), pl.bucketC ? 'bad' : 'ok',
            '其中 ' + waitN + ' 处等你点一下') +
        '</span></div>';
    paintSkipCard();
    var rr = firstOpenRound();
    var why = roundOpen() ? '追加问题箱还有 <b>' + roundOpen() + '</b> 条没裁决（第 ' +
        (rr ? rr.no + ' 轮 · ' + (ROUND_CN[rr.stage] || rr.stage) : 'F2/F3 新发的一轮') +
        '），不回滚 F1 已确认的那批'
      : hold ? '还有 ' + hold + ' 处要你确认（命中已有样品 / 停用要不要删 / 对齐还没定）'
      : (risky && !S.auth) ? risky + ' 处变更/停用动到在流转的数据，需逐条授权'
      : pend ? '还有 ' + pend + ' 类跳过项未二次处置（V24）' : '';
    var gate = why || (ai ? '可入库：' + ai + ' 处由 AI 自决落库，入库后生成自决清单'
      : '可入库：写入 ' + pl.n + ' 个样品 / 条目，按样品分块，一块一事务');
    document.getElementById('wbF3Gate').innerHTML = '<i class="fa ' + (why ? 'fa-lock' : 'fa-unlock') + '"></i> ' + gate;
    var bi = document.getElementById('btnImport'), did = alreadyImported(curVer());
    bi.textContent = did ? '已入库 · 看回执' : '拆解入库';
    bi.disabled = !!why && !did;
    var bell = document.getElementById('wbBell');
    bell.style.display = ai ? '' : 'none';
    document.getElementById('wbBellN').textContent = ai;
    syncSlots();
  }
  function box(k, v, c, s) { return '<div><div class="k">' + k + '</div><div class="v ' + c + '">' + v + '</div><div class="s">' + s + '</div></div>'; }
  /* 预检规则的口径：D0_校验规则 里一条 = 一个 sheet + 列上的约束（V01…V36），
     不是按试验项计数；它和写操作计划的"条目数"（一个样品/型号/试验项一条）是两个口径。 */
  function d0Count() {
    var blk = (global.SHEET_SEED || {})['D0_校验规则'];
    return (blk && blk.rows && blk.rows.length) || 0;
  }
  function stat(k, v, c, s) {
    return '<span class="f3-stat ' + (c || '') + '"><b>' + v + '</b><em>' + k + '</em><i>' + s + '</i></span>';
  }
  function askCard(m) {
    var q = m.rep, p = aiPicks(m), n = m.items.length;
    return '<div class="wb-ask"><div class="t">' + esc(q.q) +
      '<span class="wb-merge" style="margin-left:6px">涉及 ' + n + ' 处</span></div>' +
      '<div class="ai">AI 拟取值 <b>' + esc(p.value) + '</b>　依据：' + esc(p.basis) +
      '　出处：' + esc(q.src) + '</div>' +
      '<div class="ops">' + optsOf(q).slice(0, 3).map(function (x) {
        return '<button class="btn-outline" onclick="WB.pick(\'' + esc(q.id) + '\',\'' + esc(x).replace(/'/g, '') + '\',1)">' + esc(x) + '</button>';
      }).join('') +
      '<button class="btn-save" onclick="WB.decide(\'' + esc(q.id) + '\')">仍跳过，AI 自决落库</button>' +
      '<span class="wb-loc" onclick="WB.stage(\'f1\')">回原问题</span></div></div>';
  }
  function aiMembers() {
    return SCOPE_G.concat(GROUPS.reduce(function (a, g) { return a.concat(g.members); }, []))
      .filter(function (m) { return mode(m.rep.id) === 'ai'; });
  }
  function noticeRow(m) {
    var q = m.rep, n = m.items.length;
    var paths = m.items.slice(0, 3).map(function (x) {
      return '<code>' + esc(x.row) + ' · ' + esc(x.col) + '</code>';
    }).join(' ');
    return '<div class="wb-notice"><div class="r"><b>' + esc(q.q.slice(0, 46)) + '…</b>' +
      '<span class="wb-merge" style="margin-left:6px">涉及 ' + n + ' 处</span><br>' +
      'AI 落库取值 <code>' + esc((optsOf(q)[0] || '—')) + '</code>　依据 ' + esc(aiPicks(m).basis) + '<br>' +
      '回改路径 ' + paths + (n > 3 ? ' 等 ' + n + ' 处' : '') +
      '　清单 顶栏铃铛 + 本页预检卡</div></div>';
  }
  WB.decide = function (id) {
    var q = RAW.filter(function (x) { return x.id === id; })[0];
    var m = { rep: q }; var p = aiPicks(m);
    groupOf(id).forEach(function (x) {
      S.answers[x] = { choice: p.value, other: '', mode: 'ai', basis: p.basis };
    });
    /* 同类动作合并成一条累计回执，不是一旦就刷一屏长句 */
    mini('ai-decide', groupOf(id).length, { v: p.value, c: groupOf(id).length });
    S.notified++; save(); render(); WBsyncTasks(); renderF3();
  };
  /* 旧三 tab 时代的 stage 语义保留为别名：F1→收件箱，F2→表格，F3→预检 */
  WB.stage = function (k, focusId) {
    S.stage = k;
    var map = { f1: 'inbox', f2: 'inbox', f3: 'f3', upload: 'upload' };
    WB.openArt(map[k] || 'inbox');
    if (focusId) setTimeout(function () {
      var g = groupOf(focusId)[0], c = document.getElementById('q_' + g);
      if (c) { c.scrollIntoView({ block: 'center' }); c.classList.add('flash'); setTimeout(function () { c.classList.remove('flash'); }, 1400); }
    }, 260);
  };
  WB.decideConflict = function (key, val) {
    S.dec.c[key] = val; save();
    var blk = ((global.SHEET_SEED || {})['05_系统对齐'] || {}).rows || [];
    var row = blk.filter(function (r) { return (r['实体键'] || (r['实体类型'] + '|' + r['实体名称'])) === key; })[0] || {};
    say('sys', '系统', val === 'patch'
      ? '这条命中已有样品，按你的选择<b>在已有样品上直接改</b>：我先把当前版本导出成基线 Excel（可回滚），再写入新值。'
      : '这条命中已有样品，按你的选择<b>另起新增一条</b>：' + esc(aiName(row['实体名称'] || key,
        'v' + (global.ORCver || 1) + (S.finalized ? '-final' : '-draft'))) + '，人工配置那条不改不删。');
    renderF3(); paintChat(true);
  };
  WB.decideStop = function (key, val) {
    S.dec.s[key] = val; save();
    say('sys', '系统', val === 'del'
      ? '按你的选择<b>删除</b>这条已有配置——这是人工显式决定的删除，不是我自动删的。'
      : '这条<b>保留</b>：只标注不在本实验室能力范围，记录和历史数据都不动。');
    renderF3(); paintChat(true);
  };
  WB.decideDefaults = decideDefaults;
  WB.authorize = function (v) {
    if (v && !ok('import.auth')) { noPerm('import.auth'); renderF3(); return; }
    S.auth = v ? 1 : 0; save(); renderF3();
  };
  /* 这一版稿件入库后不可变：同一个版本号只允许写一次库。
     之前重复点「拆解入库」会再跑一遍分块动画，刷出第二张一模一样的回执，
     留痕里也多出一条入库记录，用户根本分不清哪张是真的 */
  function curVer() {
    var t = global.TS ? TS.sel() : null, o = (t && t.outputs[0]) || {};
    return o.ver || 'v' + (global.ORCver || 1) + (S.finalized ? '-final' : '-draft');
  }
  function alreadyImported(ver) {
    var t = global.TS ? TS.sel() : null, outs = (t && t.outputs) || [], i;
    for (i = 0; i < outs.length; i++) if (outs[i].imported && outs[i].ver === ver) return 1;
    return 0;
  }
  function importBlock() {
    var pl = alignPlan(), g = function (k) { return (pl.by[k] || {}).n || 0; };
    if (roundOpen()) return roundOpen() + ' 条追加问题没裁决（F2/F3 新发的一轮问题箱，不回滚 F1 已确认的那批）';
    if (pl.undecided) return pl.undecided + ' 处要你确认（命中已有样品怎么落、停用项要不要删、对齐还没定的）';
    if (g('待确认')) return g('待确认') + ' 处系统对齐没定';
    if ((g('变更') + g('停用')) && !S.auth) return '变更/停用未逐条授权';
    if (skippedMembers().length) return '跳过项未二次处置';
    return '';
  }
  var impRun = 0;
  WB.importRun = function () {
    if (!ok('import')) { noPerm('import'); return; }
    if (impRun) { say('sys', '系统', '分块入库正在跑，跑完才出回执——不用重复点。'); paintChat(); return; }
    if (importBlock()) { renderF3(); return; }
    var ver = curVer();
    if (alreadyImported(ver)) {
      say('sys', '系统', '<b>' + esc(ver) + '</b> 已经入过库了，不重复写库，也不再发一张回执。' +
        '要再改数据就告诉我改哪儿，我开新版本再重放受影响的块。');
      paintChat(); WB.jumpTo('#wbChat [data-anchor=import]', '入库完成'); return;
    }
    impRun = 1;
    var t = global.TS ? TS.sel() : null, o = (t && t.outputs[0]) || {};
    var el = document.getElementById('wbF3Run'); el.style.display = '';
    var rows = o.rows || dataRows();
    var blocks = (t && t.samples && t.samples.length) ? t.samples.slice()
      : (((global.SHEET_SEED || {})['20_样品'] || {}).rows || []).map(function (r, i) {
          return (r['样品键'] || ('S0' + (i + 1))) + ' ' + (r['样品名称'] || (t ? t.nm : '样品'));
        });
    if (!blocks.length) blocks = ['S01 ' + (t ? t.nm : '样品')];
    el.innerHTML = '<h4>分块入库（按样品，一块一事务）</h4>' +
      blocks.map(function (bb, i) {
        return '<div class="wb-stage" id="imp' + i + '"><span class="dot"></span>' + esc(bb) +
          '<span class="out"></span></div>';
      }).join('');
    var i = 0;
    (function step() {
      if (i > 0) { document.getElementById('imp' + (i - 1)).className = 'wb-stage done';
        document.getElementById('imp' + (i - 1)).querySelector('.out').textContent = '已入库 · 可回滚本块'; }
      if (i >= blocks.length) {
        impRun = 0; S.imported = 1; writeback('import'); save();
        /* 先标已入库再重画：顺序反了的话，入库按钮还写着「拆解入库」，看着像能再点一次 */
        if (global.TS) TS.markImported();
        renderF3(); renderArtNav();
        paintHeader(); TS.render();
        var f = global.DEMO ? DEMO.download() : null;
        var p = alignPlan(), q = function (k) { return (p.by[k] || {}).n || 0; };
        receipt('<div class="rc-t"><i class="fa fa-database"></i>入库完成 <b>' + blocks.length + ' 个样品块</b>' +
          '<span class="rc-m">' + ver + '</span></div>' +
          '<div class="rc-l">写入 ' + rows + '。按样品分块，一块一事务，本次未触发回滚。' +
          '新增 ' + (q('新建') + q('挂载')) + ' · 复用 ' + q('复用') + ' · 变更 ' + q('变更') + ' · 停用 ' + q('停用') +
          (q('删除') ? ' · 删除 ' + q('删除') : '') + '。' +
          (function () {
            var blk = ((global.SHEET_SEED || {})['05_系统对齐'] || {}).rows || [];
            var news = blk.filter(function (r) { return r['实体类型'] === '样品' && S.dec.c[r['实体键']] === 'new'; });
            var pat = blk.filter(function (r) { return r['实体类型'] === '样品' && S.dec.c[r['实体键']] === 'patch'; });
            var del = blk.filter(function (r) { return S.dec.s[r['实体键']] === 'del'; });
            var out = [];
            if (news.length) out.push('<b>' + news.length + '</b> 个命中已有编码的样品按你的选择<b>另起新增</b>：' +
              news.map(function (r) { return '<code>' + esc(aiName(r['实体名称'], ver)) + '</code>'; }).join('、') + '，人工配置那条未改、未删');
            if (pat.length) out.push('<b>' + pat.length + '</b> 个按你的选择<b>在已有样品上直接改</b>（当前版本基线 Excel 已存档，可回滚）');
            if (del.length) out.push('<b>' + del.length + '</b> 处停用项按你的选择<b>删除</b>（人工显式决定，AI 不自动删）');
            return out.length ? out.join('；') + '。' : '本次没有需要确认的命中项，全部按新增写入。';
          })() +
          (aiCnt() ? '<b>' + aiCnt() + '</b> 处由 AI 自决落库，自决清单已生成（顶栏铃铛与本页预检卡可查），' +
            '每条写明落库取值、依据与回改路径。' : '全部数据来自人工确认的稿件。') +
            libTail('import') + '</div>',
          '<a class="ra" href="sample-data-detail.html?cat=dlwz" target="_blank"><i class="fa fa-external-link"></i> 打开样品数据页</a>' +
          (f ? '<a class="dl" download="' + f.name + '" href="' + f.url + '"><i class="fa fa-download"></i> 下载稿件</a>' : '') +
          '<button class="ra" onclick="ORC.panel()">看执行记录</button>', 'import');
        if (global.ORC && ORC.trace) ORC.trace({ intent: '入库', kind: 'import',
          text: '按定稿分块写入系统 · ' + blocks.length + ' 个样品块 · ' + ver, blocks: blocks, verLabel: ver });
        if (global.DEMO) DEMO.mountQuick();
        return;
      }
      document.getElementById('imp' + i).className = 'wb-stage on'; i++; setTimeout(step, 900);
    })();
  };
  WB.pick = (function (orig) {
    return function (id, v, fromF3) {
      orig(id, v);
      renderF3();          // 写操作计划跟着答案实时重算
      afterAnswer(id);
    };
  })(WB.pick);

  Object.keys(_wb).forEach(function (f) { WB[f] = _wb[f]; });
  WB.raws = function () { return RAW; };
  WB.raw = function (id) { return RAW.filter(function (x) { return x.id === id; })[0]; };
  WB.state = function () { return S.answers; };
  WB.edits = function () { return global.F2 ? F2.state().edits : {}; };
  WB.sync = function () { syncSlots(); };
  WB.paintChatNow = function () { paintChat(); };
  WB.pushMsg = function (who, name, text) {
    var m = say(who, name, text); paintChat(); return m;
  };
  WB.replaceMsg = function (m, html) {
    for (var i = S.chat.length - 1; i >= 0; i--) { if (S.chat[i] === m) { m.text = html; break; } }
    var bd = document.querySelector('#wbChat .wb-msg:last-child .bd');
    if (bd && S.chat[S.chat.length - 1] === m) bd.innerHTML = html; else paintChat();
  };
  WB.paintLast = function () {
    var el = document.getElementById('wbChat');
    if (el && S.chat.length) el.lastElementChild.querySelector('.bd').innerHTML = S.chat[S.chat.length - 1].text;
  };
  WB.say = function (w, n, t) { say(w, n, t); paintChat(); };
  WB.imported = function () { return !!S.imported; };
  WB.unanswered = function () { return RAW.filter(function (q) { return !S.answers[q.id]; }).length; };
  WB.scopeLeft = function () { return SCOPE.filter(function (q) { return !S.answers[q.id]; }).length; };
  WB.replaceChat = function (needle, text) {
    for (var i = S.chat.length - 1; i >= 0; i--) {
      if (S.chat[i].text.indexOf(needle) >= 0) { S.chat[i].text = text; S.chat[i].at = now(); break; }
    }
    save(); paintChat();
  };
  /* ═════ 执行记录面板（界面叫「执行记录」，研发侧仍叫编排） ═════ */
  var TRC = [];
  WB.setTraces = function (t) { TRC = t; var e = document.getElementById('trcN'); if (e) e.textContent = t.length; };
  /* 每次定稿都会锁一个版本，这些版本必须能在这里一次找齐并下载——
     回滚、给第三方核对、复盘"哪一版出的问题"都靠它。 */
  function finalsHtml() {
    var t = global.TS ? TS.sel() : null;
    var outs = (t && t.outputs) || [];
    var head = '<section class="trc-sec"><div class="trc-sec-h"><i class="fa fa-file-excel-o"></i>' +
      '<b>定稿与稿件版本</b>';
    if (!outs.length) return head + '<span class="n">0 版</span></div>' +
      '<p class="trc-none">这个任务还没有稿件版本。出稿、定稿之后，每一版都会出现在这里，可单份下载，也可全部下载。</p></section>';
    var fs = outs.slice().reverse();
    var finN = fs.filter(function (o) { return /-final/.test(o.ver); }).length;
    return head + '<span class="n">' + fs.length + ' 版 · 定稿 ' + finN + ' 版</span><span class="sp"></span>' +
      '<button class="btn-save xs" onclick="WB.dlAll()"><i class="fa fa-download"></i> 全部下载</button></div>' +
      '<div class="trc-vers">' + fs.map(function (o) {
        var i = outs.indexOf(o), fin = /-final/.test(o.ver);
        return '<div class="trc-v' + (fin ? ' fin' : '') + '"><span class="rail"></span>' +
          '<b class="v">' + esc(o.ver) + '</b>' +
          '<span class="tag' + (fin ? ' f' : '') + '">' + esc(o.state || (fin ? '定稿' : '草稿')) + '</span>' +
          '<span class="m">' + (o.sheets || 23) + ' sheet · ' + Math.round((o.size || 0) / 1024) + ' KB' +
          '<em>' + esc(o.at || '') + '</em></span>' +
          (o.imported ? '<span class="imp"><i class="fa fa-database"></i>已入库</span>' : '') +
          '<a class="dl" href="#" onclick="WB.dlVer(' + i + ');return false" aria-label="下载 ' + esc(o.ver) +
          '"><i class="fa fa-download"></i>下载</a></div>';
      }).join('') + '</div></section>';
  }
  WB.dlVer = function (i) { if (global.TS) TS.dl(i); };
  WB.dlAll = function () {
    var t = global.TS ? TS.sel() : null, outs = (t && t.outputs) || [];
    outs.forEach(function (o, i) { setTimeout(function () { TS.dl(i); }, i * 420); });
    say('sys', '系统', '已按版本依次导出 <b>' + outs.length + '</b> 份稿件（浏览器可能提示保存多个文件，允许即可）。');
    paintChat();
  };
  WB.openTrace = function (t) {
    WB.setTraces(t);
    document.getElementById('trcList').innerHTML = finalsHtml() +
      '<section class="trc-sec"><div class="trc-sec-h"><i class="fa fa-comment-o"></i><b>一句话执行</b>' +
      '<span class="n">' + t.length + ' 次 · 你说一句，AI 连着做完</span></div>' +
      (t.length ? t.map(function (x, i) {
        return '<article class="trc-i' + (x.rolled ? ' rolled' : '') + '">' +
          '<div class="hd"><span class="tg">' + esc(x.id) + '</span><span class="it">' + esc(x.intent) + '</span>' +
          (x.rolled ? '<span class="it ro"><i class="fa fa-undo"></i>已回滚</span>' : '') +
          '<span class="sp"></span><span class="at">' + esc(x.at) + '</span><span class="who">' + esc(x.who) + '</span></div>' +
          '<div class="say">「' + esc(x.text) + '」</div>' +
          (x.patches && x.patches.length ? '<div class="pd">' +
            '<div class="pl hd2"><code>位置</code><span>现值</span><i></i><span>改为</span></div>' +
            x.patches.slice(0, 4).map(function (y) {
            return '<div class="pl"><code>' + esc(y.sheet) + ' · ' + esc(y.row) + ' · ' + esc(y.col) + '</code>' +
              '<s>' + esc(y.from) + '</s><i class="fa fa-long-arrow-right"></i><b>' + esc(y.to) + '</b></div>';
          }).join('') + (x.patches.length > 4 ? '<div class="mo">…共 ' + x.patches.length + ' 处</div>' : '') + '</div>' : '') +
          '</article>';
      }).join('') : '<p class="trc-none"><i class="fa fa-comment-o"></i><b>这个任务还没有「一句话执行」的记录。</b><br>' +
        '像「把某条下限改成 95 并入库」这种一句话要连着走完改稿 → 校验 → 入库的，才记在这里；' +
        '定稿、入库、跨任务续改、线下改稿采用也各记一条。每条都留着当时的原话，改稿类还带补丁明细。' +
        '回滚不在这里做：改动卡片上就有「回滚这次改动」。只拆了一版稿、还没动过数据，这里是空的，属正常。</p>') + '</section>';
    document.getElementById('trcMask').classList.add('show');
  };
  WB.closeTrace = function () { document.getElementById('trcMask').classList.remove('show'); };

  /* ═════ F1 上传与拆解 ═════ */
  /* 上传卡完全由真实输入驱动：没料就只有一个拖拽区，不许出现任何"已解析"的假象 */
  function renderF1u() {
    var el = document.getElementById('wbF1u'); if (!el) return;
    var fs = (global.DEMO && DEMO.list) ? DEMO.list() : [];
    var st = WB.status ? WB.status() : { generated: 0 };
    var bySlot = { cap: [], std: [], rec: [] };
    fs.forEach(function (f) { (bySlot[f.slot] || (bySlot[f.slot] = [])).push(f.name); });
    var html = '<div id="fzHost"></div>';
    if (fs.length) {
      html += '<div class="up-slots">' +
        slot('检测能力范围表', bySlot.cap,
          (global.TS && TS.sel().cutLib)
            ? '本次未传 · 沿用库内 ' + TS.sel().cutLib.cutVer + ' 那次的裁剪结果'
            : '已收到 · 待解析') +
        slot('检测依据标准文件', bySlot.std, bySlot.std.length ? '待正文识别标准号' : '缺 · 没有依据我不能出稿') +
        slot('检测报告 / 原始记录单', bySlot.rec, bySlot.rec.length ? '用于补型号与参数命名' : '可选 · 缺了会降低置信度') +
        '</div>';
    }
    /* 跨任务续改：F1 没跑，就别摆任务发现 / 拆解进度 / 进收件箱这些 F1 专属块 */
    if (st.generated && global.TS && TS.sel().cutLib) {
      var c9 = TS.sel().cutLib;
      html += '<div class="f1-sec"><h4>拆解与问答<span class="sh">本次跳过 · 复用库内成果</span></h4>' +
        '<div class="f1-note">这份 <b>' + esc(TS.sel().code) + '</b> 在标准成果库里已经有 <b>' + esc(c9.ver) +
        '</b> 并入过库（' + esc(c9.importedAt || '') + '）。本次不重跑拆解、不重新提问：' +
        '能力裁剪沿用 <b>' + esc(c9.cutVer) + '</b> 那次结果（' + esc(c9.cover || '') + '），' +
        '问答按库里已确认的口径直接落定。要改数据直接说改动，或者线下改完传回来。</div>' +
        '<div class="f1-acts"><button class="btn-outline" onclick="WB.redoF1()">还是要重新拆解（跑完整 F1）</button></div></div>';
    } else if (st.generated) {
      var tk0 = global.TS ? TS.sel() : { code: '', hits: [] };
      var lib = (tk0.hits && tk0.hits.length) ? tk0.hits[0] : '已存档 · 未拆解';
      html += '<div class="f1-sec"><h4>任务发现<span class="sh" data-annotate="ws-crosstask">一个任务 = 一份标准文件（同一份标准可开新任务续改）</span></h4>' +
        '<table class="task-tbl"><tr><th>标准文件</th><th>层级角色</th><th>覆盖样品 / 型号</th><th>库状态</th><th>建议</th><th></th></tr>' +
        task(tk0.code, '本次拆解依据', '2 个样品 / 8 个型号', lib, '独立成任务', 1);
      if (/802\\.3/.test(tk0.code)) {
        html += task('DL/T 802.1—2023', '总标准（集合型，不直接产数据）', '电缆保护管全类型索引', '已存档 · 未拆解', '只建分类节点，不建任务', 0) +
          task('DL/T 802.4—2023', '子标准（波纹型，802.1 点名）', '能力表未覆盖', '未上传', '本次不拆', 0);
      }
      html += '</table><div class="f1-note">' +
        (/802\\.3/.test(tk0.code)
          ? '能力表只覆盖实壁类，所以只生成 1 个任务；若波纹型也要拆，需要补传 DL/T 802.4—2023，我会另开一个任务。'
          : '这次只生成 1 个任务：' + tk0.code + '。能力表若还覆盖别的标准，说一声我按每份标准各开一个任务。') +
        '</div></div>' +
        '<div class="f1-sec"><h4>拆解进度</h4><div id="f1Stages">' +
        ['识别标准文件|' + (tk0.code || '待正文识别') + ' · 规范化编号 + 年号',
         '命中库|元数据命中 · 文件本体按环境隔离 · 本环境成果可复用',
         '任务发现|1 个任务 · 2 个样品 / 8 个型号',
         '系统对齐|33 个实体 · 标准骨架取结构 → 本环境逐实体比对',
         '逐 sheet 生成|' + (global.DEMO ? DEMO.sheetCount() : 23) + ' 张 · 166 参数 / 42 判定条件']
          .map(function (x) { var a = x.split('|');
            return '<div class="wb-stage done"><span class="dot"></span>' + esc(a[0]) + '<span class="out">' + esc(a[1]) + '</span></div>'; })
          .join('') + '</div>' +
        '<div class="f1-acts"><button class="btn-save" onclick="WB.openArt(\'inbox\')">进入问题收件箱</button>' +
        '<button class="btn-outline" onclick="WB.ask(\'命中库了，按库内成果拆还是按我上传的拆？\')">问：命中库怎么拆</button></div></div>';
    }
    el.innerHTML = html;
    if (global.DEMO) DEMO.paint();          // 拖拽区永远在，且必须最后挂
    syncSlots();
  }
  function slot(t, files, st) {
    return '<div class="slot ' + (files.length ? 'ok' : 'warn') + '"><div class="st-t">' + esc(t) + '</div>' +
      '<div class="st-f">' + (files.length
        ? files.map(function (f) { return '<i class="fa fa-file-pdf-o"></i> ' + esc(f); }).join('<br/>')
        : esc(st)) + '</div>' +
      (files.length ? '<div class="st-s">' + esc(st) + '</div>' : '') + '</div>';
  }
  function task(code, role, cov, lib, sug, on) {
    return '<tr class="' + (on ? 'on' : '') + '"><td><b>' + esc(code) + '</b></td><td>' + esc(role) + '</td>' +
      '<td>' + esc(cov) + '</td><td>' + esc(lib) + '</td><td>' + esc(sug) + '</td>' +
      '<td>' + (on ? '<span class="ok2"><i class="fa fa-check-circle"></i> 已确认</span>'
                   : '<button class="btn-outline xs" onclick="this.parentNode.innerHTML=\'<span class=\'ok2\'>已确认</span>\'">加入</button>') + '</td></tr>';
  }


  WB.markFinal = function () { S.finalized = 1; S.generated = 1; writeback('final'); save(); paintHeader(); };
  /* 回执：写动作必须在对话里留下可点的凭据，而不是只弹一句系统提示 */
  function receipt(html, acts, anchor) {
    say('ai', 'AI 助手', '<div class="rc"' + (anchor ? ' data-anchor="' + anchor + '"' : '') + '>' +
      html + (acts ? '<div class="rc-a">' + acts + '</div>' : '') + '</div>');
    paintChat();
  }
  WB.receipt = receipt;
  /* 稿件里的真实数据量，入库回执与产出列表都用它，不再写死 */
  function dataRows() {
    var sd = global.SHEET_SEED || {}, g = function (k) { return ((sd[k] || {}).rows || []).length; };
    return g('20_样品') + ' 样品 · ' + g('40_型号') + ' 型号 · ' + g('50_试验项') + ' 试验项 · ' +
      (g('60_控制参数') + g('70_测量参数') + g('80_计算参数') + g('90_标称值')) + ' 参数 · ' +
      g('A1_判定条件') + ' 判定条件';
  }
  function counts4() {
    var un = 0, sk = 0;
    RAW.forEach(function (q) { var a = S.answers[q.id]; if (!a) un++; else if (a.mode === 'skip') sk++; });
    return { un: un, sk: sk, ai: aiCnt(), scope: SCOPE.filter(function (q) { return !S.answers[q.id]; }).length };
  }
  /* 同类动作合并成一行累计，避免一次批量操作刷出满屏长句 */
  function mini(tag, n, item) {
    var last = S.chat[S.chat.length - 1];
    if (last && last.tag === tag) {
      last.n += n; last.items.push(item); last.text = tag === 'skip' ? skipLine(last) : decideLine(last);
      return last;
    }
    var m = { who: 'sys', name: '系统', at: now(), tag: tag, n: n, items: [item] };
    m.text = tag === 'skip' ? skipLine(m) : decideLine(m);
    S.chat.push(m); return m;
  }
  function skipLine(m) {
    return '<span class="mini"><i class="fa fa-clock-o"></i><b>跳过 ' + m.n + ' 处</b>' +
      (m.items.length > 2 ? '<span>· ' + m.items.length + ' 类</span>'
        : '<span>· 占位 ' + esc(m.items[0].v) + '</span>') +
      '<span class="u">不阻塞出稿 · F3 入库前再问 · 可撤销</span></span>';
  }
  function decideLine(m) {
    var top = m.items.slice(0, 2).map(function (x) { return esc(x.v) + ' ×' + x.c; }).join('、');
    return '<span class="mini"><i class="fa fa-magic"></i><b>AI 自决落库 ' + m.n + ' 处</b>' +
      (m.items.length > 2 ? ' · ' + m.items.length + ' 类' : ' · ' + top) +
      '<span class="u">入库后生成自决清单 · 本页可查、可撤销</span></span>';
  }
  WB.counts = counts4;
  WB.demo = function () { return global.TS ? TS.live() : true; };
  WB.publishBlock = function () { return publishBlock(); };
  /* 进度节点点下去应该回到"当时那一段对话"，而不是再生成一张一模一样的卡 */
  WB.jumpTo = function (sel, label) {
    /* token → 选择器：anchor:xxx 找对话里带锚点的那一条，其余是产物卡 */
    var kind = /^anchor:/.test(sel) ? sel.replace('anchor:', '') : '';
    if (kind) sel = '#wbChat [data-anchor=' + kind + ']';
    var host = document.getElementById('wbChat');
    var el = host ? host.querySelector(sel) : null;
    /* 产物卡类节点：这一步已经做过但卡片没展开过，就把它展开（同一张卡，不新造记录） */
    if (!el && /^#art_/.test(sel)) {
      var k = sel.replace('#art_', '');
      var done = { upload: 1, inbox: !!S.qopen, sheet: !!S.generated, f3: !!(S.finalized || S.imported) }[k];
      if (done) { _wb.openArt(k); el = document.getElementById(k === 'upload' ? 'art_upload' : 'art_' + k); }
    }
    if (!el) {
      say('ai', 'AI 助手', '<b>' + esc(label) + '</b>这一步在这个任务里还没发生，对话里没有对应记录，' +
        '所以我不能跳。做完上一步它会自动出现在这里。');
      paintChat(); return;
    }
    el.scrollIntoView({ block: /wb-art/.test(el.className) ? 'start' : 'center', behavior: 'smooth' });
    el.classList.remove('jumped'); void el.offsetWidth; el.classList.add('jumped');
    setTimeout(function () { el.classList.remove('jumped'); }, 1800);
  };
  /* 轻提示：只用来解释"为什么不能在这里改"，不替代对话留痕 */
  WB.d0Count = d0Count;
  WB.toast = function (msg) {
    var el = document.getElementById('wbToast');
    if (!el) { el = document.createElement('div'); el.id = 'wbToast'; el.className = 'wb-toast'; document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(function () { el.classList.remove('show'); }, 2800);
  };
  /* 「去答必答 / 逐条看」不是打开卡片就完事：要落到第一条还没答的问题上并闪一下，
     否则卡片几千像素高，用户点完按钮看到的还是原来那段 */
  WB.goNext = function (kind) {
    var pool = kind === 'scope' ? SCOPE : RAW;
    var q = null;
    for (var i = 0; i < pool.length; i++) { if (!S.answers[pool[i].id]) { q = pool[i]; break; } }
    WB.openArt('inbox');
    var host = document.getElementById('wbChat');
    var el = q ? (host && host.querySelector('[data-q="' + q.id + '"]')) : null;
    if (!el) { var card = document.getElementById('art_inbox'); if (card) card.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    setTimeout(function () { el.classList.remove('flash'); }, 1500);
  };
  WB.qOpen = function () { S.qopen = 1; save(); };
  WB.confirmFinalize = function () { WB.finalize(); };
  /* 已经入库的任务再喊"拆/生成"，是另一件事了：提醒开新任务，别把两个标准混在一个任务里 */
  function doneTaskHint(t) {
    if (!S.imported) return false;
    var lastVer = ((t.outputs || [])[0] || {}).ver || 'vN-final';
    say('ai', 'AI 助手', '<b>' + esc(t.code) + '</b> 这个任务已经走完 F1→F2→F3。' +
      '<b>但任务不是标准的唯一容器</b>：一个任务只处理一份标准文件，同一份标准可以开新任务接着改。' +
      '10 天后要改这份的数据，就<b>新建一个任务、只传标准文件（能力表不用重传，沿用库里那次的裁剪结果）</b>，' +
      '我跳过 F1 直接进 <b>F2 改稿 + F3 入库</b>，版本从 ' + esc(lastVer) + ' 往后接着排，基线与留痕跨任务可见。' +
      '反过来，一个任务里别混两份标准，否则稿件版本与入库回执会串。' +
      '<div class="rc-a"><button class="ra" onclick="TS.create()">新建任务（续改这份 / 拆新标准）</button>' +
      '<button class="ra" onclick="WB.showImportReceipt()">只看这次入库结果</button></div>');
    paintChat(); return true;
  }
  WB.doneHint = doneTaskHint;
  WB.can = ok;          // demo 层带料开新任务之前，先问一句这个角色有没有建任务的权利
  WB.libHit = libRec;   // demo 层的步骤文案要按库里是否建档如实写
  WB.qStage = function (v) { if (v === undefined) return S.qstage; S.qstage = v; save(); };
  WB.syncStats = function () { renderInbox(); renderArtNav(); };
  WB.qopen = function () { return S.qopen ? 1 : 0; };
  WB.qskip = function () { return S.qskip ? 1 : 0 };
  /* 跨任务续改入口：起点取库内已入库版本，跳过 F1，直接 F2 改稿 + F3 入库 */
  WB.resumeF23 = function () {
    var base = (global.DEMO && DEMO.libDone) ? DEMO.libDone(global.TS ? TS.sel().code : '') : null;
    if (!base) {
      say('ai', 'AI 助手', '这份标准在库里没有已入库的成果，跳不过 F1——得先拆一遍才有稿件可改。');
      paintChat(); return;
    }
    S.qskip = 1; S.base = base.ver;
    var lib = 0;
    RAW.forEach(function (q) {
      if (S.answers[q.id]) return;
      S.answers[q.id] = { choice: String(q.cand || '').split('、')[0].trim() || '按库内已确认口径',
        other: '', mode: 'answer', fromLib: 1 };
      lib++;
    });
    S.qstage = 'done'; save();
    if (lib) say('sys', '系统', '已按<b>库内沉淀的问答口径</b>落定 <b>' + lib + '</b> 条问题（上一个任务里人工确认过的答案），' +
      '本次续改不重新提问；要改哪一条，说改动即可，我会开新版本重算派生列。');
    if (global.DEMO) DEMO.resumeF23(base);
    renderInbox(); paintHeader(); paintChat(); renderArtNav();
  };
  /* 「仍在这里重拆」：版本线接在那个任务后面，不另起一条 v1 */
  WB.dupRedo = function (i) {
    var t = (global.TS ? TS.all()[i] : null) || {}, mx = 0;
    (t.outputs || []).forEach(function (o) {
      var n = parseInt(String(o.ver || '').replace(/[^0-9]/g, ''), 10);
      if (n > mx) mx = n;
    });
    global.ORCver = mx + 1;
    say('sys', '系统', '确认在这条任务里重拆一遍 <b>' + esc(t.code || '') + '</b>：' +
      (mx ? '版本线接在它的 <b>v' + mx + '</b> 后面，从 <b>v' + (mx + 1) + '-draft</b> 起排，不另起一条 v1。'
        : '那个任务还没出过稿，两边都从 <b>v1-draft</b> 起——但请只留一条任务线，另一条记得归档。') +
      '那个任务保留不动，随时可以回去。');
    paintChat();
    var f = global.DUPGO; global.DUPGO = null;
    if (!f) {
      say('ai', 'AI 助手', '这一步的上下文已经过期（中间刷新过页面）。再说一次「生成初版稿件」，我就接着拆。');
      paintChat(); return;
    }
    f();
  };
  WB.redoF1 = function () {
    S.qskip = 0; S.base = ''; save();
    say('ai', 'AI 助手', '好，那按你这次上传的文件重新拆一遍：拆解分析 → 抛问题 → 问题确认完才出稿。');
    paintChat();
    if (global.DEMO) { DEMO.publishSkip = 1; DEMO.f1('ask', '重新拆解这份标准'); }
  };
  WB.showImportReceipt = function () { WB.openArt('f3'); };
  WB.refreshInbox = function () { renderInbox(); paintChat(); };
  WB.renderF1 = function () { renderF1u(); syncSlots(); };
  WB.renderF3 = function () { renderF3(); };
  WB.status = function () { return { generated: !!S.generated, finalized: !!S.finalized, imported: !!S.imported, ver: global.ORCver || 1 }; };
  WB.finalize = function () {
    if (!ok('finalize')) { noPerm('finalize'); return; }
    /* 幂等：已经定稿就别再排一个同版本号，产出列表里出现两条 v2-final 是假历史 */
    if (S.finalized) {
      say('ai', 'AI 助手', '这一版 <b>v' + (global.ORCver || 1) + '-final</b> 已经定稿了，定稿不可变。' +
        '要再改就告诉我改哪儿，我开新版本再定。');
      paintChat(); return;
    }
    var c = counts4();
    if (c.un && !S.qskip) {
      say('ai', 'AI 助手', '还有 <b>' + c.un + '</b> 条没处置，不能定稿。' + artShell('inbox', { su: c.un + ' 条未处置' }, 1));
      paintChat(); return;
    }
    if (c.un && S.qskip) {
      say('sys', '系统', '这条标准的 <b>' + c.un + '</b> 个问答在上一个任务里已经答完并沉淀进标准成果库，' +
        '本次续改<b>不重新提问</b>，所以这道闸口按库内记录放行。');
    }
    /* 第二道闸口：F2/F3 追加问题箱。新发的一轮没答完同样不能定稿 */
    var ro = roundOpen();
    if (ro) {
      var rr = firstOpenRound();
      say('ai', 'AI 助手', '这一版还有 <b>' + ro + '</b> 条<b>追加问题</b>没裁决' +
        (rr ? '（问题箱 · 第 ' + rr.no + ' 轮 · ' + (ROUND_CN[rr.stage] || rr.stage) + '）' : '') +
        '，不能定稿。这是 F2/F3 <b>新发的一轮问题箱</b>，不是把 F1 已确认的 ' + RAW.length +
        ' 条重开——那批答案原样封着，进度与留痕都不往回跳。' + (rr ? roundCard(rr) : ''));
      paintChat(); renderArtNav(); paintHeader(); return;
    }
    var ver = 'v' + (global.ORCver || 1) + '-final';
    WB.markFinal();
    var f = global.DEMO ? DEMO.emit(ver) : null;
    if (global.TS && f) TS.addOutput({ ver: ver, state: '定稿', sheets: f.sheets, size: f.size,
      rows: dataRows(), skips: c.sk, at: now(), hits: [] });
    paintHeader(); renderArtNav();          // 新版本一落地，顶栏与左栏立刻换
    if (global.F2) F2.render();
    renderF3(); renderArtNav();
    if (global.ORC && ORC.trace) ORC.trace({ intent: '定稿', kind: 'finalize',
      text: '把这一版定稿，锁 ' + ver + ' 不可变；' +
        (libRec() ? '问答与拆解成果回写标准成果库' : '库里暂无这份标准的建档记录，本次未回写'), verLabel: ver });
    receipt('<div class="rc-t"><i class="fa fa-lock"></i>稿件已定稿 <b>' + ver + '</b>' +
      (f ? '<span class="rc-m">' + f.sheets + ' sheet · ' + Math.round(f.size / 1024) + ' KB</span>' : '') + '</div>' +
      '<div class="rc-l">定稿不可变，再改会自动开新版本。' +
      (S.qskip ? '问答沿用库内 <b>' + esc(S.base || 'vN-final') + '</b> 那次已确认的 ' + RAW.length + ' 条，本次未重新提问。'
        : c.sk ? '其中 <b>' + c.sk + '</b> 处是跳过——按口径不阻塞定稿，F3 入库前会再问一次。' : '全部问题均已人工确认。') +
      (c.ai ? ' 已有 <b>' + c.ai + '</b> 处 AI 自决落库。' : '') +
      (manualCnt() ? ' 另有 <b>' + manualCnt() + '</b> 处人工承担 D0 校验冲突，已记入变更记录。' : '') +
      libTail('final') + '</div>',
      (f ? '<a class="dl" download="' + f.name + '" href="' + f.url + '"><i class="fa fa-download"></i> 下载定稿</a>' : '') +
      '<button class="ra" onclick="WB.openArt(\'f3\')">去预检入库</button>', 'final');
    if (global.DEMO) DEMO.mountQuick();
  };
  WB.markGenerated = function () {
    S.generated = 1; S.qopen = 1; if (S.imported) S.imported = 2; save();
    /* 库页面的治理规则⑤写的是「每次生成 / 定稿 / 入库都回写本页」——
       出稿这一步原来只写任务存档，不回写库，那条规则是空的。 */
    writeback('draft');
    // 出稿这一刻问题才真实存在：收件箱、上传卡、顶栏必须一起翻过来
    renderInbox(); renderF1u(); paintHeader(); paintChat();
  };
  WB.ask = function (t) {
    t = String(t || '').trim();
    /* 发送即清空输入框：统一在入口清，不再每条分支各清一次（之前好几条分支忘了清） */
    var inp = document.getElementById('wbBatch');
    if (inp && t) inp.value = '';
    if (S.authAsk && /(确认|授权|同意|按|执行)/.test(t)) {
      S.authAsk = 0; S.auth = 1; say('me', '我', esc(t));
      say('sys', '系统', '已记录你的逐条授权：<b>' + (function () { var p = alignPlan(), q = function (k) { return (p.by[k] || {}).n || 0; }; return q('变更') + ' 处变更 / ' + q('停用') + ' 处停用'; })() +
        '</b>，写入审计日志。开始分块入库。');
      paintChat(); WB.importRun(); return;
    }
    if (S.imported && /(拆|生成|初稿|重新拆)/.test(t) && !/入库|回执|结果/.test(t)) { doneTaskHint(TS.sel()); return; }
    if (/(同意).*(默认)|默认.*(同意|采纳|采纳默认)/.test(t)) {
      say('me', '我', esc(t)); paintChat(); _wb.adoptAll(); return;
    }
    if (/(续改|接着改|不重新拆|跳过拆解|只走|跨任务|直接改已入库)/.test(t) && !S.generated) {
      say('me', '我', esc(t) + '<span class="trg">触发：对话</span>');
      paintChat(); WB.resumeF23(); return;
    }
    if (/(立马|马上|直接|先|立刻).*(出稿|出初稿|初稿|稿件)|^(先)?出稿/.test(t)) {
      say('me', '我', esc(t) + '<span class="trg">触发：对话</span>');
      if (!S.qopen && !S.generated) { say('ai', 'AI 助手', '还没开始拆。说「生成初版稿件」我就拆。'); paintChat(); return; }
      paintChat(); DEMO.publish(); return;      // 没确认完就只报"还有几条没确认"，不出稿
    }
    if (/(确认入库|授权入库|可以入库|执行入库|入库吧|帮我入库|把.*入库)/.test(t) && !/怎么|如何|为什么/.test(t)) {
      say('me', '我', esc(t));
      if (!S.finalized && !S.generated) { say('ai', 'AI 助手', '还没有稿件可以入库。先「生成初版稿件」，校完定稿再入库。'); paintChat(); return; }
      var pl0 = alignPlan(), q0 = function (k) { return (pl0.by[k] || {}).n || 0; };
      if (q0('待确认')) { paintChat(); WB.openArt('f3'); say('ai', 'AI 助手', '还有 <b>' + q0('待确认') + '</b> 处系统对齐没定，写操作算不出来。先答完必答。'); WB.paintChatNow(); return; }
      if ((q0('变更') + q0('停用')) && !S.auth) {
        paintChat(); WB.openArt('f3');
        say('ai', 'AI 助手', '这次会动到已在流转的数据：<b>' + q0('变更') + ' 处变更、' + q0('停用') + ' 处停用</b>。' +
          '我不会替你按。在预检页勾掉那条逐条确认，或者直接回我一句「<b>确认授权入库</b>」，我就执行。');
        WB.paintChatNow(); S.authAsk = 1; return;
      }
      S.auth = 1; paintChat(); WB.importRun(); return;
    }
    if (S.authAsk && /确认授权|授权|确认|同意/.test(t)) { S.authAsk = 0; S.auth = 1; say('me', '我', esc(t)); WB.importRun(); return; }
    if (/(定稿|锁定|锁版)/.test(t) && !/怎么|如何|什么是|为什么|能不能|可不可以/.test(t)) {
      say('me', '我', esc(t));
      if (!S.generated) { say('ai', 'AI 助手', '还没有稿件可定稿。先说「生成初版稿件」，或点上面那个按钮。'); paintChat(); return; }
      if (S.finalized) { say('ai', 'AI 助手', '这一版 <b>v' + (global.ORCver || 1) + '-final</b> 已经定稿了，定稿不可变。要再改我就开新版本。'); paintChat(); return; }
      paintChat(); WB.finalize(); return;
    }
    var atts = global.DEMO ? DEMO.staged() : [];
    if (!t && !atts.length) return;
    /* 附件是"点发送才提交"：先把这条消息发出去，再落地上传（含自动续跑） */
    if (atts.length) {
      say('me', '你', (t ? esc(t) : '（发送附件）') + '<div class="sent-att">' + atts.map(function (a) {
        return '<span><i class="fa ' + (a.slot === 'img' ? 'fa-image' : 'fa-paperclip') + '"></i> ' + esc(a.name) + '</span>';
      }).join('') + '</div>');
      paintChat();
      DEMO.commit();
      /* 上传记录与自动续跑已经把"缺什么、接下来做什么"答完了；
         这句话只有落到能真干活的意图上才继续处理，不再补一句泛泛的引导 */
      if (t && global.DEMO) DEMO.ask(t);
      return;
    }
    if (global.DEMO && DEMO.ask(t)) return;
    if (global.ORC) ORC.ask(t); else say('sys', '系统', 'AI 执行器没加载上，刷新一下再试。');
  };
  global.WB = WB;
  function gate(left, why) {
    var b = document.getElementById('btnRun'), t = document.getElementById('wbGateTxt');
    if (b) { b.disabled = left > 0; b.title = left ? why : ''; }
    if (t) t.textContent = left ? why : '';
  }

  global.WBInit = function (raw) {
    RAW = raw; build();
    var d = load(); S.collapsed = d.c || {};
    if (global.TS) {
      /* 首屏就是"当前任务"的样子：对话与处置只认任务快照。
         这里不能再拿全局桶覆盖一遍——那会把刚 hydrate 出来的处置换成别的任务或旧种子的。 */
      if (global.DEMO && DEMO.hydrate) DEMO.hydrate(TS.sel());
      hydrate(TS.sel());
      if (!S.chat.length) { WB.boot(); return; }
      WB.restore(d); render(); return;
    }
    S.answers = d.a || {}; S.chat = d.ch || [];
    if (!S.chat.length) { WB.boot(); return; }
    WB.restore(d); render();
  };
  function renderTasks() { if (global.TS) TS.render(); }
  WB.pickTask = function (i) { if (global.TS) TS.pick(i); };
  function renderChipsSafe() { var e = document.getElementById('attChips'); if (e && global.DEMO) e.innerHTML = ''; }
  WB.archive = function () {
    if (global.TS) TS.saveSession(S.chat, S.answers,
      { gen: S.generated, fin: S.finalized, imp: S.imported, ver: global.ORCver || 1 });
    if (global.TS && TS.saveTraces && global.ORC && ORC.getTraces) TS.saveTraces(ORC.getTraces());
  };
  WB.switchTask = function (i) {
    var t = TS.all()[i];
    document.getElementById('wbTaskName').textContent = t.code;
    if (global.DEMO && DEMO.hydrate) DEMO.hydrate(t);   // 料与稿件跟着任务走
    hydrate(t);                                          // 版本、问答处置、对话记录一起换
    OPEN = { upload: 1 };
    if (S.chat.length) {                       // 种子脚本或上次离开时的对话，原样恢复
      paintChat(); render(); paintArts();
      if (global.DEMO) DEMO.mountQuick(); return;
    }
    WB.boot(); paintArts();
  };
  function paintArts() { ['upload', 'inbox', 'f3'].forEach(renderStage); }
  /* silent：调用方接管第一句话——「带料开的新任务」料已经在路上了，就别再喊上传 */
  WB.newTask = function (opts) {
    if (!ok('task.create')) { noPerm('task.create'); return; }
    if (global.DEMO && DEMO.hydrate) DEMO.hydrate(TS.sel());
    hydrate(TS.sel());
    S.answers = {}; S.qopen = 0;
    S.chat = []; S.answers = {}; OPEN = { upload: 1 }; S.generated = 0; S.finalized = 0; S.imported = 0;
    S.rounds = [];
    if (!(opts && opts.silent)) {
      say('ai', 'AI 助手', '新任务已建。先上传<b>检测能力范围表</b>和<b>检测依据标准文件</b>，' +
        '我从正文识别标准号并判断该拆几个任务。' + artShell('upload', { su: '拖拽或点击上传' }, 1));
    }
    paintChat(); render();
    if (global.DEMO) { DEMO.resetState(); DEMO.mountQuick(); }
  };
  global.WBTasks = TASKS;
  global.WBsyncTasks = function () {
    TASKS[0].q = RAW.length;
    TASKS[0].st = S.imported ? '已入库' : (S.generated ? '校稿中' : '校稿中');
    renderTasks();
  };
})(window);
