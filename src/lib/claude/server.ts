import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

/**
 * Two interchangeable back-ends. OpenAI is used when OPENAI_API_KEY is set
 * (unless LLM_PROVIDER=anthropic); otherwise Anthropic. Both keys are read on
 * the server only.
 */
export type Provider = "openai" | "anthropic";

export function provider(): Provider | null {
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY);
  const hasAnthropic = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
  const pref = process.env.LLM_PROVIDER;
  if (pref === "anthropic" && hasAnthropic) return "anthropic";
  if (pref === "openai" && hasOpenAI) return "openai";
  if (hasOpenAI) return "openai";
  if (hasAnthropic) return "anthropic";
  return null;
}

const ANTHROPIC_MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-5.6";

/** The model the active provider will use, for display in settings. */
export function activeModel(): string | null {
  const p = provider();
  return p === "openai" ? OPENAI_MODEL : p === "anthropic" ? ANTHROPIC_MODEL : null;
}
/** Kept for existing imports. */
export const MODEL = ANTHROPIC_MODEL;

/** The model back-end is used only when a credential is configured and offline mode is not forced. */
export function claudeEnabled(): boolean {
  if (process.env.KOKUSHI_OFFLINE === "1") return false;
  return provider() !== null;
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  client ??= new Anthropic();
  return client;
}

export class ClaudeRefusal extends Error {}

/** An error from the OpenAI REST API, with its HTTP status. The message never contains the key. */
export class OpenAIError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type Effort = "low" | "medium" | "high";
type Msg = { role: "user" | "assistant"; content: string };

/**
 * One structured call. Output is validated against `schema` whichever
 * provider answers, so callers get the same typed result.
 */
export async function structuredCall<S extends z.ZodType>(opts: {
  system: string;
  messages: Msg[];
  schema: S;
  effort: Effort;
  maxTokens?: number;
}): Promise<z.infer<S>> {
  return provider() === "openai" ? openaiCall(opts) : anthropicCall(opts);
}

/** Anthropic: the system prompt is cached; server-side fallback retries a policy decline. */
async function anthropicCall<S extends z.ZodType>(opts: { system: string; messages: Msg[]; schema: S; effort: Effort; maxTokens?: number }): Promise<z.infer<S>> {
  const res = await getClient().beta.messages.parse({
    model: ANTHROPIC_MODEL,
    max_tokens: opts.maxTokens ?? 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
    output_config: { effort: opts.effort, format: betaZodOutputFormat(opts.schema) },
    messages: opts.messages,
  });
  if (res.stop_reason === "refusal") throw new ClaudeRefusal("model declined the request");
  if (res.parsed_output == null) throw new Error(`no structured output (stop_reason=${res.stop_reason})`);
  return res.parsed_output as z.infer<S>;
}

/** OpenAI Chat Completions with a JSON-schema response format, parsed with zod. */
async function openaiCall<S extends z.ZodType>(opts: { system: string; messages: Msg[]; schema: S; effort: Effort; maxTokens?: number }): Promise<z.infer<S>> {
  const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  let res: Response;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        messages: [{ role: "system", content: opts.system }, ...opts.messages],
        max_completion_tokens: opts.maxTokens ?? 8000,
        reasoning_effort: opts.effort,
        // Not strict: zod's optional fields are not allowed in strict mode. The reply is validated below instead.
        response_format: { type: "json_schema", json_schema: { name: "result", strict: false, schema: z.toJSONSchema(opts.schema) } },
      }),
    });
  } catch {
    throw new OpenAIError(503, "could not reach the OpenAI API");
  }
  const body = (await res.json().catch(() => null)) as {
    error?: { message?: string };
    choices?: { message?: { content?: string | null; refusal?: string | null }; finish_reason?: string }[];
  } | null;
  if (!res.ok) throw new OpenAIError(res.status, body?.error?.message ?? `HTTP ${res.status}`);
  const choice = body?.choices?.[0];
  if (choice?.message?.refusal) throw new ClaudeRefusal("model declined the request");
  const text = choice?.message?.content;
  if (!text) throw new Error(`no structured output (finish_reason=${choice?.finish_reason})`);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`model returned invalid JSON (finish_reason=${choice?.finish_reason})`);
  }
  const parsed = opts.schema.safeParse(json);
  if (!parsed.success) throw new Error("model output did not match the expected schema");
  return parsed.data as z.infer<S>;
}

/** Map provider errors to a short message the UI can show; never leaks a key. */
export function describeError(err: unknown): { status: number; message: string } {
  if (err instanceof ClaudeRefusal) return { status: 422, message: "The model declined this request." };
  if (err instanceof OpenAIError) {
    if (err.status === 401) return { status: 401, message: "Invalid or missing OpenAI API key." };
    if (err.status === 429) return { status: 429, message: `OpenAI API: ${err.message}` };
    if (err.status === 503) return { status: 503, message: "Could not reach the OpenAI API." };
    if (err.status >= 400 && err.status < 500) return { status: 400, message: `OpenAI API rejected the request: ${err.message}` };
    return { status: 502, message: `OpenAI API error ${err.status}` };
  }
  if (err instanceof Anthropic.AuthenticationError) return { status: 401, message: "Invalid or missing Anthropic API key." };
  if (err instanceof Anthropic.RateLimitError) return { status: 429, message: "Rate limited by the Claude API. Try again shortly." };
  if (err instanceof Anthropic.BadRequestError) return { status: 400, message: `Claude API rejected the request: ${err.message}` };
  if (err instanceof Anthropic.APIConnectionError) return { status: 503, message: "Could not reach the Claude API." };
  if (err instanceof Anthropic.APIError) return { status: 502, message: `Claude API error ${err.status ?? ""}`.trim() };
  return { status: 500, message: err instanceof Error ? err.message : "Unknown error" };
}
