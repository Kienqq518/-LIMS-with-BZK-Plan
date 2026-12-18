# 委托详情 · 系统操作日志 & 样品台账弹窗改版 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Story:** Story202612-03-01 · 委托详情操作日志与样品台账弹窗改版

**Goal:** 把委托详情「系统操作日志」「台账信息」两个弹窗改成方案 C：日志用结构化表，台账用样品 Chip/Tag 时间轴，两边按当前筛选范围一键导出 CSV。

**Architecture:** 纯逻辑（筛选、结果文案、Chip 过滤、CSV）抽到 `js/entrust-detail-modals.js`（IIFE + `global.EntrustDetailModals`，Node 可 `import` 测）。`entrust-detail.html` 只负责弹窗 DOM、样式、mock 结构化数据与绑定。`rebaseDemoDates` 改为平移结构化字段里的时间与说明文本。

**Tech Stack:** 现有静态 HTML/CSS/JS 原型；Node 断言测 helper；浏览器手测弹窗。

**Spec:** `docs/superpowers/specs/2026-12-18-entrust-detail-syslog-ledger-modals-design.md`

## Global Constraints

- 只读弹窗；入口仍是「查看更多」；遮罩 / × 关闭不变。
- 台账与日志互不替代；台账保留「在样品台账中打开」。
- 结果：审核/审批类 → `通过` / `驳回`；其余 → `已执行`。
- 导出：未筛=当前视图全量；有筛或 Chip 选中单样品=按当前范围；原型 CSV。
- 弹窗台账只展示已发生记录（不铺未发生灰节点）。
- 新逻辑挂 `js/ui-a11y.js` 已有基线即可；不新增无关页面。
- 提交/push 只含本任务相关文件（含本 plan/spec）；勿带上无关 excalidraw / feishu 草稿。

## Review Focus

- 关键字筛掉全部行时显示空态，导出不得生成「假成功」空文件无提示（应仍可下空表或先 toast「无数据可导出」——定：**无行时 toast，不下载**）。
- Chip「全部」与单样品切换后，导出文件名：全部含委托号；单样品额外含样品号。
- `rebaseDemoDates` 后时间轴/表格日期与委托受理日对齐，且结构化字段未丢。
- 驳回行红色、通过绿色、已执行灰色，色盲外仍有文字「通过/驳回/已执行」。
- 同委托两件样品 Tag 色不同且切换 Chip 后只剩该样品行。

---

### Task 1: Helper 模块 + 单测

**Files:**
- Create: `js/entrust-detail-modals.js`
- Create: `tests/entrust-detail-modals/check.mjs`

**Interfaces:**
- Consumes: 无
- Produces: `global.EntrustDetailModals`（Node 下 `export` 同名对象）含：
  - `RESULT = { PASS:'通过', REJECT:'驳回', DONE:'已执行' }`
  - `filterSysLogs(logs, { start, end, keyword }) -> logs`  
    日期按 `YYYY-MM-DD` 闭区间比 `log.time` 前 10 位；keyword 对 `operator|module|action` 大小写不敏感包含；空条件不过滤。
  - `filterLedgerLogs(logs, { start, end, keyword, sampleNo }) -> logs`  
    同上 + `sampleNo` 非空时 `log.sampleNo === sampleNo`；keyword 对 `sampleNo|sampleName|action|operator|place|detail`。
  - `sortByTimeDesc(logs) -> logs`（拷贝后按 `time` 降序）
  - `sampleTagColor(sampleNo, paletteIndex) -> { bg, fg }`（固定 6 色轮转，同号同色）
  - `buildCsv(headers: string[], rows: string[][]) -> string`（UTF-8 BOM + CRLF；单元格含逗号/引号时按 RFC4180 转义）
  - `csvFilename({ kind:'syslog'|'ledger', code, sampleNo?, exportedAt }) -> string`  
    例：`委托SC2026_0073-系统操作日志-20261218-100600.csv`；有 `sampleNo` 时插入样品号段。
  - `shouldExport(rows) -> boolean`（`rows.length > 0`）

- [ ] **Step 1: 写失败单测** `tests/entrust-detail-modals/check.mjs`

用 Node 原生 `assert`：覆盖 `filterSysLogs` 时间窗与 keyword；`filterLedgerLogs` 的 `sampleNo`；`buildCsv` 转义；`csvFilename` 有/无样品号；`shouldExport([])===false`；`sampleTagColor` 同号同色。此时模块不存在 → 跑测失败。

- [ ] **Step 2: 跑测确认失败**

Run: `node tests/entrust-detail-modals/check.mjs`  
Expected: FAIL（模块缺失或导出缺失）

- [ ] **Step 3: 实现 `js/entrust-detail-modals.js`**

IIFE：检测 `typeof module !== 'undefined' && module.exports` 时 `module.exports = api`，同时 `global.EntrustDetailModals = api`（或 `window`）。实现上列函数，无 DOM。

- [ ] **Step 4: 跑测确认通过**

Run: `node tests/entrust-detail-modals/check.mjs`  
Expected: PASS（进程 exit 0）

- [ ] **Step 5: Commit**

```bash
git add js/entrust-detail-modals.js tests/entrust-detail-modals/check.mjs
git commit -m "$(cat <<'EOF'
feat: add entrust detail modal filter/CSV helpers

EOF
)"
```

---

### Task 2: 系统操作日志弹窗（表）

**Files:**
- Modify: `entrust-detail.html`（`#sysLogModal` 区块、相关 CSS、`sysLogs` mock、`renderTimeline` 拆分、script 引入）

**Interfaces:**
- Consumes: `EntrustDetailModals.filterSysLogs`, `sortByTimeDesc`, `RESULT`, `buildCsv`, `csvFilename`, `shouldExport`
- Produces: `renderSysLogTable(logs)`；筛选控件 id：`sysLogStart` `sysLogEnd` `sysLogKeyword`；导出按钮 `sysLogExport`；表体 `#sysLogBody`

**Mock 形状（替换原 `{time,text}`）：**

```js
{ time, operator, module, action, result } // result ∈ 通过|驳回|已执行
```

种子至少 5 条，含 1 条 `通过`、1 条 `已执行`；若有驳回示例加 1 条 `驳回`。`rebaseDemoDates` 只改 `time`（及若 `action` 内含日期则 `shiftBy`）。

- [ ] **Step 1: 改 `#sysLogModal` 结构**

时间/关键字绑定 id；右侧「导出」按钮；内容区改为 `table.data-table`，列：时间 | 操作人 | 模块/节点 | 动作 | 结果。结果用文字 + class（`log-result-pass|reject|done`）。

- [ ] **Step 2: 实现渲染与筛选绑定**

`openSysLogModal` / 筛选 change·input 时：`filterSysLogs` → `sortByTimeDesc` → 填表；0 行空态文案「无匹配的操作日志」。删除对 syslog 走旧 `renderTimeline` 的路径。

- [ ] **Step 3: 导出**

点导出：当前筛选结果映射为行；`shouldExport` 为假则 `alert`/`toast`「无数据可导出」且不下载；否则 BOM CSV，`download` filename 用 `csvFilename({ kind:'syslog', code: PAGE_CODE, exportedAt })`。

- [ ] **Step 4: 手测**

打开委托详情 → 查看更多 → 系统操作日志：见表；关键字「审核」只留审核行；清空后全量；导出能下文件。

- [ ] **Step 5: Commit**

```bash
git add entrust-detail.html
git commit -m "$(cat <<'EOF'
feat: render entrust system log as filterable table with CSV export

EOF
)"
```

---

### Task 3: 样品台账弹窗（轴 + Chip/Tag）

**Files:**
- Modify: `entrust-detail.html`（`#ledgerModal`、CSS Tag/Chip、`ledgerLogs` mock、渲染函数）

**Interfaces:**
- Consumes: `EntrustDetailModals.filterLedgerLogs`, `sortByTimeDesc`, `sampleTagColor`, `buildCsv`, `csvFilename`, `shouldExport`
- Produces: `renderLedgerTimeline(logs)`；Chip 容器 `#ledgerSampleChips`；筛选 id：`ledgerStart` `ledgerEnd` `ledgerKeyword`；状态 `ledgerSampleNo`（`''`=全部）；导出 `ledgerExport`

**Mock 形状：**

```js
{ time, sampleNo, sampleName, action, operator, place, detail }
```

至少覆盖本单 **两件** 样品（用 `PAGE_CODE`/`sampleNoOf` 生成真实编号，或固定与默认委托两件样品一致的编号）。`detail` 可长（收样摘要）；UI 默认一行省略，点「展开」看全文。

- [ ] **Step 1: 改 `#ledgerModal` 结构**

Chip 行（全部 + 各样品）；时间/关键字；导出；保留「在样品台账中打开」。时间轴容器仍 `#ledgerTimeline`。

- [ ] **Step 2: Chip + 轴渲染**

从当前 `ledgerLogs` 去重样品生成 Chip（缺 name 时用编号）。选中 Chip 写 `ledgerSampleNo` 再 `filterLedgerLogs` → 降序 → 每条 `timeline-item`：时间、Tag（色来自 `sampleTagColor`）、动作、办理人 · 地点、可展开 `detail`。只渲染已发生 mock（不造灰节点）。

- [ ] **Step 3: 导出**

范围=当前 Chip + 筛选；无行 toast 不下载；有行则 CSV 列：时间,样品编号,样品名称,动作,办理人,地点,说明；filename 带 `sampleNo`（若非全部）。

- [ ] **Step 4: 手测**

全单轴上两色 Tag 可辨；切单样品只剩该样品；展开长 detail；导出文件名含样品号。

- [ ] **Step 5: Commit**

```bash
git add entrust-detail.html
git commit -m "$(cat <<'EOF'
feat: entrust sample ledger modal with chips, tags, and CSV export

EOF
)"
```

---

### Task 4: 日期平移、脚本引入、批注

**Files:**
- Modify: `entrust-detail.html`（`rebaseDemoDates`、`<script src="js/entrust-detail-modals.js">`、`detail-syslog` / `detail-ledger` 批注文案）

**Interfaces:**
- Consumes: Task 1–3 的数据结构
- Produces: 批注与 UI 一致；demo 日期仍可 rebase

- [ ] **Step 1: 在弹窗逻辑前引入** `js/entrust-detail-modals.js`

- [ ] **Step 2: 修 `rebaseDemoDates`**

对 `ledgerLogs`/`sysLogs` 用 `time` 取最早；`shiftBy` 写回 `time`；对 ledger 的 `detail`、syslog 的 `action` 若含日期则同样 `shiftBy`（不再依赖已删除的 `text`）。

- [ ] **Step 3: 更新批注**

`detail-syslog`：表列 + 结果规则 + 筛选已接 + 按筛选导出 CSV。  
`detail-ledger`：Chip/Tag、只已发生、筛选已接、按 Chip+筛选导出 CSV。  
selector 仍可用 `#sysLogBody` / `#ledgerTimeline`（或随 DOM 调整并同步 selector）。

- [ ] **Step 4: 回归** `node tests/entrust-detail-modals/check.mjs` + 浏览器开两弹窗各走一遍筛选/Chip/导出/关闭。

- [ ] **Step 5: Commit**

```bash
git add entrust-detail.html docs/superpowers/specs/2026-12-18-entrust-detail-syslog-ledger-modals-design.md docs/superpowers/plans/2026-12-18-entrust-detail-syslog-ledger-modals.md
git commit -m "$(cat <<'EOF'
docs: sync entrust log/ledger modal annotations with design

EOF
)"
```

---

### Task 5: Verify + ship

- [ ] **Step 1:** 确认 `git status` 无无关 excalidraw/feishu 脏文件被误加。
- [ ] **Step 2:** `git fetch` 后 rebase `origin/main`，`git push origin HEAD:main`（按 AGENTS.md）。
