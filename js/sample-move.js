/* 样品数据 · 移动样品弹窗
 * 宿主页面提供：
 *   dirtySections()  未保存的区块名列表
 *   saveDirty()      保存这些区块，返回是否成功
 *   discardDirty()   放弃修改
 *   onMoved(id)      移动成功或需要同步外部移动后刷新页面
 */
(function (global) {
  'use strict';
  var doc = global.document;
  var st = global.SampleDataStore;
  var host = {};
  var S = null;          // 当前弹窗状态
  var lastFocus = null;
  var toastTimer = 0;

  function $(id) { return doc.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function change(a, b) { return esc(a) + '<i class="fa fa-long-arrow-right sm-arrow" aria-label="变为"></i>' + esc(b); }
  function cats(n) { return (n.children || []).filter(function (c) { return !c.leaf; }); }
  function samples(n) { return (n.children || []).filter(function (c) { return c.leaf; }); }

  function build() {
    var wrap = doc.createElement('div');
    wrap.innerHTML =
      '<div id="sampleMoveModal" class="modal-mask sm-mask" role="dialog" aria-modal="true" aria-labelledby="smTitle">' +
        '<div class="modal-box sm-box">' +
          '<div class="modal-head sm-head"><h3 id="smTitle">移动样品</h3><button type="button" class="sm-close" data-sm="close" aria-label="关闭"><i class="fa fa-times"></i></button></div>' +
          '<div class="sm-body">' +
            '<div id="smAlert" class="sm-alert" role="alert"></div>' +
            '<dl class="sm-src"><dt>样品</dt><dd><strong id="smName"></strong></dd><dt>当前分类</dt><dd id="smFrom"></dd></dl>' +
            '<div class="sm-cols">' +
              '<div class="sm-col" data-annotate="move-target">' +
                '<div class="sm-col-title">目标分类<span id="smScope"></span></div>' +
                '<div class="sm-pane sm-left">' +
                  '<div class="sm-search"><i class="fa fa-search"></i><input id="smSearch" type="text" placeholder="搜索分类或标准号" aria-label="搜索分类或标准号" autocomplete="off" /></div>' +
                  '<div id="smTree" class="sm-tree" role="tree" aria-label="目标分类"></div>' +
                  '<div class="sm-tree-foot">只能选择最底层分类；没有合适的分类时，请先到「样品分类」新建</div>' +
                '</div>' +
              '</div>' +
              '<div class="sm-col" data-annotate="move-impact">' +
                '<div class="sm-col-title">移动影响</div>' +
                '<div id="smPreview" class="sm-pane sm-right" aria-live="polite"></div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="sm-foot">' +
            '<label id="smAckWrap" class="sm-ack" hidden><input id="smAck" type="checkbox" />我已确认上述影响</label>' +
            '<button type="button" class="sm-btn" data-sm="close">取消</button>' +
            '<button type="button" id="smOk" class="sm-btn primary" data-sm="ok" disabled>确认移动</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="sampleDirtyModal" class="modal-mask sm-mask" role="alertdialog" aria-modal="true" aria-labelledby="smDirtyTitle">' +
        '<div class="modal-box sm-box sm-small">' +
          '<div class="modal-head sm-head"><h3 id="smDirtyTitle">有未保存的修改</h3></div>' +
          '<div class="sm-body" id="smDirtyText"></div>' +
          '<div class="sm-foot">' +
            '<button type="button" class="sm-btn" data-dirty="cancel">取消</button>' +
            '<button type="button" class="sm-btn danger" data-dirty="discard">放弃修改</button>' +
            '<button type="button" class="sm-btn primary" data-dirty="save">保存并继续</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="smToast" class="sm-toast" role="status"></div>';
    while (wrap.firstChild) doc.body.appendChild(wrap.firstChild);

    var modal = $('sampleMoveModal');
    modal.addEventListener('click', function (e) {
      var act = e.target.closest('[data-sm]');
      if (act) { if (act.getAttribute('data-sm') === 'ok') submit(); else close(); return; }
      var node = e.target.closest('[data-node]');
      if (node) onNode(node.getAttribute('data-node'));
    });
    $('smSearch').addEventListener('input', function () { S.kw = this.value.trim().toLowerCase(); renderTree(); });
    $('smPreview').addEventListener('input', function (e) {
      if (e.target.id === 'smSort') { S.sort = e.target.value; syncSort(); syncOk(); }
    });
    $('smAck').addEventListener('change', syncOk);
    $('sampleDirtyModal').addEventListener('click', function (e) {
      var b = e.target.closest('[data-dirty]');
      if (b) resolveDirty(b.getAttribute('data-dirty'));
    });
    doc.addEventListener('keydown', function (e) {
      var open = $('sampleDirtyModal').classList.contains('open') ? $('sampleDirtyModal') : (S ? modal : null);
      if (!open) return;
      if (e.key === 'Escape') { if (open === modal) close(); else resolveDirty('cancel'); return; }
      if (e.key !== 'Tab') return;
      var f = [].slice.call(open.querySelectorAll('button:not(:disabled), input, a[href]')).filter(function (el) { return el.offsetParent !== null; });
      if (!f.length) return;
      var i = f.indexOf(doc.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i < 0 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
    });
  }

  function toast(msg, isErr) {
    var t = $('smToast');
    t.innerHTML = '<i class="fa ' + (isErr ? 'fa-exclamation-circle' : 'fa-check-circle') + '"></i><span>' + esc(msg) + '</span>';
    t.className = 'sm-toast show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = 'sm-toast'; }, 3500);
  }

  /* ---------- 未保存修改 ---------- */
  var pending = null;
  function guardDirty(next) {
    var list = host.dirtySections ? host.dirtySections() : [];
    if (!list.length) { next(); return; }
    pending = next;
    $('smDirtyText').textContent = '「' + list.join('、') + '」有修改尚未保存，请先处理再继续。';
    $('sampleDirtyModal').classList.add('open');
    $('sampleDirtyModal').querySelector('[data-dirty="save"]').focus();
  }
  function resolveDirty(how) {
    var next = pending;
    pending = null;
    $('sampleDirtyModal').classList.remove('open');
    if (how === 'cancel' || !next) return;
    if (how === 'save' && !host.saveDirty()) return;
    if (how === 'discard') host.discardDirty();
    next();
  }

  /* ---------- 打开 / 关闭 ---------- */
  function open(id) {
    lastFocus = doc.activeElement;
    guardDirty(function () {
      if (st.syncMoves() && host.onSynced) host.onSynced();
      var loc = st.locate(id);
      if (!loc) { toast('该样品已不存在', true); return; }
      S = { id: id, kw: '', target: '', open: {} };
      $('smToast').className = 'sm-toast';
      $('smSearch').value = '';
      alertMsg('');
      reset(loc);
      $('sampleMoveModal').classList.add('open');
      renderTree();
      renderPreview();
      $('smSearch').focus();
      var cur = $('smTree').querySelector('.cur');
      if (cur) $('smTree').scrollTop = Math.max(0, cur.offsetTop - $('smTree').offsetTop - 120);
    });
  }
  function reset(loc) {
    S.cat = loc.cat;
    S.from = loc.parent.id;
    S.target = '';
    S.sort = null;
    S.open = {};
    loc.path.forEach(function (n) { S.open[n.id] = true; });
    $('smName').textContent = loc.node.label;
    $('smFrom').textContent = st.pathText(loc.path);
    $('smSearch').placeholder = loc.cat === 'ncpjc' ? '搜索分类' : '搜索分类或标准号';
    $('smScope').textContent = '仅限「' + st.CAT_LABELS[loc.cat] + '」内';
  }
  function close() {
    $('sampleMoveModal').classList.remove('open');
    S = null;
    if (lastFocus && doc.contains(lastFocus) && lastFocus.focus) lastFocus.focus();
  }
  function alertMsg(msg) { $('smAlert').innerHTML = msg ? '<div class="sm-note err">' + esc(msg) + '</div>' : ''; }

  /* ---------- 分类树 ---------- */
  function hit(n) {
    if (!S.kw) return true;
    return n.label.toLowerCase().indexOf(S.kw) >= 0 || cats(n).some(hit);
  }
  function hasTarget(nodes) {
    return nodes.some(function (n) {
      if (n.leaf) return false;
      var k = cats(n);
      return k.length ? hasTarget(k) : st.checkTarget(S.id, n.id).ok;
    });
  }
  function nodesHtml(nodes, depth, inherited) {
    return nodes.filter(function (n) { return !n.leaf && (inherited || hit(n)); }).map(function (n) {
      var kids = cats(n);
      var pad = ' style="padding-left:' + (10 + depth * 16) + 'px"';
      var std = st.isStd(n) ? '<span class="sm-tag std">标准</span>' : '';
      var head = '<button type="button" role="treeitem" aria-level="' + (depth + 1) + '" data-node="' + esc(n.id) + '"' + pad;
      if (kids.length) {
        var isOpen = !!S.kw || !!S.open[n.id];
        var self = inherited || (!!S.kw && n.label.toLowerCase().indexOf(S.kw) >= 0);
        return head + ' class="sm-node" aria-expanded="' + isOpen + '"><i class="tw fa fa-caret-' + (isOpen ? 'down' : 'right') + '"></i>' +
          '<i class="ic fa ' + (st.isStd(n) ? 'fa-file-text-o' : (isOpen ? 'fa-folder-open-o' : 'fa-folder-o')) + '"></i>' +
          '<span class="lb">' + esc(n.label) + '</span>' + std + '</button>' +
          (isOpen ? nodesHtml(kids, depth + 1, self) : '');
      }
      var chk = st.checkTarget(S.id, n.id);
      var sel = S.target === n.id;
      var cls = 'sm-node' + (chk.ok ? '' : ' off') + (chk.code === 'current' ? ' cur' : '') + (chk.code === 'dup' ? ' dup' : '') + (sel ? ' sel' : '');
      var count = samples(n).length;
      var tail = chk.code === 'current' ? '<span class="sm-tag">当前</span>'
        : chk.code === 'nostd' ? '<span class="sm-tag">无标准</span>'
        : chk.code === 'dup' ? '<span class="sm-tag bad">重名</span>'
        : '<span class="ct">' + (count ? count + ' 个样品' : '') + '</span>';
      return head + ' class="' + cls + '" aria-selected="' + sel + '"' +
        (chk.ok ? '' : ' aria-disabled="true" title="' + esc(chk.reason) + '"') + '>' +
        '<span class="tw"></span><i class="ic fa ' + (sel ? 'fa-dot-circle-o' : 'fa-circle-o') + '"></i>' +
        '<span class="lb">' + esc(n.label) + '</span>' + std + tail + '</button>';
    }).join('');
  }
  function renderTree() {
    var box = $('smTree'), top = box.scrollTop;
    var focused = doc.activeElement && box.contains(doc.activeElement) ? doc.activeElement.getAttribute('data-node') : null;
    box.innerHTML = nodesHtml(st.getTree(S.cat), 0, false) || '<div class="sm-empty">没有匹配的分类</div>';
    box.scrollTop = top;
    if (focused) { var f = box.querySelector('[data-node="' + focused + '"]'); if (f) f.focus(); }
  }
  function onNode(id) {
    var n = st.findNode(st.getTree(S.cat), id);
    if (!n) return;
    if (cats(n).length) { S.open[id] = !S.open[id]; renderTree(); return; }
    var chk = st.checkTarget(S.id, id);
    if (chk.code === 'current' || chk.code === 'nostd') return;
    if (S.target === id) return;
    S.target = id;
    S.sort = null;
    $('smAck').checked = false;
    alertMsg('');
    renderTree();
    renderPreview();
  }

  /* ---------- 影响预览 ---------- */
  function kv(k, v) { return '<div class="sm-kv"><div class="k">' + k + '</div><div class="v">' + v + '</div></div>'; }

  // 按分类匹配的记录单生成模式：取层级最近的一条；绑定在样品上的规则跟随样品
  function recordMode(name, cat, path) {
    var R = global.RecordExport;
    if (!R) return '';
    var rules = R.loadRules();
    var own = rules.filter(function (r) { return r.bindType === 'model' && r.bindTarget === name; })[0];
    if (own) return R.modeLabel(own.modeKey);
    var chain = [st.CAT_LABELS[cat]].concat(path.map(function (n) { return n.label; }));
    for (var i = chain.length - 1; i >= 0; i--) {
      for (var j = 0; j < rules.length; j++) {
        if (rules[j].bindType === 'category' && rules[j].bindTarget && chain[i].indexOf(rules[j].bindTarget) >= 0) return R.modeLabel(rules[j].modeKey);
      }
    }
    return R.modeLabel(R.DEFAULT_MODE_KEY);
  }

  function renderPreview() {
    var box = $('smPreview');
    S.preview = null;
    $('smAckWrap').hidden = true;
    if (!S.target) {
      box.innerHTML = hasTarget(st.getTree(S.cat))
        ? '<div class="sm-empty"><i class="fa fa-hand-o-left"></i>在左侧选择目标分类后，这里显示移动带来的变化</div>'
        : '<div class="sm-empty"><i class="fa fa-folder-o"></i>当前大类下没有其他可移动的分类<br>请先到「样品分类」中新建</div>';
      syncOk();
      return;
    }
    var pv = st.previewMove(S.id, S.target);
    if (!pv.ok) {
      box.innerHTML = '<div class="sm-note err"><div class="t">无法移动到该分类</div>' + esc(pv.reason) + '</div>';
      syncOk();
      return;
    }
    S.preview = pv;
    var h = kv('移动到', pv.toText.split(' / ').map(function (s) { return '<span class="sm-seg">' + esc(s) + '</span>'; }).join(' / '));
    if (pv.stdChanged) {
      var items = [];
      if (pv.markUsesStd) items.push('产品标记引用了标准号，之后新登记的委托按新标准号生成');
      if (pv.markLiterals.length) items.push('产品标记中固定填写的 ' + esc(pv.markLiterals.join('、')) + ' 保持原样，请核对');
      items.push(pv.staleBasis
        ? pv.staleBasis + ' 个试验项的试验依据仍包含 ' + esc(pv.fromStd) + '，系统保留原内容，移动后请核对'
        : '试验依据和标准要求保留原内容，移动后请核对');
      if (pv.versionOnly) items.push('这是同一标准的不同年份版本。如为标准换版，建议用「复制样品」新建，保留旧标准下的数据');
      h += '<div class="sm-note warn"><div class="t"><i class="fa fa-exclamation-triangle"></i> 标准号将变更</div>' +
        '<div>' + change(pv.fromStd, pv.toStd) + '</div><ul><li>' + items.join('</li><li>') + '</li></ul></div>';
    } else if (pv.toStd) {
      h += kv('标准号', esc(pv.toStd) + '（不变）');
    }
    var cfg = [];
    if (pv.numbering && pv.numbering.rules.length) {
      cfg.push(esc(pv.numbering.rules.join('、')) + '中的分类编号：' + change(pv.numbering.from || '（空）', pv.numbering.to || '（空）'));
    }
    var name = (st.getSample(S.id) || {}).name || '';
    var m1 = recordMode(name, pv.cat, pv.fromPath), m2 = recordMode(name, pv.cat, pv.toPath);
    if (m1 !== m2) cfg.push('记录单生成模式：' + change(m1, m2));
    if (cfg.length) h += '<div class="sm-note"><div class="t">以下配置之后按新分类生效</div><ul><li>' + cfg.join('</li><li>') + '</li></ul></div>';

    var k = pv.kept, kept = ['基本信息'];
    if (k.specs) kept.push(k.specs + ' 个规格参数');
    if (k.models) kept.push(k.models + ' 个型号');
    if (k.tests) kept.push(k.tests + ' 个试验项');
    if (k.judges) kept.push(k.judges + ' 条样品判定');
    h += kv('随样品保留', kept.join('、') + '<div class="sm-hint">试验编码、参数编码及绑定在样品上的模板保持不变</div>');
    if (S.sort == null) S.sort = String(pv.sort);
    h += kv('<label for="smSort"><span class="sm-req" aria-hidden="true">*</span>排序</label><span id="smSortHint" class="sm-k-tip">数值越小越靠前</span>',
      '<div class="sm-sort"><input id="smSort" type="number" min="1" max="999999999" step="1" required aria-describedby="smSortPos smSortHint" value="' + esc(S.sort) + '" />' +
      '<span id="smSortPos"></span></div>');
    h += '<div class="sm-foot-note"><i class="fa fa-info-circle" aria-hidden="true"></i><span>已生成的委托、编号和报告保留当时的分类、标准号和产品标记。</span></div>';
    box.innerHTML = h;
    box.scrollTop = 0;
    $('smAckWrap').hidden = !pv.stdChanged;
    syncSort();
    syncOk();
  }
  function syncSort() {
    var pv = S.preview, n = st.parseSort(S.sort);
    var target = pv.toPath[pv.toPath.length - 1];
    var next = n && st.nextBySort(target, n);
    $('smSort').setAttribute('aria-invalid', n ? 'false' : 'true');
    var pos = $('smSortPos');
    pos.className = n ? '' : 'err';
    pos.textContent = !n ? '请输入大于 0 的整数'
      : !samples(target).length ? '目标分类下暂无其他样品'
      : next ? '排在「' + next.label + '」之前' : '排在目标分类末尾';
  }
  function syncOk() {
    $('smOk').disabled = !S || !S.preview || !st.parseSort(S.sort) || (S.preview.stdChanged && !$('smAck').checked);
  }

  function submit() {
    if (!S || $('smOk').disabled) return;
    var id = S.id, name = $('smName').textContent;
    var user = global.LimsCurrentUser;
    var res = st.moveSample(id, S.target, { expectFrom: S.from, sort: S.sort, operator: (user && user.name) || 'admin' });
    if (res.ok) {
      close();
      host.onMoved(id);
      toast('已将「' + name + '」移动到「' + res.toText + '」');
      return;
    }
    if (res.code === 'gone') { close(); if (host.onSynced) host.onSynced(); toast(res.reason, true); return; }
    if (res.code === 'moved') { reset(st.locate(id)); if (host.onSynced) host.onSynced(); }
    else if (res.code !== 'save') S.target = '';
    $('smAck').checked = false;
    alertMsg(res.code === 'branch' ? '目标分类下已新增子分类，请重新选择最底层分类' : res.reason);
    renderTree();
    renderPreview();
  }

  global.SampleMove = {
    init: function (opts) { host = opts || {}; build(); },
    open: open, guardDirty: guardDirty
  };
})(window);
