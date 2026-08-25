import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getEventBySlug, getPackage } from './events.js';
import { validateField, validateParticipant, validateParticipants, validatePayment, validateShares } from './validation.js';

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

describe('validateShares', () => {
  const triple = getPackage(event, 'triple-room');
  const single = getPackage(event, 'single-room');

  it('accepts the divisions named in the assignment', () => {
    assert.deepEqual(validateShares([900, 900, 900], triple), {});
    assert.deepEqual(validateShares([1350, 1350, 0], triple), {});
    assert.deepEqual(validateShares([901, 900, 899], triple), {});
  });

  it('accepts the organizer paying the whole room', () => {
    assert.deepEqual(validateShares([2700, 0, 0], triple), {});
  });

  it('accepts a one-person room paid in full', () => {
    assert.deepEqual(validateShares([1000], single), {});
  });

  it('rejects a guest paying more than the organizer', () => {
    const errors = validateShares([899, 901, 900], triple);
    assert.match(errors['shares.1'], /more than your own share/);
    assert.match(errors['shares.2'], /more than your own share/);
    assert.equal(errors['shares.0'], undefined);
  });

  it('rejects the assignment example where a guest outpays the organizer', () => {
    const errors = validateShares([900, 1800, 0], triple);
    assert.match(errors['shares.1'], /more than your own share/);
    assert.equal(errors.shares, undefined);
  });

  it('rejects a total below the room price', () => {
    assert.match(validateShares([900, 900, 800], triple).shares, /add up to/);
  });

  it('reports both problems when a division is wrong in two ways', () => {
    const errors = validateShares([900, 1800, 100], triple);
    assert.match(errors['shares.1'], /more than your own share/);
    assert.match(errors.shares, /add up to/);
  });

  it('rejects amounts that are not whole numbers of at least zero', () => {
    assert.match(validateShares([900.5, 900, 899.5], triple)['shares.0'], /whole amount/);
    assert.match(validateShares([3000, -300, 0], triple)['shares.1'], /whole amount/);
    assert.match(validateShares([Number.NaN, 900, 900], triple)['shares.0'], /whole amount/);
  });

  it('rejects the wrong number of amounts', () => {
    assert.match(validateShares([1350, 1350], triple).shares, /each of the 3 guests/);
    assert.match(validateShares('900', triple).shares, /each of the 3 guests/);
  });
});

function isoDateYearsAgo(years, dayOffset = 0) {
  const today = new Date();
  const date = new Date(today.getFullYear() - years, today.getMonth(), today.getDate() + dayOffset);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

describe('minimum age', () => {
  it('accepts a guest who turns 18 today', () => {
    assert.equal(validateField(fieldByKey.birthDate, isoDateYearsAgo(18)), null);
  });

  it('rejects a guest who turns 18 tomorrow', () => {
    assert.equal(
      validateField(fieldByKey.birthDate, isoDateYearsAgo(18, 1)),
      'Every guest must be at least 18 years old.',
    );
  });

  it('rejects a guest who is clearly under age', () => {
    assert.equal(
      validateField(fieldByKey.birthDate, isoDateYearsAgo(12)),
      'Every guest must be at least 18 years old.',
    );
  });

  it('still reports a future birth date as a future date', () => {
    assert.equal(validateField(fieldByKey.birthDate, '2999-01-01'), 'Birth date cannot be in the future.');
  });
});

describe('validateParticipants', () => {
  const adult = {
    phone: '0500000001',
    idNumber: '000000001',
    email: 'guest@example.com',
    birthDate: '1990-01-01',
  };

  function validateThree(...participants) {
    return validateParticipants(event.participantFields, participants, 3);
  }

  it('accepts three different people', () => {
    const errors = validateThree(
      adult,
      { ...adult, phone: '0500000002', idNumber: '000000002', email: 'two@example.com' },
      { ...adult, phone: '0500000003', idNumber: '000000003', email: 'three@example.com' },
    );

    assert.deepEqual(errors, {});
  });

  it('rejects a repeated phone number on the later participant only', () => {
    const errors = validateThree(
      adult,
      { ...adult, idNumber: '000000002', email: 'two@example.com' },
      { ...adult, phone: '0500000003', idNumber: '000000003', email: 'three@example.com' },
    );

    assert.equal(errors['participants.1.phone'], 'Each guest needs their own phone number.');
    assert.equal(errors['participants.0.phone'], undefined);
  });

  it('rejects a repeated ID number', () => {
    const errors = validateThree(
      adult,
      { ...adult, phone: '0500000002', email: 'two@example.com' },
      { ...adult, phone: '0500000003', idNumber: '000000003', email: 'three@example.com' },
    );

    assert.equal(errors['participants.1.idNumber'], 'Each guest needs their own ID number.');
  });

  it('rejects a repeated email address', () => {
    const errors = validateThree(
      adult,
      { ...adult, phone: '0500000002', idNumber: '000000002' },
      { ...adult, phone: '0500000003', idNumber: '000000003', email: 'three@example.com' },
    );

    assert.equal(errors['participants.1.email'], 'Each guest needs their own email address.');
  });

  it('compares contact details past formatting and case', () => {
    const errors = validateThree(
      adult,
      { phone: '050-000-0001', idNumber: '000-000-002', email: 'two@example.com', birthDate: '1990-01-01' },
      { phone: '0500000003', idNumber: '000000003', email: 'GUEST@Example.com', birthDate: '1990-01-01' },
    );

    assert.equal(errors['participants.1.phone'], 'Each guest needs their own phone number.');
    assert.equal(errors['participants.2.email'], 'Each guest needs their own email address.');
  });

  it('does not report a duplicate on a field that is already invalid', () => {
    const errors = validateThree(
      { ...adult, phone: '' },
      { ...adult, phone: '', idNumber: '000000002', email: 'two@example.com' },
      { ...adult, phone: '0500000003', idNumber: '000000003', email: 'three@example.com' },
    );

    assert.equal(errors['participants.1.phone'], 'Phone number is required.');
  });

  it('allows a shared birth date, which is not a contact detail', () => {
    const errors = validateThree(
      adult,
      { ...adult, phone: '0500000002', idNumber: '000000002', email: 'two@example.com' },
      { ...adult, phone: '0500000003', idNumber: '000000003', email: 'three@example.com' },
    );

    assert.deepEqual(errors, {});
  });
});
