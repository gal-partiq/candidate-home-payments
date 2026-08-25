import { formatMoney } from './money.js';

function isBlank(value) {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

function digitsOnly(value) {
  return value.replace(/\D/g, '');
}

function fieldMessage(field, fallback) {
  return field.validation?.message ?? fallback;
}

/* A label mid-sentence reads as prose, except where it starts with an acronym
   that has to keep its capitals: "phone number", but "ID number". */
function labelInSentence(label) {
  return /^\p{Lu}\p{Lu}/u.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1);
}

function validatePattern(value, field) {
  const pattern = field.validation?.pattern;
  if (!pattern) {
    return null;
  }

  if (!new RegExp(pattern).test(value)) {
    return fieldMessage(field, `Enter a valid ${labelInSentence(field.label)}.`);
  }

  return null;
}

function validateDigitCount(value, field) {
  const digits = digitsOnly(value);
  const minDigits = field.validation?.minDigits;
  const maxDigits = field.validation?.maxDigits;
  if (minDigits !== undefined && digits.length < minDigits) {
    return fieldMessage(field, `Enter a valid ${labelInSentence(field.label)}.`);
  }
  if (maxDigits !== undefined && digits.length > maxDigits) {
    return fieldMessage(field, `Enter a valid ${labelInSentence(field.label)}.`);
  }
  return null;
}

function validateEmail(value, field) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return fieldMessage(field, 'Enter a valid email address.');
  }
  return validatePattern(value, field);
}

function validateTel(value, field) {
  return validateDigitCount(value, field) ?? validatePattern(value, field);
}

function validateText(value, field) {
  return validateDigitCount(value, field) ?? validatePattern(value, field);
}

function parseIsoDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }

  return date;
}

function startOfToday() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

function isoDate(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function ageOn(birthDate, day) {
  const years = day.getFullYear() - birthDate.getFullYear();
  const beforeBirthday = day.getMonth() < birthDate.getMonth()
    || (day.getMonth() === birthDate.getMonth() && day.getDate() < birthDate.getDate());
  return beforeBirthday ? years - 1 : years;
}

/* The date input's own `max`, so the picker cannot offer a date the server will
   reject. A minimum age implies the date is in the past, so it wins over
   notFuture. */
export function latestAllowedDate(field) {
  const { notFuture, minAge } = field.validation ?? {};
  if (minAge !== undefined) {
    const today = startOfToday();
    return isoDate(new Date(today.getFullYear() - minAge, today.getMonth(), today.getDate()));
  }
  if (notFuture) {
    return isoDate(startOfToday());
  }
  return undefined;
}

function validateDate(value, field) {
  const date = parseIsoDate(value);
  if (!date) {
    return `Enter a valid ${labelInSentence(field.label)}.`;
  }

  const today = startOfToday();
  if (field.validation?.notFuture && date > today) {
    return fieldMessage(field, 'Date cannot be in the future.');
  }

  const minAge = field.validation?.minAge;
  if (minAge !== undefined && ageOn(date, today) < minAge) {
    return `Every guest must be at least ${minAge} years old.`;
  }

  return null;
}

const fieldValidators = {
  email: validateEmail,
  tel: validateTel,
  text: validateText,
  date: validateDate,
};

export function validateField(field, rawValue) {
  if (isBlank(rawValue)) {
    return field.required ? `${field.label} is required.` : null;
  }
  if (typeof rawValue !== 'string') {
    return `Enter a valid ${labelInSentence(field.label)}.`;
  }

  const validator = fieldValidators[field.type];
  if (!validator) {
    throw {
      statusCode: 500,
      code: 'CONFIG_ERROR',
      message: `Unknown field type: ${field.type}`,
    };
  }

  return validator(rawValue.trim(), field);
}

export function validateParticipant(fields, participant) {
  if (!participant || typeof participant !== 'object' || Array.isArray(participant)) {
    return { participant: 'Enter the participant details.' };
  }

  const errors = {};
  for (const field of fields) {
    const error = validateField(field, participant[field.key]);
    if (error) {
      errors[`participant.${field.key}`] = error;
    }
  }
  return errors;
}

/* Two people cannot share a phone number, an ID number or an email address, so
   comparing them has to see past how they were typed. */
function comparableValue(value, field) {
  const trimmed = value.trim();
  return field.validation?.minDigits !== undefined || field.validation?.maxDigits !== undefined
    ? digitsOnly(trimmed)
    : trimmed.toLowerCase();
}

function findDuplicates(fields, participants, errors) {
  const duplicates = {};

  for (const field of fields.filter((item) => item.validation?.unique)) {
    const seen = new Set();
    participants.forEach((participant, index) => {
      const value = participant?.[field.key];
      // A value the field's own rules already rejected is not worth comparing.
      if (typeof value !== 'string' || errors[`participants.${index}.${field.key}`]) {
        return;
      }

      const comparable = comparableValue(value, field);
      if (seen.has(comparable)) {
        duplicates[`participants.${index}.${field.key}`] =
          `Each guest needs their own ${labelInSentence(field.label)}.`;
      }
      seen.add(comparable);
    });
  }

  return duplicates;
}

export function validateParticipants(fields, participants, participantCount) {
  if (!Array.isArray(participants) || participants.length !== participantCount) {
    return { participants: `Enter details for each of the ${participantCount} guests.` };
  }

  const errors = {};
  participants.forEach((participant, index) => {
    for (const [key, message] of Object.entries(validateParticipant(fields, participant))) {
      errors[key.replace(/^participant/, `participants.${index}`)] = message;
    }
  });

  return { ...errors, ...findDuplicates(fields, participants, errors) };
}

export function validateShares(shares, selectedPackage) {
  const { participantCount, price, currency } = selectedPackage;

  if (!Array.isArray(shares) || shares.length !== participantCount) {
    return { shares: `Enter an amount for each of the ${participantCount} guests.` };
  }

  const errors = {};
  shares.forEach((share, index) => {
    if (!Number.isInteger(share) || share < 0) {
      errors[`shares.${index}`] = 'Enter a whole amount of 0 or more.';
    }
  });

  if (Object.keys(errors).length > 0) {
    return errors;
  }

  const total = shares.reduce((sum, share) => sum + share, 0);
  if (total !== price) {
    errors.shares = `The amounts must add up to ${formatMoney(price, currency)}. They currently add up to ${formatMoney(total, currency)}.`;
  }

  const organizerShare = shares[0];
  shares.forEach((share, index) => {
    if (index > 0 && share > organizerShare) {
      errors[`shares.${index}`] =
        `This is more than your own share of ${formatMoney(organizerShare, currency)}. You must pay at least as much as every guest.`;
    }
  });

  return errors;
}

function validateCardNumber(cardNumber) {
  if (typeof cardNumber !== 'string' || digitsOnly(cardNumber).length !== 16) {
    return 'Enter a 16-digit card number.';
  }
  return null;
}

function validateExpiry(expiry) {
  if (typeof expiry !== 'string' || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
    return 'Enter expiry as MM/YY.';
  }

  const [month, year] = expiry.split('/').map(Number);
  const endOfMonth = new Date(2000 + year, month, 0, 23, 59, 59);
  if (endOfMonth < new Date()) {
    return 'Card expiry must be in the future.';
  }
  return null;
}

function validateCvv(cvv) {
  if (typeof cvv !== 'string' || !/^\d{3,4}$/.test(cvv)) {
    return 'Enter a 3 or 4 digit CVV.';
  }
  return null;
}

export function validatePayment(payment) {
  if (!payment || typeof payment !== 'object' || Array.isArray(payment)) {
    return { payment: 'Enter the payment details.' };
  }

  const errors = {};
  if (isBlank(payment.cardholderName) || typeof payment.cardholderName !== 'string') {
    errors['payment.cardholderName'] = 'Cardholder name is required.';
  }

  const cardError = validateCardNumber(payment.cardNumber);
  if (cardError) errors['payment.cardNumber'] = cardError;

  const expiryError = validateExpiry(payment.expiry);
  if (expiryError) errors['payment.expiry'] = expiryError;

  const cvvError = validateCvv(payment.cvv);
  if (cvvError) errors['payment.cvv'] = cvvError;

  return errors;
}

export function collectBookingErrors({ event, packageId, participants, shares, payment, getPackage }) {
  const fields = {};
  if (!event) {
    fields.eventSlug = 'Select a valid event.';
  }

  const selectedPackage = event ? getPackage(event, packageId) : null;
  if (event && !selectedPackage) {
    fields.packageId = 'Select a valid room package.';
  }

  if (selectedPackage) {
    Object.assign(fields, validateParticipants(
      event.participantFields,
      participants,
      selectedPackage.participantCount,
    ));
    Object.assign(fields, validateShares(shares, selectedPackage));
  }

  Object.assign(fields, validatePayment(payment));
  return { selectedPackage, fields };
}
