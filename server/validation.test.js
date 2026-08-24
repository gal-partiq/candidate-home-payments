import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getEventBySlug } from './events.js';
import { validateField, validateParticipant, validatePayment } from './validation.js';

const event = getEventBySlug('desert-night');
const fieldByKey = Object.fromEntries(event.participantFields.map((field) => [field.key, field]));

describe('validateField', () => {
  it('requires configured fields', () => {
    assert.equal(validateField(fieldByKey.email, ''), 'Email address is required.');
  });

  it('accepts a valid email and rejects a malformed one', () => {
    assert.equal(validateField(fieldByKey.email, 'guest@example.com'), null);
    assert.equal(validateField(fieldByKey.email, 'not-an-email'), 'Enter a valid email address.');
  });

  it('accepts phone and ID digits with separators', () => {
    assert.equal(validateField(fieldByKey.phone, '050-000-0001'), null);
    assert.equal(validateField(fieldByKey.idNumber, '000-000-001'), null);
  });

  it('rejects phones that are too short', () => {
    assert.equal(validateField(fieldByKey.phone, '12345'), 'Enter a valid phone number.');
  });

  it('rejects a future birth date', () => {
    assert.equal(validateField(fieldByKey.birthDate, '2999-01-01'), 'Birth date cannot be in the future.');
  });

  it('rejects an impossible calendar date', () => {
    assert.equal(validateField(fieldByKey.birthDate, '2020-02-31'), 'Enter a valid birth date.');
  });

  it('accepts a past birth date', () => {
    assert.equal(validateField(fieldByKey.birthDate, '1990-01-01'), null);
  });
});

describe('validateParticipant', () => {
  it('validates extra fields from the event schema without hardcoded keys', () => {
    const fields = [
      ...event.participantFields,
      { key: 'fullName', type: 'text', label: 'Full name', required: true },
    ];

    const errors = validateParticipant(fields, {
      phone: '0500000001',
      idNumber: '000000001',
      email: 'guest@example.com',
      birthDate: '1990-01-01',
    });

    assert.equal(errors['participant.fullName'], 'Full name is required.');
    assert.equal(errors['participant.email'], undefined);
  });

  it('maps errors onto schema keys', () => {
    const errors = validateParticipant(event.participantFields, {
      phone: '1',
      email: 'bad',
    });

    assert.equal(errors['participant.phone'], 'Enter a valid phone number.');
    assert.equal(errors['participant.email'], 'Enter a valid email address.');
    assert.equal(errors['participant.idNumber'], 'ID number is required.');
    assert.equal(errors['participant.birthDate'], 'Birth date is required.');
  });
});

describe('validatePayment', () => {
  it('accepts a complete future-dated card', () => {
    const errors = validatePayment({
      cardholderName: 'Test User',
      cardNumber: '4242 4242 4242 4242',
      expiry: '12/30',
      cvv: '123',
    });

    assert.deepEqual(errors, {});
  });

  it('rejects expired and incomplete cards', () => {
    const errors = validatePayment({
      cardholderName: '',
      cardNumber: '1234',
      expiry: '01/20',
      cvv: '12',
    });

    assert.equal(errors['payment.cardholderName'], 'Cardholder name is required.');
    assert.equal(errors['payment.cardNumber'], 'Enter a 16-digit card number.');
    assert.equal(errors['payment.expiry'], 'Card expiry must be in the future.');
    assert.equal(errors['payment.cvv'], 'Enter a 3 or 4 digit CVV.');
  });
});
