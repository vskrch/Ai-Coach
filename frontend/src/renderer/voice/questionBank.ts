// Local interviewer script for the free browser-voice practice mode.
// No model involved — templated questions per preset.question_types.

const BANK: Record<string, string[]> = {
  "system-design": [
    "Walk me through how you would design a URL shortener that handles a billion requests a day.",
    "How would you architect a real-time chat system for ten million users?",
    "Design a scalable notification service — what queues, retries, and delivery guarantees would you use?",
    "Our service needs to serve reads at p99 under 50ms. Talk me through caching, sharding, and database choices.",
    "How would you design a distributed rate limiter that is consistent enough for billing but fast enough for edge traffic?",
  ],
  behavioral: [
    "Tell me about a time you disagreed with a teammate on a technical decision. How did you resolve it?",
    "Describe a project that failed or went badly. What did you learn from it?",
    "Give me an example of when you had to push back on a deadline or scope.",
    "Tell me about a time you mentored or unblocked someone else on your team.",
    "What was your biggest mistake in the last year, and what changed because of it?",
    "Describe a situation where you had to work with ambiguity and make a decision without full information.",
  ],
  technical: [
    "Explain the difference between a mutex and a semaphore, with an example where you'd choose one over the other.",
    "How does a hash map work under the hood, and when would you implement your own?",
    "Walk me through what happens when you type a URL and press Enter — at the network layer.",
    "Explain the CAP theorem and give a real system trade-off you have made around it.",
    "How do you debug a slow query in production? Take me from symptom to root cause.",
  ],
  "project-deep-dive": [
    "Tell me about the most technically complex project you led. What made it hard?",
    "What was the architecture, and what would you do differently if you rebuilt it today?",
    "How did you prioritize features against tech debt on that project?",
    "What was the hardest bug you shipped, and how did you find it?",
  ],
  default: [
    "Tell me about yourself and your background.",
    "What are you looking for in your next role?",
    "Tell me about a recent project you're proud of.",
    "Where do you see your skills growing next?",
  ],
};

export function questionsFor(types: string[], maxCount: number): string[] {
  const selected = types.length ? types : ["default"];
  const pool = selected.flatMap((t) => BANK[t] ?? BANK.default);
  const unique: string[] = [];
  for (const q of pool) {
    if (!unique.includes(q)) unique.push(q);
    if (unique.length >= maxCount) break;
  }
  return unique;
}
