/**
 * 芹菜 · 联苯菊酯：查表、内插、绝对差值和精密度判定的可演算样例。
 * 抽屉里的公式库与标称表负责配置；本面板负责把数字算出来。
 */
(function (global) {
  'use strict';

  var TABLE = {
    '蔬菜水果食用菌': [
      { c: 0.01, r: 0.003, R: 0.0048 },
      { c: 0.1, r: 0.035, R: 0.046 },
      { c: 0.5, r: 0.12, R: 0.29 }
    ],
    '谷物油料': [
      { c: 0.02, r: 0.0049, R: 0.0088 },
      { c: 0.1, r: 0.035, R: 0.046 },
      { c: 0.5, r: 0.12, R: 0.29 }
    ],
    '茶叶香辛料': [
      { c: 0.05, r: 0.011, R: 0.026 },
      { c: 0.1, r: 0.035, R: 0.046 },
      { c: 0.5, r: 0.12, R: 0.29 }
    ],
    '植物油': [
      { c: 0.02, r: 0.0026, R: 0.0074 },
      { c: 0.1, r: 0.035, R: 0.046 },
      { c: 0.5, r: 0.12, R: 0.29 }
    ]
  };

  var PRESETS = {
    pass: { label: '内插合格', nd1: '检出', nd2: '检出', m1: '10.00', m2: '10.01', rho0: '0', rho1: '0.092', rho2: '0.108', f: '1', matrix: '蔬菜水果食用菌' },
    fail: { label: '精密度不合格', nd1: '检出', nd2: '检出', m1: '10.00', m2: '10.01', rho0: '0', rho1: '0.092', rho2: '0.140', f: '1', matrix: '蔬菜水果食用菌' },
    nd: { label: '原始记录·双未检出', nd1: '未检出', nd2: '未检出', m1: '10.00', m2: '10.01', rho0: '0', rho1: '', rho2: '', f: '1', matrix: '蔬菜水果食用菌' },
    recheck: { label: '一检出一未检出', nd1: '检出', nd2: '未检出', m1: '10.00', m2: '10.01', rho0: '0', rho1: '0.092', rho2: '', f: '1', matrix: '蔬菜水果食用菌' }
  };

  var state = clone(PRESETS.pass);

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function num(v) {
    var n = parseFloat(v);
    return isFinite(n) ? n : NaN;
  }
  function fmt(n, d) {
    if (!isFinite(n)) return '—';
    return n.toFixed(d == null ? 4 : d);
  }
  function sig(n) {
    if (!isFinite(n) || n === 0) return '0';
    var digits = Math.abs(n) >= 1 ? 3 : 2;
    return Number(n).toPrecision(digits);
  }
  function residue(rho, rho0, m) {
    var V1 = 10.0, V2 = 2.0, V3 = 1.0;
    if (!(m > 0) || !isFinite(rho) || !isFinite(rho0)) return NaN;
    return (rho - rho0) * V1 * V3 / (m * V2);
  }
  function bracket(rows, mean) {
    if (mean <= rows[0].c) return { lo: rows[0], hi: rows[0], exact: true, clamped: mean < rows[0].c };
    if (mean >= rows[rows.length - 1].c) {
      var last = rows[rows.length - 1];
      return { lo: last, hi: last, exact: true, clamped: mean > last.c };
    }
    for (var i = 0; i < rows.length - 1; i++) {
      if (mean >= rows[i].c && mean <= rows[i + 1].c) {
        var exact = mean === rows[i].c || mean === rows[i + 1].c;
        return { lo: rows[i], hi: rows[i + 1], exact: exact, clamped: false };
      }
    }
    return { lo: rows[0], hi: rows[0], exact: true, clamped: false };
  }
  function interp(lo, hi, mean, key) {
    if (hi.c === lo.c) return lo[key];
    return lo[key] + (hi[key] - lo[key]) * (mean - lo.c) / (hi.c - lo.c);
  }

  function compute() {
    var rows = TABLE[state.matrix] || TABLE['蔬菜水果食用菌'];
    var loq = rows[0].c;
    var bothNd = state.nd1 === '未检出' && state.nd2 === '未检出';
    var mixed = (state.nd1 === '未检出') !== (state.nd2 === '未检出');
    var out = { loq: loq, rows: rows, bothNd: bothNd, mixed: mixed };
    if (bothNd) {
      out.report = 'ND';
      out.judge = '合格';
      out.note = '两次均为未检出，按原始记录报 ND，并跳过精密度判定。';
      return out;
    }
    if (mixed) {
      out.report = '待复检';
      out.judge = '需复检';
      out.note = '一次检出、一次未检出。按原始记录备注 7–9 复检；复检后再与再现性限或实验室作业指导书规定的限值比较。';
      var rhoM = state.nd1 === '检出' ? num(state.rho1) : num(state.rho2);
      var mM = state.nd1 === '检出' ? num(state.m1) : num(state.m2);
      out.wHit = residue(rhoM, num(state.rho0), mM);
      return out;
    }
    out.w1 = residue(num(state.rho1), num(state.rho0), num(state.m1));
    out.w2 = residue(num(state.rho2), num(state.rho0), num(state.m2));
    out.mean = (out.w1 + out.w2) / 2;
    out.diff = Math.abs(out.w1 - out.w2);
    out.bracket = bracket(rows, out.mean);
    out.r = interp(out.bracket.lo, out.bracket.hi, out.mean, 'r');
    out.R = interp(out.bracket.lo, out.bracket.hi, out.mean, 'R');
    out.X = out.mean * num(state.f);
    var below = out.w1 < loq && out.w2 < loq;
    if (below) {
      out.report = 'ND';
      out.judge = out.diff < out.r ? '合格' : '不合格';
      out.note = '两次残留量都低于方法定量限 ' + loq + ' mg/kg，报出 ND。精密度仍按绝对差值与本次重复性限比较。';
      return out;
    }
    out.pass = out.diff < out.r;
    out.judge = out.pass ? '合格' : '不合格';
    out.report = out.pass ? sig(out.X) : '精密度不合格，需重新测定';
    out.note = out.pass
      ? '绝对差值小于本次重复性限，精密度满足原始记录要求。报出值为两次残留量平均值乘稀释倍数，含量低于 1 mg/kg 时保留 2 位有效数字。'
      : '绝对差值不小于本次重复性限，精密度判定为不合格，需要重新测定。';
    return out;
  }

  function ensureStyle() {
    if (document.getElementById('agriDemoStyle')) return;
    var css = document.createElement('style');
    css.id = 'agriDemoStyle';
    css.textContent = [
      '#agriDemoHost .agri-card{border:1px solid #bbf7d0;background:#f0fdf4;border-radius:8px;padding:16px 18px;margin-bottom:16px;}',
      '#agriDemoHost h2{margin:0 0 6px;font-size:15px;color:#14532d;}',
      '#agriDemoHost .agri-sub{margin:0 0 12px;font-size:12px;color:#3f6212;line-height:1.6;}',
      '#agriDemoHost .agri-presets{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;}',
      '#agriDemoHost .agri-presets button{border:1px solid #86efac;background:#fff;color:#166534;border-radius:999px;padding:4px 12px;font-size:12px;cursor:pointer;}',
      '#agriDemoHost .agri-presets button.on{background:#166534;color:#fff;border-color:#166534;}',
      '#agriDemoHost .agri-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 12px;margin-bottom:12px;}',
      '#agriDemoHost label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:#365314;}',
      '#agriDemoHost input,#agriDemoHost select{border:1px solid #bbf7d0;border-radius:4px;padding:6px 8px;font-size:13px;background:#fff;}',
      '#agriDemoHost table{width:100%;border-collapse:collapse;font-size:12px;background:#fff;margin:8px 0 12px;}',
      '#agriDemoHost th,#agriDemoHost td{border:1px solid #d9f99d;padding:6px 8px;text-align:left;}',
      '#agriDemoHost th{background:#ecfccb;color:#3f6212;font-weight:500;}',
      '#agriDemoHost .agri-steps{display:grid;gap:8px;}',
      '#agriDemoHost .agri-step{background:#fff;border:1px solid #d9f99d;border-radius:6px;padding:8px 10px;font-size:13px;color:#1f2937;line-height:1.6;}',
      '#agriDemoHost .agri-step b{color:#14532d;}',
      '#agriDemoHost .agri-judge{font-weight:600;}',
      '#agriDemoHost .ok{color:#15803d;} #agriDemoHost .bad{color:#b91c1c;} #agriDemoHost .warn{color:#b45309;}',
      '@media (max-width:900px){#agriDemoHost .agri-grid{grid-template-columns:repeat(2,minmax(0,1fr));}}'
    ].join('');
    document.head.appendChild(css);
  }

  function field(id, label, value) {
    return '<label>' + label + '<input data-k="' + id + '" value="' + value + '" /></label>';
  }
  function selectField(id, label, value, options) {
    return '<label>' + label + '<select data-k="' + id + '">' + options.map(function (o) {
      return '<option' + (o === value ? ' selected' : '') + '>' + o + '</option>';
    }).join('') + '</select></label>';
  }

  function renderResult(out) {
    var cls = out.judge === '合格' ? 'ok' : (out.judge === '需复检' ? 'warn' : 'bad');
    var html = '<div class="agri-steps">';
    if (out.bothNd) {
      html += '<div class="agri-step"><b>1. 检出情况</b><br>平行样 1、平行样 2 均为未检出。样品质量仍按原始记录 10.00 g、10.01 g，稀释倍数 1。</div>';
      html += '<div class="agri-step"><b>2. 查表与内插</b><br>未检出时不计算残留量，也不查重复性限。</div>';
    } else if (out.mixed) {
      html += '<div class="agri-step"><b>1. 残留量</b><br>检出一侧残留量 ' + fmt(out.wHit) + ' mg/kg。另一侧为未检出，不进入平行精密度比较。</div>';
      html += '<div class="agri-step"><b>2. 处理</b><br>' + out.note + '</div>';
    } else {
      var b = out.bracket;
      html += '<div class="agri-step"><b>1. 残留量</b>　公式 ω = (ρ − ρ0) × V1 × V3 / (m × V2)，V1=10.0 mL，V2=2.0 mL，V3=1.0 mL<br>' +
        'ω1 = ' + fmt(out.w1) + ' mg/kg，ω2 = ' + fmt(out.w2) + ' mg/kg<br>' +
        '平均残留量 ω̄ = ' + fmt(out.mean) + ' mg/kg，绝对差值 Δ = |ω1 − ω2| = ' + fmt(out.diff) + ' mg/kg</div>';
      html += '<div class="agri-step"><b>2. 查表</b>　基质 ' + state.matrix + '，方法定量限 ' + out.loq + ' mg/kg。附录 D 联苯菊酯相邻两档：<br>' +
        '含量下限 c1 = ' + b.lo.c + '，r1 = ' + b.lo.r + '，R1 = ' + b.lo.R + '<br>' +
        '含量上限 c2 = ' + b.hi.c + '，r2 = ' + b.hi.r + '，R2 = ' + b.hi.R +
        (b.exact ? '<br>平均值落在表列含量上，直接取该档限值。' : '<br>平均值落在两档之间，需要内插。') +
        (b.clamped ? '<br>平均值超出表列范围，按最近一档取值。' : '') + '</div>';
      html += '<div class="agri-step"><b>3. 内插</b>　r = r1 + (r2 − r1) × (ω̄ − c1) / (c2 − c1)<br>' +
        '本次重复性限 r = ' + fmt(out.r) + ' mg/kg；本次再现性限 R = ' + fmt(out.R) + ' mg/kg<br>' +
        '记录手写式把分子写成 (r2 + r1)。本样例按线性内插使用 (r2 − r1)。公式 2 里的 ω1、ω2 是表列含量，不是两次平行残留量。</div>';
      html += '<div class="agri-step"><b>4. 判定</b>　原始记录要求 |ω1 − ω2| &lt; r。日常平行样比较重复性限，复检再比较再现性限。<br>' +
        fmt(out.diff) + (out.diff < out.r ? ' &lt; ' : ' ≥ ') + fmt(out.r) + '　→　<span class="agri-judge ' + cls + '">' + out.judge + '</span><br>' +
        (out.pass
          ? '最终报出值 X = ω̄ × f = ' + out.report + ' mg/kg'
          : '最终报出值：精密度不合格，需重新测定') + '<br>' +
        out.note + '</div>';
    }
    if (out.bothNd || out.mixed) {
      html += '<div class="agri-step"><b>结论</b>　<span class="agri-judge ' + cls + '">' + out.judge + '</span>，报出 ' + out.report +
        (out.bothNd ? '。<br>' + out.note : '') + '</div>';
    }
    html += '</div>';
    return html;
  }

  function paint() {
    var host = document.getElementById('agriDemoHost');
    if (!host || host.classList.contains('hidden')) return;
    var out = compute();
    var rows = TABLE[state.matrix] || TABLE['蔬菜水果食用菌'];
    host.innerHTML =
      '<div class="agri-card">' +
        '<h2>联苯菊酯演示：查表、内插与精密度判定</h2>' +
        '<p class="agri-sub">对照原始记录 2026JDSC0009。体积取记录值。默认给出一组检出数据，用来看内插；「原始记录·双未检出」对应该页上的 ND。「配置方法参数」里可查看已配的参数、附录 D 标称表、公式引用和判定条件。</p>' +
        '<div class="agri-presets">' + Object.keys(PRESETS).map(function (k) {
          return '<button type="button" data-preset="' + k + '"' + (state.preset === k ? ' class="on"' : '') + '>' + PRESETS[k].label + '</button>';
        }).join('') + '</div>' +
        '<div class="agri-grid">' +
          selectField('matrix', '方法基质', state.matrix, Object.keys(TABLE)) +
          selectField('nd1', '平行样1检出标记', state.nd1, ['检出', '未检出']) +
          selectField('nd2', '平行样2检出标记', state.nd2, ['检出', '未检出']) +
          field('f', '稀释倍数 f', state.f) +
          field('m1', '样品质量 m1 (g)', state.m1) +
          field('m2', '样品质量 m2 (g)', state.m2) +
          field('rho0', '试剂空白浓度 ρ0 (μg/mL)', state.rho0) +
          field('rho1', '试样浓度 ρ1 (μg/mL)', state.rho1) +
          field('rho2', '试样浓度 ρ2 (μg/mL)', state.rho2) +
        '</div>' +
        '<div class="agri-presets"><button type="button" id="agriCalcBtn">按当前录入重新计算</button></div>' +
        '<table><thead><tr><th>含量 (mg/kg)</th><th>重复性限 r</th><th>再现性限 R</th><th>说明</th></tr></thead><tbody>' +
          rows.map(function (r, i) {
            return '<tr><td>' + r.c + '</td><td>' + r.r + '</td><td>' + r.R + '</td><td>' +
              (i === 0 ? '该基质定量限' : '附录 D 表列含量') + '</td></tr>';
          }).join('') +
        '</tbody></table>' +
        renderResult(out) +
      '</div>';
    host.querySelectorAll('[data-preset]').forEach(function (btn) {
      btn.onclick = function () {
        var key = btn.getAttribute('data-preset');
        state = clone(PRESETS[key]);
        state.preset = key;
        paint();
      };
    });
    function readFields() {
      host.querySelectorAll('[data-k]').forEach(function (el) {
        state[el.getAttribute('data-k')] = el.value;
      });
      state.preset = '';
    }
    host.querySelectorAll('select[data-k]').forEach(function (el) {
      el.onchange = function () { readFields(); paint(); };
    });
    var calcBtn = document.getElementById('agriCalcBtn');
    if (calcBtn) calcBtn.onclick = function () { readFields(); paint(); };
  }

  function sync(sampleId) {
    var host = document.getElementById('agriDemoHost');
    if (!host) return;
    ensureStyle();
    var on = sampleId === 'qincai';
    host.classList.toggle('hidden', !on);
    if (on) paint();
    else host.innerHTML = '';
  }

  state.preset = 'pass';
  global.AgriPrecisionDemo = { sync: sync, compute: compute };
})(typeof window !== 'undefined' ? window : globalThis);
