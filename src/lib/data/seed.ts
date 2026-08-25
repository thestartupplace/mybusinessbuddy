import type {
  Department,
  Kpi,
  KpiCategory,
  Member,
  MetricDirection,
  MetricUnit,
  PerformancePoint,
  Team,
  Timeframe,
} from "@/lib/types";

/**
 * Deterministic seed data.
 *
 * Every number below is generated from a fixed-seed PRNG anchored to a constant
 * date, so the server render and the client render produce byte-identical
 * output (no hydration drift) and demos are reproducible.
 */

export const PERIOD_ANCHOR = "2026-08-21"; // Friday — end of the current week

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shiftDate(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const STEP_DAYS: Record<Timeframe, number> = {
  weekly: 7,
  monthly: 30,
  quarterly: 91,
};

export const departments: Department[] = [
  { id: "dep-rev", name: "Revenue", color: "#6366f1" },
  { id: "dep-mkt", name: "Marketing", color: "#8b5cf6" },
  { id: "dep-eng", name: "Engineering", color: "#06b6d4" },
  { id: "dep-cs", name: "Customer Success", color: "#10b981" },
  { id: "dep-ops", name: "People & Ops", color: "#f59e0b" },
];

export const teams: Team[] = [
  { id: "team-ae", name: "Account Executives", departmentId: "dep-rev", leadId: "usr-adaeze", headcount: 9 },
  { id: "team-sdr", name: "Sales Development", departmentId: "dep-rev", leadId: "usr-tunde", headcount: 7 },
  { id: "team-growth", name: "Growth Marketing", departmentId: "dep-mkt", leadId: "usr-chinelo", headcount: 6 },
  { id: "team-brand", name: "Brand & Content", departmentId: "dep-mkt", leadId: "usr-ife", headcount: 4 },
  { id: "team-platform", name: "Platform", departmentId: "dep-eng", leadId: "usr-emeka", headcount: 11 },
  { id: "team-mobile", name: "Mobile", departmentId: "dep-eng", leadId: "usr-zainab", headcount: 6 },
  { id: "team-support", name: "Support", departmentId: "dep-cs", leadId: "usr-bola", headcount: 8 },
  { id: "team-onboard", name: "Onboarding", departmentId: "dep-cs", leadId: "usr-kelechi", headcount: 5 },
  { id: "team-people", name: "People Ops", departmentId: "dep-ops", leadId: "usr-hauwa", headcount: 4 },
];

export const members: Member[] = [
  { id: "usr-adaeze", name: "Adaeze Okafor", role: "Head of Sales", teamId: "team-ae", initials: "AO" },
  { id: "usr-tunde", name: "Tunde Bakare", role: "SDR Manager", teamId: "team-sdr", initials: "TB" },
  { id: "usr-chinelo", name: "Chinelo Umeh", role: "Growth Lead", teamId: "team-growth", initials: "CU" },
  { id: "usr-ife", name: "Ifeoma Nwosu", role: "Brand Director", teamId: "team-brand", initials: "IN" },
  { id: "usr-emeka", name: "Emeka Obi", role: "Engineering Manager", teamId: "team-platform", initials: "EO" },
  { id: "usr-zainab", name: "Zainab Yusuf", role: "Mobile Lead", teamId: "team-mobile", initials: "ZY" },
  { id: "usr-bola", name: "Bola Adeyemi", role: "Support Manager", teamId: "team-support", initials: "BA" },
  { id: "usr-kelechi", name: "Kelechi Nnamdi", role: "Onboarding Lead", teamId: "team-onboard", initials: "KN" },
  { id: "usr-hauwa", name: "Hauwa Sani", role: "People Ops Lead", teamId: "team-people", initials: "HS" },
];

interface KpiSpec {
  id: string;
  name: string;
  description: string;
  category: KpiCategory;
  teamId: string;
  unit: MetricUnit;
  direction: MetricDirection;
  timeframe: Timeframe;
  weight: number;
  target: number;
  /** Final attainment ratio (1 = exactly on target) used to derive `actual`. */
  attainment: number;
  /** Direction of travel across the trailing window. */
  drift: number;
  volatility: number;
  notes?: string;
}

const SPECS: KpiSpec[] = [
  { id: "kpi-arr", name: "New ARR Booked", description: "Annual recurring revenue from new logos closed in period.", category: "Revenue", teamId: "team-ae", unit: "currency", direction: "up", timeframe: "weekly", weight: 5, target: 42_000_000, attainment: 1.08, drift: 0.06, volatility: 0.05 },
  { id: "kpi-winrate", name: "Win Rate", description: "Closed-won as a share of qualified opportunities.", category: "Revenue", teamId: "team-ae", unit: "percent", direction: "up", timeframe: "weekly", weight: 4, target: 28, attainment: 0.93, drift: -0.04, volatility: 0.05 },
  { id: "kpi-cycle", name: "Sales Cycle Length", description: "Median days from qualified to closed-won.", category: "Efficiency", teamId: "team-ae", unit: "days", direction: "down", timeframe: "weekly", weight: 3, target: 34, attainment: 0.88, drift: -0.05, volatility: 0.04 },
  { id: "kpi-sql", name: "Qualified Meetings", description: "Sales-qualified meetings booked by the SDR team.", category: "Growth", teamId: "team-sdr", unit: "number", direction: "up", timeframe: "weekly", weight: 4, target: 120, attainment: 0.79, drift: -0.09, volatility: 0.07, notes: "Two reps onboarding; ramp expected to complete in 3 weeks." },
  { id: "kpi-outbound", name: "Outbound Touches", description: "Multi-channel outbound activities logged.", category: "Growth", teamId: "team-sdr", unit: "number", direction: "up", timeframe: "weekly", weight: 2, target: 4200, attainment: 1.02, drift: 0.03, volatility: 0.06 },
  { id: "kpi-mql", name: "Marketing Qualified Leads", description: "Leads reaching the MQL scoring threshold.", category: "Growth", teamId: "team-growth", unit: "number", direction: "up", timeframe: "weekly", weight: 4, target: 480, attainment: 1.11, drift: 0.08, volatility: 0.06 },
  { id: "kpi-cac", name: "Blended CAC", description: "Fully loaded customer acquisition cost.", category: "Efficiency", teamId: "team-growth", unit: "currency", direction: "down", timeframe: "monthly", weight: 4, target: 380_000, attainment: 0.91, drift: -0.03, volatility: 0.04 },
  { id: "kpi-traffic", name: "Organic Sessions", description: "Non-paid sessions to product and content pages.", category: "Growth", teamId: "team-brand", unit: "number", direction: "up", timeframe: "weekly", weight: 2, target: 96_000, attainment: 1.04, drift: 0.05, volatility: 0.05 },
  { id: "kpi-content", name: "Content Velocity", description: "Published assets shipped against editorial plan.", category: "Delivery", teamId: "team-brand", unit: "number", direction: "up", timeframe: "weekly", weight: 2, target: 12, attainment: 0.83, drift: -0.06, volatility: 0.08 },
  { id: "kpi-sprint", name: "Sprint Completion", description: "Committed story points delivered in sprint.", category: "Delivery", teamId: "team-platform", unit: "percent", direction: "up", timeframe: "weekly", weight: 4, target: 90, attainment: 0.97, drift: 0.02, volatility: 0.04 },
  { id: "kpi-deploy", name: "Deployment Frequency", description: "Production deploys per week.", category: "Delivery", teamId: "team-platform", unit: "number", direction: "up", timeframe: "weekly", weight: 3, target: 25, attainment: 1.16, drift: 0.09, volatility: 0.07 },
  { id: "kpi-uptime", name: "Platform Uptime", description: "Availability across all production regions.", category: "Quality", teamId: "team-platform", unit: "percent", direction: "up", timeframe: "weekly", weight: 5, target: 99.95, attainment: 0.999, drift: 0.001, volatility: 0.001 },
  { id: "kpi-escape", name: "Escaped Defects", description: "Bugs reaching production per release.", category: "Quality", teamId: "team-platform", unit: "number", direction: "down", timeframe: "weekly", weight: 3, target: 4, attainment: 0.72, drift: -0.08, volatility: 0.09, notes: "Regression suite coverage gap on the billing service." },
  { id: "kpi-crash", name: "Mobile Crash-Free Rate", description: "Sessions completing without a fatal crash.", category: "Quality", teamId: "team-mobile", unit: "percent", direction: "up", timeframe: "weekly", weight: 4, target: 99.5, attainment: 0.995, drift: -0.002, volatility: 0.002 },
  { id: "kpi-appstore", name: "App Store Rating", description: "Rolling 30-day average store rating.", category: "Customer", teamId: "team-mobile", unit: "score", direction: "up", timeframe: "monthly", weight: 2, target: 4.6, attainment: 0.96, drift: 0.01, volatility: 0.02 },
  { id: "kpi-frt", name: "First Response Time", description: "Median first reply on inbound tickets.", category: "Customer", teamId: "team-support", unit: "hours", direction: "down", timeframe: "weekly", weight: 4, target: 2, attainment: 0.81, drift: -0.07, volatility: 0.08, notes: "Ticket volume up 22% after the pricing change." },
  { id: "kpi-csat", name: "CSAT", description: "Post-resolution customer satisfaction.", category: "Customer", teamId: "team-support", unit: "percent", direction: "up", timeframe: "weekly", weight: 5, target: 92, attainment: 0.94, drift: -0.02, volatility: 0.03 },
  { id: "kpi-ttv", name: "Time to First Value", description: "Days from contract signature to first activated workspace.", category: "Customer", teamId: "team-onboard", unit: "days", direction: "down", timeframe: "monthly", weight: 4, target: 14, attainment: 1.07, drift: 0.05, volatility: 0.05 },
  { id: "kpi-churn", name: "Logo Churn", description: "Accounts lost as a share of the active base.", category: "Customer", teamId: "team-onboard", unit: "percent", direction: "down", timeframe: "monthly", weight: 5, target: 1.5, attainment: 0.86, drift: -0.04, volatility: 0.05 },
  { id: "kpi-enps", name: "Employee NPS", description: "Rolling engagement pulse score.", category: "People", teamId: "team-people", unit: "score", direction: "up", timeframe: "quarterly", weight: 3, target: 40, attainment: 1.05, drift: 0.04, volatility: 0.04 },
  { id: "kpi-attrition", name: "Regretted Attrition", description: "Voluntary exits of high performers, annualised.", category: "People", teamId: "team-people", unit: "percent", direction: "down", timeframe: "quarterly", weight: 4, target: 6, attainment: 0.93, drift: 0.02, volatility: 0.04 },
  { id: "kpi-hiring", name: "Roles Filled On Time", description: "Requisitions closed within the agreed SLA.", category: "People", teamId: "team-people", unit: "percent", direction: "up", timeframe: "monthly", weight: 2, target: 85, attainment: 0.9, drift: 0.03, volatility: 0.05 },
];

const HISTORY_LENGTH = 12;

function buildHistory(spec: KpiSpec): PerformancePoint[] {
  const rand = mulberry32(hashSeed(spec.id));
  const step = STEP_DAYS[spec.timeframe];
  const points: PerformancePoint[] = [];

  for (let i = HISTORY_LENGTH - 1; i >= 0; i -= 1) {
    const progress = (HISTORY_LENGTH - 1 - i) / (HISTORY_LENGTH - 1); // 0 → 1
    // Walk from the start of the window toward the final attainment.
    const startRatio = spec.attainment - spec.drift;
    const ratio =
      startRatio +
      (spec.attainment - startRatio) * progress +
      (rand() - 0.5) * 2 * spec.volatility;
    const value =
      spec.direction === "up" ? spec.target * ratio : spec.target / ratio;
    points.push({
      date: shiftDate(PERIOD_ANCHOR, -i * step),
      actual: round(value, spec.unit),
      target: spec.target,
    });
  }

  // Pin the final point to the exact declared attainment.
  const finalValue =
    spec.direction === "up"
      ? spec.target * spec.attainment
      : spec.target / spec.attainment;
  points[points.length - 1] = {
    date: PERIOD_ANCHOR,
    actual: round(finalValue, spec.unit),
    target: spec.target,
  };

  return points;
}

function round(value: number, unit: MetricUnit) {
  if (unit === "currency" || unit === "number")
    return Math.round(value * 100) / 100;
  return Math.round(value * 100) / 100;
}

export const kpis: Kpi[] = SPECS.map((spec) => {
  const history = buildHistory(spec);
  const team = teams.find((t) => t.id === spec.teamId)!;
  const last = history[history.length - 1];
  const prev = history[history.length - 2];
  return {
    id: spec.id,
    name: spec.name,
    description: spec.description,
    category: spec.category,
    departmentId: team.departmentId,
    teamId: team.id,
    ownerId: team.leadId,
    unit: spec.unit,
    direction: spec.direction,
    timeframe: spec.timeframe,
    weight: spec.weight,
    target: spec.target,
    actual: last.actual,
    previous: prev.actual,
    history,
    updatedAt: `${PERIOD_ANCHOR}T17:30:00.000Z`,
    notes: spec.notes,
  };
});

export const seed = { departments, teams, members, kpis, anchor: PERIOD_ANCHOR };
