// node tests/cable-test-engine/impact.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const store = {};
const ctx = { console, setTimeout, clearTimeout, location: { search: '' }, addEventListener() {} };
ctx.window = ctx;
ctx.globalThis = ctx;
ctx.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; }
};
ctx.document = { readyState: 'complete', addEventListener() {}, getElementById() { return null; }, querySelectorAll() { return []; } };
vm.createContext(ctx);
for (const f of ['audit-return-scope', 'return-store', 'sample-data-store', 'entrust-mock', 'formula-library-store', 'test-item-drawer',
  'test-item-params', 'test-item-measure', 'test-item-nominal', 'test-item-persist', 'cable-test-engine', 'cable-impact', 'cable-test-view']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'), ctx, { filename: f });
}
const E = ctx.CableTestEngine, V = ctx.CableTestView;
const make = (modelCode, S, qty = 1) => E.createSession({ code: 'SC2026/9999', sampleId: 'cu6-3c', modelCode, specValues: [S, '8.7/10'], qty, ephemeral: true });
const test = (s, key) => s.tests.find(t => t.key === key);
const param = (T, name) => T.params.find(p => p.name === name);
const I = ctx.CableImpact, D = E.IMPACT_DEMO;
const keys = list => Array.from(list, T => T.key);
const change = (x, label) => { const f = x.list.find(f => f.label === label); return f && f.before + '>' + f.after; };

// 依赖关系
for (const [m, down] of [['YJV', 'jgcc3a'], ['YJV22', 'jgcc3b']]) {
  const s = make(m, '95');
  assert.deepEqual(keys(I.downstream(s, test(s, 'jgcc2'))), [down]);
  assert.deepEqual(keys(I.downstream(s, test(s, down))), []);
  assert.deepEqual(keys(I.downstream(s, test(s, 'dcdz'))), []);
  assert.match(I.returnNotice(s, test(s, 'jgcc2')), /^该数据被「结构尺寸检查— 非金属护套.*」引用，修改后将自动重算$/);
  assert.equal(I.returnNotice(s, test(s, 'dcdz')), '');
}

// 状态规则
const out = (p, c) => { const o = I.outcome(p, c); return o.status + (o.reReview ? '!' : ''); };
assert.deepEqual(['检测中', '待审核', '已审核', '已复审'].map(p => out(p, false)), ['检测中', '待审核', '已审核', '已复审']);
assert.deepEqual(['检测中', '待审核', '已审核', '已复审'].map(p => out(p, true)), ['检测中', '待审核', '待审核!', '待审核!']);
assert.match(I.outcome('已复审', true).text, /组内审核和数据审核/);

// 演示数据
const o = E.cableSamples(D.code)[0];
assert.equal(o.modelCode, 'YJV22');
assert.equal(o.specValues[0], '50');
const open = (stage, ephemeral = true) => { const s = E.createSession({ ...o, ephemeral }); I.attach(s, { stage }); return s; };
const s = open();
const t = I.demoTarget(s), down = test(s, D.down), armor = down.rows[0], sheath = down.rows[1];
assert.equal(V.returnsOf(s, t.T).length, 1);
assert.equal(I.round(s).list.length, 0);
assert.equal(I.rowState(s, down, sheath).status, '已审核');
assert.equal(I.rowState(s, t.T, t.row), null);
const set = v => { s.setInput(t.P, t.row, v); I.invalidate(s); return I.of(s, down); };

// 修约后没变：不打扰下游
assert.equal(set('49.9'), null);

// 预览不改动当前值
set('49.8');
const pv = I.preview(s, [{ P: t.P, row: t.row, value: D.large }]);
assert.ok(pv.tracked && pv.list[0].outcome.reReview);
assert.equal(s.input(t.P, t.row), '49.8');
assert.equal(I.of(s, down), null);

// 仅提示
let x = set(D.small);
assert.equal(x.list.length, 1);
assert.equal(change(x, '金属屏蔽标称截面积'), '9.96>9.98');
assert.equal(I.rowState(s, down, sheath).status, '已审核');
assert.ok(x.record.invalid);
I.regenerate(s, down, '2026-12-30 11:00:00');
assert.equal(I.of(s, down).record.invalid, false);

// 强制重审
x = set(D.large);
assert.ok(x.record.invalid);
assert.equal(change(x, '金属屏蔽标称截面积'), '9.96>10.02');
assert.equal(change(x, '金属屏蔽层直径增量'), '0.8>1.1');
assert.equal(change(x, '绝缘线芯假设直径'), '20.8>21.1');
assert.equal(change(x, '挤包外护套前假设直径'), '55.7>56.4');
assert.equal(change(x, '外护套标称厚度'), '2.9>3.0');
assert.equal(x.conclusions[0].before + '>' + x.conclusions[0].after, '合格>不合格');
assert.equal(x.limits[0].before + '>' + x.limits[0].after, '≥ 2.12>≥ 2.20');
assert.equal(s.judge(t.T, '__self__', t.row).value, '合格');
assert.deepEqual(Array.from(x.conclusions[0].path.slice(0, 4), p => p.name), ['铜带宽度 1', '铜带宽度均值', '金属屏蔽标称截面积', '金属屏蔽层直径增量']);
assert.equal(x.conclusions[0].path.at(-1).name, '外护套标称厚度');
assert.ok(I.rowState(s, down, sheath).reReview);
assert.equal(I.rowState(s, down, armor).status, '已审核');
I.approve(s, down, sheath, '已审核');
assert.equal(I.pending(s, x), false);
assert.equal(I.preview(s, [{ P: t.P, row: t.row, value: D.large }], true).list[0].outcome.reReview, false);

// 各状态与人工判定
I.configure(s, { prior: '检测中' });
assert.equal(I.of(s, down).record, null);
I.configure(s, { prior: '已复审' });
assert.ok(I.pending(s, I.of(s, down)));
I.configure(s, { manual: true });
x = I.of(s, down);
assert.ok(x.manual && x.notify && !x.conclusions.length);
assert.equal(I.rowState(s, down, sheath).status, '已复审');
I.resetDemo(s);
{
  I.configure(s, { manual: true, prior: '已复审' });
  const fx = () => V.create(s, { mode: 'edit' }).html().match(/<div[^>]*data-demo-fx[\s\S]*?定位到表格/)[0];
  assert.equal(I.demoDown(s), sheath.table);
  assert.match(fx(), /（人工判定） <select[^>]*data-ctv-judge/);
  assert.match(fx(), /已复审/);
  I.configure(s, { manual: false, prior: '待审核' });
  assert.match(fx(), /（系统判定） <span class="ctv-concl/);
  assert.match(fx(), /data-fx="prior">状态 待审核/);
  const html = V.create(s, { mode: 'edit' }).html();
  assert.match(html, /class="ctv-demo" data-annotate="demo-switch"/);
  assert.match(html, /class="group-title" data-annotate="cable-impact"/);
  for (const [tag, kind] of [['试验检测', 'impact'], ['组内审核', 'impact'], ['组内审核', 'diff']]) {
    const a = V.demoAnnotation(tag, kind);
    assert.equal(a.selector, '[data-annotate="demo-switch"]');
    assert.match(a.title, /不属于页面设计/);
  }
}
I.resetDemo(s);
assert.equal(I.of(s, down), null);
assert.notEqual(sheath.table.judge.method, '人工判定');

// 留痕与持久化
const p = open('', false), pt = I.demoTarget(p);
I.log(p, I.preview(p, [{ P: pt.P, row: pt.row, value: D.small }]), '2026-12-30 10:00');
p.setInput(pt.P, pt.row, D.small); p.save();
const p2 = open('', false);
assert.ok(I.hasEdits(p2));
assert.equal(I.logOf(p2, test(p2, D.down))[0].items[0].path, '铜带宽度 1 → 铜带宽度均值 → 金属屏蔽标称截面积');

// 预置场景
assert.equal(I.round(open('large')).list.length, 1);
assert.equal(I.active(open('none')), false);

// 普通委托：退回时存基线，下游同时被退回也不标异常
const g = E.createSession({ code: 'SC2026/9999', sampleId: 'cu6-3c', modelCode: 'YJV', specValues: ['95', '8.7/10'], qty: 2 });
const U = test(g, 'jgcc2'), G = test(g, 'jgcc3a');
I.attach(g);
assert.equal(I.active(g), false);
assert.equal(I.baseline(g, test(g, 'dcdz')), null);
const w = param(U, '铜带宽度 1');
g.setInput(w, U.rows[0], '41');
for (const T of [U, G]) ctx.ReturnStore.push({ code: g.code, to: '试验检测', item: T.name, sample: T.rows[0].sampleNo, scope: 'row',
  rows: [{ specimen: T.rows[0].specimen }], snapshot: V.snapshot(g, [T.rows[0]]), baseline: I.baseline(g, T) });
I.attach(g);
assert.equal(I.round(g).list.length, 0);
g.setInput(w, U.rows[0], '45'); I.invalidate(g);
x = I.of(g, G);
assert.equal(x.list.length, 1);
assert.equal(x.list[0].row.si, 0);
assert.equal(x.list[0].src.before, '41');
ctx.ReturnUI = { diffTdClass: c => 'diff-' + c, diffCellHtml: f => `<i data-c="${f.change}"></i>`, diffStripHtml: () => '', phaseChip: () => '', testerMeta: () => '', warnIcon: () => '' };
const h = V.create(g, { mode: 'audit', diff: T => V.diff(g, T, V.returnsOf(g, T)[0]?.snapshot) }).html();
assert.doesNotMatch(h, /orphan/);
assert.match(h, /本轮 1 处修改，影响 1 个试验项/);
assert.match(h, /本项无人工修改/);
assert.ok(h.indexOf('data-test="jgcc2"') < h.indexOf('data-test="jgcc3a"') && h.indexOf('data-test="jgcc3a"') < h.indexOf('data-test="dcdz"'));

// 判定明细与不合格原因
{
  const q = E.createSession({ code: 'SC2026/8888', sampleId: 'cu6-3c', modelCode: 'YJV22', specValues: ['50', '8.7/10'], qty: 1 });
  for (const T of q.tests) for (const tb of T.tables) for (const r of tb.rows) {
    const e = q.explain(T, tb.judgeKey, r);
    assert.equal(e.hit.value, '合格');
    assert.ok(e.req && e.basis.length);
    for (const c of e.conds) for (const x of c.items) assert.ok(x.ok === true && x.actual && x.need, T.name);
  }
  const sh = test(q, D.down).rows[1];
  q.setInput(param(sh.table.test, '外护套各测量点厚度'), sh, '2.00|2.24|2.31|2.27|2.35|2.22');
  let e = q.explain(sh.table.test, sh.table.judgeKey, sh);
  assert.equal(e.value, '不合格');
  assert.equal(e.fails.length, 1);
  const f = e.fails[0];
  assert.deepEqual([f.no, f.left.name, f.actual, f.need, f.gap, f.expr, f.calc], [1, '外护套厚度最小值', '2.00', '≥ 2.12', '低于下限 0.12', '外护套标称厚度 × 80% − 0.2', '2.9 × 80% − 0.2']);
  const C = test(q, 'jgcc1'), cr = C.tables[0].rows[1];
  q.setInput(param(C, '导体直径'), cr, '9');
  e = q.explain(C, '导体', cr);
  assert.equal(e.conds[1].branches.filter(b => b.hit).length, 1);
  assert.deepEqual([e.fails[0].no, e.fails[0].need, e.fails[0].gap, e.fails[0].when], [2, '7.7 ~ 8.6', '超出上限 0.4', '导体结构 为 紧压绞合圆形']);
  const R = test(q, 'dcdz');
  q.setInput(param(R, '正向测量'), R.rows[1], '600'); q.setInput(param(R, '反向测量'), R.rows[1], '600');
  e = q.explain(R, '__self__', R.rows[0]);
  assert.equal(e.conds[0].items.length, 3);
  assert.equal(e.fails[0].row.phase, '黄');
  assert.match(V.create(q, { mode: 'audit' }).html(), /data-ctv-why="__self__"/);
  const cs = [{ value: '合格', logic: '当满足所有条件时' }, { value: '不合格', logic: '不满足任一条件时' }];
  const opt = R.tables[0].measured.find(p => p.cfg.type === '下拉选项');
  q.setJudge(R.tables[0], { path: '计数判定', countRules: [{ obj: '试验', field: opt.label, target: opt.cfg.options[0], op: '≥', n: '5' }], conclusions: cs });
  e = q.explain(R, '__self__', R.rows[0]);
  assert.deepEqual([e.value, e.fails[0].actual, e.fails[0].need], ['不合格', '3', '≥ 5']);
  q.setJudge(C.tables[1], { level: '试验', conditions: [{ source: '导体-结论', op: '包含', values: ['合格'] }], conclusions: cs });
  e = q.explain(C, C.tables[1].judgeKey, C.tables[1].rows[0]);
  assert.deepEqual([e.fails.length, e.fails[0].actual, e.fails[0].need], [1, '不合格', '为 合格']);
  // 人工判定原因随结论保存
  const man = { method: '人工判定', level: '试验', paramType: '下拉选项', options: ['合格', '不合格'] };
  q.setJudge(R.tables[0], man);
  q.setManual(R, '__self__', R.rows[0], '不合格', ' 读数异常 ');
  q.save();
  const q2 = E.createSession({ code: 'SC2026/8888', sampleId: 'cu6-3c', modelCode: 'YJV22', specValues: ['50', '8.7/10'], qty: 1 });
  const R2 = test(q2, 'dcdz');
  q2.setJudge(R2.tables[0], man);
  e = q2.explain(R2, '__self__', R2.rows[0]);
  assert.deepEqual([e.manual, e.value, e.why], [true, '不合格', '读数异常']);
  assert.match(V.create(q2, { mode: 'edit' }).html(), /data-ctv-act="why"/);
  q2.setManual(R2, '__self__', R2.rows[0], '合格');
  assert.equal(q2.judge(R2, '__self__', R2.rows[0]).why, '');
}

// 演示单：重新进入检测页恢复初始数据，往返审核页时保留
{
  const mem = {};
  ctx.sessionStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  let type = 'navigate';
  ctx.performance = { getEntriesByType: () => [{ type }] };
  const enter = () => V.detectSamples(D.code)[0].cable.sess;
  const a = enter(), at = I.demoTarget(a);
  a.setInput(at.P, at.row, D.large); a.save();
  mem['lims-cable-demo-flow'] = 'go';
  assert.ok(V.keepDemo('audit'));
  type = 'back_forward';
  assert.ok(I.hasEdits(enter()));
  type = 'reload';
  assert.ok(V.keepDemo('audit'));
  assert.equal(I.touched(enter()), false);
  type = 'navigate';
  const b = enter(), bt = I.demoTarget(b);
  b.setInput(bt.P, bt.row, D.large); b.save();
  assert.equal(I.touched(enter()), false);
}

// 标称值、实测值、计算值列统一配色
{
  const css = fs.readFileSync(path.join(root, 'css', 'cable-test-view.css'), 'utf8');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m => /ctv-g-[nmc]\b|td\.ctv-[nmc]\b/.test(m[1]) && /color|background/.test(m[2]));
  assert.equal(rules.length, 1);
  for (const k of 'nmc') assert.ok(rules[0][1].includes('td.ctv-' + k));
}

console.log('✅ cable impact check passed');
