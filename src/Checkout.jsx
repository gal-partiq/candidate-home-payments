import { useEffect, useRef, useState } from 'react';
import { createBooking } from './api.js';
import { emptyParticipant, emptyPayment, PaymentFields, SchemaField } from './fields.jsx';
import { PackageChoice } from './PackageChoice.jsx';
import { formatMoney, participantCountLabel, participantLabel } from './format.js';
import { navigate } from './router.js';
import { validateParticipants, validatePayment } from '../server/validation.js';

function resize(list, size, makeEmpty) {
  return Array.from({ length: size }, (_, index) => list[index] ?? makeEmpty());
}

function withoutFormScopedErrors(errors) {
  return Object.fromEntries(
    Object.entries(errors).filter(
      ([key]) => !key.startsWith('participants.') && !key.startsWith('shares'),
    ),
  );
}

export function Checkout({ event }) {
  const [packageId, setPackageId] = useState(event.packages[0]?.id);
  const [participants, setParticipants] = useState(() => [emptyParticipant(event.participantFields)]);
  const [payment, setPayment] = useState(emptyPayment);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const errorRef = useRef(null);

  const selectedPackage = event.packages.find((item) => item.id === packageId);

  useEffect(() => {
    if (formError) {
      errorRef.current?.focus();
    }
  }, [formError]);

  useEffect(() => {
    if (!selectedPackage) {
      return;
    }
    setParticipants((current) =>
      resize(current, selectedPackage.participantCount, () => emptyParticipant(event.participantFields)));
    setErrors(withoutFormScopedErrors);
    setFormError(null);
  }, [selectedPackage?.participantCount]);

  if (!selectedPackage) {
    return <p className="banner banner-error" role="alert">This event has no room package to buy.</p>;
  }

  const shares = participants.map((_, index) => (index === 0 ? selectedPackage.price : 0));

  function clearError(path) {
    setFormError(null);
    setErrors((current) => {
      const next = { ...current };
      delete next[path];
      return next;
    });
  }

  function updateParticipant(index, key, value) {
    setParticipants((current) =>
      current.map((participant, position) =>
        (position === index ? { ...participant, [key]: value } : participant)));
    clearError(`participants.${index}.${key}`);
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
      ...validateParticipants(event.participantFields, participants, selectedPackage.participantCount),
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
      const booking = await createBooking({
        packageId: selectedPackage.id,
        participants,
        shares,
        payment,
      });
      navigate(`/booking/${booking.organizerToken}`);
    } catch (error) {
      setErrors(error.fields ?? {});
      setFormError(error.message ?? 'Payment could not be completed.');
    } finally {
      setSubmitting(false);
    }
  }

  const dueNow = formatMoney(shares[0], selectedPackage.currency);

  return (
    <form className="checkout" onSubmit={handleSubmit} noValidate>
      <div className="checkout-main">
        <PackageChoice
          packages={event.packages}
          value={packageId}
          onChange={setPackageId}
          disabled={submitting}
        />

        {participants.map((participant, index) => (
          <fieldset className="panel" key={index}>
            <legend>{participantLabel(index)}</legend>
            <p className="panel-lede">Needed for this booking and the ticket.</p>
            <div className="field-grid">
              {event.participantFields.map((field) => (
                <SchemaField
                  key={field.key}
                  field={field}
                  idPrefix={`participant-${index}`}
                  value={participant[field.key] ?? ''}
                  error={errors[`participants.${index}.${field.key}`]}
                  disabled={submitting}
                  onChange={(key, value) => updateParticipant(index, key, value)}
                />
              ))}
            </div>
          </fieldset>
        ))}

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
              <dt>Room total</dt>
              <dd>{formatMoney(selectedPackage.price, selectedPackage.currency)}</dd>
            </div>
          </dl>
          {formError ? (
            <p ref={errorRef} className="banner banner-error" role="alert" tabIndex={-1}>
              {formError}
            </p>
          ) : null}
          <button className="pay" type="submit" disabled={submitting}>
            {submitting ? 'Paying…' : `Pay ${dueNow}`}
          </button>
          <p className="summary-note">Payment is simulated. Use fictional card details.</p>
        </div>
      </aside>
    </form>
  );
}
