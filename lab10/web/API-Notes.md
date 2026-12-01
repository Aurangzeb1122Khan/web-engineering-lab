import { promises as fs } from "fs";
import path from "path";

export type Feedback = { id: number; name: string; message: string };

const DATA_DIR = path.join(process.cwd(), "data");
const FILE = path.join(DATA_DIR, "feedback.json");

export async function readFeedback(): Promise<Feedback[]> {
  try {
    const raw = await fs.readFile(FILE, "utf-8");
    return JSON.parse(raw) as Feedback[];
  } catch {
    return []; // file missing or empty -> no feedback yet
  }
}

export async function addFeedback(name: string, message: string): Promise<Feedback> {
  const items = await readFeedback();
  const id = items.reduce((max, i) => Math.max(max, i.id), 0) + 1;
  const item: Feedback = { id, name, message };
  items.push(item);
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(items, null, 2), "utf-8");
  return item;
}


## 6. Task 2: GET with offset pagination

Request: GET /api/feedback?limit=1&offset=0
Status: 200 OK
Body: (paste your real response)

Request: GET /api/feedback?limit=abc
Status: 400 Bad Request
Body: {"error":{"code":"INVALID_QUERY","message":"limit must be a whole number from 0 to 50."}}

## 7. Task 3: Cursor pagination

Cursor mode: ?limit=2&after=1 returns items with id > 1, ascending, and
page.nextCursor (last returned id, or null).
If both after and offset are sent: 400 INVALID_QUERY.

Evidence:
Request: GET /api/feedback?limit=2&after=1
Status: 200, Body: (paste real response)

Request: GET /api/feedback?after=2&offset=0
Status: 400, Body: (paste real response)

### Offset vs cursor after an insert
(Paste your before/after results.)
With offset, adding a new item shifted the newest-first list, so page 2
repeated an item already seen on page 1. With cursor, after=3 still meant
"items after id 3", so the insert did not cause a repeat or skip.
Order differs by design: offset is newest first, cursor is ID ascending.
## 8. Task 4: POST with validation and idempotency

Storage choice: POST reuses addFeedback from lib/feedback.ts, so API items
are saved in the same data/feedback.json as Lab 7. Lab 7 feedback stays
readable and the /feedback page shows API-created items. No separate data file.

Idempotency store: a process-local Map in lib/idempotency.ts,
key -> { fingerprint (trimmed name and message), item }.

Rules: key 1-100 visible ASCII (missing/invalid = 400), malformed JSON = 400,
field validation failure = 422, same key + different input = 409,
same key + same input = original item + Idempotency-Replayed: true.

(Evidence goes in Task 5.)

### Limitation
The Map is lost on restart, is not shared between app instances, and is not
safe for concurrent requests: two simultaneous requests with the same key can
both pass the "key not found" check before either stores it, creating two items.
Safe version: store keys in a shared database table with a UNIQUE constraint
on the key (insert-if-not-exists is atomic), save the result in the same
transaction as the new feedback row, and expire old keys with a TTL.


## 9. Task 5: Request/response evidence

| # | Case | Status | Selected headers | Body (short) |
|---|---|---|---|---|
| 1 | Create | 201 Created | Content-Type: application/json | {"id":N,"name":"Ava","message":"Helpful session"} |
| 2 | Replay | 201 Created | Idempotency-Replayed: true | same id N as case 1 |
| 3 | Conflict (same key, different message) | 409 | Content-Type: application/json | {"error":{"code":"IDEMPOTENCY_CONFLICT",...}} |
| 4 | Malformed JSON | 400 | | {"error":{"code":"MALFORMED_JSON",...}} |
| 5 | Empty name | 422 | | {"error":{"code":"VALIDATION_ERROR","message":"Name is required."}} |
| 6 | Message over 1000 chars | 422 | | {"error":{"code":"VALIDATION_ERROR","message":"Message must be at most 1000 characters."}} |
| 7 | No Idempotency-Key | 400 | | {"error":{"code":"INVALID_IDEMPOTENCY_KEY",...}} |
| 8 | GET after create + replay | 200 | | one Ava item only (no duplicate) |
| 9 | /feedback page | 200 | | Lab 7 messages and API message all shown |

Confirmed: the replay returned the same item and the collection contains
exactly one copy.
## 10. Limitation of the idempotency store

The store is a process-local Map. It is lost when the server restarts, it is
not shared between instances, and it is not safe for concurrent requests.
Two simultaneous requests with the same key can both find no entry and both
create an item, because the check and the save are separate steps.

For safe concurrent requests or multiple instances, I would need a shared
store such as a database table with a UNIQUE constraint on the key, so that
"insert the key if it does not exist" is atomic and only one request wins.
The new feedback row and the stored result should be saved in one
transaction. Old keys should expire after a set time (TTL).