import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { app } from './index.js';
import { resetPurchases } from './purchases.js';

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  resetPurchases();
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

describe('POST /api/purchases', () => {
  it('creates a purchase and does not echo card details', async () => {
    const response = await fetch(`${baseUrl}/api/purchases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventSlug: 'desert-night',
        packageId: 'single-room',
        participant: {
          phone: '0500000001',
          idNumber: '000000001',
          email: 'guest@example.com',
          birthDate: '1990-01-01',
        },
        payment: {
          cardholderName: 'Test User',
          cardNumber: '4242424242424242',
          expiry: '12/30',
          cvv: '123',
        },
      }),
    });
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.equal(body.status, 'paid');
    assert.equal(body.amountPaid, 1000);
    assert.equal(body.ticket.status, 'issued');
    assert.equal(body.payment, undefined);
    assert.equal(body.cardNumber, undefined);
  });

  it('returns field errors for invalid JSON payloads', async () => {
    const response = await fetch(`${baseUrl}/api/purchases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventSlug: 'desert-night',
        packageId: 'single-room',
        participant: { email: 'bad' },
        payment: {},
      }),
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.equal(body.error.fields['participant.email'], 'Enter a valid email address.');
    assert.equal(body.error.fields['payment.cardNumber'], 'Enter a 16-digit card number.');
  });
});
