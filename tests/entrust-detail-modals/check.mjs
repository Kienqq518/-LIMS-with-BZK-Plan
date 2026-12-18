import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const M = require(path.join(root, 'js/entrust-detail-modals.js'));

const sysLogs = [
  { time: '2026-06-10 14:40:52', operator: 'admin', module: '报告编制', action: '生成报告', result: '已执行' },
  { time: '2026-06-10 14:38:20', operator: 'admin', module: '数据审核', action: '数据审核全部通过', result: '通过' },
  { time: '2026-06-09 09:00:00', operator: '张三', module: '试验检测', action: '完成试验', result: '已执行' },
];

const ledgerLogs = [
  { time: '2026-06-10 09:27:16', sampleNo: 'SC2026/00730101', sampleName: '绝缘操作杆', action: '申请归还样品库', operator: 'admin', dept: '事业发展部', detail: '' },
  { time: '2026-06-10 09:24:38', sampleNo: 'SC2026/00730102', sampleName: '接地线', action: '发样', operator: '李四', dept: '检测部', detail: '' },
  { time: '2026-06-10 09:24:13', sampleNo: 'SC2026/00730101', sampleName: '绝缘操作杆', action: '收样', operator: 'admin', dept: '事业发展部', detail: '收样状态：完好' },
];

assert.equal(M.filterSysLogs(sysLogs, { start: '2026-06-10', end: '', keyword: '' }).length, 2);
assert.equal(M.filterSysLogs(sysLogs, { start: '', end: '', keyword: '审核' }).length, 1);
assert.equal(M.filterSysLogs(sysLogs, { start: '', end: '', keyword: 'ADMIN' })[0].operator, 'admin');

assert.equal(M.filterLedgerLogs(ledgerLogs, { start: '', end: '', keyword: '', sampleNo: 'SC2026/00730101' }).length, 2);
assert.equal(M.filterLedgerLogs(ledgerLogs, { start: '', end: '', keyword: '接地', sampleNo: '' }).length, 1);
assert.equal(M.filterLedgerLogs(ledgerLogs, { start: '', end: '', keyword: '检测部', sampleNo: '' }).length, 1);

const sorted = M.sortByTimeDesc(sysLogs);
assert.equal(sorted[0].time, '2026-06-10 14:40:52');
assert.equal(sysLogs[0].time, '2026-06-10 14:40:52');

const c1 = M.sampleTagColor('SC2026/00730101', 0);
const c2 = M.sampleTagColor('SC2026/00730101', 99);
assert.deepEqual(c1, c2);
assert.notDeepEqual(M.sampleTagColor('A', 0), M.sampleTagColor('B', 1));

assert.equal(M.buildCsv(['a', 'b'], [['1', '2,3'], ['x"y', 'z']]),
  '\uFEFFa,b\r\n1,"2,3"\r\n"x""y",z\r\n');

assert.match(M.csvFilename({ kind: 'syslog', code: 'SC2026/0073', exportedAt: '2026-12-18 10:06:00' }),
  /委托SC2026_0073-系统操作日志-20261218-100600\.csv$/);
assert.match(M.csvFilename({ kind: 'ledger', code: 'SC2026/0073', sampleNo: 'SC2026/00730101', exportedAt: '2026-12-18 10:06:00' }),
  /委托SC2026_0073-样品SC2026_00730101-样品台账-20261218-100600\.csv$/);

assert.equal(M.shouldExport([]), false);
assert.equal(M.shouldExport([['a']]), true);
assert.equal(M.RESULT.PASS, '通过');
assert.equal(M.RESULT.REJECT, '驳回');
assert.equal(M.RESULT.DONE, '已执行');

console.log('✅ entrust-detail-modals check passed');
