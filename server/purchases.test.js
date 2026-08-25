import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createPurchase, getPurchaseCount, resetPurchases } from './purchases.js';

const validPayment = {
  cardholderName: 'Test User',
  cardNumber: '4242424242424242',
  expiry: '12/30',
  cvv: '123',
};

const validParticipant = {
  phone: '0500000001',
  idNumber: '000000001',
  email: 'guest@example.com',
  birthDate: '1990-01-01',
};

afterEach(() => {
  resetPurchases();
});

describe('createPurchase', () => {
  it('stores a paid purchase with a server-owned price and issued ticket', () => {
    const purchase = createPurchase({
      eventSlug: 'desert-night',
      packageId: 'single-room',
      participant: validParticipant,
      payment: validPayment,
    });

    assert.equal(purchase.status, 'paid');
    assert.equal(purchase.amountPaid, 1000);
    assert.equal(purchase.currency, 'ILS');
    assert.equal(purchase.packageId, 'single-room');
    assert.equal(purchase.participantCount, 1);
    assert.equal(purchase.ticket.status, 'issued');
    assert.equal(typeof purchase.purchaseId, 'string');
    assert.equal(typeof purchase.ticket.id, 'string');
    assert.equal(getPurchaseCount(), 1);
    assert.equal(purchase.payment, undefined);
    assert.equal(purchase.participant, undefined);
  });

  it('ignores a client-supplied amount', () => {
    const purchase = createPurchase({
      eventSlug: 'desert-night',
      packageId: 'single-room',
      participant: validParticipant,
      payment: validPayment,
      amountPaid: 1,
    });

    assert.equal(purchase.amountPaid, 1000);
  });

  it('rejects an unknown event or package', () => {
    assert.throws(
      () =>
        createPurchase({
          eventSlug: 'missing-event',
          packageId: 'single-room',
          participant: validParticipant,
          payment: validPayment,
        }),
      (error) => error.code === 'VALIDATION_ERROR' && error.fields.eventSlug === 'Select a valid event.',
    );

    assert.throws(
      () =>
        createPurchase({
          eventSlug: 'desert-night',
          packageId: 'unknown-package',
          participant: validParticipant,
          payment: validPayment,
        }),
      (error) => error.code === 'VALIDATION_ERROR' && error.fields.packageId === 'Select a valid room package.',
    );
  });

  it('rejects invalid participant and payment fields together', () => {
    assert.throws(
      () =>
        createPurchase({
          eventSlug: 'desert-night',
          packageId: 'single-room',
          participant: { ...validParticipant, email: 'bad' },
          payment: { ...validPayment, cvv: '1' },
        }),
      (error) =>
        error.code === 'VALIDATION_ERROR'
        && error.fields['participant.email'] === 'Enter a valid email address.'
        && error.fields['payment.cvv'] === 'Enter a 3 or 4 digit CVV.',
    );

    assert.equal(getPurchaseCount(), 0);
  });
});
