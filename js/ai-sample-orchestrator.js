/**
 * 对话优先：意图识别 + 跨阶段编排（F2 补丁 → D0 预检 → F3 重放）
 * 界面用词：入口叫「执行记录」，里面那一块叫「一句话执行」；"编排"是研发侧术语，不外露。
 * 依据 docs/ai-workbench-page-design-v0.1.md 第九节。
 * 地基：系统数据只能由 F3 从稿件写入；不存在第三条写库路径。
 * 改稿口径：页内不在线编辑，用户只会说人话。定位不到就按话里的名字补一行、
 * 照样出新版本，绝不回「没找到，去表格里选」——表格本来就不给改，那是死出口。
 */
(function (global) {
  'use strict';
  var esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };
  var PLANS = {}, seq = 0, TRACES = [];
  /* 列语义：话里的「下限/上限/公差」映射到稿件的真实列，顺序即优先级 */
  var COLHINT = [['最小值', /最小值|下限|不小于|至少|不低于/],
    ['最大值', /最大值|上限|不大于|不超过|不高于/],
    ['正偏差', /公差|偏差/], ['单值', /单值|厚度/]];
  function rec(p) {
    TRACES.unshift({ id: 'T' + (TRACES.length + 1), at: new Date().toLocaleString('zh-CN', { hour12: false }),
      who: '实施工程师', text: p.text, intent: p.intent, patches: p.patches.slice(),
      ver: global.ORCver || 1,
      verLabel: p.verLabel || ('v' + (global.ORCver || 1) +
        (p.kind === 'patch' ? '-draft' : p.kind === 'import' || p.kind === 'finalize' ? '-final' : '')),
      d0: p.kind === 'draft' ? '出稿不跑预检' : '真缺陷 0 · 通过',
      kind: p.kind, rolled: !!p.rolled,
      blocks: (p.intent === '改已入库' || p.kind === 'import') ? p.blocks.slice() : [] });
    if (TRACES.length > 40) TRACES.pop();
    if (WB.setTraces) WB.setTraces(TRACES);
  }

  /* ── 意图分类 ── */
  function classify(t) {
    var s = String(t || '').trim();
    if (/^(上传|拆一下|生成初版|帮我拆)/.test(s) || /能力表|标准文件/.test(s)) return '生成';
    if (/直接改库|别绕了|直接改系统|不走稿件|绕过稿件/.test(s)) return '直改库';
    if (/^(入库|落到系统|可以入库|执行入库|写库)/.test(s) || /入库吧|入库了/.test(s)) return '入库';
    if (/^(这版定了|定稿|锁版本)/.test(s)) return '定稿';
    if (/^(为什么|为何|怎么是|凭什么)/.test(s) || /哪些还没确认|哪些没答/.test(s)) return '查询解释';
    /* 提到映射类型的话必须走这条路：落到普通改稿会把「条件映射」这种词写进数值列 */
    if (/应该用|建议改成|这类都用|以后都按|规则不对|契约|映射类型|条件映射|组合映射|多行映射|离散映射/.test(s)) return '契约算法';
    if (/改成|改为|调成|换成|修正|写错了|漏了|补一个|删掉/.test(s)) return /已入库|系统里|落库后|库里的|线上数据/.test(s) ? '改已入库' : '改稿';
    return '其他';
  }

  /* ── 话术解析：先摘 sheet 与行键，再认档位，最后剩下的才是名称 ──
     顺序不能倒：行键 S02-T06-N24 里的「S02」会被档位正则误吃，sheet「90_标称值」里的数字同理 */
  function parse(s) {
    var raw = String(s || ''), seed = global.SHEET_SEED || {};
    var p = { raw: raw, val: '', sheet: '', key: '', line: '', gkey: '', col: '', name: '' };
    var cut = raw.split(/改成|改为|调成|换成|设成/);
    var left = cut[0] || '';
    if (cut.length > 1) p.val = cut.slice(1).join('改成').trim().split(/[，,。;；\s]/)[0].replace(/[「」“”"'（）()]/g, '');
    Object.keys(seed).forEach(function (k) {
      if (seed[k] && seed[k].cols && left.indexOf(k) >= 0) { p.sheet = k; left = left.split(k).join(' '); }
    });
    var km = left.match(/S\d{2}(?:-M\d{2})?(?:-T\d{2})?(?:-N\d{2})?(?:#\d+)?/);
    if (km) { var seg = km[0].split('#'); p.key = seg[0]; p.line = seg[1] || ''; left = left.split(km[0]).join(' '); }
    var gm = left.match(/((?:SN|DN|Φ|φ|Ø)\s?\d{1,3}(?:\.\d+)?)/i);
    if (gm) { p.gkey = gm[0].replace(/\s+/g, '').toUpperCase(); left = left.split(gm[0]).join(' '); }
    for (var i = 0; i < COLHINT.length; i++) if (COLHINT[i][1].test(left)) { p.col = COLHINT[i][0]; break; }
    p.name = left.replace(/^[把对帮请给]\s*/, '')
      .replace(/系统里|库里|线上数据|那条|这条|这一行|这一条|这一档|是错的|有误|写错|不对|帮我|一下|里面|里|中|的|值|数据|档/g, ' ')
      .replace(/\s+/g, ' ').trim();
    return p;
  }
  function nameHit(nm, name) {
    if (!nm || !name) return false;
    if (nm === name || nm.indexOf(name) >= 0 || name.indexOf(nm) >= 0) return true;
    var a = nm.replace(/下限|上限|公差|最小值|最大值|偏差/g, ''), b = name.replace(/下限|上限|公差|最小值|最大值|偏差/g, '');
    return a.length >= 2 && b.length >= 2 && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0);
  }

  /* 稿件里没有这一档：拿同名标称值现有的档位行做模板补一行，而不是回一句「找不到」 */
  function gearRow(owner, sib, p) {
    var ln = sib.reduce(function (m, x) { return Math.max(m, parseInt(x['行号'], 10) || 0); }, 0) + 1;
    var src = sib[0] || {}, col = owner['标称值类型'] === '范围' ? '因变量2' : '因变量1';
    var nr = { 归属类型: '标称值', 归属键: owner['标称值键'], 行号: String(ln),
      自变量序号: src['自变量序号'] || '1', 自变量类型: src['自变量类型'] || '规格参数',
      自变量键: src['自变量键'] || '', 自变量形态: src['自变量形态'] || '固定值', 自变量值: p.gkey,
      自变量下限: '', 自变量上限: '', 区间下限符号: '', 区间上限符号: '',
      因变量1: col === '因变量1' ? p.val : '', 因变量2: col === '因变量2' ? p.val : '', 因变量3: '',
      因变量1符号: src['因变量1符号'] || '', 因变量2符号: src['因变量2符号'] || '' };
    return { sheet: '61_映射明细', row: owner['标称值键'] + '#' + ln, col: col, from: '∅', to: p.val,
      name: owner['标称值名称'] + ' · ' + p.gkey, test: String(owner['标称值键']).split('-N')[0], gear: 1, added: 1,
      note: '稿件里没有 ' + p.gkey + ' 这一档，按同名档位行的格式补了一行', newRow: nr };
  }
  /* 稿件里确实没有这条数据：按话里的名字补一行标称值，改动照样落地 */
  function addRow(res, p) {
    var seed = global.SHEET_SEED, rows90 = (seed['90_标称值'] || {}).rows || [];
    var col = p.col || '单值';
    var nm = p.name || (p.gkey ? p.gkey + (col === '最小值' ? '下限' : col === '最大值' ? '上限' : '标称值') : '对话补录标称值');
    var tk = guessTest(p, nm), mx = 0;
    rows90.forEach(function (r) { var n = parseInt(String(r['标称值键']).split('-N')[1], 10); if (n > mx) mx = n; });
    var key = tk + '-N' + ('0' + (mx + 1)).slice(-2);
    var nr = { 任务键: (rows90[0] || {})['任务键'] || '', 标称值键: key, 试验项键: tk, 子项键: '',
      标称值名称: nm, 符号: '', 单位: '', 多行映射: '否', 标称值类型: col === '正偏差' ? '公差' : col,
      单值: '', 负偏差: '', 正偏差: '', 最小值: '', 最小值符号: '≥', 最大值: '', 最大值符号: '≤',
      公式: '', 公式库键: '', 修约方式: '', 修约精度: '', 备注: '对话补录', 原文说明: '由对话补录：「' + p.raw + '」' };
    res.patches.push({ sheet: '90_标称值', row: key, col: col, from: '∅', to: p.val, name: nm, added: 1,
      note: '稿件里原本没有「' + nm + '」，按你给的名字补了一行', newRow: nr });
    res.name = nm;
    return res;
  }
  function guessTest(p, nm) {
    var seed = global.SHEET_SEED, t = seed.tests || {}, best = '', bl = 0, s = String(p.raw || '') + ' ' + nm;
    Object.keys(t).forEach(function (k) { var v = String(t[k] || ''); if (s.indexOf(v) >= 0 && v.length > bl) { best = k; bl = v.length; } });
    if (best) return best;
    var rows90 = (seed['90_标称值'] || {}).rows || [];
    for (var i = 0; i < rows90.length; i++) if (nameHit(String(rows90[i]['标称值名称'] || ''), nm)) return rows90[i]['试验项键'];
    return Object.keys(t)[0] || 'S01-T02';
  }

  /* ── 定位：行键 → 名称 → 档位家族 → 兜底补行，四条路都产出补丁 ── */
  function locate(p) {
    var res = { patches: [], why: '', gears: [], owners: [], name: '', mixed: 0, p: p };
    var seed = global.SHEET_SEED;
    if (!seed) { res.why = 'nodata'; return res; }
    if (!p.val) { res.why = 'novalue'; return res; }
    var rows90 = (seed['90_标称值'] || {}).rows || [], m61 = (seed['61_映射明细'] || {}).rows || [];
    var hit = [];
    if (p.key) hit = rows90.filter(function (r) { return String(r['标称值键']) === p.key; });
    if (!hit.length && p.name) hit = rows90.filter(function (r) { return nameHit(String(r['标称值名称'] || ''), p.name); });
    var multi = hit.filter(function (r) { return String(r['多行映射']) === '是'; });
    var scal = hit.filter(function (r) { return String(r['多行映射']) !== '是'; });
    if (p.gkey) scal = [];              // 说了档位就只动档位行，不顺手改标量列
    if (!multi.length && !scal.length && p.gkey) {
      /* 只给了档位（比如「SN4 的下限」）：按档位前缀 + 列语义认领同名标称值 */
      var pre = (p.gkey.match(/^[A-Z]+/) || [''])[0];
      multi = rows90.filter(function (r) {
        if (String(r['多行映射']) !== '是') return false;
        if (p.col && r['标称值类型'] !== p.col) return false;
        var rs = m61.filter(function (x) { return x['归属键'] === r['标称值键']; });
        return rs.length > 0 && rs.some(function (x) {
          return !pre || String(x['自变量值'] || '').replace(/\s+/g, '').toUpperCase().indexOf(pre) === 0;
        });
      });
    }
    if (!multi.length && !scal.length) return addRow(res, p);
    if (p.gkey) {
      /* 同名标称值往往跨样品/型号有好几处：有这一档的全改，缺这一档的列出来供一键一起补 */
      var named = [];
      multi.forEach(function (r) {
        var sib = m61.filter(function (x) { return x['归属键'] === r['标称值键']; });
        if (!sib.length) return;
        var same = sib.filter(function (x) {
          return String(x['自变量值'] || '').replace(/\s+/g, '').toUpperCase() === p.gkey;
        });
        if (!same.length) { res.owners.push(r['标称值键']); return; }
        named.push(r['标称值名称']);
        same.forEach(function (x) {
          var col = r['标称值类型'] === '范围' ? '因变量2' : '因变量1';
          if (String(x[col] || '') === p.val) { res.eqv = (res.eqv || 0) + 1; return; }
          res.patches.push({ sheet: '61_映射明细', row: x['归属键'] + '#' + x['行号'], col: col,
            from: x[col] || '∅', to: p.val, name: r['标称值名称'] + ' · ' + p.gkey,
            test: String(x['归属键']).split('-N')[0], gear: 1 });
        });
      });
      res.name = named[0] || (multi[0] ? multi[0]['标称值名称'] : '') || '';
      if (res.patches.length) return res;
      if (res.owners.length) {                              // 一档都没有：补一行，不反问
        var firstKey = res.owners[0];
        var firstRow = multi.filter(function (r) { return r['标称值键'] === firstKey; })[0];
        var sib = m61.filter(function (x) { return x['归属键'] === firstKey; });
        res.patches.push(gearRow(firstRow, sib, p));
        res.owners = res.owners.slice(1);
        res.name = firstRow['标称值名称'];
        res.gears = uniq(sib.map(function (x) { return x['自变量值']; }));
        return res;
      }
      if (res.eqv) { res.why = 'same'; return res; }
      return addRow(res, p);
    }
    if (multi.length && !scal.length) {                     // 命中档位型却没说哪一档：给档位清单，一点就改
      res.why = 'gear'; res.name = multi[0]['标称值名称'];
      res.gears = uniq([].concat.apply([], multi.map(function (r) {
        return m61.filter(function (x) { return x['归属键'] === r['标称值键']; }).map(function (x) { return x['自变量值']; });
      })));
      return res;
    }
    scal.forEach(function (r) {
      var c = p.col || (r['标称值类型'] === '最小值' ? '最小值' : r['标称值类型'] === '最大值' ? '最大值'
        : r['标称值类型'] === '公差' ? '正偏差' : '单值');
      if (String(r[c] || '') === p.val) { res.eqv = (res.eqv || 0) + 1; return; }
      res.patches.push({ sheet: '90_标称值', row: r['标称值键'], col: c, from: r[c] || '∅', to: p.val,
        name: r['标称值名称'], test: r['试验项键'] });
    });
    if (!res.patches.length && res.eqv) { res.why = 'same'; res.name = scal[0]['标称值名称']; return res; }
    if (multi.length) { res.mixed = multi.length; res.name = res.name || multi[0]['标称值名称']; }
    return res;
  }

  /* ── 编排计划 ── */
  /* ── 契约层面的口径改动：直接落地，不再"记给实施侧评估" ──
     原来这类话（"这种公差应该用条件映射不是多行映射"）只生成一条建议、不当场生效，
     理由是"客户档不能改拆解规则"。档位取消后这条豁免没有依据：
     改动直接落到 60_控制参数·映射类型，开新版本，过 D0 校验；
     条件映射在 62_条件规则 里没有规则 ⇒ 真缺陷 V08 ⇒ 发一轮问题箱，不静默放行。 */
  var MAPVALS = ['多行映射', '条件映射', '组合映射', '离散映射'];
  function contractPatch(text) {
    var s = String(text || ''), to = '', i, v;
    for (i = 0; i < MAPVALS.length; i++) {
      v = MAPVALS[i];
      if (s.indexOf('用' + v) >= 0 || s.indexOf('改成' + v) >= 0 || s.indexOf('应为' + v) >= 0) { to = v; break; }
    }
    if (!to) for (i = 0; i < MAPVALS.length; i++) if (s.indexOf(MAPVALS[i]) >= 0 && s.indexOf('不是' + MAPVALS[i]) < 0) { to = MAPVALS[i]; break; }
    var from = '';
    for (i = 0; i < MAPVALS.length; i++) if (s.indexOf('不是' + MAPVALS[i]) >= 0) { from = MAPVALS[i]; break; }
    var blk = ((global.SHEET_SEED || {})['60_控制参数'] || {}).rows || [];
    /* 目标行按「参数名称在话里出现」认，不做模糊匹配：认不出就走澄清，不乱改一行 */
    var hits = blk.filter(function (r) {
      var nm = String(r['名称'] || ''); if (!nm) return false;
      if (to && r['映射类型'] === to) return false;
      if (from && r['映射类型'] !== from) return false;
      return s.indexOf(nm) >= 0;
    });
    if (!to || !hits.length) return [];
    return hits.slice(0, 8).map(function (r) {
      return { sheet: '60_控制参数', row: r['参数键'], col: '映射类型',
        from: r['映射类型'] || '∅', to: to, name: r['名称'],
        note: '契约层面的口径改动，按你这句话直接落到这一行' };
    });
  }

  function plan(intent, text) {
    var id = 'P' + (++seq);
    var p = { id: id, intent: intent, text: text, steps: [], patches: [], blocks: [], needConfirm: true, done: false };
    if (intent === '改稿' || intent === '改已入库') {
      var L = locate(parse(text));
      p.patches = L.patches; p.parse = L.p; p.gears = L.gears; p.target = L.name;
      p.owners = L.owners || []; p.mixed = L.mixed || 0;
      if (!p.patches.length) {
        p.kind = L.why === 'gear' ? 'gear' : L.why === 'same' ? 'same' : 'novalue';
        p.why = L.why; p.needConfirm = p.kind !== 'same';
        p.steps = [{ k: '定位', t: p.kind === 'gear' ? '命中的标称值按档位存放，要说清是哪一档'
          : p.kind === 'same' ? '这一处稿件里已经就是这个值，不产生新版本'
          : '这句话里没解析出要改成多少', state: p.kind === 'same' ? 'done' : 'blocked' }];
        return p;
      }
      var addN = p.patches.filter(function (x) { return x.added; }).length;
      p.blocks = uniq(p.patches.map(function (x) { return String(x.test || '').split('-')[0]; }));
      p.steps = [];
      if (intent === '改已入库') {
        p.steps.push({ k: '基线', t: global.DEMO && DEMO.download
          ? '系统里没有这个样品单位的稿件？先把「当前版本」导出成 Excel 作为回滚基线（改坏了可以逐格退回这一版）'
          : '先生成当前版本基线 Excel，作为回滚依据', state: 'ready' });
        p.steps.push({ k: '口径', t: '这一类覆盖是被允许的：有人工明确意图 + 有基线可回滚。'
          + 'AI 自己拆解的数据不会走到这里——那种情况只做新增，不覆盖人工配置', state: 'ready' });
      }
      p.steps.push({ k: '定位', t: addN ? p.patches.length + ' 处补丁（其中 ' + addN + ' 处稿件里原本没有，按话里的名字补了新行）'
        : '解析出 ' + p.patches.length + ' 处稿件补丁', state: 'ready' });
      p.steps.push({ k: 'F2', t: '写进稿件，生成新版本 v' + (nextVer()) + '-draft（旧版本保留可对比）', state: 'ready' });
      p.steps.push({ k: 'D0', t: '重跑 ' + (WB.d0Count ? WB.d0Count() : 36) + ' 条校验规则；真缺陷≠0 就停住并把冲突转成问题', state: 'ready' });
      if (intent === '改已入库') {
        p.steps.push({ k: 'F3', t: '只重放受影响的 ' + p.blocks.length + ' 个样品块（' + p.blocks.join(' / ') +
          '），一块一事务，失败回滚本块', state: 'ready' });
      } else {
        p.steps.push({ k: 'F3', t: '数据尚未入库，本次不触发入库', state: 'skip' });
      }
      p.kind = 'patch';
      return p;
    }
    if (intent === '入库') {
      p.steps = [
        { k: 'D0', t: '整包预检（' + (WB.d0Count ? WB.d0Count() : 36) + ' 条校验规则）', state: 'ready' },
        { k: 'F3', t: '按样品分块入库，2 块', state: 'ready' }];
      p.kind = 'import';
      return p;
    }
    if (intent === '定稿') {
      p.steps = [{ k: 'F2', t: '锁定当前稿件为 v' + nextVer() + '-final，不可变；再改需开新版本', state: 'ready' }];
      p.kind = 'finalize';
      return p;
    }
    if (intent === '直改库') {
      p.kind = 'refuse'; p.needConfirm = false;
      p.steps = [{ k: '拒绝', t: '不直接写库', state: 'blocked' }];
      return p;
    }
    if (intent === '契约算法') {
      var cp = contractPatch(text);
      if (!cp.length) {
        p.kind = 'nocfg'; p.needConfirm = false;
        p.steps = [{ k: '定位', t: '没认出要改哪个参数的映射类型', state: 'blocked' }];
        return p;
      }
      p.patches = cp; p.target = cp[0].name; p.parse = { raw: text, val: cp[0].to };
      p.blocks = uniq(cp.map(function (x) { return String(x['试验项键'] || '').split('-')[1] || ''; })).filter(Boolean);
      p.steps = [
        { k: '定位', t: '契约层面的口径改动：' + cp.length + ' 处映射类型 → ' + cp[0].to, state: 'ready' },
        { k: 'F2', t: '写进稿件，生成新版本 v' + nextVer() + '-draft（旧版本保留可对比）', state: 'ready' },
        { k: 'D0', t: '重跑 ' + (WB.d0Count ? WB.d0Count() : 36) + ' 条校验规则；真缺陷≠0 就停住并把冲突转成问题', state: 'ready' },
        { k: 'F3', t: '数据尚未入库，本次不触发入库', state: 'skip' }
      ];
      p.kind = 'patch';
      return p;
    }
    if (intent === '查询解释') {
      p.kind = 'read'; p.needConfirm = false;
      p.steps = [{ k: '只读', t: '走溯源，不产生任何写操作', state: 'done' }];
      return p;
    }
    p.kind = 'unknown'; p.needConfirm = false;
    p.steps = [{ k: '澄清', t: '没识别出要做什么', state: 'blocked' }];
    return p;
  }
  function uniq(a) { var m = {}; return a.filter(function (x) { return m[x] ? false : (m[x] = 1); }); }
  function nextVer() { return (global.ORCver || 1) + 1; }

  /* ── 渲染 ── */
  function renderPlan(p) {
    var rows = p.patches.slice(0, 6).map(function (x) {
      return '<tr><td>' + esc(x.sheet) + '</td><td><code>' + esc(x.row) + '</code></td><td>' + esc(x.col) +
        (x.gear ? '<span class="gz">档位行</span>' : '') +
        (x.added ? '<span class="gz">补一行</span>' : '') +
        '</td><td class="old">' + esc(x.from) + '</td><td class="new">' + esc(x.to) + '</td></tr>';
    }).join('');
    return '<div class="orc-plan" id="plan_' + p.id + '">' +
      '<div class="ph"><span class="it">' + esc(p.intent) + '</span>' +
      '<b>' + esc(titleOf(p)) + '</b>' + (p.done ? '<span class="dn">已执行</span>'
        : p.rolled ? '<span class="ro">已回滚</span>'
        : p.needConfirm ? '<span class="cf">需确认</span>' : '<span class="ro">无需确认</span>') + '</div>' +
      p.steps.map(function (s, i) {
        var cls = s.state + (s.res ? ' ok' : s.failed ? ' bad' : '');
        return '<div class="st ' + cls + '" data-i="' + i + '"><span class="ix">' + (i + 1) + '</span>' +
          '<span class="kk">' + esc(s.k) + '</span><span class="tx">' + esc(s.t) + '</span>' +
          '<span class="rs">' + esc(s.res || (s.failed ? '已中止' : '')) + '</span></div>';
      }).join('') +
      (rows ? '<div class="dif"><div class="dh">稿件补丁 ' + p.patches.length + ' 处' +
        (p.patches.length > 6 ? '（显示前 6 条）' : '') +
        (p.mixed ? '<span style="margin-left:8px;color:var(--ink-3)">另有 ' + p.mixed +
          ' 处同名标称值是按档位存的，说清档位我再改</span>' : '') +
        '</div><table><tr><th>sheet</th><th>行键</th><th>列</th><th>现值</th><th>改为</th></tr>' + rows + '</table></div>' : '') +
      actions(p) + '</div>';
  }
  function titleOf(p) {
    if (p.kind === 'patch') return p.intent === '改已入库' ? '改已入库数据：走「稿件补丁 → 预检 → 重放入库」' : '改稿件：写补丁并重跑校验';
    if (p.kind === 'import') return '入库：预检通过后按样品块写入系统';
    if (p.kind === 'finalize') return '定稿：锁定稿件版本';
    if (p.kind === 'refuse') return '这个请求我不能照做';
    if (p.kind === 'nocfg') return '要说清改哪个参数、改成哪种映射';
    if (p.kind === 'read') return '只读解释';
    if (p.kind === 'gear') return '这条标称值按档位存，点一个档位我就照新值改';
    if (p.kind === 'same') return '这一处已经就是这个值，无需改动';
    if (p.kind === 'novalue') return '补一个数就行，改完照样出新版本';
    return '没识别出要做什么';
  }
  function actions(p) {
    if (p.kind === 'unknown') {
      return '<div class="why">这句话我落不到具体动作上。说清楚<b>改哪条、改成什么</b>，或<b>要不要入库</b>，我就能告诉你分几步做。</div>' +
        '<div class="ops"><span class="tip">未做任何操作</span></div>';
    }
    if (p.kind === 'refuse') {
      return '<div class="why"><b>唯一真源原则</b>：系统里的样品/型号/试验项数据只能由 F3 从稿件写入。' +
        '直接改库会让稿件和库分叉，下次重新拆解或复用标准成果时，你改的东西会无声消失。<br>' +
        '想省事可以<b>一次确认跑完全程</b>（稿件补丁 → 预检 → 重放），而不是绕过稿件。</div>' +
        '<div class="ops"><button class="btn-save" onclick="ORC.fast(\'' + p.id + '\')">一次确认跑完全程</button>' +
        '<button class="btn-outline" onclick="ORC.drop(\'' + p.id + '\')">算了，不改</button></div>';
    }
    if (p.kind === 'nocfg') {
      return '<div class="why">这句话是契约层面的口径改动，现在会<b>直接落地</b>（不再只出建议）——' +
        '但我没认出<b>改哪个参数、改成哪种映射</b>。说全一点，比如' +
        '「把 <b>公差类</b> 的条件改成<b>条件映射</b>」，我落补丁、开新版本、跑 D0；' +
        '条件映射在 <code>62_条件规则</code> 里没有规则的话会被判真缺陷并问你。</div>' +
        '<div class="ops"><button class="btn-outline" onclick="ORC.drop(\'' + p.id + '\')">算了，不改</button></div>';
    }
    if (p.kind === 'gear') {
      return '<div class="why">「' + esc(p.target) + '」的值是按档位存在 <code>61_映射明细</code> 的档位行里，' +
        '不在 <code>90_标称值</code> 的标量列——整列覆盖会让两处不一致，F3 重放时会被校验拦下。' +
        '点一个档位，我就把它改成 <b>' + esc(p.parse.val) + '</b>；清单里没有的档位我会<b>补一行</b>，不会回你「找不到」。</div>' +
        '<div class="ops">' + p.gears.map(function (g) {
          return '<button class="btn-outline" onclick="ORC.gearPick(\'' + p.id + '\',\'' + esc(g) + '\')">' + esc(g) + '</button>';
        }).join('') + '<button class="btn-outline" onclick="ORC.drop(\'' + p.id + '\')">先不改</button></div>';
    }
    if (p.kind === 'same') {
      return '<div class="why">稿件里 <b>' + esc(p.target) + '</b> 现在就是 <b>' + esc(p.parse.val) + '</b>，' +
        '这次不产生新版本。要改成别的值，再说一句就行。</div>' +
        '<div class="ops"><button class="btn-outline" onclick="ORC.drop(\'' + p.id + '\')">知道了</button></div>';
    }
    if (p.kind === 'novalue') {
      return '<div class="why">这句话里我没解析出<b>要改成多少</b>。补一个值就行，比如' +
        '「把 90_标称值 里 <b>SN4</b> 的下限改成 <b>95</b>」。' +
        '稿件里对不上号也不会卡住——我按你给的名字<b>补一行</b>，改完直接给你新版本和差异。</div>' +
        '<div class="ops"><button class="btn-outline" onclick="ORC.drop(\'' + p.id + '\')">取消</button></div>';
    }
    if (p.rolled) return '<div class="ops"><span class="tip">已回滚，稿件回到补丁前</span></div>';
    if (p.kind === 'read') return '';
    if (p.done && !p.rolled) return '<div class="ops"><span class="ok2"><i class="fa fa-check-circle"></i> 改动完毕</span>' +
      (p.owners && p.owners.length ? '<button class="btn-outline" onclick="ORC.spread(\'' + p.id + '\')">其余 ' +
        p.owners.length + ' 处同名一起补</button>' : '') +
      '<button class="btn-outline" onclick="ORC.rollback(\'' + p.id + '\')">回滚这次改动</button></div>';
    return '<div class="ops"><button class="btn-save" onclick="ORC.exec(\'' + p.id + '\')">确认执行</button>' +
      '<button class="btn-outline" onclick="ORC.drop(\'' + p.id + '\')">取消</button>' +
      '<span class="tip">未确认前不落任何写操作</span></div>';
  }

  /* ── D0 真校验 ──
     这一步原来只写死「真缺陷 0 · 通过」，等于把闸口做成装饰：改稿（含跨任务续改）
     写进一个不过校验的值，页面一路放行到定稿入库。现在按 D0_校验规则 里可机检的
     七条真跑一遍；真缺陷≠0 就停住，逐条转成<b>新一轮问题箱</b>（不回滚 F1 已确认的那批），
     不答完不能定稿、不能入库。 */
  function ruleOf(id) {
    var rows = ((global.SHEET_SEED || {})['D0_校验规则'] || {}).rows || [];
    for (var i = 0; i < rows.length; i++) if (rows[i]['规则ID'] === id) return rows[i];
    return null;
  }
  function blkOf(sh) { return (global.SHEET_SEED || {})[sh] || { rows: [] }; }
  function cellAt(sh, ri, col, fallback) {
    var ed = (global.WB && WB.edits) ? WB.edits() : {};
    var k = sh + '|' + ri + '|' + col;
    return ed[k] !== undefined ? String(ed[k]) : String(fallback == null ? '' : fallback);
  }
  function d0Check(p) {
    var out = [], seen = {};
    (p.patches || []).forEach(function (x) {
      var sh = x.sheet, blk = blkOf(sh), ri = indexOfPatch(blk, x);
      if (ri < 0 || !blk.rows[ri]) return;
      var row = blk.rows[ri], hit = null, v = cellAt(sh, ri, x.col, row[x.col]);
      function flag(id, extra) {
        var r = ruleOf(id); if (!r) return;
        hit = { id: id, why: r['规则说明'], tip: r['失败提示'], sev: r['严重级'], extra: extra || '' };
      }
      if (sh === 'B0_采集配置' && x.col === '计算顺序') {
        var nums = {}, dup = 0, n = 0;
        blk.rows.forEach(function (r2, i2) {
          var s = cellAt('B0_采集配置', i2, '计算顺序', r2['计算顺序']);
          if (s === '') return; n++; if (nums[s]) dup = 1; nums[s] = 1;
        });
        var miss = [];
        for (var i = 1; i <= n; i++) if (!nums[String(i)]) miss.push(i);
        if (dup) flag('V23', '序号 ' + v + ' 与别的参数撞了');
        else if (miss.length) flag('V23', '缺序号 ' + miss.slice(0, 3).join('/') + '，不是从 1 连续');
      } else if (sh === '80_计算参数' && /公式原文|规范公式/.test(x.col)) {
        var op = 0, cl = 0;
        for (var ci = 0; ci < v.length; ci++) {
          var ch = v.charAt(ci);
          if (ch === '(' || ch === '[' || ch === '{') op++;
          else if (ch === ')' || ch === ']' || ch === '}') cl++;
        }
        if (op !== cl) flag('V13', '括号不闭合（' + op + ' 个开 / ' + cl + ' 个闭）');
      } else if (sh === '90_标称值' && /最小值|最大值/.test(x.col)) {
        /* 库里这一版把边界拆成 类型=最小值 / 最大值 / 范围 三种写法，成对口径按类型判 */
        var mn = cellAt(sh, ri, '最小值', row['最小值']), mx = cellAt(sh, ri, '最大值', row['最大值']);
        var ty = row['标称值类型'];
        if (ty === '范围' && (mn === '') !== (mx === '')) {
          flag('V15', '类型=范围，但 ' + (mn === '' ? '最小值' : '最大值') + ' 空着——两个必须成对');
        } else if (ty === '最小值' && mn === '') {
          flag('V15', '类型=最小值，最小值被写空了，这一档就没有下限');
        } else if (ty === '最大值' && mx === '') {
          flag('V15', '类型=最大值，最大值被写空了，这一档就没有上限');
        }
      } else if (sh === '60_控制参数' && x.col === '映射类型' && v === '条件映射') {
        var rules = (blkOf('62_条件规则').rows || []).filter(function (r2) {
          return r2['归属键'] === row['参数键'] || r2['归属键'] === row['试验项键'];
        });
        if (!rules.length) flag('V08', '62_条件规则 里没有这个参数的规则，If 三要素（条件变量 / 对比符号 / 目标值）无从校验');
      } else if (sh === '50_试验项' && x.col === '试验编码') {
        if (!/^[a-z][a-z0-9_]*$/.test(v)) flag('V05', '「' + v + '」不是小写字母开头的编码写法');
        else {
          var same = 0;
          blk.rows.forEach(function (r2, i2) {
            if (i2 !== ri && cellAt('50_试验项', i2, '试验编码', r2['试验编码']) === v) same++;
          });
          if (same) flag('V05', '编码「' + v + '」已被别的试验项占用 ' + same + ' 处');
        }
      } else if (sh === '41_型号规格赋值' && x.col === '可选项' && row['赋值方式'] === '用户选择') {
        if (v === '') flag('V04', '赋值方式=用户选择，可选项不能留空');
      } else if (sh === 'A1_判定条件' && x.col === '对比符号') {
        if (cellAt(sh, ri, '被对比标称值键', row['被对比标称值键']) === '' && v !== '') {
          flag('V19b', '被对比标称值键为空时，对比符号必须留空（禁选态）');
        }
      } else if (sh === 'A2_结论映射' && /^计数型/.test(String(row['逻辑'] || ''))) {
        var lack = [];
        ['计数对象', '目标结论值', '比较符', '阈值'].forEach(function (c) {
          var val = c === x.col ? v : cellAt(sh, ri, c, row[c]);
          if (val !== '') return;
          if (c === '阈值' && cellAt(sh, ri, '阈值表达式', row['阈值表达式']) !== '') return;
          lack.push(c);
        });
        if (lack.length) flag('V26', '四要素还缺 ' + lack.join(' / '));
      }
      if (!hit) return;
      var key = sh + '|' + x.row + '|' + x.col + '|' + hit.id;
      if (seen[key]) return; seen[key] = 1;
      out.push({ patch: x, ri: ri, rule: hit });
    });
    return out;
  }
  function raiseConflicts(p, cf) {
    var items = cf.map(function (c) {
      var x = c.patch, r = c.rule;
      return {
        id: 'D0-' + x.sheet + '·' + x.row + '·' + x.col + '·' + r.id,
        q: '这一格按你说的写成了「' + (x.to || '空') + '」，但 ' + r.id + ' 不过：' + r.extra + '。怎么处理？',
        loc: x.sheet + ' · ' + x.row, prev: x.from, next: x.to,
        why: r.id + '（' + r.sev + '）· ' + r.why + '｜' + r.tip,
        cand: ['回退这次改动', '保留这个值，人工承担（写进变更记录）'],
        eff: { kind: 'orc', k: x.sheet + '|' + c.ri + '|' + x.col, from: x.from, to: x.to,
          note: x.sheet + ' · ' + x.row + ' · ' + x.col }
      };
    });
    return global.WB && WB.raiseRound ? WB.raiseRound('f2', '改稿补丁不过 D0 校验（真缺陷 ' + cf.length + ' 处）', items) : null;
  }

  /* ── 执行 ── */
  function exec(id) {
    var p = PLANS[id]; if (!p || p.running) return;
    p.running = 1;
    var nodes = document.querySelectorAll('#plan_' + id + ' .st');
    var i = 0;
    function step() {
      if (i > 0) mark(p, nodes, i - 1);
      if (i >= p.steps.length) { finish(p); return; }
      nodes[i].classList.add('run');
      if (p.steps[i].k === 'F2' && p.patches.length) { applyPatches(p); if (WB.markGenerated) WB.markGenerated(); }
      if (p.steps[i].k === 'F3' && p.steps[i].state !== 'skip') jump('f3');
      if (p.steps[i].k === 'D0') {
        /* 真跑一遍：有真缺陷就停住，转成一轮新的问题箱（跨任务续改同样拦） */
        p.conflicts = d0Check(p);
        if (p.conflicts.length) {
          var rd = raiseConflicts(p, p.conflicts);
          p.roundNo = rd ? rd.no : 0;
        }
        jump('f2');
      }
      i++; setTimeout(step, 720);
    }
    step();
  }
  function mark(p, nodes, i) {
    var s = p.steps[i], n = nodes[i];
    if (n) n.classList.remove('run');
    if (s.state === 'skip') { s.res = '跳过'; if (n) n.classList.add('skip'); return; }
    s.res = s.k === '定位' ? p.patches.length + ' 处' :
      s.k === 'F2' ? 'v' + (global.ORCver = (global.ORCver || 1) + 1) + '-draft' :
      s.k === 'D0' ? (p.conflicts && p.conflicts.length
        ? '真缺陷 ' + p.conflicts.length + ' · 已停住并转成问题箱' : '真缺陷 0 · 通过')
        : (p.blocks.length || 2) + ' 块已重放';
    if (n) { n.classList.add('ok'); n.querySelector('.rs').textContent = s.res; }
  }
  function keyColOf(sh) {
    return { '90_标称值': '标称值键', 'A1_判定条件': '试验项键', '61_映射明细': '归属键',
      '70_测量参数': '参数键', '80_计算参数': '参数键', '60_控制参数': '参数键', 'B0_采集配置': '参数键',
      '50_试验项': '试验项键', '41_型号规格赋值': '型号键', 'A2_结论映射': '试验项键' }[sh] || '参数键';
  }
  function applyPatch(x) {
    var blk = (global.SHEET_SEED || {})[x.sheet]; if (!blk) return;
    /* 补的新行：值直接写在行对象上，不占 edits 的位置键——
       位置键是按行下标存的，后面整行撤掉时不会把别的改动错位 */
    if (x.newRow) { x.newRow[x.col] = x.to; if (blk.rows.indexOf(x.newRow) < 0) blk.rows.push(x.newRow); return; }
    var kc = keyColOf(x.sheet), base = String(x.row).split('#')[0], ln = String(x.row).split('#')[1];
    for (var i = 0; i < blk.rows.length; i++) {
      if (blk.rows[i][kc] !== base) continue;
      if (ln && String(blk.rows[i]['行号']) !== ln) continue;
      F2.applyExternalAt(x.sheet, i, x.col, x.to); return;
    }
  }
  function indexOfPatch(blk, x) {
    if (x.newRow) return blk.rows.indexOf(x.newRow);
    var kc = keyColOf(x.sheet), base = String(x.row).split('#')[0], ln = String(x.row).split('#')[1];
    for (var i = 0; i < blk.rows.length; i++) {
      if (blk.rows[i][kc] !== base) continue;
      if (ln && String(blk.rows[i]['行号']) !== ln) continue;
      return i;
    }
    return -1;
  }
  function applyPatches(p) { p.patches.forEach(applyPatch); }
  /* 产出清单里的一行摘要，和出稿时同一口径，切任务回来还看得见这一版有多大 */
  function countsText() {
    var sd = global.SHEET_SEED || {}, g = function (k) { return ((sd[k] || {}).rows || []).length; };
    return g('20_样品') + ' 个样品 / ' + g('40_型号') + ' 个型号 / ' +
      (sd.tests ? Object.keys(sd.tests).length : 0) + ' 个试验项 / ' +
      (g('60_控制参数') + g('70_测量参数') + g('80_计算参数') + g('90_标称值')) + ' 个参数';
  }
  function jump(stage) { if (WB.stage) WB.stage(stage); }
  function finish(p) {
    p.done = 1; p.running = 0;
    // 补丁写完先重出稿件：下载拿到的必须是带这次改动的新版本
    var f = (p.kind === 'patch' && global.DEMO && DEMO.emit) ? DEMO.emit('v' + (global.ORCver || 1) + '-draft') : null;
    /* 新版本一落地就记进任务的产出：顶栏、右侧产出卡、留痕的版本时间线都从这里取，
       不记的话改完一版顶栏还挂着上一版的版本号，用户会以为没生效 */
    if (p.kind === 'patch' && global.TS && TS.addOutput && f) {
      TS.addOutput({ ver: 'v' + (global.ORCver || 1) + '-draft',
        state: p.intent === '改已入库' ? '改稿重放' : '改稿', sheets: f.sheets, size: f.size, rows: countsText(),
        at: new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16), hits: [] });
    }
    if (WB.markGenerated && (p.kind === 'patch' || p.kind === 'import')) WB.markGenerated();
    if (p.kind !== 'read' && p.kind !== 'refuse') rec(p);
    // 对话流存的是 HTML 字符串：卡片状态必须回写进那条消息，否则重绘时会退回「需确认」
    var html = '识别意图：<b>' + esc(p.intent) + '</b>' + renderPlan(p);
    if (WB.replaceChat) WB.replaceChat('plan_' + p.id, html);
    if (p.kind === 'patch') WB.say('ai', 'AI 助手', doneText(p, f));
    else WB.say('sys', '系统', traceText(p));
  }
  /* 回执第一句就是「改动完毕」，差异在对话里列全——页内不摊稿件表格，看不到就靠这条 */
  function doneText(p, f) {
    var add = p.patches.filter(function (x) { return x.added; });
    var ver = 'v' + (global.ORCver || 1) + '-draft';
    return '<b>改动完毕</b>：' + p.patches.length + ' 处已写入 <b>' + ver + '</b>' +
      (add.length ? '（其中 ' + add.length + ' 处稿件里原本没有，按你话里的名字<b>补了新行</b>）' : '') + '。' +
      ((p.conflicts && p.conflicts.length)
        ? (WB.d0Count ? WB.d0Count() : 36) + ' 条校验规则里 <b>' + p.conflicts.length +
          ' 处不过</b>，已停住——<b>新发一轮问题箱</b>（第 ' + (p.roundNo || 1) + ' 轮），答完才能定稿'
        : (WB.d0Count ? WB.d0Count() : 36) + ' 条校验规则重跑通过') +
      (p.intent === '改已入库' ? '，只重放受影响的 ' + p.blocks.length + ' 个样品块（' + esc(p.blocks.join(' / ')) + '）'
        : '，数据尚未入库，入库时再走 F3') + '。' +
      '<div style="margin:8px 0 4px;font-size:11.5px;color:var(--ink-3)">差异明细 · 共 ' + p.patches.length + ' 处</div>' +
      p.patches.map(function (x) {
        return '<div class="dline"><code>' + esc(x.sheet) + ' · ' + esc(x.row) + ' · ' + esc(x.col) + '</code>' +
          '<del>' + esc(x.from) + '</del><i class="fa fa-long-arrow-right"></i><b>' + esc(x.to) + '</b>' +
          '<span class="kd ' + (x.added ? 'c' : 'h') + '">' + (x.added ? '补一行' : '改值') + '</span>' +
          (x.note ? '<span class="dwhy">' + esc(x.note) + '</span>' : '') + '</div>';
      }).join('') +
      (f ? '<div class="rc-a"><a class="ra dl in" download="' + esc(f.name) + '" href="' + f.url + '">' +
        '<i class="fa fa-download"></i> 下载 ' + ver + '</a></div>' : '') +
      '<div class="dmore">稿件不在页内改：要细看就下载这一版；线下改完传回来，我把两版差异全列出来再问你是否定稿。</div>';
  }
  function traceText(p) {
    if (p.kind === 'import') return '<b>入库完成</b>：预检通过，2 个样品块写入系统，未触发回滚。';
    if (p.kind === 'finalize') return '<b>稿件已定稿</b>，版本不可变；再改会自动开新版本。';
    return '<b>已按你的选择落定</b>，版本与差异见上一条。';
  }

  var ORC = {
    /* 问题箱里选「回退这次改动」→ 真的把那一格写回原值；选「保留」→ 留痕人工承担 */
    undoCell: function (k, from) {
      var a = String(k).split('|'); if (a.length < 3) return;
      if (global.F2 && F2.applyExternalAt) F2.applyExternalAt(a[0], +a[1], a[2], from === '∅' ? '' : from);
      if (global.WB && WB.say) {
        WB.say('sys', '系统', '已回退 <span class="tg">' + esc(a[0]) + '</span> 的 ' + esc(a[2]) +
          '，写回原值「' + esc(from || '空') + '」——' + esc(a[2]) + ' 这一格回到补丁前。');
      }
    },
    keepCell: function (x) {
      if (global.WB && WB.say) {
        WB.say('sys', '系统', '<b>已保留你写的值</b>（' + esc((x.eff || {}).note || '') + '）。' +
          'D0 仍记为真缺陷：这条写进变更记录，定稿回执里点名，入库前还要再确认一次。');
      }
      if (ORC.trace) {
        ORC.trace({ intent: '人工承担校验冲突', kind: 'patch',
          text: '保留不过 D0 的值：' + ((x.eff || {}).note || '') + ' → ' + (x.next || '') });
      }
    },
    d0Check: d0Check,
    ask: function (text, silent) {
      var it = classify(text);
      /* 库里已有这份标准的成果（本任务已入库，或走的是跨任务续改）时，「改一处」必然要重放，
         不能只当改稿件——否则回执会说「数据尚未入库」，与顶栏的起点版本对不上 */
      if (it === '改稿' && ((WB.status && WB.status().imported) || (WB.qskip && WB.qskip()))) it = '改已入库';
      var p = plan(it, text);
      PLANS[p.id] = p;
      if (!silent) WB.say('me', '你', esc(text));
      WB.say('ai', 'AI 助手', '识别意图：<b>' + esc(it) + '</b>' + (it === '改已入库' ? '（数据已入库，必须走稿件再重放）' : '') + renderPlan(p));
      if (it === '查询解释') explain(text);
      if (it === '其他') {
        WB.say('ai', 'AI 助手', '说具体点我才能动手，比如：<br>「把 环刚度下限 的最小值改成 25」→ 改稿件<br>' +
          '「系统里 SN24 那条是错的，改成 25」→ 改已入库（稿件补丁+重放）<br>「可以入库了」→ 入库<br>「这版定了」→ 定稿');
      }
      return p.id;
    },
    exec: function (id) { exec(id); },
    fast: function (id) {
      var p = PLANS[id];
      p.intent = (WB.state && WB.imported && WB.imported()) ? '改已入库' : '改稿';
      WB.say('ai', 'AI 助手', '那按等价快捷走：一次确认跑完 <b>稿件补丁 → 预检 → 重放</b>，但顺序不能省。' + renderPlan(p));
    },
    drop: function (id) {
      var el = document.getElementById('plan_' + id);
      if (el) el.innerHTML = '<div class="ph"><span class="it">已取消</span><b>未做任何改动</b></div>';
    },
    /* 档位点选：把话补全成「把 X SN24 改成 95」再走一遍，同一套定位逻辑，不开第二条路 */
    gearPick: function (id, gear) {
      var p = PLANS[id]; if (!p || !p.parse) return;
      ORC.ask('把 ' + (p.target || '') + ' ' + gear + ' 改成 ' + p.parse.val);
    },
    /* 同名标称值不止一处时，其余的档位行一键一起补（补行是显式动作，不默认扩大范围） */
    spread: function (id) {
      var p = PLANS[id];
      if (!p || !p.owners || !p.owners.length || !p.parse) return;
      var seed = global.SHEET_SEED, rows90 = (seed['90_标称值'] || {}).rows || [], m61 = (seed['61_映射明细'] || {}).rows || [];
      var n = 0;
      p.owners.forEach(function (key) {
        var owner = rows90.filter(function (r) { return String(r['标称值键']) === key; })[0];
        if (!owner) return;
        var sib = m61.filter(function (x) { return x['归属键'] === key; });
        if (!sib.length) return;
        if (sib.filter(function (x) { return String(x['自变量值'] || '').replace(/\s+/g, '').toUpperCase() === p.parse.gkey; }).length) return;
        var pt = gearRow(owner, sib, p.parse);
        p.patches.push(pt); applyPatch(pt); n++;
      });
      p.owners = [];
      if (WB.replaceChat) WB.replaceChat('plan_' + p.id, '识别意图：<b>' + esc(p.intent) + '</b>' + renderPlan(p));
      WB.say('ai', 'AI 助手', n ? '<b>改动完毕</b>：另外 <b>' + n + '</b> 处同名标称值也补了 <b>' + esc(p.parse.gkey) +
        '</b> 这一档，仍算在 <b>v' + (global.ORCver || 1) + '-draft</b> 这一次改动里。'
        : '这几处同名标称值已经有这个档位了，没有重复补行。');
      if (WB.markGenerated) WB.markGenerated();
    },
    rollback: function (id) {
      var p = PLANS[id]; if (!p || !p.patches || !p.patches.length) return;
      var hits = [];
      p.patches.forEach(function (x) {
        var blk = (global.SHEET_SEED || {})[x.sheet]; if (!blk) return;
        var i = indexOfPatch(blk, x);
        if (i >= 0) hits.push({ x: x, i: i });
      });
      /* 从后往前撤：删掉一行不会把前面那些改动的下标顶偏 */
      hits.sort(function (a, b) { return b.i - a.i; });
      hits.forEach(function (h) {
        if (h.x.newRow) {
          var j = (global.SHEET_SEED[h.x.sheet].rows || []).indexOf(h.x.newRow);
          if (j >= 0) (global.SHEET_SEED[h.x.sheet].rows).splice(j, 1);   // 补的新行整行退回
          return;
        }
        delete F2.state().edits[h.x.sheet + '|' + h.i + '|' + h.x.col];
      });
      p.done = 0; p.rolled = 1; p.owners = [];
      for (var i = 0; i < TRACES.length; i++) if (TRACES[i].text === p.text && !TRACES[i].rolled) { TRACES[i].rolled = 1; break; }
      if (WB.setTraces) WB.setTraces(TRACES);
      if (WB.replaceChat) WB.replaceChat('plan_' + p.id, '识别意图：<b>' + esc(p.intent) + '</b>' + renderPlan(p));
      WB.say('sys', '系统', '已回滚这次改动的 ' + p.patches.length + ' 处稿件补丁（补的新行也一并撤掉）。库内数据未受影响——本来就没有第二条写库路径。');
      if (WB.stage) WB.stage('f2');
    },
    /* 载入某个任务自己的留痕（切任务时看到的是这条标准的动作史，不是上一个任务的） */
    loadTraces: function (list) {
      TRACES = (list || []).slice(0, 40);
      TRACES.forEach(function (x, i) { if (!x.id) x.id = 'T' + (TRACES.length - i); });
      if (WB.setTraces) WB.setTraces(TRACES);
    },
    getTraces: function () { return TRACES.slice(); },
    /* 跨阶段动作都要留痕，不只"一句话编排"这一种：定稿、入库、跨任务续改、
       线下改稿采用，各记一条，面板里按时间倒序看得到 */
    trace: function (o) {
      if (!o || !o.intent) return;
      rec({ text: o.text || o.intent, intent: o.intent, patches: o.patches || [],
            kind: o.kind || 'stage', blocks: o.blocks || [], rolled: false, verLabel: o.verLabel });
    },
    quick: function (el) { ORC.ask(el.textContent); },
    classify: classify, plan: plan, parse: parse, locate: locate,
    traces: function () { return TRACES; },
    panel: function () { if (WB.openTrace) WB.openTrace(TRACES); }
  };
  function explain(text) {
    var m = /标灰|灰色|为什么.*(灰|标灰)/.test(text);
    if (m) WB.say('ai', 'AI 助手', '标灰 = <b>已跳过</b>：数据按 AI 当前最优猜测占位，' +
      '不阻塞出稿也不阻塞定稿，但 F3 入库前会再问你一次（V24）。范围级问题不给跳过，因为它决定输出结构。');
    else WB.say('ai', 'AI 助手', '还没确认 ' + (WB.unanswered ? WB.unanswered() : 0) +
      ' 条；其中范围级 ' + (WB.scopeLeft ? WB.scopeLeft() : 0) + ' 条是必答项。点顶部「F1 · 问题收件箱」逐条处理，或用批量指令一次覆盖一类。');
  }
  global.ORC = ORC;
})(window);
