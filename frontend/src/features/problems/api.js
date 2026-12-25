import { send } from '@/shared/request.js';

export const analyzeCode = async (code, signal) =>
  (await send('POST', 'analyze', { code }, signal)).results;
