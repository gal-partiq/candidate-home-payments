import { useEffect, useState } from 'react';
import { fetchEvent } from './api.js';
import { BookingStatus } from './BookingStatus.jsx';
import { Checkout } from './Checkout.jsx';
import { formatEventWhen } from './format.js';
import { GuestPayment } from './GuestPayment.jsx';
import { useRoute } from './router.js';

export default function App() {
  const [event, setEvent] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const route = useRoute();

  useEffect(() => {
    let cancelled = false;
    fetchEvent()
      .then((nextEvent) => {
        if (!cancelled) setEvent(nextEvent);
      })
      .catch((error) => {
        if (!cancelled) setLoadError(error.message ?? 'Could not load this event.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="page" style={themeVars(event)}>
      <header className="topbar">
        <p className="wordmark">nights</p>
        <p>Checkout</p>
      </header>

      <main>
        {loadError ? <LoadError message={loadError} /> : null}
        {!loadError && !event ? <p className="banner">Loading event…</p> : null}
        {event && !hasKnownFields(event) ? (
          <LoadError message="This event form is misconfigured." />
        ) : null}
        {event && hasKnownFields(event) ? (
          <>
            <EventHero event={event} compact={route.name !== 'checkout'} />
            {route.name === 'checkout' ? <Checkout event={event} /> : null}
            {route.name === 'booking' ? <BookingStatus key={route.token} event={event} token={route.token} /> : null}
            {route.name === 'pay' ? <GuestPayment key={route.token} event={event} token={route.token} /> : null}
            {route.name === 'not-found' ? <LoadError message="This link is no longer valid." /> : null}
          </>
        ) : null}
      </main>
    </div>
  );
}

function hasKnownFields(event) {
  return event.participantFields.every((field) => ['text', 'tel', 'email', 'date'].includes(field.type));
}

function themeVars(event) {
  if (!event?.theme) {
    return undefined;
  }

  return {
    '--accent': event.theme.accent,
    '--accent-soft': event.theme.accentSoft,
    '--ink': event.theme.ink,
  };
}

function EventHero({ event, compact = false }) {
  return (
    <section className={`hero${compact ? ' hero-compact' : ''}`} aria-labelledby="event-heading">
      <img src={event.image.src} alt={event.image.alt} />
      <div className="hero-copy">
        <p className="eyebrow">{event.venue.city}</p>
        <h1 id="event-heading">{event.name}</h1>
        <p className="hero-meta">
          <time dateTime={event.date}>{formatEventWhen(event.date)}</time>
          <span aria-hidden="true"> · </span>
          {event.venue.name}
        </p>
        {compact ? null : <p className="hero-desc">{event.description}</p>}
      </div>
    </section>
  );
}

function LoadError({ message }) {
  return (
    <section className="panel load-error" aria-labelledby="load-error-heading">
      <h1 id="load-error-heading">This event could not be loaded</h1>
      <p role="alert">{message}</p>
    </section>
  );
}
