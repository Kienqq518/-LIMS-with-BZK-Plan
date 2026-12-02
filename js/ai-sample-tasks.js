/**
 * 任务与文件：左栏任务列表 + 右侧「文件 / 预览」面板
 * 每个任务都有输入（上传的料）与产出（稿件版本），看得见也下得走。
 */
(function (global) {
  'use strict';
  /* v11：处置快照由任务持有（t.answers 是唯一真源，ansN 退成「这个任务从没跑过」时的种子兜底），
     并支持 create({silent}) 带料开新任务。旧存档里存着「稿已出、问题还剩一半」的矛盾态，升版本清掉。
     v12：归档不再占左栏一组——归档的项目统一放进「设置 › 数据与隐私 › 已归档的任务」，
     任务多带 arcAt（归档时间），种子补了两条已归档示例，旧存档结构对不上，升版本重来。 */
  var KEY = 'lims.wb.tasks.v12';
  var esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };
  var SLOT_TI = { cap: '检测能力范围表', std: '检测依据标准文件', rec: '检测报告 / 原始记录单', img: '截图 / 图片' };
  var NEED = [{ k: 'cap', ti: '检测能力范围表' }, { k: 'std', ti: '检测依据标准文件' }];
  /* 对话里每一步都要留下可点回去的锚点（data-anchor），左下进度节点靠它跳转 */
  var THINK = '<div class="th ok" data-anchor="think"><div class="th-h"><i class="fa fa-check"></i>已完成 · 5 步</div><div class="th-b">' +
    '<div class="th-l">读取料：能力表 + 检测依据标准文件 + 报告/记录单</div>' +
    '<div class="th-l">正文识别标准号 → 规范化编号</div>' +
    '<div class="th-l">任务发现：1 个任务（一个任务 = 一份标准文件）</div>' +
    '<div class="th-l">系统对齐：公司基线取骨架 → 本客户环境逐实体比对</div>' +
    '<div class="th-l">按能力范围裁剪量程，拿不准的转成问题（先不出稿）</div></div></div>';
  var FC = function (code, ver, size, tag, anchor) {
    return '<div class="file" data-anchor="' + (anchor || 'draft') + '"><span class="ic"><i class="fa fa-file-excel-o"></i></span>' +
      '<span class="fn">' + code + '_' + ver + '.xlsx</span><span class="fs">23 sheet · ' + size +
      '</span><span class="fs">' + tag + '</span></div>';
  };
  var RC = function (ic, ti, ver, meta, body, acts, anchor) {
    return '<div class="rc"' + (anchor ? ' data-anchor="' + anchor + '"' : '') +
      '><div class="rc-t"><i class="fa ' + ic + '"></i>' + ti + ' <b>' + ver + '</b>' +
      '<span class="rc-m">' + meta + '</span></div><div class="rc-l">' + body + '</div>' +
      (acts ? '<div class="rc-a">' + acts + '</div>' : '') + '</div>';
  };
  /* 上传记录：谁在什么时候传了哪份料、归到哪个料位、还缺什么，全部留在对话里 */
  function upRec(t) {
    var lines = t.files.map(function (f) {
      return '<div class="upl"><i class="fa ' + icon(f.slot) + '"></i><code>' + esc(f.name) + '</code>' +
        '<span class="up-sz">' + kb(f.size) + '</span><span class="up-slot">' + esc(SLOT_TI[f.slot] || '输入') + '</span></div>';
    }).join('');
    var ms = missing(t);
    return '<b>上传记录</b> · ' + t.files.length + ' 份已挂到 ' + esc(t.code) +
      (lines ? '<div class="upl-wrap">' + lines + '</div>' : '') +
      (ms.length ? '<div class="up-miss">还缺 <b>' + esc(ms.join(' / ')) + '</b>。补齐后我<b>自动往下拆</b>，不用再喊我。</div>'
        : '<div class="up-ok">料齐了。我<b>自动接着拆</b>，不用你再下指令。</div>');
  }
  var SEED = [
    /* ── 1 待补料：只传了能力表，缺检测依据标准文件（对话里留着沟通记录） ── */
    { code: '新任务 · 待识别标准号', nm: '尚未上传标准文件', status: '待补料', stage: 1,
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' }],
      outputs: [], hits: ['标准号待正文识别 · 认出来才知道库里有没有这份标准'], ansN: 0, skipN: 0, pend: '',
      samples: ['S01 DS实壁类电缆导管_直管', 'S02 DS实壁类塑料电缆导管_带承口'],
      chat: [
        ['ai', '把<b>检测能力范围表</b>和<b>检测依据标准文件</b>放进来，我拆成可下载的 Excel 稿件，再落进样品数据。'],
        ['card', 'upload'],
        ['uprec'],
        ['me', '（点快捷按钮「生成初版稿件」）先按能力表给我拆一版。'],
        ['ai', '现在还拆不了：只有能力表，<b>缺检测依据标准文件</b>。能力表只告诉我能做哪些试验项、量到哪一档，' +
          '判定条件的出处在标准正文里，没有它我只能靠推断填，出错要整批回改。<b>把标准文件传进来，我从正文认标准号</b>，' +
          '认出来之后这个任务就按那份标准命名，同时去标准成果库查有没有拆过。'],
        ['sys', '已记下这个卡点：标准文件一到，我自动跑 <b>认标准号 → 拆解分析 → 问题箱 → 生成初稿</b>，中途不再等你指令。']] },

    /* ── 2 拆解中：问题已抛出，必答答完，字段级等一键默认，稿件还没出 ── */
    { code: 'GB/T 12706.2—2020', nm: '中压电力电缆（6kV~30kV）', status: '拆解中', stage: 1,
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' },
        { name: 'GB-T 12706.2-2020.pdf', size: 3211264, slot: 'std' },
        { name: 'SLCL-01-03电线电缆直流电阻试验数据记录单.doc', size: 61440, slot: 'rec' },
        { name: 'SLCL-01-07热延伸试验记录单.doc', size: 49152, slot: 'rec' }],
      outputs: [], hits: ['命中库内元数据 · 拆解成果未生成'], ansN: 34, skipN: 0, pend: 'answering',
      samples: ['S01 中压电力电缆_交联聚乙烯绝缘', 'S02 中压电力电缆_乙丙橡胶绝缘'],
      chat: [
        ['card', 'upload'],
        ['uprec'],
        ['ai', '料齐了，4 份。我自动开始拆 <b>GB/T 12706.2—2020</b>。'],
        ['ai', THINK],
        ['card', 'inbox'],
        ['ai', '拆完了，<b>先不出稿</b>：有 <b>6 条必答</b>（范围级）会直接改变拆出来的结构，答完我才会往下走。' +
          '<div class="rc-a"><button class="ra" onclick="WB.goNext(\'scope\')">去答必答</button></div>'],
        ['me', '必答里环刚度归属按「保持挂样品层」，计数对象按「样段」，其余必答按你给的默认。'],
        ['sys', '范围级 6 条已落定。剩下 <b>64</b> 处字段级我都配了默认值——逐条改，' +
          '或者<b>一键同意系统默认</b>，我就出稿。'],
        ['ai', '<div class="rc-a"><button class="ra" onclick="WB.adoptAll()">一键同意默认并出稿</button>' +
          '<button class="ra" onclick="WB.goNext(\'any\')">逐条看</button></div>']] },

    /* ── 3 初版稿件已生成（问题先确认完才出稿），等用户提改动 ── */
    { code: 'EN 50306-2:2020', nm: '铁路机车车辆电缆', status: '待校稿', stage: 2,
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' },
        { name: 'EN 50306-2.pdf', size: 1845760, slot: 'std' },
        { name: 'EN50306.docm', size: 96256, slot: 'rec' }],
      outputs: [{ ver: 'v1-draft', state: '初稿', sheets: 23, size: 638976,
        rows: '3 样品 · 11 型号 · 24 试验项 · 208 参数', at: '2026-11-25 10:12' }],
      hits: ['命中库内成果 v3-final', '沉淀范围级问答 5 条'], ansN: 98, skipN: 0, pend: '',
      samples: ['S01 EN 50306-2 · 无卤低烟聚烯烃绝缘电缆', 'S02 EN 50306-2 · 交联聚烯烃绝缘电缆', 'S03 EN 50306-2 · 乙丙橡胶绝缘软电缆'],
      chat: [
        ['card', 'upload'],
        ['uprec'],
        ['ai', THINK],
        ['card', 'inbox'],
        ['sys', '范围级 6 条必答已落定；字段级 92 处已处置（其中 41 处同意系统默认）。问题清零后我才出稿。'],
        ['ai', FC('EN-50306-2-2020', 'v1-draft', '624 KB', '初稿 · 待复核') +
          '稿件<b>不在线编辑</b>：① 直接告诉我要改哪儿，我重出一版；② 下载线下改完，点<b>「上传线下改好的稿件」</b>，' +
          '我把两版差异列给你，再问你要不要定稿。']
      ] },

    /* ── 4 一键同意默认后出稿，等用户提改动 ── */
    { code: 'EN 50264-3-1:2020', nm: '铁路机车车辆用电缆（柔性）', status: '待校稿', stage: 2,
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' },
        { name: 'EN 50264-3-1.pdf', size: 2411520, slot: 'std' },
        { name: 'EN50264.docm', size: 108544, slot: 'rec' }],
      outputs: [{ ver: 'v1-draft', state: '初稿', sheets: 23, size: 642048,
        rows: '2 样品 · 9 型号 · 19 试验项 · 186 参数', at: '2026-11-26 09:41' }],
      hits: ['命中库内成果 v2-final', '沉淀范围级问答 4 条'], ansN: 98, skipN: 0, pend: 'f2-open',
      samples: ['S01 EN 50264-3-1 · 柔性无卤低烟电缆', 'S02 EN 50264-3-1 · 屏蔽型柔性电缆'],
      chat: [
        ['card', 'upload'],
        ['uprec'],
        ['ai', THINK],
        ['card', 'inbox'],
        ['me', '必答按你给的默认；字段级那 92 处我一键同意默认。'],
        ['sys', '已同意系统默认并出稿 <b>v1-draft</b>。'],
        ['ai', FC('EN-50264-3-1-2020', 'v1-draft', '627 KB', '初稿 · 待复核') +
          '这版有 <b>3 处</b>我按推断填的（环刚度归属层级、低温冲击取样数、成束燃烧供火类别），色标是「AI推断」。' +
          '<b>你要改哪儿？</b>直接说，比如「把 90_标称值 里 SN4 的下限改成 95」，我改完重新出一版。']
      ] },

    /* ── 5 已按用户的话出第二版，等一句"定稿" ── */
    { code: 'IEC 61156-5:2012', nm: '铁路机车用通讯电缆（数据线）', status: '校稿中', stage: 2, ver: 2,
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' },
        { name: 'IEC 61156-5-2012.pdf', size: 2129920, slot: 'std' },
        { name: '数据线.docm', size: 118784, slot: 'rec' }],
      outputs: [{ ver: 'v2-draft', state: '二稿', sheets: 23, size: 651264,
        rows: '1 样品 · 5 型号 · 6 试验项 · 58 参数 · 54 判定条件', at: '2026-11-27 14:08' },
        { ver: 'v1-draft', state: '初稿', sheets: 23, size: 648192,
        rows: '1 样品 · 5 型号 · 6 试验项 · 58 参数 · 54 判定条件', at: '2026-11-27 13:52' }],
      hits: ['命中库内成果 v2-final', '沉淀范围级问答 4 条', '报告 RC20260500101 已回读比对'],
      ansN: 98, skipN: 0, pend: 'await-finalize',
      samples: ['S01 铁路机车用通讯电缆'],
      chat: [
        ['card', 'upload'],
        ['uprec'],
        ['ai', THINK],
        ['card', 'inbox'],
        ['sys', '98 条问题全部处置完，这才出稿。'],
        ['ai', FC('IEC-61156-5-2012', 'v1-draft', '633 KB', '初稿')],
        ['me', '特性阻抗的判定区间改成 85~115，衰减 100MHz 的上限按 20.0 dB/100m。'],
        ['sys', '解析出 <b>2 处</b>稿件补丁 → 90_标称值 <code>S01-T02-N03</code> 区间 [85,150] → <b>[85,115]</b>；' +
          'A1_判定条件 <code>S01-T01-N09@100MHz</code> ≤22.0 → <b>≤20.0</b>'],
        ['ai', FC('IEC-61156-5-2012', 'v2-draft', '636 KB', '二稿', 'draft2') +
          '派生列已联动重算，D0 校验真缺陷 0。<b>要按这一版定稿吗？</b>' +
          '<div class="rc-a"><button class="ra" onclick="WB.confirmFinalize()">按 v2-draft 定稿</button></div>']
      ] },

    /* ── 6 已定稿，待入库 ── */
    { code: 'EN 50382-2:2020', nm: '铁路机车车辆用无卤低烟电缆', status: '已定稿待入库', stage: 3, ver: 2,
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' },
        { name: 'EN 50382-2.pdf', size: 1986560, slot: 'std' },
        { name: 'EN50382 原始记录单.doc', size: 87040, slot: 'rec' }],
      outputs: [{ ver: 'v2-final', state: '定稿', sheets: 23, size: 655360, skips: 0,
        rows: '2 样品 · 7 型号 · 14 试验项 · 132 参数 · 38 判定条件', at: '2026-11-27 15:20' }],
      hits: ['命中库内成果 v1-final', '沉淀范围级问答 3 条'], ansN: 98, skipN: 0, pend: 'await-import',
      samples: ['S01 EN 50382-2 · 无卤低烟阻燃电缆', 'S02 EN 50382-2 · 耐高温硅橡胶绝缘电缆'],
      chat: [
        ['card', 'upload'],
        ['uprec'],
        ['ai', THINK],
        ['card', 'inbox'],
        ['ai', FC('EN-50382-2-2020', 'v1-draft', '638 KB', '初稿')],

        ['me', '把这一版定稿。'],
        ['ai', RC('fa fa-lock', '稿件已定稿', 'v2-final', '23 sheet · 640 KB',
          '定稿不可变，再改会自动开新版本。98 条问题全部人工确认，没有跳过项。拆解成果已回写标准成果库。', '', 'final')],
        ['ai', '要入库就说<b>「帮我入库」</b>，或点<b>预检入库</b>。这次新建 4 个型号、挂载 11 个试验项、复用 2 个样品，' +
          '<b>系统里人工配过的数据一条都不动</b>。'],
        ['card', 'f3']] },

    /* ── 7 全流程走完：对话顺序 = 上传 → 拆解 → 问题箱 → 初稿 → 定稿 → 预检 → 入库 ── */
    { code: 'EN 50264-1:2020', nm: '铁路机车车辆用电缆（600/1000V）', status: '已入库', stage: 4, ver: 2,
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' },
        { name: 'EN 50264-1.pdf', size: 2211840, slot: 'std' },
        { name: 'EN50264.docm', size: 108544, slot: 'rec' }],
      outputs: [{ ver: 'v2-final', state: '定稿', sheets: 23, size: 658432, skips: 0, imported: 1,
        impAt: '2026-11-20 14:07',
        rows: '3 样品 · 8 型号 · 17 试验项 · 158 参数 · 44 判定条件', at: '2026-11-20 11:34' }],
      hits: ['命中库内成果 v2-final', '沉淀范围级问答 5 条'], ansN: 98, skipN: 0, pend: '',
      samples: ['S01 EN 50264-1 · 交联聚烯烃绝缘电缆', 'S02 EN 50264-1 · 乙丙橡胶绝缘电缆', 'S03 EN 50264-1 · 硅橡胶绝缘软电缆'],
      chat: [
        ['card', 'upload'],
        ['uprec'],
        ['ai', THINK],
        ['card', 'inbox'],
        ['sys', '98 条问题全部处置完（必答 6 条逐条回答，其余同意系统默认），这才出稿。'],
        ['ai', FC('EN-50264-1-2020', 'v1-draft', '631 KB', '初稿')],

        ['me', '这版没问题，定稿。'],
        ['ai', RC('fa fa-lock', '稿件已定稿', 'v2-final', '23 sheet · 643 KB',
          '定稿不可变，再改会自动开新版本。拆解成果已回写标准成果库。', '', 'final')],
        ['card', 'f3'],
        ['ai', RC('fa fa-database', '入库完成', 'v2-final', '3 个样品块',
          '新建 2 型号 · 挂载 9 试验项 · 复用 3 样品 · 变更 0 · 停用 0。' +
          '样品名与系统里人工配置的重名，一律<b>新增入库</b>并加后缀（AI拆解·v2-final），人工配置未动、未删除。' +
          '按样品分块，一块一事务，本次未触发回滚。拆解成果已回写标准成果库。',
          '<span class="u">要改人工已配的数据，请说「改已入库」：我先生成当前版本基线 Excel，再改稿件、只重放受影响的块</span>' +
          '<button class="ra" onclick="TS.create()">拆另一份标准 · 新建任务</button>', 'import')],
        ['ai', '<b>' + 'EN 50264-1:2020' + '</b> 这个任务已经走完。一个任务对应一份标准文件——' +
          '要拆新的标准，<b>新开一个任务（新对话）</b>，别把两份标准混在这里，否则稿件版本与入库回执会串。' +
          '<div class="rc-a"><button class="ra" onclick="TS.create()">新建任务拆下一份</button>' +
          '<button class="ra" onclick="WB.ask(\'把这一版重新入库一遍\')">只看这次入库结果</button></div>']] },

    /* ── 8~10 已归档示例：走完入库后收起，内容一样可看可下载，落点在 设置 › 数据与隐私 ── */
    { code: 'GB/T 1408.1—2016', nm: '电气绝缘材料（电气强度）', status: '已入库', stage: 4, ver: 1, arch: 1,
      arcAt: '2026-10-22 09:15',
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' },
        { name: 'GB-T 1408.1-2016.pdf', size: 1512448, slot: 'std' }],
      outputs: [{ ver: 'v1-final', state: '定稿', sheets: 23, size: 524288, skips: 0, imported: 1,
        impAt: '2026-10-21 16:02',
        rows: '1 样品 · 3 型号 · 6 试验项 · 41 参数 · 12 判定条件', at: '2026-10-21 15:40' }],
      hits: ['命中库内成果 v1-final', '沉淀范围级问答 3 条'], ansN: 98, skipN: 0, pend: '',
      samples: ['S01 电气绝缘材料 · 环氧树脂试样'],
      chat: [
        ['card', 'upload'],
        ['uprec'],
        ['ai', THINK],
        ['card', 'inbox'],
        ['ai', FC('GBT-1408-1-2016', 'v1-final', '512 KB', '定稿', 'final')],
        ['ai', RC('fa fa-database', '入库完成', 'v1-final', '1 个样品块',
          '新增 3 型号 · 挂载 6 试验项 · 复用 1 样品 · 变更 0 · 停用 0。按样品分块，一块一事务，未触发回滚。', '', 'import')],
        ['sys', '这个任务已经<b>归档</b>：从「进行中」收起来了，稿件、问答处置、入库回执都保留，照样能看、能下载。' +
          '要找它去 <b>设置 › 数据与隐私 › 已归档的任务</b>，<span class="tg">点左下「已归档的任务」直达</span>。']]
    },

    { code: 'EN 50264-2:2020', nm: '铁路机车车辆用电缆（400/750V）', status: '已入库', stage: 4, ver: 2, arch: 1,
      arcAt: '2026-11-18 10:22',
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' },
        { name: 'EN 50264-2.pdf', size: 2105344, slot: 'std' },
        { name: 'EN50264.docm', size: 108544, slot: 'rec' }],
      outputs: [{ ver: 'v2-final', state: '定稿', sheets: 23, size: 645120, skips: 0, imported: 1,
        impAt: '2026-11-17 18:26',
        rows: '2 样品 · 7 型号 · 18 试验项 · 174 参数 · 63 判定条件', at: '2026-11-17 17:52' }],
      hits: ['命中库内成果 v1-final', '沉淀范围级问答 4 条'], ansN: 98, skipN: 0, pend: '',
      samples: ['S01 EN 50264-2 · 无卤低烟电缆', 'S02 EN 50264-2 · 屏蔽型无卤低烟电缆'],
      chat: [
        ['card', 'upload'],
        ['uprec'],
        ['ai', THINK],
        ['card', 'inbox'],
        ['ai', FC('EN-50264-2-2020', 'v2-final', '630 KB', '定稿', 'final')],
        ['ai', RC('fa fa-database', '入库完成', 'v2-final', '2 个样品块',
          '新增 4 型号 · 挂载 11 试验项 · 复用 2 样品 · 变更 1 · 停用 0。按样品分块，一块一事务，未触发回滚。', '', 'import')],
        ['sys', '入库回执已写回标准成果库，这个任务<b>归档</b>了——左栏不再占位，<b>设置 › 数据与隐私 › 已归档的任务</b> 里能找回来。']]
    },

    { code: 'IEC 60228:2004', nm: '电缆导体（直流电阻试验）', status: '已入库', stage: 4, ver: 1, arch: 1,
      arcAt: '2026-10-09 17:41',
      files: [{ name: '认可的检测能力范围(中文).pdf', size: 533504, slot: 'cap' },
        { name: 'IEC 60228.pdf', size: 1258291, slot: 'std' }],
      outputs: [{ ver: 'v1-final', state: '定稿', sheets: 23, size: 486656, skips: 0, imported: 1,
        impAt: '2026-10-09 16:58',
        rows: '1 样品 · 5 型号 · 4 试验项 · 32 参数 · 15 判定条件', at: '2026-10-09 16:20' }],
      hits: ['命中库内成果 v1-final', '沉淀范围级问答 2 条'], ansN: 98, skipN: 0, pend: '',
      samples: ['S01 退火铜导体 · 1.5mm²~400mm²'],
      chat: [
        ['card', 'upload'],
        ['uprec'],
        ['ai', THINK],
        ['card', 'inbox'],
        ['ai', FC('IEC-60228-2004', 'v1-final', '475 KB', '定稿', 'final')],
        ['ai', RC('fa fa-database', '入库完成', 'v1-final', '1 个样品块',
          '新增 5 型号 · 挂载 4 试验项 · 复用 1 样品 · 变更 0 · 停用 0。按样品分块，一块一事务，未触发回滚。', '', 'import')],
        ['sys', '方法标准拆完入库，任务<b>归档</b>收起。要接着改判定值，从<b>设置 › 数据与隐私 › 已归档的任务</b>点开它，或新建任务走跨任务续改。']]
    }
  ];

  /* uprec 标记在装载时展开成真实上传记录（依赖各任务自己的 files） */
  SEED.forEach(function (t) {
    t.chat = t.chat.map(function (m) { return m[0] === 'uprec' ? ['sys', upRec(t)] : m; });
  });
  var T = load();
  /* 从「设置 › 数据与隐私 › 已归档的任务」点进来时带 ?task=N：首屏直接落到那一条，
     归档任务不在左栏排队，全靠这个入口回到它身上 */
  (function () {
    var m = /[?&]task=(\d+)/.exec(global.location.search || '');
    if (m && T.list[+m[1]]) T.sel = +m[1];
  })();
  function load() {
    try { var r = localStorage.getItem(KEY); if (r) { var d = JSON.parse(r); if (d && d.list && d.list.length) return d; } } catch (e) { }
    return { list: JSON.parse(JSON.stringify(SEED)), sel: 0 };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(T)); } catch (e) { } }
  /* 三件料：能力表 + 标准文件是必需的，报告/记录单可选 */
  function slotCount(t, k) { return t.files.filter(function (f) { return f.slot === k; }).length; }
  /* 库里这份标准已经拆过并入库 → 能力表可以不重传，沿用那次的能力裁剪结果，
     所以 cap 不再算必需料（跨任务续改的入口条件之一） */
  function missing(t) {
    var need = (t && t.cutLib) ? NEED.filter(function (n) { return n.k !== 'cap'; }) : NEED;
    return need.filter(function (n) { return !slotCount(t, n.k); }).map(function (n) { return n.ti; });
  }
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
    saveSession: function (chat, answers, st, extra) {
      var t = T.list[T.sel]; t.chat = chat; t.answers = answers; if (st) t.st = st;
      if (extra && extra.rounds) t.rounds = extra.rounds;   // 追加问题箱（第 N 轮）跟着任务走
      /* 任务有了自己的快照，种子计数就跟着快照走：否则 hydrate 的兜底路径读出 34，
         界面却是 98 条已处置，两边永远对不上 */
      if (answers) {
        var n = 0, sk = 0;
        Object.keys(answers).forEach(function (k) {
          if (!answers[k]) return; n++; if (answers[k].mode === 'skip') sk++;
        });
        t.ansN = n; t.skipN = sk;
      }
      save();
    },
    /* 留痕归任务所有：切走时存下本任务的动作史，切回来还在 */
    saveTraces: function (list) { var t = T.list[T.sel]; if (t) { t.traces = list; save(); } },
    tracesOf: function (i) { return (T.list[i == null ? T.sel : i] || {}).traces || null; },
    create: function (opts) {
      T.list.push({ code: '新任务 · 待识别标准号', nm: '尚未上传标准文件', status: '待补料', stage: 1, cur: 0,
        files: [], outputs: [], hits: [], qa: [], samples: [] });
      T.sel = T.list.length - 1; save(); TS.render();
      if (global.WB) WB.newTask(opts);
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
    /* 归档 = 从「进行中」收起，落点在 设置 › 数据与隐私 › 已归档的任务。
       正看着的任务被归档时不把人踢走：对话留在原地，顶上出现归档条（ChatGPT 收档后同款），
       免得刚答完题就被扔到别的任务上。 */
    archive: function (i) {
      var t = T.list[i]; if (!t || t.arch) return false;
      if (T.sel === i && global.WB) WB.archive();     // 归档的是当前任务：先把对话存回它自己
      t.arch = 1; t.arcAt = stamp();
      save(); TS.render();
      return true;
    },
    unarchive: function (i) {
      var t = T.list[i]; if (!t || !t.arch) return false;
      var was = (T.sel === i);
      t.arch = 0; t.arcAt = null; T.sel = i; save(); TS.render();
      if (!was && global.WB) WB.switchTask(i);        // 本来看着它，就不用再灌一遍
      return true;
    },
    arcCount: function () { return T.list.filter(function (t) { return t.arch; }).length; },
    openSettings: function (hash) { gotoSettings(hash || 'archived'); },
    isArch: function (i) { return !!(T.list[i == null ? T.sel : i] || {}).arch; },
    /* 这份标准库里已入库 → 记住"能力裁剪沿用哪一版"，能力表就不用重传 */
    markCut: function (cut) { var t = T.list[T.sel]; t.cutLib = cut; save(); TS.render(); },
    recount: recount,

    render: function () {
      var list = document.getElementById('taskList');
      if (list) {
        var rows = T.list.map(function (t, i) { return { t: t, i: i }; });
        list.innerHTML = taskGrp('进行中', rows.filter(function (o) { return !o.t.arch; }));
      }
      arcEntry(); arcBar();                          // 归档不在这里排队，只留一个入口
      var tn = document.getElementById('wbTaskName');
      if (tn) tn.textContent = T.list[T.sel] ? T.list[T.sel].code : '';   // 顶栏任务名跟着选中任务走
      panel();
      progress();
      if (global.SH) SH.paint();
    }
  };

  /* 左栏只排「进行中」。归档的项目收进「设置 › 数据与隐私 › 已归档的任务」，
     这里留一个带条数的入口——列表干净了，东西也还在原地能找到。 */
  function gotoSettings(hash) {
    var href = 'settings.html#' + (hash || 'archived');
    try {
      if (global.parent && global.parent !== global) {
        global.parent.postMessage({ type: 'lims-pa-nav', href: href, title: '设置' }, '*');
        return;
      }
    } catch (e) { /* 跨域退回本页跳转 */ }
    global.location.href = href;
  }
  function arcEntry() {
    var el = document.getElementById('arcEntry'); if (!el) return;
    var c = TS.arcCount();
    el.innerHTML = '<i class="fa fa-inbox"></i><span>已归档的任务</span><b>' + c + '</b>' +
      '<i class="fa fa-angle-right go"></i>';
    el.setAttribute('aria-label', '已归档的任务 ' + c + ' 项，打开设置 › 数据与隐私');
  }
  /* 归档条：列表里没有了，但当前这条还开着，就顶上明说它在哪儿、怎么放回去 */
  function arcBar() {
    var el = document.getElementById('arcBar'); if (!el) return;
    var t = T.list[T.sel];
    if (!t || !t.arch) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = '<i class="fa fa-inbox"></i><span><b>' + esc(t.code) + '</b> 已归档，不在左栏「进行中」里；' +
      '稿件、问答处置与入库回执都还在。</span>' +
      '<button type="button" onclick="TS.unarchive(TS.idx())">取消归档</button>' +
      '<a onclick="TS.openSettings(\'archived\')">已归档的任务</a>';
  }
  /* 状态用一个色点表达，文字只说状态；计数收进一行小字，避免三行信息互相抢 */
  function dotOf(t) {
    if (t.arch) return 'sd';
    if (t.stage >= 4) return 's4';
    if (t.stage >= 3) return 's3';
    if (t.stage >= 2) return 's2';
    return missing(t).length ? 's0' : 's1';
  }
  function taskCard(t, i) {
    var d = dotOf(t);
    var meta = esc(t.status) + ' · ' + esc(t.nm) + ' · ' + (t.files.length ? t.files.length + ' 份料' : '没料') +
      (t.outputs.length ? ' · ' + t.outputs.length + ' 产出' : '');
    return '<div class="tk ' + d + (i === T.sel ? ' on' : '') + (t.arch ? ' arc' : '') + '" role="button" tabindex="0" ' +
      'onclick="TS.pick(' + i + ')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();TS.pick(' + i + ')}" ' +
      'aria-label="' + esc(t.code) + ' · ' + esc(t.status) + '">' +
      '<span class="tk-dot"></span><span class="tk-main">' +
      '<span class="tk-t">' + esc(t.code) + '</span>' +
      '<span class="tk-m" title="' + esc(t.nm) + '">' + meta + '</span></span>' +
      '<button class="tk-more" aria-label="更多操作" title="更多操作" ' +
      'onclick="event.stopPropagation();SH.menu(' + i + ',event)"><i class="fa fa-ellipsis-h"></i></button></div>';
  }

  function taskGrp(ti, arr) {
    var h = '<div class="tk-h"><i class="fa fa-circle-o dot-n"></i><b>' + ti + '</b>' +
      '<span class="n">' + arr.length + '</span></div>';
    if (!arr.length) return h + '<p class="tk-e">进行中没有任务。点左上「新建」起一个；' +
      '收起来的 ' + TS.arcCount() + ' 项在下方「已归档的任务」里。</p>';
    return h + '<div class="tk-list">' + arr.map(function (o) { return taskCard(o.t, o.i); }).join('') + '</div>';
  }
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
    document.getElementById('sideTabs').children[1].style.display = '';
    if (PTAB === 'view') { body.innerHTML = fileView(); return; }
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
      (t.outputs.length ? '<div class="psec"><a class="plink" href="sample-data-detail.html?cat=dlwz" target="_blank">' +
        '<i class="fa fa-external-link"></i> 打开样品数据页</a>' +
        '<a class="plink" href="standard-library.html" target="_blank"><i class="fa fa-book"></i> 打开标准成果库</a></div>' : '');
  }
  /* 左下进度 = 真实执行顺序，点节点跳回对话里那一段记录（不再生成新的 mock）：
     上传料 → 拆解分析 → 问题箱 → 生成初稿 → 校稿 → 定稿生成 → 入库检查 →（问题箱 · 入库）→ 入库完成
     顺序原则：拆解只负责"分析并抛出问题"，稿件必须等问题确认完才生成。 */
  function steps(t) {
    var st = WB.status(), c = WB.counts ? WB.counts() : null, o = t.outputs[0] || {};
    var imp = !!st.imported, fin = !!st.finalized, gen = !!st.generated;
    var nf = t.files.length, miss = missing(t), qo = WB.qopen ? WB.qopen() : 0;
    var ver = 'v' + (global.ORCver || 1);
    var out = [];
    var P = function (ti, ic, jump, s) { out.push({ ti: ti, ic: ic, jump: jump, s: s }); };
    var A = function (name) { return 'anchor:' + name; };

    P('上传料', 'fa-upload', '#art_upload',
      !nf ? ['todo', '未上传'] : (miss.length ? ['blocked', '还缺 ' + miss.join(' / ')] : ['done', nf + ' 份料已齐']));
    var qsk = WB.qskip ? WB.qskip() : 0;
    /* 跨任务续改：拆解与问答这一步根本没发生，就别摆两格"跳过"占位置——
       直接从上传料接到续改稿，口径写在生成初稿那一行里 */
    if (!qsk) {
      P('拆解分析', 'fa-search-plus', A('think'),
        miss.length ? ['todo', '等料齐'] : (qo || gen ? ['done', '问题已抛出'] : ['cur', '可以开始拆']));
      if (qo || gen) {
        var un = c ? c.un : 0, sc = c ? c.scope : 0;
        P('问题箱', 'fa-inbox', '#art_inbox',
          un ? (sc ? ['blocked', sc + ' 条必答 · 共剩 ' + un] : ['cur', un + ' 条待处置']) : ['done', '全部处置完']);
      }
    }
    var firstDraft = (t.outputs || []).filter(function (x) { return /-draft/.test(x.ver || ''); }).pop() || {};
    P('生成初稿', 'fa-file-excel-o', A('draft'),
      gen ? ['done', (firstDraft.ver || o.ver || ver + '-draft') + (qsk ? ' 续改版' : ' 已出')]
        : (qo ? ['blocked', un ? '还有 ' + un + ' 条没确认' : '问题确认完才出稿'] : ['todo', '未生成']));
    if (gen) {
      P('校稿', 'fa-comment-o', A('draft'),
        fin ? ['done', '稿件已锁定'] : ['cur', '对话改 或 线下改完上传']);
      /* F2/F3 追加的问题箱：新发的第 N 轮，独立一格，不并回 F1 那一格（那批答案已封版） */
      (WB.rounds ? WB.rounds() : []).forEach(function (r) {
        var left = r.items.filter(function (x) { return !x.ans; }).length;
        P('问题箱 · 追加', 'fa-question-circle', 'anchor:round-' + r.id,
          left ? ['blocked', '第' + r.no + '轮 ' + left + ' 条待裁决']
               : ['done', '第' + r.no + '轮已裁决完']);
      });
      P('定稿生成', 'fa-lock', A('final'),
        fin ? ['done', (o.ver || ver) + ' 已定稿'] : ['todo', '未定稿']);
    }
    if (fin || imp) {
      var pend = c ? c.sk : (o.skips || 0);
      P('入库检查', 'fa-check-circle', '#art_f3', imp ? ['done', '已放行'] : ['cur', '算写操作计划']);
      if (pend) P('问题箱 · 入库', 'fa-question-circle', '#art_f3', ['blocked', pend + ' 处待再问']);
      P('入库完成', 'fa-database', A('import'),
        imp ? ['done', (t.samples ? t.samples.length : 2) + ' 块已入库'] : ['cur', '待入库']);
    }
    return out;
  }
  function progress() {
    var el = document.getElementById('artNav'); if (!el) return;
    var ns = steps(TS.sel());
    el.innerHTML = ns.map(function (n, i) {
      return '<div class="pg-i s-' + n.s[0] + '" data-jump="' + esc(n.jump) + '" data-ti="' + esc(n.ti) + '">' +
        '<span class="dot"><i class="fa ' + (n.s[0] === 'done' ? 'fa-check' : n.s[0] === 'blocked'
          ? 'fa-exclamation' : n.s[0] === 'cur' ? 'fa-play' : n.s[0] === 'skip' ? 'fa-fast-forward' : '') + '"></i></span>' +
        '<span class="ti"><i class="fa ' + n.ic + '"></i>' + esc(n.ti) + '</span>' +
        '<em>' + esc(n.s[1]) + '</em></div>' + (i < ns.length - 1 ? '<div class="pg-l s-' + n.s[0] + '"></div>' : '');
    }).join('');
    /* 事件挂上去而不是写进属性：选择器里有引号，属性里塞不下 */
    [].forEach.call(el.querySelectorAll('.pg-i'), function (x) {
      x.onclick = function () { WB.jumpTo(x.getAttribute('data-jump'), x.getAttribute('data-ti')); };
    });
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
      '稿件的结构与色标请下载后用 Excel 打开查看——页内不展示稿件格子。</p>' +
      '<a class="dl" href="' + bl.url + '" download="' + esc(f.name) + '"><i class="fa fa-download"></i> 下载原件</a></div>';
  }
  var PVI = 0;
  TS.preview = function (i) { PVI = i; PTAB = 'view'; panel(); };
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
  TS.sideTitle = function () { return '文件'; };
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
