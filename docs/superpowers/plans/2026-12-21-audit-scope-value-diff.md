# 审核页退回范围与新旧值对比 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 审核员在组内/数据审核表上自定行、整样、整相、整项的通过或退回；退回只打标实际范围；重提审时区分人手改的「改」和公式带着变的「算」，并显示旧值 → 新值。

**Architecture:** 范围展开、旧记录兼容、字段对比抽到 `js/audit-return-scope.js`（IIFE，Node 可 `require`）。`returns[]` 增加 `scope` 与退回时冻结的 `snapshot`。`test-audit-edit.html` 负责四档按钮、退回采集、重审对比条。`test-detect-edit.html` 只按记录里的试样行打标，相别红圈仅 `scope === 'phase'`。

**Tech Stack:** 现有静态 HTML/CSS/JS 原型；Node `assert` 测 helper；浏览器核审核页与试验检测页。

**Spec:** `docs/superpowers/specs/2026-12-21-audit-scope-value-diff-design.md`

## Global Constraints

- 点一行只动这一行。整相、整样必须点对应按钮。系统不再按「有相别则整相」自动扩面。
- 不做试验方法上的 `returnScope` 配置。
- 组内审核、数据审核共用 `test-audit-edit.html`。数据审核退回仍直接到试验检测。
- 退回原因仍必填；空原因不落库。`returns[]` 仍追加不覆盖。
- 旧演示继续可读：SC2026/0052、SC2026/0060 无相别单条；SC2026/0062 带 `phase` 且无 `scope` 的记录仍按整相展示。
- 新记录必须写 `scope`，不能再靠「有 phase 就整相」推断。
- 审核员不能代改检测值。本阶段不做完整审计事件流。
- 页面继续挂 `css/ui-baseline.css` 与 `js/ui-a11y.js`。
- 提交只含本任务相关文件（含本 plan/spec）。

## Review Focus

- 多样品表里对样品 A 的红相点「整相不通过」时，样品 B 的红相行不得被退回。
- 只有一个样品的试验项不出现整样按钮；没有相别列的试验项不出现整相按钮。
- 新记录 `scope: 'row'` 且行上带 `phase` 时，只打标该试样，同相其它行保持原状。
- 旧记录无 `scope`、行上 `phase` 为「红」时，仍把该相全部行列为退回（兼容 SC2026/0062）。
- 重审时计算值变了、但同一次对比里找不到任何主动改，该格标「异常」，不得标成「改」。

---

### Task 1: 范围与对比 helper + 单测

**Files:**
- Create: `js/audit-return-scope.js`
- Create: `tests/audit-return-scope/check.mjs`

**Interfaces:**
- Consumes: 无
- Produces: `global.AuditReturnScope`（Node 下 `module.exports` 同名对象）
  - `SCOPES = { ROW:'row', PHASE:'phase', SAMPLE:'sample', ITEM:'item' }`
  - `effectiveScope(rec) -> 'row'|'phase'|'sample'|'item'|''`  
    有 `rec.scope` 用它。无 `scope` 时：任一行 `phase` 非空 → `'phase'`；否则有 `rows` → `'row'`；否则 `''`。
  - `rowHit(rec, { specimen, phase }) -> boolean`  
    `effectiveScope` 为 `'phase'` 时：`phase` 与记录中该相相同即命中（旧记录兼容）。其余 scope：仅 `specimen` 落在 `rec.rows` 内命中。`rows` 为空则不命中。
  - `phaseRing(rec, phase) -> boolean`  
    仅 `effectiveScope(rec) === 'phase'` 且记录中存在该 `phase` 时为 true。
  - `expandRows(groupRows, { scope, specimen, sampleNo, phase }) -> rows`  
    `groupRows` 元素为 `{ specimen, sampleNo, phase }`。  
    `row`：只含该 `specimen`。  
    `phase`：同 `sampleNo` 且同 `phase` 的全部行。  
    `sample`：同 `sampleNo` 的全部行。  
    `item`：`groupRows` 全部。  
    返回 `{ specimen, phase }[]`，`phase` 原样带上，供展示；命中判定以 `scope` 为准。
  - `showSampleActions(groupRows) -> boolean`：不同 `sampleNo` 个数 > 1。
  - `showPhaseActions(columns) -> boolean`：`columns` 含 `'相别'`。
  - `classifyField({ key, kind, before, after, activeKeys }) -> { change:'none'|'active'|'passive'|'orphan', before, after }`  
    `kind` 为 `'measured'|'computed'|'conclusion'`。`before === after` → `'none'`。值变了且 `kind === 'measured'` → `'active'`。值变了且 `kind` 为 computed/conclusion、且 `activeKeys.length > 0` → `'passive'`。值变了且 computed/conclusion、且 `activeKeys` 为空 → `'orphan'`。
  - `buildChangeStrip(fields) -> { active, passive, conclusions, orphans }`  
    `fields` 为 `classifyField` 结果外加 `key`、`label`、`specimen`、`causedBy`（被动改的触发字段名数组）。`conclusions` 只收 `kind === 'conclusion'` 且 `change !== 'none'` 的项。

- [ ] **Step 1: 写失败单测** `tests/audit-return-scope/check.mjs`

用 Node `assert`，模块尚不存在时应失败。断言至少包括：

```js
assert.equal(S.effectiveScope({ rows: [{ specimen: 'A', phase: '红' }] }), 'phase');
assert.equal(S.effectiveScope({ scope: 'row', rows: [{ specimen: 'A', phase: '红' }] }), 'row');
assert.equal(S.rowHit({ scope: 'row', rows: [{ specimen: 'A-1', phase: '红' }] }, { specimen: 'A-2', phase: '红' }), false);
assert.equal(S.rowHit({ rows: [{ specimen: 'A-1', phase: '红' }] }, { specimen: 'A-2', phase: '红' }), true);
assert.equal(S.phaseRing({ scope: 'row', rows: [{ specimen: 'A-1', phase: '红' }] }, '红'), false);
assert.equal(S.phaseRing({ rows: [{ specimen: 'A-1', phase: '红' }] }, '红'), true);

const rows = [
  { specimen: 'A-1', sampleNo: 'SA', phase: '红' },
  { specimen: 'A-2', sampleNo: 'SA', phase: '红' },
  { specimen: 'B-1', sampleNo: 'SB', phase: '红' }
];
assert.deepEqual(S.expandRows(rows, { scope: 'phase', sampleNo: 'SA', phase: '红' }).map(r => r.specimen), ['A-1', 'A-2']);
assert.equal(S.showSampleActions(rows), true);
assert.equal(S.showSampleActions(rows.filter(r => r.sampleNo === 'SA')), false);
assert.equal(S.showPhaseActions(['试样编号', '相别', '结论']), true);
assert.equal(S.showPhaseActions(['试样编号', '结论']), false);

assert.equal(S.classifyField({ key: 'gauge', kind: 'measured', before: '270', after: '268', activeKeys: [] }).change, 'active');
assert.equal(S.classifyField({ key: 'strength', kind: 'computed', before: '86.2', after: '85.9', activeKeys: ['gauge'] }).change, 'passive');
assert.equal(S.classifyField({ key: 'strength', kind: 'computed', before: '86.2', after: '85.9', activeKeys: [] }).change, 'orphan');
assert.equal(S.classifyField({ key: 'gauge', kind: 'measured', before: '270', after: '270', activeKeys: [] }).change, 'none');
```

- [ ] **Step 2: 跑测确认失败**

Run: `node tests/audit-return-scope/check.mjs`  
Expected: FAIL（模块缺失或导出缺失）

- [ ] **Step 3: 实现 `js/audit-return-scope.js`**

IIFE。`typeof module !== 'undefined' && module.exports` 时导出，同时挂 `global.AuditReturnScope`。只实现 Interfaces 中的函数，不碰 DOM。

- [ ] **Step 4: 跑测确认通过**

Run: `node tests/audit-return-scope/check.mjs`  
Expected: PASS，exit 0

- [ ] **Step 5: Commit**

```bash
git add js/audit-return-scope.js tests/audit-return-scope/check.mjs
git commit -m "feat: add audit return scope and value-diff helpers"
```

---

### Task 2: returns[] 写入 scope 与 snapshot，打标改走 helper

**Files:**
- Modify: `js/return-store.js`
- Modify: `js/return-ui.js`
- Modify: `tests/audit-return-scope/check.mjs`

**Interfaces:**
- Consumes: Task 1 的 `AuditReturnScope.effectiveScope`、`rowHit`、`phaseRing`
- Produces:
  - `ReturnStore.STORAGE_KEY` 升为 `'lims-returns-v15'`
  - `normalize` 保留 `scope`（`'row'|'phase'|'sample'|'item'|''`）和 `snapshot`（数组，缺省 `null`）
  - `snapshot` 元素：`{ specimen, fields: { [fieldKey]: string } }`
  - `ReturnStore.rowAffected(code, opts)` 改为：对该 `item/sample` 的每条记录调用 `AuditReturnScope.rowHit(rec, opts)`，任一为 true 即命中
  - `ReturnStore.phaseRing(code, opts)`：`opts` 为 `{ item, sample, phase }`，任一记录 `phaseRing` 为 true 即 true
  - `ReturnUI.scopeLine`：按 `effectiveScope` 输出「范围 · 单行 …」「范围 · 整相 …」「范围 · 整样 …」「范围 · 整项 …」
  - `ReturnUI.openCollect` 把 `opts.scope`、`opts.snapshot` 传给 `push`
  - `ReturnUI.phaseChip(phase, ring)`：第二个参数改为是否画整相红圈，不再把「该行被退回」当成整相

- [ ] **Step 1: 扩展失败单测**

在 `check.mjs` 末尾增加（此时 store 行为尚未改，或 `rowAffected` 仍按「有 phase 就整相」）：

```js
// Node 下先设 global.window = global，并提供内存 localStorage，再 require audit-return-scope.js 与 return-store.js。
// 断言 ReturnStore.rowAffected 对 scope=row 不扩相。
```

具体断言：构造一条 `{ code:'SC2026/0410', item:'拉伸', sample:'电缆', scope:'row', rows:[{ specimen:'A-1', phase:'红' }] }` 写入 store 后，`rowAffected('SC2026/0410', { item:'拉伸', sample:'电缆', specimen:'A-2', phase:'红' }) === false`；旧记录无 scope、`phase:'红'` 时同一查询为 true。

- [ ] **Step 2: 跑测确认失败**

Run: `node tests/audit-return-scope/check.mjs`  
Expected: FAIL（`rowAffected` 仍扩相，或 `phaseRing` 未导出）

- [ ] **Step 3: 改 store 与 UI**

`STORAGE_KEY` 改为 `lims-returns-v15`。`normalize` 写入 `scope`、`snapshot`。`rowAffected` 委托 `rowHit`。新增并导出 `phaseRing`。`scopeLine` 按 scope 文案。`openCollect` 透传 `scope`、`snapshot`。`phaseChip` 的红圈只跟 `phaseRing` 结果。

种子数据保持现有 0052/0060/0062 条目不改字段；0062 继续无 `scope`，靠兼容规则整相。

- [ ] **Step 4: 跑测确认通过**

Run: `node tests/audit-return-scope/check.mjs`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add js/return-store.js js/return-ui.js tests/audit-return-scope/check.mjs
git commit -m "feat: persist return scope and stop auto-expanding phase"
```

---

### Task 3: 审核页四档按钮与退回采集

**Files:**
- Modify: `test-audit-edit.html`

**Interfaces:**
- Consumes: `AuditReturnScope.expandRows`、`showSampleActions`、`showPhaseActions`；`ReturnUI.openCollect`
- Produces: 审核页在 `code=SC2026/0410` 时渲染多样品、有相别、含计算值的表示意。其它现有 code 保持原表示意，但行上不通过改为只退该行。

演示表（仅 `SC2026/0410`，试验项标题「交联聚乙烯绝缘电缆—拉伸性能」）：

- 列：样品编号、试样编号、相别、断裂时标距长度 / mm、抗张强度 / N/mm²、抗张强度中值、结论、状态、操作
- 样品 `DLWZ041001`：红相试样 `041001-01`、`041001-02`；黄相 `041001-03`
- 样品 `DLWZ041002`：红相试样 `041002-01`、`041002-02`
- 标距为实测；抗张强度、中值为计算；结论按相给出
- 初始值：`041001-01` 标距 `270`、抗张强度 `86.2`、红相中值 `86.2`、红相结论 `合格`

按钮：

- 行操作列保留 ✓ / ✗，`title` 分别为「通过本行」「不通过本行」
- `showSampleActions` 为 true 时，样品编号格内放「整样通过」「整样不通过」
- `showPhaseActions` 为 true 时，相别格内放「整相通过」「整相不通过」
- 表底仍为该试验项「全部通过 / 全部不通过」；页底仍为整单

不通过：调用 `ReturnUI.openCollect`，`from` 为组内审核或数据审核，`to` 为试验检测，`item` 为试验项标题，`sample` 为样品名，`scope` 为对应档，`rows` 为 `expandRows` 结果，`snapshot` 为这些行退回前的字段值。原因必填。确认后这些行状态为「已退回」。通过不写 `returns[]`。

- [ ] **Step 1: 写页面断言清单（实现前页面应失败）**

在 `tests/audit-return-scope/check.mjs` 不测 DOM。本任务用浏览器核对，先记下失败预期：打开 `test-audit-edit.html?type=data&code=SC2026/0410` 时应看到两个样品编号、相别列、整样与整相按钮。当前页没有这些，视为未完成。

- [ ] **Step 2: 改 `test-audit-edit.html`**

引入 `js/audit-return-scope.js`。按上面的演示数据和按钮改 `renderGroups`。`setRowStatus` 不通过时走采集弹窗，不再只改本地状态。整样、整相、表底不通过同样走采集，并用 `expandRows` 生成 `rows` 与 `snapshot`。

样品编号、相别用 rowspan。按钮放在合并格内文字下方。无障碍名称用上面的 `title` 原文。

- [ ] **Step 3: 浏览器核对**

打开 `test-audit-edit.html?type=data&code=SC2026/0410`：

- 两个样品都有「整样通过 / 整样不通过」
- 每个相别有「整相通过 / 整相不通过」
- 对 `041001-01` 点行上不通过并填写原因后，仅该行「已退回」；`041001-02` 仍为待审
- 对样品 `DLWZ041001` 红相点整相不通过后，`041001-01` 与 `041001-02` 均为「已退回」；`041002-01` 不变

再打开现有 `test-audit-edit.html?type=group&code=SC2026/0052`：无相别列，无整相按钮；仅一个样品时无整样按钮。

- [ ] **Step 4: Commit**

```bash
git add test-audit-edit.html
git commit -m "feat: add sample and phase audit actions on review table"
```

---

### Task 4: 试验检测只打标实际退回行

**Files:**
- Modify: `test-detect-edit.html`
- Modify: `docs/feishu/Story202612-01-01-退回管理.md`

**Interfaces:**
- Consumes: `ReturnStore.rowAffected`、`ReturnStore.phaseRing`、`ReturnUI.phaseChip`
- Produces: 检测页行是否退回只看 `rowAffected`；相别红圈只看 `phaseRing`

- [ ] **Step 1: 改打标调用**

`test-detect-edit.html` 里相别列：`phaseChip(val, ReturnStore.phaseRing(...))`。行浅红底与「已退回」仍用 `rowAffected`。因 Task 2 已改 `rowAffected`，`scope: 'row'` 不会再扩相。

- [ ] **Step 2: 改批注与 Story**

`detect-phase-return` 批注改为：审核员点了整相不通过时，该相全部试样打退回，相别加红圈；只退其中一行时，同相其它行不打标。

`Story202612-01-01-退回管理.md` 中组内审核、数据审核两行，以及「粒度」「试验检测详情」里「有相别则整相」改为：退回范围以审核员当次选择为准（行 / 整相 / 整样 / 整项）；`scope` 为 `phase` 时该相全部试样退回。验收句同步改掉「有相别时整相打标」的自动扩面含义，改为「仅当该次退回范围为整相时整相打标」。SC2026/0062 演示仍保留为整相退回样例。

- [ ] **Step 3: 浏览器核对**

打开 `test-detect-edit.html` 对应 SC2026/0062：红相仍整相打标（旧记录兼容）。  
若 Task 3 已写入一条 `scope: 'row'` 的 0410 退回，打开该单试验检测：只有被退试样行打标，同相另一行不打标，相别无红圈。

- [ ] **Step 4: Commit**

```bash
git add test-detect-edit.html docs/feishu/Story202612-01-01-退回管理.md
git commit -m "fix: mark only the return scope chosen by the reviewer"
```

---

### Task 5: 重提审新旧值对比

**Files:**
- Modify: `test-audit-edit.html`
- Modify: `js/return-ui.js`（如需对比条样式）

**Interfaces:**
- Consumes: `AuditReturnScope.classifyField`、`buildChangeStrip`；退回记录上的 `snapshot`
- Produces: 审核页在存在「已退回后再次待审」的演示数据时，展示本轮变更条和格子上的「改 / 算 / 异常」

演示（`SC2026/0410`，数据审核，查询参数 `round=2`）：

- 上一轮退回范围：行 `041001-01`，原因「标距与原始记录不符」
- snapshot：标距 `270`，抗张强度 `86.2`，红相中值 `86.2`，红相结论 `合格`
- 当前值：标距 `268`，抗张强度 `85.9`，红相中值 `85.9`，红相结论 `不合格`
- 字段 kind：标距 `measured`；抗张强度与中值 `computed`；结论 `conclusion`
- 被动改的 `causedBy`：`['断裂时标距长度']`

展示：

- 页顶「本轮变更」：先列主动改「041001-01 · 断裂时标距长度 · 270 → 268」，再列被动改并写「因断裂时标距长度重算」，最后一行「红相结论 合格 → 不合格」
- 主动改格子：底色 `#fff7ed`，角标「改」，旧值删除线，新值加粗
- 被动改格子：底色 `#f0f9ff`，角标「算」，同样旧 → 新
- 悬停：主动改显示修改人、时间、原因（演示写检测员潘哲宁、退回后的修改时间、原因「按退回意见复核标距」）；被动改显示「因断裂时标距长度由 270 改为 268 重算」
- 另备一条仅计算值变化、无主动改的字段时，角标「异常」，文案「计算值已变，但未见对应实测改动」

无 `round=2` 时不展示对比，避免首次审核出现假变更。

- [ ] **Step 1: 扩展单测**

在 `check.mjs` 用 Task 1 的 `buildChangeStrip` 断言：上述四字段分类后，`active` 1 条、`passive` 2 条、`conclusions` 1 条且含「不合格」、`orphans` 为空。再断言无主动改时 computed 进入 `orphans`。

- [ ] **Step 2: 跑测确认失败或已通过**

Run: `node tests/audit-return-scope/check.mjs`  
若 Task 1 已覆盖分类，本步应已 PASS；若缺 `buildChangeStrip` 的结论归类则先 FAIL 再补 helper。

- [ ] **Step 3: 审核页渲染对比**

`round=2` 时读演示 snapshot 与当前值，给变更格加「改 / 算」，并在表上方插入本轮变更条。颜色与退回行浅红底 `#fff7f7` 区分开。

- [ ] **Step 4: 浏览器核对**

打开 `test-audit-edit.html?type=data&code=SC2026/0410&round=2`：

- 变更条含标距 270 → 268
- 抗张强度、中值标「算」，不标「改」
- 结论行写合格 → 不合格
- 去掉 `round=2` 后无变更条、无「改 / 算」角标

- [ ] **Step 5: Commit**

```bash
git add test-audit-edit.html js/return-ui.js js/audit-return-scope.js tests/audit-return-scope/check.mjs
git commit -m "feat: show active and passive value changes on re-review"
```

---

### Task 6: 回归与收尾

**Files:**
- Modify: 仅当核对发现问题

- [ ] **Step 1: 跑 helper 测试**

Run: `node tests/audit-return-scope/check.mjs`  
Expected: PASS

- [ ] **Step 2: 浏览器回归**

- `SC2026/0410` 四档按钮与单行不扩相
- `SC2026/0410&round=2` 改 / 算 / 结论
- `SC2026/0062` 试验检测仍整相（旧记录）
- `SC2026/0052` 无相别，单行退回不变
- 组内审核、数据审核两入口都能看到 0410 的整样、整相按钮

- [ ] **Step 3: 若有修复则提交**

```bash
git add -u
git commit -m "fix: audit return scope review follow-ups"
```

无修复则不空提交。
