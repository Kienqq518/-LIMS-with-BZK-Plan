/**
 * 任务与文件：左栏任务列表 + 右侧「文件 / 预览」面板
 * 每个任务都有输入（上传的料）与产出（稿件版本），看得见也下得走。
 */
(function (global) {
  'use strict';
  var KEY = 'lims.wb.tasks.v4';
  var esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };
  var SLOT_TI = { cap: '检测能力范围表', std: '检测依据标准文件', rec: '检测报告 / 原始记录单', img: '截图 / 图片' };
  var SEED = [
    /* ── 1 料没齐：只传了能力表，缺检测依据标准文件 ── */
    { code: 'DL/T 802.3—2023', nm: '实壁类塑料电缆导管', status: '待补料', stage: 1,
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' }],
      outputs: [], hits: ['库里已有该标准，未拆解'], ansN: 0, skipN: 0, pend: '',
      chat: [['ai', '把<b>检测能力范围表</b>和<b>检测依据标准文件</b>放进来，我拆成可下载的 Excel 稿件，再落进样品数据。']] },

    /* ── 2 料齐了，拆解中：问题已抛出，答了一部分，稿件还没出 ── */
    { code: 'GB/T 12706.2—2020', nm: '中压电力电缆（6kV~30kV）', status: '拆解中', stage: 1,
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' }, { name: 'GB-T 12706.2-2020.pdf', size: 3211264, slot: 'std' },
        { name: 'SLCL-01-03电线电缆直流电阻试验数据记录单.doc', size: 61440, slot: 'rec' }, { name: 'SLCL-01-07热延伸试验记录单.doc', size: 49152, slot: 'rec' }],
      outputs: [], hits: ['命中库内元数据 · 拆解成果未生成'], ansN: 34, skipN: 0, pend: 'answering',
      chat: [['ai', '料齐了，4 份。我开始拆 <b>GB/T 12706.2—2020</b>。'],
        ['ai', '<div class="th ok"><div class="th-h"><i class="fa fa-check"></i>已完成 · 5 步</div><div class="th-b">'
          + '<div class="th-l">正文识别标准号：GB-T 12706.2-2020.pdf → 规范化 GBT-12706.2-2020</div>'
          + '<div class="th-l">命中标准成果库：元数据已有，拆解成果还没有</div>'
          + '<div class="th-l">任务发现：1 个任务 · 中压电力电缆（6kV~30kV）</div>'
          + '<div class="th-l">系统对齐：公司基线取骨架 → 本客户环境逐实体比对</div>'
          + '<div class="th-l">按能力范围裁剪：砍掉 2 个做不了的量程档</div></div></div>'],
        ['ai', '拆出 <b>99 条</b>要人定的问题，其中 <b>6 条必答</b>（范围级，不可跳过）。必答不答完，稿件出不了。'],
        ['me', '必答第一条按「先按公司基线取骨架再对齐本客户环境」，其余必答按你给的默认。'],
        ['sys', '范围级 6 条已落定。字段级已处置 <b>34</b> 处，还剩 <b>65</b> 处——继续答，或者说「剩下的都按默认」。'] ] },

    /* ── 3 初版稿件已生成，问题已答完 ── */
    { code: 'EN 50306-2:2020', nm: '铁路机车车辆电缆', status: '待校稿', stage: 2,
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' }, { name: 'EN 50306-2.pdf', size: 1845760, slot: 'std' },
        { name: 'EN50306.docm', size: 96256, slot: 'rec' }],
      outputs: [{ ver: 'v1-draft', state: '初稿', sheets: 23, size: 638976, rows: '3 样品 · 11 型号 · 24 试验项 · 208 参数', at: '2026-11-25 10:12' }],
      hits: ['命中库内成果 v3-final', '沉淀范围级问答 5 条'], ansN: 99, skipN: 0, pend: '',
      samples: ['S01 EN 50306-2 · 无卤低烟聚烯烃绝缘电缆', 'S02 EN 50306-2 · 交联聚烯烃绝缘电缆', 'S03 EN 50306-2 · 乙丙橡胶绝缘软电缆'],
      chat: [['ai', '拆完了，<b>99 条</b>问题已全部处置，稿件出在这一版。'],
        ['ai', '<div class="file"><span class="ic"><i class="fa fa-file-excel-o"></i></span>'
          + '<span class="fn">EN-50306-2-2020_v1-draft.xlsx</span><span class="fs">23 sheet · 624 KB</span>'
          + '<span class="fs">待专家复核</span></div>'
          + '下一步：点<b>校稿与定稿</b>逐张看，或者直接告诉我要改哪儿。'] ] },

    /* ── 4 F1 完毕，等 F2：点 F2 后 AI 问「你要改哪儿」 ── */
    { code: 'EN 50264-3-1:2020', nm: '铁路机车车辆用电缆（柔性）', status: '待校稿', stage: 2,
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' }, { name: 'EN 50264-3-1.pdf', size: 2411520, slot: 'std' },
        { name: 'EN50264.docm', size: 108544, slot: 'rec' }],
      outputs: [{ ver: 'v1-draft', state: '初稿', sheets: 23, size: 642048, rows: '2 样品 · 9 型号 · 19 试验项 · 186 参数', at: '2026-11-26 09:41' }],
      hits: ['命中库内成果 v2-final', '沉淀范围级问答 4 条'], ansN: 99, skipN: 0, pend: 'f2-open',
      samples: ['S01 EN 50264-3-1 · 柔性无卤低烟电缆', 'S02 EN 50264-3-1 · 屏蔽型柔性电缆'],
      chat: [['ai', '<b>EN 50264-3-1:2020</b> 拆完，初版稿件在这里。'],
        ['ai', '<div class="file"><span class="ic"><i class="fa fa-file-excel-o"></i></span>'
          + '<span class="fn">EN-50264-3-1-2020_v1-draft.xlsx</span><span class="fs">23 sheet · 627 KB</span>'
          + '<span class="fs">待专家复核</span></div>'
          + '这版有 <b>3 处</b>我按推断填的（环刚度归属层级、低温冲击取样数、成束燃烧供火类别），色标是「AI推断」。'
          + '你要改哪儿？说具体点我就能动手，比如「把 90_标称值 里 SN4 的下限改成 95」。'] ] },

    /* ── 5 已按你的话出第二版，等你说「把这一版定稿」 ── */
    { code: 'IEC 61156-5:2012', nm: '铁路机车用通讯电缆（数据线）', status: '校稿中', stage: 2,
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' }, { name: 'IEC 61156-5-2012.pdf', size: 2129920, slot: 'std' },
        { name: '数据线.docm', size: 118784, slot: 'rec' }],
      outputs: [{ ver: 'v2-draft', state: '二稿', sheets: 23, size: 651264, rows: '1 样品 · 5 型号 · 6 试验项 · 58 参数 · 54 判定条件', at: '2026-11-27 14:08' },
        { ver: 'v1-draft', state: '初稿', sheets: 23, size: 648192, rows: '1 样品 · 5 型号 · 6 试验项 · 58 参数 · 54 判定条件', at: '2026-11-27 13:52' }],
      hits: ['命中库内成果 v2-final', '沉淀范围级问答 4 条', '报告 RC20260500101 已回读比对'],
      ansN: 99, skipN: 0, pend: 'await-finalize', ver: 2,
      samples: ['S01 铁路机车用通讯电缆'],
      chat: [['me', '特性阻抗的判定区间改成 85~115，衰减 100MHz 的上限按 20.0 dB/100m。'],
        ['sys', '解析出 <b>2 处</b>稿件补丁 → 90_标称值 <code>S01-T02-N03</code> 区间 [85,150] → <b>[85,115]</b>；'
          + 'A1_判定条件 <code>S01-T01-N09@100MHz</code> ≤22.0 → <b>≤20.0</b>'],
        ['ai', '<div class="rc"><div class="rc-t"><i class="fa fa-code-fork"></i>已生成新版本 <b>v2-draft</b>'
          + '<span class="rc-m">23 sheet · 636 KB</span></div>'
          + '<div class="rc-l">v1-draft 保留可对比；派生列（报告展开式、计算顺序）已联动重算，D0 校验真缺陷 0。</div>'
          + '<div class="rc-a"><span class="dl"><i class="fa fa-download"></i> 下载 v2-draft</span>'
          + '<span class="u">确认没问题就说「把这一版定稿」</span></div></div>'] ] },

    /* ── 6 F1 F2 完成，v2-final 待入库 ── */
    { code: 'EN 50382-2:2020', nm: '铁路机车车辆用无卤低烟电缆', status: '已定稿待入库', stage: 3,
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' }, { name: 'EN 50382-2.pdf', size: 1986560, slot: 'std' },
        { name: 'EN50382 原始记录单.doc', size: 87040, slot: 'rec' }],
      outputs: [{ ver: 'v2-final', state: '定稿', sheets: 23, size: 655360, rows: '2 样品 · 7 型号 · 14 试验项 · 132 参数 · 38 判定条件', at: '2026-11-27 15:20', skips: 0 }],
      hits: ['命中库内成果 v1-final', '沉淀范围级问答 3 条'], ansN: 99, skipN: 0, pend: 'await-import', ver: 2,
      samples: ['S01 EN 50382-2 · 无卤低烟阻燃电缆', 'S02 EN 50382-2 · 耐高温硅橡胶绝缘电缆'],
      chat: [['me', '把这一版定稿。'],
        ['ai', '<div class="rc"><div class="rc-t"><i class="fa fa-lock"></i>稿件已定稿 <b>v2-final</b>'
          + '<span class="rc-m">23 sheet · 640 KB</span></div>'
          + '<div class="rc-l">定稿不可变，再改会自动开新版本。99 条问题全部人工确认，没有跳过项。拆解成果已回写标准成果库。</div></div>'],
        ['ai', '要入库就说<b>「帮我入库」</b>，或点<b>预检入库</b>。这次会新建 4 个型号、挂载 11 个试验项、复用 2 个样品，'
          + '<b>不动</b>系统已有配置。'] ] },

    /* ── 7 全部完成，已入库 ── */
    { code: 'EN 50264-1:2020', nm: '铁路机车车辆用电缆（600/1000V）', status: '已入库', stage: 4,
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' }, { name: 'EN 50264-1.pdf', size: 2211840, slot: 'std' },
        { name: 'EN50264.docm', size: 108544, slot: 'rec' }],
      outputs: [{ ver: 'v2-final', state: '定稿', sheets: 23, size: 658432, rows: '3 样品 · 8 型号 · 17 试验项 · 158 参数 · 44 判定条件', at: '2026-11-20 11:34', skips: 0, imported: 1, impAt: '2026-11-20 14:07' }],
      hits: ['命中库内成果 v2-final', '沉淀范围级问答 5 条'], ansN: 99, skipN: 0, pend: '', ver: 2,
      samples: ['S01 EN 50264-1 · 交联聚烯烃绝缘电缆', 'S02 EN 50264-1 · 乙丙橡胶绝缘电缆', 'S03 EN 50264-1 · 硅橡胶绝缘软电缆'],
      chat: [['ai', '<div class="rc"><div class="rc-t"><i class="fa fa-database"></i>入库完成 <b>3 个样品块</b>'
        + '<span class="rc-m">v2-final</span></div><div class="rc-l">新建 2 型号 · 挂载 9 试验项 · 复用 3 样品 · 变更 0 · 停用 0。'
        + '按样品分块，一块一事务，本次未触发回滚。拆解成果已回写标准成果库。</div>'
        + '<div class="rc-a"><span class="u">要改数据请说「改已入库」，我会先改稿件再只重放受影响的块</span></div></div>'] ] }
  ];
  var T = load();
  function load() {
    try { var r = localStorage.getItem(KEY); if (r) { var d = JSON.parse(r); if (d && d.list && d.list.length) return d; } } catch (e) { }
    return { list: JSON.parse(JSON.stringify(SEED)), sel: 0 };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(T)); } catch (e) { } }
  /* 三件料：能力表 + 标准文件是必需的，报告/记录单可选 */
  var NEED = [{ k: 'cap', ti: '检测能力范围表' }, { k: 'std', ti: '检测依据标准文件' }];
  function slotCount(t, k) { return t.files.filter(function (f) { return f.slot === k; }).length; }
  function missing(t) { return NEED.filter(function (n) { return !slotCount(t, n.k); }).map(function (n) { return n.ti; }); }
  /* 没出稿的任务一律可以真跑流水线；已经出过稿的非演示任务才是只读存档 */
  function live() { return true; }
  function recount(t) {
    if (t.outputs.length || t.stage >= 3) return;
    t.status = missing(t).length ? '待补料' : '待拆解';
    t.stage = 1;
  }
  function kb(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }

  function stamp() {
    var d = new Date(), z = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
  }
  var TS = {
    all: function () { return T.list; },
    sel: function () { return T.list[T.sel]; },
    idx: function () { return T.sel; },
    pick: function (i) {
      if (global.WB) WB.archive();                 // 先把当前对话与处置存回原任务
      T.sel = i; save(); TS.render();
      if (global.WB) WB.switchTask(i);
    },
    addFiles: function (files) {
      var t = T.list[T.sel];
      files.forEach(function (f) { t.files.push({ name: f.name, size: f.size, slot: f.slot || 'std' }); });
      recount(t); save(); TS.render();
    },
    delFile: function (i) { var t = T.list[T.sel]; t.files.splice(i, 1); recount(t); save(); TS.render(); },
    addOutput: function (o) {
      var t = T.list[T.sel];
      t.outputs.unshift(o); t.status = o.state === '定稿' ? '已定稿' : '校稿中'; t.stage = o.state === '定稿' ? 3 : 2;
      save(); TS.render();
    },
    markImported: function () {
      var t = T.list[T.sel];
      t.status = '已入库'; t.stage = 4;
      if (t.outputs[0]) { t.outputs[0].imported = 1; t.outputs[0].impAt = stamp(); }
      save(); TS.render();
    },
    saveSession: function (chat, answers, st) {
      var t = T.list[T.sel]; t.chat = chat; t.answers = answers; if (st) t.st = st; save();
    },
    create: function () {
      T.list.push({ code: '新任务 · 待识别标准号', nm: '尚未上传标准文件', status: '待补料', stage: 1, cur: 0,
        files: [], outputs: [], hits: [], qa: [], samples: [] });
      T.sel = T.list.length - 1; save(); TS.render();
      if (global.WB) WB.newTask();
    },
    kb: kb, SLOT_TI: SLOT_TI,
    missing: function (t) { return missing(t || TS.sel()); },
    ready: function (t) { return !missing(t || TS.sel()).length; },
    live: function (t) { return live(t || TS.sel()); },
    slotCount: function (k, t) { return slotCount(t || TS.sel(), k); },
    fileCode: function () { return codeFile(TS.sel().code); },
    /* 新任务在 AI 认出标准号之前没有像样的名字；认出来就改名，文件名跟着变 */
    identify: function (code, nm) {
      var t = T.list[T.sel];
      if (!/^新任务/.test(t.code) || !code) return t.code;
      t.code = code; if (nm) t.nm = nm; recount(t); save(); TS.render();
      return code;
    },
    pend: function () { return (TS.sel() || {}).pend || ''; },
    recount: recount,

    render: function () {
      var list = document.getElementById('taskList');
      if (list) list.innerHTML = T.list.map(function (t, i) {
        var bar = [1, 2, 3].map(function (k) {
          return '<i class="' + (k < t.stage ? 'done' : k === t.stage ? 'cur' : '') + '"></i>';
        }).join('');
        var td = global.SH ? SH.todo(i) : 0;
        return '<div class="wb-task' + (i === T.sel ? ' on' : '') + '" onclick="TS.pick(' + i + ')">' +
          '<div class="code">' + esc(t.code) +
          '<span class="tmore" title="更多" onclick="SH.menu(' + i + ',event)"><i class="fa fa-ellipsis-h"></i></span></div>' +
          '<div class="nm">' + esc(t.nm) + '</div>' +
          '<div class="bar">' + bar + '</div>' +
          '<div class="meta"><span class="st">' + esc(t.status) + '</span>' +
          '<span class="rf">' + (t.files.length ? t.files.length + ' 份料' : '—') +
          (t.outputs.length ? ' · ' + t.outputs.length + ' 产出' : '') + '</span>' +
          (td ? '<span class="todo">待我 ' + td + '</span>' : '') + '</div></div>';
      }).join('');
      panel();
      progress();
      if (global.SH) SH.paint();
    }
  };

  /* ── 右侧面板：文件 / 预览 ── */
  var PTAB = 'files';
  function panel() {
    var el = document.getElementById('side'); if (!el) return;
    el.classList.add('show');
    document.querySelector('.wb-conv').classList.add('wide');
    var t = TS.sel();
    document.getElementById('sideTabs').innerHTML =
      '<span class="' + (PTAB === 'files' ? 'on' : '') + '" onclick="TS.tab(\'files\')">文件</span>' +
      '<span class="' + (PTAB === 'view' ? 'on' : '') + '" onclick="TS.tab(\'view\')">预览</span>';
    var body = document.getElementById('sideBody');
    var sk = global.WB ? WB.sideKey() : '';
    document.getElementById('sideTabs').children[1].style.display = '';
    if (PTAB === 'view') {
      if (sk) {
        body.innerHTML = '<div data-mount="' + sk + '"></div>';
        if (global.WB && WB.renderStage) WB.renderStage(sk);
        if (global.WB && WB.sync) WB.sync();
        return;
      }
      body.innerHTML = fileView();
      return;
    }
    var files = t.files.length ? t.files.map(function (f, i) {
      var can = global.DEMO && DEMO.blob && DEMO.blob(f.name);
      return '<div class="pf' + (can ? ' pv-ok' : '') + '"><span class="ic"><i class="fa ' + icon(f.slot) + '"></i></span>' +
        '<span class="nm" title="' + esc(f.name) + '">' + esc(f.name) + '</span>' +
        '<span class="sz">' + kb(f.size) + '</span>' +
        '<span class="sl">' + esc(SLOT_TI[f.slot] || '输入') + '</span>' +
        (can ? '<i class="fa fa-eye" title="预览原件" onclick="TS.preview(' + i + ')"></i>'
             : '<i class="fa fa-eye-slash" title="原型里没有这份原件，重新上传后即可预览"></i>') +
        '<i class="fa fa-times" onclick="TS.delFile(' + i + ')"></i></div>';
    }).join('') : '<div class="pe">还没有上传文件</div>';
    var outs = t.outputs.length ? t.outputs.map(function (o, i) {
      return '<div class="po' + (o.imported ? ' imp' : '') + '">' +
        '<span class="ic"><i class="fa fa-file-excel-o"></i></span>' +
        '<span class="nm">' + esc(codeFile(t.code) + '_' + o.ver + '.xlsx') + '</span>' +
        '<span class="sz">' + o.sheets + ' sheet · ' + kb(o.size) + '</span>' +
        '<span class="sl">' + esc(o.state) + (o.imported ? ' · 已入库' : '') + '</span>' +
        '<button class="odl" onclick="TS.dl(' + i + ')">下载</button></div>' +
        (o.rows ? '<div class="po-sub">' + esc(o.rows) + '</div>' : '') +
        '<div class="po-sub">' + esc(o.at || '') + (o.hits && o.hits.length ? ' · ' + esc(o.hits.join(' · ')) : '') + '</div>';
    }).join('') : '<div class="pe">还没有产出</div>';
    body.innerHTML =
      '<div class="ph2"><b>' + esc(t.code) + '</b><span class="st">' + esc(t.status) + '</span></div>' +
      '<div class="psec"><h5>上传的料<span class="n">' + t.files.length + '</span></h5>' +
      '<button class="padd" onclick="document.getElementById(\'fileIn\').click()"><i class="fa fa-plus"></i> 添加文件</button>' +
      files + '</div>' +
      '<div class="psec"><h5>产出<span class="n">' + t.outputs.length + '</span></h5>' + outs + '</div>' +
      (t.hits && t.hits.length ? '<div class="psec"><h5>标准成果库</h5>' +
        t.hits.map(function (h) { return '<div class="ph3"><i class="fa fa-cube"></i>' + esc(h) + '</div>'; }).join('') + '</div>' : '') +
      (t.outputs.length ? '<div class="psec"><a class="plink" href="sample-data-detail.html?cat=dlwz" target="_blank">' +
        '<i class="fa fa-external-link"></i> 打开样品数据页</a>' +
        '<a class="plink" href="standard-library.html" target="_blank"><i class="fa fa-book"></i> 打开标准成果库</a></div>' : '');
  }
  /* 流程节点按实际执行顺序排，问题箱只在它该出现的地方插进来：
     上传料 → 拆解生成 →（问题箱 · 拆解）→ 校稿 → 定稿 → 入库检查 →（问题箱 · 入库）→ 入库完成 */
  function steps(t) {
    var live = global.WB;
    var st = live ? WB.status() : { generated: t.stage >= 2, finalized: t.stage >= 3, imported: t.stage >= 4 };
    var c = live && WB.counts ? WB.counts() : null;
    var o = t.outputs[0] || {};
    var imp = t.stage >= 4 || !!o.imported;
    var nf = t.files.length, miss = missing(t);
    var ver = live ? 'v' + (global.ORCver || 1) : (o.ver || '');
    var out = [];
    var P = function (ti, ic, k, s, note) { out.push({ ti: ti, ic: ic, k: k, s: s, note: note }); };

    P('上传料', 'fa-upload', 'upload',
      !nf ? ['todo', '未上传'] : (miss.length ? ['blocked', '还缺 ' + miss.join(' / ')] : ['done', nf + ' 份料已齐']));
    var qo = live && global.WB && WB.qopen ? WB.qopen() : 0;
    P('拆解生成', 'fa-magic', 'upload',
      st.generated ? ['done', 'v1-draft 已出']
        : miss.length ? ['todo', '未生成']
        : qo ? ['cur', '拆解中 · 剩 ' + (c ? c.un : 0) + ' 条要答']
        : ['cur', '可以开始拆解']);
    if (st.generated) {
      var un = c ? c.un : 0, sc = c ? c.scope : 0;
      var qa = (!live && t.qa) ? t.qa.length : 0;
      P('问题箱 · 拆解', 'fa-inbox', 'inbox',
        live ? (un ? (sc ? ['blocked', sc + ' 条必答 · 共剩 ' + un] : ['cur', un + ' 条待处置']) : ['done', '全部处置完'])
          : (qa ? ['done', qa + ' 条已沉淀'] : ['todo', '没有问题']));
      P('校稿', 'fa-table', 'sheet',
        st.finalized ? ['done', '稿件已锁定'] : (live && un ? ['blocked', '还有 ' + un + ' 条没答'] : ['cur', '在线改或下载线下改']));
      P('定稿生成', 'fa-lock', 'sheet',
        st.finalized ? ['done', (live ? ver + '-final' : ver) + ' 已定稿'] : ['todo', '未定稿']);
    }
    if (st.finalized || imp) {
      var pend = c ? c.sk : (o.skips || 0);
      P('入库检查', 'fa-check-circle', 'f3',
        imp ? ['done', '已放行'] : ['cur', '算写操作计划']);
      if (pend) P('问题箱 · 入库', 'fa-question-circle', 'f3', ['blocked', pend + ' 处待再问']);
      P('入库完成', 'fa-database', 'f3',
        imp ? ['done', (t.samples ? t.samples.length : 2) + ' 块已入库'] : ['cur', '可入库']);
    }
    return out;
  }
  function progress() {
    var el = document.getElementById('artNav'); if (!el) return;
    var ns = steps(TS.sel());
    el.innerHTML = ns.map(function (n, i) {
      return '<div class="pg-i s-' + n.s[0] + '" onclick="WB.openArt(\'' + n.k + '\')">' +
        '<span class="dot"><i class="fa ' + (n.s[0] === 'done' ? 'fa-check' : n.s[0] === 'blocked'
          ? 'fa-exclamation' : n.s[0] === 'cur' ? 'fa-play' : '') + '"></i></span>' +
        '<span class="ti"><i class="fa ' + n.ic + '"></i>' + esc(n.ti) + '</span>' +
        '<em>' + esc(n.s[1]) + '</em></div>' + (i < ns.length - 1 ? '<div class="pg-l s-' + n.s[0] + '"></div>' : '');
    }).join('');
  }
  function icon(slot) {
    return slot === 'cap' ? 'fa-file-excel-o' : slot === 'rec' ? 'fa-file-text-o' : slot === 'img' ? 'fa-file-image-o' : 'fa-file-pdf-o';
  }
  function codeFile(code) {   // DL/T 802.3—2023 → DLT-802.3-2023
    return String(code).replace(/[—–]/g, '-').replace(/\s*\/\s*/g, '').replace(/\s+/g, '-').replace(/:/g, '-');
  }
  function viewHtml() {
    var t = TS.sel();
    if (!t.outputs.length) return '<div class="pe">这个任务还没有稿件可预览。生成后这里会显示 23 张 sheet 的结构与色标。</div>';
    var sd = global.SHEET_SEED;
    if (!sd) return '<div class="pe">预览数据未加载。</div>';
    return '<div class="pv-list">' + Object.keys(sd).filter(function (k) {
      return k !== 'tests' && k !== 'conf' && sd[k].cols;
    }).map(function (k) {
      return '<div class="pv-i"><b>' + esc(k) + '</b><span>' + sd[k].rows.length + ' 行 × ' + sd[k].cols.length + ' 列</span></div>';
    }).join('') + '</div>';
  }
  /* 原件预览：PDF 与图片用浏览器原生渲染，Office 类不做预览只给下载 */
  function fileView() {
    var t = TS.sel(), fs = t.files;
    if (!fs.length) return '<div class="pe">这个任务还没有上传文件。</div>';
    if (PVI >= fs.length) PVI = 0;
    var f = fs[PVI], bl = (global.DEMO && DEMO.blob) ? DEMO.blob(f.name) : null;
    var ext = (f.name.split('.').pop() || '').toLowerCase();
    var tabs = '<div class="pv-tabs">' + fs.map(function (x, i) {
      return '<span class="' + (i === PVI ? 'on' : '') + '" onclick="TS.preview(' + i + ')">' + esc(x.name) + '</span>';
    }).join('') + '</div>';
    if (!bl) return tabs + '<div class="pv-none"><i class="fa fa-file-o"></i>' +
      '<p>原型里没有这份原件的二进制，重新上传后即可预览。<br/>' +
      '标准成果库里已存档的文件，正式环境走文件本体下载或 OnlyOffice 预览。</p></div>';
    if (ext === 'pdf') return tabs +
      '<div class="pv-bar"><span class="t">' + esc(f.name) + '</span>' +
      '<button class="btn-outline xs" onclick="TS.zoom()">放大</button></div>' +
      '<iframe class="pv-pdf" src="' + bl.url + '#toolbar=0&navpanes=0" title="' + esc(f.name) + '"></iframe>';
    if (bl.type.indexOf('image/') === 0) return tabs +
      '<div class="pv-bar"><span class="t">' + esc(f.name) + '</span>' +
      '<button class="btn-outline xs" onclick="TS.zoom()">放大</button></div>' +
      '<div class="pv-img"><img src="' + bl.url + '" alt="' + esc(f.name) + '" /></div>';
    return tabs + '<div class="pv-none"><i class="fa fa-file-excel-o"></i>' +
      '<p><b>' + esc(f.name) + '</b> 是 Office 文档，浏览器里不做原件渲染。' +
      '正式环境要"所见即原件"需自部署 OnlyOffice Document Server；' +
      '稿件本身的结构与色标在「稿件表格」里已经可以逐格看。</p>' +
      '<a class="dl" href="' + bl.url + '" download="' + esc(f.name) + '"><i class="fa fa-download"></i> 下载原件</a></div>';
  }
  var PVI = 0;
  TS.preview = function (i) { PVI = i; if (global.WB) WB.closeSide(); PTAB = 'view'; panel(); };
  TS.zoom = function () {
    var el = document.querySelector('#sideBody .pv-pdf, #sideBody .pv-img');
    if (!el) return;
    var m = document.createElement('div');
    m.className = 'pv-full'; m.id = 'pvFull';
    m.innerHTML = '<div class="pv-full-h"><span>' + esc(TS.sel().files[PVI].name) + '</span>' +
      '<i class="fa fa-times"></i></div>' + (el.tagName === 'IFRAME'
        ? '<iframe src="' + el.src + '"></iframe>' : '<img src="' + el.firstChild.src + '" />');
    m.querySelector('.pv-full-h').addEventListener('click', function () { m.remove(); });
    document.body.appendChild(m);
  };
  TS.tab = function (t) { PTAB = t; panel(); };
  TS.progress = progress;
  TS.sideTitle = function () { return (global.WB && WB.sideKey()) ? (TS.sel().code + ' · 稿件预览') : '文件'; };
  TS.dl = function (i) {
    var t = TS.sel(), o = t.outputs[i];
    if (i === 0 && TS.live(t) && global.DEMO) { var f = DEMO.download(); trigger(f.url, f.name); return; }
    if (global.DEMO && DEMO.forTask) { var g = DEMO.forTask(t, o); trigger(g.url, g.name); }
  };
  function trigger(url, name) {
    var a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 300);
  }
  TS.panel = panel;
  global.TS = TS;
})(window);
