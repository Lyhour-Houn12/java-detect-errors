import { request, send } from '@/shared/request.js';

export const saveAnalysis = (code, name) =>
  send('POST', 'history', { code, name });
export const getHistory = async () => (await request('history')).history;
export const getAnalysis = (id) => request(`history/${id}`);
export const renameAnalysis = (id, name) =>
  send('PATCH', `history/${id}`, { name });
export const deleteAnalysis = (id) =>
  request(`history/${id}`, { method: 'DELETE' });
