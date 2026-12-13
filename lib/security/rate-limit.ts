import "server-only";
import { createHmac } from "node:crypto";
import { ipAddress } from "@vercel/functions";
import { Redis } from "@upstash/redis";
import type { LiveConfig } from "@/lib/ai/config";
import { PlanError } from "@/lib/ai/errors";

// Reserve the entire attempt atomically. Include the preceding minute bucket
// to conservatively cover rolling windows across minute boundaries.
const reserve = `
local function count(i) return tonumber(redis.call('GET', KEYS[i]) or '0') end
local function add(i, n, ttl)
  redis.call('INCRBY', KEYS[i], n)
  redis.call('EXPIRE', KEYS[i], ttl)
end
if count(1)+count(2)+1 > tonumber(ARGV[1]) or
   count(3)+count(4)+tonumber(ARGV[4]) > tonumber(ARGV[2]) or
   count(5)+1 > tonumber(ARGV[3]) or count(6)+count(7)+1 > 5 then return 0 end
add(1,1,130); add(3,ARGV[4],130); add(5,1,93600); add(6,1,130)
return 1`;

export async function reserveQuota(config: LiveConfig, request: Request, tokens: number) {
  if (tokens > config.AI_MAX_INPUT_TOKENS_PER_MINUTE) throw new PlanError(413);
  const ip = process.env.VERCEL === "1" ? ipAddress(request) : undefined;
  const hash = createHmac("sha256", config.RATE_LIMIT_SALT).update(ip || "unknown").digest("hex");
  const now = new Date();
  const minute = Math.floor(now.getTime() / 60000);
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(now);
  const keys = [`rpm:${minute}`, `rpm:${minute - 1}`, `tpm:${minute}`, `tpm:${minute - 1}`,
    `day:${day}`, `client:${hash}:${minute}`, `client:${hash}:${minute - 1}`].map(k => `uc:{gemini}:${k}`);
  const signal = AbortSignal.timeout(2000);
  const redis = new Redis({ url: config.UPSTASH_REDIS_REST_URL, token: config.UPSTASH_REDIS_REST_TOKEN,
    retry: false, signal, enableAutoPipelining: false, enableTelemetry: false });
  const allowed = await Promise.race([
    redis.eval(reserve, keys, [config.AI_MAX_REQUESTS_PER_MINUTE,
      config.AI_MAX_INPUT_TOKENS_PER_MINUTE, config.AI_MAX_REQUESTS_PER_DAY, tokens]),
    new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(new PlanError(503)), { once: true })),
  ]);
  if (allowed === 0) throw new PlanError(429);
  if (allowed !== 1) throw new PlanError(503);
}
