export { formatMoney } from '../server/money.js';

export function formatEventWhen(iso) {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jerusalem',
  }).format(new Date(iso));
}

export function digitsOnly(value) {
  return value.replace(/\D/g, '');
}

export function formatCardNumber(value) {
  return digitsOnly(value).slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function formatExpiry(value) {
  const digits = digitsOnly(value).slice(0, 4);
  if (digits.length <= 2) {
    return digits;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function participantCountLabel(count) {
  return count === 1 ? '1 guest' : `${count} guests`;
}

export function parseAmount(value) {
  const trimmed = String(value).trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

export function participantLabel(index) {
  return index === 0 ? 'You (organizer)' : `Guest ${index + 1}`;
}

export function splitEvenly(price, participantCount) {
  const base = Math.floor(price / participantCount);
  const remainder = price - base * participantCount;
  return Array.from({ length: participantCount }, (_, index) =>
    String(index === 0 ? base + remainder : base));
}

/* Which guests are assigned more than the organizer, so the form can say so
   while the amounts are still being typed rather than only on submit. An
   amount nobody has entered yet is not a problem worth reporting. */
export function guestsOverOrganizer(amounts) {
  const organizerShare = parseAmount(amounts[0]);
  if (!Number.isInteger(organizerShare)) {
    return [];
  }

  return amounts.reduce((over, amount, index) => {
    const share = parseAmount(amount);
    if (index > 0 && Number.isInteger(share) && share > organizerShare) {
      over.push(index);
    }
    return over;
  }, []);
}
