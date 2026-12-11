# 公式库（Formula Library）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 落地独立「公式库」管理页、真实 AI 多模态转译接口（Vercel Serverless + 前端可配 Key + 演示降级），并将试验项抽屉 3 处公式入口全量替换为「从公式库选用 + 符号映射」。

**Architecture:** 两层解耦——`js/formula-library-store.js`（localStorage 种子）管理标准公式资产与版本/引用；`api/formula-translate.js` + `js/formula-ai.js` 提供多模态 AI 转译；`formula-library.html` / `formula-library-edit.html` 承载库管理与四步入库；`js/formula-picker.js` 封装抽屉内「选公式 / 弹窗新建 / 符号映射」全链路，供 `test-item-measure.js`、`test-item-nominal.js`、`test-item-params.js` 三处复用。

**Tech Stack:** 原生 HTML / CSS / Vanilla JS（ES5/ES6）、Tailwind CSS CDN、FontAwesome 4.7、Vercel Serverless Function（Node.js `api/formula-translate.js`）、`localStorage`。

**Spec:** `docs/superpowers/specs/2026-12-10-formula-library-design.md`

## Global Constraints

- 新页面必须引入 `css/ui-baseline.css` + `js/ui-a11y.js`（`AGENTS.md`）。
- localStorage 种子使用带版本号的 `STORAGE_KEY = 'lims_formula_library_v1'`（`AGENTS.md`）。
- 菜单位置：`index.html` 中 `检测管理` 分组第一个子菜单，放在 `大类管理` 上面（H1）。
- 接入范围：计算参数「算术表达式型」、公式型标称值、判定规则 THEN「公式计算」三处；计算参数「汇总统计型」不动（H2）。
- 已被引用的公式既不可删除、也不可停用（H4）。
- 改表达式/增删符号按是否被引用分流：已引用 3 选 1、未引用 2 选 1（H3）。

## Review Focus

- 上传大图（>2MB）导致 Serverless 请求体超限：前端压缩/缩放到合理尺寸再转 base64 发送。
- AI 返回非纯 JSON（带 markdown 代码块包裹）：服务端与前端均做安全 JSON 提取，失败时给出可读错误并允许重试或切演示模式。
- 公式编辑页「引用方一同更改」引入新符号后，引用侧若未自动匹配成功，必须标为「待补映射」而不是静默丢失。
- 抽屉内弹窗嵌套层级（`U.modalShell` 第 5 参数 layer）：选公式/新建/映射弹窗需正确叠加与关闭，不破坏外层参数编辑弹窗。
- 未配置任何 AI Key 时，转译按钮仍可顺畅走完演示流程并明确提示当前为「演示模式」。

---

### Task 1: 真实 AI 转译接口与前端适配器

**Files:**
- Create: `api/formula-translate.js`
- Create: `js/formula-ai.js`

**Interfaces:**
- Produces:
  - `POST /api/formula-translate` → `{ ok, source: 'server'|'fallback', data?: { normalExpr, humanExpr, symbols, uncertain, uncertainNote }, error? }`
  - `window.FormulaAI.getConfig()` / `saveConfig(cfg)` / `translate(payload)` / `openConfigModal(onSaved)`

- [ ] **Step 1: 实现 `api/formula-translate.js`**
  - 读取 `FORMULA_AI_API_KEY || OPENAI_API_KEY || DASHSCOPE_API_KEY`、`FORMULA_AI_BASE_URL`（默认 `https://api.openai.com/v1`）、`FORMULA_AI_MODEL`（默认 `gpt-4o-mini`）。
  - 无 Key 时返回 `200 { ok: false, fallback: true, message: '服务端未配置 AI Key' }`。
  - 有 Key 时构造 system prompt（要求输出 `{ normalExpr, humanExpr, symbols, uncertain, uncertainNote }`，规范公式变量格式 `{参数名称|符号}`），支持 `imageDataUrl`（多模态 `image_url`）或 `text`，调用 `/chat/completions` 并解析 JSON 返回。
- [ ] **Step 2: 实现 `js/formula-ai.js`**
  - 优先读本地 `localStorage['lims_formula_ai_cfg_v1']`（用户填了 Key 则前端直连 OpenAI 兼容接口）；否则请求 `/api/formula-translate`；若返回 `fallback` 或网络不可达则降级为内置规则/示例转译（支持识别常见电缆公式关键词或按输入文本自动拆符号）。
  - 提供「AI 模型设置」弹窗 UI，支持填写 Base URL、Model、API Key（含常见服务商快捷预设：OpenAI / 通义千问 DashScope / DeepSeek / 自定义）。

---

### Task 2: 公式库数据层与版本/引用引擎

**Files:**
- Create: `js/formula-library-store.js`

**Interfaces:**
- Produces: `window.FormulaStore`
  - `list(filter)` / `get(id)` / `findDuplicate(standardNo, clause, excludeId)`
  - `create(payload)` / `updateMeta(id, meta)` / `updateFormula(id, versionData, strategy)`
    - `strategy`: `'keep_refs_new_ver' | 'sync_refs_new_ver' | 'sync_refs_overwrite' | 'new_ver' | 'overwrite'`
  - `setStatus(id, status)` / `remove(id)`（被引用时返回 `{ ok: false, reason }` 阻断）
  - `listRefs(formulaId)` / `upsertRef(ref)` / `removeRef(refKey)` / `getRef(refKey)`
  - `isSymbolsConfirmed(versionObj)`

- [ ] **Step 1: 编写 `js/formula-library-store.js` 与 4 条种子公式**
  - 预置 `F-001`（绝缘偏心率，已启用，含 1 条默认引用）、`F-002`（导体 20℃ 直流电阻换算，已启用）、`F-003`（浸渍法密度测定，已启用，含下标/条件变量）、`F-004`（铜带搭盖率，草稿，符号未确认完）。
  - 实现 H3（5 种更新策略）与 H4（被引用禁止删除和停用）的完整状态机。

---

### Task 3: 公式库列表页、四步入库/编辑页与侧边栏菜单

**Files:**
- Modify: `index.html`（检测管理分组第一个子菜单插入 `公式库`）
- Create: `formula-library.html`
- Create: `formula-library-edit.html`

- [ ] **Step 1: 更新 `index.html` 导航菜单**
  - 在 `检测管理` 的 `.submenu` 顶部、`category-mgmt.html` 之前加入 `<a href="formula-library.html" target="mainFrame" ...>公式库</a>`。
- [ ] **Step 2: 实现 `formula-library.html`**
  - 引入 `css/ui-baseline.css` + `js/ui-a11y.js` + `js/formula-library-store.js` + `js/formula-ai.js`。
  - 列表展示：名称、公式库键、标准号/条款、版本、规范公式预览、符号确认进度、引用数（可点开引用清单弹窗）、状态、操作（查看/编辑/停用/启用/删除，被引用时停用与删除置灰并提示原因）。
  - 顶部提供「AI 转译设置」按钮与「+ 新建公式」按钮。
- [ ] **Step 3: 实现 `formula-library-edit.html`**
  - 四步向导：① 录入（支持上传/拖拽/粘贴公式截图 + 文本输入 + 标准号/条款查重提醒）→ ② AI 转译核对（原图/原文与规范公式/人可读公式并排展示、支持重新转译与存疑标记）→ ③ 符号清单（自动拆解、可增删改种类/含义/单位/常量值/绑定层级、逐行确认）→ ④ 上架/保存（新建可存草稿或直接上架；编辑改表达式/符号时按 H3 弹出 3 选 1 或 2 选 1 影响确认弹窗）。

---

### Task 4: 试验项抽屉 3 处公式入口全量改造

**Files:**
- Create: `js/formula-picker.js`
- Modify: `sample-data-detail.html`
- Modify: `js/test-item-measure.js`
- Modify: `js/test-item-nominal.js`
- Modify: `js/test-item-params.js`

- [ ] **Step 1: 实现 `js/formula-picker.js`**
  - 暴露 `window.FormulaPicker.open(opts, onDone)`：
    - 第 1 屏「选择公式」：搜索、展示已上架公式（草稿/停用置灰不可选）、右上角「+ 新建公式并入库」（弹窗内完成精简四步入库并自动选中）。
    - 第 2 屏「符号映射」：展示公式与版本、列出全部符号、按符号/名称自动预匹配、参数下拉支持「试验项 → 参数」两级联动、按符号种类自动推导绑定层级、数组符号实时校验测量次数一致（V14）、未映完阻断保存。
    - 保存时同步写入 `FormulaStore.upsertRef(...)` 并回调返回 `{ formulaId, version, formulaName, normalExpr, humanExpr, binding, mapping, displayText }`。
- [ ] **Step 2: 改造 3 处调用点**
  - `js/test-item-measure.js`：计算参数「算术表达式型」保留计算类型单选（「汇总统计型」不动），算术表达式区改为展示已选公式摘要与映射状态 + 「选择/更换公式」与「编辑映射」按钮。
  - `js/test-item-nominal.js`：标称值类型=「公式」时，点击编辑直接唤起 `FormulaPicker.open(...)`。
  - `js/test-item-params.js`：控制参数条件映射 THEN 侧「公式计算」点击编辑唤起 `FormulaPicker.open(...)`。
  - `sample-data-detail.html`：在 `test-item-drawer.js` 之后、`test-item-params.js` 之前引入 `formula-library-store.js`、`formula-ai.js`、`formula-picker.js`。

---

### Task 5: 本地验证、提交与推送上线

- [ ] **Step 1: 语法检查与本地静态服务走查**
  - 用 `node --check` 校验所有新增/修改的 JS 文件语法无误。
- [ ] **Step 2: 提交、变基并推送 `origin/main`**
  - 按 `AGENTS.md` 约定直接提交推送触发 Vercel 构建。
