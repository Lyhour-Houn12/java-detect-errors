const UNREACHABLE = 'unreachable';

/** Fails with a code; its text is under "errors" in the language files. */
async function request(path, options) {
  let response, body;
  try {
    response = await fetch(`/api/${path}`, options);
    body = response.status === 204 ? null : await response.json();
  } catch {
    throw new Error(UNREACHABLE);
  }
  if (!response.ok) throw new Error(body?.error ?? UNREACHABLE);
  return body;
}

const send = (method, path, body, signal) =>
  request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

const post = (path, body, signal) => send('POST', path, body, signal);

export const getExamples = async () => (await request('examples')).examples;
export const getKnowledge = () => request('rules');
export const analyzeCode = async (code, signal) =>
  (await post('analyze', { code }, signal)).results;
export const saveAnalysis = (code, name) => post('history', { code, name });
export const getHistory = async () => (await request('history')).history;
export const getAnalysis = (id) => request(`history/${id}`);
export const renameAnalysis = (id, name) => send('PATCH', `history/${id}`, { name });
export const deleteAnalysis = (id) => request(`history/${id}`, { method: 'DELETE' });

export const startRun = (code) => post('runs', { code });
export const readRun = (id, from) => request(`runs/${id}?from=${from}`);
export const typeIntoRun = (id, text) => post(`runs/${id}/input`, { text });
export const stopRun = (id) => request(`runs/${id}`, { method: 'DELETE' });
