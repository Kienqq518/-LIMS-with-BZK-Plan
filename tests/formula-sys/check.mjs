/* 公式库「系统转译」规则校验：node tests/formula-sys/check.mjs */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } };
require(path.join(root, 'js/formula-library-store.js'));
const Store = globalThis.FormulaStore;
const F = require(path.join(root, 'js/formula-sys-translate.js'));
const t = (text, o = {}) => F.translate({ text, library: [], ...o });
const keys = (r) => r.symbols.map((s) => s.key);

/* 库内种子公式全部可解析，拆出的符号与种子一致 */
for (const r of Store.list({})) {
  const res = F.translate({ text: r.currentVer.sourceText, standardNo: r.formula.standardNo });
  assert.ok(res.ok, r.formula.id + ' ' + res.error);
  const want = r.currentVer.symbols.map((s) => s.key).filter((k) => !/^[0-9.]+$/.test(k));
  assert.deepEqual(keys(res).sort(), want.sort(), r.formula.id);
  assert.equal(res.missing.length, 0, r.formula.id);
  assert.ok(res.symbols.every((s) => !s.confirmed), '借用的含义需人工确认');
}

let r = t('e = (t_max - t_min) / t_max × 100%');
assert.equal(r.normalExpr, '({|t_max} - {|t_min}) / {|t_max} * 100');
assert.equal(r.humanExpr, 'e = (t_max - t_min) / t_max × 100%');
assert.deepEqual(r.missing, ['t_max', 't_min']);

/* 系统转译的业务含义选填，留空也可上架；AI 转译仍必填 */
const blank = { name: 'blank', normalExpr: r.normalExpr, humanExpr: r.humanExpr, symbols: r.symbols };
assert.equal(Store.create({ ...blank, translateMode: 'system' }).formula.status, '启用');
assert.equal(Store.create({ ...blank, translateMode: 'ai' }).formula.status, '草稿');
assert.equal(F.check(r.normalExpr, r.symbols).symbols[0].confirmed, true);
assert.equal(t('a+b\na: 质量', { prevText: 'a+b\na: 质量', prevSymbols: [{ key: 'a', kind: '参数变量', meaning: '', confirmed: false }] }).symbols[0].meaning, '');

assert.deepEqual(keys(t('m_S,A + m_K,IL − m_S+K,IL')), ['m_S,A', 'm_K,IL', 'm_S+K,IL']);
assert.deepEqual(keys(t('t_a+t_b')), ['t_a', 't_b']);
assert.deepEqual(keys(t('max(t_a,t_b)')), ['t_a', 't_b']);
assert.equal(t('（a＋b）÷ｃ').humanExpr, '(a + b) / c');
assert.equal(t('2πr²').humanExpr, '2 × π × r^2');
assert.equal(t('|a-b| + √c').humanExpr, 'abs(a - b) + sqrt(c)');
assert.equal(t('a*5%').normalExpr, '{|a} * (5 / 100)');

r = t('F(N)/A₀(mm²)');
assert.deepEqual(r.symbols.map((s) => s.unit), ['N', 'mm²']);

r = t('(铜带宽度 1 + 铜带宽度 2) / 2');
assert.equal(r.symbols[0].meaning, '铜带宽度 1');
assert.ok(r.symbols[0].confirmed);

r = t('ρ = m/V*k\n式中：\nρ——密度，g/cm³；\nm——试样质量，单位为克(g)；\nV——体积(cm³)；\nk——修正系数，取 1.5。');
assert.equal(r.normalExpr, '{试样质量|m} / {体积|V} * {修正系数|k}');
assert.deepEqual(r.symbols.map((s) => s.unit), ['g', 'cm³', '']);
assert.equal(r.symbols[2].constValue, '1.5');
assert.deepEqual(r.warnings, []);
assert.equal(t('a/b\na: 质量(g)').symbols[0].meaning, '质量');

/* 结果符号与变量冲突时不保留 */
assert.equal(t('e = E/2').humanExpr, 'E / 2');

/* 重新转译保留人工填写的含义 */
r = t('a+b', { prevSymbols: [{ key: 'a', kind: '参数变量', meaning: '长度', confirmed: true }] });
assert.equal(r.normalExpr, '{长度|a} + {|b}');

assert.equal(F.writeBack('{|a} + {|b}', [{ key: 'c', meaning: '长度' }, { key: 'b', meaning: '宽度' }], { a: 'c' }), '{长度|c} + {宽度|b}');
assert.equal(F.check('{长度|a} + b', []).normalExpr, '{长度|a} + {|b}');
assert.equal(F.check('{20℃·长度|a}', []).symbols[0].meaning, '20℃·长度');

for (const bad of ['', 'a +', '(a+b', 'a+b)', 'a b', '1+2', 'a,b', 'a=b=c', 'a>b', 'log(a,b,c)', 'a+b\nc*d', 'a $ b']) {
  assert.equal(t(bad).ok, false, bad);
}

/* 转译方式随版本保存 */
const c = Store.create({ name: 'x', normalExpr: '{长度|a}', translateMode: 'system', symbols: [] });
assert.equal(Store.get(c.formula.id).currentVer.translateMode, 'system');
Store.updateFormula(c.formula.id, { normalExpr: '{长度|a}', symbols: [] }, 'overwrite');
assert.equal(Store.get(c.formula.id).currentVer.translateMode, 'system');
Store.updateFormula(c.formula.id, { normalExpr: '{长度|a}', symbols: [], translateMode: 'ai' }, 'overwrite');
assert.equal(Store.get(c.formula.id).currentVer.translateMode, undefined);
/* 旧库里挂在标称值下的 F-006 引用迁到计算参数 */
{
  const key = Object.keys(mem).find((k) => k.startsWith('lims_formula_library_'));
  const db = JSON.parse(mem[key]);
  const ref = db.refs.find((x) => x.formulaId === 'F-006');
  ref.slot = '标称值'; ref.refKey = ref.refKey.replace('计算参数', '标称值');
  delete mem[key];
  mem.lims_formula_library_v11 = JSON.stringify(db);
  assert.deepEqual(Store.listRefs('F-006').map((x) => x.slot), ['计算参数']);
}
/* F-006 的厚度从屏蔽总厚度迁到单根标称厚度 */
{
  const key = Store.STORAGE_KEY;
  const db = JSON.parse(mem[key]);
  const v = db.formulas.find((x) => x.id === 'F-006').versions[0];
  v.normalExpr = '{铜带根数|n_s} * {铜带总厚度|t_s_total} * {铜带平均宽度|b_w_avg}';
  v.sourceText = v.humanExpr = 'S_m = n_s × t_s_total × b_w_avg';
  const ref = db.refs.find((x) => x.formulaId === 'F-006');
  delete ref.mapping.t_s_nom;
  ref.mapping.t_s_total = { targetTest: ref.testItemName, targetKind: '预设值', targetName: '铜带总厚度(mm)', status: '已映射' };
  delete mem[key];
  mem.lims_formula_library_v12 = JSON.stringify(db);
  const f = Store.get('F-006');
  assert.equal(f.currentVer.humanExpr, 'S_m = n_s × t_s_nom × b_w_avg');
  assert.deepEqual(Object.keys(f.refs[0].mapping).sort(), ['b_w_avg', 'n_s', 't_s_nom']);
  assert.equal(f.refs[0].mapping.t_s_nom.targetKind, '标称值');
}
console.log('formula-sys: all passed');
