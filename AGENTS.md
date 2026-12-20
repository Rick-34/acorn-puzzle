# AGENTS.md — 橡果謎題（木質系列）協作規則

本檔是 **所有 AI 代理（Claude、Codex，以及之後加入的 Gemini）與人工協作者共用的專案規則**。
開始任何工作前先讀完本檔。

> 範圍說明：本檔只定義「這個專案」的協作方式。各 AI 自己的呼叫與回應程序，由各 AI 自行撰寫並維護在
> Rick 的 `_ai-protocols`，不寫在這裡，也不由其他 AI 代寫。

## 1. 專案概要

手機友善的區塊邏輯謎題 PWA：N×N（5–9）盤面分成 N 個區塊，每列、每行、每個區塊各放一顆橡果，任兩顆不能相鄰（含斜角）。出題保證唯一解；關卡制（固定題目）與自選大小（隨機新題），每盤 3 次機會，進度自動儲存，可加入主畫面並離線遊玩。

- 線上版：https://rick-34.github.io/acorn-puzzle/（GitHub Pages，從 `main` 分支自動部署）
- 擁有者與唯一合併者：Rick（GitHub `Rick-34`）

## 2. 不可違反的原則

1. **單一檔案、不需建置**：遊戲本體是 `index.html`，直接用瀏覽器開啟即可執行。不得引入框架、打包工具或建置步驟。
2. **不新增外部腳本**：除了 Google Fonts 字型以外，不得新增任何 CDN 或第三方網站的腳本、樣式、追蹤碼。
3. **原創內容**：美術、角色、音效、文字都必須原創。不得使用他人作品的角色、商標、圖片或受版權保護的素材。
4. **不放敏感資料**：不得提交密碼、金鑰、token、個人資料或任何公司內部資訊。commit 信箱一律使用 GitHub noreply 信箱。
5. **跨裝置可玩**：桌機、iPad（直向與橫向）都必須能完整操作。
6. **樣式**：全部為手寫 CSS（不使用 Tailwind 或其他框架），顏色集中在 `:root` 的 CSS 變數；維持木質系列風格（胡桃木框、楓木底、森林綠點綴）。
7. **離線快取（PWA）**：修改 `sw.js` 快取清單中的檔案（圖示、manifest 等）時，要遞增 `sw.js` 的 `CACHE` 版本號，否則已安裝的玩家會一直拿到舊檔。
8. **關卡相容**：不得改變關卡產生題目的任何環節（`mulberry32`、`randomPlacement`、`growRegions`、`solve`、`generatePuzzle`、`LEVEL_SIZES`、`levelSeed`），否則玩家已過的關卡會變成不同題目、進度失真。`tests/game-checks.mjs` 會檢查固定關卡的題目指紋。
9. **唯一解**：任何出題改動都必須維持「每一盤恰好一組解」，因為「放錯扣愛心」是以唯一解判定。

## 3. 工作流程

1. **任務來源**：以 GitHub Issue 為準（標籤 `ai-task`）。沒有 Issue 的改動不要做；發現新問題時開 Issue 提出，不要順手修改。
2. **認領**：開工前在 Issue 留言「認領：Claude」或「認領：Codex」，並加上對應標籤 `agent:claude`／`agent:codex`。已被認領的 Issue 不要重複開工。
3. **分支**：一律從最新的 `main` 開分支，命名為 `ai/<代理>/<Issue編號>-<簡短英文描述>`，例如 `ai/codex/12-ipad-layout`。**禁止直接推送到 `main`**，也不要 force push 別人的分支。
4. **改動範圍**：一個 PR 只處理一個 Issue。改動盡量小，不夾帶格式化、重新命名或無關重構。
5. **commit 訊息**：第一行用中文簡述改動；結尾加一行 `AI-Agent: claude` 或 `AI-Agent: codex`。
6. **自我驗證**：提交 PR 前必須執行 `npm test`（冒煙測試）並全部 PASS。PR 描述依模板填寫驗證證據，區分 VERIFIED／WARNING／UNKNOWN，不要把推測寫成 VERIFIED。
7. **開 PR**：使用 PR 模板，加上 `agent:<代理>` 標籤，並在描述寫 `Closes #<Issue編號>`。

## 4. 交叉審查

每個 PR 都必須由 **另一個** AI 審查，不能自己審自己。

| PR 提交者 | 審查者 | 觸發方式 |
|---|---|---|
| Claude | Codex | 在 PR 留言 `@codex review` |
| Codex | Claude | Rick 請 Claude 審查該 PR，Claude 以 PR 留言回覆 |

審查規則：

- 依 PR 模板底部的審查清單逐項檢查，結論寫 APPROVE 或 REQUEST CHANGES。
- 必須修正才能合併的問題標為 **BLOCKER**，其餘列為建議。
- 審查者不直接修改對方的分支，以留言提出修改建議。
- 兩個 AI 意見不同時，不要為了看起來一致而妥協；把雙方論點都寫清楚，加上 `needs-human` 標籤交給 Rick 決定。

## 5. 合併

- **只有 Rick 可以合併到 `main`**。AI 代理不得合併 PR，也不得修改分支保護或儲存庫設定。
- 合併條件：CI（`smoke`）通過，且另一個 AI 的審查沒有未解決的 BLOCKER。
- 兩個 PR 改到同一段程式時，後合併的一方要先 rebase 到最新的 `main`，再重新跑一次 `npm test`。

## 6. 測試

```bash
npm ci                                     # 第一次需要（依 package-lock.json 安裝）
npx playwright install --with-deps chromium
npm test                                   # 冒煙測試：桌機／iPad／手機四種尺寸
```

- `tests/smoke.mjs`：共用檢查。頁面在各尺寸下沒有 JavaScript 錯誤、有標題，並輸出截圖到 `test-results/`。
- 修正 bug 時，請盡量把該 bug 的檢查補進 `tests/game-checks.mjs`，避免同樣的問題再發生。

## 7. 標籤

| 標籤 | 用途 |
|---|---|
| `ai-task` | 可以給 AI 做的任務 |
| `agent:claude`／`agent:codex`／`agent:gemini` | 誰認領或提交 |
| `needs-review` | 等待另一個 AI 審查 |
| `needs-human` | AI 之間有分歧或需要 Rick 決定 |
