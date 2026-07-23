# Hermes Automation Blueprint — ESGGO / OA-Team 30 Swarm

> **Source**: canonical automation patterns adapted for:
>
> - Hermes CLI v0.19.0
> - Workspace at `C:\Users\dingj\hermes-workspace`
> - Hermes profile `oa-team`
> - GitHub repos: `DingJun1028/esggo-learning-center`, `ESGGO VPS` (local), VPS-deployed services

---

## 1. Trigger Types

| Trigger       | Tool                                 | Notes                            |
| ------------- | ------------------------------------ | -------------------------------- |
| Scheduled     | `cronjob` tool or `/cron`            | e.g., every 30m, daily 08:00     |
| GitHub events | Webhook platform                     | PR, issues, CI results           |
| External API  | Webhook platform / config.yaml route | Any JSON POST to public endpoint |

Delivery targets supported: Telegram, Discord, Slack, SMS, email, GitHub comment, **local file**.

---

## 2. Core Principle

> “Blueprints are model-agnostic.”

Local path translation:

| Canonical         | This host                                                              |
| ----------------- | ---------------------------------------------------------------------- |
| `~/.hermes`       | `C:\Users\dingj\AppData\Local\hermes`                                  |
| Workspace scripts | `C:\Users\dingj\hermes-workspace\scripts`                              |
| Hermes profile    | `oa-team` under `C:\Users\dingj\AppData\Local\hermes\profiles\oa-team` |

---

## 3. Blueprint Index

| #   | Blueprint                                | Trigger               | Delivery       |
| --- | ---------------------------------------- | --------------------- | -------------- |
| B1  | Nightly backlog triage                   | cron daily 02:00      | telegram       |
| B2  | Auto PR code review                      | GitHub webhook        | github_comment |
| B3  | Docs drift detection                     | cron weekly Mon 09:00 | telegram       |
| B4  | Dependency security audit                | cron daily 06:00      | telegram       |
| B5  | Deployment verification                  | webhook               | telegram       |
| B6  | Alert triage (Datadog/PagerDuty/Grafana) | webhook               | slack          |
| B7  | Uptime monitor                           | cron every 30m        | telegram       |
| B8  | Competitor repo scout                    | cron daily 08:00      | telegram       |
| B9  | Weekly AI digest                         | cron weekly Mon 09:00 | telegram       |
| B10 | Paper digest -> local notes              | cron daily 08:00      | local          |
| B11 | GitHub issue auto-label                  | GitHub webhook        | github_comment |
| B12 | CI failure analysis                      | GitHub webhook        | github_comment |
| B13 | Cross-repo change port                   | GitHub webhook        | log            |
| B14 | Stripe payment monitor                   | webhook               | slack          |
| B15 | Morning business briefing                | cron daily 08:00      | telegram       |
| B16 | Weekly security audit                    | cron weekly Sun 03:00 | telegram       |
| B17 | Blog outline generator                   | cron weekly Wed 10:00 | local          |
| L1  | Cron quality monitoring                  | cron auto             | langfuse       |
| L2  | Webhook delivery tracing                 | webhook auto          | langfuse       |
| L3  | OpenCode cost report                     | cron daily 08:00      | telegram/local |
| L4  | Hermes gateway health                    | cron every 30m        | langfuse       |
| L5  | Langfuse session grouping                | by project            | langfuse       |
