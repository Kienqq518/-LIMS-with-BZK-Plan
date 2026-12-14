# 变更申请原子化 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 一张变更申请只对应一种变动；同一委托可有多张待审申请；审批名单仍一行一个委托编号，详情集中展示该委托全部待审变更。

**Architecture:** `js/change-inflight.js` 从「一委托一条记录」改成「一申请一条记录」。申请页按四种动作各提交一张；审批页按委托编号聚合，详情列出该委托全部 pending 申请并逐张处理。

**Tech Stack:** 现有 HTML/CSS/JS 原型 + localStorage 种子。

**Spec:** `docs/superpowers/specs/2026-12-14-change-apply-atomic-design.md`

## Global Constraints

- 无在途单号；审批识别键是委托编号。
- 改种子必须升 `STORAGE_KEY` 版本。
- 新页面继续挂 `css/ui-baseline.css` + `js/ui-a11y.js`。
- 只改本任务相关文件；不提交公式库/流程图未提交改动。

## Review Focus

- 浏览器里若还留着 `lims_change_inflight_v2`，页面必须读 v3 种子，SC2026/0068 仍能看到两笔待审。
- 同一委托两笔待审时，变更审批名单仍只有一行 SC2026/0068。
- 「变更申请」在有待审时仍可点进编辑页并再提交另一种变动。
- 审批详情只处理勾选行；未勾选的待审申请继续留在本页。
- 删除到只剩一件样品时提交被拦截。

---

### Task 1: Store

**Files:** Modify `js/change-inflight.js`

- [ ] 升 `STORAGE_KEY` 为 `lims_change_inflight_v3`，种子改为申请单列表。
- [ ] 提供 `pendingApps(code)`、`pendingCount(code)`、`submit(code, payload)`、`resolveIds(ids, status)`。
- [ ] `pendingList()` 仍按委托编号去重，`applyTime` 取该委托最新待审时间。

### Task 2: Apply list + edit

**Files:** Modify `change-apply.html`、`change-apply-edit.html`

- [ ] 有待审时「变更申请」仍可点，「在途」只作标记。
- [ ] 编辑页每次动作只提交一种变动；冲突时提示原因。
- [ ] 只读详情仍无申请按钮，但能看到待审批记录。

### Task 3: Approve list + detail

**Files:** Modify `change-approve.html`、`change-approve-edit.html`

- [ ] 名单按委托编号一行；SC2026/0068 有两笔待审也只出一行。
- [ ] 详情列出该委托全部待审申请；通过/不通过只处理勾选行。

### Task 4: Annotations + Feishu

**Files:** Modify change page annotations、`change-record-detail.html`；飞书 Story 与主文档结论 8、验收要点。

- [ ] 去掉「只允许一张在途 / 入口置灰 / 在途单号」。
- [ ] 验收改为：多张互不冲突申请可并存；审批名单不拆行。

### Task 5: Verify + ship

- [ ] 浏览器走申请名单、再提交、审批名单一行、详情两笔、部分审批后名单仍在。
- [ ] 只提交本任务文件，rebase `origin/main` 后 push。
