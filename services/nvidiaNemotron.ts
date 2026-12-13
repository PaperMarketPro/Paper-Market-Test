/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from "crypto";

export const NVIDIA_NIM_BASE_URL = "https://integrate.api.nvidia.com/v1";
export const NVIDIA_CHAT_COMPLETIONS_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
export const NVIDIA_NEMOTRON_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";

export type NvidiaErrorCode =
  | "AI_NOT_CONFIGURED"
  | "AI_BAD_REQUEST"
  | "AI_AUTH_ERROR"
  | "AI_RATE_LIMITED"
  | "AI_UPSTREAM_ERROR"
  | "AI_TIMEOUT"
  | "AI_EMPTY_OR_TRUNCATED"
  | "AI_INVALID_OUTPUT";

export class NvidiaApiError extends Error {
  public readonly statusCode: number;
  public readonly code: NvidiaErrorCode;
  public readonly retryable: boolean;

  constructor(
    message: string,
    statusCode: number,
    code: NvidiaErrorCode,
    retryable: boolean = false
  ) {
    super(message);
    this.name = "NvidiaApiError";
    this.statusCode = statusCode;
    this.code = code;
    this.retryable = retryable;
  }
}

export interface ChatMessageInput {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface NemotronCompletionOptions {
  messages: ChatMessageInput[];
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  enableThinking?: boolean;
  reasoningBudget?: number;
  expectJson?: boolean;
  timeoutMs?: number;
  maxRetries?: number;
  requestId?: string;
}

export interface NemotronCompletionResult {
  content: string;
  finishReason: string | null;
  model: string;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  truncated: boolean;
}

function getNvidiaApiKey(): string {
  const key = process.env.NVIDIA_API_KEY;
  if (!key || typeof key !== "string" || key.trim().length < 10) {
    throw new NvidiaApiError(
      "AI service is not configured on the server. Set NVIDIA_API_KEY to enable NVIDIA Nemotron.",
      503,
      "AI_NOT_CONFIGURED",
      false
    );
  }
  return key.trim();
}

export function isNvidiaConfigured(): boolean {
  const key = process.env.NVIDIA_API_KEY;
  return Boolean(key && typeof key === "string" && key.trim().length >= 10);
}

/**
 * Remove any accidental <think>...</think> blocks from assistant text.
 * Internal reasoning traces must never leak to clients or re-enter conversation history.
 */
export function stripThinkBlocks(text: string): string {
  if (!text) return "";
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<\/?think>/gi, "")
    .trim();
}

export function clampTemperature(val: unknown, fallback: number = 0.6): number {
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(1.0, Math.max(0.1, Number(n.toFixed(2))));
}

function buildRequestBody(
  opts: NemotronCompletionOptions,
  stream: boolean
): Record<string, unknown> {
  const enableThinking = Boolean(opts.enableThinking);
  const temperature = clampTemperature(opts.temperature, enableThinking ? 0.6 : 0.4);
  const topP = typeof opts.topP === "number" && Number.isFinite(opts.topP) ? opts.topP : 0.95;

  const requestedReasoningBudget = enableThinking
    ? Math.max(256, Math.min(2048, opts.reasoningBudget ?? 1024))
    : 0;

  // Ensure enough output headroom beyond reasoning budget so final content isn't starved.
  const baseMaxTokens = opts.maxTokens ?? (enableThinking ? 3072 : 1200);
  const maxTokens = enableThinking
    ? Math.max(baseMaxTokens, requestedReasoningBudget + 1024)
    : baseMaxTokens;

  const sanitizedMessages = opts.messages
    .filter((m) => m && typeof m.content === "string" && m.content.trim().length > 0)
    .map((m) => ({
      role: m.role,
      // Never feed internal reasoning tags back into history
      content: m.role === "assistant" ? stripThinkBlocks(m.content) : m.content.trim(),
    }));

  const body: Record<string, unknown> = {
    model: NVIDIA_NEMOTRON_MODEL,
    messages: sanitizedMessages,
    temperature,
    top_p: topP,
    max_tokens: maxTokens,
    stream,
    chat_template_kwargs: {
      enable_thinking: enableThinking,
    },
  };

  if (enableThinking) {
    body.reasoning_budget = requestedReasoningBudget;
  }

  if (opts.expectJson) {
    body.response_format = { type: "json_object" };
  }

  return body;
}

function mapUpstreamStatus(status: number): NvidiaApiError {
  if (status === 400 || status === 422) {
    return new NvidiaApiError(
      "AI request payload could not be processed. Please refine your input and try again.",
      400,
      "AI_BAD_REQUEST",
      false
    );
  }
  if (status === 401 || status === 403) {
    return new NvidiaApiError(
      "AI provider authentication or authorization failed. Please contact the administrator.",
      503,
      "AI_AUTH_ERROR",
      false
    );
  }
  if (status === 429) {
    return new NvidiaApiError(
      "AI service is currently rate-limited. Please wait a few seconds and retry.",
      429,
      "AI_RATE_LIMITED",
      true
    );
  }
  return new NvidiaApiError(
    "AI service is temporarily unavailable. Please retry in a moment.",
    502,
    "AI_UPSTREAM_ERROR",
    status >= 500
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(
  body: Record<string, unknown>,
  timeoutMs: number,
  maxRetries: number,
  reqId: string
): Promise<Response> {
  const apiKey = getNvidiaApiKey();
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const startMs = Date.now();

    try {
      const response = await fetch(NVIDIA_CHAT_COMPLETIONS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          Accept: body.stream ? "text/event-stream" : "application/json",
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      clearTimeout(timer);
      const latencyMs = Date.now() - startMs;

      if (response.ok) {
        console.log(
          `[NVIDIA NIM] reqId=${reqId} model=${NVIDIA_NEMOTRON_MODEL} status=${response.status} latencyMs=${latencyMs} attempt=${attempt + 1}`
        );
        return response;
      }

      // Consume/discard upstream body without logging secrets or returning raw provider errors
      await response.text().catch(() => "");
      console.warn(
        `[NVIDIA NIM] reqId=${reqId} upstreamStatus=${response.status} latencyMs=${latencyMs} attempt=${attempt + 1}`
      );

      const mapped = mapUpstreamStatus(response.status);
      if (mapped.retryable && attempt < maxRetries) {
        const retryAfterHeader = response.headers.get("retry-after");
        const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
        const backoffMs =
          Number.isFinite(retryAfterSec) && retryAfterSec > 0 && retryAfterSec <= 5
            ? retryAfterSec * 1000
            : 450 * Math.pow(2, attempt);
        await sleep(backoffMs);
        continue;
      }

      throw mapped;
    } catch (err: any) {
      clearTimeout(timer);
      if (err instanceof NvidiaApiError) {
        throw err;
      }

      const isTimeout = err?.name === "AbortError" || err?.code === "UND_ERR_CONNECT_TIMEOUT";
      lastError = err;
      console.warn(
        `[NVIDIA NIM] reqId=${reqId} networkError=${isTimeout ? "timeout" : err?.name || "fetch_failed"} attempt=${attempt + 1}`
      );

      if (attempt < maxRetries) {
        await sleep(450 * Math.pow(2, attempt));
        continue;
      }

      if (isTimeout) {
        throw new NvidiaApiError(
          "AI response timed out. Please retry.",
          504,
          "AI_TIMEOUT",
          true
        );
      }

      throw new NvidiaApiError(
        "Unable to reach AI service. Please check connectivity and try again.",
        502,
        "AI_UPSTREAM_ERROR",
        true
      );
    }
  }

  throw lastError instanceof NvidiaApiError
    ? lastError
    : new NvidiaApiError("AI service failed unexpectedly.", 502, "AI_UPSTREAM_ERROR", true);
}

/**
 * Standard (non-streaming) completion call against NVIDIA NIM Nemotron 3.5 Lightning 30B A3B.
 */
export async function completeWithNemotron(
  options: NemotronCompletionOptions
): Promise<NemotronCompletionResult> {
  const reqId = options.requestId || crypto.randomBytes(4).toString("hex");
  const timeoutMs = options.timeoutMs ?? 25000;
  const maxRetries = options.maxRetries ?? 1;

  const body = buildRequestBody(options, false);
  const response = await fetchWithRetry(body, timeoutMs, maxRetries, reqId);
  const data: any = await response.json();

  const choice = Array.isArray(data?.choices) ? data.choices[0] : null;
  const finishReason: string | null = choice?.finish_reason ?? null;
  const rawContent = typeof choice?.message?.content === "string" ? choice.message.content : "";
  const cleanedContent = stripThinkBlocks(rawContent);

  const isJsonInvalid = (() => {
    if (!options.expectJson || !cleanedContent) return false;
    try {
      parseJsonObject(cleanedContent);
      return false;
    } catch {
      return true;
    }
  })();

  // If thinking consumed the token budget, truncated content, or yielded invalid JSON, retry once cleanly without thinking.
  if (
    options.enableThinking &&
    (finishReason === "length" || cleanedContent.length === 0 || isJsonInvalid)
  ) {
    console.warn(
      `[NVIDIA NIM] reqId=${reqId} retrying without thinking (finishReason=${finishReason}, len=${cleanedContent.length}, jsonInvalid=${isJsonInvalid})`
    );
    const fallbackBody = buildRequestBody(
      { ...options, enableThinking: false, maxTokens: Math.max(options.maxTokens ?? 1500, 1500) },
      false
    );
    const retryResponse = await fetchWithRetry(fallbackBody, timeoutMs, 0, `${reqId}-r`);
    const retryData: any = await retryResponse.json();
    const retryChoice = Array.isArray(retryData?.choices) ? retryData.choices[0] : null;
    const retryText = stripThinkBlocks(
      typeof retryChoice?.message?.content === "string" ? retryChoice.message.content : ""
    );

    if (!retryText) {
      throw new NvidiaApiError(
        "AI returned an incomplete response. Please try again with a more concise request.",
        502,
        "AI_EMPTY_OR_TRUNCATED",
        true
      );
    }

    return {
      content: retryText,
      finishReason: retryChoice?.finish_reason ?? null,
      model: NVIDIA_NEMOTRON_MODEL,
      usage: retryData?.usage,
      truncated: retryChoice?.finish_reason === "length",
    };
  }

  if (!cleanedContent) {
    throw new NvidiaApiError(
      "AI returned an empty response. Please try again.",
      502,
      "AI_EMPTY_OR_TRUNCATED",
      true
    );
  }

  return {
    content: cleanedContent,
    finishReason,
    model: NVIDIA_NEMOTRON_MODEL,
    usage: data?.usage,
    truncated: finishReason === "length",
  };
}

/**
 * Streaming SSE completion against NVIDIA NIM Nemotron 3.5 Lightning 30B A3B.
 * Strictly discards delta.reasoning_content and any <think>...</think> tags.
 */
export async function streamWithNemotron(
  options: NemotronCompletionOptions,
  onDelta: (deltaText: string) => void
): Promise<{ finishReason: string | null; fullText: string }> {
  const reqId = options.requestId || crypto.randomBytes(4).toString("hex");
  const timeoutMs = options.timeoutMs ?? 30000;
  const body = buildRequestBody(options, true);
  const response = await fetchWithRetry(body, timeoutMs, 1, reqId);

  if (!response.body) {
    throw new NvidiaApiError("Streaming body unavailable from AI provider.", 502, "AI_UPSTREAM_ERROR", true);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let fullText = "";
  let finishReason: string | null = null;
  let insideThinkTag = false;

  const emitFilteredChunk = (chunk: string) => {
    if (!chunk) return;
    let remaining = chunk;
    while (remaining.length > 0) {
      if (insideThinkTag) {
        const closeIdx = remaining.toLowerCase().indexOf("</think>");
        if (closeIdx === -1) {
          return;
        }
        remaining = remaining.slice(closeIdx + "</think>".length);
        insideThinkTag = false;
      } else {
        const openIdx = remaining.toLowerCase().indexOf("<think>");
        if (openIdx === -1) {
          fullText += remaining;
          onDelta(remaining);
          return;
        }
        const before = remaining.slice(0, openIdx);
        if (before) {
          fullText += before;
          onDelta(before);
        }
        remaining = remaining.slice(openIdx + "<think>".length);
        insideThinkTag = true;
      }
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || !line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") continue;

      try {
        const parsed = JSON.parse(payload);
        const choice = Array.isArray(parsed?.choices) ? parsed.choices[0] : null;
        if (choice?.finish_reason) {
          finishReason = choice.finish_reason;
        }
        // Explicitly ignore choice?.delta?.reasoning_content
        const deltaContent = choice?.delta?.content;
        if (typeof deltaContent === "string" && deltaContent.length > 0) {
          emitFilteredChunk(deltaContent);
        }
      } catch {
        // Ignore partial SSE JSON lines
      }
    }
  }

  return { finishReason, fullText: stripThinkBlocks(fullText) };
}

/**
 * Safely parse JSON returned by Nemotron, stripping optional markdown code fences or prose wrappers.
 */
export function parseJsonObject(raw: string): any {
  let cleaned = stripThinkBlocks(raw).trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  }

  // Try direct parse first
  try {
    return JSON.parse(cleaned);
  } catch {
    // Attempt extracting outer JSON object if wrapped by stray text
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } catch {
        // fall through
      }
    }
    throw new NvidiaApiError(
      "AI returned an improperly formatted structured response. Please retry.",
      502,
      "AI_INVALID_OUTPUT",
      true
    );
  }
}

// ============================================================================
// STRICT STRUCTURED OUTPUT VALIDATORS
// ============================================================================

const ALLOWED_EMOTION_TAGS = new Set([
  "FOMO",
  "Greedy",
  "Fearful",
  "Disciplined",
  "Revenge",
  "Overconfident",
  "Patient",
  "Anxious",
]);

const ALLOWED_MISTAKE_TAGS = new Set([
  "Early Exit",
  "Late Exit",
  "Moved Stop Loss",
  "Oversized Position",
  "No Plan",
  "FOMO Entry",
  "Revenge Trade",
  "Ignored Signal",
  "Broke Rules",
]);

export function validateJournalEntryOutput(raw: any) {
  if (!raw || typeof raw !== "object") {
    throw new NvidiaApiError("Invalid journal structure returned by AI.", 502, "AI_INVALID_OUTPUT", true);
  }

  const entryReason = typeof raw.entryReason === "string" ? raw.entryReason.trim().slice(0, 600) : "";
  const exitReason = typeof raw.exitReason === "string" ? raw.exitReason.trim().slice(0, 600) : "";
  const lessonLearned = typeof raw.lessonLearned === "string" ? raw.lessonLearned.trim().slice(0, 500) : "";

  if (!entryReason || !exitReason || !lessonLearned) {
    throw new NvidiaApiError("AI journal entry missed required reflection fields.", 502, "AI_INVALID_OUTPUT", true);
  }

  const emotionTags = Array.isArray(raw.emotionTags)
    ? raw.emotionTags.filter((t: unknown) => typeof t === "string" && ALLOWED_EMOTION_TAGS.has(t)).slice(0, 3)
    : [];
  const mistakeTags = Array.isArray(raw.mistakeTags)
    ? raw.mistakeTags.filter((t: unknown) => typeof t === "string" && ALLOWED_MISTAKE_TAGS.has(t)).slice(0, 3)
    : [];

  const rawRating = Number(raw.disciplineRating);
  const disciplineRating = Number.isFinite(rawRating)
    ? Math.min(5, Math.max(1, Math.round(rawRating)))
    : 3;

  const notes = typeof raw.notes === "string" ? raw.notes.trim().slice(0, 800) : "";

  return {
    entryReason,
    exitReason,
    emotionTags: emotionTags.length > 0 ? emotionTags : ["Disciplined"],
    mistakeTags,
    lessonLearned,
    disciplineRating,
    notes,
  };
}

export function validateJournalSummaryOutput(raw: any) {
  if (!raw || typeof raw !== "object") {
    throw new NvidiaApiError("Invalid journal summary format returned by AI.", 502, "AI_INVALID_OUTPUT", true);
  }

  const summary = typeof raw.summary === "string" ? raw.summary.trim().slice(0, 1200) : "";
  const actionableFocus =
    typeof raw.actionableFocus === "string" ? raw.actionableFocus.trim().slice(0, 500) : "";

  const recurringPatterns = Array.isArray(raw.recurringPatterns)
    ? raw.recurringPatterns
        .filter((item: unknown) => typeof item === "string" && item.trim().length > 0)
        .map((item: string) => item.trim().slice(0, 300))
        .slice(0, 5)
    : [];

  const emotionalTriggers = Array.isArray(raw.emotionalTriggers)
    ? raw.emotionalTriggers
        .filter((item: unknown) => typeof item === "string" && item.trim().length > 0)
        .map((item: string) => item.trim().slice(0, 200))
        .slice(0, 5)
    : [];

  if (!summary || recurringPatterns.length === 0 || !actionableFocus) {
    throw new NvidiaApiError("AI journal summary missed required pattern insights.", 502, "AI_INVALID_OUTPUT", true);
  }

  return {
    summary,
    recurringPatterns,
    emotionalTriggers,
    actionableFocus,
  };
}

export function validateCoachLessonOutput(raw: any) {
  if (!raw || typeof raw !== "object") {
    throw new NvidiaApiError("Invalid lesson payload returned by AI.", 502, "AI_INVALID_OUTPUT", true);
  }

  const title = typeof raw.title === "string" ? raw.title.trim().slice(0, 160) : "";
  const problemAnalysis =
    typeof raw.problemAnalysis === "string" ? raw.problemAnalysis.trim().slice(0, 1200) : "";
  const coreConcept = typeof raw.coreConcept === "string" ? raw.coreConcept.trim().slice(0, 4000) : "";
  const exerciseTitle =
    typeof raw.exerciseTitle === "string" ? raw.exerciseTitle.trim().slice(0, 160) : "Execution Anchor";
  const exercisePrompt =
    typeof raw.exercisePrompt === "string" ? raw.exercisePrompt.trim().slice(0, 600) : "";
  const quizQuestion =
    typeof raw.quizQuestion === "string" ? raw.quizQuestion.trim().slice(0, 500) : "";
  const quizExplanation =
    typeof raw.quizExplanation === "string" ? raw.quizExplanation.trim().slice(0, 800) : "";

  const quizOptions = Array.isArray(raw.quizOptions)
    ? raw.quizOptions
        .filter((o: unknown) => typeof o === "string" && o.trim().length > 0)
        .map((o: string) => o.trim().slice(0, 250))
        .slice(0, 4)
    : [];

  const rawIdx = Number(raw.quizCorrectIndex);
  const quizCorrectIndex =
    Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < quizOptions.length ? rawIdx : 0;

  if (!title || !problemAnalysis || !coreConcept || quizOptions.length < 2 || !quizQuestion) {
    throw new NvidiaApiError("AI lesson missed required curriculum fields.", 502, "AI_INVALID_OUTPUT", true);
  }

  return {
    title,
    problemAnalysis,
    coreConcept,
    exerciseTitle,
    exercisePrompt: exercisePrompt || "Write one IF-THEN rule addressing your top execution leak.",
    quizQuestion,
    quizOptions,
    quizCorrectIndex,
    quizExplanation: quizExplanation || "Disciplined execution preserves long-term expectancy.",
  };
}

const ALLOWED_INSIGHT_CATEGORIES = new Set(["Risk", "Psychology", "Mistake", "Suggestion", "Trade"]);
const ALLOWED_SEVERITIES = new Set(["low", "medium", "high"]);

export function validateScorecardInsightsOutput(raw: any) {
  if (!raw || typeof raw !== "object") {
    throw new NvidiaApiError("Invalid scorecard format returned by AI.", 502, "AI_INVALID_OUTPUT", true);
  }

  const feedback = typeof raw.feedback === "string" ? raw.feedback.trim().slice(0, 1200) : "";
  const rawInsights = Array.isArray(raw.insights) ? raw.insights : [];

  const insights = rawInsights
    .filter((item: any) => item && typeof item.headline === "string" && typeof item.description === "string")
    .slice(0, 4)
    .map((item: any, idx: number) => {
      const category = ALLOWED_INSIGHT_CATEGORIES.has(item.category) ? item.category : "Psychology";
      const severity = ALLOWED_SEVERITIES.has(item.severity) ? item.severity : "medium";
      const confNum = Number(item.confidence);
      const confidence = Number.isFinite(confNum) ? Math.min(100, Math.max(1, Math.round(confNum))) : 85;
      return {
        id: `insight-${Date.now()}-${idx}`,
        category,
        headline: item.headline.trim().slice(0, 140),
        description: item.description.trim().slice(0, 600),
        severity,
        confidence,
      };
    });

  if (!feedback || insights.length === 0) {
    throw new NvidiaApiError("AI scorecard output lacked diagnostic insights.", 502, "AI_INVALID_OUTPUT", true);
  }

  return { insights, feedback };
}

const ALLOWED_INDICATORS = new Set(["RSI", "EMA", "SMA", "MACD", "Volume", "Price"]);
const ALLOWED_OPERATORS = new Set(["crosses above", "crosses below", "greater than", "less than"]);

function validateStrategyCondition(cond: any, idx: number, prefix: string) {
  if (!cond || typeof cond !== "object") return null;
  const indicator = ALLOWED_INDICATORS.has(cond.indicator) ? cond.indicator : null;
  const operator = ALLOWED_OPERATORS.has(cond.operator) ? cond.operator : null;
  if (!indicator || !operator) return null;

  const compareWith = cond.compareWith === "indicator" ? "indicator" : "value";
  const params =
    typeof cond.params === "string" && cond.params.trim()
      ? cond.params.trim().slice(0, 20)
      : indicator === "RSI"
      ? "14"
      : "20";

  let value = Number(cond.value);
  if (!Number.isFinite(value)) {
    value = indicator === "RSI" ? (prefix === "entry" ? 35 : 70) : 20;
  }
  if (indicator === "RSI") {
    value = Math.min(99, Math.max(1, value));
  }

  const compareIndicator =
    compareWith === "indicator" && typeof cond.compareIndicator === "string" && cond.compareIndicator.trim()
      ? cond.compareIndicator.trim().slice(0, 30)
      : compareWith === "indicator"
      ? "EMA 20"
      : undefined;

  return {
    id: `c-${Date.now()}-${prefix}-${idx}`,
    indicator,
    params,
    operator,
    compareWith,
    value,
    ...(compareIndicator ? { compareIndicator } : {}),
  };
}

export function validateStrategyOutput(raw: any) {
  if (!raw || typeof raw !== "object") {
    throw new NvidiaApiError("Invalid strategy object returned by AI.", 502, "AI_INVALID_OUTPUT", true);
  }

  const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 80) : "";
  const description = typeof raw.description === "string" ? raw.description.trim().slice(0, 300) : "";

  const rawSl = Number(raw.stopLossPercent);
  const rawTp = Number(raw.takeProfitPercent);
  const rawMaxPos = Number(raw.maxPositionSize);

  const stopLossPercent = Number.isFinite(rawSl) ? Math.min(25, Math.max(0.2, Number(rawSl.toFixed(2)))) : 2.0;
  const takeProfitPercent = Number.isFinite(rawTp) ? Math.min(100, Math.max(0.5, Number(rawTp.toFixed(2)))) : 4.5;
  const maxPositionSize = Number.isFinite(rawMaxPos)
    ? Math.min(5000000, Math.max(1000, Math.round(rawMaxPos)))
    : 100000;

  const entryConditions = Array.isArray(raw.entryConditions)
    ? raw.entryConditions
        .map((c: any, i: number) => validateStrategyCondition(c, i, "entry"))
        .filter(Boolean)
        .slice(0, 5)
    : [];

  const exitConditions = Array.isArray(raw.exitConditions)
    ? raw.exitConditions
        .map((c: any, i: number) => validateStrategyCondition(c, i, "exit"))
        .filter(Boolean)
        .slice(0, 5)
    : [];

  if (!name || entryConditions.length === 0 || exitConditions.length === 0) {
    throw new NvidiaApiError(
      "AI strategy generation could not produce valid entry/exit indicator rules. Please rephrase your prompt.",
      502,
      "AI_INVALID_OUTPUT",
      true
    );
  }

  return {
    name,
    description: description || `Automated technical ruleset for ${name}.`,
    stopLossPercent,
    takeProfitPercent,
    maxPositionSize,
    entryConditions,
    exitConditions,
  };
}

export function validateAnalyticsInsightsOutput(raw: any) {
  if (!raw || typeof raw !== "object") {
    throw new NvidiaApiError("Invalid analytics insight payload returned by AI.", 502, "AI_INVALID_OUTPUT", true);
  }

  const executiveSummary =
    typeof raw.executiveSummary === "string" ? raw.executiveSummary.trim().slice(0, 1200) : "";
  const nextSessionFocus =
    typeof raw.nextSessionFocus === "string" ? raw.nextSessionFocus.trim().slice(0, 500) : "";

  const strengths = Array.isArray(raw.strengths)
    ? raw.strengths
        .filter((s: unknown) => typeof s === "string" && s.trim().length > 0)
        .map((s: string) => s.trim().slice(0, 260))
        .slice(0, 4)
    : [];

  const improvementAreas = Array.isArray(raw.improvementAreas)
    ? raw.improvementAreas
        .filter((s: unknown) => typeof s === "string" && s.trim().length > 0)
        .map((s: string) => s.trim().slice(0, 260))
        .slice(0, 4)
    : [];

  if (!executiveSummary || !nextSessionFocus) {
    throw new NvidiaApiError("AI performance analysis missed required summary fields.", 502, "AI_INVALID_OUTPUT", true);
  }

  return {
    executiveSummary,
    strengths,
    improvementAreas,
    nextSessionFocus,
  };
}

// ============================================================================
// TOOL / FUNCTION CALL ALLOWLIST VALIDATOR (SAFETY GUARD)
// ============================================================================

const ALLOWLISTED_READONLY_TOOLS = new Set(["get_market_snapshot", "get_strategy_rules_help"]);

export function validateAllowedToolCall(toolName: unknown, args: unknown): { name: string; args: Record<string, unknown> } {
  if (typeof toolName !== "string" || !ALLOWLISTED_READONLY_TOOLS.has(toolName)) {
    throw new NvidiaApiError("Attempted execution of disallowed AI tool.", 400, "AI_BAD_REQUEST", false);
  }
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    return { name: toolName, args: {} };
  }
  return { name: toolName, args: args as Record<string, unknown> };
}
