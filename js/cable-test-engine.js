/**
 * 电缆试验项 · 配置驱动引擎（无 DOM）
 * 读取「样品数据」试验项抽屉的同一份配置（种子 + TIDPersist 存档），
 * 展开成 样品 × 相别 × 试样 的数据行，并实时求预设值、计算值、标称值和结果判定。
 * 依赖：sample-data-store / entrust-mock / formula-library-store / test-item-*。
 */
(function (global) {
  'use strict';

  var STORE_KEY = 'lims-cable-test-values-v1';
  /* 退回重审演示：首个样品红相的断裂伸长率贴近限值，041001-01 恰为中间值，改这一格即可带动中间值和结论 */
  var DEMO = { code: 'SC2026/0410', test: 'lhjx_insul', specimen: '041001-01', field: '断裂时标距长度',
    before: ['60.8', '57.6', '58.8', '62.4', '63.6'], after: '59.4' };
  /* 跨试验项影响演示：铜带宽度贴近 S_m = 10 的分档，外护套最小厚度 2.16 落在两档判定限值（2.12 / 2.20）之间 */
  var IMPACT_DEMO = { code: 'SC2026/0430', up: 'jgcc2', down: 'jgcc3b', sub: '非金属护套厚度测量', specimen: '043001-01',
    field: '铜带宽度 1', small: '50.3', large: '51.3', tester: '李四', detectTime: '2026-12-28 15:10', editTime: '2026-12-30 10:20' };
  function impactDemoValue(testCode, name, times) {
    if (testCode === IMPACT_DEMO.up) {
      if (/^铜带宽度/.test(name)) return '49.8';
      if (/^搭盖宽度/.test(name)) return '10.0';
    }
    if (testCode === IMPACT_DEMO.down && /^外护套各/.test(name) && times === 6) return '2.16|2.24|2.31|2.27|2.35|2.22';
    return '';
  }

  /* ── 基础工具 ─────────────────────────────────────────── */
  function str(v) { return v == null ? '' : String(v); }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function blank(v) { return v == null || String(v).trim() === ''; }
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (blank(v)) return null;
    var s = String(v).trim();
    if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
    return Number(s);
  }
  function clean(n) { return Number(Number(n).toPrecision(12)); }
  function hash(s) {
    var h = 7; s = str(s);
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003;
    return h;
  }
  function key(s) { return str(s).replace(/\s+/g, '').replace(/（/g, '(').replace(/）/g, ')'); }
  function testKey(s) { return key(s).replace(/[—–-]/g, '-'); }
  var SUBS = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
    'ₐ': 'a', 'ₑ': 'e', 'ₕ': 'h', 'ᵢ': 'i', 'ⱼ': 'j', 'ₖ': 'k', 'ₗ': 'l', 'ₘ': 'm', 'ₙ': 'n',
    'ₒ': 'o', 'ₚ': 'p', 'ᵣ': 'r', 'ₛ': 's', 'ₜ': 't', 'ᵤ': 'u', 'ᵥ': 'v', 'ₓ': 'x' };
  function symKey(s) {
    return str(s).replace(/[₀-₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ]/g, function (c) { return SUBS[c] || c; }).replace(/[_,\s]/g, '');
  }
  function label(p) {
    var name = str(p.name), sym = str(p.symbol).trim();
    if (sym && name.indexOf(sym) < 0) name += sym;
    return name + (p.unit ? '(' + p.unit + ')' : '');
  }
  function stripUnit(s) { return key(s).replace(/\([^()]*\)$/, ''); }

  /* ── 修约 ─────────────────────────────────────────────── */
  function roundNum(v, cfg) {
    if (v == null || !isFinite(v)) return null;
    if (!cfg || !cfg.mode) return clean(v);
    var mode = cfg.mode;
    if (mode === '直接取值') return num(cfg.direct);
    var sign = v < 0 ? -1 : 1, n = Math.abs(clean(v));
    if (mode === '指定间隔修约') {
      var iv = num(cfg.interval) || 0.01;
      return clean(sign * Math.round(clean(n / iv)) * iv);
    }
    var d = Math.max(0, Math.min(10, parseInt(cfg.digits, 10) || 0));
    var f = Math.pow(10, d), s = clean(n * f), fl = Math.floor(s), fr = clean(s - fl), out;
    if (mode === '四舍五入') out = fr >= 0.5 ? fl + 1 : fl;
    else if (/全进位/.test(mode)) out = v < 0 ? fl : (fr > 0 ? fl + 1 : fl);
    else if (/全舍弃/.test(mode)) out = fl;
    else out = fr > 0.5 ? fl + 1 : fr < 0.5 ? fl : (fl % 2 === 0 ? fl : fl + 1);
    return clean(sign * out / f);
  }
  function fmtNum(v, cfg) {
    if (v == null) return '';
    if (cfg && cfg.mode && cfg.mode !== '直接取值' && cfg.mode !== '指定间隔修约' && cfg.digits != null && cfg.digits !== '') {
      return Number(v).toFixed(Math.max(0, Math.min(10, parseInt(cfg.digits, 10) || 0)));
    }
    return String(clean(v));
  }

  /* ── 比较 ─────────────────────────────────────────────── */
  function same(a, b) {
    var x = num(a), y = num(b);
    if (x != null && y != null) return clean(x) === clean(y);
    return str(a).trim() === str(b).trim();
  }
  function splitList(v) {
    if (Array.isArray(v)) return v.map(str).filter(function (s) { return s !== ''; });
    return str(v).split(/[、,，;；|]/).map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function compare(a, op, b) {
    op = str(op).trim();
    if (op === 'is null') return blank(a);
    if (op === 'is not null') return !blank(a);
    if (blank(a)) return null;
    if (/^(符合|包含|in)$/.test(op)) return splitList(b).some(function (t) { return same(a, t); });
    if (/^(不符合|不包含|not in)$/.test(op)) return !splitList(b).some(function (t) { return same(a, t); });
    if (op === '=' || op === '==') return same(a, b);
    if (op === '!=' || op === '≠') return !same(a, b);
    var x = num(a);
    if (op === 'between') {
      var r = str(b).split(/[,，~～、]/).map(num);
      if (x == null || r.length < 2 || r[0] == null || r[1] == null) return null;
      return x >= r[0] && x <= r[1];
    }
    var y = num(b);
    if (x == null || y == null) return null;
    x = clean(x); y = clean(y);
    switch (op) {
      case '<': return x < y;
      case '≤': case '<=': return x <= y;
      case '>': return x > y;
      case '≥': case '>=': return x >= y;
    }
    return null;
  }
  /* 三值逻辑：true / false / null(待定) / 'skip'(不适用) */
  function and3(list) {
    var live = list.filter(function (x) { return x !== 'skip'; });
    if (!live.length) return 'skip';
    if (live.indexOf(false) >= 0) return false;
    return live.indexOf(null) >= 0 ? null : true;
  }
  function or3(list) {
    var live = list.filter(function (x) { return x !== 'skip'; });
    if (!live.length) return 'skip';
    if (live.indexOf(true) >= 0) return true;
    return live.indexOf(null) >= 0 ? null : false;
  }
  function join3(items, evalFn) {
    var groups = [], cur = [];
    items.forEach(function (it, i) {
      if (i > 0 && /^(or|或)$/i.test(str(it.join))) { groups.push(and3(cur)); cur = []; }
      cur.push(evalFn(it));
    });
    groups.push(and3(cur));
    return or3(groups);
  }
  function ruleHit(rule, evalFn) {
    var ifs = rule.ifs || [];
    if (!ifs.length) return true;
    if (/任一/.test(rule.logic || '')) return or3(ifs.map(evalFn)) === true;
    if (/所有/.test(rule.logic || '')) return and3(ifs.map(evalFn)) === true;
    return join3(ifs, evalFn) === true;
  }

  /* ── 表达式求值 ───────────────────────────────────────── */
  function sumOf() { return Array.prototype.reduce.call(arguments, function (a, b) { return a + b; }, 0); }
  var FUNCS = {
    sqrt: Math.sqrt, cbrt: Math.cbrt, ln: Math.log, lg: Math.log10, log10: Math.log10, abs: Math.abs,
    log: function (x, b) { return b == null ? Math.log10(x) : Math.log(x) / Math.log(b); },
    max: Math.max, min: Math.min, sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, pow: Math.pow, power: Math.pow,
    asin: Math.asin, acos: Math.acos, atan: Math.atan, floor: Math.floor, ceil: Math.ceil,
    round: function (x, d) { var f = Math.pow(10, d || 0); return Math.round(x * f) / f; },
    sum: sumOf, avg: function () { return sumOf.apply(null, arguments) / arguments.length; }
  };
  FUNCS.average = FUNCS.mean = FUNCS.avg;
  var FUNC_RE = new RegExp('^(' + Object.keys(FUNCS).sort(function (a, b) { return b.length - a.length; }).join('|') + ')(?![A-Za-z0-9_])', 'i');
  function evalTokens(tokens) {
    var i = 0;
    function peek() { return tokens[i]; }
    function isOp(o) { var t = tokens[i]; return t && t.t === 'op' && t.v === o; }
    function eat(o) { if (!isOp(o)) throw new Error('公式缺少 ' + o); i++; }
    function expr() {
      var v = term();
      while (isOp('+') || isOp('-')) { var o = tokens[i++].v, r = term(); v = o === '+' ? v + r : v - r; }
      return v;
    }
    function term() {
      var v = unary();
      for (;;) {
        if (isOp('*') || isOp('/')) { var o = tokens[i++].v, r = unary(); v = o === '*' ? v * r : v / r; }
        else if (peek() && (peek().t !== 'op' || isOp('('))) v = v * unary();   // 隐式乘法 2π
        else return v;
      }
    }
    function unary() {
      if (isOp('-')) { i++; return -unary(); }
      if (isOp('+')) { i++; return unary(); }
      if (isOp('√')) { i++; return Math.sqrt(unary()); }
      return power();
    }
    function power() {
      var b = post();
      if (isOp('^')) { i++; return Math.pow(b, unary()); }
      return b;
    }
    function post() {
      var v = atom();
      while (isOp('%')) { i++; v = v / 100; }
      return v;
    }
    function atom() {
      var t = tokens[i++];
      if (!t) throw new Error('公式不完整');
      if (t.t === 'num') return t.v;
      if (t.t === 'var') return t.get();
      if (t.t === 'fn') {
        if (!isOp('(')) return FUNCS[t.v](unary());
        i++;
        var args = [expr()];
        while (isOp(',')) { i++; args.push(expr()); }
        eat(')');
        return FUNCS[t.v].apply(null, args);
      }
      if (t.v === '(') { var v = expr(); eat(')'); return v; }
      throw new Error('公式无法解析');
    }
    var out = expr();
    if (i < tokens.length) throw new Error('公式无法解析');
    return out;
  }
  /** names: [{s, ref}] 按长度降序；resolveBrace(meaning, key) */
  function tokenize(src, names, resolveBrace) {
    var s = str(src), out = [], i = 0;
    var MAP = { '×': '*', '·': '*', '÷': '/', '−': '-', '–': '-', '（': '(', '）': ')', '[': '(', ']': ')', '，': ',' };
    while (i < s.length) {
      var c = s.charAt(i);
      if (/\s/.test(c)) { i++; continue; }
      if (c === '{') {
        var end = s.indexOf('}', i);
        if (end < 0) throw new Error('公式缺少 }');
        var body = s.slice(i + 1, end), bar = body.indexOf('|');
        var bk = (bar < 0 ? body : body.slice(bar + 1)).trim();
        out.push({ t: 'var', sym: bk, ref: resolveBrace(bar < 0 ? '' : body.slice(0, bar).trim(), bk) });
        i = end + 1; continue;
      }
      var hit = null;
      for (var k = 0; k < names.length; k++) {
        var n = names[k].s;
        if (s.substr(i, n.length) !== n) continue;
        var nx = s.charAt(i + n.length);
        if (/[A-Za-z0-9_]$/.test(n) && /[A-Za-z0-9_]/.test(nx)) continue;
        hit = names[k]; break;
      }
      if (hit) {
        i += hit.s.length;
        /* 符号后跟的单位括号与配置不一致时一并吞掉 */
        if (!/\)$/.test(hit.s) && s.charAt(i) === '(') {
          var close = s.indexOf(')', i);
          var inner = close > 0 ? s.slice(i + 1, close) : '';
          if (close > 0 && /^[A-Za-zμΩ℃%²³\/\u4e00-\u9fa5]+$/.test(inner) && !names.some(function (q) { return q.s === inner; })) i = close + 1;
        }
        out.push({ t: 'var', tok: hit.s, ref: hit.ref });
        continue;
      }
      var rest = s.slice(i), m;
      if ((m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+(?![A-Za-z_]))?/.exec(rest))) { out.push({ t: 'num', v: Number(m[0]) }); i += m[0].length; continue; }
      if ((m = FUNC_RE.exec(rest))) { out.push({ t: 'fn', v: m[0].toLowerCase() }); i += m[0].length; continue; }
      if (c === 'π') { out.push({ t: 'num', v: Math.PI }); i++; continue; }
      if (c === 'e') { out.push({ t: 'num', v: Math.E }); i++; continue; }
      if (c === '*' && s.charAt(i + 1) === '*') { out.push({ t: 'op', v: '^' }); i += 2; continue; }
      var o = MAP[c] || c;
      if ('+-*/^()%,√'.indexOf(o) >= 0) { out.push({ t: 'op', v: o }); i++; continue; }
      throw new Error('公式中的「' + (/^[^+\-*/()×÷\s]+/.exec(rest) || [c])[0] + '」找不到对应参数');
    }
    return out;
  }

  /* ── 公式库缓存 ───────────────────────────────────────── */
  var formulaCache = {};
  function formulaOf(id) {
    if (!(id in formulaCache)) {
      try { formulaCache[id] = global.FormulaStore ? FormulaStore.get(id) : null; } catch (e) { formulaCache[id] = null; }
    }
    return formulaCache[id];
  }
  var RES = { 'μΩ': 1e-6, 'µΩ': 1e-6, 'uΩ': 1e-6, 'mΩ': 1e-3, 'Ω': 1, 'kΩ': 1e3, 'MΩ': 1e6 };
  function unitFactor(from, to) {
    from = str(from).trim(); to = str(to).trim();
    if (from === to || !RES[from] || !RES[to]) return 1;
    return RES[from] / RES[to];
  }

  /* ── 配置装载 ─────────────────────────────────────────── */
  function loadConfigs(sampleId, modelCode) {
    var st = global.SampleDataStore, sample = st && st.getSample(sampleId);
    if (!sample || !global.TID || !TID.loadConfig) return [];
    var model = st.modelOf(sample, modelCode);
    var tests = clone(st.testsOf(sample, modelCode));
    var m = model ? Object.assign({}, model, { tests: tests }) : null;
    var s = model ? sample : Object.assign({}, sample, { tests: tests });
    var ctx = { catName: '', path: '', sampleName: sample.name, modelName: modelCode || '', tests: tests,
      sample: s, model: m, sampleId: sampleId, modelCode: model ? model.code : '' };
    if (global.TIDPersist && TIDPersist.listSaved) {
      var codes = tests.map(function (t) { return t.code || (TID.PRESET[t.name] || {}).code || t.name; });
      TIDPersist.listSaved(ctx).forEach(function (sv) {
        if (codes.indexOf(sv.code || sv.name) >= 0) return;
        if (tests.some(function (t) { return testKey(t.name) === testKey(sv.name); })) return;
        if (!sv._added && !/^sys\d+/.test(sv.code || '') && !/_\d+$/.test(sv.code || '')) return;
        codes.push(sv.code);
        tests.push({ name: sv.name, code: sv.code, category: (sv.categories || []).join('、'), req: sv.req || '', on: sv.enabled !== false });
      });
    }
    return tests.map(function (t, i) {
      try { return TID.loadConfig(ctx, i); } catch (e) { if (global.console) console.warn('试验配置装载失败：' + t.name, e); return null; }
    }).filter(function (c) { return c && c.enabled !== false; });
  }

  function specDefs(sample, model, values) {
    var defs = (sample && sample.sampleSpecs) || [];
    return ((model && model.specs) || []).map(function (sp, i) {
      var raw = str(sp.title || sp.name).replace(/^规格参数\d+[:：]/, '').trim();
      var d = defs.filter(function (x) { return raw.indexOf(x.name) === 0; })[0] || defs[i] || {};
      var unit = d.unit || ((/\(([^()]*)\)\s*$/.exec(raw) || [])[1] || '');
      return { label: raw.replace(/\s+/g, ''), name: d.name || sp.name || raw, symbol: d.symbol || '', unit: unit,
        value: str((values || [])[i]) };
    });
  }

  /* ── 演示实测值 ───────────────────────────────────────── */
  var R20 = { 25: .727, 35: .524, 50: .387, 70: .268, 95: .193, 120: .153, 150: .124, 185: .0991, 240: .0754, 300: .0601, 400: .047, 500: .0366, 630: .0283, 800: .0221, 1000: .0176 };
  var DIA = { 25: 6.0, 35: 7.0, 50: 8.1, 70: 9.7, 95: 11.5, 120: 12.9, 150: 14.3, 185: 16.0, 240: 18.4, 300: 20.6, 400: 23.4, 500: 26.4, 630: 30.6 };
  function wireCount(S) { return S <= 50 ? 7 : S <= 95 ? 19 : S <= 150 ? 19 : S <= 185 ? 37 : S <= 300 ? 37 : 61; }
  function demoValue(p, S, r, k, testCode) {
    var n = p.name || '', j = (r % 5) - 2, w = [0, 0.06, -0.05, 0.1, 0.03, -0.02][k % 6];
    function f(v, d) { return v.toFixed(d); }
    if (n === '试样长度') return '1.00';
    if (n === '试验温度') return f(22 + (r % 3) * 0.5, 1);
    if (n === '正向测量' || n === '反向测量') {
      var base = (R20[S] || 17 / S) * 1000 * (0.965 + (r % 3) * 0.004) * (1 + 0.00393 * (2 + (r % 3) * 0.5));
      return f(base + (n === '正向测量' ? 0.12 : -0.12), 2);
    }
    if (n === '导体单丝根数') return String(wireCount(S));
    if (n === '导体直径') return f((DIA[S] || Math.sqrt(4 * S / Math.PI) * 1.05) + (r % 3) * 0.05, 2);
    if (n === '绝缘各测量点厚度') return f(3.45 + w * 1.5 + (r % 3) * 0.02, 2);
    if (n === '铜带厚度') return f(0.10 + (k === 1 ? 0.01 : 0), 2);
    if (/^铜带宽度/.test(n)) return f(40 + (Number(n.slice(-1)) % 3) * 0.1, 1);
    if (/^搭盖宽度/.test(n)) return f(7.6 + (Number(n.slice(-1)) % 4) * 0.2, 1);
    if (/根数/.test(n) && /屏蔽|金属带/.test(n)) return '2';
    if (/^外护套各/.test(n)) return f(1.0 + 0.035 * (2.2 * (Math.sqrt(S) * 1.15 + 15)) + 0.25 + (testCode === 'jgcc3b' ? 0.4 : 0) + w, 2);
    if (/原始标距|施加负荷前标距/.test(n)) return '20.0';
    if (/^(试样|试片)宽度/.test(n)) return f(4.0 + (r % 2) * 0.1, 1);
    if (/^(试样|试片)厚度/.test(n)) return f(1.0 + [0, 0.1, 0][k % 3] + (r % 3 === 2 ? 0.1 : 0), 1);
    if (n === '断裂时最大力') return f((testCode === 'lhjx_sheath' ? 68 : 84) + j * 1.7 + (r % 3) * 2.3, 1);
    if (n === '断裂时标距长度') return f((testCode === 'lhjx_sheath' ? 72 : 112) + j * 2.4 + (r % 3), 1);
    if (/施加负荷15min/.test(n)) return f(34 + j * 0.6, 1);
    if (n === '冷却后标距') return f(20.8 + (r % 3) * 0.2, 1);
    if (n === '处理后标志间长') return f(197.2 + (r % 3) * 0.4, 1);
    if (n === '钢带实测厚度') return f(0.51 + k * 0.01, 2);
    if (n === '铠装宽度') return '35.0';
    if (/^钢带间隙宽度/.test(n)) return f(10 + Number(n.slice(-1)) * 0.4, 1);
    return '';
  }

  /* ── 存档 ─────────────────────────────────────────────── */
  /* 演示单的修改只在本轮演示内保留，关掉标签页即失效 */
  function boxOf(temp) { return temp && global.sessionStorage ? global.sessionStorage : global.localStorage; }
  function readStore(temp) {
    try { return JSON.parse(boxOf(temp).getItem(STORE_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function writeStore(db, temp) {
    try { boxOf(temp).setItem(STORE_KEY, JSON.stringify(db)); } catch (e) { /* 原型忽略 */ }
  }

  var KIND = { '预设值': 'preset', '控制参数': 'preset', preset: 'preset', '实测值': 'measured', '测量参数': 'measured', measured: 'measured',
    '计算值': 'computed', '计算参数': 'computed', computed: 'computed', '标称值': 'nominal', nominal: 'nominal',
    '规格参数': 'spec', spec: 'spec' };

  function levelOf(bind, hasPhase) {
    if (bind === '试样') return 'row';
    if (bind === '样段') return 'seg';
    if (bind === '线芯') return hasPhase ? 'core' : 'sample';
    return 'sample';
  }
  function scopeOf(level, row) {
    if (level === 'row') return row.specimen;
    if (level === 'seg') return row.si + '/' + row.ci + '/' + row.gi;
    if (level === 'core') return row.si + '/' + row.ci;
    return String(row.si);
  }

  /**
   * opts: { code, idx, sampleId, modelCode, specValues, qty, name, unit, acceptDate, ephemeral }
   */
  function createSession(opts) {
    var st = global.SampleDataStore, sample = st.getSample(opts.sampleId);
    var model = st.modelOf(sample, opts.modelCode) || (sample.models || [])[0] || null;
    var modelCode = model ? model.code : '';
    var specs = specDefs(sample, model, opts.specValues);
    var S = num((specs[0] || {}).value) || 95;
    var qty = Math.max(1, Math.min(10, parseInt(opts.qty, 10) || 1));
    var tail = (str(opts.code).split('/').pop() || '0000');
    var sampleNos = [];
    for (var q = 1; q <= qty; q++) sampleNos.push({ no: 'DLWZ' + tail + pad(q + (opts.idx || 0) * 10), short: tail + pad(q + (opts.idx || 0) * 10) });
    var isImpactDemo = opts.code === IMPACT_DEMO.code;
    var storeId = opts.code + '|' + (opts.idx || 0) + '|' + modelCode + (isImpactDemo ? '|impact1' : '');
    var saved = opts.ephemeral ? {} : (readStore(isImpactDemo)[storeId] || {});
    var sess = {
      code: opts.code, sampleId: opts.sampleId, modelCode: modelCode, modelName: model ? model.name : '',
      name: opts.name || sample.name, masterName: sample.name, specs: specs, qty: qty, unit: opts.unit || sample.unit || '',
      mark: st.markOf(opts.sampleId, modelCode, opts.specValues),
      specText: specs.map(function (s) { return s.value; }).filter(Boolean).join(' '),
      acceptDate: opts.acceptDate || '', receiveDate: opts.receiveDate || opts.acceptDate || '', sampleNos: sampleNos.map(function (s) { return s.no; }),
      values: saved.values || {}, manual: saved.manual || {}, reasons: saved.reasons || {}, syncedAt: saved.syncedAt || '', impact: saved.impact || {}, tests: []
    };
    var multi = sample.isCable && sample.cableStruct !== '单芯';
    var phases = (sample.phases && sample.phases.length) ? sample.phases : ['红', '黄', '绿'];

    loadConfigs(opts.sampleId, modelCode).forEach(function (cfg, ti) {
      var perCore = multi && cfg.coreMode && cfg.coreMode !== '整缆';
      var cores = !perCore ? [''] : cfg.coreMode === '随机选一芯' ? [phases[hash(opts.code + cfg.name) % phases.length]] : phases.slice();
      var per = cfg.makeSample ? Math.max(1, Math.min(50, parseInt(cfg.specimenQty, 10) || 1)) : 1;
      var segs = cfg.makeSample && cfg.segFlag ? Math.max(1, Math.min(10, parseInt(cfg.sampleSegments, 10) || 1)) : 1;
      var subs = cfg.hasSubItems === false ? [] : (cfg.subItems || []).map(function (s) { return s.name; }).filter(Boolean);
      var T = { key: cfg.code || cfg.name, name: cfg.name, cfg: cfg, index: ti, hasPhase: !!perCore, subs: subs, segs: segs,
        params: [], tables: [], rows: [] };
      function pick(groups, sub, field) {
        var out = [];
        (groups || []).forEach(function (g, gi) {
          var gs = g.sub || (subs.length ? subs[gi] : '');
          if (!subs.length || gs === sub) out = out.concat(g[field] || []);
        });
        return out;
      }
      var seq = sampleNos.map(function () { return 0; });
      (subs.length ? subs : ['']).forEach(function (sub, bi) {
        var tb = { sub: sub, index: bi, test: T, rows: [], measured: [], computed: [], nominal: [], preset: [],
          judgeKey: subs.length ? sub : '__self__' };
        tb.judge = (cfg.judges || {})[tb.judgeKey] || null;
        function add(kind, p) {
          if (!p || !p.name) return;
          var P = { kind: kind, cfg: p, name: p.name, symbol: str(p.symbol).trim(), unit: p.unit || '', label: label(p),
            id: kind + ':' + sub + ':' + p.name, table: tb, test: T };
          P.times = kind === 'measured' && (p.type || '数值') === '数值' ? Math.max(1, parseInt(p.times, 10) || 1) : 1;
          P.level = kind === 'measured' ? 'row' : kind === 'computed' ? levelOf(p.bind, T.hasPhase) : 'row';
          P.hidden = (kind === 'measured' || kind === 'computed') && p.visibility === 'never';
          tb[kind].push(P); T.params.push(P);
        }
        pick(cfg.measures, sub, 'params').forEach(function (p) { add('measured', p); });
        pick(cfg.calcs, sub, 'params').forEach(function (p) { add('computed', p); });
        pick(cfg.nominals, sub, 'items').forEach(function (p) { add('nominal', p); });
        (cfg.controls || []).forEach(function (c) {
          var cs = c.subItem && subs.indexOf(c.subItem) >= 0 ? c.subItem : '';
          if (subs.length && (cs ? cs !== sub : bi !== 0)) return;
          add('preset', c);
          T.params[T.params.length - 1].shared = !!subs.length && !cs;
        });
        sampleNos.forEach(function (sn, si) {
          cores.forEach(function (ph, ci) {
            for (var g = 0; g < segs; g++) for (var n = 0; n < per; n++) {
              var row = { si: si, ci: ci, gi: g, ni: n, sampleNo: sn.no, phase: ph, specimen: sn.short + '-' + pad(++seq[si]),
                table: tb, i: tb.rows.length, ri: T.rows.length };
              tb.rows.push(row); T.rows.push(row);
            }
          });
        });
        T.tables.push(tb);
      });
      T.itemJudge = subs.length ? (cfg.judges || {}).__item__ || null : null;
      /* 未指定子项的预设值：放在引用它的那张子表上方 */
      if (subs.length > 1) {
        T.tables[0].preset.slice().forEach(function (P) {
          if (!P.shared) return;
          var host = T.tables.filter(function (tb) {
            var txt = JSON.stringify([tb.computed.map(function (x) { return x.cfg; }), tb.preset.filter(function (x) { return !x.shared; }).map(function (x) { return x.cfg; })]);
            return (P.symbol && txt.indexOf(P.symbol) >= 0) || txt.indexOf(P.name) >= 0;
          })[0];
          if (host && host !== T.tables[0]) {
            T.tables[0].preset.splice(T.tables[0].preset.indexOf(P), 1);
            host.preset.push(P); P.table = host;
          }
        });
      }
      sess.tests.push(T);
    });

    function findTest(name, fallback) {
      if (!name) return fallback;
      var k = testKey(name);
      return sess.tests.filter(function (T) { return testKey(T.name) === k; })[0] || null;
    }
    function findSpec(lbl) {
      var k = key(lbl);
      if (!k) return null;
      return specs.filter(function (s) { return key(s.label) === k || key(s.name) === k || key(label(s)) === k; })[0] ||
        specs.filter(function (s) { return k.indexOf(key(s.name)) === 0; })[0] || null;
    }
    function matchIn(list, lbl) {
      var k = key(lbl);
      if (!k) return null;
      var exact = list.filter(function (P) { return key(P.label) === k || key(P.name) === k || key(P.name + (P.unit ? '(' + P.unit + ')' : '')) === k; })[0];
      if (exact) return exact;
      var bare = stripUnit(lbl), best = null;
      list.forEach(function (P) {
        var n = key(P.name);
        if (bare.indexOf(n) !== 0) return;
        var rest = bare.slice(n.length);
        if (rest && /[\u4e00-\u9fa5(]/.test(rest)) return;
        if (rest && /^\d/.test(rest) && rest !== key(P.symbol)) return;
        if (!best || n.length > key(best.name).length) best = P;
      });
      return best;
    }
    var findCache = {};
    function findParam(T, kind, lbl, tb) {
      if (!T || !lbl) return null;
      var ck = T.index + '|' + kind + '|' + lbl + '|' + (tb ? tb.index : '');
      if (ck in findCache) return findCache[ck];
      var order = tb ? T.params.filter(function (P) { return P.table === tb; }).concat(T.params.filter(function (P) { return P.table !== tb; })) : T.params;
      var k = KIND[kind];
      var hit = (k && k !== 'spec') ? matchIn(order.filter(function (P) { return P.kind === k; }), lbl) : null;
      if (!hit) hit = matchIn(order, lbl);
      return (findCache[ck] = hit);
    }
    /** 解析引用 → {spec}|{P} */
    function resolve(T, tb, testName, kind, lbl) {
      var k = KIND[kind];
      if (k === 'spec') {
        var sp = findSpec(lbl);
        if (sp) return { spec: sp };
      }
      var target = findTest(testName, T);
      var P = target ? findParam(target, kind, lbl, target === T ? tb : null) : null;
      if (!P && target !== T) P = findParam(T, kind, lbl, tb);
      if (P) return { P: P };
      var sp2 = findSpec(lbl);
      return sp2 ? { spec: sp2 } : null;
    }
    function mapRow(P, row) {
      var tb = P.table;
      if (row.table === tb) return row;
      var best = null, score = -1;
      tb.rows.forEach(function (r) {
        if (r.si !== row.si) return;
        var sc = (r.phase === row.phase ? 4 : 0) + (r.gi === row.gi ? 2 : 0) + (r.ni === row.ni ? 1 : 0);
        if (sc > score) { score = sc; best = r; }
      });
      return best || tb.rows[0];
    }
    function scopeRows(tb, level, row) {
      if (level === 'row') return [row];
      var sc = scopeOf(level, row);
      return tb.rows.filter(function (r) { return scopeOf(level, r) === sc; });
    }

    /* ── 求值 ── */
    var memo = {}, busy = {}, overrides = {};
    function reset() { memo = {}; busy = {}; }
    function cellKey(P, row) { return P.test.index + '|' + P.id + '|' + scopeOf(P.level, row); }
    function inputKey(P, row) { return P.test.key + '|' + P.id + '|' + row.specimen; }
    function empty(err) { return { v: null, list: [], text: '', err: err || '' }; }
    function muted() { return { v: null, list: [], text: '/', muted: true }; }
    function scalar(v, text) {
      if (blank(v)) return empty();
      var n = num(v);
      return { v: n != null ? n : str(v), list: [n != null ? n : str(v)], text: text != null ? text : str(v) };
    }
    function rawInput(P, row) {
      var k = inputKey(P, row);
      if (k in overrides) return overrides[k];
      if (k in sess.values) return sess.values[k];
      return collected(P, row);
    }
    /* 原型里数采系统回传的实测值，也是未录入时的初始值 */
    function collected(P, row) {
      var c = P.cfg;
      if (c.type === '下拉选项') return c.defVal || (c.options || [])[0] || '';
      if (!blank(c.defVal)) return str(c.defVal);
      if (c.type === '文字') return '';
      if (isImpactDemo) { var iv = impactDemoValue(P.test.key, c.name || '', P.times); if (iv) return iv; }
      if (opts.code === DEMO.code && P.test.key === DEMO.test && P.name === DEMO.field && row.si === 0 && row.ci === 0 &&
          row.gi === 0 && DEMO.before[row.ni]) return DEMO.before[row.ni];
      var out = [];
      for (var i = 0; i < P.times; i++) out.push(demoValue(c, S, row.i, i, P.test.key));
      return out.join('|');
    }
    function sameInput(a, b) {
      var x = str(a).split('|'), y = str(b).split('|');
      return x.length === y.length && x.every(function (v, i) { return same(v, y[i]); });
    }
    function covered(P) {
      var def = P.cfg.type !== '文字';
      return global.TIDC && TIDC.coverOf ? TIDC.coverOf(P.test.cfg, '测量参数', P.name, def) : def;
    }
    /** 数采同步预览：按采集配置「是否覆盖LIMS参数」决定哪些实测值被回传值覆盖 */
    function syncPlan() {
      var all = [];
      var plan = sess.tests.map(function (T) {
        var g = { T: T, synced: [], kept: [], missing: [], cells: 0, changes: [] };
        T.tables.forEach(function (tb) {
          tb.measured.forEach(function (P) {
            if (P.hidden) return;
            if (!covered(P)) { g.kept.push(P); return; }
            if (blank(collected(P, tb.rows[0]).replace(/\|/g, ''))) { g.missing.push(P); return; }
            g.synced.push(P);
            tb.rows.forEach(function (row) {
              all.push({ g: g, P: P, row: row, before: str(rawInput(P, row)), value: str(collected(P, row)) });
            });
          });
        });
        return g;
      });
      /* 条件显示按同步后的取值判断 */
      sess.withInputs(all, function () {
        all.forEach(function (x) {
          if (!condMet(x.P, x.row)) return;
          x.g.cells++;
          if (!sameInput(x.before, x.value)) x.g.changes.push(x);
        });
      });
      return plan;
    }
    function applySync(plan, time) {
      plan.forEach(function (g) {
        g.changes.forEach(function (x) { sess.values[inputKey(x.P, x.row)] = x.value; });
      });
      sess.syncedAt = time;
      reset();
    }
    function condMet(P, row) {
      var c = P.cfg;
      if (c.visibility !== 'when' || !c.when || !c.when.source) return true;
      var src = findParam(P.test, 'measured', c.when.source, P.table);
      if (!src || src === P) return true;
      var cur = str(rawInput(src, mapRow(src, row))) || str(src.cfg.defVal);
      var hit = (c.when.values || []).indexOf(cur) >= 0;
      return c.when.op === '不符合' ? !hit : hit;
    }
    function cell(P, row) {
      row = mapRow(P, row);
      var k = cellKey(P, row);
      if (memo[k]) return memo[k];
      if (busy[k]) return empty('循环引用：' + P.name);
      busy[k] = true;
      var res;
      try {
        if (P.kind === 'measured') res = evalMeasured(P, row);
        else if (P.kind === 'computed') res = evalComputed(P, row);
        else if (P.kind === 'preset') res = evalPreset(P, row);
        else res = evalNominal(P, row);
      } catch (e) { res = empty(e && e.message); }
      delete busy[k];
      return (memo[k] = res);
    }
    function refCell(ref, row) { return !ref ? empty('找不到引用的参数') : ref.spec ? scalar(ref.spec.value) : cell(ref.P, row); }
    /** 在 scope 内收集某引用的全部取值（去重到该参数自己的绑定粒度） */
    function gather(ref, tb, level, row) {
      if (!ref) return { list: [], missing: true, err: '找不到引用的参数' };
      if (ref.spec) return { list: [ref.spec.value], missing: blank(ref.spec.value) };
      var P = ref.P, seen = {}, list = [], missing = false, allMuted = true, err = '';
      var rows = scopeRows(tb, level, row);
      if (P.table !== tb && level !== 'row') rows = scopeRows(P.table, P.table.test.hasPhase || level !== 'core' ? level : 'sample', mapRow(P, row));
      rows.forEach(function (r) {
        var rr = mapRow(P, r), k = cellKey(P, rr);
        if (seen[k]) return;
        seen[k] = 1;
        var c = cell(P, rr);
        if (c.muted) return;
        allMuted = false;
        if (c.v == null) { missing = true; err = err || c.err; return; }
        list = list.concat(c.list);
      });
      return { list: list, missing: missing, muted: allMuted, err: err };
    }
    function avg(list) {
      var ns = list.map(num).filter(function (x) { return x != null; });
      if (!ns.length) return list.length ? list[0] : null;
      return ns.reduce(function (a, b) { return a + b; }, 0) / ns.length;
    }
    function stat(kind, list) {
      var a = list.slice().sort(function (x, y) { return x - y; }), n = a.length;
      if (!n) return null;
      if (kind === '最大值') return a[n - 1];
      if (kind === '最小值') return a[0];
      if (kind === '中位数' || kind === '中间值') return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
      if (kind === '标准差') {
        if (n < 2) return 0;
        var m = avg(a);
        return Math.sqrt(a.reduce(function (s, x) { return s + (x - m) * (x - m); }, 0) / (n - 1));
      }
      return avg(a);
    }

    function evalIf(P, row, c, selfVal) {
      var ref = resolve(P.test, P.table, c.test, c.kind, c.varName);
      var v = (selfVal !== undefined && ref && ref.P === P) ? selfVal : refCell(ref, row).v;
      var tgt = (c.targets && c.targets.length) ? c.targets : c.target;
      return compare(v, c.op, tgt);
    }
    function roundCfg(P, row, rc, val) {
      if (!rc) return null;
      if (!rc.base && rc.mode) return rc;
      if (rc.condOn) {
        var rules = rc.rules || [];
        for (var i = 0; i < rules.length; i++) {
          if (rules[i].then && ruleHit(rules[i], function (c) { return evalIf(P, row, c, val); })) return rules[i].then;
        }
      }
      return rc.base || null;
    }
    function rounded(P, row, v, rc) {
      if (v == null || !isFinite(v)) return empty('计算结果无效');
      var cfg = roundCfg(P, row, rc, v), r = roundNum(v, cfg);
      return r == null ? empty('修约结果为空') : scalar(r, fmtNum(r, cfg));
    }

    function evalMeasured(P, row) {
      if (!condMet(P, row)) return muted();
      var raw = str(rawInput(P, row));
      if (blank(raw)) return empty();
      if ((P.cfg.type || '数值') !== '数值') return { v: raw, list: [raw], text: raw };
      var parts = raw.split(/[|｜]/).map(function (s) { return s.trim(); }).filter(Boolean);
      var list = [];
      for (var i = 0; i < parts.length; i++) {
        var n = num(parts[i]);
        if (n == null) return empty('「' + parts[i] + '」不是数值');
        list.push(roundNum(n, roundCfg(P, row, P.cfg.round, n)));
      }
      if (!list.length) return empty();
      return { v: avg(list), list: list, text: parts.join('|') };
    }

    /* 手写公式的可用名字 */
    function nameTable(P) {
      if (P._names) return P._names;
      var out = [], seen = {};
      function add(s, ref) { s = str(s).trim(); if (!s || seen[s] || num(s) != null) return; seen[s] = 1; out.push({ s: s, ref: ref }); }
      function addP(Q, full) {
        var ref = { P: Q }, u = Q.unit ? '(' + Q.unit + ')' : '';
        if (Q.symbol) { if (u) add(Q.symbol + u, ref); add(Q.symbol, ref); }
        if (full) { add(Q.label, ref); if (u) add(Q.name + u, ref); add(Q.name, ref); }
      }
      var rank = { computed: 0, measured: 1, preset: 2, nominal: 3 };
      var own = P.test.params.filter(function (Q) { return Q !== P; }).sort(function (a, b) {
        return ((a.table === P.table ? 0 : 10) + rank[a.kind]) - ((b.table === P.table ? 0 : 10) + rank[b.kind]);
      });
      own.forEach(function (Q) { addP(Q, true); });
      specs.forEach(function (s) { var ref = { spec: s }; add(s.label, ref); add(s.name, ref); if (s.symbol) add(s.symbol, ref); });
      sess.tests.forEach(function (T) { if (T !== P.test) T.params.forEach(function (Q) { if (Q.symbol.length > 2) addP(Q, false); }); });
      out.sort(function (a, b) { return b.s.length - a.s.length; });
      return (P._names = out);
    }
    function bySymbol(T, k) {
      var sk = symKey(k);
      return T.params.filter(function (Q) { return Q.symbol && symKey(Q.symbol) === sk; })[0] || null;
    }
    function compile(P, holder) {
      if (holder.__c) return holder.__c;
      var f = str(holder.formula).trim(), ref = holder.formulaRef || null, res;
      var tag = /^\[(F-\d+)\s*v(\d+)\]/i.exec(f);
      var fid = (ref && ref.formulaId) || (tag && tag[1]);
      try {
        if (!f && !fid) throw new Error('未配置公式');
        var item = fid ? formulaOf(fid) : null;
        var ver = item ? FormulaStore.getVer(item.formula, (ref && ref.version) || (tag && Number(tag[2]))) : null;
        var normal = (ver && ver.normalExpr) || (ref && ref.normalExpr);
        if (fid && normal) {
          var live = ((item && item.refs) || []).filter(function (r) { return r.targetName === P.name && testKey(r.testItemName) === testKey(P.test.name); })[0];
          var maps = [(ref && ref.mapping) || {}, holder.mapping || {}, (live && live.mapping) || {}];
          var eq = normal.search(/[=＝]/);
          if (eq >= 0) normal = normal.slice(eq + 1);
          res = { tokens: tokenize(normal, [], function (meaning, k) {
            var sym = ((ver && ver.symbols) || []).filter(function (s) { return symKey(s.key) === symKey(k); })[0] || {};
            var m = null;
            maps.forEach(function (mp) {
              if (m) return;
              Object.keys(mp).forEach(function (mk) { if (!m && symKey(mk) === symKey(k) && mp[mk] && !blank(mp[mk].targetName)) m = mp[mk]; });
            });
            if (m && (m.status === '常量' || m.targetKind === '常量')) return { konst: num(m.targetName) };
            if (!m && (sym.kind === '常量' || sym.kind === '数值' || sym.defaultType === '常量')) return { konst: num(sym.constValue) != null ? num(sym.constValue) : num(k) };
            var r = m ? resolve(P.test, P.table, m.targetTest, m.targetKind, m.targetName) : null;
            if (!r) { var Q = bySymbol(P.test, k) || findParam(P.test, sym.defaultType, meaning, P.table); if (Q) r = { P: Q }; }
            if (!r) { var sp = specs.filter(function (s) { return s.symbol && symKey(s.symbol) === symKey(k); })[0] || findSpec(meaning); if (sp) r = { spec: sp }; }
            if (!r) sess.tests.forEach(function (T) { if (!r) { var O = bySymbol(T, k); if (O) r = { P: O }; } });
            if (!r) throw new Error('公式符号 ' + k + ' 未映射到参数');
            return Object.assign({ factor: unitFactor(r.P ? r.P.unit : r.spec.unit, sym.unit) }, r);
          }) };
        } else {
          var body = f.replace(/^\[[^\]]*\][^：:]*[：:]/, '');
          var e2 = body.search(/[=＝]/);
          if (e2 >= 0) body = body.slice(e2 + 1);
          res = { tokens: tokenize(body, nameTable(P), function (meaning, k) {
            var Q = bySymbol(P.test, k) || findParam(P.test, '', meaning || k, P.table);
            if (!Q) throw new Error('公式中的「' + k + '」找不到对应参数');
            return { P: Q };
          }) };
        }
      } catch (e) { res = { err: e.message }; }
      Object.defineProperty(holder, '__c', { value: res, configurable: true, writable: true, enumerable: false });
      return res;
    }
    function runFormula(P, row, holder, level, rc, perMeasure) {
      var c = compile(P, holder);
      if (c.err) return empty(c.err);
      var data = [], n = 1, stop = null;
      c.tokens.forEach(function (t, i) {
        if (t.t !== 'var' || stop) return;
        if ('konst' in t.ref) { if (t.ref.konst == null) stop = empty('常量无效'); data[i] = [t.ref.konst]; return; }
        var g = gather(t.ref, P.table, level, row);
        if (g.muted) { stop = muted(); return; }
        if (g.missing || !g.list.length) { stop = empty(g.err); return; }
        var fac = t.ref.factor || 1;
        data[i] = g.list.map(function (x) { var v = num(x); if (v == null) stop = empty('「' + x + '」不是数值'); return v * fac; });
        if (perMeasure && data[i].length > n) n = data[i].length;
      });
      if (stop) return stop;
      var outs = [];
      for (var k = 0; k < n; k++) {
        var toks = c.tokens.map(function (t, i) {
          if (t.t !== 'var') return t;
          var arr = data[i], v = perMeasure && arr.length === n ? arr[k] : avg(arr);
          return { t: 'num', v: v };
        });
        var r = rounded(P, row, evalTokens(toks), rc);
        if (r.v == null) return r;
        outs.push(r);
      }
      if (outs.length === 1) return outs[0];
      return { v: avg(outs.map(function (o) { return o.v; })), list: outs.map(function (o) { return o.v; }),
        text: outs.map(function (o) { return o.text; }).join('|') };
    }

    function evalComputed(P, row) {
      var c = P.cfg;
      if (!condMet(P, row)) return muted();
      if (c.calcType === '算术表达式型') {
        var ex = c.expr || {};
        return runFormula(P, row, ex, P.level, c.round, /实测/.test(ex.binding || ''));
      }
      var stt = c.stat || {};
      var srcs = (stt.sources && stt.sources.length) ? stt.sources : str(stt.source).split('、').filter(Boolean);
      if (!srcs.length) return empty('未选择汇总数据源');
      var all = [], live = 0;
      for (var i = 0; i < srcs.length; i++) {
        var Q = matchIn(P.test.params.filter(function (x) { return x !== P && (x.kind === 'measured' || x.kind === 'computed'); }), srcs[i]);
        if (!Q) return empty('找不到数据源「' + srcs[i] + '」');
        var g = gather({ P: Q }, P.table, P.level, row);
        if (g.muted) continue;
        live++;
        if (g.missing) return empty(g.err);
        all = all.concat(g.list.map(num).filter(function (x) { return x != null; }));
      }
      if (!live) return muted();
      return rounded(P, row, stat(stt.kind, all), c.round);
    }

    function isShieldIncrement(P, src) {
      return P.symbol === 'Δd_S' || (/直径(的)?增(量|加值)/.test(P.name) && /屏蔽|同心导体/.test(P.name)) ||
        src.symbol === 'S_m' || /(金属屏蔽|同心导体).*截面积/.test(src.name);
    }
    function shieldTotal(T) {
      return bySymbol(T, 't_s_total') || T.params.filter(function (Q) { return /屏蔽(层)?总厚度/.test(Q.name); })[0] || null;
    }
    function evalPreset(P, row) {
      var c = P.cfg;
      if (!c.mappingOn) return scalar(c.fixedValue);
      if (c.mappingType === '条件映射') {
        var rules = c.rules || [];
        for (var i = 0; i < rules.length; i++) {
          var r = rules[i];
          if (!ruleHit(r, function (f) { return evalIf(P, row, f); })) continue;
          if (r.thenMode === '公式计算') return runFormula(P, row, r, 'row', r.round, false);
          return scalar(r.thenValue);
        }
        return empty('没有命中的条件映射规则');
      }
      var vars = [], vs = c.vars || {};
      (vs.spec || []).forEach(function (l) { vars.push(resolve(P.test, P.table, '', 'spec', l)); });
      ['preset', 'measured', 'computed'].forEach(function (k) {
        ((vs[k] && vs[k].params) || []).forEach(function (l) { vars.push(resolve(P.test, P.table, vs[k].test, k, l)); });
      });
      if (!vars.length) return empty('映射未选择自变量');
      var xs = vars.map(function (v) { return refCell(v, row).v; });
      if (xs[0] == null) return empty();
      var rows = c.rows || [], x = num(xs[0]), hit;
      if (c.mappingType === '区间映射') {
        hit = rows.filter(function (r) {
          var lo = num(r[0]), hi = num(r[1]);
          return x != null && (lo == null || x >= lo) && (hi == null || x <= hi);
        })[0];
        return hit ? scalar(hit[2]) : empty('超出映射区间');
      }
      if (c.mappingType === '组合映射') {
        hit = rows.filter(function (r) { return xs.every(function (v, j) { return v != null && same(v, r[j]); }); })[0];
        return hit ? scalar(hit[xs.length]) : empty('没有匹配的映射行');
      }
      var pts = rows.map(function (r) { return [num(r[0]), num(r[1])]; }).filter(function (p) { return p[0] != null && p[1] != null; })
        .sort(function (a, b) { return a[0] - b[0]; });
      if (c.mappingType === '连续映射') {
        if (x == null || !pts.length) return empty('连续映射缺少数据');
        if (x < pts[0][0] || x > pts[pts.length - 1][0]) {
          if (c.outOfRange === '报错') return empty('超出连续映射范围');
          return scalar(x < pts[0][0] ? pts[0][1] : pts[pts.length - 1][1]);
        }
        for (var j = 0; j < pts.length; j++) {
          if (x === pts[j][0]) return scalar(pts[j][1]);
          if (j && x < pts[j][0]) {
            var a = pts[j - 1], b = pts[j];
            return scalar(Number((a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])).toFixed(4)));
          }
        }
      }
      hit = rows.filter(function (r) { return same(xs[0], r[0]); })[0];
      var byCalc = x != null && pts.length && vars[0].P && vars[0].P.kind === 'computed';
      /* GB/T 12706.2 附录 A 金属屏蔽直径增量（线上为硬编码） */
      if (byCalc && isShieldIncrement(P, vars[0].P)) {
        /* 金属带屏蔽：屏蔽总厚度 < 0.15 mm 时直径增量为 0；未配置屏蔽总厚度（如金属丝屏蔽）时直接查表 */
        var total = shieldTotal(P.test);
        if (total && total !== P) {
          var tc = cell(total, row), t = num(tc.v);
          if (tc.v == null) return tc.muted ? muted() : empty(tc.err);
          if (t == null) return empty('「' + tc.v + '」不是数值');
          if (clean(t) < 0.15) return scalar(0);
        }
        /* 表 A.2：截面积介于两档之间时取较大一档；超出表范围取边界档 */
        if (hit) return scalar(hit[1]);
        var up = pts.filter(function (p) { return p[0] >= x; })[0] || pts[pts.length - 1];
        return scalar(up[1]);
      }
      if (hit) return scalar(hit[1]);
      if (byCalc) {
        /* 其他由计算值驱动的离散表取最接近的一档 */
        var near = pts.reduce(function (a, b) { return Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a; });
        return scalar(near[1]);
      }
      return empty('没有匹配的映射行');
    }

    function dep(x, defOp) {
      if (x && typeof x === 'object') return { op: x.op || defOp, val: str(x.val) };
      return { op: defOp, val: str(x) };
    }
    function nomCell(type, v) {
      var n = { type: type }, res;
      if (type === '最大值') {
        if (blank(v.max)) return empty();
        n.op = v.maxOp || '≤'; res = scalar(v.max, n.op + v.max);
      } else if (type === '最小值') {
        if (blank(v.min)) return empty();
        n.op = v.minOp || '≥'; res = scalar(v.min, n.op + v.min);
      } else if (type === '范围') {
        if (blank(v.min) && blank(v.max)) return empty();
        n.lo = num(v.min); n.hi = num(v.max); n.loOp = v.minOp || '≥'; n.hiOp = v.maxOp || '≤';
        var t = (n.lo != null && n.hi != null && n.loOp === '≥' && n.hiOp === '≤') ? v.min + '~' + v.max
          : [n.lo != null ? n.loOp + v.min : '', n.hi != null ? n.hiOp + v.max : ''].filter(Boolean).join(' 且 ');
        res = scalar(n.lo != null ? n.lo : n.hi, t);
      } else if (type === '公差') {
        var b = num(v.single);
        if (b == null) return empty();
        var ng = v.negOn ? Math.abs(num(v.neg) || 0) : 0, ps = v.posOn ? Math.abs(num(v.pos) || 0) : 0;
        n.lo = clean(b - ng); n.hi = clean(b + ps); n.loOp = '≥'; n.hiOp = '≤';
        res = scalar(b, v.single + (ng === ps && ng ? '±' + ng : ' (+' + ps + '/-' + ng + ')'));
      } else res = scalar(v.single);
      res.nom = n;
      return res;
    }
    function evalNominal(P, row) {
      var c = P.cfg, v = c.v || {};
      if (c.type === '公式') {
        var r = runFormula(P, row, v, 'row', v.round, false);
        r.nom = { type: '公式' };
        return r;
      }
      if (!c.multi) return nomCell(c.type, v);
      var vars = c.vars || [];
      var xs = vars.map(function (d) {
        var tn = d.test || ((c.varsByKind || {})[d.kind] || {}).test || '';
        return refCell(resolve(P.test, P.table, tn, d.kind, d.label), row).v;
      });
      if (xs.some(function (x) { return x == null; })) return empty();
      var hit = (c.rows || []).filter(function (rw) {
        return vars.every(function (d, i) {
          var cv = rw[i];
          if (d.mode === 'interval' || d.mode === '区间' || (cv && typeof cv === 'object')) {
            var iv = cv && typeof cv === 'object' ? cv : { a: cv, b: '' };
            return (blank(iv.a) || compare(iv.a, iv.opL || '≤', xs[i]) === true) && (blank(iv.b) || compare(xs[i], iv.opR || '≤', iv.b) === true);
          }
          return same(xs[i], cv);
        });
      })[0];
      if (!hit) return { v: null, list: [], text: '', na: true };
      var o = vars.length, a = hit[o], b = hit[o + 1];
      if (c.type === '最大值') { a = dep(a, '≤'); return nomCell(c.type, { maxOp: a.op, max: a.val }); }
      if (c.type === '最小值') { a = dep(a, '≥'); return nomCell(c.type, { minOp: a.op, min: a.val }); }
      if (c.type === '范围') { a = dep(a, '≥'); b = dep(b, '≤'); return nomCell(c.type, { minOp: a.op, min: a.val, maxOp: b.op, max: b.val }); }
      if (c.type === '公差') return nomCell(c.type, { single: a, negOn: !blank(b), neg: b, posOn: !blank(hit[o + 2]), pos: hit[o + 2] });
      return nomCell(c.type, { single: a });
    }

    /* ── 判定 ── */
    function modText(m) { return m ? (m.pct ? '×' + m.pct + '%' : '') + (m.sign && !blank(m.val) ? m.sign + m.val : '') : ''; }
    function applyMod(v, m) {
      if (!m || v == null) return v;
      var x = num(v);
      if (x == null) return v;
      if (num(m.pct) != null) x = x * num(m.pct) / 100;
      if (m.sign && num(m.val) != null) x = /[-−]/.test(m.sign) ? x - num(m.val) : x + num(m.val);
      return clean(x);
    }
    function judgeLevel(T, j) {
      var lv = j && j.path === '计数判定' && j.countRules && j.countRules[0] ? (j.countRules[0].obj || j.level) : j && j.level;
      return lv === '线芯' && T.hasPhase ? 'core' : 'sample';
    }
    function configured(j) {
      if (!j) return false;
      if (j.method === '人工判定') return true;
      if (j.path === '计数判定') return (j.countRules || []).some(function (r) { return r.field; });
      return !!((j.conditions || []).length && (j.conclusions || []).length);
    }
    function evalCmp(T, tb, row, c, why) {
      var L = resolve(T, tb, '', c.leftType || '计算值', c.left);
      if (!L) return null;
      var lc = refCell(L, row);
      if (lc.muted) return 'skip';
      if (lc.v == null) return null;
      var side = c.side || '标称值对比', rc, op = c.cmp, rmod = c.rightPct;
      if (side !== '标称值对比' && c.rightWhat === '自定义数值') { rc = { v: c.rightVal, text: str(c.rightVal) }; rmod = null; }
      else {
        var R = resolve(T, tb, '', side === '标称值对比' ? 'nominal' : (c.rightParamType || 'measured'), c.right);
        if (!R) return null;
        rc = refCell(R, row);
        if (rc.muted) return 'skip';
        if (rc.v == null) return null;
      }
      var n = side === '标称值对比' ? rc.nom : null;
      if (n && n.op) { op = n.op; rmod = null; }
      var out = lc.list.map(function (x) {
        var lv = applyMod(x, c.leftPct), ok, shown;
        if (n && (n.type === '范围' || n.type === '公差')) {
          ok = (n.lo == null || compare(lv, n.loOp, n.lo) === true) && (n.hi == null || compare(lv, n.hiOp, n.hi) === true);
          shown = '不在 ' + rc.text + ' 范围内';
        } else {
          var rv = applyMod(rc.v, rmod);
          ok = compare(lv, op, rv);
          shown = '应 ' + op + ' ' + rv;
        }
        if (ok === false && why) why.push((L.P ? L.P.name : c.left) + ' = ' + (lc.list.length === 1 && !modText(c.leftPct) && lc.text ? lc.text : lv) + '，' + shown);
        return ok;
      });
      return and3(out);
    }
    function subOf(T, source) {
      var s = str(source);
      return T.tables.filter(function (tb) { return tb.sub && s.indexOf(tb.sub + '-') === 0; })
        .sort(function (a, b) { return b.sub.length - a.sub.length; })[0] || null;
    }
    function evalSource(T, row, level, c, why) {
      var tb = subOf(T, c.source);
      if (!tb) return null;
      var sl = judgeLevel(T, tb.judge), seen = {}, res = [];
      scopeRows(tb, level, tb.rows.filter(function (r) { return r.si === row.si && (level !== 'core' || r.ci === row.ci); })[0] || tb.rows[0]).forEach(function (r) {
        var k = scopeOf(sl, r);
        if (seen[k]) return;
        seen[k] = 1;
        var jr = judge(T, tb.sub, r);
        var ok = jr.value ? compare(jr.value, c.op || '包含', c.values || []) : null;
        if (ok === false && why) why.push(c.source + '为' + jr.value);
        res.push(ok);
      });
      return and3(res);
    }
    function evalCond(T, tb, row, level, c, why) {
      if (c.source) return evalSource(T, row, level, c, why);
      if (!c.branch) return evalCmp(T, tb, row, c, why);
      var bs = c.branches || [];
      for (var i = 0; i < bs.length; i++) {
        var b = bs[i], hit = true;
        if (b.kind !== 'ELSE') {
          hit = join3(b.ifs || [], function (f) {
            if (f.type === '下拉选项' && subOf(T, f.v)) return evalSource(T, row, level, { source: f.v, op: f.op, values: f.values });
            var v = refCell(resolve(T, tb, '', f.type, f.v), row).v;
            return compare(v, f.op, (f.values && f.values.length) ? f.values : f.target);
          });
        }
        if (hit === null) return null;
        if (hit === true) return join3(b.thens || [], function (t) { return evalCmp(T, tb, row, t, why); });
      }
      return 'skip';
    }
    function logicHit(logic, res) {
      var all = and3(res), any = or3(res);
      if (logic === '当满足任一条件时') return any === true;
      if (logic === '不满足任一条件时') return all === false;
      if (logic === '不满足所有条件时') return any === false;
      return all === true;
    }
    function manualKey(T, jk, row) { return T.key + '|' + jk + '|' + scopeOf(judgeLevel(T, T.cfg.judges[jk]), row); }
    function judge(T, jk, row) {
      var j = (T.cfg.judges || {})[jk];
      if (!configured(j)) return { value: '', none: true, why: '' };
      var level = judgeLevel(T, j), k = 'J|' + T.index + '|' + jk + '|' + scopeOf(level, row);
      if (memo[k]) return memo[k];
      if (busy[k]) return { value: '', why: '' };
      busy[k] = true;
      var tb = T.tables.filter(function (t) { return t.judgeKey === jk; })[0] || T.tables[0];
      var rows = scopeRows(tb, level, tb.rows.filter(function (r) { return scopeOf(level, r) === scopeOf(level, row); })[0] || row);
      var why = [], value = '';
      if (j.method === '人工判定') {
        var mk = manualKey(T, jk, row);
        value = mk in sess.manual ? sess.manual[mk] : (j.paramType === '文本' ? '' : (j.options || [])[0] || '');
        if (sess.reasons[mk]) why.push(sess.reasons[mk]);
      } else if (j.path === '计数判定') {
        var res = (j.countRules || []).map(function (r) {
          var k = countOf(T, tb, jk, level, row, r);
          if (k.miss) return null;
          var ok = compare(k.cnt, r.op || '≥', r.n);
          if (ok === false) why.push(r.field + '=' + r.target + ' 的条数为 ' + k.cnt + '，应 ' + (r.op || '≥') + ' ' + r.n);
          return ok;
        });
        var all = and3(res), cs = j.conclusions || [];
        value = all === true ? (cs[0] || {}).value : all === false ? (cs[1] || {}).value : '';
      } else {
        var results = (j.conditions || []).map(function (c) {
          if (c.source) return evalSource(T, rows[0], level, c, why);
          return and3(rows.map(function (r) { return evalCond(T, tb, r, level, c, why); }));
        });
        if (and3(results) !== 'skip') {
          var hitC = (j.conclusions || []).filter(function (c) { return logicHit(c.logic, results); })[0];
          value = hitC ? hitC.value : '';
        }
      }
      delete busy[k];
      var uniq = why.filter(function (w, i) { return why.indexOf(w) === i; });
      return (memo[k] = { value: value || '', why: uniq.slice(0, 4).join('；') });
    }
    /* ── 判定明细：不合格原因提示和判定规则弹窗共用 ── */
    function modExpr(base, m) {
      if (!modText(m)) return base;
      return base + (m.pct ? ' × ' + m.pct + '%' : '') + (m.sign && !blank(m.val) ? ' ' + (/[-−]/.test(m.sign) ? '−' : '+') + ' ' + m.val : '');
    }
    function decimals(s) { var m = /\.(\d+)$/.exec(str(s)); return m ? m[1].length : 0; }
    function fmtLike(x, like) {
      var n = num(x);
      if (n == null) return str(x);
      var d = Math.min(6, Math.max(decimals(clean(n)), decimals(like)));
      return Number(n).toFixed(d);
    }
    function opText(op, target) {
      var one = splitList(target).length <= 1;
      return ({ '!=': '≠', '==': '=', '<=': '≤', '>=': '≥', 'in': one ? '为' : '包含', '符合': one ? '为' : '包含', '包含': one ? '为' : '包含',
        'not in': one ? '不为' : '不包含', '不符合': one ? '不为' : '不包含', '不包含': one ? '不为' : '不包含',
        'between': '介于', 'is null': '为空', 'is not null': '不为空' })[op] || str(op);
    }
    function paramInfo(ref, fallback, kind) {
      var P = ref && ref.P;
      if (P) return { P: P, name: P.name, symbol: P.symbol && P.name.indexOf(P.symbol) < 0 ? P.symbol : '', unit: P.unit, kind: P.kind };
      if (ref && ref.spec) return { P: null, name: ref.spec.name, symbol: ref.spec.symbol, unit: ref.spec.unit, kind: 'spec' };
      return { P: null, name: str(fallback), symbol: '', unit: '', kind: KIND[kind] || 'computed' };
    }
    function rangeText(n) {
      if (n.lo != null && n.hi != null && n.loOp === '≥' && n.hiOp === '≤') return n.lo + ' ~ ' + n.hi;
      return [n.lo != null ? n.loOp + ' ' + n.lo : '', n.hi != null ? n.hiOp + ' ' + n.hi : ''].filter(Boolean).join(' 且 ');
    }
    function explainCmp(T, tb, row, c) {
      var L = resolve(T, tb, '', c.leftType || '计算值', c.left);
      var side = c.side || '标称值对比', custom = side !== '标称值对比' && c.rightWhat === '自定义数值';
      var R = custom ? null : resolve(T, tb, '', side === '标称值对比' ? 'nominal' : (c.rightParamType || 'measured'), c.right);
      var left = paramInfo(L, c.left, c.leftType || '计算值');
      var right = custom ? { P: null, name: '固定值', symbol: '', unit: left.unit, kind: 'const' } : paramInfo(R, c.right, side === '标称值对比' ? 'nominal' : c.rightParamType || 'measured');
      var lc = refCell(L, row), rc = custom ? { v: c.rightVal, text: str(c.rightVal) } : refCell(R, row);
      var n = side === '标称值对比' ? rc.nom : null;
      var rtype = side !== '标称值对比' ? '' : right.P && right.kind === 'nominal' ? right.P.cfg.type : (c.rightKind || c.rightType || '');
      var locked = n ? !!n.op : (rtype === '最大值' || rtype === '最小值');
      var ranged = n ? (n.type === '范围' || n.type === '公差') : (rtype === '范围' || rtype === '公差');
      var rmod = custom || locked || ranged ? null : (modText(c.rightPct) ? c.rightPct : null);
      var lmod = modText(c.leftPct) ? c.leftPct : null;
      var op = n && n.op ? n.op : c.cmp;
      var out = { left: left, right: right, rtype: rtype, op: ranged ? '' : opText(op, rc.v), ranged: ranged, row: row,
        level: left.P ? left.P.level : 'row', unit: left.unit || right.unit, ok: evalCmp(T, tb, row, c, null),
        lexpr: lmod ? modExpr(left.name, lmod) : '',
        expr: rmod ? modExpr(right.name, rmod) : '',
        calc: rmod && rc.v != null ? modExpr(rc.text || str(rc.v), rmod) : '',
        actual: '', need: '', gap: '' };
      if (lc.muted || rc.muted) out.actual = '/';
      else if (rc.na) out.na = true;
      var texts = str(lc.text).split('|');
      var vals = lc.v == null ? [] : lc.list.map(function (x, i) {
        var lv = applyMod(x, lmod), raw = texts.length === lc.list.length ? texts[i] : str(x);
        return { v: lv, t: lmod ? fmtLike(lv, raw) : raw };
      });
      if (vals.length) out.actual = vals.map(function (x) { return x.t; }).join(' | ');
      if (rc.v == null) return out;
      var like = vals[0] ? vals[0].t : '';
      if (ranged && n) {
        out.need = rangeText(n);
        if (n.type === '公差') out.calc = rc.text;
        vals.forEach(function (x) {
          if (out.gap) return;
          if (n.lo != null && compare(x.v, n.loOp, n.lo) === false) out.gap = gapText(x.v, n.lo, like, 'lo');
          else if (n.hi != null && compare(x.v, n.hiOp, n.hi) === false) out.gap = gapText(x.v, n.hi, like, 'hi');
        });
        return out;
      }
      var rv = applyMod(rc.v, rmod);
      out.need = out.op + ' ' + (rmod ? fmtLike(rv, like) : (n && n.op ? (str(rc.text).slice(n.op.length) || str(rc.v)) : str(rc.text || rc.v)));
      if (out.ok === false) {
        var bad = vals.filter(function (x) { return compare(x.v, op, rv) === false; })[0];
        if (bad && /^[<>≤≥]/.test(out.op)) out.gap = gapText(bad.v, rv, like, /[>≥]/.test(out.op) ? 'lo' : 'hi');
      }
      return out;
    }
    function gapText(v, lim, like, side) {
      var a = num(v), b = num(lim);
      if (a == null || b == null) return '';
      var d = clean(Math.abs(a - b));
      if (!d) return '等于限值';
      return (side === 'lo' ? '低于下限 ' : '超出上限 ') + fmtLike(d, like);
    }
    function ifWords(T, tb, f) {
      var tgt = (f.values && f.values.length) ? f.values.join('、') : str(f.target);
      var op = { '符合': '为', '包含': '为', 'in': '为', '=': '为', '不符合': '不为', '不包含': '不为', 'not in': '不为', '!=': '不为', '≠': '不为' }[f.op] || opText(f.op);
      var r = resolve(T, tb, '', f.type, f.v);
      return (r && r.P ? r.P.name : str(f.v)) + ' ' + op + (tgt ? ' ' + tgt : '');
    }
    function joinWord(x) { return /^(or|或)$/i.test(str(x.join)) ? '或' : '且'; }
    function ifHit(T, tb, row, level, f) {
      if (f.type === '下拉选项' && subOf(T, f.v)) return evalSource(T, row, level, { source: f.v, op: f.op, values: f.values });
      var v = refCell(resolve(T, tb, '', f.type, f.v), row).v;
      return compare(v, f.op, (f.values && f.values.length) ? f.values : f.target);
    }
    /* 同一判定范围内多行取值相同时只留一条，否则按左侧参数的粒度各留一条 */
    function perRow(rows, fn) {
      var seen = {}, out = [], alike = true;
      rows.forEach(function (r) {
        var x = fn(r), k = scopeOf(x.level, r);
        if (seen[k]) return;
        seen[k] = 1;
        if (out.length && (x.actual !== out[0].actual || x.need !== out[0].need || x.ok !== out[0].ok)) alike = false;
        out.push(x);
      });
      if (alike) return out.slice(0, 1);
      out.forEach(function (x) { x.multi = true; });
      return out;
    }
    function explainCond(T, tb, rows, level, c, i) {
      var out = { no: i + 1 };
      if (c.source) {
        var sb = subOf(T, c.source);
        out.type = 'cmp';
        out.ok = evalSource(T, rows[0], level, c);
        var sop = c.op || '包含', sl = sb ? judgeLevel(T, sb.judge) : 'sample';
        var srows = sb ? scopeRows(sb, level, mapRowIn(sb, rows[0])) : [rows[0]];
        out.items = perRow(srows, function (r) {
          var val = sb ? judge(T, sb.sub, r).value : '';
          return { left: { name: sb ? sb.sub + ' · ' + str(c.source).slice(sb.sub.length + 1) : str(c.source), kind: 'conclusion' }, right: { name: '', kind: 'const' },
            op: opText(sop, c.values), need: opText(sop, c.values) + ' ' + (c.values || []).join('、'), actual: val,
            ok: val ? compare(val, sop, c.values || []) : null, row: r, level: sl, unit: '', gap: '' };
        });
        return out;
      }
      out.ok = and3(rows.map(function (r) { return evalCond(T, tb, r, level, c); }));
      if (!c.branch) {
        out.type = 'cmp';
        out.items = perRow(rows, function (r) { return explainCmp(T, tb, r, c); });
        return out;
      }
      out.type = 'branch';
      var picked = rows.map(function (r) {
        var bs = c.branches || [];
        for (var k = 0; k < bs.length; k++) {
          var hit = bs[k].kind === 'ELSE' ? true : join3(bs[k].ifs || [], function (f) { return ifHit(T, tb, r, level, f); });
          if (hit === null) return -1;
          if (hit === true) return k;
        }
        return -1;
      });
      out.branches = (c.branches || []).map(function (b, k) {
        var mine = rows.filter(function (r, n) { return picked[n] === k; });
        var when = b.kind === 'ELSE' ? '其他情况' : (b.ifs || []).map(function (f, n) { return (n ? ' ' + joinWord(f) + ' ' : '') + ifWords(T, tb, f); }).join('');
        var items = [];
        (b.thens || []).forEach(function (t, n) {
          perRow(mine.length ? mine : [rows[0]], function (r) { return explainCmp(T, tb, r, t); }).forEach(function (x, m) {
            x.link = n && !m ? joinWord(t) : '';
            if (!mine.length) { x.ok = 'skip'; x.actual = ''; x.gap = ''; }
            items.push(x);
          });
        });
        var now = (b.ifs || []).map(function (f) {
          var r = resolve(T, tb, '', f.type, f.v), cv = r ? refCell(r, (mine[0] || rows[0])) : null;
          return cv && cv.v != null ? refName(r, f.v) + ' = ' + cv.text : '';
        }).filter(Boolean).join('，');
        return { when: when, now: now, other: b.kind === 'ELSE', hit: mine.length > 0, items: items };
      });
      out.items = [].concat.apply([], out.branches.filter(function (b) { return b.hit; }).map(function (b) {
        return b.items.map(function (x) { x.when = b.when; return x; });
      }));
      return out;
    }
    function mapRowIn(tb, row) {
      return tb.rows.filter(function (r) { return r.si === row.si && r.ci === row.ci; })[0] || tb.rows.filter(function (r) { return r.si === row.si; })[0] || tb.rows[0];
    }
    function countOf(T, tb, jk, level, row, r) {
      var cnt = 0, miss = false;
      if (r.field === '行结论') {
        T.tables.forEach(function (t) {
          if (t.judgeKey === jk) return;
          var sl = judgeLevel(T, t.judge), seen = {};
          t.rows.forEach(function (x) {
            if (scopeOf(level, x) !== scopeOf(level, row) || seen[scopeOf(sl, x)]) return;
            seen[scopeOf(sl, x)] = 1;
            var v = judge(T, t.judgeKey, x).value;
            if (!v) miss = true; else if (v === r.target) cnt++;
          });
        });
      } else {
        var Q = findParam(T, 'measured', r.field, tb);
        if (!Q) return { cnt: 0, miss: true, none: true };
        Q.table.rows.forEach(function (x) {
          if (scopeOf(level, x) !== scopeOf(level, row)) return;
          var cv = cell(Q, x);
          if (cv.muted) return;
          if (cv.v == null) miss = true; else if (str(cv.v) === str(r.target)) cnt++;
        });
      }
      return { cnt: cnt, miss: miss };
    }
    function explain(T, jk, row) {
      var j = (T.cfg.judges || {})[jk];
      if (!configured(j)) return null;
      var level = judgeLevel(T, j);
      var tb = T.tables.filter(function (t) { return t.judgeKey === jk; })[0] || T.tables[0];
      var rows = scopeRows(tb, level, tb.rows.filter(function (r) { return scopeOf(level, r) === scopeOf(level, row); })[0] || row);
      var res = judge(T, jk, row);
      var sub = (T.cfg.subItems || []).filter(function (s) { return s.name === tb.sub; })[0];
      var out = { method: j.method || '系统判定', manual: j.method === '人工判定', level: level, levelName: (j.path === '计数判定' && j.countRules && j.countRules[0] && j.countRules[0].obj) || j.level || '试验',
        path: j.path || '条件判定', param: j.param || '结论', paramType: j.paramType || '', options: (j.options || []).slice(),
        value: res.value, why: res.why, rows: rows, conds: [], concls: [], fails: [],
        req: str((sub && sub.req) || T.cfg.req).trim(),
        basis: (T.cfg.basis || []).filter(function (b) { return b && b.std; }).map(function (b) { return { std: str(b.std), clause: str(b.clause) }; }) };
      if (out.manual) return out;
      var cs = j.conclusions || [];
      if (j.path === '计数判定') {
        out.count = true;
        out.conds = (j.countRules || []).filter(function (r) { return r.field; }).map(function (r, i) {
          var k = countOf(T, tb, jk, level, row, r), ok = k.miss ? null : compare(k.cnt, r.op || '≥', r.n);
          var Q = r.field === '行结论' ? null : findParam(T, 'measured', r.field, tb);
          return { no: i + 1, type: 'cmp', ok: ok, items: [{ left: { P: Q, name: (Q ? Q.name : r.field) + ' 为「' + r.target + '」的条数', kind: 'count' },
            right: { name: '', kind: 'const' }, op: r.op || '≥', need: (r.op || '≥') + ' ' + r.n, actual: k.miss ? '' : String(k.cnt), unit: '条', ok: ok, row: rows[0], gap: '' }] };
        });
        var all = and3((j.countRules || []).map(function (r) { var k = countOf(T, tb, jk, level, row, r); return k.miss ? null : compare(k.cnt, r.op || '≥', r.n); }));
        out.concls = cs.slice(0, 2).map(function (c, i) { return { value: c.value, logic: i ? '不满足计数规则时' : '满足计数规则时', hit: all === !i }; });
      } else {
        out.conds = (j.conditions || []).map(function (c, i) { return explainCond(T, tb, rows, level, c, i); });
        var results = out.conds.map(function (c) { return c.ok; }), done = and3(results) === 'skip';
        out.concls = cs.map(function (c) {
          var hit = !done && logicHit(c.logic, results);
          if (hit) done = true;
          return { value: c.value, logic: c.logic, hit: hit };
        });
      }
      /* 导致当前结论的条件：通常是不满足的那些；结论配成「满足条件即不合格」时取满足的那些 */
      var hitC = out.concls.filter(function (c) { return c.hit; })[0];
      out.hit = hitC || null;
      var want = !!hitC && !out.count && /^当满足/.test(hitC.logic);
      out.conds.forEach(function (c) {
        if (c.ok !== want) return;
        c.items.forEach(function (x) { if (x.ok === want) out.fails.push(Object.assign({ no: c.no }, x)); });
      });
      return out;
    }
    function refName(ref, fallback) {
      if (!ref) return fallback;
      if (ref.spec) return ref.spec.label;
      return ref.P ? ref.P.name : fallback;
    }
    /** 列头悬停说明：计算值的汇总方式或计算公式，公式型标称值的计算公式；其余标称值返回 null */
    function calcInfo(P) {
      var c = P.cfg, nom = P.kind === 'nominal';
      if (nom && (c.type !== '公式' || !c.v || (!str(c.v.formula).trim() && !(c.v.formulaRef && c.v.formulaRef.formulaId)))) return null;
      var round = nom ? c.v.round : c.round;
      var info = { type: nom || c.calcType === '算术表达式型' ? 'expr' : 'stat', bind: nom ? '' : c.bind || '', round: '' };
      var rc = round && (round.base || round);
      if (rc && rc.mode) {
        info.round = rc.mode + (rc.mode === '指定间隔修约' ? ' ' + rc.interval : rc.mode === '直接取值' ? ' ' + rc.direct : rc.digits != null && rc.digits !== '' ? '，保留 ' + rc.digits + ' 位小数' : '');
        if (round.condOn) info.round += '（含条件修约）';
      }
      if (info.type === 'stat') {
        var stt = c.stat || {};
        info.kind = stt.kind || '算术平均值';
        info.sources = ((stt.sources && stt.sources.length) ? stt.sources : str(stt.source).split('、').filter(Boolean)).slice();
        return info;
      }
      var ex = (nom ? c.v : c.expr) || {}, f = str(ex.formula).trim(), ref = ex.formulaRef || null;
      var tag = /^\[(F-\d+)\s*v(\d+)\]\s*([^：:]*)[：:]?\s*/i.exec(f);
      var fid = (ref && ref.formulaId) || (tag && tag[1]);
      var item = fid ? formulaOf(fid) : null;
      var ver = item ? FormulaStore.getVer(item.formula, (ref && ref.version) || (tag && Number(tag[2]))) : null;
      var body = tag ? f.slice(tag[0].length) : f;
      if (ver && ver.humanExpr) body = ver.humanExpr;
      else if (!body && ((ver && ver.normalExpr) || (ref && ref.normalExpr))) body = str((ver && ver.normalExpr) || ref.normalExpr).replace(/\{[^}|]*\|([^}]*)\}/g, '$1');
      if (!fid) body = body.replace(/\*\*/g, '^').replace(/\*/g, ' × ').replace(/\s*×\s*/g, ' × ');
      if (body && !/[=＝]/.test(body)) body = (P.symbol || P.name) + ' = ' + body;
      info.formula = body;
      info.source = fid ? ((item && item.formula.name) || (ref && ref.formulaName) || (tag && tag[3]) || fid) + '（' + fid + '）' : '';
      info.perMeasure = !nom && /实测/.test(ex.binding || '');
      info.vars = [];
      var comp = compile(P, ex);
      info.err = comp.err || '';
      var seen = {};
      (comp.tokens || []).forEach(function (t) {
        if (t.t !== 'var' || 'konst' in t.ref) return;
        var name = refName(t.ref, '');
        var sym = t.sym || (t.ref.P ? t.ref.P.symbol : t.ref.spec.symbol) || '';
        if (!name || seen[sym + '|' + name]) return;
        if (t.tok && key(t.tok).indexOf(key(name)) === 0) return;
        seen[sym + '|' + name] = 1;
        if (t.ref.P && t.ref.P.test !== P.test) name += '（' + t.ref.P.test.name + '）';
        info.vars.push([sym, name]);
      });
      return info;
    }
    /* ── 依赖关系：参数直接引用了哪些参数 ── */
    function collector(self) {
      var out = [];
      function add(r) { var Q = r && r.P ? r.P : r; if (Q && Q.test && Q !== self && out.indexOf(Q) < 0) out.push(Q); }
      function formula(P, h) { if (h) (compile(P, h).tokens || []).forEach(function (t) { if (t.t === 'var') add(t.ref); }); }
      function ifs(P, list) { (list || []).forEach(function (f) { add(resolve(P.test, P.table, f.test, f.kind, f.varName)); }); }
      function round(P, rc) { if (rc && rc.condOn) (rc.rules || []).forEach(function (r) { ifs(P, r.ifs); }); }
      return { out: out, add: add, formula: formula, ifs: ifs, round: round };
    }
    function depsOf(P) {
      if (P._deps) return P._deps;
      var c = P.cfg, k = collector(P);
      if (c.visibility === 'when' && c.when && c.when.source) k.add(findParam(P.test, 'measured', c.when.source, P.table));
      if (P.kind === 'computed') {
        k.round(P, c.round);
        if (c.calcType === '算术表达式型') k.formula(P, c.expr);
        else {
          var stt = c.stat || {};
          ((stt.sources && stt.sources.length) ? stt.sources : str(stt.source).split('、').filter(Boolean)).forEach(function (s) {
            k.add(matchIn(P.test.params.filter(function (x) { return x !== P && (x.kind === 'measured' || x.kind === 'computed'); }), s));
          });
        }
      } else if (P.kind === 'measured') k.round(P, c.round);
      else if (P.kind === 'preset' && c.mappingOn) {
        if (c.mappingType === '条件映射') (c.rules || []).forEach(function (r) {
          k.ifs(P, r.ifs);
          if (r.thenMode === '公式计算') { k.formula(P, r); k.round(P, r.round); }
        });
        else ['preset', 'measured', 'computed'].forEach(function (g) {
          var vs = (c.vars || {})[g] || {};
          (vs.params || []).forEach(function (l) {
            var r = resolve(P.test, P.table, vs.test, g, l);
            k.add(r);
            if (g === 'computed' && r && r.P && isShieldIncrement(P, r.P)) k.add(shieldTotal(P.test));
          });
        });
      } else if (P.kind === 'nominal') {
        if (c.type === '公式') { k.formula(P, c.v); k.round(P, (c.v || {}).round); }
        else if (c.multi) (c.vars || []).forEach(function (d) {
          k.add(resolve(P.test, P.table, d.test || ((c.varsByKind || {})[d.kind] || {}).test || '', d.kind, d.label));
        });
      }
      return (P._deps = k.out);
    }
    function judgeDeps(tb) {
      if (tb._jdeps) return tb._jdeps;
      var j = tb.judge, T = tb.test, k = collector(null);
      function cmp(c) {
        k.add(resolve(T, tb, '', c.leftType || '计算值', c.left));
        var side = c.side || '标称值对比';
        if (side === '标称值对比' || c.rightWhat !== '自定义数值') k.add(resolve(T, tb, '', side === '标称值对比' ? 'nominal' : (c.rightParamType || 'measured'), c.right));
      }
      if (configured(j) && j.method !== '人工判定') {
        if (j.path === '计数判定') (j.countRules || []).forEach(function (r) { if (r.field && r.field !== '行结论') k.add(findParam(T, 'measured', r.field, tb)); });
        else (j.conditions || []).forEach(function (c) {
          if (c.source) return;
          if (!c.branch) { cmp(c); return; }
          (c.branches || []).forEach(function (b) {
            (b.ifs || []).forEach(function (f) { k.add(resolve(T, tb, '', f.type, f.v)); });
            (b.thens || []).forEach(cmp);
          });
        });
      }
      return (tb._jdeps = k.out);
    }

    /** 判定条件右侧经过折算的限值，如 80%×t_os−0.2 */
    function judgeLimits(tb, row) {
      var j = tb.judge, out = [];
      if (!configured(j) || j.method === '人工判定' || j.path === '计数判定') return out;
      (j.conditions || []).forEach(function (c) {
        if (c.source || c.branch || !modText(c.rightPct) || (c.side || '标称值对比') !== '标称值对比') return;
        var L = resolve(tb.test, tb, '', c.leftType || '计算值', c.left), R = resolve(tb.test, tb, '', 'nominal', c.right);
        if (!R || !R.P) return;
        var rc = refCell(R, row);
        if (rc.v == null || (rc.nom && rc.nom.op)) return;
        var x = num(applyMod(rc.v, c.rightPct));
        if (x == null) return;
        out.push({ P: R.P, left: L && L.P ? L.P.name : str(c.left), text: c.cmp + ' ' + x.toFixed(2) });
      });
      return out;
    }
    function setJudge(tb, j) {
      tb.judge = j;
      tb.test.cfg.judges = Object.assign({}, tb.test.cfg.judges);
      tb.test.cfg.judges[tb.judgeKey] = j;
      tb._jdeps = null;
      reset();
    }

    function rowDone(row) {
      var tb = row.table;
      var filled = tb.measured.every(function (P) {
        if (P.hidden || P.cfg.required === false) return true;
        var c = cell(P, row);
        return c.muted || (c.v != null && c.list.length >= P.times);
      });
      if (!filled) return false;
      if (!configured(tb.judge)) return true;
      return !!judge(tb.test, tb.judgeKey, row).value;
    }
    function persist() {
      if (opts.ephemeral) return;
      var db = readStore(isImpactDemo);
      db[storeId] = { values: sess.values, manual: sess.manual, reasons: sess.reasons, syncedAt: sess.syncedAt, impact: sess.impact };
      writeStore(db, isImpactDemo);
    }

    sess.cell = cell;
    sess.input = rawInput;
    sess.setInput = function (P, row, v) { sess.values[inputKey(P, row)] = str(v).trim(); reset(); };
    sess.setManual = function (T, jk, row, v, reason) {
      var mk = manualKey(T, jk, row);
      sess.manual[mk] = str(v).trim();
      if (str(reason).trim()) sess.reasons[mk] = str(reason).trim(); else delete sess.reasons[mk];
      reset();
    };
    sess.save = persist;
    sess.syncPlan = syncPlan;
    sess.applySync = applySync;
    sess.judge = judge;
    sess.judgeLevel = judgeLevel;
    sess.configured = configured;
    sess.explain = explain;
    sess.calcInfo = calcInfo;
    sess.depsOf = depsOf;
    sess.judgeDeps = judgeDeps;
    sess.collected = collected;
    sess.inputKey = inputKey;
    sess.judgeLimits = judgeLimits;
    sess.setJudge = setJudge;
    sess.sameInput = sameInput;
    sess.mapRow = mapRow;
    sess.clearInputs = function () { sess.values = {}; sess.manual = {}; sess.reasons = {}; sess.syncedAt = ''; reset(); };
    sess.rowDone = rowDone;
    sess.scopeOf = scopeOf;
    /** 临时覆盖若干实测值执行 fn，不落盘 */
    sess.withInputs = function (list, fn) {
      var keep = overrides;
      overrides = {};
      list.forEach(function (o) { overrides[inputKey(o.P, o.row)] = o.value; });
      reset();
      try { return fn(); } finally { overrides = keep; reset(); }
    };
    return sess;
  }

  /** 委托里能按配置展开的电缆样品 */
  function cableSamples(code) {
    var E = global.EntrustMock, st = global.SampleDataStore;
    if (!E || !st || !global.TID || !E.ROWS[code] || !E.ROWS[code][1]) return [];
    var e = E.get(code), out = [];
    e.samples.forEach(function (s, i) {
      var m = s.leafId && st.getSample(s.leafId);
      if (!m || !m.isCable) return;
      var sv = (s.specValues || []).slice();
      /* 导体直径、单丝数等标称表只覆盖 25–300，超出时落到常用规格 */
      if (num(sv[0]) > 300) sv[0] = '95';
      out.push({ code: code, idx: i, sampleId: s.leafId, modelCode: s.modelCode, specValues: sv,
        qty: s.qty, name: s.name, unit: s.unit, acceptDate: e.acceptDate, receiveDate: e.receiveDate, customer: e.customer });
    });
    return out;
  }

  global.CableTestEngine = {
    STORE_KEY: STORE_KEY, DEMO: DEMO, IMPACT_DEMO: IMPACT_DEMO,
    cableSamples: cableSamples, createSession: createSession, loadConfigs: loadConfigs,
    roundNum: roundNum, compare: compare, label: label
  };
})(typeof window !== 'undefined' ? window : globalThis);
