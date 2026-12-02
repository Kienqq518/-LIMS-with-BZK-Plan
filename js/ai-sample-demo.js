/**
 * 可交互 demo：上传 → 流式思考 → 生成真实 xlsx（可下载）→ F1/F2/F3 快捷功能
 * 页面不再是写死的展示：每个按钮都真的推动状态。
 */
(function (global) {
  'use strict';
  var esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };
  var D = { files: [], parsed: 0, manuscript: null, ver: 'v1-draft' };
  var ATT = [];
  var BLOBS = {};   // 文件名 → { url, type }：只存内存，刷新即清
  var BUSY = 0;     // 自动续跑用：同一件事不能被触发两次
  // ATT：输入框里挂着的附件/图片
  var SLOT_TI = { cap: '检测能力范围表', std: '检测依据标准文件', rec: '检测报告 / 原始记录单', img: '截图 / 图片' };
  function renderChips() {
    var el = document.getElementById('attChips'); if (!el) return;
    if (!ATT.length) { el.innerHTML = ''; return; }
    el.innerHTML = ATT.map(function (a, i) {
      return '<span class="ac' + (a.slot === 'img' ? ' img' : '') + '" title="' + esc(a.name) + '">' +
        (a.slot === 'img' ? '<i class="fa fa-image"></i>' : '<i class="fa fa-paperclip"></i>') +
        '<b>' + esc(a.name.length > 20 ? a.name.slice(0, 19) + '…' : a.name) + '</b>' +
        '<em>' + esc(SLOT_TI[a.slot] || '输入') + '</em>' +
        '<i class="fa fa-times" role="button" aria-label="移除附件" onclick="DEMO.unattach(' + i + ')"></i></span>';
    }).join('');
  }
  /* 判断顺序即优先级：记录单/报告里也带标准号，先认它，否则会被归成标准文件 */
  var SLOT_OF = [
    { k: 'rec', re: /记录|报告|原始|试验单|\.docm?$/i, ti: '检测报告 / 原始记录单', must: 0 },
    { k: 'cap', re: /能力|范围|CNAS/, ti: '检测能力范围表', must: 1 },
    { k: 'std', re: /标准|技术条件|GB|DL|IEC|EN/, ti: '检测依据标准文件', must: 1 }
  ];
  /* "已经拆过并入库"不是写死一张表，而是看任务列表里有没有别的任务把这份标准走到了入库。
     这样第一个任务（DL/T 802.3）保持"没拆过"的样子，能一路跑完 F1→F2→F3；
     跑完之后新建任务再传同一份 802.3，才会出现"跨任务续改"的选择。 */
  function normCode(c) {
    return String(c || '').replace(/[—–:]/g, ' ').replace(/\s+(19|20)\d{2}\s*$/, '').replace(/\s+/g, ' ').trim();
  }
  function sameStd(a, b) {
    if (/^新任务/.test(String(a)) || /^新任务/.test(String(b))) return false;   // 没认出标准号的不参与比对
    var x = normCode(a), y = normCode(b);
    if (!x || !y) return false;
    return x === y || x.indexOf(y) === 0 || y.indexOf(x) === 0;
  }
  /* 这份标准是不是已经有别的任务在拆？libDone 只认「已入库」，
     所以两条任务线并行拆同一份标准时它命中不了——版本线与留痕就此分叉。 */
  function maxVer(list) {
    var mx = 0;
    (list || []).forEach(function (o) {
      var n = parseInt(String(o.ver || '').replace(/[^0-9]/g, ''), 10);
      if (n > mx) mx = n;
    });
    return mx;
  }
  function dupTask(code) {
    if (!global.TS || !code) return null;
    var list = TS.all();
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      if (t === TS.sel() || /^新任务/.test(t.code)) continue;
      if (!sameStd(t.code, code)) continue;
      return { i: i, code: t.code, status: t.status, ver: ((t.outputs || [])[0] || {}).ver || '', maxv: maxVer(t.outputs) };
    }
    return null;
  }
  function libDone(code) {
    if (!global.TS || !TS.all) return null;
    var list = TS.all();
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      if (t === TS.sel()) continue;                     // 当前任务自己不算
      if (!sameStd(t.code, code)) continue;
      var imp = (t.outputs || []).filter(function (o) { return o.imported; })[0];
      if (!imp) continue;
      var hit = (t.hits || [])[0] || '';
      var m = hit.match(/v\d+-final/);
      return { ver: imp.ver, importedAt: imp.impAt || imp.at || '', cutVer: m ? m[0] : imp.ver,
        cutAt: (imp.at || '').slice(0, 10), cover: imp.rows || '', task: t.code,
        qa: (t.hits || []).length };
    }
    return null;
  }
  function slotOf(name) {
    for (var i = 0; i < SLOT_OF.length; i++) if (SLOT_OF[i].re.test(name)) return SLOT_OF[i].k;
    return 'std';
  }
  function counts() {
    var sd = global.SHEET_SEED || {}, g = function (k) { return ((sd[k] || {}).rows || []).length; };
    return g('20_样品') + ' 个样品 / ' + g('40_型号') + ' 个型号 / ' + g('50_试验项') + ' 个试验项 / ' +
      (g('60_控制参数') + g('70_测量参数') + g('80_计算参数') + g('90_标称值')) + ' 个参数';
  }
  function sheetCount() { return Object.keys(global.SHEET_SEED || {}).filter(function (k) {
    return k !== 'tests' && k !== 'conf' && SHEET_ORDER.indexOf(k) >= 0; }).length + 1; }
  var SHEET_ORDER = ['00_包信息', '05_系统对齐', '10_分类路径', '20_样品', '30_规格参数', '40_型号', '41_型号规格赋值', '50_试验项',
    '51_试验依据', '52_试验子项', '60_控制参数', '61_映射明细', '62_条件规则', '70_测量参数', '71_参数可选项',
    '80_计算参数', '90_标称值', 'A0_判定配置', 'A1_判定条件', 'A2_结论映射', 'B0_采集配置', 'C0_待定项', 'D0_校验规则'];

  function triggerDl(f) {
    var a = document.createElement('a'); a.href = f.url; a.download = f.name;
    document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 300);
  }
  function kb(n) { return n > 1024 * 1024 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }

  /* ── 上传区 ── */
  function dropzone() {
    var have = {};
    D.files.forEach(function (f) { have[f.slot] = 1; });
    var rows = D.files.map(function (f, i) {
      return '<div class="fz-f"><span class="ic"><i class="fa ' + (f.slot === 'cap' ? 'fa-file-excel-o' : f.slot === 'rec' ? 'fa-file-text-o' : 'fa-file-pdf-o') + '"></i></span>' +
        '<span class="nm">' + esc(f.name) + '</span><span class="sz">' + kb(f.size) + '</span>' +
        '<span class="sl">' + esc((SLOT_OF.filter(function (s) { return s.k === f.slot; })[0] || {}).ti || '') + '</span>' +
        '<i class="fa fa-times" data-del="' + i + '"></i></div>';
    }).join('');
    var miss = SLOT_OF.filter(function (s) { return s.must && !have[s.k]; }).map(function (s) { return s.ti; });
    return '<div class="fz' + (D.files.length ? ' filled' : '') + '" id="fz">' +
      '<i class="fa fa-cloud-upload"></i><div class="t">拖进来，或点击选择</div>' +
      '<div class="s">能力范围表 · 检测依据标准文件 · 报告或原始记录单</div>' +
      (rows ? '<div class="fz-list">' + rows + '</div>' : '') + '</div>' +
      '<div class="fz-foot"><span class="ms">' + (miss.length ? '还缺 ' + miss.join(' / ') : '料齐了') + '</span>' +
      (WB.status().generated
        ? '<button class="btn-outline" data-run="f2">上传线下改好的稿件</button>'
        : '<button class="btn-save" data-run="f1"' + (miss.length ? ' disabled' : '') + '>生成初版 Excel</button>') + '</div>';
  }
  /* 展开位是副本、没有监听器，事件一律走 document 委托 */
  document.addEventListener('click', function (e) {
    var del = e.target.closest('[data-del]');
    if (del) { e.stopPropagation(); DEMO.del(+del.getAttribute('data-del')); return; }
    var run = e.target.closest('[data-run]');
    if (run && !run.disabled) {
      e.stopPropagation();
      var k = run.getAttribute('data-run');
      /* 校稿这颗按钮 = 把线下改好的稿件传回来；已定稿后变成下载 */
      if (k === 'f2') {
        var st = WB.status();
        if (st.finalized) { var f = DEMO.download(); if (f) triggerDl(f); return; }
        if (st.generated) { document.getElementById('revIn').click(); return; }
        WB.say('ai', 'AI 助手', '还没有稿件可校。先「生成初版稿件」，问题确认完我就出稿。');
        WB.paintChatNow(); return;
      }
      DEMO[k](); return;
    }
    /* 对话里的上传卡是副本、id 被剥掉了：一律按 class 判定，否则点「拖进来，或点击选择」没反应 */
    if (e.target.closest('.fz') && !e.target.closest('.fz-foot')) document.getElementById('fileIn').click();
  });
  document.addEventListener('dragover', function (e) {
    var fz = e.target.closest && e.target.closest('.fz');
    if (fz) { e.preventDefault(); fz.classList.add('over'); }
  });
  document.addEventListener('dragleave', function (e) {
    var fz = e.target.closest && e.target.closest('.fz'); if (fz) fz.classList.remove('over');
  });
  document.addEventListener('drop', function (e) {
    var fz = e.target.closest && e.target.closest('.fz');
    /* 拖进上传卡是明确的"往这里传"，选完即提交；输入框旁的回形针才需要点发送 */
    if (fz) { e.preventDefault(); fz.classList.remove('over'); DEMO.pickNow(e.dataTransfer.files); }
  });

  function render() {
    var el = document.getElementById('fzHost');
    if (!el) { if (D.files.length && global.WB) WB.openArt('upload'); el = document.getElementById('fzHost'); }
    if (!el) return;
    el.innerHTML = dropzone();
    if (global.WB && WB.sync) WB.sync();
    var q = document.getElementById('quickBar');
    if (q) q.innerHTML = quick();
  }
  /* 快捷按钮报的是「当前选中任务」的状态，不是全局演示状态——
     否则切到已入库的任务，按钮还挂着上一个任务的"已定稿"。 */
  /* 状态只有一个来源：切任务时 hydrate 已把该任务的版本/定稿/入库灌进来 */
  function quickState() { return WB.status(); }
  function quick() {
    var st = quickState();
    return '<button class="qk" data-run="f1"><i class="fa fa-magic"></i>生成初版稿件</button>' +
      '<button class="qk" data-run="f2"><i class="fa fa-upload"></i>' +
      (st.finalized ? '已定稿 · 下载定稿' : '上传线下改好的稿件') + '</button>' +
      '<button class="qk" data-run="f3"><i class="fa fa-database"></i>' +
      (st.imported ? '已入库 · 看回执' : '预检入库') + '</button>';
  }

  /* ── 流式思考：以对话记录为唯一真源，每一步回写消息文本再局部重绘。
      早先只往 DOM 里追加，任何一次 paintChat 都会把已打出的行清空。── */
  function think(lines, done) {
    var st = { done: false, lines: [], cur: '' };
    var msg = WB.pushMsg('ai', 'AI 助手', '');
    function shell() {
      return '<div class="th' + (st.done ? ' ok' : '') + '" data-anchor="think"><div class="th-h">' +
        (st.done ? '<i class="fa fa-check"></i>已完成 · ' + lines.length + ' 步'
                 : '<i class="fa fa-circle-o-notch fa-spin"></i>思考中') + '</div><div class="th-b">' +
        st.lines.map(function (l) { return '<div class="th-l">' + l + '</div>'; }).join('') +
        (st.done ? '' : '<div class="th-l">' + st.cur + '<span class="cur">▍</span></div>') + '</div></div>';
    }
    function flush() {
      WB.replaceMsg(msg, shell());
      var b = document.querySelector('.wb-conv') || document.querySelector('.wb-body'); if (b) b.scrollTop = b.scrollHeight;
    }
    flush();
    var i = 0;
    (function step() {
      if (i >= lines.length) {
        st.done = true; st.cur = ''; flush();
        setTimeout(function () { done && done(); }, 260); return;
      }
      var txt = lines[i], j = 0;
      (function type() {
        st.cur = txt.slice(0, j);
        if (j >= txt.length) { st.lines.push(txt); st.cur = ''; i++; flush(); setTimeout(step, 150); return; }
        j += Math.max(3, Math.round(txt.length / 18));
        if (j > txt.length) j = txt.length;
        if (j % 6 < 3) flush();                 // 每几步刷一次，避免每个字符都重排
        setTimeout(type, 26);
      })();
    })();
  }

  /* ── 一个任务只跟一份标准文件 ──
     传进来的标准文件认出的是另一份标准时，不挂到当前任务上，而是带这份料新开一个任务。
     早先是直接挂上去再回一句「必需的两份料齐了，我自动接着往下拆」，
     跟上一轮刚说的「别把两份标准混在这里」自相矛盾。 */
  var SPLIT = null;
  /* guessStd 只认串开头的编号，遇到「BZ-001 DLT 1476-2023 电力安全工器具…」这种前面带
     内部台账号的文件名会认成 BZ 001；这里先在整串里找已知标准前缀，再回落到 guessStd。 */
  /* 号段与年份分开吃：子号 1~3 位（50306-2、12706.2），年份固定 4 位（-2023、:2012、—2020）。
     「DLT 1476」这种前缀与 T 之间没分隔符的写法也要认得。 */
  var CODE_RE = /\b(IEC|EN|ISO|DIN|VDE|NF|BS|GB|DL|YD|JB|MT|SJ|HB|CJ|JG|NB|HG)(?:[-_ \/]*(T))?\s*[-_ \/]*(\d{2,5}(?:[.]\d+)*(?:-(?!19\d\d|20\d\d)\d{1,3})*)(?:\s*[-—:]\s*(\d{4}))?/;
  function pickCode(name) {
    var base = String(name || '').replace(/\.[a-z]+$/i, '');
    var m = base.match(CODE_RE);
    if (!m) return '';
    var head = m[1].toUpperCase();
    var joiner = /^(IEC|EN|NF|BS|ISO|DIN|VDE|AS)$/.test(head) ? ':' : '—';
    return head + (m[2] ? '/T' : '') + ' ' + m[3] + (m[4] ? joiner + m[4] : '');
  }
  function stdCodeOf(name) {
    return pickCode(name) || (global.DEMO && DEMO.guessStd ? DEMO.guessStd(name) : '');
  }

  function splitToNewTask(list, code, from) {
    if (global.WB && WB.can && !WB.can('task.create')) {
      WB.say('ai', 'AI 助手', '这份正文的标准号是 <b>' + esc(code) + '</b>，不是当前任务 <b>' + esc(from) +
        '</b> 的那份。一个任务只跟一份标准文件，可你现在这个角色<b>没有新建任务的权限</b>——' +
        '所以我既没往 ' + esc(from) + ' 上挂，也不能替你开新任务，请让负责人建好任务再传。');
      WB.paintChatNow(); return list.length;
    }
    SPLIT = { list: list, code: code, from: from };
    WB.say('ai', 'AI 助手', '等一下——这份正文的标准号是 <b>' + esc(code) + '</b>，' +
      '和当前任务 <b>' + esc(from) + '</b> 不是同一份标准，<b>我没有把它挂到 ' + esc(from) + ' 上</b>：' +
      '一个任务只跟一份标准文件，两份混在一个任务里，稿件版本与入库回执就串了（就是我刚说的那条规则）。' +
      '这份料我先留着，<b>带它新开一个任务</b>，在新对话里走 认标准号 → 拆解分析 → 问题箱 → 生成初稿。' +
      '<div class="rc-a"><button class="ra" onclick="DEMO.splitGo()">带这份料新建任务拆 ' + esc(code) +
      '</button><button class="ra" onclick="WB.showImportReceipt()">只看 ' + esc(from) + ' 的入库结果</button></div>');
    WB.paintChatNow();
    return list.length;
  }

  /* ── 生成真实 xlsx ── */
  var WIDE_RE = /问题文本|原文|说明|备注|要求|过程|条件|候选|依据|表达式|标签|名称$/;
  var KEYCOL = { '90_标称值': '标称值键', 'A1_判定条件': '试验项键', '61_映射明细': '归属键',
    '70_测量参数': '参数键', '80_计算参数': '参数键', '60_控制参数': '参数键', 'B0_采集配置': '参数键',
    'A2_结论映射': '试验项键', '50_试验项': '试验项键', '20_样品': '样品键', '40_型号': '型号键',
    '30_规格参数': '规格键', '52_试验子项': '子项键', '71_参数可选项': '参数键', '51_试验依据': '试验项键',
    'A0_判定配置': '试验项键', '10_分类路径': '分类路径键', '41_型号规格赋值': '型号键' };
  /* 与界面上同一套色标：C0 命中的格子在 Excel 里也是彩色的，专家线下才知道哪里不确定 */
  function cellState(sh, rowObj, c) {
    var list = ((global.SHEET_SEED || {}).conf || {})[sh] || [], k = String(rowObj[KEYCOL[sh] || ''] || '');
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (!(e.row === k || e.row.indexOf(k) === 0 || k.indexOf(e.row) === 0)) continue;
      var cs = String(e.col).split('/');
      if (e.col === '*' || cs.indexOf(c) >= 0) return e.state;
    }
    return '';
  }
  function manuscript() {
    var seed = global.SHEET_SEED || {}, st = WB.state ? WB.state() : {}, rows = [];
    rows.push(['项', '值', '备注']);
    var ct = (global.STDLib && STDLib.contract) ? STDLib.contract() : { ver: 'v0.3', sheets: 23 };
    rows.push(['契约版本', ct.ver, ct.ver + ' 契约：稿件共 ' + ct.sheets + ' 张 sheet，拆解前先经 05_系统对齐']);
    rows.push(['稿件版本', D.ver, 'F1 产出，待专家复核']);
    rows.push(['生成时间', new Date().toLocaleString('zh-CN', { hour12: false }), '']);
    rows.push(['上传文件', D.files.map(function (f) { return f.name; }).join(' | '), '']);
    if (global.WB && WB.qskip && WB.qskip()) {
      rows.push(['本次路径', '跨任务续改（跳过 F1 拆解与问题确认）', '起点=库内已入库版本']);
      rows.push(['能力裁剪来源', '沿用 ' + ((global.TS ? TS.sel().cutLib || {} : {}).cutVer || '库内已入库版本') +
        ' 那次的裁剪结果', '能力表本次未重传']);
    }
    rows.push(['待定项', (global.INBOX_SEED || []).length + ' 条', '已处置 ' + Object.keys(st).length + ' 条']);
    rows.push(['']);
    rows.push([{ v: '色标说明', s: 9 }]);
    [['已验证', '值已在检测依据标准文件里核对通过', 3],
     ['冲突', '报告值与标准条款不一致，必须人工裁决', 4],
     ['未验证', '有来源但没回到标准文件核对（人工拆解稿的默认态）', 5],
     ['AI推断', '输入里没有，由 AI 推导', 6],
     ['无来源', '空，挂在收件箱里待问', 7]].forEach(function (x) {
      rows.push([{ v: x[0], s: x[2] }, { v: x[1], s: XLSX.styleFor(x[0], true) }]);
    });
    var sheets = [{ name: '00_包信息', rows: rows }];
    var ORDER = SHEET_ORDER.slice(1);
    Object.keys(seed).forEach(function (k) {
      if (k === 'tests' || k === 'conf' || !seed[k].cols) return;
      if (ORDER.indexOf(k) < 0 && k !== 'tests' && k !== 'conf') ORDER.push(k);
    });
    ORDER.forEach(function (name) {
      var blk = seed[name]; if (!blk || !blk.cols) return;
      var ed = (WB.edits ? WB.edits() : {}), out = [blk.cols.slice()];
      blk.rows.forEach(function (r, ri) {
        out.push(blk.cols.map(function (c) {
          var v = ed[name + '|' + ri + '|' + c];
          v = v !== undefined ? v : (r[c] == null ? '' : r[c]);
          var st = cellState(name, r, c);
          if (!st) return v;
          return { v: v, s: XLSX.styleFor(st, WIDE_RE.test(c)) };
        }));
      });
      sheets.push({ name: name, rows: out });
    });
    var inbox = global.INBOX_SEED || [];
    if (inbox.length && !sheets.some(function (s) { return s.name === 'C0_待定项'; })) {
      var cr = [['问题ID', '任务键', '问题层级', '目标sheet', '目标行键', '目标列', '置信度', '问题文本', '候选项', '人工回答', '处置状态']];
      inbox.forEach(function (q) {
        var a = st[q.id];
        cr.push([q.id, DEMO.code(), q.lv, q.sheet, q.row, q.col, q.conf, q.q, q.cand,
          a ? (a.other || a.choice) : '', a ? (a.mode === 'skip' ? '已跳过' : a.mode === 'ai' ? 'AI自决落库' : '已答') : '待答']);
      });
      sheets.push({ name: 'C0_待定项', rows: cr });
    }
    return sheets;
  }

  var DEMO = {
    /* 选完只是"挂在输入框上"：不入库、不写对话、不触发拆解，等用户点发送 */
    pick: function (fl) {
      var added = [];
      Array.prototype.forEach.call(fl, function (f) {
        var it = { name: f.name, size: f.size, slot: slotOf(f.name) };
        try { BLOBS[f.name] = { url: URL.createObjectURL(f), type: f.type || '' }; } catch (e) { }
        added.push(it);
      });
      if (!added.length) return;
      ATT.push.apply(ATT, added);
      renderChips();
    },
    /* 用户点发送（或拖进上传区）才真正提交：入库、留上传记录、该自动拆就自动拆 */
    commit: function (opts) {
      var list = ATT.slice();
      if (!list.length) return 0;
      if (!opts || !opts.keep) { ATT = []; renderChips(); }
      /* 认出来的标准号和当前任务不是同一份 → 不挂到这个任务上，带料新开一个任务 */
      var stdNow = list.filter(function (a) { return a.slot === 'std'; })[0];
      var guessNow = stdNow ? stdCodeOf(stdNow.name) : '';
      var cur0 = global.TS ? TS.sel() : null;
      /* 当前任务还没认出标准号（新任务）时不算冲突——这份料就是用来认标准号的 */
      if (guessNow && cur0 && !/^新任务/.test(cur0.code) && !sameStd(guessNow, cur0.code)) {
        return splitToNewTask(list, guessNow, cur0.code);
      }
      D.files.push.apply(D.files, list);
      if (global.TS) TS.addFiles(list);
      /* 认标准号：命中库里已入库成果 → 这份的能力表可以不传，裁剪沿用库内结果 */
      var codeNow = guessNow || (global.TS ? TS.sel().code : '');
      var cut0 = libDone(codeNow);
      if (cut0 && !D.files.filter(function (a) { return a.slot === 'cap'; }).length && global.TS && TS.markCut) {
        TS.markCut(cut0);
      }
      WB.say('sys', '系统', '<b>上传记录</b> · 已挂到 ' + esc(TS.sel().code) + '：' +
        list.map(function (a) {
          return '<div class="upl"><i class="fa ' + (a.slot === 'img' ? 'fa-image' : 'fa-paperclip') + '"></i>' +
            '<code>' + esc(a.name) + '</code><span class="up-sz">' + kb(a.size) + '</span>' +
            '<span class="up-slot">归为 ' + esc(SLOT_TI[a.slot] || '输入') + '</span></div>';
        }).join('') +
        (TS.sel().cutLib ? '<div class="up-ok">正文认出这是库里已入库的 <b>' + esc(TS.sel().cutLib.ver) +
          '</b>，所以<b>能力表这次不用传</b>——沿用 ' + esc(TS.sel().cutLib.cutVer) + ' 那次的能力裁剪结果（' +
          esc(TS.sel().cutLib.cover) + '）。我接着往下走。</div>'
          : TS.missing().length ? '<div class="up-miss">还缺 <b>' + TS.missing().join('</b> 和 <b>') +
            '</b>。齐了我自动往下拆，不用再喊我。</div>'
            : (WB.status().generated
              ? '<div class="up-ok">必需的两份料齐了。不过 <b>' + esc(TS.sel().code) + '</b> 已经出过稿，' +
                '这次重传的料我只做记录，<b>不会自动重拆</b>——要改稿直接说改哪儿，要推倒重拆再点「重新拆解」。</div>' +
                '<div class="rc-a"><button class="ra" onclick="WB.redoF1()">重新拆解这份标准</button></div>'
              : '<div class="up-ok">必需的两份料齐了，我自动接着往下拆。</div>')));
      render();
      if (global.WB) { WB.renderF1(); WB.paintChatNow(); WB.syncStats(); }
      /* 补齐最后一份料 → 直接开始拆，不再等人下一句指令 */
      if (!TS.missing().length && !WB.status().generated && !DEMO.busy()) {
        WB.say('ai', 'AI 助手', '料齐了，<b>我自动开始拆</b>：拆解分析 → 抛问题 → 问题确认完才出稿。');
        WB.paintChatNow();
        setTimeout(function () { DEMO.f1('auto'); }, 900);
      }
      return list.length;
    },
    /* 点「带这份料新建任务」：新任务 = 这份标准文件 + 沿用的能力范围表，齐了就直接开拆 */
    splitGo: function () {
      var s = SPLIT; if (!s) return; SPLIT = null;
      var list = s.list.slice(), code = s.code, from = s.from;
      /* 能力范围表是实验室这一层的料，不是标准自带的：上一个任务传过就沿用，不让人白传一遍 */
      var hasCap = list.some(function (a) { return a.slot === 'cap'; });
      if (!hasCap && global.TS) {
        var prev = ((TS.all().filter(function (x) { return x.code === from; })[0] || {}).files || []);
        var cap = prev.filter(function (f) { return f.slot === 'cap'; })[0];
        if (cap) list.unshift({ name: cap.name, size: cap.size, slot: 'cap' });
      }
      if (global.TS) TS.create({ silent: 1 });        // 新任务；resetState 已把上一桌料清空
      list.forEach(function (a) { D.files.push(a); });
      TS.addFiles(list);
      TS.identify(code, '待补充样品名');
      WB.say('sys', '系统', '<b>新建任务</b> · 按正文标准号命名为 <b>' + esc(code) + '</b>，' +
        list.length + ' 份料挂在这个任务上；原来的 <b>' + esc(from) + '</b> 一个字没动，' +
        '稿件版本与入库回执都还在它自己那条线上。' +
        (hasCap ? '' : '<div class="up-ok">能力范围表是实验室这一层的料，沿用 <b>' + esc(from) +
          '</b> 那次传进来的 <code>' + esc((list[0] || {}).name || '') + '</code>，不用重传。</div>'));
      render();
      if (global.WB) { WB.renderF1(); WB.paintChatNow(); WB.syncStats(); }
      if (TS.missing().length) {
        WB.say('ai', 'AI 助手', '这个任务还缺 <b>' + TS.missing().join('</b> 和 <b>') +
          '</b>。补齐我自动往下拆，不用再喊我。');
        WB.paintChatNow(); return;
      }
      WB.say('ai', 'AI 助手', '料齐了，<b>我自动开始拆</b>：拆解分析 → 抛问题 → 问题确认完才出稿。');
      WB.paintChatNow();
      setTimeout(function () { DEMO.f1('auto'); }, 900);
    },
    /* 拖进上传卡：那是明确的"往这里传"，选完即提交 */
    pickNow: function (fl) { DEMO.pick(fl); DEMO.commit(); },
    /* 图片同理：先挂在输入框上，点发送才随消息一起提交 */
    pickImages: function (fl) {
      var added = [];
      Array.prototype.forEach.call(fl, function (f) {
        added.push({ name: f.name, size: f.size, slot: 'img' });
        try { BLOBS[f.name] = { url: URL.createObjectURL(f), type: f.type || 'image/' + (f.name.split('.').pop() || 'png') }; } catch (e) { }
      });
      if (!added.length) return;
      ATT.push.apply(ATT, added);
      renderChips();
    },
    drop: function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      var el = document.querySelector('.fz'); if (el) el.classList.remove('over');
      DEMO.pickNow(ev.dataTransfer.files);
    },
    del: function (i) { D.files.splice(i, 1); if (global.TS) TS.delFile(i); render();
      if (global.WB) WB.renderF1(); },
    unattach: function (i) { ATT.splice(i, 1); renderChips(); },
    staged: function () { return ATT.slice(); },
    resetState: function () { D.files = []; D.manuscript = null; D.ver = 'v1-draft'; ATT = []; renderChips(); render(); },
    attachments: function () { return ATT.slice(); },
    list: function () { return D.files.slice(); },
    /* 文件名跟着任务走，别永远写死 802.3 */
    code: function () { return global.TS ? TS.fileCode() : 'DLT-802.3-2023'; },
    busy: function () { return !!BUSY; },
    libDone: libDone,
    /* 从文件名猜正文标准号：DLT 802.3-2023 xxx.pdf → DL/T 802.3—2023 */
    guessStd: function (name) {
      var base = String(name || '').replace(/\.[a-z]+$/i, '').trim()
        .replace(/[／｜]/g, '/').replace(/[－—–]/g, '-').replace(/[：]/g, ':');
      var at = base.search(/\d/);
      if (at <= 0 || at > 8) return '';
      var pre = base.slice(0, at).toUpperCase().replace(/[^A-Z]/g, '');
      if (!pre) return '';
      if (/(DL|GB|MT|SJ|HB|YD|JG|JB|CJ)T$/.test(pre)) pre = pre.slice(0, -1) + '/T';
      var m = base.slice(at).match(/^(\d{2,5}(?:[.\-]\d+?)*?)[ \t]*[-—:]?[ \t]*(\d{4})(?![\d])/);
      if (!m) { m = base.slice(at).match(/^(\d{2,5}(?:[.\-]\d+)*)/); if (!m) return ''; }
      var joiner = /^(IEC|EN|NF|BS|ISO|DIN|VDE)$/.test(pre) ? ':' : '—';
      return pre + ' ' + m[1] + (m[2] ? joiner + m[2] : '');
    },
    /* 切任务 = 换一桌料：任务已有的稿件也真的端上来，F2/F3 才不会说"没有稿件" */
    hydrate: function (t) {
      D.files = (t.files || []).map(function (f) { return { name: f.name, size: f.size, slot: f.slot || 'std' }; });
      D.manuscript = null; D.url = ''; D.size = 0;
      var top = (t.outputs || [])[0];
      D.ver = top ? top.ver : 'v1-draft';
      if (top) DEMO.rebuild();
      render();
    },
    blob: function (n) { return BLOBS[n] || null; },
    sheetCount: sheetCount,
    paint: render,
    clearAttachments: function () { ATT = []; renderChips(); },
    /* F1：流式思考 → 产出真实 xlsx */
    f1: function (how, txt) {
      if (how === 'auto') {
        WB.say('sys', '系统', '触发方式：<b>补齐标准文件后自动续跑</b>，不需要你再下指令。');
      } else if (how === 'ask') {
        WB.say('me', '我', esc(txt || '生成初版稿件') + '<span class="trg">触发：对话</span>');
      } else {
        WB.say('me', '我', '（点快捷按钮「生成初版稿件」）<span class="trg">触发：快捷按钮</span>');
      }
      if (!D.files.length) {
        WB.say('ai', 'AI 助手', '还没有料。先把<b>检测能力范围表</b>和<b>检测依据标准文件</b>放进来——可以拖进上面的区域，也可以点输入框左边的回形针。');
        WB.openArt('upload'); return;
      }
      var st0 = WB.status();
      /* 问题已经抛出过：这颗按钮的意思是"出稿"，走闸口，不能把拆解再跑一遍 */
      if (!st0.generated && WB.qopen && WB.qopen()) {
        WB.say('ai', 'AI 助手', '这一份我已经拆过了，问题都在收件箱里。<b>出稿前先把它们确认完</b>——' +
          '我不重复拆，直接按闸口判断能不能出稿。');
        WB.paintChatNow(); DEMO.publish(); return;
      }
      /* 稿件已经出了：给下一步，不再重复出稿 */
      if (st0.generated) {
        var c0 = WB.counts ? WB.counts() : { un: 0 };
        WB.say('ai', 'AI 助手', '<b>v' + (st0.ver || 1) + (st0.finalized ? '-final 已定稿' : '-draft 已经生成') +
          '</b>了，收件箱还有 <b>' + c0.un + '</b> 条没确认。要改就告诉我要改哪儿（我重出一版），' +
          '或者线下改完点<b>「上传线下改好的稿件」</b>；确认完可以直接定稿。' +
          '<div class="rc-a">' + (st0.finalized ? '' : '<button class="ra" onclick="WB.finalize()">按这一版定稿</button>') +
          '<button class="ra" onclick="WB.goNext(\'any\')">看未确认的问题</button></div>');
        WB.paintChatNow(); return;
      }
      var cap = D.files.filter(function (f) { return f.slot === 'cap'; })[0];
      var std = D.files.filter(function (f) { return f.slot === 'std'; })[0];
      var tk0 = global.TS ? TS.sel() : {};
      var code0 = (tk0.code || '').replace(/^新任务.*$/, '') || (std ? DEMO.guessStd(std.name) : '') || '待识别标准号';
      var hit = (tk0.hits || [])[0] || '库里没有这份标准，本次首次拆解';
      var lines = [
        '读取 ' + D.files.length + ' 份文件：' + (cap ? cap.name : '—'),
        '正文识别标准号：' + (std ? std.name.replace(/\.[a-z]+$/i, '') : code0) + ' → 规范化 ' + (global.TS ? TS.fileCode() : code0),
        '命中标准成果库：' + hit,
        '任务发现：一个任务 = 一份标准文件 · ' + code0 + ' 独立成 1 个任务',
        '系统对齐：标准骨架取结构 → 本环境逐实体比对 · 33 个样品 / 条目',
        '按能力范围裁剪：' + counts(),
        '逐 sheet 拆解 ' + sheetCount() + ' 张，不确定项转成 ' + (global.INBOX_SEED || []).length + ' 条待确认问题'
      ];
      BUSY = 1;
      think(lines, function () {
        BUSY = 0;
        /* 新任务：先认标准号改名 */
        var me0 = global.TS ? TS.sel() : null, guess0 = '';
        if (me0 && /^新任务/.test(me0.code) && std) {
          guess0 = DEMO.guessStd(std.name);
          if (guess0) TS.identify(guess0, '待补充样品名');
        }
        if (guess0) WB.say('sys', '系统', '正文识别出标准号 <b>' + esc(guess0) + '</b>，任务已改名。');
        var done0 = libDone(global.TS ? TS.sel().code : '');
        var outs0 = (global.TS ? (TS.sel().outputs || []) : []);
        if (done0 && !outs0.length && !WB.status().generated) {
          WB.say('ai', 'AI 助手', '等一下——<b>' + esc(TS.sel().code) + '</b> 在标准成果库里已经有 <b>' + esc(done0.ver) +
            '</b> 并且入过库（' + esc(done0.importedAt) + '）。这次不用重拆也能改：' +
            '<b>跨任务续改</b>＝跳过 F1 拆解与问题确认，拿库内版本当基线，直接 F2 改稿 + F3 入库；' +
            '<b>重新拆解</b>＝按你这次上传的文件从头拆一遍，重新出问题清单。');
          WB.say('ai', 'AI 助手', '<div class="rc-a"><button class="ra" onclick="WB.resumeF23()">跨任务续改（跳过 F1，直接 F2+F3）</button>' +
            '<button class="ra" onclick="WB.redoF1()">重新拆解（跑完整 F1）</button></div>');
          if (global.WB) WB.renderF1();
          render();
          return;
        }
        var goOn = function () {
          if (global.WB) { WB.qOpen(); WB.qStage('scope'); }
          WB.openArt('inbox');
        var sl1 = WB.scopeLeft ? WB.scopeLeft() : 0, un1 = WB.unanswered ? WB.unanswered() : 0;
        WB.say('ai', 'AI 助手', '拆完了，但<b>先不出稿</b>：一共 <b>' + un1 + '</b> 条问题要你确认，' +
          '其中 <b>' + sl1 + '</b> 条是必答（范围级），它们直接改变拆出来的结构，只能逐条回答。' +
          (sl1 ? '<div class="rc-a"><button class="ra" onclick="WB.goNext(\'scope\')">去答必答</button></div>'
               : '<div class="rc-a"><button class="ra" onclick="WB.adoptAll()">一键同意默认并出稿</button>' +
                 '<button class="ra" onclick="WB.goNext(\'any\')">逐条看</button></div>'));
          if (global.WB) WB.renderF1();
          render();
        };
        /* 拆之前先查重：同一份标准已经有任务在拆，就停下来问一句 */
        var dup0 = dupTask(global.TS ? TS.sel().code : '');
        if (dup0 && !outs0.length && !WB.status().generated) {
          WB.say('ai', 'AI 助手', '等一下——<b>' + esc(TS.sel().code) + '</b> 已经有一个任务在拆了：' +
            '左栏第 ' + (dup0.i + 1) + ' 个「' + esc(dup0.code) + '」（' + esc(dup0.status) +
            (dup0.ver ? ' · 最新 ' + esc(dup0.ver) : '') + '）。' +
            '一个任务对应一份标准文件——同一份标准开两条任务线并行拆，' +
            '<b>稿件版本会分成两套、留痕与入库回执对不上</b>。建议回去接着拆；' +
            '确实要推倒重拆（比如上次拆错了），我让版本线接在那个任务后面，不另起一条 v1。' +
            '<div class="rc-a"><button class="ra" onclick="WB.pickTask(' + dup0.i + ')">回到那个任务接着拆</button>' +
            '<button class="ra" onclick="WB.dupRedo(' + dup0.i + ')">仍在这里重拆' +
            (dup0.maxv ? '（版本接排 v' + (dup0.maxv + 1) + '）' : '（两边都还没出稿）') + '</button></div>');
          global.DUPGO = goOn;
          if (global.WB) WB.renderF1();
          render();
          return;
        }
        goOn();
      });
    },
    /* 跨任务续改：不重传能力表、不重跑拆解，从库内版本起一条新的稿件版本 */
    resumeF23: function (base) {
      var t = TS.sel();
      var last = (t.outputs || [])[0] || {};
      var nv = (parseInt(String((base && base.ver) || last.ver || 'v1').replace(/[^0-9]/g, ''), 10) || 1) + 1;
      global.ORCver = nv;
      D.ver = 'v' + nv + '-draft';
      var cut = base || libDone(t.code) || {};
      WB.say('sys', '系统', '<b>触发方式</b>：新建任务后选择<b>跨任务续改</b>——跳过 F1 拆解与问题确认，直接进 F2 + F3。');
      WB.say('sys', '系统', '<b>上传记录</b> · 已挂到 ' + esc(t.code) + '：' +
        D.files.map(function (a) {
          return '<div class="upl"><i class="fa fa-paperclip"></i><code>' + esc(a.name) + '</code>' +
            '<span class="up-sz">' + kb(a.size) + '</span><span class="up-slot">归为 ' +
            esc((a.slot === 'cap' ? '检测能力范围表' : a.slot === 'rec' ? '检测报告 / 原始记录单' : '检测依据标准文件')) +
            '</span></div>';
        }).join('') +
        '<div class="up-ok">正文识别出的标准号与库里 <b>' + esc(cut.ver || 'vN-final') + '</b> 是同一条标准，' +
        '所以<b>能力表这次没传也可以</b>：沿用 ' + esc(cut.cutVer || '库内') + ' 那次的裁剪结果（' + esc(cut.cover || '') +
        '，裁剪时间 ' + esc(cut.cutAt || '') + '）。这一点同时写进稿件 00_包信息。</div>');
      WB.say('ai', 'AI 助手', '先把库内 <b>' + esc(cut.ver || 'vN-final') + '</b> 原样导出成<b>基线稿件</b>存着——' +
        '改坏了可以逐格退回这一版；然后以它为起点开 <b>v' + nv + '-draft</b>，你直接说改哪儿就行。' +
        '<div class="file" data-anchor="base"><span class="ic"><i class="fa fa-history"></i></span>' +
        '<span class="fn">' + DEMO.code() + '_' + esc(cut.ver || 'vN-final') + '_基线.xlsx</span>' +
        '<span class="fs">23 sheet · 回滚基线</span></div>');
      var sheets = manuscript();
      D.manuscript = sheets;
      var blob = new Blob([XLSX.build(sheets)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      D.url = URL.createObjectURL(blob); D.size = blob.size;
      WB.say('ai', 'AI 助手',
        '<div class="file" data-anchor="draft"><span class="ic"><i class="fa fa-file-excel-o"></i></span>' +
        '<span class="fn">' + DEMO.code() + '_' + D.ver + '.xlsx</span>' +
        '<span class="fs">' + sheets.length + ' sheet · ' + kb(D.size) + '</span>' +
        '<a class="dl" download="' + DEMO.code() + '_' + D.ver + '.xlsx" href="' + D.url + '"><i class="fa fa-download"></i> 下载</a></div>' +
        '<b>v' + nv + '-draft</b> 已就绪（起点：库内 ' + esc(cut.ver || 'vN-final') + '）。' +
        '要改就说哪儿，比如「把 90_标称值 里 SN4 的下限改成 95」；改完我重算派生列开新版本，你确认再定稿入库。');
      if (global.ORC && ORC.trace) ORC.trace({ intent: '跨任务续改', kind: 'resume',
        text: '跳过 F1 拆解与问题确认，取库内 ' + (cut.ver || 'vN-final') + ' 当基线，开 ' + D.ver });
      if (WB.markGenerated) WB.markGenerated();
      if (global.TS) TS.addOutput({ ver: D.ver, state: '续改稿', sheets: sheets.length, size: D.size,
        rows: counts(), at: new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16),
        hits: ['起点：库内 ' + (cut.ver || 'vN-final'), '能力裁剪沿用 ' + (cut.cutVer || '库内')] });
      if (global.WB) { WB.renderF1(); WB.paintChatNow(); WB.syncStats(); }
      render();
    },
    /* 出稿：问题没确认完就不出。去掉指派后不看"归谁"，只看有没有答完 */
    publish: function () {
      var blk = global.WB ? WB.publishBlock() : null;
      if (blk) {
        var sl = WB.scopeLeft ? WB.scopeLeft() : 0;
        WB.say('ai', 'AI 助手', '还有 <b>' + blk.n + '</b> 个问题没确认，<b>请处理</b>——现在出稿会拆错，我先不出。' +
          (sl ? '其中 <b>' + sl + '</b> 条是必答（范围级），只能逐条回答，一键默认管不到。' : '') +
          '任务里的负责人和协作都能答，谁先看到谁答。' +
          '<div class="rc-a"><button class="ra" onclick="WB.goNext(\'any\')">逐条看</button>' +
          (sl ? '' : '<button class="ra" onclick="WB.adoptAll()">一键同意默认并出稿</button>') + '</div>');
        return 0;
      }
    var sheets = manuscript();
      D.manuscript = sheets;
      var bytes = XLSX.build(sheets), blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      D.url = URL.createObjectURL(blob); D.size = blob.size;
      WB.say('ai', 'AI 助手',
        '<div class="file" id="fileCard" data-anchor="draft"><span class="ic"><i class="fa fa-file-excel-o"></i></span>' +
        '<span class="fn">' + DEMO.code() + '_' + D.ver + '.xlsx</span>' +
        '<span class="fs">' + sheets.length + ' sheet · ' + kb(D.size) + '</span>' +
        '<a class="dl" download="' + DEMO.code() + '_' + D.ver + '.xlsx" href="' + D.url + '"><i class="fa fa-download"></i> 下载</a></div>' +
        '稿件内容请下载后查看；要改就告诉我改哪儿，或者线下改完传回来。');
      if (WB.markGenerated) WB.markGenerated();   // 稿件已出，顶栏与进度节点必须跟着翻篇
      if (global.WB) { WB.renderF1(); WB.qStage('done'); }
      if (global.TS) TS.addOutput({ ver: D.ver, state: '初稿', sheets: sheets.length, size: D.size,
        rows: counts(), at: new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16),
        hits: ['命中库内成果 v3-final'] });
      render();
    },
    /* 上传线下改好的稿件 → 列两版差异 → 问是否定稿 */
    pickRev: function (fl) {
      var f = fl && fl[0]; if (!f) return;
      WB.say('me', '我', '上传了线下改好的稿件 <code>' + esc(f.name) + '</code>');
      if (!D.manuscript) DEMO.rebuild();
      F2.openDiff();
      var list = F2.diffList ? F2.diffList() : [];
      var nConf = list.filter(function (x) { return x.kind === '冲突'; }).length;
      WB.say('ai', 'AI 助手', '对比出来了：这版相对上一版一共改了 <b>' + list.length + '</b> 处，全部列在这里。' +
        list.map(function (x) {
          return '<div class="dline"><code>' + esc(x.sheet) + ' · ' + esc(x.row) + ' · ' + esc(x.col) + '</code>' +
            '<del>' + esc(x.prev || '∅') + '</del><i class="fa fa-long-arrow-right"></i><b>' + esc(x.next) + '</b>' +
            '<span class="kd ' + (x.kind === '冲突' ? 'c' : 'h') + '">' + esc(x.kind) + '</span>' +
            (x.why ? '<span class="dwhy">' + esc(x.why) + '</span>' : '') + '</div>';
        }).join('') +
        (nConf
          ? '<div class="dmore">其中 <b>' + nConf + '</b> 条与检测依据标准文件冲突，不默认采用。' +
            '这几条不在 F1 那批问题里——我<b>新发一轮问题箱</b>贴在下面（F1 已确认的原样封着，不回滚、不重问），' +
            '逐条裁决完才让定稿。</div>' : '') +
        (nConf ? '' : '<div class="rc-a"><button class="ra" onclick="WB.confirmFinalize()">按这一版定稿</button></div>'));
      WB.paintChatNow();
      /* 冲突必须在对话里问出来：不发问题箱就等于把这几格悄悄丢掉 */
      if (nConf && global.F2 && F2.issueRound) { F2.issueRound(); WB.paintChatNow(); }
    },
    /* F2：校稿 = 说话改 或 线下改完传回来。页内不摊开稿件细节 */
    f2: function () {
      if (!D.manuscript) {
        WB.say('ai', 'AI 助手', '这个任务还没有稿件可校。先把问题确认完我才出稿；或者上传线下改完的稿件，直接和上一版比差异。');
        WB.openArt('upload'); return;
      }
      DEMO.rebuild();                              // 带上人工改动，下载拿到的才是最新的
      var pd = global.TS ? TS.pend() : '';
      WB.say('ai', 'AI 助手', pd === 'f2-open'
        ? '这版我拆完了，<b>你要改哪儿？</b>两条路：<b>①</b> 直接告诉我，比如「把 90_标称值 里 SN4 的下限改成 95」' +
          '「把 环刚度下限 SN24 改成 25」，我改稿件、开新版本；<b>②</b> 下载后在线下 Excel 改，' +
          '改完点<b>「上传线下改好的稿件」</b>，我把两版差异列给你。两条都不在原稿上直接改，定稿要你确认。'
        : '稿件不在页内展开细节——<b>要看就下载</b>。要改就告诉我要改哪儿（我重出一版），' +
          '或者线下改完点<b>「上传线下改好的稿件」</b>，我把两版改动全列出来再问你是否定稿。');
    },
    /* F3：预检 → 分块入库 */
    f3: function () {
      if (!D.manuscript) {
        WB.say('ai', 'AI 助手', '没有稿件可以入库。先生成初版稿件。');
        WB.openArt('upload'); return;
      }
      var left = WB.unanswered ? WB.unanswered() : 0, sl = WB.scopeLeft ? WB.scopeLeft() : 0;
      if (sl) { WB.openArt('inbox'); WB.say('ai', 'AI 助手', '范围级还有 <b>' + sl + '</b> 条必答，先答完才能入库。'); return; }
      if (!WB.status().finalized) { WB.say('ai', 'AI 助手', '这一版还没定稿。定稿是不可变的入库依据——先说「把这一版定稿」，或点收件箱底部的定稿按钮。'); return; }
      think(['整包预检：' + (WB.d0Count ? WB.d0Count() : 36) + ' 条校验规则（按 sheet + 列的约束计）', '真缺陷 0 · 阻断 ' + (left ? left + ' 条待处置' : '0'),
        '按样品分块写入：' + ((global.TS ? TS.sel().samples : null) || ['S01', 'S02']).join(' / '),
        (global.WB && WB.libHit && WB.libHit() ? '回写标准成果库：拆解成果更新'
          : '标准成果库里还没有这份标准的建档记录：本次不回写')], function () {
        WB.openArt('f3');
        if (WB.importRun) WB.importRun();
        render();
      });
    },
    ask: function (t) {
      if (!t) return;
      var low = String(t).toLowerCase();
      if (/(拆一下|生成|开始|拆这份|拆它|初版|初稿|拆解)/.test(low) && !D.files.length) {
        WB.say('me', '我', esc(t) + '<span class="trg">触发：对话</span>');
        WB.say('ai', 'AI 助手', '先把<b>检测能力范围表</b>和<b>检测依据标准文件</b>放进来——拖进上面的区域，' +
          '或者点输入框左边的回形针。传完我会立刻告诉你还缺哪一份。');
        WB.openArt('upload');
        return 1;
      }
      if (/(拆一下|生成|初版|初稿|开始拆|拆解)/.test(low)) {
        if (DEMO.busy()) { WB.say('me', '我', esc(t)); WB.say('ai', 'AI 助手', '已经在拆了——刚传完料我就自动续跑上了，不用再说一次。'); WB.paintChatNow(); return 1; }
        DEMO.f1('ask', t); return 1;
      }
      if (/下载|导出|给我文件/.test(low)) {
        if (!D.manuscript) DEMO.f1(); else { WB.say('me', '你', esc(t)); WB.say('ai', 'AI 助手', '点这个就能拿：<a class="dl in" download="' + DEMO.code() + '_' + D.ver + '.xlsx" href="' + D.url + '"><i class="fa fa-download"></i> ' + DEMO.code() + '_' + D.ver + '.xlsx</a>'); }
        return 1;
      }
      if (/入库|落到系统/.test(low)) { WB.say('me', '你', esc(t)); DEMO.f3(); return 1; }
      if (/校稿|改表格|看表格/.test(low)) { WB.say('me', '你', esc(t)); DEMO.f2(); return 1; }
      return 0;
    },
    forTask: function (t, o) {
      var sheets = manuscript();
      sheets[0].rows.push(['所属任务', t.code, '']);
      var bl = new Blob([XLSX.build(sheets)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      return { url: URL.createObjectURL(bl), name: t.code.replace(/[—–\s]/g, '').replace(/[\/:]/g, '-') + '_' + o.ver + '.xlsx', size: bl.size };
    },
    state: function () { return { files: D.files, ver: D.ver, has: !!D.manuscript }; },
    load: function (st) {
      if (!st) return;
      D.files = st.files || []; D.ver = st.ver || 'v1-draft';
      if (st.has) DEMO.rebuild();
      render();
    },
    rebuild: function () {
      D.manuscript = manuscript();
      var bl = new Blob([XLSX.build(D.manuscript)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      D.url = URL.createObjectURL(bl); D.size = bl.size;
      return { url: D.url, name: DEMO.code() + '_' + D.ver + '.xlsx', size: D.size, sheets: D.manuscript.length };
    },
    emit: function (ver) {
      D.ver = ver; DEMO.rebuild();
      return { url: D.url, name: DEMO.code() + '_' + ver + '.xlsx', size: D.size, sheets: D.manuscript.length };
    },
    download: function () { return D.manuscript ? { url: D.url, name: DEMO.code() + '_' + D.ver + '.xlsx', size: D.size, sheets: D.manuscript.length } : DEMO.rebuild(); }
  };
  global.DEMO = DEMO;
  global.DEMO.mountQuick = function () {
    var q = document.getElementById('quickBar'); if (q) q.innerHTML = quick();
  };
})(window);
