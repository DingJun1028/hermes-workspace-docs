# Langfuse x ESGGO / OA-Team 30 實戰指南

> 目標：把 Langfuse 可觀測性正式放入 ESGGO 平台與 Hermes 萬能蜂群 workflows。
>
> - 適用：Hermes Agent + OpenCode + hermes-workspace + FTG Tours + Learning Center
> - 語言：繁體中文
> - 規範：5T 協議、可追溯、可部署、可觀測、可回溯

---

## 1. 為什麼要用 Langfuse

| 問題                            | Langfuse 解法                       |
| ------------------------------- | ----------------------------------- |
| Agent 行為看不到                | 每筆 LLM call 自动生成 Trace / Span |
| 延遲、成本黑盒                  | Prompt + Model + Token 用量一體化   |
| Cron / Webhook 失敗難追蹤       | 非同步任務也能歸檔到 session        |
| Hermes + OpenCode 多模型切換    | 以 project/session 分組可比對       |
| 需要在 HIPAA / EU / JP 合規環境 | 自托管 or 對應 region endpoint      |

---

## 2. 快速開始（最小可行）

### 2.1 Create keys

- 建立 Langfuse account or self-host。
- 專案設定建立 API credentials：
  - `LANGFUSE_PUBLIC_KEY`
  - `LANGFUSE_SECRET_KEY`
  - `LANGFUSE_BASE_URL`

### 2.2 Hermes / hermes-workspace 接入

於 `C:\Users\dingj\hermes-workspace\.env` 加入：

```env
LANGFUSE_PUBLIC_KEY=pk-lf-...
LANGFUSE_SECRET_KEY=sk-lf-...
LANGFUSE_BASE_URL=https://cloud.langfuse.com
```

於 `server-entry.js` or `scripts/langfuse-wrapper.sh` 初始化 SDK wrapper。

### 2.3 最小驗證

跑一條 Hermes cron 或 OpenCode session，確認：

- Langfuse dashboard 收到 trace
- 看見 prompt / completion / model / latency / tokens

---

## 3. 部署選型

| 方案                         | 適合場景               | 注意                          |
| ---------------------------- | ---------------------- | ----------------------------- |
| Langfuse Cloud (EU)          | ESGGO 官方 SaaS 整合   | 免費額度適合 PoC              |
| Langfuse Cloud (US/JP/HIPAA) | 法規需求               | 依 region 選擇                |
| Self-host (Docker)           | VPS：161.118.252.147   | 需 1-2 CPU / 1GB+ RAM         |
| Self-host (QNAP / NAS)       | 24/7 內部觀察 + 不上雲 | 與 HERMES-QNAP-SKILLBOOK 整合 |

---

## 4. 與 ESGGO 自動化藍圖整合

| 藍圖             | Langfuse 用法                               |
| ---------------- | ------------------------------------------- |
| B1 每晚待辦分類  | 追蹤 cron agent latency、成功率、token cost |
| B2 自動 PR 審查  | 每次 webhook -> 1 trace，記錄 review 品質   |
| B4 依賴安全審計  | 每次 audit 上傳 observation score           |
| B7 可用性監控    | 每次 uptime check 可記錄成 observation      |
| B16 每週安全審計 | 批次 task 寫入 dataset，長期趨勢            |

---

## 5. Dashboard 檢視建議

在 Langfuse 建立 3 個核心儀表板：

1. **Hermes Cron Health**
   - success rate
   - latency P95
   - token cost per run
   - failed delivery count

2. **OpenCode Dev Session**
   - model usage split
   - prompt/output length
   - fallback provider rate

3. **ESGGO Integrations**
   - GitHub webhook delivery volume
   - Telegram/Discord/Slack 投遞延遲
   - agent task queue depth

---

## 6. next steps

1. 我幫你在 hermes-workspace 建立 Langfuse wrapper / env template
2. 更新 blueprint 文件，把 Langfuse 納入所有 cron/webhook 任務
3. 若你要 self-host，我可以幫你在 Oracle VPS 上佈 Langfuse container
