import { readFeedback } from "@/lib/feedback";
import { submitFeedback } from "./actions";

export default async function FeedbackPage() {
  const items = await readFeedback();
  return (
    <main style={{ maxWidth: 600, margin: "2rem auto", padding: "0 1rem" }}>
      <h1>Feedback</h1>
      <form action={submitFeedback} style={{ display: "grid", gap: 8 }}>
        <input name="name" placeholder="Your name" maxLength={80} required />
        <textarea name="message" placeholder="Your message" maxLength={1000} required />
        <button type="submit">Send</button>
      </form>
      <ul>
        {[...items].reverse().map((i) => (
          <li key={i.id}><strong>{i.name}:</strong> {i.message}</li>
        ))}
      </ul>
    </main>
  );
}