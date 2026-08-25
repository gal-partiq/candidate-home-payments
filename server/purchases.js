import { randomUUID } from 'node:crypto';
import { findEventBySlug, getPackage } from './events.js';
import { validateParticipant, validatePayment } from './validation.js';

const purchases = new Map();

function validationError(fields) {
  return {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
    message: 'Please correct the highlighted fields.',
    fields,
  };
}

function publicPurchase(purchase) {
  return {
    purchaseId: purchase.id,
    status: purchase.status,
    amountPaid: purchase.amountPaid,
    currency: purchase.currency,
    packageId: purchase.packageId,
    participantCount: purchase.participantCount,
    ticket: purchase.ticket,
  };
}

function sanitizedPurchase(purchase) {
  return {
    id: purchase.id,
    eventId: purchase.eventId,
    packageId: purchase.packageId,
    amountPaid: purchase.amountPaid,
    currency: purchase.currency,
    status: purchase.status,
    ticketId: purchase.ticket.id,
    createdAt: purchase.createdAt,
  };
}

function logState(label, purchase) {
  const snapshot = {
    label,
    purchase: sanitizedPurchase(purchase),
    purchases: [...purchases.values()].map(sanitizedPurchase),
  };
  console.log(JSON.stringify(snapshot));
}

export function createPurchase({ eventSlug, packageId, participant, payment }) {
  const event = findEventBySlug(eventSlug);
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

  if (Object.keys(fields).length > 0) {
    throw validationError(fields);
  }

  const createdAt = new Date().toISOString();
  const purchase = {
    id: randomUUID(),
    eventId: event.id,
    packageId: selectedPackage.id,
    participant: Object.fromEntries(
      event.participantFields.map((field) => [field.key, participant[field.key].trim()]),
    ),
    amountPaid: selectedPackage.price,
    currency: selectedPackage.currency,
    status: 'paid',
    participantCount: selectedPackage.participantCount,
    ticket: {
      id: randomUUID(),
      status: 'issued',
    },
    createdAt,
  };

  purchases.set(purchase.id, purchase);
  logState('purchase.created', purchase);
  return publicPurchase(purchase);
}

export function getPurchaseCount() {
  return purchases.size;
}

export function resetPurchases() {
  purchases.clear();
}
