import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createBooking, getBookingCount, resetBookings } from './bookings.js';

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

const threeGuests = [guest(1), guest(2), guest(3)];

afterEach(() => {
  resetBookings();
});

describe('createBooking — one-person room', () => {
  it('completes immediately and issues a ticket', () => {
    const booking = createBooking({
      eventSlug: 'desert-night',
      packageId: 'single-room',
      participants: [guest(1)],
      shares: [1000],
      payment: validPayment,
    });

    assert.equal(booking.status, 'completed');
    assert.equal(booking.totalPrice, 1000);
    assert.equal(booking.amountPaid, 1000);
    assert.equal(booking.amountRemaining, 0);
    assert.equal(booking.currency, 'ILS');
    assert.equal(booking.participants.length, 1);
    assert.equal(booking.participants[0].shareStatus, 'paid');
    assert.equal(booking.participants[0].ticket.status, 'issued');
    assert.equal(booking.participants[0].payPath, null);
    assert.equal(typeof booking.organizerToken, 'string');
    assert.equal(getBookingCount(), 1);
  });

  it('never exposes the internal id or the card details', () => {
    const booking = createBooking({
      eventSlug: 'desert-night',
      packageId: 'single-room',
      participants: [guest(1)],
      shares: [1000],
      payment: validPayment,
    });

    assert.equal(booking.id, undefined);
    assert.equal(booking.payment, undefined);
    assert.equal(JSON.stringify(booking).includes('4242'), false);
  });
});

describe('createBooking — three-person room paid in full', () => {
  it('completes immediately and issues a ticket to every guest', () => {
    const booking = createBooking({
      eventSlug: 'desert-night',
      packageId: 'triple-room',
      participants: threeGuests,
      shares: [2700, 0, 0],
      payment: validPayment,
    });

    assert.equal(booking.status, 'completed');
    assert.equal(booking.amountPaid, 2700);
    assert.deepEqual(
      booking.participants.map((participant) => participant.shareStatus),
      ['paid', 'not_required', 'not_required'],
    );
    assert.equal(booking.participants.every((participant) => participant.ticket.status === 'issued'), true);
    assert.equal(booking.participants.every((participant) => participant.payPath === null), true);
  });
});

describe('createBooking — three-person room split', () => {
  it('stays pending with the organizer share paid and links for the guests who owe', () => {
    const booking = createBooking({
      eventSlug: 'desert-night',
      packageId: 'triple-room',
      participants: threeGuests,
      shares: [900, 900, 900],
      payment: validPayment,
    });

    assert.equal(booking.status, 'pending');
    assert.equal(booking.amountPaid, 900);
    assert.equal(booking.amountRemaining, 1800);
    assert.deepEqual(
      booking.participants.map((participant) => participant.shareStatus),
      ['paid', 'pending', 'pending'],
    );
    assert.equal(booking.participants[0].payPath, null);
    assert.match(booking.participants[1].payPath, /^\/pay\/[0-9a-f-]{36}$/);
    assert.notEqual(booking.participants[1].payPath, booking.participants[2].payPath);
    assert.equal(booking.participants.every((participant) => participant.ticket === null), true);
  });

  it('gives no payment link to a guest who owes nothing', () => {
    const booking = createBooking({
      eventSlug: 'desert-night',
      packageId: 'triple-room',
      participants: threeGuests,
      shares: [1350, 1350, 0],
      payment: validPayment,
    });

    assert.equal(booking.participants[2].shareStatus, 'not_required');
    assert.equal(booking.participants[2].payPath, null);
    assert.match(booking.participants[1].payPath, /^\/pay\//);
  });
});

describe('createBooking — rejected input', () => {
  it('rejects an unknown event or package', () => {
    assert.throws(
      () => createBooking({
        eventSlug: 'missing-event',
        packageId: 'triple-room',
        participants: threeGuests,
        shares: [900, 900, 900],
        payment: validPayment,
      }),
      (error) => error.code === 'VALIDATION_ERROR' && error.fields.eventSlug === 'Select a valid event.',
    );

    assert.throws(
      () => createBooking({
        eventSlug: 'desert-night',
        packageId: 'penthouse',
        participants: threeGuests,
        shares: [900, 900, 900],
        payment: validPayment,
      }),
      (error) => error.code === 'VALIDATION_ERROR' && error.fields.packageId === 'Select a valid room package.',
    );

    assert.equal(getBookingCount(), 0);
  });

  it('rejects an invalid division and stores nothing', () => {
    assert.throws(
      () => createBooking({
        eventSlug: 'desert-night',
        packageId: 'triple-room',
        participants: threeGuests,
        shares: [899, 901, 900],
        payment: validPayment,
      }),
      (error) => error.code === 'VALIDATION_ERROR' && /more than your own share/.test(error.fields['shares.1']),
    );

    assert.equal(getBookingCount(), 0);
  });

  it('reports bad guest details against the guest who has them', () => {
    assert.throws(
      () => createBooking({
        eventSlug: 'desert-night',
        packageId: 'triple-room',
        participants: [guest(1), { ...guest(2), email: 'bad' }, guest(3)],
        shares: [900, 900, 900],
        payment: validPayment,
      }),
      (error) =>
        error.code === 'VALIDATION_ERROR'
        && error.fields['participants.1.email'] === 'Enter a valid email address.'
        && error.fields['participants.0.email'] === undefined,
    );
  });

  it('rejects the wrong number of participants', () => {
    assert.throws(
      () => createBooking({
        eventSlug: 'desert-night',
        packageId: 'triple-room',
        participants: [guest(1), guest(2)],
        shares: [900, 900, 900],
        payment: validPayment,
      }),
      (error) => error.code === 'VALIDATION_ERROR' && /each of the 3 guests/.test(error.fields.participants),
    );
  });

  it('rejects invalid card details', () => {
    assert.throws(
      () => createBooking({
        eventSlug: 'desert-night',
        packageId: 'triple-room',
        participants: threeGuests,
        shares: [900, 900, 900],
        payment: { ...validPayment, cvv: '1' },
      }),
      (error) => error.fields['payment.cvv'] === 'Enter a 3 or 4 digit CVV.',
    );
  });
});
