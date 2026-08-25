import { NextResponse } from "next/server";
import { answerQuestion } from "@/lib/agent/answer";
import { generateInsights, generateSummary } from "@/lib/agent/insights";
import { SYSTEM_PROMPT, buildUserPrompt } from "@/lib/agent/prompt";
import { repository } from "@/lib/repository";
import {
  DEFAULT_FILTERS,
  buildAgentContext,
  selectAllInsights,
  selectFiltered,
} from "@/lib/selectors";
import type { Filters } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-5";

/** Only the filter fields are accepted from the client — never the numbers. */
function coerceFilters(input: unknown): Filters {
  const raw = (input ?? {}) as Partial<Filters>;
  const timeframe = ["weekly", "monthly", "quarterly"].includes(
    String(raw.timeframe),
  )
    ? (raw.timeframe as Filters["timeframe"])
    : DEFAULT_FILTERS.timeframe;

  return {
    ...DEFAULT_FILTERS,
    search: typeof raw.search === "string" ? raw.search.slice(0, 120) : "",
    departmentId: typeof raw.departmentId === "string" ? raw.departmentId : "all",
    teamId: typeof raw.teamId === "string" ? raw.teamId : "all",
    category: (typeof raw.category === "string" ? raw.category : "all") as Filters["category"],
    status: (typeof raw.status === "string" ? raw.status : "all") as Filters["status"],
    timeframe,
  };
}

/**
 * Answer a natural-language question against the live dashboard state.
 *
 * The client sends its *filters*, not its data: the route rebuilds the view from
 * the repository so the agent always reasons over the source of truth. The rule
 * engine answers first; when an API key is configured its findings are handed to
 * Claude for the prose, and any failure falls back to the rule answer.
 */
export async function POST(request: Request) {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON" }, { status: 400 });
  }

  const question = typeof body?.question === "string" ? body.question.trim() : "";
  const filters = coerceFilters(body?.filters);
  const kind = body?.kind === "insights" ? "insights" : "question";

  if (kind === "question" && !question)
    return NextResponse.json({ error: "`question` is required" }, { status: 422 });
  if (question.length > 500)
    return NextResponse.json(
      { error: "Question is too long — keep it under 500 characters" },
      { status: 422 },
    );

  const snapshot = await repository.getSnapshot();
  const all = selectAllInsights(snapshot, filters.timeframe);
  const visible = selectFiltered(all, filters);
  const insights = generateInsights(visible);

  if (kind === "insights") {
    return NextResponse.json({
      insights,
      summary: generateSummary(visible, filters),
      kpiCount: visible.length,
      generatedAt: new Date().toISOString(),
    });
  }

  const rules = answerQuestion(question, visible, filters);
  const apiKey = process.env.ANTHROPIC_API_KEY;

  if (!apiKey) {
    return NextResponse.json({
      answer: rules.text,
      citations: rules.citations,
      intent: rules.intent,
      source: "rules",
      note: "Deterministic engine — set ANTHROPIC_API_KEY for model-written answers.",
    });
  }

  try {
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    const client = new Anthropic({ apiKey });
    const context = buildAgentContext(visible, filters);

    const message = await client.messages.create({
      model: MODEL,
      max_tokens: 900,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: buildUserPrompt(question, context, insights, rules.grounding),
        },
      ],
    });

    const text = message.content
      .filter((block): block is { type: "text"; text: string } => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();

    if (!text) throw new Error("Empty completion");

    return NextResponse.json({
      answer: text,
      citations: rules.citations,
      intent: rules.intent,
      source: "llm",
      model: MODEL,
    });
  } catch (error) {
    // Never leave the user without an answer because the model is unavailable.
    // The full error goes to the server log; the user gets a short, safe reason.
    console.error("[agent] LLM path failed:", error);
    const reason =
      error instanceof Error && /401|authentication|api key/i.test(error.message)
        ? "the API key was rejected"
        : error instanceof Error && /429|rate/i.test(error.message)
          ? "the model is rate limited"
          : error instanceof Error && /timeout|ETIMEDOUT|fetch failed/i.test(error.message)
            ? "the model did not respond in time"
            : "the model is unavailable";
    return NextResponse.json({
      answer: rules.text,
      citations: rules.citations,
      intent: rules.intent,
      source: "rules",
      note: `Answered by the deterministic engine — ${reason}.`,
    });
  }
}
