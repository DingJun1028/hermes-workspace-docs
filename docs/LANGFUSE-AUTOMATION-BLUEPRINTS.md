# Langfuse 觀測自動化藍圖補充

> 承接 `docs/AUTOMATION-BLUEPRINTS.md`，在既有 cron / webhook 流程上加入 Langfuse observability。

---

## L1. Agent Cron 品質監控

| 屬性 | 值                               |
| ---- | -------------------------------- |
| 觸發 | cron 委派任務後自動附加          |
| 目標 | 每次 cron / agent run 產生 trace |
| 交付 | Langfuse dashboard               |

實作法：在 cron prompt 結尾附加：

> 此外，請在完成後呼叫 `traceLangfuse` 記錄：taskName、provider、model、latencyMs、tokens、status、sessionId。

---

## L2. Webhook Delivery 可追溯

| 屬性 | 值                                                |
| ---- | ------------------------------------------------- |
| 觸發 | webhook 任務執行前後                              |
| 目標 | 追蹤 GitHub/Slack/Telegram webhook payload 與結果 |
| 交付 | Langfuse + GitHub comment 可選                    |

在 `traceLangfuse` 的 meta 記錄：

- `routeName`
- `eventType`
- `deliveryTarget`
- `error` / `status`

---

## L3. OpenCode 成本儀表板

| 屬性 | 值                                     |
| ---- | -------------------------------------- |
| 觸發 | 每日 08:00                             |
| 任務 | 總結昨日 Hermes + OpenCode token usage |
| 交付 | telegram / local                       |

Prompt 建議：

> From Langfuse, summarize yesterday's Hermes/OpenCode sessions:
>
> - total cost
> - top 5 expensive tasks
> - p95 latency
> - failed traces count
>   If nothing to report, respond with [SILENT].

---

## L4. Hermes Gateway Health

追蹤：

- gateway 平台連接成功率
- cron delivery 成功率
- webhook accepted/rejected

---

## L5. Session 分組建議

| 分組 Key                        | 用途                      |
| ------------------------------- | ------------------------- |
| `sessionId=oa-team-daily`       | 每日 cron 批次            |
| `sessionId=github-pr-review`    | PR 審查自動化             |
| `sessionId=ftg-tours-deploy`    | FTG Tours 部署驗證        |
| `sessionId=esg-learning-center` | Learning Center 建置/維護 |

---

## 附：最小配置

在 workspace `.env` 加入：

```env
LANGFUSE_ENABLED=true
LANGFUSE_PUBLIC_KEY=pk-lf-...
LANGFUSE_SECRET_KEY=sk-lf-...
LANGFUSE_BASE_URL=https://cloud.langfuse.com
```

Self-host 時可改為：

```env
LANGFUSE_BASE_URL=http://127.0.0.1:3001
```
