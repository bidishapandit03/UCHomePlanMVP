import "server-only";
import { z } from "zod";

const limit = (max: number) => z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.int().positive().max(max));
const verifiedModels = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite"] as const;
const configSchema = z.object({
  AI_FREE_TIER_VERIFIED: z.literal("true"),
  AI_MODEL: z.enum(verifiedModels),
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().trim().min(1),
  AI_MAX_OUTPUT_TOKENS: limit(2500),
  AI_MAX_REQUESTS_PER_MINUTE: limit(60),
  AI_MAX_INPUT_TOKENS_PER_MINUTE: limit(1_000_000),
  AI_MAX_REQUESTS_PER_DAY: limit(500),
  RATE_LIMIT_SALT: z.string().trim().min(16),
  UPSTASH_REDIS_REST_URL: z.url({ protocol: /^https$/, hostname: /^[a-z0-9-]+\.upstash\.io$/ }),
  UPSTASH_REDIS_REST_TOKEN: z.string().trim().min(1),
});
export type LiveConfig = z.infer<typeof configSchema>;

export function liveConfig(): LiveConfig | null {
  if (process.env.AI_MODE !== "live") return null;
  return configSchema.safeParse(process.env).data ?? null;
}

export function configuredMode() {
  if (!process.env.AI_MODE || process.env.AI_MODE === "demo") return "demo";
  return liveConfig() ? "live" : "unavailable";
}
