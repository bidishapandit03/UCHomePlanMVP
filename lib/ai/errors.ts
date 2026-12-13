const rejectionMessages = {
  FORMAT: "The AI returned an unreadable plan.",
  CONTENT: "The plan included unsupported or sensitive details.",
  FIELDS: "A suggestion contained invalid task details.",
  DUPLICATE: "The AI repeated a task. Check your existing plan before trying again.",
  STATE: "A suggestion conflicts with your saved home.",
  REFERENCE: "A suggestion cited an unknown home detail.",
  SCHEDULE: "A proposed date conflicts with your availability or event.",
  ASSET: "A suggestion didn’t match its saved appliance.",
  NEED: "A suggested chore couldn’t be linked to your request. Try naming the chore and room.",
  DATE: "The AI mentioned an unconfirmed date.",
  DETAILS: "A suggestion couldn’t be verified against your home details.",
  BUSY: "The AI service is briefly busy. Try again in a moment or continue planning manually.",
};
type Rejection = keyof typeof rejectionMessages;

export class PlanError extends Error {
  constructor(readonly status: number, readonly reason?: Rejection) { super("Planning request failed"); }
}

const messages: Record<number, string> = {
  400: "Check the date, household details and request. Use only fictional, non-personal information.",
  403: "Use the planner from this site.",
  413: "The household description is too large. Shorten it and try again.",
  429: "The free AI usage limit has been reached. Continue planning manually or try again later.",
  502: "The suggestions could not be validated. Your plan has not changed.",
  503: "AI planning is unavailable. You can continue planning manually.",
  504: "AI planning timed out. Your plan has not changed.",
};
export function reply(data: unknown, status = 200, reason?: Rejection) {
  const error = reason && reason === "BUSY" && status === 503 ? rejectionMessages.BUSY
    : reason && status === 502
      ? `${rejectionMessages[reason]} Your plan has not changed. (PLAN-${reason})` : messages[status];
  return Response.json(status === 200 ? data : { error }, {
    status, headers: { "Cache-Control": "no-store" },
  });
}
