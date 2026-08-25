import { randomUUID } from 'node:crypto';
import { findEventBySlug, getPackage } from './events.js';
import { collectBookingErrors } from './validation.js';

const bookings = new Map();

function validationError(fields) {
  return {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
    message: 'Please correct the highlighted fields.',
    fields,
  };
}

function amountPaid(booking) {
  return booking.participants
    .filter((participant) => participant.shareStatus === 'paid')
    .reduce((total, participant) => total + participant.amount, 0);
}

function publicParticipant(participant, index) {
  return {
    index,
    details: participant.details,
    amount: participant.amount,
    shareStatus: participant.shareStatus,
    payPath: participant.payToken ? `/pay/${participant.payToken}` : null,
    paidAt: participant.paidAt,
    ticket: participant.ticket,
  };
}

export function publicBooking(booking) {
  const paid = amountPaid(booking);
  return {
    organizerToken: booking.organizerToken,
    status: booking.status,
    packageId: booking.packageId,
    currency: booking.currency,
    totalPrice: booking.totalPrice,
    amountPaid: paid,
    amountRemaining: booking.totalPrice - paid,
    participants: booking.participants.map(publicParticipant),
    createdAt: booking.createdAt,
  };
}

function logState(label, booking) {
  console.log(JSON.stringify({
    label,
    booking: {
      id: booking.id,
      packageId: booking.packageId,
      status: booking.status,
      totalPrice: booking.totalPrice,
      amountPaid: amountPaid(booking),
      currency: booking.currency,
      shares: booking.participants.map((participant, index) => ({
        index,
        amount: participant.amount,
        shareStatus: participant.shareStatus,
      })),
    },
    bookingCount: bookings.size,
  }));
}

function completeIfFullyPaid(booking) {
  const settled = booking.participants.every(
    (participant) => participant.shareStatus === 'paid' || participant.shareStatus === 'not_required',
  );
  if (!settled || booking.status === 'completed') {
    return;
  }

  booking.status = 'completed';
  for (const participant of booking.participants) {
    participant.ticket = { id: randomUUID(), status: 'issued' };
  }
  logState('booking.completed', booking);
}

export function createBooking({ eventSlug, packageId, participants, shares, payment }) {
  const event = findEventBySlug(eventSlug);
  const { selectedPackage, fields } = collectBookingErrors({
    event,
    packageId,
    participants,
    shares,
    payment,
    getPackage,
  });

  if (Object.keys(fields).length > 0) {
    throw validationError(fields);
  }

  const createdAt = new Date().toISOString();
  const booking = {
    id: randomUUID(),
    eventId: event.id,
    packageId: selectedPackage.id,
    currency: selectedPackage.currency,
    totalPrice: selectedPackage.price,
    status: 'pending',
    organizerToken: randomUUID(),
    createdAt,
    participants: participants.map((participant, index) => ({
      details: Object.fromEntries(
        event.participantFields.map((field) => [field.key, participant[field.key].trim()]),
      ),
      amount: shares[index],
      shareStatus: shares[index] === 0 ? 'not_required' : 'pending',
      payToken: index > 0 && shares[index] > 0 ? randomUUID() : null,
      paidAt: null,
      ticket: null,
    })),
  };

  const organizer = booking.participants[0];
  organizer.shareStatus = 'paid';
  organizer.paidAt = createdAt;

  bookings.set(booking.id, booking);
  logState('booking.created', booking);
  completeIfFullyPaid(booking);

  return publicBooking(booking);
}

export function getBookingCount() {
  return bookings.size;
}

export function resetBookings() {
  bookings.clear();
}
