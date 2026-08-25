import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  createBooking,
  getBookingByOrganizerToken,
  getBookingCount,
  getShareByPayToken,
  payShare,
  resetBookings,
} from './bookings.js';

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
    assert.equal(JSON.stringify(booking).includes(validPayment.cardNumber), false);
    assert.deepEqual(
      Object.keys(booking.participants[0].details).sort(),
      ['birthDate', 'email', 'idNumber', 'phone'],
    );
  });

  it('stores only the declared participant fields', () => {
    const booking = createBooking({
      eventSlug: 'desert-night',
      packageId: 'single-room',
      participants: [{ ...guest(1), cardNumber: '4242424242424242', role: 'admin' }],
      shares: [1000],
      payment: validPayment,
    });

    assert.deepEqual(
      Object.keys(booking.participants[0].details).sort(),
      ['birthDate', 'email', 'idNumber', 'phone'],
    );
    assert.equal(JSON.stringify(booking).includes('4242424242424242'), false);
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

function splitBooking() {
  return createBooking({
    eventSlug: 'desert-night',
    packageId: 'triple-room',
    participants: threeGuests,
    shares: [900, 900, 900],
    payment: validPayment,
  });
}

function tokenOf(booking, index) {
  return booking.participants[index].payPath.split('/').pop();
}

describe('getBookingByOrganizerToken', () => {
  it('returns the booking for a valid token', () => {
    const created = splitBooking();
    const found = getBookingByOrganizerToken(created.organizerToken);

    assert.equal(found.organizerToken, created.organizerToken);
    assert.equal(found.amountRemaining, 1800);
  });

  it('rejects an unknown token', () => {
    assert.throws(
      () => getBookingByOrganizerToken('not-a-token'),
      (error) => error.statusCode === 404 && error.code === 'NOT_FOUND',
    );
  });
});

describe('getShareByPayToken', () => {
  it('returns the guest view without the other guests details', () => {
    const booking = splitBooking();
    const share = getShareByPayToken(tokenOf(booking, 1));

    assert.equal(share.amount, 900);
    assert.equal(share.shareStatus, 'pending');
    assert.equal(share.totalPrice, 2700);
    assert.equal(share.amountRemaining, 1800);
    assert.equal(share.sharesOutstanding, 2);
    assert.equal(share.bookingStatus, 'pending');
    assert.equal(share.ticket, null);
    assert.equal(JSON.stringify(share).includes('guest1@example.com'), false);
    assert.equal(JSON.stringify(share).includes('guest3@example.com'), false);
  });

  it('rejects an unknown token', () => {
    assert.throws(
      () => getShareByPayToken('not-a-token'),
      (error) => error.statusCode === 404 && error.code === 'NOT_FOUND',
    );
  });

  it('rejects a missing or empty token instead of matching a participant with no token', () => {
    splitBooking();

    for (const badToken of [null, undefined, '']) {
      assert.throws(
        () => getShareByPayToken(badToken),
        (error) => error.statusCode === 404 && error.code === 'NOT_FOUND',
      );
    }
  });
});

describe('payShare', () => {
  it('marks the share paid and leaves the booking pending while money is missing', () => {
    const booking = splitBooking();
    const share = payShare({ payToken: tokenOf(booking, 1), payment: validPayment });

    assert.equal(share.shareStatus, 'paid');
    assert.equal(typeof share.paidAt, 'string');
    assert.equal(share.bookingStatus, 'pending');
    assert.equal(share.ticket, null);

    const organizerView = getBookingByOrganizerToken(booking.organizerToken);
    assert.equal(organizerView.amountPaid, 1800);
    assert.equal(organizerView.amountRemaining, 900);
    assert.deepEqual(
      organizerView.participants.map((participant) => participant.shareStatus),
      ['paid', 'paid', 'pending'],
    );
  });

  it('completes the booking and issues every ticket on the last payment', () => {
    const booking = splitBooking();
    payShare({ payToken: tokenOf(booking, 1), payment: validPayment });
    const lastShare = payShare({ payToken: tokenOf(booking, 2), payment: validPayment });

    assert.equal(lastShare.bookingStatus, 'completed');
    assert.equal(lastShare.ticket.status, 'issued');

    const organizerView = getBookingByOrganizerToken(booking.organizerToken);
    assert.equal(organizerView.status, 'completed');
    assert.equal(organizerView.amountRemaining, 0);
    assert.equal(organizerView.participants.length, 3);
    assert.equal(
      organizerView.participants.every((participant) => participant.ticket?.status === 'issued'),
      true,
    );
    assert.equal(
      new Set(organizerView.participants.map((participant) => participant.ticket.id)).size,
      3,
    );
  });

  it('keeps the link working after payment so the guest can see their ticket', () => {
    const booking = splitBooking();
    const payToken = tokenOf(booking, 1);
    payShare({ payToken, payment: validPayment });
    payShare({ payToken: tokenOf(booking, 2), payment: validPayment });

    const share = getShareByPayToken(payToken);
    assert.equal(share.shareStatus, 'paid');
    assert.equal(share.ticket.status, 'issued');
  });

  it('refuses to charge the same share twice', () => {
    const booking = splitBooking();
    const payToken = tokenOf(booking, 1);
    payShare({ payToken, payment: validPayment });

    assert.throws(
      () => payShare({ payToken, payment: validPayment }),
      (error) => error.statusCode === 409 && error.code === 'SHARE_ALREADY_PAID',
    );

    assert.equal(getBookingByOrganizerToken(booking.organizerToken).amountPaid, 1800);
  });

  it('rejects invalid card details without marking the share paid', () => {
    const booking = splitBooking();
    const payToken = tokenOf(booking, 1);

    assert.throws(
      () => payShare({ payToken, payment: { ...validPayment, cardNumber: '424242' } }),
      (error) => error.code === 'VALIDATION_ERROR' && error.fields['payment.cardNumber'] !== undefined,
    );

    assert.equal(getShareByPayToken(payToken).shareStatus, 'pending');
  });

  it('rejects an unknown token', () => {
    assert.throws(
      () => payShare({ payToken: 'not-a-token', payment: validPayment }),
      (error) => error.statusCode === 404,
    );
  });

  it('rejects a missing or empty token instead of matching a participant with no token', () => {
    splitBooking();

    for (const badToken of [null, undefined, '']) {
      assert.throws(
        () => payShare({ payToken: badToken, payment: validPayment }),
        (error) => error.statusCode === 404,
      );
    }
  });
});
