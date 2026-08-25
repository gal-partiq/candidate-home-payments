import { formatEventWhen } from './format.js';

export function Ticket({ event, eventPackage, ticket, holderLabel }) {
  return (
    <article className="ticket" aria-label={`Ticket for ${holderLabel}`}>
      <div className="ticket-main">
        <p className="ticket-kicker">{holderLabel}</p>
        <h3>{event.name}</h3>
        <p>{formatEventWhen(event.date)}</p>
        <p>{event.venue.name}, {event.venue.city}</p>
        <p className="ticket-package">{eventPackage?.name ?? 'Room'}</p>
      </div>
      <div className="ticket-side">
        <p className="ticket-id-label">Ticket</p>
        <p className="ticket-id">{ticket.id}</p>
        <div className="ticket-bars" aria-hidden="true" />
      </div>
    </article>
  );
}
