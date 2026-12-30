/**
 * 试验项抽屉通用「选择公式 + 弹窗内新建入库 + 符号映射」组件
 * 统一接入 3 处：
 *   1. 计算参数（算术表达式型）
 *   2. 标称值（公式型）
 *   3. 控制参数条件映射 THEN 侧（公式计算）
 *
 * 依赖：window.FormulaStore、window.FormulaAI、window.FormulaSys、window.TID、window.TIDPU
 */
(function (global) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function rootEl() {
    var el = document.getElementById('formulaPickerRoot');
    if (!el) {
      el = document.createElement('div');
      el.id = 'formulaPickerRoot';
      document.body.appendChild(el);
    }
    return el;
  }

  var pasteHandler = null;

  function close() {
    if (pasteHandler) {
      document.removeEventListener('paste', pasteHandler);
      pasteHandler = null;
    }
    var el = document.getElementById('formulaPickerRoot');
    if (el) el.innerHTML = '';
  }

  function toast(msg) {
    if (global.TIDPU && global.TIDPU.toast) { global.TIDPU.toast(msg); return; }
    alert(msg);
  }

  function isConstSym(sym) {
    return sym.kind === '常量' || sym.kind === '数值' || sym.defaultType === '常量';
  }

  function isArraySym(sym) {
    return sym.kind === '下标变量' || sym.kind === '条件变量';
  }

  /** 公式「=」左侧结果符号：即当前正在配置的参数本身，引用侧无需再选手动映射 */
  function resultSymKeys(expr, syms) {
    var s = String(expr || '');
    var eq = s.search(/[=＝]/);
    if (eq < 0) return {};
    var left = s.slice(0, eq);
    var out = {};
    (syms || []).forEach(function (sym) {
      var key = sym && sym.key;
      if (!key) return;
      var escRe = String(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var re = new RegExp('(^|[^A-Za-z0-9_Α-Ωα-ω])' + escRe + '([^A-Za-z0-9_Α-Ωα-ω₀-₉]|$)');
      if (re.test(left)) out[key] = true;
    });
    /* 规范式左侧 {含义|key} */
    var pipeRe = /\{([^|{}]*)\|([^{}]+)\}/g;
    var m;
    while ((m = pipeRe.exec(left)) !== null) {
      if (m[2]) out[m[2]] = true;
    }
    return out;
  }

  function normLabel(s) {
    return String(s == null ? '' : s).replace(/\s+/g, '');
  }

  /**
   * 综合识别结果符号：人可读左侧中文、规范式 {含义|key}、符号含义与左侧对齐
   * 覆盖「铠装前假设直径 = …」+ 符号表 key=D_before_i 的常见 AI 转译形态
   */
  function detectResultKeys(ver, syms) {
    ver = ver || {};
    var out = {};
    /* 系统转译的符号全部来自等号右侧，都是待映射的输入变量 */
    if (ver.translateMode === 'system') return out;
    function merge(expr) {
      var r = resultSymKeys(expr, syms);
      Object.keys(r).forEach(function (k) { out[k] = true; });
    }
    merge(ver.humanExpr);
    merge(ver.normalExpr);
    merge(ver.sourceText);

    var human = String(ver.humanExpr || '');
    var eq = human.search(/[=＝]/);
    if (eq > 0) {
      var left = normLabel(human.slice(0, eq));
      if (left && !/^[0-9.]+$/.test(left)) {
        (syms || []).forEach(function (sym) {
          if (!sym || !sym.key || out[sym.key]) return;
          var meaning = normLabel(sym.meaning);
          if (!meaning) return;
          if (meaning === left || left.indexOf(meaning) >= 0 || meaning.indexOf(left) >= 0) {
            out[sym.key] = true;
          }
        });
      }
    }
    return out;
  }

  function slotResultKind(slot) {
    if (slot === '标称值') return '标称值';
    if (slot && String(slot).indexOf('控制参数') >= 0) return '预设值';
    return '计算值';
  }

  function testList() {
    return (global.TIDPU && global.TIDPU.testList) ? global.TIDPU.testList() : [];
  }

  function specNames() {
    return (global.TIDPU && global.TIDPU.specList) ? global.TIDPU.specList().map(function (s) { return s.name; }) : [];
  }

  function paramOptionsForTest(testName) {
    if (!global.TIDPU || !global.TIDPU.poolFor) return [];
    /* poolFor 已优先读当前抽屉 live 参数（含正向/反向测量/标称），再回落 PARAM_POOL */
    var pool = global.TIDPU.poolFor(testName || '');
    var out = [];
    (pool.measured || []).forEach(function (n) { out.push({ kind: '实测值', name: n, times: inferTimes(n) }); });
    (pool.computed || []).forEach(function (n) { out.push({ kind: '计算值', name: n, times: 1 }); });
    (pool.preset || []).forEach(function (n) { out.push({ kind: '预设值', name: n, times: 1 }); });
    (pool.nominal || []).forEach(function (n) { out.push({ kind: '标称值', name: n, times: 1 }); });
    return out;
  }

  function inferTimes(paramName) {
    var st = global.TID && global.TID.state;
    var U = global.TIDPU;
    if (st && st.measures) {
      for (var i = 0; i < st.measures.length; i++) {
        var ps = st.measures[i].params || [];
        for (var j = 0; j < ps.length; j++) {
          if (U && U.matchParamLabel && U.matchParamLabel(paramName, ps[j])) return Number(ps[j].times) || 1;
          var full = U && U.fmtPoolName ? U.fmtPoolName(ps[j])
            : (ps[j].name + (ps[j].unit ? '(' + ps[j].unit + ')' : ''));
          if (full === paramName || ps[j].name === paramName) return Number(ps[j].times) || 1;
        }
      }
    }
    if (String(paramName).indexOf('绝缘各测量点厚度') >= 0) return 6;
    if (String(paramName).indexOf('铜带厚度') >= 0) return 3;
    return 1;
  }

  function isNumericConst(v) {
    return /^[0-9]+(\.[0-9]+)?$/.test(String(v == null ? '' : v).trim());
  }

  /** 国标结构尺寸里常见的具名厚度常量（线上公式直接写死 1.5） */
  function suggestNamedConst(sym) {
    var meaning = String(sym.meaning || '').replace(/\s+/g, '');
    var key = String(sym.key || '').replace(/_/g, '').toLowerCase();
    if (/包带垫层厚度/.test(meaning) || key === 'tlb') return '1.5';
    if (isNumericConst(sym.constValue)) return String(sym.constValue).trim();
    if (isNumericConst(sym.key)) return String(sym.key).trim();
    return '';
  }

  function autoMatch(sym, curTest) {
    if (isConstSym(sym)) {
      return { targetTest: '', targetKind: '常量', targetName: sym.constValue || sym.key, status: '常量' };
    }
    var named = suggestNamedConst(sym);
    if (named) {
      return { targetTest: '', targetKind: '常量', targetName: named, status: '常量' };
    }
    var opts = paramOptionsForTest(curTest);
    var meaning = String(sym.meaning || '').replace(/\s+/g, '');
    var key = String(sym.key || '').toLowerCase();
    var preferNom = /标称/.test(meaning) || sym.defaultType === '标称值';
    var ordered = preferNom
      ? opts.filter(function (o) { return o.kind === '标称值'; }).concat(opts.filter(function (o) { return o.kind !== '标称值'; }))
      : opts;
    for (var i = 0; i < ordered.length; i++) {
      var nm = ordered[i].name;
      var bare = nm.replace(/\([^)]*\)\s*$/, '');
      if (meaning && (nm.indexOf(meaning) >= 0 || bare.indexOf(meaning) >= 0 || meaning.indexOf(bare) >= 0)) {
        return { targetTest: curTest, targetKind: ordered[i].kind, targetName: nm, status: '自动匹配' };
      }
      if (key && nm.toLowerCase().indexOf(key) >= 0) {
        return { targetTest: curTest, targetKind: ordered[i].kind, targetName: nm, status: '自动匹配' };
      }
    }
    var specs = specNames();
    for (var j = 0; j < specs.length; j++) {
      if (meaning && specs[j].indexOf(meaning) >= 0) {
        return { targetTest: '', targetKind: '规格参数', targetName: specs[j], status: '自动匹配' };
      }
    }
    return { targetTest: curTest, targetKind: '', targetName: '', status: '未映射' };
  }

  /**
   * 打开公式选择器
   * opts: { slot: '计算参数'|'标称值'|'控制参数条件映射', targetName, current: { formulaId, version, mapping } }
   * onDone: function (result)
   */
  function open(opts, onDone) {
    opts = opts || {};
    var curSample = (global.TID && global.TID.ctx && global.TID.ctx.sampleName) || '电力电缆';
    var curTest = (global.TID && global.TID.state && global.TID.state.name) || testList()[0] || '当前试验项';

    var st = {
      screen: opts.directMap && opts.current && opts.current.formulaId ? 'map' : 'pick',
      prevScreen: 'pick',
      q: '',
      selectedId: (opts.current && opts.current.formulaId) || '',
      mapping: (opts.current && opts.current.mapping) ? JSON.parse(JSON.stringify(opts.current.mapping)) : {},
      // 弹窗内新建公式状态
      nf: { name: '', standardNo: '', clause: '', mode: 'text', text: '', image: '', translating: false, normalExpr: '', humanExpr: '', symbols: [], notice: '', translateMode: 'ai', sysError: '', sysText: '' }
    };

    function resultBind() {
      return {
        targetTest: curTest,
        targetKind: slotResultKind(opts.slot),
        targetName: opts.targetName || '当前参数',
        status: '公式结果'
      };
    }

    function mapKeyBase(key) {
      var k = String(key || '');
      var i = k.indexOf('_');
      return i >= 0 ? k.slice(0, i) : k;
    }
    function initMappingFor(fId) {
      var item = global.FormulaStore.get(fId);
      if (!item) return;
      /* 以规范/人可读公式纠偏符号表（D→D_c、D_t→D_f、误标常量等） */
      if (global.FormulaStore.reconcileSymbols) global.FormulaStore.reconcileSymbols(fId);
      item = global.FormulaStore.get(fId) || item;
      var ver = item.currentVer || {};
      var syms = ver.symbols || [];
      var results = detectResultKeys(ver, syms);
      var next = {};
      var oldMap = st.mapping || {};
      var usedOldKeys = {};
      syms.forEach(function (sym) {
        if (results[sym.key]) {
          next[sym.key] = resultBind();
          return;
        }
        var keep = oldMap[sym.key];
        if (keep && keep.targetName && keep.status !== '公式结果') {
          /* 误标常量且无数值时才丢弃；具名常量（t_Lb=1.5）一律保留 */
          var keepOk = !(keep.status === '常量' && !isConstSym(sym) && !isNumericConst(keep.targetName));
          if (keepOk) {
            next[sym.key] = keep;
            usedOldKeys[sym.key] = true;
            return;
          }
        }
        var migrated = null;
        var migKey = null;
        Object.keys(oldMap).forEach(function (ok) {
          if (migrated || usedOldKeys[ok]) return;
          var row = oldMap[ok];
          if (!row || !row.targetName || row.status === '公式结果') return;
          if (row.status === '常量' && !isConstSym(sym) && !isNumericConst(row.targetName)) return;
          var prefix = sym.key.indexOf(ok) === 0 && sym.key.length > ok.length && sym.key.charAt(ok.length) === '_';
          var sameBase = mapKeyBase(sym.key) === mapKeyBase(ok) && sym.key !== ok;
          if (prefix || sameBase) { migrated = row; migKey = ok; }
        });
        if (migrated) {
          next[sym.key] = migrated;
          usedOldKeys[migKey] = true;
          return;
        }
        next[sym.key] = autoMatch(sym, curTest);
      });
      st.mapping = next;
    }

    if (st.screen === 'map' && st.selectedId) initMappingFor(st.selectedId);

    function paint() {
      var body = st.screen === 'pick' ? renderPick() : st.screen === 'new' ? renderNew() : renderMap();
      var shellW = st.screen === 'map' ? '700px' : '760px';
      rootEl().innerHTML =
        '<div style="position:fixed;inset:0;z-index:9995;background:rgba(15,23,42,.5);display:flex;align-items:center;justify-content:center;padding:16px;font-size:13px;">' +
          '<div style="background:#fff;border-radius:8px;width:' + shellW + ';max-width:100%;max-height:86vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(15,23,42,.3);">' +
            body +
          '</div>' +
        '</div>';
    }

    function renderPick() {
      var list = global.FormulaStore.list({ q: st.q });
      var rows = list.map(function (r) {
        var f = r.formula, v = r.currentVer || {};
        var selectable = f.status === '启用' && r.symStats.complete;
        var active = st.selectedId === f.id;
        return '<div style="border:1px solid ' + (active ? '#2563eb' : '#e2e8f0') + ';background:' + (active ? '#eff6ff' : (selectable ? '#fff' : '#f8fafc')) + ';border-radius:6px;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:12px;opacity:' + (selectable ? '1' : '.6') + ';cursor:' + (selectable ? 'pointer' : 'not-allowed') + ';" ' +
          (selectable ? 'onclick="FormulaPicker._pick(\'' + f.id + '\')"' : '') + '>' +
          '<div style="min-width:0;flex:1;">' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
              '<span style="font-weight:600;color:#1e293b;">' + esc(f.name) + '</span>' +
              '<span style="font-family:monospace;font-size:11px;background:#f1f5f9;padding:1px 6px;border-radius:4px;color:#475569;">' + esc(f.id) + ' · v' + f.currentVersion + '</span>' +
              '<span style="font-size:12px;color:#64748b;">' + esc(f.standardNo) + ' ' + esc(f.clause) + '</span>' +
              (!selectable ? '<span style="font-size:11px;background:#fef3c7;color:#b45309;padding:1px 6px;border-radius:999px;">' + esc(f.status) + ' · 不可选</span>' : '') +
            '</div>' +
            '<div style="font-family:monospace;font-size:12px;color:#334155;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(v.humanExpr || v.normalExpr) + '</div>' +
          '</div>' +
          '<div>' + (selectable
            ? '<button type="button" style="border:1px solid #2563eb;background:' + (active ? '#2563eb' : '#fff') + ';color:' + (active ? '#fff' : '#2563eb') + ';border-radius:4px;padding:4px 12px;font-size:12px;cursor:pointer;" onclick="event.stopPropagation();FormulaPicker._pickAndNext(\'' + f.id + '\')">选用并映射</button>'
            : '<span style="font-size:12px;color:#94a3b8;">不可引用</span>') + '</div>' +
        '</div>';
      }).join('');

      return (
        '<div style="padding:14px 18px;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between;">' +
          '<div style="font-weight:600;color:#1e293b;font-size:14px;">从公式库选择公式 <span style="font-weight:400;font-size:12px;color:#64748b;margin-left:6px;">(' + esc(opts.slot || '公式配置') + ')</span></div>' +
          '<div style="display:flex;align-items:center;gap:8px;">' +
            '<button type="button" style="border:1px solid #2563eb;background:#eff6ff;color:#2563eb;border-radius:4px;padding:5px 10px;font-size:12px;cursor:pointer;" onclick="FormulaPicker._goNew()"><i class="fa fa-plus"></i> 新建公式并入库</button>' +
            '<button type="button" style="border:none;background:none;font-size:18px;color:#94a3b8;cursor:pointer;" onclick="FormulaPicker.close()">&times;</button>' +
          '</div>' +
        '</div>' +
        '<div style="padding:12px 18px;border-bottom:1px solid #f1f5f9;">' +
          '<input type="text" value="' + esc(st.q) + '" placeholder="搜索公式名称 / 库键 / 标准号 / 符号..." oninput="FormulaPicker._search(this.value)" style="width:100%;border:1px solid #cbd5e1;border-radius:4px;padding:7px 10px;outline:none;" />' +
        '</div>' +
        '<div style="padding:14px 18px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:8px;">' +
          (rows || '<div style="text-align:center;color:#94a3b8;padding:30px 0;">未找到匹配公式，可点击右上角「新建公式并入库」</div>') +
        '</div>' +
        '<div style="padding:12px 18px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;justify-content:flex-end;gap:8px;">' +
          '<button type="button" style="border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:4px;padding:6px 14px;cursor:pointer;" onclick="FormulaPicker.close()">取消</button>' +
        '</div>'
      );
    }

    function renderSysSyms(nf) {
      var inp = 'border:1px solid #cbd5e1;border-radius:4px;padding:4px 8px;font-size:12px;background:#fff;min-width:0;';
      return '<div style="font-size:12px;color:#475569;margin-bottom:6px;"><b>拆解符号（' + nf.symbols.length + ' 个）：</b></div>' +
        nf.symbols.map(function (s, i) {
          return '<div style="display:grid;grid-template-columns:110px 1fr 90px;gap:8px;align-items:center;margin-bottom:6px;">' +
            '<code style="font-size:12px;color:#0f172a;word-break:break-all;">' + esc(s.key) + '</code>' +
            '<input value="' + esc(s.meaning) + '" placeholder="* 业务含义，如 试样质量" aria-label="' + esc(s.key) + ' 业务含义" oninput="FormulaPicker._nfSym(' + i + ',\'meaning\',this.value)" style="' + inp + '" />' +
            '<input value="' + esc(s.unit) + '" placeholder="单位" aria-label="' + esc(s.key) + ' 单位" oninput="FormulaPicker._nfSym(' + i + ',\'unit\',this.value)" style="' + inp + '" />' +
          '</div>';
        }).join('');
    }

    function renderNew() {
      var nf = st.nf;
      var sys = nf.translateMode === 'system';
      var canSys = nf.mode === 'text' && !!global.FormulaSys;
      return (
        '<div style="padding:14px 18px;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between;">' +
          '<div style="font-weight:600;color:#1e293b;font-size:14px;">新建公式并入库（入库后自动进入映射）</div>' +
          '<button type="button" style="border:none;background:none;font-size:18px;color:#94a3b8;cursor:pointer;" onclick="FormulaPicker.close()">&times;</button>' +
        '</div>' +
        '<div style="padding:14px 18px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:10px;">' +
          '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">' +
            '<input value="' + esc(nf.name) + '" placeholder="* 公式名称" oninput="FormulaPicker._nf(\'name\',this.value)" style="border:1px solid #cbd5e1;border-radius:4px;padding:6px 8px;" />' +
            '<input value="' + esc(nf.standardNo) + '" placeholder="标准号（如 GB/T 3956）" oninput="FormulaPicker._nf(\'standardNo\',this.value)" style="border:1px solid #cbd5e1;border-radius:4px;padding:6px 8px;" />' +
            '<input value="' + esc(nf.clause) + '" placeholder="条款（如 5.1）" oninput="FormulaPicker._nf(\'clause\',this.value)" style="border:1px solid #cbd5e1;border-radius:4px;padding:6px 8px;" />' +
          '</div>' +
          '<div style="display:flex;gap:14px;align-items:center;font-size:12px;">' +
            '<label><input type="radio" name="nfm" ' + (nf.mode === 'text' ? 'checked' : '') + ' onchange="FormulaPicker._nfMode(\'text\')" /> 手输公式文本</label>' +
            '<label><input type="radio" name="nfm" ' + (nf.mode === 'image' ? 'checked' : '') + ' onchange="FormulaPicker._nfMode(\'image\')" /> 上传公式图片</label>' +
          '</div>' +
          (nf.mode === 'text'
            ? '<textarea rows="2" placeholder="输入公式原文，如：(t_max - t_min) / t_max * 100" oninput="FormulaPicker._nf(\'text\',this.value)" style="width:100%;flex-shrink:0;border:1px solid #cbd5e1;border-radius:4px;padding:7px 9px;">' + esc(nf.text) + '</textarea>' +
                (canSys ? '<div style="font-size:11px;color:#94a3b8;margin-top:-6px;">无法使用 AI 时可选择系统转译。' + esc(global.FormulaSys.HINT) + '</div>' : '')
            : '<div id="fpDropZone" onclick="document.getElementById(\'fpImgFile\').click()" ' +
                'onmouseenter="this.style.borderColor=\'#2563eb\';this.style.background=\'#eff6ff\'" ' +
                'onmouseleave="this.style.borderColor=\'#cbd5e1\';this.style.background=\'#f8fafc\'" ' +
                'style="border:2px dashed #cbd5e1;border-radius:6px;padding:20px 12px;text-align:center;background:#f8fafc;cursor:pointer;transition:.15s;">' +
                '<input id="fpImgFile" type="file" accept="image/*" style="display:none;" onchange="FormulaPicker._nfImg(this)" />' +
                (nf.image
                  ? '<img src="' + nf.image + '" alt="公式截图" style="max-height:140px;margin:0 auto;border-radius:4px;border:1px solid #e2e8f0;" /><div style="font-size:12px;color:#2563eb;margin-top:8px;">点击更换图片，或直接 Ctrl/Cmd+V 粘贴截图</div>'
                  : '<i class="fa fa-image" style="font-size:28px;color:#cbd5e1;"></i><div style="font-size:13px;color:#475569;margin-top:8px;">点击上传标准公式截图，或直接 <b>Ctrl/Cmd + V</b> 粘贴</div><div style="font-size:11px;color:#94a3b8;margin-top:4px;">支持 PNG / JPG / WebP，AI 将自动识别并转译</div>') +
              '</div>') +
          (canSys && nf.sysError ? '<div role="alert" style="font-size:12px;color:#b91c1c;background:#fef2f2;border:1px solid #fecaca;padding:6px 10px;border-radius:4px;">' + esc(nf.sysError) + '</div>' : '') +
          '<div style="display:flex;justify-content:center;gap:8px;">' +
            (canSys ? '<button type="button" title="由系统按规则解析公式，不调用 AI" style="border:1px solid #2563eb;background:#fff;color:#2563eb;border-radius:4px;padding:6px 14px;cursor:pointer;" ' + (nf.translating ? 'disabled' : '') + ' onclick="FormulaPicker._nfSys()"><i class="fa fa-cogs"></i> 系统转译并拆解符号</button>' : '') +
            '<button type="button" style="border:none;background:#2563eb;color:#fff;border-radius:4px;padding:6px 14px;cursor:pointer;" ' + (nf.translating ? 'disabled' : '') + ' onclick="FormulaPicker._nfAi()">' +
              '<i class="fa ' + (nf.translating ? 'fa-spinner fa-spin' : 'fa-magic') + '"></i> ' + (nf.translating ? 'AI 转译中...' : 'AI 转译并拆解符号') +
            '</button>' +
          '</div>' +
          (nf.notice ? '<div style="font-size:12px;color:#1d4ed8;background:#eff6ff;padding:6px 10px;border-radius:4px;">' + esc(nf.notice) + '</div>' : '') +
          (nf.normalExpr
            ? '<div style="border:1px solid #e2e8f0;border-radius:6px;padding:10px;background:#f8fafc;">' +
                '<div style="font-size:12px;color:#475569;margin-bottom:4px;"><b>规范公式：</b><code data-nf-expr>' + esc(nf.normalExpr) + '</code></div>' +
                (sys ? renderSysSyms(nf) : '<div style="font-size:12px;color:#475569;margin-bottom:6px;"><b>拆解符号（' + nf.symbols.length + ' 个）：</b>' +
                  nf.symbols.map(function (s) { return '<span style="display:inline-block;background:#fff;border:1px solid #cbd5e1;border-radius:4px;padding:1px 6px;margin:2px;font-size:11px;">' + esc(s.key) + '（' + esc(s.meaning || s.kind) + '）</span>'; }).join('') +
                '</div>') +
              '</div>'
            : '') +
        '</div>' +
        '<div style="padding:12px 18px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;justify-content:space-between;">' +
          '<button type="button" style="border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:4px;padding:6px 14px;cursor:pointer;" onclick="FormulaPicker._goPick()">返回列表</button>' +
          '<button type="button" style="border:none;background:#2563eb;color:#fff;border-radius:4px;padding:6px 16px;cursor:pointer;opacity:' + (nf.normalExpr && nf.name ? '1' : '.5') + ';" onclick="FormulaPicker._nfCommit()">入库并进入映射</button>' +
        '</div>'
      );
    }

    function renderMap() {
      var item = global.FormulaStore.get(st.selectedId);
      if (!item) return renderPick();
      var f = item.formula, v = item.currentVer || {}, syms = v.symbols || [];
      var tests = testList();
      var specs = specNames();
      var results = detectResultKeys(v, syms);

      // 绑定层级由符号种类自动推导
      var hasArray = syms.some(isArraySym);
      var bindingMode = hasArray ? '实测值测量次数' : '计算参数层级';

      // V14 测量次数一致校验
      var arrTimes = [];
      var unmappedCount = 0;
      var th = 'padding:7px 0;text-align:left;font-weight:500;color:#94a3b8;border-bottom:1px solid #e2e8f0;font-size:11px;';
      var td = 'padding:10px 0;border-bottom:1px solid #f1f5f9;vertical-align:middle;';
      var sel = 'width:100%;border:1px solid #e2e8f0;border-radius:4px;padding:5px 8px;font-size:12px;color:#334155;background:#fff;outline:none;';
      var inpSym = 'width:100%;box-sizing:border-box;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;font-weight:600;color:#0f172a;background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:4px 6px;outline:none;';
      var inpMean = 'width:100%;box-sizing:border-box;font-size:12px;color:#334155;background:#fff;border:1px solid #e2e8f0;border-radius:4px;padding:4px 8px;outline:none;';

      function symEditors(symIdx, sym) {
        if (symIdx < 0 || !sym) {
          return {
            keyHtml: '<code style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;font-weight:600;color:#0f172a;background:#f1f5f9;padding:2px 6px;border-radius:3px;">' + esc(sym && sym.key || '') + '</code>',
            meaningHtml: esc((sym && sym.meaning) || '公式结果')
          };
        }
        return {
          keyHtml: '<input value="' + esc(sym.key || '') + '" title="符号（可改）" onchange="FormulaPicker._updMapSym(' + symIdx + ',\'key\',this.value)" style="' + inpSym + '" />',
          meaningHtml: '<input value="' + esc(sym.meaning || '') + '" placeholder="参数名称 / 含义" title="参数名称（可改）" onchange="FormulaPicker._updMapSym(' + symIdx + ',\'meaning\',this.value)" style="' + inpMean + '" />' +
            (sym.unit ? '<div style="margin-top:2px;font-size:11px;color:#94a3b8;">单位 ' + esc(sym.unit) + '</div>' : '')
        };
      }

      function paramSelectHtml(symKey, m, pOpts, valKey) {
        var trial = pOpts.filter(function (o) { return o.kind !== '标称值'; });
        var noms = pOpts.filter(function (o) { return o.kind === '标称值'; });
        var html = '<select onchange="FormulaPicker._mapParam(\'' + esc(symKey) + '\',this.value)" style="' + sel + '">' +
          '<option value="">选择参数…</option>' +
          '<optgroup label="固定值">' +
            '<option value="CONST|"' + (valKey === 'CONST|' || (m && (m.status === '常量' || m.targetKind === '常量')) ? ' selected' : '') + '>设为常量…</option>' +
          '</optgroup>' +
          '<optgroup label="试验项参数">' +
            trial.map(function (o) {
              var vk = o.kind + '|' + o.name;
              return '<option value="' + esc(vk) + '"' + (vk === valKey ? ' selected' : '') + '>[' + o.kind + '] ' + esc(o.name) + (o.kind === '实测值' ? ' ×' + o.times : '') + '</option>';
            }).join('') + '</optgroup>';
        if (noms.length) {
          html += '<optgroup label="标称值">' +
            noms.map(function (o) {
              var vk = o.kind + '|' + o.name;
              return '<option value="' + esc(vk) + '"' + (vk === valKey ? ' selected' : '') + '>[标称值] ' + esc(o.name) + '</option>';
            }).join('') + '</optgroup>';
        }
        html += '<optgroup label="样品规格">' +
          specs.map(function (sp) {
            var vk = 'SPEC|' + sp;
            return '<option value="' + esc(vk) + '"' + (vk === valKey ? ' selected' : '') + '>[规格] ' + esc(sp) + '</option>';
          }).join('') + '</optgroup></select>';
        return html;
      }

      function constMapHtml(symKey, m, sym) {
        var val = (m && m.targetName) || suggestNamedConst(sym) || '';
        return '<div style="display:flex;gap:8px;align-items:center;">' +
          '<span style="font-size:12px;color:#64748b;flex-shrink:0;">常量</span>' +
          '<input type="text" value="' + esc(val) + '" placeholder="如 1.5" title="固定数值" ' +
            'onchange="FormulaPicker._mapConst(\'' + esc(symKey) + '\',this.value)" ' +
            'oninput="FormulaPicker._mapConst(\'' + esc(symKey) + '\',this.value,true)" ' +
            'style="' + sel + 'flex:0 0 96px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:600;" />' +
          '<button type="button" style="border:none;background:none;color:#2563eb;font-size:12px;cursor:pointer;padding:0;flex-shrink:0;" ' +
            'onclick="FormulaPicker._mapParam(\'' + esc(symKey) + '\',\'\')">改回参数映射</button>' +
          '</div>';
      }

      function resultRowHtml(ed) {
        return '<tr>' +
          '<td style="' + td + 'width:88px;padding-right:8px;">' + ed.keyHtml + '</td>' +
          '<td style="' + td + 'padding-right:16px;max-width:180px;">' + ed.meaningHtml + '</td>' +
          '<td style="' + td + '"><span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#059669;">' +
            '<span style="width:6px;height:6px;border-radius:50%;background:#10b981;flex-shrink:0;"></span>' +
            '自动绑定 · ' + esc(opts.targetName || '当前参数') +
          '</span></td></tr>';
      }

      var rows = '';
      // 等号左侧结果：只读自动绑定，不要求再选参数
      var resultKeys = Object.keys(results);
      var renderedResult = {};
      if (resultKeys.length) {
        resultKeys.forEach(function (rk) {
          var leftSym = null;
          var leftIdx = -1;
          for (var si = 0; si < syms.length; si++) {
            if (syms[si].key === rk) { leftSym = syms[si]; leftIdx = si; break; }
          }
          if (leftSym) {
            st.mapping[leftSym.key] = resultBind();
            rows += resultRowHtml(symEditors(leftIdx, leftSym));
            renderedResult[rk] = true;
          }
        });
      }
      if (!resultKeys.length) {
        var exprLeft = String(v.humanExpr || v.normalExpr || v.sourceText || '');
        var eqAt = exprLeft.search(/[=＝]/);
        if (eqAt > 0) {
          var leftTok = normLabel(exprLeft.slice(0, eqAt));
          if (leftTok && !/^[0-9.]+$/.test(leftTok) && !/[{|]/.test(leftTok)) {
            st.mapping[leftTok] = resultBind();
            rows += resultRowHtml(symEditors(-1, { key: leftTok, meaning: '公式结果' }));
          }
        }
      }

      rows += syms.map(function (sym, symIdx) {
        if (results[sym.key] || renderedResult[sym.key]) return ''; // 已在上方结果行渲染
        var ed = symEditors(symIdx, sym);
        var m = st.mapping[sym.key] || { targetTest: curTest, targetKind: '', targetName: '', status: '未映射' };
        if (m.status === '公式结果') {
          st.mapping[sym.key] = resultBind();
          return resultRowHtml(ed);
        }
        var asConst = isConstSym(sym) || m.status === '常量' || m.targetKind === '常量';
        if (asConst) {
          if (isConstSym(sym) && !(m.status === '常量' || m.targetKind === '常量')) {
            m = { targetTest: '', targetKind: '常量', targetName: sym.constValue || suggestNamedConst(sym) || sym.key, status: '常量' };
            st.mapping[sym.key] = m;
          }
          var constOk = isNumericConst(m.targetName) || (!!m.targetName && isConstSym(sym));
          if (!constOk) unmappedCount++;
          return '<tr>' +
            '<td style="' + td + 'width:88px;padding-right:8px;">' + ed.keyHtml + '</td>' +
            '<td style="' + td + 'padding-right:16px;max-width:180px;">' + ed.meaningHtml + '</td>' +
            '<td style="' + td + '">' + constMapHtml(sym.key, m, sym) + '</td></tr>';
        }
        var mapped = !!m.targetName;
        if (!mapped) unmappedCount++;
        var pOpts = paramOptionsForTest(m.targetTest || curTest);
        var curTimes = 1;
        if (mapped && m.targetKind === '实测值') curTimes = inferTimes(m.targetName);
        if (mapped && isArraySym(sym) && m.targetKind === '实测值') arrTimes.push({ key: sym.key, times: curTimes });

        var valKey = m.targetKind === '规格参数' ? ('SPEC|' + m.targetName) : (m.targetKind ? (m.targetKind + '|' + m.targetName) : '');
        return '<tr>' +
          '<td style="' + td + 'width:88px;padding-right:8px;">' + ed.keyHtml + '</td>' +
          '<td style="' + td + 'padding-right:16px;max-width:180px;">' + ed.meaningHtml + '</td>' +
          '<td style="' + td + '">' +
            '<div style="display:flex;gap:8px;align-items:center;">' +
              '<select onchange="FormulaPicker._mapTest(\'' + esc(sym.key) + '\',this.value)" style="' + sel + 'flex:0 0 132px;max-width:132px;" title="所属试验项">' +
                tests.map(function (t) { return '<option value="' + esc(t) + '"' + (t === (m.targetTest || curTest) ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') +
              '</select>' +
              '<div style="flex:1;min-width:0;">' + paramSelectHtml(sym.key, m, pOpts, valKey) + '</div>' +
            '</div>' +
          '</td></tr>';
      }).join('');

      var v14Conflict = false;
      if (arrTimes.length > 1) {
        var firstT = arrTimes[0].times;
        v14Conflict = arrTimes.some(function (x) { return x.times !== firstT; });
      }
      var canSave = unmappedCount === 0 && !v14Conflict;

      return (
        '<div style="padding:14px 20px 12px;border-bottom:1px solid #f1f5f9;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">' +
          '<div style="min-width:0;">' +
            '<div style="font-weight:600;color:#0f172a;font-size:15px;line-height:1.3;">符号映射</div>' +
            '<div style="margin-top:4px;font-size:12px;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
              esc(f.name) +
              ' <span style="color:#cbd5e1;">·</span> ' +
              '<span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#94a3b8;">' + esc(f.id) + ' v' + f.currentVersion + '</span>' +
            '</div>' +
          '</div>' +
          '<button type="button" style="border:none;background:none;font-size:20px;line-height:1;color:#94a3b8;cursor:pointer;padding:0 2px;flex-shrink:0;" onclick="FormulaPicker.close()" aria-label="关闭">&times;</button>' +
        '</div>' +
        '<div style="padding:10px 20px;border-bottom:1px solid #f1f5f9;display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;font-size:12px;">' +
          '<code style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#334155;background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:3px 8px;">' + esc(v.humanExpr || v.normalExpr) + '</code>' +
          '<span style="color:#94a3b8;">绑定层级 <b style="color:#475569;font-weight:600;">' + bindingMode + '</b></span>' +
          (hasArray ? (v14Conflict
            ? '<span style="color:#dc2626;">测量次数不一致</span>'
            : '<span style="color:#059669;">测量次数一致</span>') : '') +
        '</div>' +
        '<div style="padding:4px 20px 8px;overflow-y:auto;flex:1;">' +
          '<table style="width:100%;border-collapse:collapse;">' +
            '<thead><tr>' +
              '<th style="' + th + 'width:88px;">符号</th>' +
              '<th style="' + th + 'width:38%;">参数名称</th>' +
              '<th style="' + th + '">映射</th>' +
            '</tr></thead>' +
            '<tbody>' + rows + '</tbody>' +
          '</table>' +
          '<div style="margin-top:6px;font-size:11px;color:#94a3b8;">符号与参数名称可直接修改，失焦后写入公式库（与公式库编辑页一致）。</div>' +
        '</div>' +
        '<div style="padding:12px 20px;border-top:1px solid #f1f5f9;display:flex;align-items:center;justify-content:space-between;gap:12px;">' +
          '<button type="button" style="border:1px solid #e2e8f0;background:#fff;color:#475569;border-radius:4px;padding:6px 12px;cursor:pointer;font-size:12px;" onclick="FormulaPicker._goBack()">返回</button>' +
          '<div style="display:flex;align-items:center;gap:10px;">' +
            (unmappedCount > 0
              ? '<span data-unmap-tip style="font-size:12px;color:#b45309;">还剩 ' + unmappedCount + ' 项未映射</span>'
              : (v14Conflict ? '<span style="font-size:12px;color:#dc2626;">测量次数冲突，无法保存</span>' : '<span data-unmap-tip style="font-size:12px;color:#059669;"></span>')) +
            '<button type="button" style="border:1px solid #e2e8f0;background:#fff;color:#475569;border-radius:4px;padding:6px 12px;cursor:pointer;font-size:12px;" onclick="FormulaPicker.close()">取消</button>' +
            '<button type="button" style="border:none;background:#2563eb;color:#fff;border-radius:4px;padding:6px 16px;cursor:pointer;font-size:12px;opacity:' + (canSave ? '1' : '.4') + ';" ' + (canSave ? '' : 'disabled') + ' onclick="FormulaPicker._commitMap(\'' + bindingMode + '\')">保存映射</button>' +
          '</div>' +
        '</div>'
      );
    }

    global.FormulaPicker._search = function (v) { st.q = v; paint(); };
    global.FormulaPicker._pick = function (id) { st.selectedId = id; paint(); };
    global.FormulaPicker._pickAndNext = function (id) {
      st.prevScreen = 'pick';
      st.selectedId = id; st.mapping = {}; initMappingFor(id); st.screen = 'map'; paint();
    };
    global.FormulaPicker._goPick = function () { st.screen = 'pick'; paint(); };
    global.FormulaPicker._goBack = function () {
      st.screen = st.prevScreen === 'new' ? 'new' : 'pick';
      paint();
    };
    global.FormulaPicker._goNew = function () { st.screen = 'new'; paint(); };
    global.FormulaPicker._updMapSym = function (idx, field, value) {
      var item = global.FormulaStore.get(st.selectedId);
      if (!item) return;
      var f = item.formula, v = item.currentVer || {};
      var syms = JSON.parse(JSON.stringify(v.symbols || []));
      if (!syms[idx]) return;
      var oldKey = syms[idx].key;
      var next = String(value == null ? '' : value).trim();
      if (field === 'key') {
        if (!next) { toast('符号不能为空'); paint(); return; }
        if (next !== oldKey) {
          for (var i = 0; i < syms.length; i++) {
            if (i !== idx && syms[i].key === next) { toast('符号「' + next + '」已存在'); paint(); return; }
          }
        }
        syms[idx].key = next;
      } else if (field === 'meaning') {
        syms[idx].meaning = next;
      } else {
        syms[idx][field] = next;
      }
      var human = String(v.humanExpr || '');
      var normal = String(v.normalExpr || '');
      if (field === 'key' && oldKey && next && next !== oldKey) {
        var escRe = oldKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        human = human.replace(new RegExp(escRe, 'g'), next);
        normal = normal.replace(new RegExp('\\|' + escRe + '\\}', 'g'), '|' + next + '}');
        if (st.mapping[oldKey]) {
          st.mapping[next] = st.mapping[oldKey];
          delete st.mapping[oldKey];
        }
      }
      if (field === 'meaning' && oldKey) {
        var pipe = '|' + oldKey + '}';
        var at = normal.indexOf(pipe);
        if (at > 0) {
          var open = normal.lastIndexOf('{', at);
          if (open >= 0) normal = normal.slice(0, open + 1) + next + normal.slice(at);
        }
      }
      var refs = global.FormulaStore.listRefs(f.id) || [];
      var strategy = refs.length ? 'sync_refs_overwrite' : 'overwrite';
      var res = global.FormulaStore.updateFormula(f.id, {
        name: f.name,
        standardNo: f.standardNo,
        clause: f.clause,
        note: f.note,
        sourceMode: v.sourceMode,
        sourceText: v.sourceText,
        sourceImage: v.sourceImage,
        normalExpr: normal,
        humanExpr: human,
        uncertain: v.uncertain,
        uncertainNote: v.uncertainNote,
        symbols: syms,
        asDraft: false
      }, strategy);
      if (!res || !res.ok) { toast((res && res.error) || '保存符号失败'); return; }
      paint();
    };
    global.FormulaPicker._nf = function (k, v) { st.nf[k] = v; };
    global.FormulaPicker._nfMode = function (m) {
      var nf = st.nf;
      if (nf.translateMode === 'system' && m !== nf.mode) {
        nf.translateMode = 'ai'; nf.normalExpr = ''; nf.humanExpr = ''; nf.symbols = []; nf.notice = ''; nf.sysText = '';
      }
      nf.sysError = '';
      nf.mode = m; paint();
    };
    global.FormulaPicker._nfSys = function () {
      var nf = st.nf;
      if (!nf.text.trim()) { toast('请输入公式原文'); return; }
      var res = global.FormulaSys.translate({ text: nf.text, standardNo: nf.standardNo, prevSymbols: nf.symbols, prevText: nf.sysText });
      if (!res.ok) { nf.sysError = '系统转译失败：' + res.error; paint(); return; }
      nf.sysError = '';
      nf.translateMode = 'system';
      nf.sysText = nf.text;
      nf.normalExpr = res.normalExpr;
      nf.humanExpr = res.humanExpr;
      nf.symbols = res.symbols;
      nf.notice = global.FormulaSys.summary(res).replace('请在下一步核对确认', '请核对确认').replace('需在下一步补充', '需补充');
      paint();
    };
    global.FormulaPicker._nfSym = function (i, k, v) {
      var nf = st.nf;
      if (!nf.symbols[i]) return;
      nf.symbols[i][k] = v;
      nf.normalExpr = global.FormulaSys.writeBack(nf.normalExpr, nf.symbols);
      var el = rootEl().querySelector('[data-nf-expr]');
      if (el) el.textContent = nf.normalExpr;
    };
    global.FormulaPicker._nfImg = function (inp) {
      var file = inp.files && inp.files[0];
      if (!file) return;
      global.FormulaAI.compressImage(file).then(function (u) { st.nf.image = u; paint(); })
        .catch(function (e) { toast(e.message || '图片处理失败'); });
    };
    global.FormulaPicker._nfPasteImg = function (file) {
      if (!file) return;
      global.FormulaAI.compressImage(file).then(function (u) {
        st.nf.image = u;
        paint();
        toast('已粘贴公式截图');
      }).catch(function (e) { toast(e.message || '图片处理失败'); });
    };
    if (pasteHandler) document.removeEventListener('paste', pasteHandler);
    pasteHandler = function (e) {
      if (st.screen !== 'new' || st.nf.mode !== 'image') return;
      var items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (var i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image/') === 0) {
          var file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            global.FormulaPicker._nfPasteImg(file);
          }
          break;
        }
      }
    };
    document.addEventListener('paste', pasteHandler);

    global.FormulaPicker._nfAi = function () {
      var nf = st.nf;
      if (nf.mode === 'text' && !nf.text.trim()) { toast('请输入公式原文'); return; }
      if (nf.mode === 'image' && !nf.image) { toast('请先上传或粘贴公式图片'); return; }
      nf.translating = true; nf.sysError = ''; paint();
      global.FormulaAI.translate({ mode: nf.mode, text: nf.text, imageDataUrl: nf.image, name: nf.name, standardNo: nf.standardNo, clause: nf.clause })
        .then(function (res) {
          nf.translating = false;
          nf.translateMode = 'ai'; nf.sysText = '';
          nf.normalExpr = res.data.normalExpr || '';
          nf.humanExpr = res.data.humanExpr || '';
          nf.symbols = (res.data.symbols || []).map(function (s) { s.confirmed = true; return s; });
          nf.notice = '已完成转译，请核对下方转译结果';
          paint();
        }).catch(function (e) { nf.translating = false; paint(); toast('转译失败：' + (e.message || e)); });
    };
    global.FormulaPicker._nfCommit = function () {
      var nf = st.nf;
      if (!nf.name.trim() || !nf.normalExpr) { toast(nf.mode === 'text' && global.FormulaSys ? '请先填写名称并完成转译' : '请先填写名称并完成 AI 转译'); return; }
      if (nf.translateMode === 'system') {
        if (nf.text !== nf.sysText) { toast('公式原文已修改，请重新转译'); return; }
        var lack = nf.symbols.filter(function (s) { return !global.FormulaSys.cleanMeaning(s.meaning); });
        if (lack.length) { toast('请补充符号 ' + lack.map(function (s) { return s.key; }).join('、') + ' 的业务含义'); return; }
        nf.symbols.forEach(function (s) { s.meaning = global.FormulaSys.cleanMeaning(s.meaning); s.unit = String(s.unit || '').trim(); s.confirmed = true; });
        nf.normalExpr = global.FormulaSys.writeBack(nf.normalExpr, nf.symbols);
      }
      var created = global.FormulaStore.create({
        name: nf.name.trim(),
        standardNo: nf.standardNo.trim(),
        clause: nf.clause.trim(),
        sourceMode: nf.mode,
        sourceText: nf.text,
        sourceImage: nf.image,
        normalExpr: nf.normalExpr,
        humanExpr: nf.humanExpr,
        symbols: nf.symbols,
        translateMode: nf.translateMode,
        asDraft: false
      });
      st.selectedId = created.formula.id;
      st.mapping = {};
      initMappingFor(st.selectedId);
      st.prevScreen = 'new';
      st.screen = 'map';
      toast('已入库公式 ' + created.formula.id + '，请完成符号映射');
      paint();
    };
    global.FormulaPicker._mapTest = function (symKey, t) {
      st.mapping[symKey] = { targetTest: t, targetKind: '', targetName: '', status: '未映射' };
      paint();
    };
    global.FormulaPicker._mapConst = function (symKey, val, quiet) {
      var v = String(val == null ? '' : val).trim();
      st.mapping[symKey] = { targetTest: '', targetKind: '常量', targetName: v, status: '常量' };
      if (!quiet) paint();
      else {
        /* 输入过程中只更新未映射计数：重绘会抢焦点，改为轻量刷底部状态 */
        var btn = rootEl().querySelector('button[onclick*="_commitMap"]');
        var tip = rootEl().querySelector('[data-unmap-tip]');
        var item = global.FormulaStore.get(st.selectedId);
        var verQ = (item && item.currentVer) || {};
        var syms = verQ.symbols || [];
        var results = detectResultKeys(verQ, syms);
        var left = 0;
        syms.forEach(function (sym) {
          if (!sym || !sym.key || results[sym.key]) return;
          var m = st.mapping[sym.key];
          if (isConstSym(sym) || (m && (m.status === '常量' || m.targetKind === '常量'))) {
            if (!isNumericConst(m && m.targetName) && !(m && m.targetName && isConstSym(sym))) left++;
            return;
          }
          if (!(m && m.targetName)) left++;
        });
        if (tip) tip.textContent = left > 0 ? ('还剩 ' + left + ' 项未映射') : '';
        if (btn) {
          btn.disabled = left > 0;
          btn.style.opacity = left > 0 ? '.4' : '1';
        }
      }
    };
    global.FormulaPicker._mapParam = function (symKey, vk) {
      var curT = (st.mapping[symKey] && st.mapping[symKey].targetTest) || curTest;
      if (!vk) { st.mapping[symKey] = { targetTest: curT, targetKind: '', targetName: '', status: '未映射' }; paint(); return; }
      if (vk === 'CONST|' || vk.indexOf('CONST|') === 0) {
        var item0 = global.FormulaStore.get(st.selectedId);
        var sym0 = null;
        ((((item0 && item0.currentVer) || {}).symbols) || []).forEach(function (s) {
          if (s && s.key === symKey) sym0 = s;
        });
        var guess = (vk.length > 6 ? vk.slice(6) : '') || suggestNamedConst(sym0 || { key: symKey }) || '';
        st.mapping[symKey] = { targetTest: '', targetKind: '常量', targetName: guess, status: '常量' };
        paint();
        return;
      }
      var parts = vk.split('|');
      var kind = parts[0] === 'SPEC' ? '规格参数' : parts[0];
      var name = parts.slice(1).join('|');
      st.mapping[symKey] = { targetTest: kind === '规格参数' ? '' : curT, targetKind: kind, targetName: name, status: '已映射' };
      paint();
    };
    global.FormulaPicker._commitMap = function (bindingMode) {
      var item = global.FormulaStore.get(st.selectedId);
      if (!item) return;
      var f = item.formula, v = item.currentVer;
      /* 提交前把 mapping 键对齐到当前符号表（Dc→D_c），并补齐结果/常量行 */
      if (global.FormulaStore.reconcileSymbols) global.FormulaStore.reconcileSymbols(f.id);
      item = global.FormulaStore.get(f.id) || item;
      v = item.currentVer || v;
      var syms = (v && v.symbols) || [];
      var results = detectResultKeys(v, syms);
      function normK(k) { return String(k || '').replace(/_/g, '').toLowerCase(); }
      function findOld(key) {
        if (st.mapping[key]) return st.mapping[key];
        var nk = normK(key), hit = null;
        Object.keys(st.mapping || {}).forEach(function (ok) {
          if (!hit && normK(ok) === nk) hit = st.mapping[ok];
        });
        return hit;
      }
      var aligned = {};
      var patchedSyms = JSON.parse(JSON.stringify(syms));
      var needPatch = false;
      patchedSyms.forEach(function (sym) {
        if (!sym || !sym.key) return;
        if (results[sym.key]) {
          aligned[sym.key] = resultBind();
          return;
        }
        var old = findOld(sym.key);
        if (old && (old.status === '常量' || old.targetKind === '常量') && isNumericConst(old.targetName)) {
          aligned[sym.key] = { targetTest: '', targetKind: '常量', targetName: String(old.targetName).trim(), status: '常量' };
          if (!isConstSym(sym) || String(sym.constValue || '') !== aligned[sym.key].targetName) {
            sym.kind = '数值';
            sym.defaultType = '常量';
            sym.constValue = aligned[sym.key].targetName;
            needPatch = true;
          }
          return;
        }
        if (isConstSym(sym)) {
          aligned[sym.key] = { targetKind: '常量', targetName: sym.constValue || sym.key, status: '常量' };
          return;
        }
        if (old && old.targetName && old.status !== '公式结果') aligned[sym.key] = old;
        else aligned[sym.key] = { targetTest: curTest, targetKind: '', targetName: '', status: '未映射' };
      });
      if (needPatch && global.FormulaStore.patchSymbols) {
        global.FormulaStore.patchSymbols(f.id, patchedSyms);
        item = global.FormulaStore.get(f.id) || item;
        v = item.currentVer || v;
        syms = (v && v.symbols) || patchedSyms;
      }
      /* 保留符号表外的结果 token（仅展示用） */
      Object.keys(st.mapping || {}).forEach(function (k) {
        if (!aligned[k] && st.mapping[k] && st.mapping[k].status === '公式结果') aligned[k] = st.mapping[k];
      });
      st.mapping = aligned;
      var allMapped = syms.every(function (sym) {
        if (!sym || !sym.key) return true;
        if (results[sym.key]) return true;
        var m = aligned[sym.key];
        if (isConstSym(sym) || (m && (m.status === '常量' || m.targetKind === '常量'))) {
          return !!(m && (isNumericConst(m.targetName) || m.targetName));
        }
        return !!(m && (m.status === '公式结果' || m.targetName));
      });
      /* 条件映射多条规则共用同一 targetName 时，必须带 ruleId，否则后写覆盖前写 → 引用数变 0 */
      var refKey = curSample + '|' + curTest + '|' + (opts.slot || '公式') + '|' + (opts.targetName || '未命名');
      if (opts.ruleId) refKey += '|' + opts.ruleId;
      else if (opts.slot === '控制参数条件映射') refKey += '|f:' + f.id;
      var prev = opts.current || null;
      if (prev && prev.refKey && prev.refKey !== refKey && global.FormulaStore.removeRef) {
        global.FormulaStore.removeRef(prev.refKey);
      } else if (prev && prev.formulaId && prev.formulaId !== f.id && opts.ruleId && global.FormulaStore.removeRef) {
        var legacyKey = curSample + '|' + curTest + '|' + (opts.slot || '公式') + '|' + (opts.targetName || '未命名');
        if (legacyKey !== refKey) global.FormulaStore.removeRef(legacyKey);
      }
      /* 清掉同试验同参数的其它 sampleName 旧引用，避免 listRefs 命中过期「待补映射」 */
      if (global.FormulaStore.listRefs && global.FormulaStore.removeRef) {
        global.FormulaStore.listRefs(f.id).forEach(function (r) {
          if (!r || r.refKey === refKey) return;
          if (r.targetName === (opts.targetName || '未命名') && r.testItemName === curTest && r.slot === (opts.slot || '计算参数')) {
            global.FormulaStore.removeRef(r.refKey);
          }
        });
      }
      global.FormulaStore.upsertRef({
        refKey: refKey,
        formulaId: f.id,
        version: f.currentVersion,
        sampleName: curSample,
        testItemName: curTest,
        slot: opts.slot || '计算参数',
        targetName: opts.targetName || '未命名',
        status: allMapped ? '有效' : '待补映射',
        mapping: aligned,
        ruleId: opts.ruleId || ''
      });
      close();
      if (onDone) {
        onDone({
          formulaId: f.id,
          version: f.currentVersion,
          formulaName: f.name,
          normalExpr: v.normalExpr,
          humanExpr: v.humanExpr,
          binding: bindingMode,
          mapping: aligned,
          refKey: refKey,
          ruleId: opts.ruleId || '',
          formula: '[' + f.id + ' v' + f.currentVersion + '] ' + f.name + '：' + (v.humanExpr || v.normalExpr)
        });
      }
    };

    paint();
  }

  global.FormulaPicker = { open: open, close: close };
})(typeof window !== 'undefined' ? window : globalThis);
