import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';
import { app } from './index.js';
import { resetBookings } from './bookings.js';

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterEach(resetBookings);

after(async () => {
  resetBookings();
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

describe('GET /api/events/:slug', () => {
  it('returns the event schema used to render checkout', async () => {
    const response = await fetch(`${baseUrl}/api/events/desert-night`);
    const event = await response.json();

    assert.equal(response.status, 200);
    assert.equal(event.slug, 'desert-night');
    assert.equal(event.packages[0].id, 'single-room');
    assert.equal(event.packages[0].price, 1000);
    assert.deepEqual(
      event.participantFields.map((field) => field.key),
      ['phone', 'idNumber', 'email', 'birthDate'],
    );
  });

  it('returns 404 for an unknown event', async () => {
    const response = await fetch(`${baseUrl}/api/events/unknown`);
    const body = await response.json();

    assert.equal(response.status, 404);
    assert.equal(body.error.code, 'NOT_FOUND');
  });
});

const validPayment = {
  cardholderName: 'Test User',
  cardNumber: '4242424242424242',
  expiry: '12/30',
  cvv: '123',
};

function guest(index) {
  return {
    phone: `05000000${index}${index}`,
    idNumber: `00000000${index}`,
    email: `guest${index}@example.com`,
    birthDate: '1990-01-01',
  };
}

function post(path, body) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/bookings', () => {
  it('creates a completed one-person booking without echoing card details', async () => {
    const response = await post('/api/bookings', {
      eventSlug: 'desert-night',
      packageId: 'single-room',
      participants: [guest(1)],
      shares: [1000],
      payment: validPayment,
    });
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.equal(body.status, 'completed');
    assert.equal(body.amountPaid, 1000);
    assert.equal(body.participants[0].ticket.status, 'issued');
    assert.equal(body.payment, undefined);
    assert.equal(JSON.stringify(body).includes(validPayment.cardNumber), false);
  });

  it('creates a pending split booking with links for the guests who owe', async () => {
    const response = await post('/api/bookings', {
      eventSlug: 'desert-night',
      packageId: 'triple-room',
      participants: [guest(1), guest(2), guest(3)],
      shares: [900, 900, 900],
      payment: validPayment,
    });
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.equal(body.status, 'pending');
    assert.equal(body.amountRemaining, 1800);
    assert.match(body.participants[1].payPath, /^\/pay\//);
  });

  it('returns field errors for an invalid division', async () => {
    const response = await post('/api/bookings', {
      eventSlug: 'desert-night',
      packageId: 'triple-room',
      participants: [guest(1), guest(2), guest(3)],
      shares: [899, 901, 900],
      payment: validPayment,
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.match(body.error.fields['shares.1'], /more than your own share/);
  });

  it('returns field errors for invalid guest and card details', async () => {
    const response = await post('/api/bookings', {
      eventSlug: 'desert-night',
      packageId: 'single-room',
      participants: [{ email: 'bad' }],
      shares: [1000],
      payment: {},
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.error.fields['participants.0.email'], 'Enter a valid email address.');
    assert.equal(body.error.fields['payment.cardNumber'], 'Enter a 16-digit card number.');
  });

  it('rejects a non-object body', async () => {
    const response = await post('/api/bookings', ['not', 'an', 'object']);
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
  });
});

describe('booking and payment links', () => {
  async function createSplitBooking() {
    const response = await post('/api/bookings', {
      eventSlug: 'desert-night',
      packageId: 'triple-room',
      participants: [guest(1), guest(2), guest(3)],
      shares: [900, 900, 900],
      payment: validPayment,
    });
    return response.json();
  }

  it('walks the whole split journey to a completed booking', async () => {
    const booking = await createSplitBooking();

    const guestView = await fetch(`${baseUrl}/api${booking.participants[1].payPath}`);
    const guestBody = await guestView.json();
    assert.equal(guestView.status, 200);
    assert.equal(guestBody.amount, 900);
    assert.equal(guestBody.shareStatus, 'pending');

    const firstPayment = await post(`/api${booking.participants[1].payPath}`, { payment: validPayment });
    assert.equal(firstPayment.status, 200);
    assert.equal((await firstPayment.json()).shareStatus, 'paid');

    const midway = await fetch(`${baseUrl}/api/bookings/${booking.organizerToken}`);
    const midwayBody = await midway.json();
    assert.equal(midwayBody.status, 'pending');
    assert.equal(midwayBody.amountPaid, 1800);
    assert.deepEqual(
      midwayBody.participants.map((participant) => participant.shareStatus),
      ['paid', 'paid', 'pending'],
    );

    const lastPayment = await post(`/api${booking.participants[2].payPath}`, { payment: validPayment });
    assert.equal((await lastPayment.json()).bookingStatus, 'completed');

    const finished = await fetch(`${baseUrl}/api/bookings/${booking.organizerToken}`);
    const finishedBody = await finished.json();
    assert.equal(finishedBody.status, 'completed');
    assert.equal(finishedBody.amountRemaining, 0);
    assert.equal(
      finishedBody.participants.every((participant) => participant.ticket.status === 'issued'),
      true,
    );
  });

  it('returns 409 when a share is paid twice', async () => {
    const booking = await createSplitBooking();
    await post(`/api${booking.participants[1].payPath}`, { payment: validPayment });
    const second = await post(`/api${booking.participants[1].payPath}`, { payment: validPayment });

    assert.equal(second.status, 409);
    assert.equal((await second.json()).error.code, 'SHARE_ALREADY_PAID');
  });

  it('returns 404 for unknown tokens', async () => {
    const organizer = await fetch(`${baseUrl}/api/bookings/nope`);
    const share = await fetch(`${baseUrl}/api/pay/nope`);

    assert.equal(organizer.status, 404);
    assert.equal(share.status, 404);
    assert.equal((await share.json()).error.code, 'NOT_FOUND');
  });
});
