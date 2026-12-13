import { PlanError } from "@/lib/ai/errors";

const MAX_BYTES = 32 * 1024;

export async function readRequest(request: Request): Promise<unknown> {
  const headers = request.headers;
  const origin = headers.get("origin");
  const site = headers.get("sec-fetch-site");
  // Next can build request.url with its internal bind hostname. Compare the
  // browser's exact authority (including port) instead of that internal host.
  const url = new URL(request.url);
  const host = headers.get("host") ?? url.host;
  const protocol = process.env.VERCEL === "1" ? "https:" : url.protocol;
  if (origin !== `${protocol}//${host}` || (site && site !== "same-origin")) throw new PlanError(403);
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(headers.get("content-type") ?? "") ||
      headers.has("content-encoding") || !request.body) throw new PlanError(400);
  if (Number(headers.get("content-length")) > MAX_BYTES) throw new PlanError(413);

  const reader = request.body.getReader();
  const buffer = new Uint8Array(MAX_BYTES);
  let used = 0;
  let expired = false;
  const timeout = setTimeout(() => {
    expired = true;
    void reader.cancel().catch(() => {});
  }, 5000);
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (expired) throw new PlanError(400);
      if (done) break;
      if (used + value.length > MAX_BYTES) {
        void reader.cancel().catch(() => {});
        throw new PlanError(413);
      }
      buffer.set(value, used);
      used += value.length;
    }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, used)));
  } catch (error) {
    if (error instanceof PlanError) throw error;
    throw new PlanError(400);
  } finally {
    clearTimeout(timeout);
    reader.releaseLock();
  }
}
