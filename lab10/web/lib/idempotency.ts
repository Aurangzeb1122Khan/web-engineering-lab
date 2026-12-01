import type { Feedback } from "@/lib/feedback";

type Entry = { fingerprint: string; item: Feedback };

// Stored on globalThis so Next.js dev hot-reload does not wipe the Map.
const g = globalThis as unknown as { __idempotencyStore?: Map<string, Entry> };
export const idempotencyStore: Map<string, Entry> = (g.__idempotencyStore ??=
  new Map<string, Entry>());