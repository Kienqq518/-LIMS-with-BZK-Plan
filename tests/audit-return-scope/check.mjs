import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const S = require(path.join(root, 'js/audit-return-scope.js'));

assert.equal(S.SCOPES.ROW, 'row');
assert.equal(S.SCOPES.PHASE, 'phase');
assert.equal(S.SCOPES.SAMPLE, 'sample');
assert.equal(S.SCOPES.ITEM, 'item');

assert.equal(S.effectiveScope({ rows: [{ specimen: 'A', phase: '红' }] }), 'phase');
assert.equal(S.effectiveScope({ scope: 'row', rows: [{ specimen: 'A', phase: '红' }] }), 'row');
assert.equal(S.effectiveScope({ rows: [{ specimen: 'A', phase: '' }] }), 'row');
assert.equal(S.effectiveScope({}), '');
assert.equal(S.effectiveScope({ scope: 'sample', rows: [{ specimen: 'A', phase: '红' }] }), 'sample');
assert.equal(S.effectiveScope({ scope: 'item' }), 'item');

assert.equal(S.rowHit({ scope: 'row', rows: [{ specimen: 'A-1', phase: '红' }] }, { specimen: 'A-2', phase: '红' }), false);
assert.equal(S.rowHit({ rows: [{ specimen: 'A-1', phase: '红' }] }, { specimen: 'A-2', phase: '红' }), true);
assert.equal(S.rowHit({ scope: 'row', rows: [{ specimen: 'A-1', phase: '红' }] }, { specimen: 'A-1', phase: '绿' }), true);
assert.equal(S.rowHit({ rows: [{ specimen: 'A-1', phase: '红' }] }, { specimen: 'A-2', phase: '绿' }), false);
assert.equal(S.rowHit({ scope: 'row', rows: [] }, { specimen: 'A-1', phase: '红' }), false);
assert.equal(S.rowHit({ scope: 'phase', rows: [] }, { specimen: 'A-1', phase: '红' }), false);

assert.equal(S.phaseRing({ scope: 'row', rows: [{ specimen: 'A-1', phase: '红' }] }, '红'), false);
assert.equal(S.phaseRing({ rows: [{ specimen: 'A-1', phase: '红' }] }, '红'), true);
assert.equal(S.phaseRing({ rows: [{ specimen: 'A-1', phase: '红' }] }, '绿'), false);
assert.equal(S.phaseRing({ scope: 'phase', rows: [{ specimen: 'A-1', phase: '红' }] }, '红'), true);

const rows = [
  { specimen: 'A-1', sampleNo: 'SA', phase: '红' },
  { specimen: 'A-2', sampleNo: 'SA', phase: '红' },
  { specimen: 'B-1', sampleNo: 'SB', phase: '红' }
];
assert.deepEqual(S.expandRows(rows, { scope: 'phase', sampleNo: 'SA', phase: '红' }).map(r => r.specimen), ['A-1', 'A-2']);
assert.deepEqual(
  S.expandRows(rows, { scope: 'phase', sampleNo: 'SA', phase: '红' }),
  [{ specimen: 'A-1', phase: '红' }, { specimen: 'A-2', phase: '红' }]
);
assert.deepEqual(S.expandRows(rows, { scope: 'row', specimen: 'A-1' }).map(r => r.specimen), ['A-1']);
assert.deepEqual(S.expandRows(rows, { scope: 'sample', sampleNo: 'SA' }).map(r => r.specimen), ['A-1', 'A-2']);
assert.deepEqual(S.expandRows(rows, { scope: 'item' }).map(r => r.specimen), ['A-1', 'A-2', 'B-1']);
assert.deepEqual(S.expandRows(rows, { scope: 'phase', sampleNo: 'SB', phase: '红' }).map(r => r.specimen), ['B-1']);

assert.equal(S.showSampleActions(rows), true);
assert.equal(S.showSampleActions(rows.filter(r => r.sampleNo === 'SA')), false);
assert.equal(S.showSampleActions([]), false);
assert.equal(S.showSampleActions([rows[0], rows[2]]), false);
assert.equal(S.showPhaseActions(['试样编号', '相别', '结论']), true);
assert.equal(S.showPhaseActions(['试样编号', '结论']), false);
assert.equal(S.showPhaseActions(['相别'], rows), true);
assert.equal(S.showPhaseActions(['相别'], [rows[0], rows[2], { specimen: 'A-3', sampleNo: 'SA', phase: '黄' }]), false);
assert.equal(S.showPhaseActions(['结论'], rows), false);

assert.equal(S.classifyField({ key: 'gauge', kind: 'measured', before: '270', after: '268', activeKeys: [] }).change, 'active');
assert.equal(S.classifyField({ key: 'strength', kind: 'computed', before: '86.2', after: '85.9', activeKeys: ['gauge'] }).change, 'passive');
assert.equal(S.classifyField({ key: 'strength', kind: 'computed', before: '86.2', after: '85.9', activeKeys: [] }).change, 'orphan');
assert.equal(S.classifyField({ key: 'gauge', kind: 'measured', before: '270', after: '270', activeKeys: [] }).change, 'none');

const classified = S.classifyField({ key: 'gauge', kind: 'measured', before: '270', after: '268', activeKeys: [] });
assert.equal(classified.before, '270');
assert.equal(classified.after, '268');
assert.equal(S.classifyField({ key: 'verdict', kind: 'conclusion', before: '合格', after: '不合格', activeKeys: ['gauge'] }).change, 'passive');
assert.equal(S.classifyField({ key: 'verdict', kind: 'conclusion', before: '合格', after: '不合格', activeKeys: [] }).change, 'orphan');
assert.equal(S.classifyField({ key: 'verdict', kind: 'conclusion', before: '合格', after: '合格', activeKeys: ['gauge'] }).change, 'none');

const strip = S.buildChangeStrip([
  { key: 'gauge', kind: 'measured', label: '标距', specimen: 'A-1', change: 'active', before: '270', after: '268', causedBy: [] },
  { key: 'strength', kind: 'computed', label: '抗张强度', specimen: 'A-1', change: 'passive', before: '86.2', after: '85.9', causedBy: ['gauge'] },
  { key: 'verdict', kind: 'conclusion', label: '结论', specimen: 'A-1', change: 'passive', before: '合格', after: '不合格', causedBy: ['gauge'] },
  { key: 'mid', kind: 'computed', label: '中值', specimen: 'A-1', change: 'orphan', before: '1', after: '2', causedBy: [] },
  { key: 'same', kind: 'measured', label: '未变', specimen: 'A-1', change: 'none', before: '1', after: '1', causedBy: [] },
  { key: 'verdict2', kind: 'conclusion', label: '结论2', specimen: 'A-1', change: 'none', before: '合格', after: '合格', causedBy: [] }
]);
assert.deepEqual(strip.active.map(f => f.key), ['gauge']);
assert.deepEqual(strip.passive.map(f => f.key), ['strength']);
assert.deepEqual(strip.orphans.map(f => f.key), ['mid']);
assert.deepEqual(strip.conclusions.map(f => f.key), ['verdict']);
assert.equal(strip.passive[0].causedBy[0], 'gauge');

{
  const activeKeys = ['断裂时标距长度'];
  function pack(meta, opts) {
    return Object.assign({
      key: meta.key,
      kind: meta.kind,
      label: meta.label,
      specimen: meta.specimen || '041001-01',
      causedBy: meta.causedBy || []
    }, S.classifyField(opts));
  }
  const four = [
    pack(
      { key: 'gauge', kind: 'measured', label: '断裂时标距长度' },
      { key: 'gauge', kind: 'measured', before: '270', after: '268', activeKeys }
    ),
    pack(
      { key: 'strength', kind: 'computed', label: '抗张强度', causedBy: activeKeys },
      { key: 'strength', kind: 'computed', before: '86.2', after: '85.9', activeKeys }
    ),
    pack(
      { key: 'median', kind: 'computed', label: '抗张强度中值', causedBy: activeKeys },
      { key: 'median', kind: 'computed', before: '86.2', after: '85.9', activeKeys }
    ),
    pack(
      { key: 'verdict', kind: 'conclusion', label: '红相结论', causedBy: activeKeys },
      { key: 'verdict', kind: 'conclusion', before: '合格', after: '不合格', activeKeys }
    )
  ];
  assert.equal(four[0].change, 'active');
  assert.equal(four[1].change, 'passive');
  assert.equal(four[2].change, 'passive');
  assert.equal(four[3].change, 'passive');
  const round2 = S.buildChangeStrip(four);
  assert.equal(round2.active.length, 1);
  assert.equal(round2.passive.length, 2);
  assert.equal(round2.conclusions.length, 1);
  assert.equal(round2.conclusions[0].after, '不合格');
  assert.match(String(round2.conclusions[0].after), /不合格/);
  assert.equal(round2.orphans.length, 0);
  assert.deepEqual(round2.active.map(f => f.key), ['gauge']);
  assert.deepEqual(round2.passive.map(f => f.key), ['strength', 'median']);
  assert.deepEqual(round2.conclusions.map(f => f.key), ['verdict']);

  const noActive = pack(
    { key: 'strength', kind: 'computed', label: '抗张强度' },
    { key: 'strength', kind: 'computed', before: '86.2', after: '85.9', activeKeys: [] }
  );
  assert.equal(noActive.change, 'orphan');
  const orphanStrip = S.buildChangeStrip([noActive]);
  assert.equal(orphanStrip.orphans.length, 1);
  assert.equal(orphanStrip.orphans[0].key, 'strength');
  assert.equal(orphanStrip.active.length, 0);
  assert.equal(orphanStrip.passive.length, 0);
}

{
  // Finding 2 RED: sibling snapshot row with only computed/median change must follow
  // the comparison-wide activeKeys (row 1 gauge), not be 异常.
  const comparison = [
    { specimen: '041001-01', key: 'gauge', kind: 'measured', label: '断裂时标距长度', before: '270', after: '268' },
    { specimen: '041001-01', key: 'median', kind: 'computed', label: '抗张强度中值', before: '86.2', after: '85.9' },
    { specimen: '041001-02', key: 'gauge', kind: 'measured', label: '断裂时标距长度', before: '272', after: '272' },
    { specimen: '041001-02', key: 'median', kind: 'computed', label: '抗张强度中值', before: '86.2', after: '85.9' }
  ];
  assert.equal(typeof S.classifyComparison, 'function');
  const classified = S.classifyComparison(comparison);
  const row1gauge = classified.find(f => f.specimen === '041001-01' && f.key === 'gauge');
  const row2median = classified.find(f => f.specimen === '041001-02' && f.key === 'median');
  assert.equal(row1gauge.change, 'active');
  assert.equal(row2median.change, 'passive');
  assert.deepEqual(row2median.causedBy, ['断裂时标距长度']);
  const sibStrip = S.buildChangeStrip(classified);
  assert.equal(sibStrip.orphans.length, 0);
  assert.ok(sibStrip.passive.some(f => f.specimen === '041001-02' && f.key === 'median'));
}

global.window = global;
const mem = Object.create(null);
global.localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
  setItem(k, v) { mem[k] = String(v); },
  removeItem(k) { delete mem[k]; }
};
require(path.join(root, 'js/return-store.js'));
const RS = global.ReturnStore;

RS.push({
  code: 'SC2026/0410',
  item: '拉伸',
  sample: '电缆',
  scope: 'row',
  rows: [{ specimen: 'A-1', phase: '红' }]
});
assert.equal(
  RS.rowAffected('SC2026/0410', { item: '拉伸', sample: '电缆', specimen: 'A-2', phase: '红' }),
  false
);

RS.push({
  code: 'SC2026/0411',
  item: '拉伸',
  sample: '电缆',
  rows: [{ specimen: 'A-1', phase: '红' }]
});
assert.equal(
  RS.rowAffected('SC2026/0411', { item: '拉伸', sample: '电缆', specimen: 'A-2', phase: '红' }),
  true
);

assert.equal(RS.STORAGE_KEY, 'lims-returns-v17');
const seed62 = RS.all().find(r => r.code === 'SC2026/0062');
assert.ok(seed62);
assert.equal(seed62.scope, undefined);
assert.equal(seed62.snapshot, undefined);
assert.equal(seed62.rows[0].phase, '红');
assert.equal(RS.all().find(r => r.code === 'SC2026/0052' && r.from === '组内审核').scope, undefined);
assert.equal(RS.all().find(r => r.code === 'SC2026/0060').scope, undefined);
const seed0410 = RS.all().find(r => r.code === 'SC2026/0410' && r.sample === 'DLWZ041001');
assert.ok(seed0410);
assert.equal(seed0410.scope, 'row');
assert.equal(seed0410.item, '老化前绝缘的机械性能试验');
assert.equal(seed0410.rows[0].specimen, '041001-01');
assert.equal(seed0410.rows[0].phase, '红');
assert.equal(
  RS.rowAffected('SC2026/0410', { item: '老化前绝缘的机械性能试验', sample: 'DLWZ041001', specimen: '041001-01', phase: '红' }),
  true
);
assert.equal(
  RS.rowAffected('SC2026/0410', { item: '老化前绝缘的机械性能试验', sample: 'DLWZ041001', specimen: '041001-02', phase: '红' }),
  false
);
assert.equal(RS.phaseRing('SC2026/0410', { item: '老化前绝缘的机械性能试验', sample: 'DLWZ041001', phase: '红' }), false);
assert.equal(typeof RS.phaseRing, 'function');
assert.equal(RS.rowAffected('SC2026/0410', { item: '拉伸', sample: '电缆', specimen: 'A-1', phase: '绿' }), true);
assert.equal(RS.phaseRing('SC2026/0410', { item: '拉伸', sample: '电缆', phase: '红' }), false);
assert.equal(RS.phaseRing('SC2026/0062', { item: '交流耐压试验', sample: '绝缘硬梯', phase: '红' }), true);
assert.equal(RS.phaseRing('SC2026/0062', { item: '交流耐压试验', sample: '绝缘硬梯', phase: '绿' }), false);
assert.equal(
  RS.rowAffected('SC2026/0062', {
    item: '交流耐压试验',
    sample: '绝缘硬梯',
    specimen: 'SC2026/0062-OTHER',
    phase: '红'
  }),
  true
);

RS.push({
  code: 'SC2026/0412',
  item: '拉伸',
  sample: '样品A',
  scope: 'phase',
  rows: [{ specimen: 'A-1', phase: '红' }]
});
assert.equal(
  RS.rowAffected('SC2026/0412', { item: '拉伸', sample: '样品A', specimen: 'A-2', phase: '红' }),
  true
);
assert.equal(
  RS.rowAffected('SC2026/0412', { item: '拉伸', sample: '样品B', specimen: 'B-1', phase: '红' }),
  false
);
assert.equal(RS.phaseRing('SC2026/0412', { item: '拉伸', sample: '样品B', phase: '红' }), false);
assert.equal(RS.phaseRing('SC2026/0412', { item: '拉伸', sample: '样品A', phase: '红' }), true);

{
  // Finding 1 RED: 0410 整项/整单退回 must be findable by 样品编号, not product name.
  const ITEM = '交联聚乙烯绝缘电缆—拉伸性能';
  const groupRows = [
    { specimen: '041001-01', sampleNo: 'DLWZ041001', phase: '红' },
    { specimen: '041001-02', sampleNo: 'DLWZ041001', phase: '红' },
    { specimen: '041001-03', sampleNo: 'DLWZ041001', phase: '黄' },
    { specimen: '041002-01', sampleNo: 'DLWZ041002', phase: '红' },
    { specimen: '041002-02', sampleNo: 'DLWZ041002', phase: '红' }
  ];
  assert.equal(typeof S.returnSampleKey, 'function');
  assert.equal(S.returnSampleKey('item', '交联聚乙烯绝缘电缆'), '');
  assert.equal(S.returnSampleKey('item', 'DLWZ041001'), '');
  assert.equal(S.returnSampleKey('row', 'DLWZ041001'), 'DLWZ041001');
  assert.equal(S.returnSampleKey('sample', 'DLWZ041002'), 'DLWZ041002');
  const itemRows = S.expandRows(groupRows, { scope: 'item' });
  assert.deepEqual(itemRows.map(r => r.specimen), [
    '041001-01', '041001-02', '041001-03', '041002-01', '041002-02'
  ]);
  const rec = RS.push({
    code: 'SC2026/0490',
    item: ITEM,
    sample: S.returnSampleKey('item', '交联聚乙烯绝缘电缆'),
    scope: 'item',
    rows: itemRows
  });
  assert.equal(rec.sample, '');
  assert.equal(rec.rows.length, 5);
  assert.equal(
    RS.rowAffected('SC2026/0490', {
      item: ITEM, sample: 'DLWZ041001', specimen: '041001-03', phase: '黄'
    }),
    true
  );
  assert.equal(
    RS.rowAffected('SC2026/0490', {
      item: ITEM, sample: 'DLWZ041002', specimen: '041002-01', phase: '红'
    }),
    true
  );
}

const withSnap = RS.push({
  code: 'SC2026/0413',
  item: '拉伸',
  sample: '电缆',
  scope: 'row',
  rows: [{ specimen: 'A-1', phase: '红' }],
  snapshot: [{ specimen: 'A-1', fields: { gauge: '270' } }]
});
assert.equal(withSnap.scope, 'row');
assert.deepEqual(withSnap.snapshot, [{ specimen: 'A-1', fields: { gauge: '270' } }]);
assert.equal(RS.push({ code: 'SC2026/0414', item: '拉伸' }).snapshot, null);
assert.equal(RS.push({ code: 'SC2026/0415', item: '拉伸', scope: 'nope' }).scope, '');

{
  const storePath = require.resolve(path.join(root, 'js/return-store.js'));
  const savedScope = global.AuditReturnScope;
  const savedRS = global.ReturnStore;
  delete global.AuditReturnScope;
  delete global.ReturnStore;
  delete require.cache[storePath];
  require(storePath);
  const RSBare = global.ReturnStore;
  try {
    assert.equal(global.AuditReturnScope, undefined);
    RSBare.push({
      code: 'SC2026/0420',
      item: '拉伸',
      sample: '电缆',
      scope: 'row',
      rows: [{ specimen: 'A-1', phase: '红' }]
    });
    assert.equal(
      RSBare.rowAffected('SC2026/0420', { item: '拉伸', sample: '电缆', specimen: 'A-2', phase: '红' }),
      false
    );
    assert.equal(
      RSBare.rowAffected('SC2026/0062', {
        item: '交流耐压试验',
        sample: '绝缘硬梯',
        specimen: 'SC2026/0062-OTHER',
        phase: '红'
      }),
      true
    );
    assert.equal(
      RSBare.phaseRing('SC2026/0062', { item: '交流耐压试验', sample: '绝缘硬梯', phase: '红' }),
      true
    );
  } finally {
    global.AuditReturnScope = savedScope;
    global.ReturnStore = savedRS;
  }
}

function stubEl() {
  return {
    style: {},
    classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {},
    getAttribute() { return ''; },
    addEventListener() {},
    appendChild() {},
    innerHTML: '',
    textContent: '',
    id: '',
    className: ''
  };
}
global.document = {
  getElementById() { return null; },
  createElement() { return stubEl(); },
  querySelector() { return null; },
  addEventListener() {},
  documentElement: { getAttribute() { return ''; }, setAttribute() {} },
  head: { appendChild() {} },
  body: { appendChild() {} }
};
global.addEventListener = function () {};
require(path.join(root, 'js/return-ui.js'));
const UI = global.ReturnUI;

assert.match(UI.scopeLine({ scope: 'row', item: '拉伸', rows: [{ specimen: 'A-1', phase: '红' }] }), /范围 · 单行/);
assert.match(UI.scopeLine({ item: '交流耐压试验', rows: [{ specimen: 'A-1', phase: '红' }] }), /范围 · 整相/);
assert.doesNotMatch(UI.scopeLine({ item: '交流耐压试验', rows: [{ specimen: 'A-1', phase: '红' }] }), /整相）/);
assert.match(UI.scopeLine({ scope: 'sample', item: '拉伸', sample: '电缆', rows: [{ specimen: 'A-1' }] }), /范围 · 整样/);
assert.match(UI.scopeLine({ scope: 'item', item: '拉伸', rows: [{ specimen: 'A-1' }] }), /范围 · 整项/);
assert.equal(UI.scopeLine({}), '');
assert.ok(UI.phaseChip('红', true).includes('is-back'));
assert.ok(UI.phaseChip('红', true).includes('该相别已整相退回'));
assert.ok(!UI.phaseChip('红', false).includes('is-back'));
assert.equal(UI.phaseChip('', true), '');

assert.match(UI.diffCellHtml({ change: 'orphan', before: '86.2', after: '85.9' }), /异常/);
assert.match(UI.diffCellHtml({ change: 'orphan', before: '86.2', after: '85.9' }), /计算值已变，但未见对应实测改动/);
assert.doesNotMatch(UI.diffCellHtml({ change: 'orphan', before: '86.2', after: '85.9' }), />改</);
assert.match(UI.diffCellHtml({ change: 'active', before: '270', after: '268' }), />改</);
assert.match(UI.diffCellHtml({ change: 'passive', before: '86.2', after: '85.9' }), />算</);
assert.doesNotMatch(UI.diffCellHtml({ change: 'passive', before: '86.2', after: '85.9' }), />改</);
assert.doesNotMatch(
  UI.diffCellHtml({ change: 'passive', kind: 'conclusion', before: '合格', after: '不合格' }),
  /改|算|异常/
);
{
  const stripHtml = UI.diffStripHtml({
    active: [{ specimen: '041001-01', label: '断裂时标距长度', before: '270', after: '268' }],
    passive: [
      { specimen: '041001-01', label: '抗张强度', before: '86.2', after: '85.9', causedBy: ['断裂时标距长度'] },
      { specimen: '041001-01', label: '抗张强度中值', before: '86.2', after: '85.9', causedBy: ['断裂时标距长度'] }
    ],
    conclusions: [{ label: '红相结论', before: '合格', after: '不合格' }],
    orphans: []
  });
  assert.match(stripHtml, /本轮变更/);
  assert.match(stripHtml, /041001-01 · 断裂时标距长度 · 270 → 268/);
  assert.match(stripHtml, /因断裂时标距长度重算/);
  assert.match(stripHtml, /红相结论 合格 → 不合格/);
  assert.doesNotMatch(stripHtml, /异常/);
}

// 跨试验项：单样品整体、整类
{
  const gs = [
    { title: '外观', rows: [{ specimen: 'A-1', sampleNo: 'SA' }, { specimen: 'B-1', sampleNo: 'SB' }] },
    { title: '耐压', rows: [{ specimen: 'A-2', sampleNo: 'SA' }, { specimen: 'B-2', sampleNo: 'SB' }] },
    { title: '仅A', rows: [{ specimen: 'A-3', sampleNo: 'SA' }] }
  ];
  const one = S.expandGroups(gs, { scope: 'wholeSample', sampleNo: 'SB' });
  assert.deepEqual(one.map(x => [x.group.title, x.rows.map(r => r.specimen)]), [['外观', ['B-1']], ['耐压', ['B-2']]]);
  assert.equal(S.expandGroups(gs, { scope: 'category' }).reduce((n, x) => n + x.rows.length, 0), 5);
  assert.deepEqual(S.barScopes(1, 1), { wholeSample: false, category: false });
  assert.deepEqual(S.barScopes(1, 2), { wholeSample: true, category: false });
  assert.deepEqual(S.barScopes(2, 1), { wholeSample: false, category: true });
  assert.equal(S.returnSampleKey('category', 'SA'), '');
  assert.equal(S.returnSampleKey('wholeSample', 'SA'), 'SA');

  gs[0].rows[1].pass = true;
  assert.deepEqual(S.progress(gs, 'SB'), { total: 2, done: 1, back: 0 });
  assert.equal(S.samplesDone(gs, ['SA', 'SB']), 0);
  gs[1].rows[1].pass = false;
  assert.equal(S.samplesDone(gs, ['SA', 'SB']), 1);
  assert.deepEqual(S.progress(gs), { total: 5, done: 2, back: 1 });

  const base = { code: 'SC2026/0491', from: '数据审核', to: '试验检测', reason: '样品存疑', scope: 'wholeSample',
    sample: 'SB', batch: 'b1', batchLabel: '验电器', time: '2026-12-30 10:00' };
  const recs = one.map(x => RS.push(Object.assign({}, base, { item: x.group.title, rows: x.rows })));
  assert.equal(recs[0].scope, 'wholeSample');
  assert.equal(RS.rowAffected('SC2026/0491', { item: '耐压', sample: 'SB', specimen: 'B-2' }), true);
  assert.equal(RS.rowAffected('SC2026/0491', { item: '耐压', sample: 'SA', specimen: 'A-2' }), false);
  const tl = UI.timelineHtml(RS.listByCode('SC2026/0491'));
  assert.match(tl, /共 1 次/);
  assert.match(tl, /范围 · 单样品整体 验电器；共 2 个试验项：/);
  const cat = RS.push({ code: 'SC2026/0491', to: '试验检测', reason: '整类复测', item: '耐压', scope: 'category',
    batch: 'b2', batchLabel: '验电器（2 个样品）', time: '2026-12-30 11:00', rows: [{ specimen: 'A-2', phase: '红' }] });
  assert.equal(RS.rowAffected('SC2026/0491', { item: '耐压', sample: 'SA', specimen: 'A-2', phase: '红' }), true);
  assert.equal(RS.phaseRing('SC2026/0491', { item: '耐压', sample: 'SA', phase: '红' }), false);
  assert.match(UI.scopeLine(cat), /范围 · 整类/);
  assert.match(UI.rowWarn('SC2026/0491', { item: '耐压', sample: 'SB', specimen: 'B-2' }), /样品存疑/);
}

// 多样品演示委托：同一大类，检测页与审核页数据一致
{
  for (const f of ['detect-status', 'sample-data-store', 'entrust-mock', 'multi-sample-tests']) require(path.join(root, 'js', f + '.js'));
  const M = global.MultiSampleTests, ST = global.SampleDataStore;
  for (const code of ['SC2026/0440', 'SC2026/0055']) {
    const list = M.build(code);
    assert.ok(list.length > 1, code);
    assert.equal(new Set(list.map(c => ST.catKeyOfId(c.leafId))).size, 1, code);
    const nos = list.flatMap(c => c.sampleNos);
    assert.equal(new Set(nos).size, nos.length);
    const det = M.detectSamples(code);
    list.forEach((c, i) => c.groups.forEach((g, k) => {
      assert.equal(g.rows.length, c.qty);
      g.rows.forEach(r => assert.equal(r.cells.length, g.columns.length, g.title));
      assert.equal(det[i].groups[k].title, g.title);
      assert.deepEqual(det[i].groups[k].rows.map(r => r[1]), g.rows.map(r => r.specimen));
    }));
  }
  for (const code of ['SC2026/0062', 'SC2026/0410', 'SC2026/0420', 'SC2026/0399']) assert.equal(M.applies(code), false, code);
}

{
  assert.equal(S.sampleKey('', 'SC2026/00620101-02'), 'SC2026/00620101');
  assert.equal(S.sampleKey('SA', 'X-01'), 'SA');
  const rows = [{ sampleNo: 'A', done: true }, { sampleNo: 'A', done: true }, { sampleNo: 'B', done: true }, { sampleNo: 'B', done: false }];
  assert.deepEqual(S.detectProgress(rows), { total: 2, done: 1, back: false });
  assert.deepEqual(S.detectProgress([{ sampleNo: 'A', done: true, back: true }]), { total: 1, done: 0, back: true });
  assert.deepEqual(S.detectProgress([], ['A']), { total: 1, done: 0, back: false });
}

console.log('✅ audit-return-scope check passed');
