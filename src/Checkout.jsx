import { useEffect, useRef, useState } from 'react';
import { createPurchase } from './api.js';
import { emptyParticipant, emptyPayment, PaymentFields, SchemaField } from './fields.jsx';
import { formatMoney, participantCountLabel } from './format.js';
import { validateParticipant, validatePayment } from '../server/validation.js';

export function Checkout({ event, onPaid }) {
  const selectedPackage = event.packages[0];
  const [participant, setParticipant] = useState(() => emptyParticipant(event.participantFields));
  const [payment, setPayment] = useState(emptyPayment);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const errorRef = useRef(null);

  useEffect(() => {
    if (formError) {
      errorRef.current?.focus();
    }
  }, [formError]);

  if (!selectedPackage) {
    return <p className="banner banner-error" role="alert">This event has no room package to buy.</p>;
  }

  function clearError(path) {
    setFormError(null);
    setErrors((current) => {
      const next = { ...current };
      delete next[path];
      return next;
    });
  }

  function updateParticipant(key, value) {
    setParticipant((current) => ({ ...current, [key]: value }));
    clearError(`participant.${key}`);
  }

  function updatePayment(key, value) {
    setPayment((current) => ({ ...current, [key]: value }));
    clearError(`payment.${key}`);
  }

  async function handleSubmit(submitEvent) {
    submitEvent.preventDefault();
    if (submitting) {
      return;
    }

    const nextErrors = {
      ...validateParticipant(event.participantFields, participant),
      ...validatePayment(payment),
    };
    setErrors(nextErrors);
    setFormError(null);

    if (Object.keys(nextErrors).length > 0) {
      setFormError('Please correct the highlighted fields.');
      return;
    }

    setSubmitting(true);
    try {
      const purchase = await createPurchase({
        packageId: selectedPackage.id,
        participant,
        payment,
      });
      onPaid({ purchase, participant });
    } catch (error) {
      setErrors(error.fields ?? {});
      setFormError(error.message ?? 'Payment could not be completed.');
    } finally {
      setSubmitting(false);
    }
  }

  const total = formatMoney(selectedPackage.price, selectedPackage.currency);

  return (
    <form className="checkout" onSubmit={handleSubmit} noValidate>
      <div className="checkout-main">
        <PackageCard eventPackage={selectedPackage} />

        <fieldset className="panel">
          <legend>Your details</legend>
          <p className="panel-lede">Needed for this booking and the ticket.</p>
          <div className="field-grid">
            {event.participantFields.map((field) => (
              <SchemaField
                key={field.key}
                field={field}
                value={participant[field.key] ?? ''}
                error={errors[`participant.${field.key}`]}
                disabled={submitting}
                onChange={updateParticipant}
              />
            ))}
          </div>
        </fieldset>

        <PaymentFields
          payment={payment}
          errors={errors}
          disabled={submitting}
          onChange={updatePayment}
        />
      </div>

      <aside className="summary">
        <div className="summary-card">
          <h2>Order</h2>
          <dl>
            <div>
              <dt>{selectedPackage.name}</dt>
              <dd>{participantCountLabel(selectedPackage.participantCount)}</dd>
            </div>
            <div className="summary-total">
              <dt>Total</dt>
              <dd>{total}</dd>
            </div>
          </dl>
          {formError ? (
            <p ref={errorRef} className="banner banner-error" role="alert" tabIndex={-1}>
              {formError}
            </p>
          ) : null}
          <button className="pay" type="submit" disabled={submitting}>
            {submitting ? 'Paying…' : `Pay ${total}`}
          </button>
          <p className="summary-note">Payment is simulated. Use fictional card details.</p>
        </div>
      </aside>
    </form>
  );
}

function PackageCard({ eventPackage }) {
  return (
    <section className="package" aria-labelledby="package-heading">
      <p className="eyebrow">Your room</p>
      <h2 id="package-heading">{eventPackage.name}</h2>
      <p>{eventPackage.description}</p>
      <p className="package-meta">
        {participantCountLabel(eventPackage.participantCount)}
        <span aria-hidden="true"> · </span>
        {formatMoney(eventPackage.price, eventPackage.currency)}
      </p>
    </section>
  );
}
