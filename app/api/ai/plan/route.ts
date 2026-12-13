import { configuredMode, liveConfig } from "@/lib/ai/config";
import { PlanError, reply } from "@/lib/ai/errors";
import { demoPlan } from "@/lib/ai/fixtures";
import { generatePlan } from "@/lib/ai/provider";
import { requestSchema, validatedHome } from "@/lib/ai/schemas";
import { safetyMessage, validatePlan } from "@/lib/ai/validate";
import { readRequest } from "@/lib/security/request-guards";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const parsed = requestSchema.safeParse(await readRequest(request));
    if (!parsed.success) throw new PlanError(400);
    const input = parsed.data;
    const home = validatedHome(input, new Date());
    if (!home) throw new PlanError(400);
    const safety = safetyMessage(input.userInput);
    if (safety) return Response.json({ error: safety }, { status: 400, headers: { "Cache-Control": "no-store" } });
    const mode = configuredMode();
    const config = liveConfig();
    if (mode === "unavailable" || (mode === "live" && !config)) throw new PlanError(503);
    const output = config ? await generatePlan(input, request, config) : demoPlan(input);
    const proposal = validatePlan(output, input, home, mode);
    if (!proposal) throw new PlanError(502, "DETAILS");
    return reply(proposal);
  } catch (error) {
    return error instanceof PlanError ? reply(null, error.status, error.reason) : reply(null, 503);
  }
}
