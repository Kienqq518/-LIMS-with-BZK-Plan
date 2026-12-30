// 移动样品规则校验：node tests/sample-move/check.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../../js/sample-data-store.js', import.meta.url), 'utf8');
const mem = {};
let failWrite = false;
const localStorage = {
  getItem: k => (k in mem ? mem[k] : null),
  setItem: (k, v) => { if (failWrite) throw new Error('quota'); mem[k] = String(v); },
};
function load() {
  const window = { localStorage };
  vm.runInNewContext(src, { window });
  return window.SampleDataStore;
}

let S = load();
const cable = S.getSample('cu6-3c');
const before = JSON.stringify([cable.models, cable.judges, cable.markRule, cable.sampleSpecs]);

// 目标校验
assert.equal(S.checkTarget('cu6-3c', 'cu6').code, 'current');
assert.equal(S.checkTarget('cu6-3c', 'gbt2').code, 'branch');
assert.equal(S.checkTarget('cu6-3c', 'dlt976').code, 'missing'); // 跨大类
assert.equal(S.checkTarget('nope', 'al6').code, 'gone');

// 同标准移动
let pv = S.previewMove('cu6-3c', 'al6');
assert.equal(pv.stdChanged, false);
assert.equal(pv.sort, 1);
assert.equal(pv.numbering, null);

// 跨标准移动
pv = S.previewMove('cu6-3c', 'cu35');
assert.equal(pv.toStd, 'GB_T 12706.3-2020');
assert.ok(pv.stdChanged && pv.markUsesStd && !pv.versionOnly);
assert.equal(pv.staleBasis, 16);
assert.equal(pv.kept.models, 2);
assert.equal(pv.kept.judges, 4);

// 跨一级分类、固定标准号、排序
pv = S.previewMove('cu6-3c', 'dlt803');
assert.equal(pv.sort, 3);
assert.equal(pv.numbering.to, 'BHG');
assert.equal(S.previewMove('ds-s', 'al6').markLiterals.join(), '[DL/T802.3]');

// 写入失败整体不动
failWrite = true;
assert.equal(S.moveSample('cu6-3c', 'cu35').code, 'save');
assert.equal(S.locate('cu6-3c').parent.id, 'cu6');
assert.equal(cable.standard, 'GBT 12706.2-2020');
failWrite = false;

// 并发：另一个页签先移动
const other = load();
assert.ok(S.moveSample('cu6-3c', 'cu35', { expectFrom: 'cu6', operator: 'admin' }).ok);
assert.equal(other.moveSample('cu6-3c', 'al6', { expectFrom: 'cu6' }).code, 'moved');
assert.equal(other.locate('cu6-3c').parent.id, 'cu35');

// 配置保留；历史委托用原标准号，新委托用新标准号
assert.equal(S.getSample('cu6-3c'), cable);
assert.equal(JSON.stringify([cable.models, cable.judges, cable.markRule, cable.sampleSpecs]), before);
assert.ok(S.markOf('cu6-3c', 'YJV', []).endsWith('GBT 12706.2-2020'));
assert.ok(S.liveMarkOf('cu6-3c', 'YJV', []).endsWith('GB_T 12706.3-2020'));

// 刷新后回放
S = load();
assert.equal(S.locate('cu6-3c').parent.id, 'cu35');
assert.equal(S.moveLogs()[0].fromPath, 'DLDL电力电缆类 / 额定电压 6kV-30kV / GBT 12706.2-2020 / 铜芯');
assert.ok(S.moveSample('cu6-3c', 'cu6').ok);
assert.equal(S.getSample('cu6-3c').category, '电力电缆类 / 额定电压 6kV-30kV');

// 自定义排序
for (const bad of ['', '0', '-1', '1.5', 'abc', null]) {
  assert.equal(S.moveSample('cu6-3c', 'dlt803', { sort: bad }).code, 'sort');
}
assert.equal(S.locate('cu6-3c').parent.id, 'cu6');
const order = () => S.locate('ds-s').parent.children.map(n => n.id).join();
assert.equal(S.moveSample('cu6-3c', 'dlt803', { sort: '1' }).sort, 1);
assert.equal(order(), 'ds-s,cu6-3c,ds-k');
S = load();
assert.equal(S.getSample('cu6-3c').sort, 1);
assert.equal(order(), 'ds-s,cu6-3c,ds-k');
assert.ok(S.moveSample('cu6-3c', 'cu6', { sort: 8 }).ok);
assert.equal(S.getSample('cu6-3c').sort, 8);

// 无标准、重名、换版
const tree = S.getTree('dlwz');
tree.push({ id: 'x', label: '无标准分类', children: [] });
tree.push({ id: 'y', label: 'GB/T 12706.2-2008', type: 'std', children: [] });
assert.equal(S.checkTarget('cu6-3c', 'x').code, 'nostd');
assert.ok(S.previewMove('cu6-3c', 'y').versionOnly);
S.getSample('ds-k').name = S.getSample('ds-s').name;
assert.ok(S.moveSample('ds-s', 'al6').ok);
assert.equal(S.checkTarget('ds-s', 'dlt803').code, 'dup');

// 农产品检测无标准节点
S.getTree('ncpjc').push({ id: 'z', label: '水果', children: [] });
assert.equal(S.moveSample('qincai', 'z').stdChanged, false);
assert.equal(S.getSample('qincai').category, '农产品检测 / 水果');

console.log('sample-move: all checks passed');
