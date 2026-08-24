import { useEffect, useRef } from 'react';
import { formatEventWhen, formatMoney, participantCountLabel } from './format.js';

export function Confirmation({ event, purchase, participant, onReset }) {
  const headingRef = useRef(null);
  const eventPackage = event.packages.find((item) => item.id === purchase.packageId);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  if (!eventPackage) {
    return (
      <p className="banner banner-error" role="alert">
        The ticket was issued, but this package is no longer on the event.
      </p>
    );
  }

  return (
    <section className="confirmation" aria-labelledby="confirmation-heading">
      <p className="eyebrow">You&apos;re in</p>
      <h2 id="confirmation-heading" ref={headingRef} tabIndex={-1}>
        Ticket issued
      </h2>
      <p className="confirmation-lede">
        {formatMoney(purchase.amountPaid, purchase.currency)} paid for {event.name}. Keep this ticket
        with you on the night.
      </p>

      <article className="ticket" aria-label="Event ticket">
        <div className="ticket-main">
          <p className="ticket-kicker">Admit {participantCountLabel(purchase.participantCount)}</p>
          <h3>{event.name}</h3>
          <p>{formatEventWhen(event.date)}</p>
          <p>{event.venue.name}, {event.venue.city}</p>
          <p className="ticket-package">{eventPackage.name}</p>
        </div>
        <div className="ticket-side">
          <p className="ticket-id-label">Ticket</p>
          <p className="ticket-id">{purchase.ticket.id}</p>
          <div className="ticket-bars" aria-hidden="true" />
        </div>
      </article>

      <dl className="receipt">
        <div>
          <dt>Purchase reference</dt>
          <dd>{purchase.purchaseId}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>Paid · ticket {purchase.ticket.status}</dd>
        </div>
        <div>
          <dt>Guest</dt>
          <dd>{participant.email}</dd>
        </div>
      </dl>

      <button className="ghost" type="button" onClick={onReset}>
        Start another purchase
      </button>
    </section>
  );
}
