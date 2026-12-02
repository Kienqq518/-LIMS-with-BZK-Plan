/**
 * 标准成果库：三层结构（元数据 / 文件本体 / 拆解成果）的管理界面
 * 依据 docs/standard-file-library-design-v0.1.md 第四节。
 * 数据 = DS 实壁类塑料电缆导管稿件 51_试验依据 抽出的真实标准清单。
 */
(function (global) {
  'use strict';
  var esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };
  /* 三块：总标准（不拆解）· 子标准（要拆解）· 方法标准（供方法出处）。
     每一块的文件清单与详情 tab 都不一样：把不拆解的总则也塞进「拆解成果」，
     等于暗示用户做一件不会发生的事。 */
  var TYPES = [
    { k: '总标准', cls: 'g', one: '集合型 · 不拆解',
      tabs: ['元数据', '文件本体', '覆盖范围', '引用与复用', '变更记录'],
      why: '总则 / 通用规范只建分类节点、给试验方法与判定口径的出处，不直接产出稿件与样品数据。' +
        '所以这块没有「拆解成果」，换成「覆盖范围」：看它罩住了哪几份子标准。' },
    { k: '子标准', cls: 'z', one: '要拆解 · 出稿件',
      tabs: ['元数据', '文件本体', '拆解成果', '引用与复用', '变更记录'],
      why: '产品标准 / 详细规范才是拆解的对象：AI 拆成 23 张 sheet 的稿件，问题箱确认完才出初稿，定稿后落进样品数据。' +
        '拆解成果与范围级问答是复利来源，工作台每次生成 / 定稿 / 入库都回写这里。' },
    { k: '方法标准', cls: 'f', one: '不拆解 · 供方法出处',
      tabs: ['元数据', '文件本体', '试验方法明细', '引用与复用', '变更记录'],
      why: '试验方法标准不产结构，它被稿件的 51_试验依据 与 70_测量参数 引用：' +
        '试验步骤、设备、测量参数与修约口径的出处都在这里，所以这块的中间 tab 是「试验方法明细」。' }
  ];
  var ST = { list: [], q: '', fs: '全部', ft: '全部', sel: 0, type: '子标准', tab: '元数据' };
  var RENDER = {};   // tab 名 → 渲染函数，按类型给的 tab 列表取，不再按数组下标
  function typeOf(x) {
    for (var i = 0; i < TYPES.length; i++) if (TYPES[i].k === (x && x.role)) return TYPES[i];
    return TYPES[1];
  }
  function tabsOf(x) { return typeOf(x).tabs; }
  function typeDef(k) {
    for (var i = 0; i < TYPES.length; i++) if (TYPES[i].k === k) return TYPES[i];
    return TYPES[1];
  }
  function normCode(c) { return String(c || '').replace(/\s+/g, '').replace(/[—–-]/g, ''); }
  /* 族：DL/T 802.1 与 DL/T 802.3 同族 = 同一套技术条件的不同部分 */
  function famKey(c) {
    var m = String(c || '').replace(/[—–]/g, '-').match(/^([A-Z]+\/?[A-Z]*)[\s-]*([0-9]+)(\.[0-9]+)?/);
    return m ? m[1].replace(/\/T/, '/T') + ' ' + m[2] : '';
  }
  function childrenOf(x) {
    var f = famKey(x.code); if (!f) return [];
    return L().filter(function (y) { return y.code !== x.code && famKey(y.code) === f; });
  }
  /* 方法标准的真实落点：稿件 51_试验依据 里引用了它的试验项 */
  function methodRows(x) {
    var dep = (global.SHEET_SEED || {})['51_试验依据']; if (!dep || !dep.rows) return [];
    var k = normCode(x.code);
    return dep.rows.filter(function (r) { return normCode(r['标准文件编号']) === k; });
  }
  /* 引用条款：51 的「章节」列有的行是空的，出处写在「标准文件名称」里，按同一口径取 */
  function clauseOf(r) {
    var c = String(r['章节'] || '').trim();
    if (c) return c;
    var t = String(r['标准文件名称'] || '').replace(/\s+/g, ' ').trim();
    var m = t.match(/第[0-9.]+[章节条款][^（(]*/);
    if (m) return m[0].trim().slice(0, 22);
    return t ? (t.length > 24 ? t.slice(0, 24) + '…' : t) : '—';
  }
  function testRow(key) {
    var rows = ((global.SHEET_SEED || {})['50_试验项'] || {}).rows || [];
    for (var i = 0; i < rows.length; i++) if (rows[i]['试验项键'] === key) return rows[i];
    return null;
  }
  function L() { return global.STDLib ? STDLib.all() : (global.STD_SEED || []); }

  function hash(code) {
    var h = 0, s = 'std:' + code;
    for (var i = 0; i < s.length; i++) h = (h * 131 + s.charCodeAt(i)) >>> 0;
    return h.toString(16).slice(0, 8) + (h % 97).toString(16).padStart(2, '0');
  }
  function norm(code) {   // 规范化：全角破折号→半角，机构前缀补空格
    return String(code).replace(/[—–]/g, '-').replace(/／/g, '/')
      .replace(/^([A-Z]{2,4})\s*\/\s*([A-Z])/, '$1/$2').replace(/([A-Z/]{2,6})(\d)/, '$1 $2');
  }

  function inType(k) { return ST.list.filter(function (y) { return y.role === k; }); }
  function firstIdx() {
    var f = filtered();
    if (f.length) return ST.list.indexOf(f[0]);
    var g = inType(ST.type);
    if (g.length) return ST.list.indexOf(g[0]);
    return ST.sel;
  }
  function filtered() {
    return ST.list.filter(function (x) {
      if (x.role !== ST.type) return false;
      if (ST.fs !== '全部' && x.status !== ST.fs) return false;
      if (ST.type === '子标准') {
        if (ST.ft === '已拆解' && !isDerived(x)) return false;
        if (ST.ft === '未拆解' && isDerived(x)) return false;
      } else {
        if (ST.ft === '有引用' && !x.refs) return false;
        if (ST.ft === '无引用' && x.refs) return false;
      }
      if (ST.q) {
        var q = ST.q.toLowerCase();
        if (x.disp.toLowerCase().indexOf(q) < 0 && x.title.toLowerCase().indexOf(q) < 0) return false;
      }
      return true;
    });
  }

  function isDerived(x) { return x.versions ? x.versions.length > 0 : !!x.derived; }
  function curVer(x) { return x.versions && x.versions.length ? x.versions[0] : null; }
  /* 第二道筛选跟着块走：子标准问「拆没拆」，另两类问「有没有被引用」 */
  function renderFilt() {
    var el = document.getElementById('slFt'); if (!el) return;
    var opts = ST.type === '子标准' ? ['全部', '已拆解', '未拆解'] : ['全部', '有引用', '无引用'];
    if (opts.indexOf(ST.ft) < 0) ST.ft = '全部';
    el.innerHTML = opts.map(function (o) {
      return '<option' + (o === ST.ft ? ' selected' : '') + '>' + o + '</option>';
    }).join('');
  }
  function badge(x) {
    if (ST.type === '子标准') {
      return '<span class="dv' + (x.recent ? ' hot' : '') + '">' +
        (isDerived(x) ? '已拆解 ' + (curVer(x) || {}).v : '未拆解') + '</span>';
    }
    if (ST.type === '总标准') {
      var kids = childrenOf(x), done = kids.filter(isDerived).length;
      return '<span class="dv">罩住 ' + kids.length + ' 份子标准</span>' +
        (done ? '<span class="dv hot">' + done + ' 份已拆解</span>' : '');
    }
    var ks = {}, n = 0;
    methodRows(x).forEach(function (r) { if (!ks[r['试验项键']]) { ks[r['试验项键']] = 1; n++; } });
    return '<span class="dv' + (n ? ' hot' : '') + '">' +
      (n ? '被 ' + n + ' 个试验项引用' : '稿件里暂无引用') + '</span>';
  }
  function renderList() {
    var t = typeDef(ST.type), f = filtered(), all = inType(ST.type);
    document.getElementById('slTypes').innerHTML = TYPES.map(function (x) {
      return '<button class="' + (x.k === ST.type ? 'on ' : '') + 'rl-' + x.cls +
        '" onclick="SL.type(\'' + x.k + '\')"><b>' + x.k + '</b>' +
        '<small>' + x.one + '</small><i>' + inType(x.k).length + '</i></button>';
    }).join('');
    renderFilt();
    document.getElementById('slBlock').innerHTML =
      '<div class="sl-why"><b>' + esc(t.k) + '</b>' + esc(t.why) + '</div>';
    document.getElementById('slCount').innerHTML =
      '本块 <b>' + all.length + '</b> 份 · 筛选出 <b>' + f.length + '</b> 份 · 全库 <b>' + ST.list.length +
      '</b> 份（总标准 ' + inType('总标准').length + ' / 子标准 ' + inType('子标准').length +
      ' / 方法标准 ' + inType('方法标准').length + '）' +
      (ST.type === '子标准' ? ' · 已拆解 <b class="ok">' + all.filter(isDerived).length + '</b> 份' : '');
    document.getElementById('slList').innerHTML = f.map(function (x) {
      var real = ST.list.indexOf(x);
      return '<div class="sl-i' + (real === ST.sel ? ' on' : '') + '" onclick="SL.sel(' + real + ')">' +
        '<div class="c">' + esc(x.disp) + '</div><div class="t">' + esc(x.title) + '</div>' +
        '<div class="m"><span class="st">' + esc(x.status) + '</span>' + badge(x) +
        '<span class="rf">' + x.refs + ' 引用</span></div></div>';
    }).join('') ||
      '<div class="sl-e">这一块里还没有命中的标准。<br>换个关键词，或点右上「上传标准文件」新增一份——' +
      '正文识别出编号与名称后，会按层级角色归到对应那一块。</div>';
  }

  /* ── 详情 ── */
  /* tab 组按类型给：总标准没有「拆解成果」，方法标准换成「试验方法明细」 */
  function renderDetail() {
    var x = ST.list[ST.sel]; if (!x) return;
    var tabs = tabsOf(x);
    if (tabs.indexOf(ST.tab) < 0) ST.tab = tabs[0];
    document.getElementById('slTabs').innerHTML = tabs.map(function (t) {
      var n = t === '拆解成果' && isDerived(x) ? '有成果'
        : t === '覆盖范围' && childrenOf(x).length ? childrenOf(x).length + ' 份'
        : t === '试验方法明细' && methodRows(x).length ? methodRows(x).length + ' 处' : '';
      return '<span class="' + (t === ST.tab ? 'on' : '') + '" onclick="SL.tab(\'' + t + '\')">' + t +
        (n ? '<small>' + n + '</small>' : '') + '</span>';
    }).join('');
    var el = document.getElementById('slBody'), fn = RENDER[ST.tab] || RENDER['元数据'];
    el.innerHTML = fn(x);
    el.scrollTop = 0;
  }
  function kv(k, v, note) {
    return '<div class="kv"><span>' + k + '</span><b>' + v + '</b>' + (note ? '<i>' + note + '</i>' : '') + '</div>';
  }
  function meta(x) {
    return '<div class="sec"><h5>身份键（从正文识别，不用文件名，不用正则猜文件名）</h5>' +
      kv('规范化编号', '<code>' + esc(norm(x.code)) + '</code>') +
      kv('机构前缀 / 序号 / 年号', '<code>' + esc(x.prefix) + '</code> / <code>' +
        esc((x.code.match(/[\d.]+/) || [''])[0]) + '</code> / <code>' + esc(x.year || '—') + '</code>') +
      kv('标准名称', esc(x.title)) +
      kv('层级角色', esc(x.role), x.role === '总标准' ? '集合型：只建分类节点，不直接产数据' : '') +
      kv('状态', esc(x.status)) +
      kv('稿件覆盖', isDerived(x) ? esc((curVer(x).cover || '')) : '<span class="mut">—</span>') + '</div>' +
      '<div class="sec"><h5>代替关系</h5><div class="tl">' +
      (isDerived(x) ? '<div class="ti cur"><b>' + esc(x.disp) + '</b><span>现行 · 本库已存档并拆解</span></div>' +
        '<div class="ti"><b>' + esc(x.disp.replace(/\d{4}$/, '—')) + '旧版</b><span>被代替 · 废止标准仍可选作检测依据（样品按旧标准生产时）</span></div>'
        : '<div class="ti cur"><b>' + esc(x.disp) + '</b><span>现行</span></div>' +
          '<div class="ti warn"><b>代替关系未确认</b><span>正文未写明，且未经官方目录核对 ⇒ 留空不猜。' +
          '需要时点「去核对」，确认后写入元数据并留痕。</span></div>') +
      '</div><button class="btn-outline" onclick="SL.toast(\'已生成元数据核对任务，指派给实施侧（原型演示）\')">去核对代替关系</button></div>' +
      '<div class="sec"><h5>被引用条款</h5><div class="cls">' +
      (x.clauses.length ? x.clauses.map(function (c) { return '<code>' + esc(c) + '</code>'; }).join('') : '<span class="mut">稿件未记录条款号</span>') +
      '</span></div></div>';
  }
  function blob(x) {
    var b = x.blob || {};
    return '<div class="sec"><h5>本环境可见的文件本体</h5>' +
      kv('文件名', '<code>' + esc(b.file || x.disp) + '</code>') +
      kv('内容 hash', '<code>' + esc(b.hash || hash(x.code)) + '…</code>', 'hash 相同直接判定同一份，跳过正文识别') +
      kv('页数 / 文本层质量', x.pages + ' 页 · <b class="' + (x.textQuality > 0.9 ? 'ok' : 'warn') + '">' +
        Math.round((x.textQuality || 0) * 100) + '%</b>', x.textQuality > 0.9 ? '可直接解析' : '扫描件置信度低，值降级为未验证') +
      kv('上传人 / 时间', esc(b.owner || '—') + ' · ' + esc(b.at || '—')) + '</div>' +
      '<div class="sec warnbox"><h5><i class="fa fa-lock"></i> 共享边界</h5>' +
      '<div class="r">元数据与拆解成果在<b>本环境内共享</b>；<b>文件本体按环境隔离</b>——' +
        '别的环境命中这份标准时看到的是：</div>' +
      '<div class="quote">库里已有 ' + esc(x.disp) + '（' +
      (isDerived(x) ? '元数据 + 本环境已有拆解成果 ' + esc((curVer(x) || {}).v) : '只有元数据——拆解成果由本环境自己攒') +
      '）。要复用先确认是同一份内容：hash 不一致就按自己的文件重拆，不套别人的成果。</div>' +
      '<div class="r">去重收益的大头来自元数据 + 本环境已有的拆解成果，不是那几 MB PDF；' +
        '成果不跨环境复用，看原文的合规风险也就没有发生。</div></div>';
  }
  function derived(x) {
    if (!isDerived(x)) {
      return '<div class="sec"><h5>拆解成果</h5><div class="empty">' +
        '这份标准还没被拆解过。<br>它是<b>' + esc(x.role) + '</b>，通常不单独产生样品数据任务——' +
        '它作为试验项的「试验依据」挂在产品标准的试验项上。<br><br>' +
        '<button class="btn-save" data-msg="已发起拆解任务：会先做正文识别与任务发现，再逐 sheet 生成" onclick="SL.act(this)">发起拆解</button></div></div>';
    }
    var v = curVer(x), st = v.state === 'final' ? '定稿不可变' : (v.state === 'draft' ? 'AI 初稿，待复核' : v.state);
    var art = String(x.disp || '').replace(/ /g, '_') + '_' + v.v;
    var ct = (global.STDLib && STDLib.contract) ? STDLib.contract() : { sheets: 23, ver: 'v0.3' };
    var pkg = ct.sheets + ' 张 sheet · 契约 ' + ct.ver;
    return '<div class="sec"><h5>拆解成果 <span class="v">' + esc(v.v) + '</span>' +
      '<span class="lock"><i class="fa fa-lock"></i> ' + esc(st) + '</span>' +
      (x.recent === 'final' || x.recent === 'import' ? '<span class="live"><i class="fa fa-bolt"></i> 本次会话刚更新</span>' : '') + '</h5>' +
      kv('稿件', '<code>' + esc(art) + '.xlsx</code> · ' + pkg) +
      kv('覆盖', esc(v.cover || x.cover || '—')) +
      kv('操作人 / 时间', esc(v.by || '—') + ' · ' + esc(v.at || '—')) +
      kv('预检', esc(v.precheck || '—') + (v.open ? ' · 待定项 ' + esc(v.open) + ' 条' : '')) + '</div>' +
      '<div class="sec"><h5>校稿时问答过的范围级问题（下次直接跳过）<span class="n">' + ((x.scopeQA || []).length) + ' 条</span></h5>' +
      ((x.scopeQA || []).length ? '<div class="qa">' + x.scopeQA.map(function (q) {
        return '<div><b>' + esc(q.q) + '</b><span>答：' + esc(q.a) + '</span></div>';
      }).join('') + '</div>' : '<div class="mut">还没有沉淀的范围级问答。第一次拆解时问过的问题会存到这里，' +
        '下次拆同一份标准就不用再问一遍——这是复利最直观的一块。</div>') + '</div>' +
      '<div class="sec"><h5>版本</h5><div class="vers">' + x.versions.map(function (v2, i) {
        return '<div class="vr' + (i === 0 ? ' cur' : '') + '"><i class="fa fa-circle-dot"></i><span>' +
          esc(v2.v) + ' · ' + esc(v2.state) + ' · ' + esc(v2.by) + ' · ' + esc(v2.at) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="acts">' +
      '<button class="btn-save" data-msg="已以此成果发起新任务：复用拆解成果，只重算你们实验室的量程与能力裁剪" onclick="SL.act(this)">以此拆解新任务</button>' +
      '<button class="btn-outline" data-msg="打开两个稿件版本的差异对比（原型演示）" onclick="SL.act(this)">对比版本</button>' +
      '<button class="btn-outline" data-msg="下载该版本稿件（' + pkg + '）" onclick="SL.act(this)">下载稿件</button></div></div>';
  }
  function reuse(x) {
    var rs = (x.reuse || []).map(function (r) {
      return '<tr><td>' + esc(r.tenant) + '</td><td>' + esc(r.deploy) + '</td><td>' + esc(r.ver) +
        '</td><td>' + esc(r.at) + '</td><td>' + esc(r.how) + '</td></tr>';
    });
    if (!rs.length) rs = ['<tr><td colspan="5" class="mut">还没有环境记录引用过这份标准</td></tr>'];
    var hits = Math.max(0, (x.reuse || []).length - 1), head = '';
    /* 三类标准复用的不是同一层东西，不写清楚就会让人拿总则的空白去找不存在的稿件 */
    if (x.role === '方法标准') {
      var mr = methodRows(x), ks = {};
      mr.forEach(function (r) { ks[r['试验项键']] = 1; });
      head = '<div class="sec"><h5>先说清楚：方法标准复用的是哪一层</h5><div class="r">' +
        '它不复用稿件结构，复用的是<b>试验项的方法口径</b>——同一份方法被多少个试验项引用，' +
        '就少做多少次人工核对与升版重跑。当前稿件里 <b>' + mr.length + '</b> 行、<b>' +
        Object.keys(ks).length + '</b> 个试验项引用它（明细见「试验方法明细」）。</div></div>';
    } else if (x.role === '总标准') {
      var kids = childrenOf(x), done = kids.filter(isDerived);
      head = '<div class="sec"><h5>先说清楚：总则复用的是哪一层</h5><div class="r">' +
        '总则复用的是<b>族</b>：同族子标准已经拆过 <b>' + done.length + ' / ' + kids.length + '</b> 份。' +
        '同一环境里再拿这一族的分标准来时，分类节点、试验方法出处与判定口径直接沿用，只重算他们自己的量程与能力裁剪。</div></div>';
    }
    return head + '<div class="sec"><h5>引用与复用</h5>' +
      '<table class="sl-tbl"><tr><th>环境</th><th>部署</th><th>引用成果版本</th><th>时间</th><th>方式</th></tr>' +
      rs.join('') + '</table></div>' +
      '<div class="sec"><h5>复利指标</h5>' +
      kv('标准族复用命中次数', '<b class="' + (hits ? 'ok' : '') + '">' + hits + '</b>', '这个产品能不能形成复利的唯一指标') +
      kv('第二次起拆解节省', hits ? '约 85%（跳过 OCR 与结构拆解，只做能力裁剪）' : '—（首次拆解）') +
      kv('沉淀的范围级问答', '<b>' + (x.scopeQA || []).length + '</b> 条' +
        (x.role === '子标准' ? '，下次拆同一份标准直接跳过' : '（问答挂在被拆解的子标准上，见同族子标准）')) + '</div>';
  }
  function changelog(x) {
    var items = (x.log || []).map(function (l) {
      return '<div class="lg"><code>' + esc(l.at) + '</code><b>' + esc(l.who) + '</b><span>' + esc(l.what) + '</span></div>';
    }).join('');
    return '<div class="sec"><h5>变更记录</h5><div class="log">' + items + '</div></div>' +
      '<div class="sec"><h5>治理规则</h5><div class="r">' +
      '① 定稿成果不可变，改动 = 新版本；引用方显示所引用的具体版本号。<br>' +
      '② 编号与年号来自正文识别，人工改动会留痕并触发重新比对。<br>' +
      '③ 同一份标准在不同环境里内容 hash 不同（删减版/翻译版）⇒ 不合并文件本体、不跨环境套成果，' +
      '复用时提示逐条对比。<br>' +
      '④ 废止标准不限制被选作检测依据，只在选中时给非阻断提示并记录确认人。<br>' +
      '⑤ 工作台每次生成 / 定稿 / 入库都回写本页，两边读写同一份数据，不存在只存在工作台的私有状态。</div></div>';
  }

  /* 总标准：不拆解，看它罩住哪几份子标准、条款被引在哪 */
  function scope(x) {
    var kids = childrenOf(x), done = kids.filter(isDerived);
    return '<div class="sec"><h5>覆盖的子标准 <span class="v">' + kids.length + ' 份</span>' +
      (done.length ? '<span class="live"><i class="fa fa-bolt"></i> ' + done.length + ' 份已拆解</span>' : '') + '</h5>' +
      '<div class="r">总则自己不产数据：它规定<b>怎么分类、试验方法引哪份、判定口径按谁</b>。' +
      '真正被拆解、落进样品数据的是它罩住的子标准——所以这一栏给的是覆盖关系，不是拆解成果。</div>' +
      (kids.length ? '<table class="sl-tbl"><tr><th>同族子标准</th><th>名称</th><th>状态</th><th>拆解成果</th></tr>' +
        kids.map(function (y) {
          var v = curVer(y);
          return '<tr><td><code>' + esc(y.disp) + '</code></td><td>' + esc(y.title) + '</td><td>' + esc(y.status) +
            '</td><td>' + (isDerived(y) ? '<b class="ok">' + esc(v.v) + ' · ' + esc(String(v.cover || '').slice(0, 30)) + '</b>'
              : '<span class="mut">未拆解</span>') + '</td></tr>';
        }).join('') + '</table>'
        : '<div class="mut">库里还没有与它同族（<code>' + esc(famKey(x.code) || '—') + '</code>）的子标准。' +
          '上传分标准正文后，族号一致就自动挂到这里。</div>') +
      '<div class="acts">' +
      '<button class="btn-save" data-msg="已按总则的试验方法口径发起子标准拆解任务（原型演示）" onclick="SL.act(this)">按总则发起子标准拆解</button>' +
      '<button class="btn-outline" data-msg="对比总则与子标准的条款差异（原型演示）" onclick="SL.act(this)">条款差异对比</button></div></div>' +
      '<div class="sec"><h5>被引用的条款 <span class="n">' + (x.clauses || []).length + ' 处</span></h5>' +
      ((x.clauses || []).length ? '<div class="cls">' + x.clauses.map(function (c) {
        return '<code>' + esc(c) + '</code>';
      }).join('') + '</div>' : '<span class="mut">稿件未记录条款号</span>') +
      '<div class="r" style="margin-top:8px">条款号来自稿件 <code>51_试验依据</code>：' +
      '试验项在子标准里定了做什么，方法出处指回总则的哪一节，都在这里对上。</div></div>';
  }

  /* 方法标准：不产结构，落点是稿件的 51_试验依据 与 70_测量参数 */
  function method(x) {
    var rows = methodRows(x);
    if (!rows.length) {
      return '<div class="sec"><h5>试验方法明细</h5><div class="empty">' +
        '当前稿件里还没有试验项引用这份方法标准。<br>' +
        '拆解时若正文条款指向它，会自动挂到 <code>51_试验依据</code> 的对应试验项上。<br><br>' +
        '<button class="btn-save" data-msg="已发起拆解：这份方法标准会先挂到相关试验项的试验依据上（原型演示）" onclick="SL.act(this)">发起拆解</button></div></div>';
    }
    var byTest = {}, order = [];
    rows.forEach(function (r) {
      var k = r['试验项键'];
      if (!byTest[k]) { byTest[k] = []; order.push(k); }
      byTest[k].push(r);
    });
    var params = ((global.SHEET_SEED || {})['70_测量参数'] || {}).rows || [], pn = [], got = {};
    params.forEach(function (r) {
      if (order.indexOf(r['试验项键']) < 0 || got[r['名称']]) return;
      got[r['名称']] = 1; pn.push(r['名称']);
    });
    return '<div class="sec"><h5>被这些试验项引用 <span class="v">' + rows.length + ' 处</span></h5>' +
      '<table class="sl-tbl"><tr><th>试验项</th><th>试验名称</th><th>引用条款</th><th>检测类别</th><th>试样数量</th></tr>' +
      order.map(function (k) {
        var t = testRow(k) || {};
        return '<tr><td><code>' + esc(k) + '</code></td><td>' + esc(t['试验名称'] || '—') + '</td><td>' +
          byTest[k].map(function (r) { return '<code>' + esc(clauseOf(r)) + '</code>'; }).join(' ') + '</td><td>' +
          esc(t['检测类别'] || '—') + '</td><td>' + esc(t['试样数量'] || '—') + '</td></tr>';
      }).join('') + '</table>' +
      '<div class="r" style="margin-top:8px">试验名称 / 检测类别 / 试样数量取自稿件 <code>50_试验项</code>，' +
      '引用条款取自 <code>51_试验依据</code>——方法标准升版时，这几行就是要重跑的试验项。</div></div>' +
      '<div class="sec"><h5>它落到稿件的哪两张表</h5>' +
      kv('51_试验依据', '试验项 ↔ 方法标准 ↔ 章节，本份 ' + rows.length + ' 行') +
      kv('70_测量参数', (pn.length ? pn.slice(0, 8).map(function (s) {
        return '<code>' + esc(s) + '</code>';
      }).join(' ') : '—') + (pn.length > 8 ? ' 等 ' + pn.length + ' 个' : ''), '按这个方法测出来的参数与口径') +
      kv('A1_判定条件', '阈值与比较符指向本方法定义的量值', '方法升版要重跑判定条件核对') + '</div>' +
      '<div class="sec warnbox"><h5><i class="fa fa-info-circle"></i> 为什么这一块没有「拆解成果」</h5>' +
      '<div class="r">方法标准不产生样品 / 型号 / 试验项结构——它被产品标准（子标准）的试验项引用。' +
      '把「拆解成果」放在这里会让人以为要拆它；实际要复用的是<b>方法出处与测量口径</b>。</div></div>';
  }

  RENDER['元数据'] = meta; RENDER['文件本体'] = blob; RENDER['拆解成果'] = derived;
  RENDER['引用与复用'] = reuse; RENDER['变更记录'] = changelog;
  RENDER['覆盖范围'] = scope; RENDER['试验方法明细'] = method;

  var SL = {
    init: function () {
      ST.list = L(); ST.sel = firstIdx();
      renderList(); renderDetail();
    },
    refresh: function () { ST.list = L(); ST.sel = firstIdx(); renderList(); renderDetail(); },
    /* 三块导航：换块 = 换清单 + 换 tab 组 + 换第二道筛选口径 */
    type: function (k) {
      ST.type = k; ST.ft = '全部'; ST.sel = firstIdx(); ST.tab = typeDef(k).tabs[0];
      renderList(); renderDetail();
    },
    sel: function (i) {
      var x = ST.list[i]; if (!x) return;
      ST.sel = i; ST.type = typeOf(x).k;
      if (tabsOf(x).indexOf(ST.tab) < 0) ST.tab = tabsOf(x)[0];
      renderList(); renderDetail();
    },
    tab: function (t) { ST.tab = t; renderDetail(); },
    search: function (v) { ST.q = v; renderList(); },
    filt: function (kind, v) { if (kind === 's') ST.fs = v; else ST.ft = v; renderList(); },
    act: function (el) { SL.toast(el.getAttribute('data-msg') || '（原型演示）'); },
    toast: function (m) {
      var t = document.getElementById('slToast');
      t.textContent = m; t.classList.add('show');
      clearTimeout(SL._t); SL._t = setTimeout(function () { t.classList.remove('show'); }, 2600);
    }
  };
  global.SL = SL;
})(window);
