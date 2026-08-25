import { formatMoney, participantCountLabel } from './format.js';

export function PackageChoice({ packages, value, onChange, disabled }) {
  return (
    <fieldset className="panel">
      <legend>Your room</legend>
      <p className="panel-lede">Pick the room you want for the night.</p>
      <div className="package-choices">
        {packages.map((eventPackage) => (
          <label
            key={eventPackage.id}
            className={`package-choice${eventPackage.id === value ? ' package-choice-selected' : ''}`}
          >
            <input
              type="radio"
              name="packageId"
              value={eventPackage.id}
              checked={eventPackage.id === value}
              onChange={() => onChange(eventPackage.id)}
              disabled={disabled}
            />
            <span className="package-choice-body">
              <span className="package-choice-name">{eventPackage.name}</span>
              <span className="package-choice-desc">{eventPackage.description}</span>
              <span className="package-meta">
                {participantCountLabel(eventPackage.participantCount)}
                <span aria-hidden="true"> · </span>
                {formatMoney(eventPackage.price, eventPackage.currency)}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
