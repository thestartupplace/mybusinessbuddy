# PerformanceTrack

Enterprise KPI & performance reporting with an embedded **AI Performance Insights Agent**.

Real-time KPI tracking, team productivity scorecards, and daily / weekly / monthly
reporting — plus an agent that reads the *live dashboard state* to summarise
performance, flag underperforming metrics, and answer natural-language questions.

---

## Status

| Step | Scope | State |
| --- | --- | --- |
| 1 | Scaffolding, design system, core UI components | ✅ Complete |
| 2 | Data models, repository layer, filtering / search / edit | ✅ Complete |
| 3 | AI agent UI, context injection route, insight engine | ✅ Complete |
| 4 | End-to-end testing and refinement | ✅ Complete |

## Getting started

```bash
npm install
cp .env.example .env.local   # optional — only needed for LLM-backed agent answers
npm run dev                  # http://localhost:3000
```

Other scripts:

```bash
npm run build      # production build
npm run typecheck  # tsc --noEmit
npm test           # 113 unit tests (vitest)
npm run e2e        # 15 end-to-end tests × 2 devices (playwright)
npm run check      # typecheck + unit tests + build
```

## Stack

- **Next.js 14** (App Router) + **React 18** + **TypeScript** (strict)
- **Tailwind CSS** with a token-based theme (light/dark via CSS custom properties)
- **Recharts** for charts, hand-rolled inline SVG for sparklines
- **Framer Motion** for layout transitions and micro-interactions
- **Lucide** icons
- **Anthropic SDK** for the agent's LLM path (optional — falls back to the
  deterministic rule engine when `ANTHROPIC_API_KEY` is unset)

## Project structure

```
src/
├── app/
│   ├── layout.tsx              # Root shell, theme bootstrap (no-flash), fonts
│   ├── globals.css             # Design tokens + Tailwind layers
│   ├── page.tsx                # Server component: repository → provider
│   └── api/
│       ├── agent/route.ts      # POST question | insights (rules → Claude)
│       ├── kpis/route.ts       # GET snapshot
│       └── kpis/[id]/route.ts  # GET one, PATCH actual / target / notes
├── components/
│   ├── providers/
│   │   └── DashboardProvider.tsx  # Store: reducer, URL sync, optimistic writes
│   ├── layout/
│   │   ├── Sidebar.tsx         # Collapsible nav with animated active indicator
│   │   └── Topbar.tsx          # Search (⌘K), period, CSV export, theme, profile
│   ├── agent/
│   │   ├── AgentDock.tsx       # Launcher with a critical-count badge (⌘J)
│   │   ├── AgentPanel.tsx      # Insights feed + chat, citations, suggestions
│   │   └── Markdown.tsx        # Tiny bold/list/paragraph renderer
│   ├── dashboard/
│   │   ├── DashboardView.tsx   # Composition; reads everything from the store
│   │   ├── FilterBar.tsx       # Window / department / team / category / status
│   │   ├── OverviewCards.tsx   # Four summary tiles with sparklines
│   │   ├── TrendChart.tsx      # Blended attainment vs. best/worst spread
│   │   ├── BreakdownCharts.tsx # Team scorecards, category bars, status donut
│   │   ├── MetricsTable.tsx    # Sortable, expandable KPI register
│   │   └── EditKpiDrawer.tsx   # Inline edit with live status preview
│   └── ui/                     # Card, StatusPill, Sparkline, Toasts
└── lib/
    ├── agent/
    │   ├── insights.ts         # Rule engine: flags, streaks, period summary
    │   ├── answer.ts           # Intent + entity resolution, grounded answers
    │   └── prompt.ts           # System prompt and context injection
    ├── types.ts                # Domain model (also the agent's context contract)
    ├── repository.ts           # KpiRepository interface + in-memory impl
    ├── selectors.ts            # Derived state, agent context, URL + CSV codecs
    ├── metrics.ts              # Attainment, thresholds, baselines, health score
    ├── format.ts               # Value/date formatting, status colour metadata
    └── data/seed.ts            # Deterministic seed data (fixed-seed PRNG)
```

## Architecture

```
repository.ts  ──►  selectors.ts  ──►  DashboardProvider  ──►  components
   (data)            (derived)            (state)              (render only)
                          │
                          └──►  buildAgentContext()  ──►  AI agent (Step 3)
```

Components never recompute — they render what the selector layer produced. The
agent is handed the *same* derived numbers the user is looking at, so an answer
can never disagree with the screen.

**Swapping in Postgres** means implementing `KpiRepository` and exporting a
different singleton at the bottom of `repository.ts`. Nothing else changes.

## Reporting window

The Weekly / Monthly / Quarterly control is not a cosmetic label — it re-baselines
every KPI. `baselineSteps(cadence, window)` decides how many of a KPI's own
observations to step back to find its comparison point, so a weekly-cadence
metric viewed on a monthly window compares against four observations ago while a
quarterly metric always compares against one. Trend arrows, deltas and the
"vs last period" chip all move accordingly.

## Editing

`PATCH /api/kpis/:id` accepts `actual`, `target` and `notes`. The client writes
optimistically through `updateKpi()` and rolls back with an error toast if the
request fails. Two invariants are enforced in the repository so the table and the
charts can never disagree:

- setting `actual` also rewrites the latest history observation
- setting `target` rewrites the target on every observation

## The AI Performance Insights Agent

Two layers, and the order matters.

**1. The deterministic engine (`lib/agent/`) is the floor.** It runs client-side
with no network, no API key and no latency:

- `generateInsights()` ranks findings — heavily weighted metrics below target,
  at-risk metrics still sliding, KPIs on a 3+ period decline streak, teams
  carrying a disproportionate share of the problems, and the strongest movers so
  the panel is not only alarms. Each finding carries the KPI ids it used and, for
  anything actionable, one concrete next step naming the owner.
- `generateSummary()` writes the period narrative.
- `answerQuestion()` handles natural language: keyword-scored intent detection
  across ten intents, entity resolution (KPI, team, department, category, owner,
  status) against the KPIs actually in view, and answers assembled from real
  figures.

**2. Claude writes the prose when a key is present.** `POST /api/agent` runs the
rule engine first, then hands the model the dashboard snapshot *and* the rule
engine's findings. The model's job is judgement and phrasing, never arithmetic.
Any failure — no key, 401, rate limit, timeout — falls back to the rule answer,
so the panel always responds.

**The client sends filters, not numbers.** The route rebuilds the view from the
repository, so the agent reasons over the source of truth and a tampered request
cannot feed it fabricated figures.

**Grounding.** Every answer carries the KPI ids behind it. The panel renders them
as chips; clicking one filters the dashboard to that metric, so any claim can be
checked against the table in one click.

Configure the model path with `ANTHROPIC_API_KEY` (and optionally
`ANTHROPIC_MODEL`) in `.env.local`.

## Shareable views

Filter state round-trips through the query string (`?dept=…&team=…&status=…`),
written with `history.replaceState` so filtering never pollutes the back button.
Paste a filtered URL to a colleague and they see exactly your view.

## Domain model concepts

**Attainment** normalises every metric to "% of target" so that metrics where
*up is good* (revenue) and *down is good* (churn, cycle time, defects) share one
axis and one status scale:

```
direction "up"   → attainment = actual / target
direction "down" → attainment = target / actual
```

**Status thresholds** (`src/lib/metrics.ts`):

| Status | Attainment |
| --- | --- |
| Exceeding | ≥ 105% |
| On Track | 95–105% |
| At Risk | 85–95% |
| Underperforming | < 85% |

**Health score** is a weight-averaged attainment with each KPI capped at 110%,
so one runaway metric cannot mask several failing ones.

## Seed data

`src/lib/data/seed.ts` generates 22 KPIs across 9 teams and 5 departments from a
**fixed-seed PRNG anchored to a constant date**, so the server render and client
render are byte-identical (no hydration drift) and demos are reproducible.

## Testing

**Unit — 113 tests, `npm test`.** The domain rules are where a wrong number
becomes a wrong decision, so that is where the tests concentrate:

- `metrics` — attainment in both directions, the status bands at their exact
  boundaries, trend orientation, window baselines, the health-score cap, and
  every division that could produce `NaN` or `Infinity`.
- `selectors` — filter composition, URL round-trip and rejection of hand-edited
  values, CSV escaping and column stability, and a check that the agent context
  carries the *same* derived numbers the dashboard renders.
- `repository` — copy-on-read isolation, the actual/target history invariants,
  note trimming and capping, and the full validation matrix.
- `agent` — intent routing across 16 phrasings, citation validity, no invented
  figures, correct scoping to a named team, and every intent against an empty
  and a single-KPI view.

**End-to-end — 15 tests × desktop and mobile, `npm run e2e`.** Filtering and the
shareable URL, the reporting window re-basing the trend, an optimistic edit
reaching the table, form validation, the agent answering and its citations
filtering the dashboard, Escape closing both overlays, the skip link, the ⌘K
shortcut, and an assertion that the page body never scrolls sideways.

The specs share one in-memory repository, so they run single-worker and reset
through `POST /api/admin/reset` (development and test only) before each test.

### Bugs these tests caught

1. Asking "how are the teams doing?" with an empty view crashed on
   `rollups[rollups.length - 1]`.
2. "Which metrics are exceeding?" was routed to the *risks* intent, so a request
   for winners answered with problems.
3. A hand-edited `?status=banana` was trusted, leaving the dashboard matching
   nothing with no explanation.
4. The period summary padded "needs attention" with healthy KPIs when fewer than
   three were actually flagged.
5. A flaky e2e run exposed a real race in the edit drawer: form state was seeded
   from an effect, so a keystroke landing between first paint and that effect was
   silently overwritten by the seeded value. The drawer now remounts per KPI and
   initialises during render, so there is no window in which input is lost.

## Accessibility and resilience

- Focus is trapped inside the edit drawer and the agent panel, and returned to
  the trigger on close; Escape closes both.
- A skip link, `aria-live` on the result count, labelled controls, and a visible
  focus ring throughout.
- `MotionConfig reducedMotion="user"` honours the OS setting across every
  animation.
- `error.tsx`, `not-found.tsx` and a layout-matched `loading.tsx` skeleton.
- The agent degrades in three steps: Claude → deterministic engine → an explicit
  message. It never leaves a question unanswered.

## Notes

- Fonts load via `<link>` rather than `next/font` so the build never depends on
  network access to Google Fonts; the stack degrades to system UI.
- Theme preference is written to `localStorage` and applied before first paint by
  an inline script in `app/layout.tsx`.
