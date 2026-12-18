# 实测显隐 + 密度公式入库 Implementation Plan

> **For agentic workers:** Implement task-by-task. Steps use checkbox syntax.

**Goal:** 实测参数可按本项下拉条件显隐/必填；密度两套公式入库并挂到计算参数引用。

**Architecture:** `visibility/when/required` 挂在 measure param；编辑器列「显示条件」；公式库 bump 并 merge 种子 F-003/F-008；conduit SEED_C 写 formulaRef + mapping；SEED_PACK_REV 升版重灌。

**Tech Stack:** Vanilla JS、localStorage 种子

**Spec:** `docs/superpowers/specs/2026-12-18-measure-param-visibility-design.md`

## Global Constraints
- 改公式库种子必须升 `STORAGE_KEY` 并兼容 legacy 迁移 merge
- 改试验种子必须升 `SEED_PACK_REV`，RESEED 含 measures/calcs
- 验证后 commit → rebase → push `main`（AGENTS.md）

## Review Focus
- 切换对比后隐藏项不再必填、已填值应清空
- F-003 已存在时迁移仍能补上 F-008 与 refs
- 公式(3)分母含 m_S,A，不得再写成仅 (m_S+K − m_K)

---

### Task 1: 测量参数 visibility 模型 + 编辑 UI
**Files:** Modify `js/test-item-measure.js`
- [ ] P1/normalize 补默认 visibility=always
- [ ] 表头加「显示条件」列；弹层编辑 when
- [ ] 导出 `isParamVisible(p, getVal)` / `normalizeVisibility(p)`

### Task 2: 密度种子显隐 + 计算引用 + REV
**Files:** `js/conduit-pvc-c-seeds.js`, `js/test-item-persist.js`
- [ ] 三质量参数 when；公式(3)修正；formulaRef 挂 F-003/F-008
- [ ] SEED_PACK_REV → 16

### Task 3: 公式库 F-003 校准 + F-008 + refs merge
**Files:** `js/formula-library-store.js`
- [ ] STORAGE_KEY → v9；load 时 merge 缺失公式并刷新 F-003/F-008
- [ ] 种子 refs：直管/带承口 × 两套计算参数

### Task 4: 验证 push
- [ ] node 校验显隐与 formulaRef；commit push main
