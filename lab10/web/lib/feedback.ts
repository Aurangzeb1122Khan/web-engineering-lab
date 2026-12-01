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