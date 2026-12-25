import { analyzeCode } from '@/features/problems';
import { request } from '@/shared/request.js';

export const getKnowledge = () => request('rules');

const examples = new Map();

/** The analysis of an entry's own wrong code. It is kept, so opening the entry again is instant. */
export async function analyzeExample(entry, signal) {
  if (!examples.has(entry.id)) {
    const [result] = await analyzeCode(entry.broken_code, signal);
    examples.set(entry.id, result);
  }
  return examples.get(entry.id);
}
