import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchBooking } from './api.js';
import { formatMoney, participantLabel } from './format.js';
import { Ticket } from './Ticket.jsx';

const POLL_INTERVAL_MS = 5000;

function shareBadge(participant) {
  if (participant.shareStatus === 'paid') {
    return { className: 'badge badge-paid', text: 'Paid' };
  }
  if (participant.shareStatus === 'not_required') {
    return { className: 'badge', text: 'Nothing to pay' };
  }
  return { className: 'badge badge-pending', text: 'Waiting for payment' };
}

export function BookingStatus({ event, token }) {
  const [booking, setBooking] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const headingRef = useRef(null);

  const load = useCallback(
    (signal) =>
      fetchBooking(token)
        .then((next) => {
          if (signal.aborted) {
            return;
          }
          setBooking(next);
          setLoadError(null);
        })
        .catch((error) => {
          if (!signal.aborted) setLoadError(error.message ?? 'This booking could not be loaded.');
        }),
    [token],
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (!booking || booking.status === 'completed') {
      return undefined;
    }
    const controller = new AbortController();
    const timer = setInterval(() => load(controller.signal), POLL_INTERVAL_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [booking?.status, load]);

  useEffect(() => {
    if (booking) headingRef.current?.focus();
  }, [Boolean(booking)]);

  if (loadError) {
    return (
      <section className="panel load-error" aria-labelledby="booking-load-error-heading">
        <h1 id="booking-load-error-heading">This booking could not be loaded</h1>
        <p role="alert">{loadError}</p>
      </section>
    );
  }

  if (!booking) {
    return <p className="banner">Loading booking…</p>;
  }

  const eventPackage = event.packages.find((item) => item.id === booking.packageId);
  const waitingCount = booking.participants.filter((item) => item.shareStatus === 'pending').length;
  const complete = booking.status === 'completed';

  return (
    <section className="booking" aria-labelledby="booking-heading">
      <p className="eyebrow">{complete ? 'All paid' : 'Collecting payments'}</p>
      <h2
        id="booking-heading"
        ref={headingRef}
        tabIndex={-1}
        aria-live="polite"
        aria-atomic="true"
      >
        {complete
          ? 'The room is fully paid'
          : `${formatMoney(booking.amountPaid, booking.currency)} of ${formatMoney(booking.totalPrice, booking.currency)} collected`}
      </h2>
      <p className="confirmation-lede">
        {complete
          ? 'Every guest has a ticket below. Keep them handy on the night.'
          : `${formatMoney(booking.amountRemaining, booking.currency)} still to come from ${waitingCount === 1 ? '1 guest' : `${waitingCount} guests`}. Send each guest their link.`}
      </p>

      <ul className="share-list">
        {booking.participants.map((participant) => {
          const badge = shareBadge(participant);
          const label = participantLabel(participant.index);
          return (
            <li className="share-row" key={participant.index}>
              <div className="share-who">
                <p className="share-name">{label}</p>
                <p className="share-contact">{participant.details.email}</p>
              </div>
              <p className="share-amount">{formatMoney(participant.amount, booking.currency)}</p>
              <p className={badge.className}>{badge.text}</p>
              {participant.payPath && participant.shareStatus === 'pending' ? (
                <CopyLink path={participant.payPath} label={label} />
              ) : (
                <span />
              )}
            </li>
          );
        })}
      </ul>

      {complete ? (
        <div className="tickets">
          {booking.participants.map((participant) => (
            <Ticket
              key={participant.index}
              event={event}
              eventPackage={eventPackage}
              ticket={participant.ticket}
              holderLabel={participantLabel(participant.index)}
            />
          ))}
        </div>
      ) : null}

      <dl className="receipt">
        <div>
          <dt>Booking reference</dt>
          <dd>{booking.organizerToken}</dd>
        </div>
        <div>
          <dt>Room</dt>
          <dd>{eventPackage?.name ?? booking.packageId}</dd>
        </div>
      </dl>
    </section>
  );
}

function CopyLink({ path, label }) {
  const [copyState, setCopyState] = useState('idle');
  const revertTimer = useRef(null);
  const url = `${window.location.origin}${path}`;

  useEffect(() => () => clearTimeout(revertTimer.current), []);

  async function copy() {
    clearTimeout(revertTimer.current);
    try {
      await navigator.clipboard.writeText(url);
      setCopyState('copied');
      revertTimer.current = setTimeout(() => setCopyState('idle'), 2000);
    } catch {
      setCopyState('failed');
    }
  }

  const buttonText = { copied: 'Copied', failed: 'Copy failed', idle: 'Copy' }[copyState];

  return (
    <span className="copy-link">
      <input
        className="copy-input"
        type="text"
        value={url}
        readOnly
        aria-label={`Payment link for ${label}`}
      />
      <button className="ghost" type="button" onClick={copy}>
        {buttonText}
      </button>
      {copyState === 'failed' ? (
        <span className="copy-failed" role="alert">Copy the link from the box instead.</span>
      ) : null}
    </span>
  );
}
