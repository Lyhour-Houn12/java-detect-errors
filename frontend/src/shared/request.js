const UNREACHABLE = 'unreachable';

/** Fails with a code; its text is under "errors" in shared/i18n. */
export async function request(path, options) {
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

/** Sends `body` as JSON. */
export const send = (method, path, body, signal) =>
  request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
