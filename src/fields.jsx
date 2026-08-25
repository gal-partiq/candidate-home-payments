import { latestAllowedDate } from '../server/validation.js';
import { formatCardNumber, formatExpiry } from './format.js';

const FIELD_TYPES = new Set(['text', 'tel', 'email', 'date']);

export function emptyParticipant(fields) {
  return Object.fromEntries(fields.map((field) => [field.key, '']));
}

export function emptyPayment() {
  return {
    cardholderName: '',
    cardNumber: '',
    expiry: '',
    cvv: '',
  };
}

export function SchemaField({ field, value, error, disabled, onChange, idPrefix = 'participant' }) {
  if (!FIELD_TYPES.has(field.type)) {
    throw new Error(`Unknown participant field type: ${field.type}`);
  }

  const fieldId = `${idPrefix}-${field.key}`;
  const helpId = `${fieldId}-help`;
  const errorId = `${fieldId}-error`;
  const describedBy = [field.helpText ? helpId : null, error ? errorId : null]
    .filter(Boolean)
    .join(' ') || undefined;

  return (
    <div className={`field${field.fullWidth ? ' field-wide' : ''}${error ? ' field-invalid' : ''}`}>
      <label htmlFor={fieldId}>
        {field.label}
        {field.required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <input
        id={fieldId}
        name={field.key}
        type={field.type}
        value={value}
        onChange={(event) => onChange(field.key, event.target.value)}
        autoComplete={field.autocomplete}
        inputMode={field.inputMode}
        placeholder={field.placeholder}
        required={field.required}
        max={field.type === 'date' ? latestAllowedDate(field) : undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        disabled={disabled}
      />
      {field.helpText ? <p id={helpId} className="field-help">{field.helpText}</p> : null}
      {error ? <p id={errorId} className="field-error">{error}</p> : null}
    </div>
  );
}

export function PaymentFields({ payment, errors, disabled, onChange }) {
  return (
    <fieldset className="panel">
      <legend>Payment</legend>
      <p className="panel-lede">Card details stay on this page. Nothing is charged for real.</p>
      <div className="field-grid">
        <TextField
          id="cardholderName"
          label="Name on card"
          wide
          autoComplete="cc-name"
          value={payment.cardholderName}
          error={errors['payment.cardholderName']}
          disabled={disabled}
          onChange={(value) => onChange('cardholderName', value)}
        />
        <TextField
          id="cardNumber"
          label="Card number"
          wide
          autoComplete="cc-number"
          inputMode="numeric"
          placeholder="4242 4242 4242 4242"
          value={payment.cardNumber}
          error={errors['payment.cardNumber']}
          disabled={disabled}
          onChange={(value) => onChange('cardNumber', formatCardNumber(value))}
        />
        <TextField
          id="expiry"
          label="Expiry"
          autoComplete="cc-exp"
          inputMode="numeric"
          placeholder="MM/YY"
          value={payment.expiry}
          error={errors['payment.expiry']}
          disabled={disabled}
          onChange={(value) => onChange('expiry', formatExpiry(value))}
        />
        <TextField
          id="cvv"
          label="CVV"
          autoComplete="cc-csc"
          inputMode="numeric"
          placeholder="123"
          value={payment.cvv}
          error={errors['payment.cvv']}
          disabled={disabled}
          onChange={(value) => onChange('cvv', value.replace(/\D/g, '').slice(0, 4))}
        />
      </div>
    </fieldset>
  );
}

function TextField({ id, label, value, error, disabled, wide, onChange, ...inputProps }) {
  const errorId = `${id}-error`;

  return (
    <div className={`field${wide ? ' field-wide' : ''}${error ? ' field-invalid' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={id}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        disabled={disabled}
        required
        {...inputProps}
      />
      {error ? <p id={errorId} className="field-error">{error}</p> : null}
    </div>
  );
}
