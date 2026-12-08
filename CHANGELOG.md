# Changelog

## 1.1.0 (2026-12-08)

- Agent-hour pricing: a new credit mode that bills the agent's working time (minutes per task × Fast, Balanced or Smart mode × price per hour), with the cost to serve an agent hour shown next to its price.
- Seat + allowance: a fifth pricing model with a per-user fee, pooled included agent hours, an account platform fee, hourly overage and an admin spend limit, modeled on Amazon Quick's published plans (Dec 2026).
- New what-ifs: "What if the agent runs 30% slower?" and "Compare seat + allowance".
- Approval rules moved into the shared engine; the API, Slack and the in-browser demo use the same checks.
- Static build (`npm run build:static`): the real console running fully in the browser, now the public live demo.
- 16 tests, including a parity check between the in-browser demo API and the server.
- License changed to All Rights Reserved (see LICENSE).

## 1.0.0 (2026-11-18)

- Market map: 4 meters (effort, work completed, outcome event, outcome lift) and 12 AI categories with playbooks, readiness scores and a readiness map.
- Pricing cockpit: seat, credit (per action, token pass-through, customer's own key), hybrid and outcome pricing for 96 fictional accounts per category; revenue bridge, forecast ranges, token-economics curve, book heatmap, account audit trail, Ask the pane.
- Guardrails: readiness gate, stale-data and missing-signal checks, light-adopter hybrid floor.
- Owner-only, idempotent approvals with an audit log, in the web console and Slack.
- Outcome lab for value created, vendor fee and evidence needed per category.
- Postgres store with governed views and a least-privilege role; offline snapshot mode.
- Slack bot (Socket Mode) with `/monetize` and an Approve button.
- End-to-end smoke tests and a captioned walkthrough recorder.
