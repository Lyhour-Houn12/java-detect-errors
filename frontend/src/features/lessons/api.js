import { analyzeCode } from '@/features/problems';
import { request } from '@/shared/request.js';

/** The lessons and what belongs to them. Each topic gets its number in its lesson, and how many there are. */
export async function getKnowledge() {
  const knowledge = await request('rules');
  const topics = knowledge.topics.map((topic) => {
    const all = knowledge.topics.filter((one) => one.lesson === topic.lesson);
    return { ...topic, number: all.indexOf(topic) + 1, total: all.length };
  });
  return { ...knowledge, topics };
}

const examples = new Map();

/** The analysis of an entry's own wrong code. It is kept, so opening the entry again is instant. */
export async function analyzeExample(entry, signal) {
  if (!examples.has(entry.id)) {
    const [result] = await analyzeCode(entry.broken_code, signal);
    examples.set(entry.id, result);
  }
  return examples.get(entry.id);
}
