import { useEffect, useRef, useState } from 'react';
import { fetchShare, payShare } from './api.js';
import { emptyPayment, PaymentFields } from './fields.jsx';
import { formatMoney } from './format.js';
import { Ticket } from './Ticket.jsx';
import { validatePayment } from '../server/validation.js';

export function GuestPayment({ event, token }) {
  const [share, setShare] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [payment, setPayment] = useState(emptyPayment);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const headingRef = useRef(null);
  const errorRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchShare(token)
      .then((next) => {
        if (!cancelled) setShare(next);
      })
      .catch((error) => {
        if (!cancelled) setLoadError(error.message ?? 'This link is no longer valid.');
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (share) headingRef.current?.focus();
  }, [Boolean(share), share?.shareStatus]);

  useEffect(() => {
    if (formError) errorRef.current?.focus();
  }, [formError]);

  function updatePayment(key, value) {
    setPayment((current) => ({ ...current, [key]: value }));
    setFormError(null);
    setErrors((current) => {
      const next = { ...current };
      delete next[`payment.${key}`];
      return next;
    });
  }

  async function handleSubmit(submitEvent) {
    submitEvent.preventDefault();
    if (submitting) {
      return;
    }

    const nextErrors = validatePayment(payment);
    setErrors(nextErrors);
    setFormError(null);

    if (Object.keys(nextErrors).length > 0) {
      setFormError('Please correct the highlighted fields.');
      return;
    }

    setSubmitting(true);
    try {
      const nextShare = await payShare(token, payment);
      if (mountedRef.current) setShare(nextShare);
    } catch (error) {
      if (!mountedRef.current) return;
      setErrors(error.fields ?? {});
      setFormError(error.message ?? 'Payment could not be completed.');
      if (error.code === 'SHARE_ALREADY_PAID') {
        fetchShare(token)
          .then((next) => {
            if (mountedRef.current) setShare(next);
          })
          .catch(() => {});
      }
    } finally {
      if (mountedRef.current) setSubmitting(false);
    }
  }

  if (loadError) {
    return (
      <section className="panel load-error">
        <h1>This link is no longer valid</h1>
        <p role="alert">{loadError}</p>
      </section>
    );
  }

  if (!share) {
    return <p className="banner">Loading your share…</p>;
  }

  const eventPackage = event.packages.find((item) => item.id === share.packageId);
  const amountDue = formatMoney(share.amount, share.currency);

  if (share.shareStatus === 'paid') {
    return (
      <section className="booking" aria-labelledby="share-heading">
        <p className="eyebrow">Paid</p>
        <h2 id="share-heading" ref={headingRef} tabIndex={-1}>Your {amountDue} is paid</h2>
        <p className="confirmation-lede">
          {share.bookingStatus === 'completed'
            ? 'The room is fully paid. Your ticket is below.'
            : `Thanks. The room still needs ${formatMoney(share.amountRemaining, share.currency)} from the other guests — your ticket appears here once everyone has paid.`}
        </p>
        {share.ticket ? (
          <Ticket
            event={event}
            eventPackage={eventPackage}
            ticket={share.ticket}
            holderLabel="Your ticket"
          />
        ) : null}
      </section>
    );
  }

  return (
    <form className="checkout" onSubmit={handleSubmit} noValidate>
      <div className="checkout-main">
        <section className="package">
          <p className="eyebrow">You were invited to pay a share</p>
          <h2 ref={headingRef} tabIndex={-1}>{eventPackage?.name ?? 'Room'} at {event.name}</h2>
          <p>{eventPackage?.description}</p>
          <p className="package-meta">
            Room total {formatMoney(share.totalPrice, share.currency)}
            <span aria-hidden="true"> · </span>
            {formatMoney(share.amountRemaining, share.currency)} still to collect
          </p>
        </section>

        <PaymentFields
          payment={payment}
          errors={errors}
          disabled={submitting}
          onChange={updatePayment}
        />
      </div>

      <aside className="summary">
        <div className="summary-card">
          <h2>Your share</h2>
          <dl>
            <div className="summary-total">
              <dt>You pay</dt>
              <dd>{amountDue}</dd>
            </div>
          </dl>
          {formError ? (
            <p ref={errorRef} className="banner banner-error" role="alert" tabIndex={-1}>
              {formError}
            </p>
          ) : null}
          <button className="pay" type="submit" disabled={submitting}>
            {submitting ? 'Paying…' : `Pay ${amountDue}`}
          </button>
          <p className="summary-note">No account needed. Payment is simulated.</p>
        </div>
      </aside>
    </form>
  );
}
