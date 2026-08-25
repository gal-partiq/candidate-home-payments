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

export function createBooking(payload) {
  return fetch('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventSlug: EVENT_SLUG, ...payload }),
  }).then(readJson);
}

export function fetchBooking(organizerToken) {
  return fetch(`/api/bookings/${encodeURIComponent(organizerToken)}`).then(readJson);
}

export function fetchShare(payToken) {
  return fetch(`/api/pay/${encodeURIComponent(payToken)}`).then(readJson);
}

export function payShare(payToken, payment) {
  return fetch(`/api/pay/${encodeURIComponent(payToken)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payment }),
  }).then(readJson);
}
