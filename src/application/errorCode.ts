/** Commands reject with `{ code }`. Anything else is reported with one generic code. */
export function errorCodeOf(error: unknown): string {
  const code = typeof error === "object" && error !== null ? (error as { code?: unknown }).code : undefined;
  return typeof code === "string" ? code : "unexpected-error";
}

export class InvalidResponseError extends Error {
  readonly code = "invalid-response";
}
