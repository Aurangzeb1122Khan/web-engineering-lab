export function errorResponse(
  status: number,
  code: string,
  message: string,
  headers?: Record<string, string>
) {
  return Response.json({ error: { code, message } }, { status, headers });
}

// Parses a non-negative whole number from a query string value.
// Returns null if the text is not a valid whole number.
export function parseWholeNumber(text: string): number | null {
  if (!/^\d+$/.test(text)) return null;
  const n = Number(text);
  return Number.isSafeInteger(n) ? n : null;
}