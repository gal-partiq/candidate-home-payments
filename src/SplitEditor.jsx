import { formatMoney, parseAmount, participantLabel } from './format.js';

export function splitEvenly(price, participantCount) {
  const base = Math.floor(price / participantCount);
  const remainder = price - base * participantCount;
  return Array.from({ length: participantCount }, (_, index) =>
    String(index === 0 ? base + remainder : base));
}

export function SplitEditor({
  selectedPackage,
  mode,
  onModeChange,
  amounts,
  onAmountChange,
  onSplitEvenly,
  errors,
  disabled,
}) {
  const { price, currency } = selectedPackage;
  const assigned = amounts.reduce((total, amount) => {
    const parsed = parseAmount(amount);
    return Number.isInteger(parsed) ? total + parsed : total;
  }, 0);
  const remaining = price - assigned;
  const everyAmountEntered = amounts.every((amount) => Number.isInteger(parseAmount(amount)));
  const covered = everyAmountEntered && remaining === 0;

  return (
    <fieldset className="panel">
      <legend>How you pay</legend>
      <p className="panel-lede">Pay for the whole room yourself, or split it with your guests.</p>

      <div className="pay-modes">
        <label className={`pay-mode${mode === 'full' ? ' pay-mode-selected' : ''}`}>
          <input
            type="radio"
            name="payMode"
            value="full"
            checked={mode === 'full'}
            onChange={() => onModeChange('full')}
            disabled={disabled}
          />
          <span>Pay {formatMoney(price, currency)} yourself</span>
        </label>
        <label className={`pay-mode${mode === 'split' ? ' pay-mode-selected' : ''}`}>
          <input
            type="radio"
            name="payMode"
            value="split"
            checked={mode === 'split'}
            onChange={() => onModeChange('split')}
            disabled={disabled}
          />
          <span>Split it between the guests</span>
        </label>
      </div>

      {mode === 'split' ? (
        <div className="split-editor">
          <div className="split-head">
            <p className={`split-remaining${covered ? ' split-remaining-done' : ''}`} role="status">
              {formatMoney(assigned, currency)} of {formatMoney(price, currency)} assigned
              {covered ? ' — the room is covered.' : null}
              {!covered && remaining === 0 ? ' — enter an amount for every guest.' : null}
              {remaining !== 0 ? ` — ${formatMoney(remaining, currency)} left.` : null}
            </p>
            <button className="ghost" type="button" onClick={onSplitEvenly} disabled={disabled}>
              Split evenly
            </button>
          </div>

          <div className="field-grid">
            {amounts.map((amount, index) => {
              const fieldId = `share-${index}`;
              const error = errors[`shares.${index}`];
              return (
                <div className={`field${error ? ' field-invalid' : ''}`} key={index}>
                  <label htmlFor={fieldId}>{participantLabel(index)} pays</label>
                  <input
                    id={fieldId}
                    name={fieldId}
                    type="text"
                    inputMode="numeric"
                    value={amount}
                    onChange={(changeEvent) => onAmountChange(index, changeEvent.target.value.replace(/\D/g, ''))}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `${fieldId}-error` : undefined}
                    disabled={disabled}
                  />
                  {error ? <p id={`${fieldId}-error`} className="field-error">{error}</p> : null}
                </div>
              );
            })}
          </div>

          {errors.shares ? <p className="field-error" role="alert">{errors.shares}</p> : null}
          <p className="field-help">
            You must pay at least as much as every guest. A guest can be assigned 0 and will not get a payment link.
          </p>
        </div>
      ) : null}
    </fieldset>
  );
}
