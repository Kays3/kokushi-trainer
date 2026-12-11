import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

export const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";

/** Claude is used only when a credential is configured and offline mode is not forced. */
export function claudeEnabled(): boolean {
  if (process.env.KOKUSHI_OFFLINE === "1") return false;
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  client ??= new Anthropic();
  return client;
}

export class ClaudeRefusal extends Error {}

type Effort = "low" | "medium" | "high";

/**
 * One structured call. The system prompt is cached (it carries the case
 * JSON and stays byte-identical across turns). Server-side fallback is on,
 * so a policy decline on the main model is retried on the default fallback.
 */
export async function structuredCall<S extends z.ZodType>(opts: {
  system: string;
  messages: Anthropic.Beta.BetaMessageParam[];
  schema: S;
  effort: Effort;
  maxTokens?: number;
}): Promise<z.infer<S>> {
  const res = await getClient().beta.messages.parse({
    model: MODEL,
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

/** Map SDK errors to a short message the UI can show; never leaks the key. */
export function describeError(err: unknown): { status: number; message: string } {
  if (err instanceof ClaudeRefusal) return { status: 422, message: "Claude declined this request." };
  if (err instanceof Anthropic.AuthenticationError) return { status: 401, message: "Invalid or missing Anthropic API key." };
  if (err instanceof Anthropic.RateLimitError) return { status: 429, message: "Rate limited by the Claude API. Try again shortly." };
  if (err instanceof Anthropic.BadRequestError) return { status: 400, message: `Claude API rejected the request: ${err.message}` };
  if (err instanceof Anthropic.APIConnectionError) return { status: 503, message: "Could not reach the Claude API." };
  if (err instanceof Anthropic.APIError) return { status: 502, message: `Claude API error ${err.status ?? ""}`.trim() };
  return { status: 500, message: err instanceof Error ? err.message : "Unknown error" };
}
