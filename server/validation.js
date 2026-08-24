function isBlank(value) {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

function digitsOnly(value) {
  return value.replace(/\D/g, '');
}

function fieldMessage(field, fallback) {
  return field.validation?.message ?? fallback;
}

function validatePattern(value, field) {
  const pattern = field.validation?.pattern;
  if (!pattern) {
    return null;
  }

  if (!new RegExp(pattern).test(value)) {
    return fieldMessage(field, `Enter a valid ${field.label.toLowerCase()}.`);
  }

  return null;
}

function validateDigitCount(value, field) {
  const digits = digitsOnly(value);
  const minDigits = field.validation?.minDigits;
  const maxDigits = field.validation?.maxDigits;
  if (minDigits !== undefined && digits.length < minDigits) {
    return fieldMessage(field, `Enter a valid ${field.label.toLowerCase()}.`);
  }
  if (maxDigits !== undefined && digits.length > maxDigits) {
    return fieldMessage(field, `Enter a valid ${field.label.toLowerCase()}.`);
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

function validateDate(value, field) {
  const date = parseIsoDate(value);
  if (!date) {
    return `Enter a valid ${field.label.toLowerCase()}.`;
  }

  if (field.validation?.notFuture) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (date > today) {
      return fieldMessage(field, 'Date cannot be in the future.');
    }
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
    return `Enter a valid ${field.label.toLowerCase()}.`;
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

export function collectValidationErrors({ event, packageId, participant, payment, getPackage }) {
  const fields = {};
  if (!event) {
    fields.eventSlug = 'Select a valid event.';
  }

  const selectedPackage = event ? getPackage(event, packageId) : null;
  if (event && !selectedPackage) {
    fields.packageId = 'Select a valid room package.';
  }

  if (event) {
    Object.assign(fields, validateParticipant(event.participantFields, participant));
  }
  Object.assign(fields, validatePayment(payment));
  return { selectedPackage, fields };
}
