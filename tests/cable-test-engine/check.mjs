// node tests/cable-test-engine/check.mjs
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
  'test-item-params', 'test-item-measure', 'test-item-nominal', 'test-item-persist', 'cable-test-engine', 'cable-test-view']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'), ctx, { filename: f });
}
const E = ctx.CableTestEngine, V = ctx.CableTestView;
const make = (modelCode, S, qty = 1) => E.createSession({ code: 'SC2026/9999', sampleId: 'cu6-3c', modelCode, specValues: [S, '8.7/10'], qty, ephemeral: true });
const test = (s, key) => s.tests.find(t => t.key === key);
const param = (T, name) => T.params.find(p => p.name === name);

// 修约与比较
assert.equal(E.roundNum(2.5, { mode: '四舍六入五成双', digits: 0 }), 2);
assert.equal(E.roundNum(3.5, { mode: '四舍六入五成双', digits: 0 }), 4);
assert.equal(E.compare(5, 'between', '1,10'), true);

// 默认配置在常用规格下全部可算、可判定
for (const m of ['YJV', 'YJV22']) {
  for (const S of ['25', '35', '50', '70', '95', '120', '150', '185', '240', '300']) {
    const s = make(m, S);
    assert.equal(s.tests.length, 8);
    for (const T of s.tests) {
      for (const tb of T.tables) {
        for (const r of tb.rows) {
          for (const P of [...tb.preset, ...tb.computed, ...tb.nominal]) {
            const c = s.cell(P, r);
            assert.ok(c.v != null || c.na, `${m} ${S} ${T.name} ${P.label} ${c.err || ''}`);
          }
          assert.equal(s.judge(T, tb.judgeKey, r).value, '合格', `${m} ${S} ${T.name} ${tb.sub}`);
        }
      }
      if (T.itemJudge) assert.equal(s.judge(T, '__item__', T.rows[0]).value, '合格');
    }
  }
}

// 型号、展开方式、实时计算
const s = make('YJV', '95', 2);
assert.ok(test(s, 'jgcc3a') && !test(s, 'jgcc3b'));
assert.ok(test(make('YJV22', '240'), 'jgcc3b'));
assert.match(s.mark, /YJV.*3X95/);
const mech = test(s, 'lhjx_insul');
assert.equal(mech.rows.length, 2 * 3 * 5);
assert.equal(test(s, 'lhjx_sheath').hasPhase, false);
assert.equal(test(s, 'lhjx_sheath').rows.length, 10);
assert.equal(test(s, 'jgcc1').tables.length, 2);
const sh = test(s, 'sssy'), r0 = sh.rows[0], L1 = param(sh, '处理后标志间长');
s.setInput(L1, r0, '190');
assert.equal(s.cell(param(sh, '绝缘收缩率'), r0).v, 5);
assert.equal(s.judge(sh, '__self__', r0).value, '不合格');
s.setInput(L1, r0, '');
assert.equal(s.rowDone(r0), false);

// 数采同步：开启覆盖的实测值回到回传值，关闭覆盖的保留
{
  const sample = ctx.SampleDataStore.getSample('cu6-3c');
  const model = ctx.SampleDataStore.modelOf(sample, 'YJV');
  const c = { sample, model, sampleId: 'cu6-3c', modelCode: 'YJV', tests: model.tests };
  const cfg = ctx.TID.loadConfig(c, model.tests.findIndex(t => t.name === '导体直流电阻'));
  cfg.collectCfg = { '测量参数|试验温度': { order: 4, cover: false } };
  ctx.TIDPersist.save(cfg, c);
  const s3 = E.createSession({ code: 'SC2026/9998', sampleId: 'cu6-3c', modelCode: 'YJV', specValues: ['95', '8.7/10'], qty: 1 });
  const count = plan => plan.reduce((n, g) => n + g.changes.length, 0);
  assert.equal(count(s3.syncPlan()), 0);
  const A = test(s3, 'sssy'), D = test(s3, 'dcdz');
  const len = param(A, '处理后标志间长'), temp = param(D, '试验温度');
  const orig = s3.input(len, A.rows[0]);
  s3.setInput(len, A.rows[0], '190');
  s3.setInput(temp, D.rows[0], '30');
  const plan = s3.syncPlan();
  assert.equal(count(plan), 1);
  assert.equal(plan[D.index].kept[0].name, '试验温度');
  s3.applySync(plan, '2026-12-30 16:00:00');
  s3.save();
  assert.equal(s3.input(len, A.rows[0]), orig);
  assert.equal(s3.judge(A, '__self__', A.rows[0]).value, '合格');
  assert.equal(s3.input(temp, D.rows[0]), '30');
  const again = E.createSession({ code: 'SC2026/9998', sampleId: 'cu6-3c', modelCode: 'YJV', specValues: ['95', '8.7/10'], qty: 1 });
  assert.equal(again.syncedAt, '2026-12-30 16:00:00');
  const view = V.create(again, { mode: 'edit' });
  assert.match(V.headHtml(again), new RegExp(`data-ctv-act="sync" data-ctv="${view.id}"`));
  delete store[ctx.TIDPersist.STORAGE_KEY];
  delete store[E.STORE_KEY];
}

// 公式库「系统转译」产出的函数
{
  const sample = ctx.SampleDataStore.getSample('cu6-3c');
  const model = ctx.SampleDataStore.modelOf(sample, 'YJV');
  const c = { sample, model, sampleId: 'cu6-3c', modelCode: 'YJV', tests: model.tests };
  const idx = model.tests.findIndex(t => t.name === 'XLPE绝缘的收缩试验');
  const cfg = ctx.TID.loadConfig(c, idx);
  const calc = cfg.calcs[0].params[0];
  calc.calcType = '算术表达式型';
  calc.expr = { binding: '计算参数层级', formula: 'round(avg(sum(L₁, 0), floor(L₁)) + log(8, 2) + 1e1, 1)' };
  ctx.TIDPersist.save(cfg, c);
  const s2 = make('YJV', '95'), T2 = test(s2, 'sssy');
  s2.setInput(param(T2, '处理后标志间长'), T2.rows[0], '190');
  assert.equal(s2.cell(param(T2, '绝缘收缩率'), T2.rows[0]).v, 203);
  delete store[ctx.TIDPersist.STORAGE_KEY];
}

// 演示委托与重审对比
const o = E.cableSamples(E.DEMO.code)[0];
assert.equal(o.modelCode, 'YJV');
assert.equal(E.cableSamples('SC2026/0430')[0].modelCode, 'YJV22');
assert.equal(E.cableSamples('SC2026/0062').length, 0);
const d = E.createSession({ ...o, ephemeral: true });
const staged = V.stageDemo(d);
assert.equal(V.returnsOf(d, staged.test).length, 1);
const diff = V.diff(d, staged.test, staged.snapshot);
assert.equal(diff.strip.active.length, 1);
assert.equal(diff.strip.passive.length, 2);
assert.equal(diff.strip.conclusions[0].before, '合格');
assert.equal(diff.strip.conclusions[0].after, '不合格');

// 列顺序与计算说明
{
  const s4 = make('YJV', '95'), v4 = V.create(s4, { mode: 'edit' });
  const html = v4.html();
  const heads = [...html.matchAll(/<thead><tr>(.*?)<\/tr>/g)].map(m => m[1]);
  assert.ok(heads.length >= 8);
  for (const h of heads) {
    const n = h.indexOf('>标称值<'), m = h.indexOf('>实测值<'), c = h.indexOf('>计算值<');
    assert.ok(n > h.indexOf('>试样编号<') && n < m && (c < 0 || m < c), h);
  }
  // 标称值每个参数一列，不适用的参数不出列
  const sub = (h, key, name = '') => h.split(`data-test="${key}"`)[1].split(`data-sub="${name}"`)[1].split('</table>')[0];
  const noms = h => [...h.matchAll(/<th class="ctv-g-n">(.*?)<\/th>/g)].map(m => m[1]);
  const mechHtml = sub(html, 'lhjx_insul');
  assert.match(mechHtml, /colspan="2">标称值</);
  assert.equal(noms(mechHtml).length, 2);
  assert.match(noms(mechHtml)[0], /抗张强度最小值（老化前）.*\(N\/mm²\)/);
  assert.match(mechHtml, /data-nom="抗张强度最小值（老化前）" rowspan="15"[^>]*><span class="ctv-nw">≥12.5</);
  assert.equal(noms(sub(html, 'jgcc1', '导体')).length, 2);
  const cond = test(s4, 'jgcc1').tables[0];
  s4.setInput(cond.measured.find(p => p.cfg.type === '下拉选项'), cond.rows[0], '实心导体');
  const mixed = sub(v4.html(), 'jgcc1', '导体');
  assert.equal(noms(mixed).length, 4);
  assert.match(mixed, /data-nom="导体最少单线数量"><span class="ctv-muted"[^>]*>\/</);

  const D = test(s4, 'dcdz');
  const stat = s4.calcInfo(param(D, '平均值')), fx = s4.calcInfo(param(D, '20℃导体直流电阻'));
  assert.equal(stat.type, 'stat');
  assert.equal(stat.sources.length, 2);
  assert.match(fx.formula, /R₂₀ = /);
  assert.ok(fx.vars.some(x => x[1] === '平均值'));

  // 公式型标称值列头带公式说明，其他标称值没有
  const J3 = test(s4, 'jgcc3a'), nf = s4.calcInfo(param(J3, '外护套标称厚度'));
  assert.equal(nf.type, 'expr');
  assert.match(nf.formula, /t_os = 0\.035/);
  assert.equal(nf.source, '外护套标称厚度（F-007）');
  assert.equal(nf.vars[0][0], 'D_os');
  assert.match(nf.round, /保留 1 位小数（含条件修约）/);
  assert.equal(nf.bind, '');
  assert.ok(s4.calcInfo(param(J3, '金属屏蔽标称截面积')).vars.some(x => /金属屏蔽）$/.test(x[1])));
  assert.equal(s4.calcInfo(test(s4, 'lhjx_insul').tables[0].nominal[0]), null);
  assert.ok(noms(sub(html, 'jgcc3a')).every(x => x.includes('data-ctv-tip')));
  assert.ok(noms(mechHtml).every(x => !x.includes('data-ctv-tip')));
  const s5n = make('YJV22', '240');
  assert.ok(s5n.calcInfo(param(test(s5n, 'jgcc3b'), '外护套标称厚度')).vars.length);
}

// YJV 非金属护套：到内衬层为止与 YJV22 一致，D_os 取 D_B
{
  const shared = ['金属屏蔽标称截面积', '金属屏蔽层直径增量', '绝缘线芯假设直径', '缆芯假设直径', '内衬层厚度系数', '内衬层假设直径'];
  for (const S of ['25', '95', '240', '400', '1000']) {
    const a = make('YJV', S), b = make('YJV22', S), A = test(a, 'jgcc3a'), B = test(b, 'jgcc3b');
    const va = n => a.cell(param(A, n), A.rows[0]), vb = n => b.cell(param(B, n), B.tables[1].rows[0]);
    for (const n of shared) assert.equal(va(n).text, vb(n).text, `${S} ${n}`);
    assert.ok(Math.abs(va('挤包外护套前假设直径').v - va('内衬层假设直径').v) < 1e-9);
    assert.ok(Math.abs(va('外护套标称厚度').v - (0.035 * va('内衬层假设直径').v + 1)) <= 0.0501);
    assert.equal(a.judge(A, '__self__', A.rows[0]).value, '合格', S);
  }
  const y = make('YJV', '95'), Y = test(y, 'jgcc3a'), r = Y.rows[0], U = test(y, 'jgcc2');
  const v = n => y.cell(param(Y, n), r).v;
  assert.deepEqual(Array.from(Y.tables[0].nominal, p => p.name), ['外护套标称厚度']);
  assert.equal(param(Y, '金属屏蔽标称截面积').kind, 'computed');
  assert.ok(!Y.params.some(p => /铠装|隔离套|垫层/.test(p.name)));
  const each = (re, val) => U.params.filter(p => p.kind === 'measured' && re.test(p.name)).forEach(p => y.setInput(p, U.rows[0], val));
  const wrap = val => y.setInput(param(Y, '金属屏蔽层金属带包裹方式'), r, val);
  // S_m = 根数 × 单根标称厚度 × 宽度
  assert.equal(v('金属屏蔽标称截面积'), 8.02);
  assert.equal(v('金属屏蔽层直径增量'), 0.8);
  assert.equal(v('内衬层厚度系数'), 0.6);
  assert.match(y.calcInfo(param(Y, '金属屏蔽标称截面积')).formula, /n_s × t_s_nom × b_w_avg/);
  const before = v('挤包外护套前假设直径');
  each(/^铜带宽度/, '130');
  assert.equal(v('金属屏蔽层直径增量'), 1.4);
  assert.ok(v('挤包外护套前假设直径') > before);
  // 纵包且搭盖率 < 30%：总厚度取单根 0.10 < 0.15，直径增量为 0（含恰好命中表内档位）
  y.setInput(param(Y, '金属带根数'), r, '1');
  wrap('金属带纵包');
  assert.equal(v('屏蔽总厚度'), 0.1);
  assert.equal(v('金属屏蔽标称截面积'), 13);
  assert.equal(v('金属屏蔽层直径增量'), 0);
  each(/^铜带宽度/, '160');
  assert.equal(v('金属屏蔽层直径增量'), 0);
  assert.equal(v('绝缘线芯假设直径'), 23);
  // 纵包且搭盖率 ≥ 30%：总厚度取两倍
  each(/^搭盖宽度/, '48');
  assert.equal(v('屏蔽总厚度'), 0.2);
  assert.equal(v('金属屏蔽层直径增量'), 1.1);
  // 0.15 为分界；缺屏蔽总厚度取值时不出结果
  const nomT = param(U, '铜带标称厚度').cfg.v;
  each(/^搭盖宽度/, '8');
  nomT.single = '0.14'; wrap('金属带纵包');
  assert.equal(v('金属屏蔽层直径增量'), 0);
  nomT.single = '0.15'; wrap('金属带纵包');
  assert.equal(v('金属屏蔽层直径增量'), 1.2);
  nomT.single = '0.10'; wrap('');
  assert.equal(v('金属屏蔽层直径增量'), null);
  wrap('单根金属带重叠绕包');
  // 表 A.2：恰好命中取本档，介于两档之间取较大一档，超出范围取边界档
  for (const [area, want] of [[1, 0.5], [16, 1.1], [16.04, 1.2], [25, 1.2], [182, 4], [185, 4], [186, 5], [400, 6]]) {
    each(/^铜带宽度/, String(area * 10));
    assert.equal(v('金属屏蔽标称截面积'), area);
    assert.equal(v('金属屏蔽层直径增量'), want, String(area));
  }
  // 没有屏蔽总厚度参数时直接查表
  Y.params.splice(Y.params.indexOf(param(Y, '屏蔽总厚度')), 1);
  wrap('');
  assert.equal(v('金属屏蔽层直径增量'), 6);
  // YJV22 同一套规则
  const z = make('YJV22', '240'), Z = test(z, 'jgcc3b'), zr = Z.tables[1].rows[0];
  assert.equal(z.cell(param(Z, '金属屏蔽标称截面积'), zr).v, 8.02);
  z.setInput(param(Z, '金属屏蔽层金属带包裹方式'), zr, '金属带纵包');
  assert.equal(z.cell(param(Z, '屏蔽总厚度'), zr).v, 0.1);
  assert.equal(z.cell(param(Z, '金属屏蔽层直径增量'), zr).v, 0);

  // 旧存档一次性重灌，之后的改动保留
  const smp = ctx.SampleDataStore.getSample('cu6-3c'), mdl = ctx.SampleDataStore.modelOf(smp, 'YJV');
  const c = { sample: smp, model: mdl, sampleId: 'cu6-3c', modelCode: 'YJV', tests: mdl.tests };
  const idx = mdl.tests.findIndex(t => t.name === Y.name);
  store[ctx.TIDPersist.STORAGE_KEY] = JSON.stringify({ items: { 'cu6-3c::YJV::jgcc3a': { updatedAt: 1, state: {
    name: Y.name, code: 'jgcc3a', _calcFixRev: 1, controls: [], calcs: [{ sub: '', params: [] }] } } } });
  const cfg = ctx.TID.loadConfig(c, idx);
  assert.equal(cfg.calcs[0].params.length, 6);
  cfg.controls.find(x => x.symbol === 't_in').fixedValue = '5';
  cfg.controls.find(x => x.symbol === 'Δd_S').rows.find(x => x[0] === '185')[0] = '180';
  ctx.TIDPersist.save(cfg, c);
  assert.ok(ctx.TID.loadConfig(c, idx).controls.find(x => x.symbol === 'Δd_S').rows.some(x => x[0] === '185'));
  assert.equal(ctx.TID.loadConfig(c, idx).controls.find(x => x.symbol === 't_in').fixedValue, '5');
  // 已存的旧种子公式一次性修正
  const old = ctx.TID.loadConfig(c, idx), ex = old.calcs[0].params[0].expr;
  ex.formula = ex.formula.replace('t_s_nom', 't_s_total');
  delete ex.formulaRef.mapping.t_s_nom;
  ex.formulaRef.mapping.t_s_total = { targetTest: Y.name, targetKind: '预设值', targetName: '屏蔽总厚度t_s_total(mm)', status: '已映射' };
  old.controls.find(x => x.symbol === 't_s_total').rules.forEach(x => { x.formula = '2*t_s_nom(mm)'; x.round.digits = 1; });
  ctx.TIDPersist.save(old, c);
  const db = JSON.parse(store[ctx.TIDPersist.STORAGE_KEY]);
  db.items['cu6-3c::YJV::jgcc3a'].state._calcFixRev = 1;
  store[ctx.TIDPersist.STORAGE_KEY] = JSON.stringify(db);
  const fixed = ctx.TID.loadConfig(c, idx), fx = fixed.calcs[0].params[0].expr;
  assert.match(fx.formula, /t_s_nom/);
  assert.ok(fx.formulaRef.mapping.t_s_nom && !fx.formulaRef.mapping.t_s_total);
  assert.equal(fixed.controls.find(x => x.symbol === 't_s_total').rules[2].formula, 't_s_nom(mm)');
  assert.equal(fixed.controls.find(x => x.symbol === 't_in').fixedValue, '5');
  delete store[ctx.TIDPersist.STORAGE_KEY];
}

// 表内实测值（含下拉类型）只展示值；不展示技术要求
{
  const s7 = make('YJV', '95');
  const h = V.create(s7, { mode: 'edit' }).html();
  assert.ok(test(s7, 'dcdz').cfg.req);
  assert.doesNotMatch(h, /<input|技术要求/);
  assert.doesNotMatch(h, /<select[^>]*data-ctv-in=|<td class="ctv-m[^>]*><select/);
  assert.match(h, /<td class="ctv-m " data-col="导体结构"><span class="ctv-nw">[^<]+<\/span>/);
  assert.match(h, /<td class="ctv-m " data-col="绝缘各测量点厚度">[\d.]+\|<wbr>/);
  const M7 = test(s7, 'lhjx_insul').tables[0], P7 = M7.measured.find(p => p.times === 3);
  s7.setInput(P7, M7.rows[0], '1.0');
  assert.match(V.create(s7, { mode: 'edit' }).html(), /class="ctv-short" title="还需录入 2 个值"/);
}

// 只有开启「试验检测显示」的预设值出现在表上方
{
  const s8 = make('YJV', '95'), T8 = test(s8, 'jgcc3a'), pre = T8.tables[0].preset;
  const grp = () => V.create(s8, { mode: 'edit' }).html().split('data-test="jgcc3a"')[1].split('</section>')[0];
  assert.ok(pre.length > 1 && pre.every(p => p.cfg.show));
  pre[0].cfg.show = false;
  const g8 = grp();
  assert.ok(!g8.includes('>' + pre[0].name + ' '));
  assert.ok(g8.includes('>' + pre[1].name));
  assert.ok(s8.cell(pre[0], T8.rows[0]).v != null);
  pre.forEach(p => { p.cfg.show = false; });
  assert.doesNotMatch(grp(), /ctv-preset/);
  assert.match(V.presetAnnotation('试验检测').content, /试验检测显示/);
}

// 显示条件为「不显示」的计算参数不出列，但仍参与后续计算
{
  const s9 = make('YJV', '95'), T9 = test(s9, 'jgcc3a'), tb9 = T9.tables[0];
  const grp = mode => V.create(s9, { mode }).html().split('data-test="jgcc3a"')[1].split('</section>')[0];
  const dc = param(T9, '绝缘线芯假设直径'), df = param(T9, '缆芯假设直径');
  const before = s9.cell(df, tb9.rows[0]).text;
  dc.hidden = true;
  for (const mode of ['edit', 'audit']) {
    const g9 = grp(mode);
    assert.ok(!g9.includes('data-col="绝缘线芯假设直径"'));
    assert.ok(g9.includes('data-col="缆芯假设直径"'));
    assert.match(g9, new RegExp(`colspan="${tb9.computed.length - 1}"><span data-annotate="cable-calc">计算值`));
  }
  assert.equal(s9.cell(df, tb9.rows[0]).text, before);
  tb9.computed.forEach(p => { p.hidden = true; });
  assert.doesNotMatch(grp('edit'), /ctv-g-c/);
  assert.match(V.calcVisAnnotation('试验检测').content, /不显示/);

  const s10 = make('YJV', '95'), D10 = test(s10, 'dcdz'), src = D10.tables[0].measured.find(p => p.cfg.type === '下拉选项');
  const avg10 = param(D10, '平均值'), r10 = D10.rows[0], cur = s10.input(src, r10);
  avg10.cfg.visibility = 'when';
  avg10.cfg.when = { source: src.name, op: '不符合', values: [cur] };
  s10.setInput(src, r10, cur);
  assert.ok(s10.cell(avg10, r10).muted);
  assert.ok(s10.cell(param(D10, '20℃导体直流电阻'), r10).muted);
}

// 子项表下方不展示整项结果判定
{
  const s6 = make('YJV22', '240');
  const J = test(s6, 'jgcc1');
  assert.ok(s6.configured(J.itemJudge));
  for (const mode of ['edit', 'audit']) {
    const h = V.create(s6, { mode }).html();
    assert.doesNotMatch(h, /__item__|结果判定：/);
    assert.match(h, /data-j="导体"/);
  }
  assert.ok(!('结果判定' in V.snapshot(s6, [J.rows[0]])[0].fields));
}

// 审核页整相按钮在操作列，一相一行时不出
{
  const s5 = make('YJV', '95', 2);
  const h = V.create(s5, { mode: 'audit', ops: () => 'row', phaseOps: (T, r) => 'P' + r.specimen,
    hasPhaseOps: (T, rows) => ctx.AuditReturnScope.showPhaseActions(['相别'], rows) }).html();
  const grp = k => h.split(`data-test="${k}"`)[1].split('</section>')[0];
  assert.match(grp('lhjx_insul'), /colspan="2">操作<.*本行<.*整相</);
  assert.equal((grp('lhjx_insul').match(/<td class="ctv-op ctv-op-p" rowspan="5"/g) || []).length, 6);
  assert.ok(test(s5, 'dcdz').hasPhase);
  assert.doesNotMatch(grp('dcdz'), /ctv-op-p/);
  assert.doesNotMatch(grp('lhjx_sheath'), /ctv-op-p/);
  assert.doesNotMatch(V.create(s5, { mode: 'edit' }).html(), /ctv-op-p/);
}

// 审核页整样按钮在操作列最右侧，每个样品一组；单样品或一样品一行时不出
{
  const hooks = { mode: 'audit', ops: () => 'row', phaseOps: () => 'P', sampleOps: (T, r) => 'S' + r.sampleNo,
    hasPhaseOps: (T, rows) => ctx.AuditReturnScope.showPhaseActions(['相别'], rows),
    hasSampleOps: T => ctx.AuditReturnScope.showSampleActions(T.rows) };
  const s5 = make('YJV', '95', 2), h = V.create(s5, hooks).html();
  const grp = k => h.split(`data-test="${k}"`)[1].split('</section>')[0];
  assert.match(grp('lhjx_insul'), /colspan="3">操作<.*ctv-op-k2">本行<.*ctv-op-k1 ctv-op-p">整相<.*ctv-op-s">整样</);
  assert.equal((grp('lhjx_insul').match(/<td class="ctv-op ctv-op-s" rowspan="15"/g) || []).length, 2);
  assert.match(grp('dcdz'), /colspan="2">操作<.*ctv-op-k1">本行<.*整样</);
  assert.doesNotMatch(h, /<td class="ctv-fixed"[^>]*>S/);
  s5.tests.forEach(T => {
    const n = (grp(T.key).match(/<td class="ctv-op ctv-op-s"/g) || []).length;
    assert.equal(n, T.rows.length > 2 ? 2 * T.tables.length : 0, T.key);
  });
  assert.doesNotMatch(V.create(make('YJV', '95', 1), hooks).html(), /ctv-op-s/);
  assert.doesNotMatch(V.create(s5, { mode: 'edit' }).html(), /ctv-op-s/);
}

// 采集配置计算顺序：标称值在前、序号连续、同类跟随页签顺序、依赖在前
{
  const sample = ctx.SampleDataStore.getSample('cu6-3c');
  const order = {};
  for (const m of ['YJV', 'YJV22']) {
    const model = ctx.SampleDataStore.modelOf(sample, m);
    for (const c of E.loadConfigs('cu6-3c', m)) {
      ctx.TID.state = c; ctx.TID.ctx = { sample, model, tests: model.tests };
      const rows = ctx.TIDC.rows();
      rows.forEach((r, i) => assert.equal(r.order, i + 1));
      const n = rows.filter(r => r.type === '标称值').length;
      assert.ok(rows.slice(0, n).every(r => r.type === '标称值'), c.name);
      for (const [type, gs] of [['测量参数', c.measures], ['计算参数', c.calcs]]) {
        assert.deepEqual(Array.from(rows.filter(r => r.type === type), r => r.name), Array.from(gs.flatMap(g => g.params), p => p.name), c.name);
      }
      order[c.code] = Object.fromEntries(rows.map(r => [r.name, r.order]));
    }
  }
  assert.ok(order.sssy['处理后标志间长'] < order.sssy['绝缘收缩率']);
  assert.ok(order.jgcc3a['金属屏蔽层金属带包裹方式'] < order.jgcc3a['屏蔽总厚度']);
  assert.ok(order.jgcc3a['金属屏蔽标称截面积'] < order.jgcc3a['金属屏蔽层直径增量']);
  assert.ok(order.jgcc3a['缆芯假设直径'] < order.jgcc3a['内衬层厚度系数'] && order.jgcc3a['内衬层厚度系数'] < order.jgcc3a['内衬层假设直径']);
  assert.ok(order.jgcc3b['金属屏蔽标称截面积'] < order.jgcc3b['金属屏蔽层直径增量']);
  assert.ok(order.jgcc3a['屏蔽总厚度'] < order.jgcc3a['金属屏蔽层直径增量'] && order.jgcc3b['屏蔽总厚度'] < order.jgcc3b['金属屏蔽层直径增量']);
  // 无种子的试验同样自动排序
  const c = E.loadConfigs('cu6-3c', 'YJV22').find(x => x.code === 'jgcc3b');
  delete ctx.TIDN.SEED_COLLECT[c.name]; c.collectCfg = { _autoOrdered: true, '计算参数|缆芯假设直径': { order: 1 } };
  ctx.TID.state = c;
  const at = Object.fromEntries(ctx.TIDC.rows().map(r => [r.name, r.order]));
  assert.equal(at['钢带铠装标称厚度'], 1);
  assert.ok(at['绝缘线芯假设直径'] < at['缆芯假设直径'] && at['缆芯假设直径'] < at['内衬层厚度系数']);
  // 手工调整后保留，新增标称值仍排在标称值区
  ctx.TIDC.setOrder('测量参数|钢带实测厚度', 99);
  c.nominals[0].items.push({ name: '新增标称值', type: '单值', v: { single: '1' } });
  const after = ctx.TIDC.rows();
  assert.equal(after[after.length - 1].name, '钢带实测厚度');
  assert.equal(after[3].name, '新增标称值');
  ctx.TID.state = null; ctx.TID.ctx = null;
}

// 停用的试验项不出现
const sample = ctx.SampleDataStore.getSample('cu6-3c');
const model = ctx.SampleDataStore.modelOf(sample, 'YJV');
ctx.TIDPersist.setEnabled({ sample, model, sampleId: 'cu6-3c', modelCode: 'YJV', tests: model.tests }, 0, false);
assert.ok(!test(make('YJV', '95'), 'dcdz'));

console.log('✅ cable-test-engine check passed');
await import('./impact.mjs');
