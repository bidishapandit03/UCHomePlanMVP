export type BrowserStorageKind = "local" | "session";

export function getBrowserStorage(
  kind: BrowserStorageKind,
): Storage | null {
  if (typeof window === "undefined") return null;

  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}
