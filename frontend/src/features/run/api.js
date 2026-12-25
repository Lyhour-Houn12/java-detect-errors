import { request, send } from '@/shared/request.js';

export const startRun = (code) => send('POST', 'runs', { code });
export const readRun = (id, from) => request(`runs/${id}?from=${from}`);
export const typeIntoRun = (id, text) => send('POST', `runs/${id}/input`, { text });
export const stopRun = (id) => request(`runs/${id}`, { method: 'DELETE' });
