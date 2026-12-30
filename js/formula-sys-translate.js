/**
 * 公式库「系统转译」：纯本地规则解析，不调用 AI、不发网络请求。
 * 适用于私有化部署等无法使用 AI 的环境，把手输公式文本转成
 * 规范公式（{参数名称|符号}）、人可读式和符号清单。
 *
 * 输出：{ ok, error } 或 { ok, normalExpr, humanExpr, resultKey, percent, symbols, missing, borrowed, warnings }
 */
(function (global) {
  'use strict';

  var SUB_MAP = {
    '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
    'ₐ': 'a', 'ₑ': 'e', 'ₕ': 'h', 'ᵢ': 'i', 'ⱼ': 'j', 'ₖ': 'k', 'ₗ': 'l', 'ₘ': 'm', 'ₙ': 'n',
    'ₒ': 'o', 'ₚ': 'p', 'ᵣ': 'r', 'ₛ': 's', 'ₜ': 't', 'ᵤ': 'u', 'ᵥ': 'v', 'ₓ': 'x'
  };
  var SUP_MAP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '' };

  /* name: [规范名, 最少参数, 最多参数] */
  var FUNCS = {
    sqrt: ['sqrt', 1, 1], cbrt: ['cbrt', 1, 1], abs: ['abs', 1, 1],
    ln: ['ln', 1, 1], lg: ['lg', 1, 1], log10: ['lg', 1, 1], log: ['log', 1, 2], exp: ['exp', 1, 1],
    sin: ['sin', 1, 1], cos: ['cos', 1, 1], tan: ['tan', 1, 1],
    asin: ['asin', 1, 1], acos: ['acos', 1, 1], atan: ['atan', 1, 1],
    floor: ['floor', 1, 1], ceil: ['ceil', 1, 1], round: ['round', 1, 2],
    pow: ['pow', 2, 2], power: ['pow', 2, 2],
    max: ['max', 1, 99], min: ['min', 1, 99], sum: ['sum', 1, 99],
    avg: ['avg', 1, 99], average: ['avg', 1, 99], mean: ['avg', 1, 99],
    '开方': ['sqrt', 1, 1], '平方根': ['sqrt', 1, 1], '绝对值': ['abs', 1, 1],
    '最大值': ['max', 1, 99], '最小值': ['min', 1, 99], '求和': ['sum', 1, 99],
    '平均值': ['avg', 1, 99], '平均': ['avg', 1, 99]
  };

  var UNIT_BASE = {};
  ('mm cm dm m km μm um nm mg g kg t μg ug ng mL ml L l μL uL s ms min h d ' +
   'N kN Pa kPa MPa GPa bar A mA kA μA uA V mV kV W kW MW VA kVA MVA Wh kWh J kJ MJ cal kcal ' +
   'Ω kΩ MΩ GΩ mΩ μΩ Hz kHz MHz GHz F μF uF nF pF H mH C pC S μS mS ' +
   'K ℃ °C ° % ‰ mol mmol μmol ppm ppb dB lx lm cd rad r rpm ' +
   '根 次 个 只 件 支 条 米 毫米 厘米 克 千克 毫克 升 毫升 秒 分 分钟 小时 天 度').split(' ').forEach(function (u) { UNIT_BASE[u] = 1; });

  var LETTER = 'A-Za-z\\u0391-\\u03A9\\u03B1-\\u03C9\\u03D1\\u03D5\\u03D6\\u03F5\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u024F\\u1E00-\\u1EFF';
  var MARK = '\\u0300-\\u036F';
  var CJK = '\\u4e00-\\u9fa5';
  var reLetter = new RegExp('[' + LETTER + ']');
  var reCjk = new RegExp('[' + CJK + ']');
  var reIdStart = new RegExp('[' + LETTER + CJK + ']');
  var reIdChar = new RegExp('[' + LETTER + MARK + CJK + '0-9_]');

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function dict() { return Object.create(null); }
  function fail(msg) { var e = new Error(msg); e.parse = true; throw e; }
  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function subToAscii(s) {
    return String(s || '').replace(/[₀-₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ]+/g, function (sub) {
      var out = '';
      for (var i = 0; i < sub.length; i++) out += SUB_MAP[sub.charAt(i)];
      return '_' + out;
    });
  }
  function normKey(k) {
    return subToAscii(String(k || '').trim()).replace(/_\{([^{}]+)\}/g, '_$1').replace(/µ/g, 'μ').replace(/\u2126/g, 'Ω');
  }
  function cleanMeaning(s) {
    return String(s == null ? '' : s).replace(/[{}|]/g, '').replace(/\s+/g, ' ').trim();
  }
  function isPlaceholder(m, key) {
    m = String(m || '').trim();
    return !m || m === '参数 ' + key || m === '参数' + key;
  }

  function halfWidth(s) {
    return String(s || '')
      .replace(/\r\n?/g, '\n')
      .replace(/[\uFF01-\uFF5E]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .replace(/[\u3000\u00A0\u2002-\u200A]/g, ' ')
      .replace(/[\u200B\uFEFF]/g, '')
      .replace(/µ/g, 'μ').replace(/\u2126/g, 'Ω');
  }

  function isUnit(u) {
    u = String(u || '').trim();
    if (!u || u.length > 16) return false;
    if (UNIT_BASE[u]) return true;
    if (/^°?[℃°C]%?$/.test(u) && u.length > 1) return true;
    var parts = u.split(/\s*[\/·⋅*.]\s*/);
    return parts.every(function (p) {
      if (UNIT_BASE[p]) return true;
      var base = p.replace(/(\^?\(?-?[23]\)?|[²³]|⁻?[¹²³])$/, '');
      return base !== p && !!UNIT_BASE[base];
    });
  }

  /* ───────── 符号说明（式中：m——试样质量，g） ───────── */
  var DEF_MARK = /(^|[\s;。,])(?:式中|其中|符号说明|符号含义|符号定义|参数说明)\s*[:：]?/;

  function parseDef(line, strict) {
    var s = line.trim().replace(/[;。.,\s]+$/, '');
    if (!s) return null;
    var m = s.match(/^(.+?)\s*(?:[—–―─]+|-{2,}|:)\s*(.+)$/);
    if (!m) {
      var eq = s.match(/^([^=]+?)\s*=\s*(.+)$/);
      if (eq && (!strict || (reCjk.test(eq[2].charAt(0)) && !/[+\-*\/×÷()]/.test(eq[2].replace(/\([^)]*\)\s*$/, ''))))) m = eq;
    }
    if (!m && !strict) {
      m = s.match(new RegExp('^([' + LETTER + MARK + '0-9_,+]+)\\s*(?:表示|代表|为|是|-)\\s*(.+)$')) ||
          s.match(new RegExp('^([' + LETTER + MARK + '0-9_,+]+)\\s+([' + CJK + '].*)$'));
    }
    if (!m) return null;
    var key = normKey(m[1]);
    var body = m[2].trim();
    if (!key || key.length > 30 || !reIdStart.test(key.charAt(0)) || /[\s=()*\/%^{}|]/.test(key)) return null;
    var numOnly = body.match(/^([0-9]+(?:\.[0-9]+)?)\s*([^\s0-9+\-*\/×÷()]{0,10})$/);
    if (strict && !reCjk.test(body)) return null;

    var def = { key: key, meaning: '', unit: '', constValue: '' };
    if (numOnly && (!numOnly[2] || isUnit(numOnly[2]))) {
      def.constValue = numOnly[1];
      def.unit = numOnly[2] || '';
      return def;
    }
    var cv = body.match(/[,(\s]*(?:取值为|取值|取|值为|常数为|=)\s*([0-9]+(?:\.[0-9]+)?)\)?$/);
    if (cv && cv.index > 0) { def.constValue = cv[1]; body = body.slice(0, cv.index).trim(); }

    var u;
    if ((u = body.match(/^(.*?)[,\s]*单位\s*(?:为|是|:)?\s*(.+)$/))) {
      var inner = u[2].match(/\(([^()]+)\)\s*$/);
      def.unit = (inner ? inner[1] : u[2]).trim();
      body = u[1];
    } else if ((u = body.match(/^(.*?)\s*\(([^()]+)\)\s*$/)) && (isUnit(u[2]) || (!reCjk.test(u[2]) && u[2].length <= 12 && !/^[0-9.]+$/.test(u[2])))) {
      def.unit = u[2].trim();
      body = u[1];
    } else if ((u = body.match(/^(.*),\s*([^,]+)$/)) && (isUnit(u[2]) || (!reCjk.test(u[2]) && u[2].trim().length <= 12 && !/^[0-9.]+$/.test(u[2].trim())))) {
      def.unit = u[2].trim();
      body = u[1];
    }
    def.meaning = cleanMeaning(body.replace(/[,\s]+$/, ''));
    if (!def.meaning && !def.constValue) return null;
    return def;
  }

  function splitSource(text) {
    var src = halfWidth(text).trim();
    var formulaPart = src, defPart = '';
    var mk = src.match(DEF_MARK);
    if (mk && mk.index > 0) {
      formulaPart = src.slice(0, mk.index);
      defPart = src.slice(mk.index + mk[0].length);
    }
    var lines = [], defs = dict(), warnings = [];
    formulaPart.split('\n').forEach(function (line) {
      line = line.trim();
      if (!line) return;
      if (lines.length) {
        var segs = line.split(';').filter(function (x) { return x.trim(); });
        var parsed = segs.map(function (x) { return parseDef(x, true); });
        if (parsed.length && parsed.every(Boolean)) {
          parsed.forEach(function (d) { defs[d.key] = d; });
          return;
        }
      }
      lines.push(line);
    });
    defPart.split(/[\n;]/).forEach(function (seg) {
      seg = seg.trim();
      if (!seg) return;
      var d = parseDef(seg, false);
      if (d) defs[d.key] = d;
      else warnings.push('未能识别符号说明「' + seg + '」');
    });
    /* 多行公式：续行须以运算符衔接或处在未闭合括号内 */
    var expr = '';
    lines.forEach(function (line, i) {
      if (i > 0) {
        var open = (expr.match(/[(\[]/g) || []).length - (expr.match(/[)\]]/g) || []).length;
        var joined = /[+\-*\/×÷·−^=(,]$/.test(expr) || /^[+\-*\/×÷·−^)]/.test(line);
        if (open <= 0 && !joined) fail('一次只能转译一条公式，无法识别第 ' + (i + 1) + ' 行「' + line + '」。符号说明请写成「m——试样质量(g)」');
        expr += ' ';
      }
      expr += line;
    });
    return { expr: expr, defs: defs, warnings: warnings };
  }

  /* ───────── 库内已有符号 ───────── */
  function normStd(s) {
    return halfWidth(s).replace(/\s+/g, '').replace(/[—–−]/g, '-').toLowerCase().replace(/-\d{4}$/, '');
  }
  function libRows(opts) {
    if (opts.library) return opts.library;
    var store = global.FormulaStore;
    if (!store || !store.list) return [];
    try { return store.list({}); } catch (e) { return []; }
  }
  function sameStd(a, b) { a = normStd(a); return !!a && a === normStd(b); }

  function collect(rows, excludeId, pick) {
    var out = dict(), conflict = dict();
    rows.forEach(function (r) {
      if (!r || !r.formula || r.formula.id === excludeId || !pick(r)) return;
      ((r.currentVer && r.currentVer.symbols) || []).forEach(function (s) {
        if (!s || !s.key || isPlaceholder(s.meaning, s.key) || /^[0-9.]+$/.test(s.key)) return;
        var k = normKey(s.key);
        if (out[k] && out[k].meaning !== s.meaning) conflict[k] = true;
        if (!out[k]) out[k] = s;
      });
    });
    Object.keys(conflict).forEach(function (k) { delete out[k]; });
    return out;
  }

  /* ───────── 词法 ───────── */
  /* 先藏起 {参数名称|符号}，避免名称里的字符被当成运算符改写 */
  function normalizeExpr(s) {
    var stash = [];
    s = s.replace(/\{([^{}|]*)\|([^{}|]+)\}/g, function (all) { stash.push(all); return '\uE010' + (stash.length - 1) + '\uE011'; });
    return normalizePlain(s).replace(/\uE010(\d+)\uE011/g, function (all, n) { return stash[+n]; });
  }
  function normalizePlain(s) {
    s = s.replace(/^(?:计算公式|公式)\s*:\s*/, '');
    s = s.replace(/[\s;。.,]+$/, '');
    s = s.replace(/(?:[….·]{2,}|\s)\s*\(\s*[A-Z]?\.?\d{1,2}\s*\)$/, function (m0, off, all) {
      /* 「a (1)」这类尾部公式编号；前面是运算符时保留 */
      return /[+\-*\/×÷·−^=(]$/.test(all.slice(0, off)) ? m0 : '';
    });
    if (/\\[a-zA-Z]/.test(s)) fail('暂不支持 LaTeX 写法，请改用普通文本，如 (a + b) / c、sqrt(a)');
    s = subToAscii(s);
    s = s.replace(/_\{([^{}|]+)\}/g, '_$1').replace(/\^\{([^{}|]+)\}/g, '^($1)');
    s = s.replace(/[⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, function (sup) {
      var out = '';
      for (var i = 0; i < sup.length; i++) out += SUP_MAP[sup.charAt(i)];
      return /^-/.test(out) ? '^(' + out + ')' : '^' + out;
    });
    s = s.replace(/\*\*/g, '^')
      .replace(/[×✕✖⨯·⋅∙•∗∗]/g, '*')
      .replace(/[÷∕⁄]/g, '/')
      .replace(/[−–—‐‑―]/g, '-')
      .replace(/[\[【〔]/g, '(').replace(/[\]】〕]/g, ')')
      .replace(/、/g, ',');
    return s.trim();
  }

  function unprotect(u) {
    return u.replace(/\uE002/g, '²').replace(/\uE003/g, '³').replace(/\uE004/g, '/').replace(/\uE005/g, '·');
  }
  function funcOf(name) {
    var k = String(name).toLowerCase();
    return has(FUNCS, k) ? FUNCS[k] : null;
  }

  function tokenize(s, known) {
    var toks = [], i = 0, stack = [];
    var special = Object.keys(known).filter(function (k) { return /[,+\-.'′]/.test(k); })
      .sort(function (a, b) { return b.length - a.length; });
    var inAbs = false;

    function multiArg() {
      for (var j = stack.length - 1; j >= 0; j--) if (stack[j]) return stack[j][2] > 1;
      return false;
    }
    function push(t, v, extra) {
      var o = { t: t, v: v };
      if (extra) for (var k in extra) o[k] = extra[k];
      toks.push(o);
      return o;
    }

    while (i < s.length) {
      var c = s.charAt(i), rest = s.slice(i), m;
      if (/\s/.test(c)) { i++; continue; }

      if ((m = rest.match(/^(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+(?![A-Za-z_]))?/))) {
        var num = m[0];
        if (num.charAt(0) === '.') num = '0' + num;
        push('num', num);
        i += m[0].length;
        if (s.charAt(i) === '.' && /\d/.test(s.charAt(i + 1))) fail('数字格式不正确：' + num + s.slice(i, i + 3));
        continue;
      }
      if (c === '{') {
        m = rest.match(/^\{([^{}|]*)\|([^{}|]+)\}/);
        if (!m) fail('花括号写法应为 {参数名称|符号}');
        push('id', normKey(m[2]), { meaning: cleanMeaning(m[1]) });
        i += m[0].length;
        continue;
      }
      if (reIdStart.test(c)) {
        var id = '';
        for (var q = 0; q < special.length; q++) {
          if (rest.indexOf(special[q]) === 0 && !reIdChar.test(rest.charAt(special[q].length))) { id = special[q]; break; }
        }
        var len = id.length;
        if (!id) {
          while (len < rest.length) {
            var ch = rest.charAt(len);
            if (reIdChar.test(ch)) { len++; continue; }
            if ((ch === "'" || ch === '′') && len > 0) { len++; continue; }
            if (id === '' && rest.slice(0, len).indexOf('_') > 0) {
              var tail = rest.slice(len);
              var sub = tail.match(/^\+[A-Za-z0-9]+,[A-Za-z0-9]+(?![A-Za-z0-9_(])/);
              if (sub && !multiArg()) { len += sub[0].length; continue; }
              sub = tail.match(/^,[A-Za-z0-9]+(?![A-Za-z0-9_(])/);
              if (sub && !multiArg()) { len += sub[0].length; continue; }
            }
            break;
          }
          id = rest.slice(0, len);
          if (/_$/.test(id)) fail('符号「' + id + '」的下标不完整');
          /* 中文参数名后带序号：铜带宽度 1 */
          if (reCjk.test(id.charAt(id.length - 1)) && !funcOf(id)) {
            var seq = rest.slice(len).match(/^\s+(\d+)(?=\s*(?:$|[+\-*\/^),|(]))/);
            if (seq) { id = id + ' ' + seq[1]; len += seq[0].length; }
          }
          /* 2πr → π * r */
          if (id.charAt(0) === 'π' && id.length > 1 && reLetter.test(id.charAt(1)) && !known[id]) { id = 'π'; len = 1; }
        }
        i += len;
        var after = s.slice(i);
        var fn = funcOf(id);
        if (fn && /^\s*\(/.test(after) && !known[id]) {
          i += after.indexOf('(') + 1;
          push('fn', fn[0], { fn: fn });
          stack.push(fn);
          continue;
        }
        var tok = push('id', id);
        var um = after.match(/^\(([^()]+)\)/);
        var unit = um ? unprotect(um[1]).trim() : '';
        if (um && isUnit(unit) && !known[normKey(unit)]) {
          tok.unit = unit;
          i += um[0].length;
        }
        continue;
      }
      if (c === '√') {
        i++;
        if (/^\s*\(/.test(s.slice(i))) {
          i = s.indexOf('(', i) + 1;
          push('fn', 'sqrt', { fn: FUNCS.sqrt });
          stack.push(FUNCS.sqrt);
        } else push('root', '√');
        continue;
      }
      if (c === '(') { push('(', c); stack.push(null); i++; continue; }
      if (c === ')') {
        if (!stack.length) fail('括号不匹配：多了一个右括号「)」');
        stack.pop(); push(')', c); i++; continue;
      }
      if (c === '|') {
        if (!inAbs) { push('fn', 'abs', { fn: FUNCS.abs }); stack.push(FUNCS.abs); inAbs = true; }
        else { stack.pop(); push(')', ')'); inAbs = false; }
        i++; continue;
      }
      if (c === ',') { push(',', c); i++; continue; }
      if (c === '%' || c === '‰') { push('pct', c); i++; continue; }
      if ('+-*/^'.indexOf(c) >= 0) { push('op', c); i++; continue; }
      if (c === '=') fail('公式中只能有一个等号「=」');
      if ('<>≤≥≠≈'.indexOf(c) >= 0) fail('暂不支持比较运算「' + c + '」，请只填写计算表达式');
      if (c === '∑') fail('暂不支持求和记号「' + c + '」，请改写为 sum(a, b, c)');
      if (/[\uE002-\uE005]/.test(c)) fail('「' + unprotect(s.slice(Math.max(0, i - 6), i + 4)) + '」附近的写法无法解析');
      fail('无法识别的字符「' + c + '」');
    }
    if (inAbs) fail('绝对值符号「|」没有成对出现');
    if (stack.length) fail('括号不匹配：缺少右括号「)」');
    return toks;
  }

  /* ───────── 语法校验 + 输出 ───────── */
  function parse(toks) {
    var p = 0, out = [];
    function peek() { return toks[p]; }
    function isOp(v) { var t = toks[p]; return t && t.t === 'op' && (!v || t.v === v); }
    function emit(t, v, extra) { var o = { t: t, v: v }; if (extra) for (var k in extra) o[k] = extra[k]; out.push(o); return o; }
    function show(t) { return t.t === 'fn' ? t.v + '(' : t.v; }

    function expr() {
      term();
      while (isOp('+') || isOp('-')) { emit('op', toks[p++].v); term(); }
    }
    function term() {
      unary();
      for (;;) {
        var t = peek(), prev = toks[p - 1];
        if (isOp('*') || isOp('/')) { emit('op', toks[p++].v); unary(); continue; }
        if (t && (t.t === 'id' || t.t === '(' || t.t === 'fn' || t.t === 'num' || t.t === 'root')) {
          var ok = (prev.t === 'num' && t.t !== 'num') || (prev.t === ')' && t.t !== 'num') ||
                   (prev.t === 'id' && (t.t === '(' || t.t === 'fn' || t.t === 'root' || prev.v === 'π'));
          if (!ok) fail('「' + show(prev) + '」与「' + show(t) + '」之间缺少运算符');
          emit('op', '*'); unary(); continue;
        }
        break;
      }
    }
    function unary() {
      if (isOp('-')) { p++; emit('neg', '-'); unary(); return; }
      if (isOp('+')) { p++; unary(); return; }
      power();
    }
    function power() {
      postfix();
      if (isOp('^')) { p++; emit('pow', '^'); unary(); }
    }
    function postfix() {
      var start = out.length;
      atom();
      while (peek() && peek().t === 'pct') {
        var base = toks[p++].v === '%' ? '100' : '1000';
        var inner = out.splice(start);
        emit('(', '(');
        inner.forEach(function (o) { out.push(o); });
        emit('op', '/'); emit('num', base); emit(')', ')');
      }
    }
    function atom() {
      var t = peek();
      if (!t) fail('公式不完整，结尾缺少变量或数值');
      if (t.t === 'num') { p++; emit('num', t.v); return; }
      if (t.t === 'id') { p++; emit('id', t.v, { meaning: t.meaning, unit: t.unit }); return; }
      if (t.t === 'root') { p++; emit('fn', 'sqrt'); atom(); emit(')', ')'); return; }
      if (t.t === '(') {
        p++; emit('(', '(');
        if (peek() && peek().t === ')') fail('括号内不能为空');
        expr();
        expectClose();
        return;
      }
      if (t.t === 'fn') {
        p++; emit('fn', t.v);
        var n = 0;
        if (peek() && peek().t !== ')') {
          for (;;) {
            expr(); n++;
            if (peek() && peek().t === ',') { p++; emit(',', ','); continue; }
            break;
          }
        }
        if (n < t.fn[1] || n > t.fn[2]) {
          fail('函数 ' + t.v + ' 需要' + (t.fn[1] === t.fn[2] ? ' ' + t.fn[1] + ' 个' : t.fn[2] > 9 ? '至少 ' + t.fn[1] + ' 个' : ' ' + t.fn[1] + '~' + t.fn[2] + ' 个') + '参数，当前为 ' + n + ' 个');
        }
        expectClose();
        return;
      }
      if (t.t === ',') fail('逗号「,」只能用于分隔函数参数，如 max(a, b)');
      fail('「' + show(t) + '」前面缺少变量或数值');
    }
    function expectClose() {
      var t = peek();
      if (t && t.t === ')') { p++; emit(')', ')'); return; }
      if (t && t.t === ',') fail('逗号「,」只能用于分隔函数参数，如 max(a, b)');
      fail('括号内的表达式无法解析');
    }

    if (!toks.length) fail('等号右侧缺少计算表达式');
    expr();
    if (p < toks.length) {
      var t = peek();
      if (t.t === ',') fail('逗号「,」只能用于分隔函数参数，如 max(a, b)');
      fail('「' + show(t) + '」附近的写法无法解析');
    }
    return out;
  }

  function render(out, meaningOf) {
    return out.map(function (o) {
      switch (o.t) {
        case 'id': return '{' + (meaningOf[o.v] || '') + '|' + o.v + '}';
        case 'op': return ' ' + o.v + ' ';
        case 'fn': return o.v + '(';
        case ',': return ', ';
        default: return o.v;
      }
    }).join('');
  }

  function prepare(rhs, known) {
    var percent = false;
    /* 末尾「× 100%」沿用库内约定：规范式写 * 100，人可读式保留 % */
    var m = rhs.match(/\*\s*100\s*%$/);
    if (m) {
      var head = rhs.slice(0, m.index);
      var depth = (head.match(/\(/g) || []).length - (head.match(/\)/g) || []).length;
      if (depth === 0 && head.trim()) { rhs = head + '* 100'; percent = true; }
    }
    return { out: parse(tokenize(rhs, known)), percent: percent };
  }

  function splitEq(expr) {
    var at = expr.replace(/\{[^{}]*\}/g, function (b) { return b.replace(/./g, '#'); }).indexOf('=');
    if (at < 0) return { left: '', right: expr };
    var left = expr.slice(0, at).trim();
    if (!left) fail('等号左侧缺少结果符号');
    return { left: left, right: expr.slice(at + 1).trim() };
  }

  function resultKeyOf(left, keys) {
    if (!left) return '';
    var k = unprotect(left).replace(/^\{[^{}|]*\|([^{}|]+)\}$/, '$1').trim();
    var um = k.match(/^(.+?)\s*\(([^()]+)\)$/);
    if (um && isUnit(um[2])) k = um[1].trim();
    k = normKey(k);
    if (!reIdStart.test(k.charAt(0)) || /[=*\/^(){}|<>]/.test(k) || / - | \+ /.test(k)) return '';
    if (!reCjk.test(k) && /[\s-]/.test(k)) return '';
    /* 结果符号与右侧变量同名（忽略大小写/下划线）时不保留，避免引用侧把变量误判为结果 */
    var nk = k.replace(/_/g, '').toLowerCase();
    var re;
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].replace(/_/g, '').toLowerCase() === nk) return '';
      re = new RegExp('(^|[^A-Za-z0-9_Α-Ωα-ω])' + escRe(keys[i]) + '([^A-Za-z0-9_Α-Ωα-ω₀-₉]|$)');
      if (re.test(k)) return '';
    }
    return k;
  }

  function guessType(meaning) {
    if (/标称|额定|公称/.test(meaning)) return '标称值';
    if (/系数|常数|倍数/.test(meaning)) return '预设值';
    if (/平均|最大|最小|中间值|中位|总和|合计/.test(meaning)) return '计算值';
    return '实测值';
  }

  function humanFrom(normalExpr, resultKey, percent) {
    var body = String(normalExpr || '')
      .replace(/\{[^{}|]*\|([^{}]+)\}/g, '$1')
      .replace(/\s*\*\s*/g, ' × ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!body) return '';
    if (percent) body = body.replace(/×\s*100$/, '× 100%');
    return resultKey && body.indexOf('=') < 0 ? resultKey + ' = ' + body : body;
  }
  function metaFromHuman(human) {
    var s = String(human || ''), at = s.indexOf('=');
    return { resultKey: at > 0 ? s.slice(0, at).trim() : '', percent: /×\s*100\s*%$/.test(s) };
  }

  function skeleton(normalExpr) {
    return String(normalExpr || '').replace(/\{[^{}|]*\|([^{}]+)\}/g, '{$1}').replace(/\s+/g, '');
  }

  function buildSymbols(out, ctx) {
    var syms = [], seen = dict(), meaningOf = dict(), missing = [], borrowed = [];
    out.forEach(function (o) {
      if (o.t !== 'id') return;
      var k = o.v;
      if (seen[k]) {
        if (o.unit && !seen[k].unit) seen[k].unit = o.unit;
        return;
      }
      var def = ctx.defs[k], prev = ctx.prev[k], lib = ctx.lib[k];
      var explicit = '';
      for (var j = 0; j < out.length; j++) if (out[j].t === 'id' && out[j].v === k && out[j].meaning) { explicit = out[j].meaning; break; }
      if (!explicit && def) explicit = def.meaning;

      var sym = { key: k, kind: '参数变量', meaning: '', unit: '', defaultType: '实测值', constValue: '', bindLevel: '', confirmed: false };
      var isPi = k === 'π' || k === 'pi' || k === 'PI';
      var sameDef = !!(ctx.oldDefs && ctx.oldDefs[k] && ctx.oldDefs[k].meaning === explicit);
      /* 业务含义选填：人工留空的符号在重新转译 / 校验时保持留空 */
      var keptBlank = !!prev && !String(prev.meaning || '').trim() && (!!ctx.sameRun || sameDef) && (!explicit || sameDef);
      var keepPrev = keptBlank || (prev && !isPlaceholder(prev.meaning, k) && (!explicit || explicit === prev.meaning || sameDef));
      if (keepPrev) {
        sym = JSON.parse(JSON.stringify(prev));
        sym.key = k;
      } else if (explicit) {
        sym.meaning = explicit; sym.confirmed = true; sym.defaultType = guessType(explicit);
        if (lib && lib.meaning === explicit) { sym.unit = lib.unit || ''; sym.defaultType = lib.defaultType || sym.defaultType; }
      } else if (isPi) {
        sym.kind = '常量'; sym.meaning = '圆周率'; sym.defaultType = '常量'; sym.constValue = '3.1416'; sym.confirmed = true;
      } else if (reCjk.test(k)) {
        sym.meaning = k; sym.confirmed = true; sym.defaultType = guessType(k);
      } else if (lib) {
        sym.kind = lib.kind || '参数变量'; sym.meaning = cleanMeaning(lib.meaning); sym.unit = lib.unit || '';
        sym.defaultType = lib.defaultType || '实测值'; sym.constValue = lib.constValue || ''; sym.bindLevel = lib.bindLevel || '';
        borrowed.push(k);
      } else {
        if (prev) sym.unit = prev.unit || '';
        sym.confirmed = true;
      }
      if (keepPrev && ctx.oldDefs && ctx.oldDefs[k] && def && ctx.oldDefs[k].unit === def.unit && ctx.oldDefs[k].constValue === def.constValue) def = null;
      if (o.unit && !(keepPrev && sym.unit)) sym.unit = o.unit;
      if (def && def.unit) sym.unit = def.unit;
      if (def && def.constValue) {
        sym.kind = '常量'; sym.defaultType = '常量'; sym.constValue = def.constValue;
        if (!sym.meaning) { sym.meaning = '常量 ' + k; sym.confirmed = true; }
      }
      if (!sym.meaning) missing.push(k);
      seen[k] = sym;
      meaningOf[k] = cleanMeaning(sym.meaning);
      syms.push(sym);
    });
    return { syms: syms, meaningOf: meaningOf, missing: missing, borrowed: borrowed };
  }

  function toDict(list) {
    var d = dict();
    (list || []).forEach(function (s) { if (s && s.key) d[normKey(s.key)] = s; });
    return d;
  }

  function guard(fn) {
    try { return fn(); } catch (e) {
      if (e && e.parse) return { ok: false, error: e.message };
      throw e;
    }
  }

  /** opts: { text, standardNo, prevSymbols, excludeId, library } */
  function translate(opts) {
    opts = opts || {};
    return guard(function () {
      if (!String(opts.text || '').trim()) fail('请先输入公式原文');
      var src = splitSource(opts.text);
      var rows = libRows(opts);
      var prev = toDict(opts.prevSymbols);
      var lib = collect(rows, opts.excludeId, function (r) { return sameStd(opts.standardNo, r.formula.standardNo); });
      var known = dict();
      [lib, prev, src.defs].forEach(function (d) { Object.keys(d).forEach(function (k) { known[k] = 1; }); });

      /* 单位里的上标、斜杠先保护起来，避免被当成运算符 */
      var raw = src.expr.replace(/\(([^()]+)\)/g, function (all, u, off) {
        var before = src.expr.charAt(off - 1);
        if (off > 0 && (reIdChar.test(before) || SUB_MAP[before]) && isUnit(u) && /[²³\/·]/.test(u)) {
          var nm = src.expr.slice(0, off).match(/[A-Za-z\u4e00-\u9fa5]+$/);
          if (nm && funcOf(nm[0])) return all;
          return '(' + u.replace(/²/g, '\uE002').replace(/³/g, '\uE003').replace(/\//g, '\uE004').replace(/·/g, '\uE005') + ')';
        }
        return all;
      });
      var parts = splitEq(normalizeExpr(raw));
      var res = prepare(parts.right, known);
      var keys = res.out.filter(function (o) { return o.t === 'id'; }).map(function (o) { return o.v; });
      if (!keys.length) fail('公式中没有识别到变量，请至少包含一个参数符号');

      /* 整条公式与库内某条完全一致时，沿用其符号含义 */
      var skel = skeleton(render(res.out, {}));
      var same = collect(rows, opts.excludeId, function (r) { return r.currentVer && skeleton(r.currentVer.normalExpr) === skel; });
      Object.keys(same).forEach(function (k) { lib[k] = same[k]; });

      var oldDefs = dict();
      if (opts.prevText) { try { oldDefs = splitSource(opts.prevText).defs; } catch (e) { oldDefs = dict(); } }
      var b = buildSymbols(res.out, { defs: src.defs, oldDefs: oldDefs, sameRun: !!opts.prevText, prev: prev, lib: lib });
      var warnings = src.warnings.slice();
      var resultKey = resultKeyOf(parts.left, keys);
      var leftKey = normKey(parts.left.replace(/\s*\([^()]*\)$/, ''));
      Object.keys(src.defs).forEach(function (k) {
        if (keys.indexOf(k) < 0 && k !== leftKey) warnings.push('符号说明中的「' + k + '」未在公式中出现');
      });
      var normalExpr = render(res.out, b.meaningOf);
      return {
        ok: true,
        normalExpr: normalExpr,
        humanExpr: humanFrom(normalExpr, resultKey, res.percent),
        resultKey: resultKey,
        percent: res.percent,
        symbols: b.syms,
        missing: b.missing,
        borrowed: b.borrowed,
        warnings: warnings
      };
    });
  }

  /** 校验并规整人工修改过的规范公式 */
  function check(normalExpr, symbols, resultKey) {
    return guard(function () {
      var s = halfWidth(normalExpr).trim();
      if (!s) fail('规范公式不能为空');
      var prev = toDict(symbols);
      var known = dict();
      Object.keys(prev).forEach(function (k) { known[k] = 1; });
      var parts = splitEq(normalizeExpr(s));
      var res = prepare(parts.right, known);
      var keys = res.out.filter(function (o) { return o.t === 'id'; }).map(function (o) { return o.v; });
      if (!keys.length) fail('规范公式中没有变量');
      var b = buildSymbols(res.out, { defs: dict(), sameRun: true, prev: prev, lib: dict() });
      return {
        ok: true,
        normalExpr: render(res.out, b.meaningOf),
        symbols: b.syms,
        keys: keys,
        resultKey: resultKeyOf(parts.left || resultKey || '', keys),
        percent: res.percent
      };
    });
  }

  /** 把符号清单里的含义（及改名）写回规范公式 */
  function writeBack(normalExpr, symbols, rename) {
    var map = dict();
    (symbols || []).forEach(function (s) { if (s && s.key) map[s.key] = s; });
    return String(normalExpr || '').replace(/\{([^{}|]*)\|([^{}]+)\}/g, function (all, meaning, key) {
      key = key.trim();
      if (rename && has(rename, key)) key = rename[key];
      var s = map[key];
      return s ? '{' + cleanMeaning(s.meaning) + '|' + key + '}' : all;
    });
  }

  function summary(res) {
    var msg = '系统已按规则完成转译（未调用 AI），拆解出 ' + res.symbols.length + ' 个符号。';
    if (res.borrowed.length) msg += res.borrowed.join('、') + ' 的含义取自公式库已有公式，请在下一步核对确认。';
    if (res.missing.length) msg += (res.borrowed.length ? '' : '请核对下方转译结果。') + res.missing.join('、') + ' 的业务含义可在下一步选填。';
    if (!res.borrowed.length && !res.missing.length) msg += '请核对下方转译结果。';
    if (res.warnings.length) msg += '注意：' + res.warnings.join('；') + '。';
    return msg;
  }

  var api = {
    translate: translate,
    check: check,
    writeBack: writeBack,
    humanFrom: humanFrom,
    metaFromHuman: metaFromHuman,
    summary: summary,
    cleanMeaning: cleanMeaning,
    HINT: '支持 + - × ÷ ^ ( )、sqrt / abs / max / min / avg 等函数；可在公式下方逐行写符号说明，如「m_S,A——试样空气中质量(g)」'
  };
  global.FormulaSys = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
