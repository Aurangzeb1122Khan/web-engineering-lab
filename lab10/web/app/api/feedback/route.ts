import { readFeedback, addFeedback } from "@/lib/feedback";
import { errorResponse, parseWholeNumber } from "@/lib/api";
import { idempotencyStore } from "@/lib/idempotency";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;

  // limit
  let limit = DEFAULT_LIMIT;
  const limitText = params.get("limit");
  if (limitText !== null) {
    const parsed = parseWholeNumber(limitText);
    if (parsed === null || parsed > MAX_LIMIT) {
      return errorResponse(
        400,
        "INVALID_QUERY",
        `limit must be a whole number from 0 to ${MAX_LIMIT}.`
      );
    }
    limit = parsed;
  }

  const afterText = params.get("after");
  const offsetText = params.get("offset");

  // after and offset cannot be combined
  if (afterText !== null && offsetText !== null) {
    return errorResponse(
      400,
      "INVALID_QUERY",
      "Use either after (cursor) or offset, not both."
    );
  }

  const all = await readFeedback();

  // ---------- Cursor mode ----------
  if (afterText !== null) {
    const after = parseWholeNumber(afterText);
    if (after === null || after < 1) {
      return errorResponse(
        400,
        "INVALID_QUERY",
        "after must be a positive whole number (a feedback id)."
      );
    }

    const matching = all
      .filter((item) => item.id > after)
      .sort((a, b) => a.id - b.id); // ID ascending

    const data = matching.slice(0, limit);
    const hasMore = matching.length > limit;
    const nextCursor =
      hasMore && data.length > 0 ? data[data.length - 1].id : null;

    return Response.json({ data, page: { limit, hasMore, nextCursor } });
  }

  // ---------- Offset mode ----------
  let offset = 0;
  if (offsetText !== null) {
    const parsed = parseWholeNumber(offsetText);
    if (parsed === null) {
      return errorResponse(
        400,
        "INVALID_QUERY",
        "offset must be a non-negative whole number."
      );
    }
    offset = parsed;
  }

  const sorted = [...all].sort((a, b) => b.id - a.id); // newest first
  const data = sorted.slice(offset, offset + limit);
  const hasMore = offset + limit < sorted.length;

  return Response.json({ data, page: { limit, offset, hasMore } });
}



const KEY_PATTERN = /^[\x21-\x7E]{1,100}$/; // visible ASCII only, 1-100 chars
const MAX_NAME = 80;
const MAX_MESSAGE = 1000;

export async function POST(request: Request) {
  // 1. Idempotency-Key header
  const key = request.headers.get("Idempotency-Key");
  if (key === null || !KEY_PATTERN.test(key)) {
    return errorResponse(
      400,
      "INVALID_IDEMPOTENCY_KEY",
      "Idempotency-Key header is required: 1 to 100 visible ASCII characters."
    );
  }

  // 2. Parse JSON safely
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "MALFORMED_JSON", "Request body is not valid JSON.");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return errorResponse(400, "MALFORMED_JSON", "Request body must be a JSON object.");
  }

  // 3. Validate fields (trim first)
  const { name, message } = body as Record<string, unknown>;

  if (typeof name !== "string" || name.trim() === "") {
    return errorResponse(422, "VALIDATION_ERROR", "Name is required.");
  }
  if (name.trim().length > MAX_NAME) {
    return errorResponse(
      422,
      "VALIDATION_ERROR",
      `Name must be at most ${MAX_NAME} characters.`
    );
  }
  if (typeof message !== "string" || message.trim() === "") {
    return errorResponse(422, "VALIDATION_ERROR", "Message is required.");
  }
  if (message.trim().length > MAX_MESSAGE) {
    return errorResponse(
      422,
      "VALIDATION_ERROR",
      `Message must be at most ${MAX_MESSAGE} characters.`
    );
  }

  const cleanName = name.trim();
  const cleanMessage = message.trim();
  const fingerprint = JSON.stringify({ name: cleanName, message: cleanMessage });

  // 4. Idempotency check
  const existing = idempotencyStore.get(key);
  if (existing) {
    if (existing.fingerprint !== fingerprint) {
      return errorResponse(
        409,
        "IDEMPOTENCY_CONFLICT",
        "This Idempotency-Key was already used with a different request."
      );
    }
    return Response.json(existing.item, {
      status: 201,
      headers: { "Idempotency-Replayed": "true" },
    });
  }

  // 5. New key: create exactly one item
  const created = await addFeedback(cleanName, cleanMessage);
  const item = { id: created.id, name: created.name, message: created.message };
  idempotencyStore.set(key, { fingerprint, item });

  return Response.json(item, { status: 201 });
}