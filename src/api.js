export const EVENT_SLUG = 'desert-night';

async function readJson(response) {
  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error('The server returned an unexpected response.');
  }

  if (!response.ok) {
    const error = new Error(body?.error?.message ?? 'Request failed.');
    error.status = response.status;
    error.code = body?.error?.code;
    error.fields = body?.error?.fields;
    throw error;
  }

  return body;
}

export function fetchEvent() {
  return fetch(`/api/events/${EVENT_SLUG}`).then(readJson);
}

export function createPurchase(payload) {
  return fetch('/api/purchases', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventSlug: EVENT_SLUG, ...payload }),
  }).then(readJson);
}
