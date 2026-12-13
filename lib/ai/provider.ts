import "server-only";
import { createGoogle } from "@ai-sdk/google";
import { APICallError, generateText, NoObjectGeneratedError, Output } from "ai";
import { reserveQuota } from "@/lib/security/rate-limit";
import type { LiveConfig } from "./config";
import { contextFor, systemPrompt } from "./context";
import { PlanError } from "./errors";
import { outputSchema, type PlanRequest } from "./schemas";

export async function generatePlan(input: PlanRequest, request: Request, config: LiveConfig) {
  const deadline = AbortSignal.timeout(15000);
  const signal = AbortSignal.any([deadline, request.signal]);
  let attempted = false;
  let guardFailure: PlanError | undefined;
  const google = createGoogle({
    apiKey: config.GOOGLE_GENERATIVE_AI_API_KEY,
    fetch: async (url, init) => {
      if (attempted || typeof init?.body !== "string" ||
          new URL(String(url)).origin !== "https://generativelanguage.googleapis.com") throw new PlanError(503);
      attempted = true;
      try {
        // Conservative bound on the serialized request, including schema and system prompt.
        await reserveQuota(config, request, Buffer.byteLength(init.body, "utf8") + 512);
      } catch (error) {
        guardFailure = error instanceof PlanError ? error : new PlanError(503);
        throw guardFailure;
      }
      signal.throwIfAborted();
      return fetch(url, { ...init, redirect: "error", cache: "no-store", signal });
    },
  });
  try {
    const result = await generateText({
      model: google(config.AI_MODEL),
      output: Output.object({ schema: outputSchema(input.operation) }),
      system: systemPrompt(input.operation), prompt: JSON.stringify(contextFor(input)),
      maxRetries: 0, maxOutputTokens: config.AI_MAX_OUTPUT_TOKENS, abortSignal: signal,
    });
    return result.output;
  } catch (error) {
    if (guardFailure) throw guardFailure;
    if (signal.aborted) throw new PlanError(504);
    if (APICallError.isInstance(error) && error.statusCode === 429) throw new PlanError(429);
    if (APICallError.isInstance(error) && error.statusCode === 503) throw new PlanError(503, "BUSY");
    if (NoObjectGeneratedError.isInstance(error)) throw new PlanError(502, "FORMAT");
    throw new PlanError(503);
  }
}
