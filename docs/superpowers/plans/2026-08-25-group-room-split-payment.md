# Group room booking with split payment — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a customer book a three-person room for ₪2,700 and divide the price between the three guests, while the existing one-person ₪1,000 room keeps working.

**Architecture:** A purchase and a group booking become one `Booking` model with N participants, each holding an assigned share. The one-person room is shares `[1000]`; "organizer pays everything" is `[2700, 0, 0]`; a split is e.g. `[900, 900, 900]`. A booking completes — and issues a ticket to every participant — when every share is `paid` or `not_required`, so all journeys run through one code path. The organizer and each paying guest reach the booking through unguessable capability tokens in the URL.

**Tech Stack:** Node 20+, Express 5, React 19, Vite 7, `node:test` (no new dependencies).

Design spec: [2026-08-25-group-room-split-payment-design.md](../specs/2026-08-25-group-room-split-payment-design.md)

## Global Constraints

- **No new dependencies.** Everything uses what is already in `package.json`.
- **Money is whole shekels.** Non-integer amounts are a validation error. Never use floats for shares.
- **Never echo card details.** No response body may contain `payment`, `cardNumber`, `cvv`, or `expiry`.
- **Never expose the internal booking `id`.** Clients see `organizerToken` and `payToken` only.
- **The organizer is always `participants[0]`.**
- **Validation lives in `server/validation.js`** and is imported by both the server and React components — this is the starter's existing pattern (`src/Checkout.jsx` already imports `../server/validation.js`).
- **Error shape stays `{ error: { code, message, fields? } }`** with `VALIDATION_ERROR` for form errors, matching `server/index.js`.
- **Nothing is hard-coded to three participants.** Participant count and price always come from the package in `server/data/events.json`.
- **Server logs** print booking and share state changes as JSON, without card details or participant personal data — following the existing `logState` helper in `server/purchases.js`.
- **Run tests with** `npm test`.

## File Structure

**Server**

| File | Responsibility |
|---|---|
| `server/money.js` | NEW. `formatMoney(amount, currency)` — single home for currency formatting, used by validation messages and by the client through `src/format.js`. |
| `server/validation.js` | MODIFY. Add `validateShares`, `validateParticipants`, `collectBookingErrors`. `collectValidationErrors` stays until Task 4 deletes its only caller. Existing field/participant/payment validators unchanged. |
| `server/bookings.js` | NEW. The booking store and its operations. Replaces `server/purchases.js`. |
| `server/index.js` | MODIFY. Replace `POST /api/purchases` with the four booking routes. |
| `server/purchases.js` | DELETE. |
| `server/purchases.test.js` | DELETE — coverage moves to `server/bookings.test.js`. |
| `server/data/events.json` | MODIFY. Add the `triple-room` package. |

**Client**

| File | Responsibility |
|---|---|
| `src/router.js` | NEW. `parseRoute`, `navigate`, `useRoute` — History API routing, no dependency. |
| `src/api.js` | MODIFY. Replace `createPurchase` with `createBooking`, `fetchBooking`, `fetchShare`, `payShare`. |
| `src/App.jsx` | MODIFY. Switch on the route; render checkout, organizer, or guest page. |
| `src/Checkout.jsx` | MODIFY. Owns booking form state and submission. |
| `src/PackageChoice.jsx` | NEW. Room selection cards, rendered from `event.packages`. |
| `src/SplitEditor.jsx` | NEW. Pay-in-full / split toggle, per-participant amount inputs, live remaining indicator, "Split evenly" helper. |
| `src/BookingStatus.jsx` | NEW. Organizer page: shares, who paid, copyable links, tickets. Replaces `Confirmation.jsx`. |
| `src/GuestPayment.jsx` | NEW. Guest page: what the booking is, the share owed, card form. |
| `src/Ticket.jsx` | NEW. The ticket card, extracted from `Confirmation.jsx`, used by both pages. |
| `src/Confirmation.jsx` | DELETE — replaced by `BookingStatus.jsx`. |
| `src/fields.jsx` | MODIFY. `SchemaField` takes an `idPrefix` so three participant forms do not collide on DOM ids. |
| `src/format.js` | MODIFY. Re-export `formatMoney` from `server/money.js`; add `parseAmount`. |
| `src/styles.css` | MODIFY. Classes for the new UI, reusing existing tokens. |

**Docs**

| File | Responsibility |
|---|---|
| `README.md` | MODIFY. How to run and how to walk the group scenarios. |
| `NOTES.md` | NEW. Product decisions and assumptions (an assignment deliverable). |

---

### Task 1: Three-person package and share validation

Adds the room the assignment asks for, and the rules that decide whether a division of its price is legal. Both are the "rules of the three-person room", so they land together.

**Files:**
- Create: `server/money.js`
- Modify: `server/data/events.json` (add a package to the `packages` array)
- Modify: `server/validation.js` (add `validateShares`)
- Modify: `src/format.js` (re-export `formatMoney`)
- Test: `server/validation.test.js` (append a `describe` block)

**Interfaces:**
- Consumes: `getEventBySlug`, `getPackage` from `server/events.js` (already exist).
- Produces:
  - `formatMoney(amount: number, currency: string) -> string` from `server/money.js`
  - `validateShares(shares: unknown, selectedPackage: {participantCount, price, currency}) -> Record<string, string>` from `server/validation.js`. Returns `{}` when valid. Error keys are `shares` (whole-set problems) and `shares.<index>` (one amount).

- [ ] **Step 1: Add the three-person package**

In `server/data/events.json`, add a second entry to the `packages` array of `evt_desert_night`, after `single-room`:

```json
      {
        "id": "triple-room",
        "name": "Three-person room",
        "description": "Party ticket with a three-person room for the night.",
        "participantCount": 3,
        "price": 2700,
        "currency": "ILS"
      }
```

- [ ] **Step 2: Create the money module**

Create `server/money.js`:

```js
export function formatMoney(amount, currency) {
  return new Intl.NumberFormat('en-IL', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}
```

- [ ] **Step 3: Point the client at the shared money module**

In `src/format.js`, delete the local `formatMoney` function (lines 1-7) and replace it with a re-export at the top of the file, so every existing `import { formatMoney } from './format.js'` keeps working:

```js
export { formatMoney } from '../server/money.js';
```

- [ ] **Step 4: Write the failing share-validation tests**

Append to `server/validation.test.js`. Note the import line at the top of that file must also gain `validateShares`:

```js
// at the top of the file, extend the existing import:
import { validateField, validateParticipant, validatePayment, validateShares } from './validation.js';

// ...existing describes...

describe('validateShares', () => {
  const triple = getPackage(event, 'triple-room');
  const single = getPackage(event, 'single-room');

  it('accepts the divisions named in the assignment', () => {
    assert.deepEqual(validateShares([900, 900, 900], triple), {});
    assert.deepEqual(validateShares([1350, 1350, 0], triple), {});
    assert.deepEqual(validateShares([901, 900, 899], triple), {});
  });

  it('accepts the organizer paying the whole room', () => {
    assert.deepEqual(validateShares([2700, 0, 0], triple), {});
  });

  it('accepts a one-person room paid in full', () => {
    assert.deepEqual(validateShares([1000], single), {});
  });

  it('rejects a guest paying more than the organizer', () => {
    const errors = validateShares([899, 901, 900], triple);
    assert.match(errors['shares.1'], /more than your own share/);
    assert.match(errors['shares.2'], /more than your own share/);
    assert.equal(errors['shares.0'], undefined);
  });

  it('rejects the assignment example where a guest outpays the organizer', () => {
    const errors = validateShares([900, 1800, 0], triple);
    assert.match(errors['shares.1'], /more than your own share/);
    assert.equal(errors.shares, undefined);
  });

  it('rejects a total below the room price', () => {
    assert.match(validateShares([900, 900, 800], triple).shares, /add up to/);
  });

  it('reports both problems when a division is wrong in two ways', () => {
    const errors = validateShares([900, 1800, 100], triple);
    assert.match(errors['shares.1'], /more than your own share/);
    assert.match(errors.shares, /add up to/);
  });

  it('rejects amounts that are not whole numbers of at least zero', () => {
    assert.match(validateShares([900.5, 900, 899.5], triple)['shares.0'], /whole amount/);
    assert.match(validateShares([3000, -300, 0], triple)['shares.1'], /whole amount/);
    assert.match(validateShares([Number.NaN, 900, 900], triple)['shares.0'], /whole amount/);
  });

  it('rejects the wrong number of amounts', () => {
    assert.match(validateShares([1350, 1350], triple).shares, /each of the 3 guests/);
    assert.match(validateShares('900', triple).shares, /each of the 3 guests/);
  });
});
```

Also extend that file's existing `events.js` import so `getPackage` is available:

```js
import { getEventBySlug, getPackage } from './events.js';
```

- [ ] **Step 5: Run the tests to verify they fail**

```bash
npm test
```

Expected: FAIL — `validateShares is not a function`.

- [ ] **Step 6: Implement `validateShares`**

Add to `server/validation.js`. Put the import at the top of the file:

```js
import { formatMoney } from './money.js';
```

and the function after `validateParticipant`:

```js
export function validateShares(shares, selectedPackage) {
  const { participantCount, price, currency } = selectedPackage;

  if (!Array.isArray(shares) || shares.length !== participantCount) {
    return { shares: `Enter an amount for each of the ${participantCount} guests.` };
  }

  const errors = {};
  shares.forEach((share, index) => {
    if (!Number.isInteger(share) || share < 0) {
      errors[`shares.${index}`] = 'Enter a whole amount of 0 or more.';
    }
  });

  if (Object.keys(errors).length > 0) {
    return errors;
  }

  const total = shares.reduce((sum, share) => sum + share, 0);
  if (total !== price) {
    errors.shares = `The amounts must add up to ${formatMoney(price, currency)}. They currently add up to ${formatMoney(total, currency)}.`;
  }

  const organizerShare = shares[0];
  shares.forEach((share, index) => {
    if (index > 0 && share > organizerShare) {
      errors[`shares.${index}`] =
        `This is more than your own share of ${formatMoney(organizerShare, currency)}. You must pay at least as much as every guest.`;
    }
  });

  return errors;
}
```

Two details worth keeping: a bad amount short-circuits before the arithmetic, so a `NaN` never produces a nonsense total message; and the total check and the organizer check both run, so a division that is wrong in two ways reports both.

- [ ] **Step 7: Run the tests to verify they pass**

```bash
npm test
```

Expected: PASS, including the pre-existing suites (the `single-room` assertions in `index.test.js` and `purchases.test.js` must be unaffected by the new package).

One pre-existing test needs a one-word change: `server/purchases.test.js` uses `'triple-room'` as its stand-in for an unknown package id, which this task turns into a real id. Change that literal to `'unknown-package'`, leaving the assertions as they are. (That file is deleted in Task 4; the change only keeps the suite honest until then.)

- [ ] **Step 8: Commit**

```bash
git add server/money.js server/validation.js server/validation.test.js server/data/events.json src/format.js
git commit -m "Add the three-person room package and share division rules"
```

---

### Task 2: Booking creation

Creates the booking store and the operation that turns a form submission into a stored booking with the organizer's share charged. Every journey starts here.

**Files:**
- Create: `server/bookings.js`
- Modify: `server/validation.js` (add `validateParticipants` and `collectBookingErrors`; leave `collectValidationErrors` in place)
- Test: `server/bookings.test.js`

**Interfaces:**
- Consumes: `validateShares`, `validateParticipant`, `validatePayment` from `server/validation.js`; `findEventBySlug`, `getPackage` from `server/events.js`.
- Produces, from `server/bookings.js`:
  - `createBooking({ eventSlug, packageId, participants, shares, payment }) -> PublicBooking` — throws `{ statusCode, code, message, fields? }`
  - `getBookingCount() -> number`
  - `resetBookings() -> void`
  - `PublicBooking` shape:
    ```
    {
      organizerToken, status: 'pending'|'completed', packageId, currency,
      totalPrice, amountPaid, amountRemaining, createdAt,
      participants: [{
        index, details: { phone, idNumber, email, birthDate },
        amount, shareStatus: 'pending'|'paid'|'not_required',
        payPath: '/pay/<token>' | null, paidAt, ticket: { id, status } | null
      }]
    }
    ```
- Produces, from `server/validation.js`:
  - `validateParticipants(fields, participants, participantCount) -> Record<string,string>` — keys `participants.<index>.<fieldKey>`
  - `collectBookingErrors({ event, packageId, participants, shares, payment, getPackage }) -> { selectedPackage, fields }`

- [ ] **Step 1: Write the failing creation tests**

Create `server/bookings.test.js`:

```js
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createBooking, getBookingCount, resetBookings } from './bookings.js';

const validPayment = {
  cardholderName: 'Test User',
  cardNumber: '4242424242424242',
  expiry: '12/30',
  cvv: '123',
};

function guest(index) {
  return {
    phone: `05000000${index}${index}`,
    idNumber: `00000000${index}`,
    email: `guest${index}@example.com`,
    birthDate: '1990-01-01',
  };
}

const threeGuests = [guest(1), guest(2), guest(3)];

afterEach(() => {
  resetBookings();
});

describe('createBooking — one-person room', () => {
  it('completes immediately and issues a ticket', () => {
    const booking = createBooking({
      eventSlug: 'desert-night',
      packageId: 'single-room',
      participants: [guest(1)],
      shares: [1000],
      payment: validPayment,
    });

    assert.equal(booking.status, 'completed');
    assert.equal(booking.totalPrice, 1000);
    assert.equal(booking.amountPaid, 1000);
    assert.equal(booking.amountRemaining, 0);
    assert.equal(booking.currency, 'ILS');
    assert.equal(booking.participants.length, 1);
    assert.equal(booking.participants[0].shareStatus, 'paid');
    assert.equal(booking.participants[0].ticket.status, 'issued');
    assert.equal(booking.participants[0].payPath, null);
    assert.equal(typeof booking.organizerToken, 'string');
    assert.equal(getBookingCount(), 1);
  });

  it('never exposes the internal id or the card details', () => {
    const booking = createBooking({
      eventSlug: 'desert-night',
      packageId: 'single-room',
      participants: [guest(1)],
      shares: [1000],
      payment: validPayment,
    });

    assert.equal(booking.id, undefined);
    assert.equal(booking.payment, undefined);
    assert.equal(JSON.stringify(booking).includes('4242'), false);
  });
});

describe('createBooking — three-person room paid in full', () => {
  it('completes immediately and issues a ticket to every guest', () => {
    const booking = createBooking({
      eventSlug: 'desert-night',
      packageId: 'triple-room',
      participants: threeGuests,
      shares: [2700, 0, 0],
      payment: validPayment,
    });

    assert.equal(booking.status, 'completed');
    assert.equal(booking.amountPaid, 2700);
    assert.deepEqual(
      booking.participants.map((participant) => participant.shareStatus),
      ['paid', 'not_required', 'not_required'],
    );
    assert.equal(booking.participants.every((participant) => participant.ticket.status === 'issued'), true);
    assert.equal(booking.participants.every((participant) => participant.payPath === null), true);
  });
});

describe('createBooking — three-person room split', () => {
  it('stays pending with the organizer share paid and links for the guests who owe', () => {
    const booking = createBooking({
      eventSlug: 'desert-night',
      packageId: 'triple-room',
      participants: threeGuests,
      shares: [900, 900, 900],
      payment: validPayment,
    });

    assert.equal(booking.status, 'pending');
    assert.equal(booking.amountPaid, 900);
    assert.equal(booking.amountRemaining, 1800);
    assert.deepEqual(
      booking.participants.map((participant) => participant.shareStatus),
      ['paid', 'pending', 'pending'],
    );
    assert.equal(booking.participants[0].payPath, null);
    assert.match(booking.participants[1].payPath, /^\/pay\/[0-9a-f-]{36}$/);
    assert.notEqual(booking.participants[1].payPath, booking.participants[2].payPath);
    assert.equal(booking.participants.every((participant) => participant.ticket === null), true);
  });

  it('gives no payment link to a guest who owes nothing', () => {
    const booking = createBooking({
      eventSlug: 'desert-night',
      packageId: 'triple-room',
      participants: threeGuests,
      shares: [1350, 1350, 0],
      payment: validPayment,
    });

    assert.equal(booking.participants[2].shareStatus, 'not_required');
    assert.equal(booking.participants[2].payPath, null);
    assert.match(booking.participants[1].payPath, /^\/pay\//);
  });
});

describe('createBooking — rejected input', () => {
  it('rejects an unknown event or package', () => {
    assert.throws(
      () => createBooking({
        eventSlug: 'missing-event',
        packageId: 'triple-room',
        participants: threeGuests,
        shares: [900, 900, 900],
        payment: validPayment,
      }),
      (error) => error.code === 'VALIDATION_ERROR' && error.fields.eventSlug === 'Select a valid event.',
    );

    assert.throws(
      () => createBooking({
        eventSlug: 'desert-night',
        packageId: 'penthouse',
        participants: threeGuests,
        shares: [900, 900, 900],
        payment: validPayment,
      }),
      (error) => error.code === 'VALIDATION_ERROR' && error.fields.packageId === 'Select a valid room package.',
    );

    assert.equal(getBookingCount(), 0);
  });

  it('rejects an invalid division and stores nothing', () => {
    assert.throws(
      () => createBooking({
        eventSlug: 'desert-night',
        packageId: 'triple-room',
        participants: threeGuests,
        shares: [899, 901, 900],
        payment: validPayment,
      }),
      (error) => error.code === 'VALIDATION_ERROR' && /more than your own share/.test(error.fields['shares.1']),
    );

    assert.equal(getBookingCount(), 0);
  });

  it('reports bad guest details against the guest who has them', () => {
    assert.throws(
      () => createBooking({
        eventSlug: 'desert-night',
        packageId: 'triple-room',
        participants: [guest(1), { ...guest(2), email: 'bad' }, guest(3)],
        shares: [900, 900, 900],
        payment: validPayment,
      }),
      (error) =>
        error.code === 'VALIDATION_ERROR'
        && error.fields['participants.1.email'] === 'Enter a valid email address.'
        && error.fields['participants.0.email'] === undefined,
    );
  });

  it('rejects the wrong number of participants', () => {
    assert.throws(
      () => createBooking({
        eventSlug: 'desert-night',
        packageId: 'triple-room',
        participants: [guest(1), guest(2)],
        shares: [900, 900, 900],
        payment: validPayment,
      }),
      (error) => error.code === 'VALIDATION_ERROR' && /each of the 3 guests/.test(error.fields.participants),
    );
  });

  it('rejects invalid card details', () => {
    assert.throws(
      () => createBooking({
        eventSlug: 'desert-night',
        packageId: 'triple-room',
        participants: threeGuests,
        shares: [900, 900, 900],
        payment: { ...validPayment, cvv: '1' },
      }),
      (error) => error.fields['payment.cvv'] === 'Enter a 3 or 4 digit CVV.',
    );
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

```bash
npm test
```

Expected: FAIL — cannot find module `./bookings.js`.

- [ ] **Step 3: Add the participant and booking validators**

In `server/validation.js`, add after `validateParticipant`:

```js
export function validateParticipants(fields, participants, participantCount) {
  if (!Array.isArray(participants) || participants.length !== participantCount) {
    return { participants: `Enter details for each of the ${participantCount} guests.` };
  }

  const errors = {};
  participants.forEach((participant, index) => {
    for (const [key, message] of Object.entries(validateParticipant(fields, participant))) {
      errors[key.replace(/^participant/, `participants.${index}`)] = message;
    }
  });
  return errors;
}
```

Then add `collectBookingErrors` at the bottom of the file, **alongside** the existing `collectValidationErrors` — do not remove or modify that one. Its only caller is `server/purchases.js`, which Task 4 deletes; removing it here would either break that file or force its validation logic to be copied into a file that is about to disappear. Both functions coexist for two tasks, and Task 4 retires the old path whole:

```js
export function collectBookingErrors({ event, packageId, participants, shares, payment, getPackage }) {
  const fields = {};
  if (!event) {
    fields.eventSlug = 'Select a valid event.';
  }

  const selectedPackage = event ? getPackage(event, packageId) : null;
  if (event && !selectedPackage) {
    fields.packageId = 'Select a valid room package.';
  }

  if (selectedPackage) {
    Object.assign(fields, validateParticipants(
      event.participantFields,
      participants,
      selectedPackage.participantCount,
    ));
    Object.assign(fields, validateShares(shares, selectedPackage));
  }

  Object.assign(fields, validatePayment(payment));
  return { selectedPackage, fields };
}
```

- [ ] **Step 4: Implement the booking store and `createBooking`**

Create `server/bookings.js`:

```js
import { randomUUID } from 'node:crypto';
import { findEventBySlug, getPackage } from './events.js';
import { collectBookingErrors } from './validation.js';

const bookings = new Map();

function validationError(fields) {
  return {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
    message: 'Please correct the highlighted fields.',
    fields,
  };
}

function amountPaid(booking) {
  return booking.participants
    .filter((participant) => participant.shareStatus === 'paid')
    .reduce((total, participant) => total + participant.amount, 0);
}

function publicParticipant(participant, index) {
  return {
    index,
    details: participant.details,
    amount: participant.amount,
    shareStatus: participant.shareStatus,
    payPath: participant.payToken ? `/pay/${participant.payToken}` : null,
    paidAt: participant.paidAt,
    ticket: participant.ticket,
  };
}

export function publicBooking(booking) {
  const paid = amountPaid(booking);
  return {
    organizerToken: booking.organizerToken,
    status: booking.status,
    packageId: booking.packageId,
    currency: booking.currency,
    totalPrice: booking.totalPrice,
    amountPaid: paid,
    amountRemaining: booking.totalPrice - paid,
    participants: booking.participants.map(publicParticipant),
    createdAt: booking.createdAt,
  };
}

function logState(label, booking) {
  console.log(JSON.stringify({
    label,
    booking: {
      id: booking.id,
      packageId: booking.packageId,
      status: booking.status,
      totalPrice: booking.totalPrice,
      amountPaid: amountPaid(booking),
      currency: booking.currency,
      shares: booking.participants.map((participant, index) => ({
        index,
        amount: participant.amount,
        shareStatus: participant.shareStatus,
      })),
    },
    bookingCount: bookings.size,
  }));
}

function completeIfFullyPaid(booking) {
  const settled = booking.participants.every(
    (participant) => participant.shareStatus === 'paid' || participant.shareStatus === 'not_required',
  );
  if (!settled || booking.status === 'completed') {
    return;
  }

  booking.status = 'completed';
  for (const participant of booking.participants) {
    participant.ticket = { id: randomUUID(), status: 'issued' };
  }
  logState('booking.completed', booking);
}

export function createBooking({ eventSlug, packageId, participants, shares, payment }) {
  const event = findEventBySlug(eventSlug);
  const { selectedPackage, fields } = collectBookingErrors({
    event,
    packageId,
    participants,
    shares,
    payment,
    getPackage,
  });

  if (Object.keys(fields).length > 0) {
    throw validationError(fields);
  }

  const createdAt = new Date().toISOString();
  const booking = {
    id: randomUUID(),
    eventId: event.id,
    packageId: selectedPackage.id,
    currency: selectedPackage.currency,
    totalPrice: selectedPackage.price,
    status: 'pending',
    organizerToken: randomUUID(),
    createdAt,
    participants: participants.map((participant, index) => ({
      details: Object.fromEntries(
        event.participantFields.map((field) => [field.key, participant[field.key].trim()]),
      ),
      amount: shares[index],
      shareStatus: shares[index] === 0 ? 'not_required' : 'pending',
      payToken: index > 0 && shares[index] > 0 ? randomUUID() : null,
      paidAt: null,
      ticket: null,
    })),
  };

  const organizer = booking.participants[0];
  organizer.shareStatus = 'paid';
  organizer.paidAt = createdAt;

  bookings.set(booking.id, booking);
  logState('booking.created', booking);
  completeIfFullyPaid(booking);

  return publicBooking(booking);
}

export function getBookingCount() {
  return bookings.size;
}

export function resetBookings() {
  bookings.clear();
}
```

Note on the organizer's share: rule 4 makes it impossible for the organizer to be assigned ₪0 on a room that costs money (every other share would have to be ₪0 too, and then the total could not match the price), so marking `participants[0]` paid on creation is always correct.

- [ ] **Step 5: Run the tests to verify they pass**

```bash
npm test
```

Expected: PASS for `bookings.test.js`. `purchases.test.js` and `index.test.js` still pass because `purchases.js` is untouched.

- [ ] **Step 6: Commit**

```bash
git add server/bookings.js server/bookings.test.js server/validation.js
git commit -m "Add booking creation with per-participant shares"
```

---

### Task 3: Guest share payment and booking completion

Adds the operations behind a payment link: reading a share and paying it, with the booking completing on the last payment.

**Files:**
- Modify: `server/bookings.js`
- Test: `server/bookings.test.js` (append)

**Interfaces:**
- Consumes: `createBooking`, `publicBooking`, `resetBookings` from Task 2.
- Produces, from `server/bookings.js`:
  - `getBookingByOrganizerToken(organizerToken) -> PublicBooking` — throws 404 `NOT_FOUND`
  - `getShareByPayToken(payToken) -> PublicShare` — throws 404 `NOT_FOUND`
  - `payShare({ payToken, payment }) -> PublicShare` — throws 404, 409 `SHARE_ALREADY_PAID`, or 400 `VALIDATION_ERROR`
  - `PublicShare` shape (no other participant's personal details):
    ```
    {
      packageId, currency, totalPrice, amount,
      shareStatus: 'pending'|'paid', paidAt,
      bookingStatus: 'pending'|'completed',
      amountRemaining, sharesOutstanding: number,
      ticket: { id, status } | null
    }
    ```

- [ ] **Step 1: Write the failing payment tests**

Append to `server/bookings.test.js`, and extend its import line to:

```js
import {
  createBooking,
  getBookingByOrganizerToken,
  getBookingCount,
  getShareByPayToken,
  payShare,
  resetBookings,
} from './bookings.js';
```

```js
function splitBooking() {
  return createBooking({
    eventSlug: 'desert-night',
    packageId: 'triple-room',
    participants: threeGuests,
    shares: [900, 900, 900],
    payment: validPayment,
  });
}

function tokenOf(booking, index) {
  return booking.participants[index].payPath.split('/').pop();
}

describe('getBookingByOrganizerToken', () => {
  it('returns the booking for a valid token', () => {
    const created = splitBooking();
    const found = getBookingByOrganizerToken(created.organizerToken);

    assert.equal(found.organizerToken, created.organizerToken);
    assert.equal(found.amountRemaining, 1800);
  });

  it('rejects an unknown token', () => {
    assert.throws(
      () => getBookingByOrganizerToken('not-a-token'),
      (error) => error.statusCode === 404 && error.code === 'NOT_FOUND',
    );
  });
});

describe('getShareByPayToken', () => {
  it('returns the guest view without the other guests details', () => {
    const booking = splitBooking();
    const share = getShareByPayToken(tokenOf(booking, 1));

    assert.equal(share.amount, 900);
    assert.equal(share.shareStatus, 'pending');
    assert.equal(share.totalPrice, 2700);
    assert.equal(share.amountRemaining, 1800);
    assert.equal(share.sharesOutstanding, 2);
    assert.equal(share.bookingStatus, 'pending');
    assert.equal(share.ticket, null);
    assert.equal(JSON.stringify(share).includes('guest1@example.com'), false);
    assert.equal(JSON.stringify(share).includes('guest3@example.com'), false);
  });

  it('rejects an unknown token', () => {
    assert.throws(
      () => getShareByPayToken('not-a-token'),
      (error) => error.statusCode === 404 && error.code === 'NOT_FOUND',
    );
  });
});

describe('payShare', () => {
  it('marks the share paid and leaves the booking pending while money is missing', () => {
    const booking = splitBooking();
    const share = payShare({ payToken: tokenOf(booking, 1), payment: validPayment });

    assert.equal(share.shareStatus, 'paid');
    assert.equal(typeof share.paidAt, 'string');
    assert.equal(share.bookingStatus, 'pending');
    assert.equal(share.ticket, null);

    const organizerView = getBookingByOrganizerToken(booking.organizerToken);
    assert.equal(organizerView.amountPaid, 1800);
    assert.equal(organizerView.amountRemaining, 900);
    assert.deepEqual(
      organizerView.participants.map((participant) => participant.shareStatus),
      ['paid', 'paid', 'pending'],
    );
  });

  it('completes the booking and issues every ticket on the last payment', () => {
    const booking = splitBooking();
    payShare({ payToken: tokenOf(booking, 1), payment: validPayment });
    const lastShare = payShare({ payToken: tokenOf(booking, 2), payment: validPayment });

    assert.equal(lastShare.bookingStatus, 'completed');
    assert.equal(lastShare.ticket.status, 'issued');

    const organizerView = getBookingByOrganizerToken(booking.organizerToken);
    assert.equal(organizerView.status, 'completed');
    assert.equal(organizerView.amountRemaining, 0);
    assert.equal(organizerView.participants.length, 3);
    assert.equal(
      organizerView.participants.every((participant) => participant.ticket?.status === 'issued'),
      true,
    );
    assert.equal(
      new Set(organizerView.participants.map((participant) => participant.ticket.id)).size,
      3,
    );
  });

  it('keeps the link working after payment so the guest can see their ticket', () => {
    const booking = splitBooking();
    const payToken = tokenOf(booking, 1);
    payShare({ payToken, payment: validPayment });
    payShare({ payToken: tokenOf(booking, 2), payment: validPayment });

    const share = getShareByPayToken(payToken);
    assert.equal(share.shareStatus, 'paid');
    assert.equal(share.ticket.status, 'issued');
  });

  it('refuses to charge the same share twice', () => {
    const booking = splitBooking();
    const payToken = tokenOf(booking, 1);
    payShare({ payToken, payment: validPayment });

    assert.throws(
      () => payShare({ payToken, payment: validPayment }),
      (error) => error.statusCode === 409 && error.code === 'SHARE_ALREADY_PAID',
    );

    assert.equal(getBookingByOrganizerToken(booking.organizerToken).amountPaid, 1800);
  });

  it('rejects invalid card details without marking the share paid', () => {
    const booking = splitBooking();
    const payToken = tokenOf(booking, 1);

    assert.throws(
      () => payShare({ payToken, payment: { ...validPayment, cardNumber: '424242' } }),
      (error) => error.code === 'VALIDATION_ERROR' && error.fields['payment.cardNumber'] !== undefined,
    );

    assert.equal(getShareByPayToken(payToken).shareStatus, 'pending');
  });

  it('rejects an unknown token', () => {
    assert.throws(
      () => payShare({ payToken: 'not-a-token', payment: validPayment }),
      (error) => error.statusCode === 404,
    );
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

```bash
npm test
```

Expected: FAIL — `getBookingByOrganizerToken is not a function`.

- [ ] **Step 3: Implement the lookups and payment**

Add to `server/bookings.js`. Extend the validation import to `import { collectBookingErrors, validatePayment } from './validation.js';`, then append:

```js
function notFound() {
  return { statusCode: 404, code: 'NOT_FOUND', message: 'This link is no longer valid.' };
}

function findByOrganizerToken(organizerToken) {
  return [...bookings.values()].find((booking) => booking.organizerToken === organizerToken);
}

function findByPayToken(payToken) {
  for (const booking of bookings.values()) {
    const participant = booking.participants.find((item) => item.payToken === payToken);
    if (participant) {
      return { booking, participant };
    }
  }
  return null;
}

function publicShare(booking, participant) {
  const paid = amountPaid(booking);
  return {
    packageId: booking.packageId,
    currency: booking.currency,
    totalPrice: booking.totalPrice,
    amount: participant.amount,
    shareStatus: participant.shareStatus,
    paidAt: participant.paidAt,
    bookingStatus: booking.status,
    amountRemaining: booking.totalPrice - paid,
    sharesOutstanding: booking.participants.filter((item) => item.shareStatus === 'pending').length,
    ticket: participant.ticket,
  };
}

export function getBookingByOrganizerToken(organizerToken) {
  const booking = findByOrganizerToken(organizerToken);
  if (!booking) {
    throw notFound();
  }
  return publicBooking(booking);
}

export function getShareByPayToken(payToken) {
  const found = findByPayToken(payToken);
  if (!found) {
    throw notFound();
  }
  return publicShare(found.booking, found.participant);
}

export function payShare({ payToken, payment }) {
  const found = findByPayToken(payToken);
  if (!found) {
    throw notFound();
  }

  const { booking, participant } = found;
  if (participant.shareStatus === 'paid') {
    throw {
      statusCode: 409,
      code: 'SHARE_ALREADY_PAID',
      message: 'This share has already been paid.',
    };
  }

  const fields = validatePayment(payment);
  if (Object.keys(fields).length > 0) {
    throw validationError(fields);
  }

  participant.shareStatus = 'paid';
  participant.paidAt = new Date().toISOString();
  logState('share.paid', booking);
  completeIfFullyPaid(booking);

  return publicShare(booking, participant);
}
```

A linear scan over the token maps is fine for an in-memory demo with a handful of bookings; a real store would index by token.

- [ ] **Step 4: Run the tests to verify they pass**

```bash
npm test
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/bookings.js server/bookings.test.js
git commit -m "Add guest share payment and booking completion"
```

---

### Task 4: HTTP API, replacing the purchase endpoint

Exposes the booking operations over HTTP and retires `purchases.js` along with its endpoint, moving its coverage onto the booking routes.

**Expect a temporarily broken browser checkout.** From the end of this task until Task 6, `src/api.js` and `src/Checkout.jsx` still call the removed `POST /api/purchases`, so the form fails in the browser. The test suite stays green throughout; Task 5 and Task 6 restore the UI.

**Files:**
- Modify: `server/index.js`
- Modify: `server/validation.js` (delete `collectValidationErrors`, now caller-less)
- Delete: `server/purchases.js`, `server/purchases.test.js`
- Test: `server/index.test.js` (replace the `POST /api/purchases` describe block)

**Interfaces:**
- Consumes: `createBooking`, `getBookingByOrganizerToken`, `getShareByPayToken`, `payShare` from Task 2 and Task 3.
- Produces: `POST /api/bookings`, `GET /api/bookings/:organizerToken`, `GET /api/pay/:payToken`, `POST /api/pay/:payToken`.

- [ ] **Step 1: Rewrite the endpoint tests**

In `server/index.test.js`, change the import from `./purchases.js` to `./bookings.js`:

```js
import { resetBookings } from './bookings.js';
```

and update the `after` hook to call `resetBookings()`. Add an `afterEach(resetBookings)` too, and import `afterEach` from `node:test`. Then replace the entire `describe('POST /api/purchases', ...)` block with:

```js
const validPayment = {
  cardholderName: 'Test User',
  cardNumber: '4242424242424242',
  expiry: '12/30',
  cvv: '123',
};

function guest(index) {
  return {
    phone: `05000000${index}${index}`,
    idNumber: `00000000${index}`,
    email: `guest${index}@example.com`,
    birthDate: '1990-01-01',
  };
}

function post(path, body) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/bookings', () => {
  it('creates a completed one-person booking without echoing card details', async () => {
    const response = await post('/api/bookings', {
      eventSlug: 'desert-night',
      packageId: 'single-room',
      participants: [guest(1)],
      shares: [1000],
      payment: validPayment,
    });
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.equal(body.status, 'completed');
    assert.equal(body.amountPaid, 1000);
    assert.equal(body.participants[0].ticket.status, 'issued');
    assert.equal(body.payment, undefined);
    assert.equal(JSON.stringify(body).includes('4242'), false);
  });

  it('creates a pending split booking with links for the guests who owe', async () => {
    const response = await post('/api/bookings', {
      eventSlug: 'desert-night',
      packageId: 'triple-room',
      participants: [guest(1), guest(2), guest(3)],
      shares: [900, 900, 900],
      payment: validPayment,
    });
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.equal(body.status, 'pending');
    assert.equal(body.amountRemaining, 1800);
    assert.match(body.participants[1].payPath, /^\/pay\//);
  });

  it('returns field errors for an invalid division', async () => {
    const response = await post('/api/bookings', {
      eventSlug: 'desert-night',
      packageId: 'triple-room',
      participants: [guest(1), guest(2), guest(3)],
      shares: [899, 901, 900],
      payment: validPayment,
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.match(body.error.fields['shares.1'], /more than your own share/);
  });

  it('returns field errors for invalid guest and card details', async () => {
    const response = await post('/api/bookings', {
      eventSlug: 'desert-night',
      packageId: 'single-room',
      participants: [{ email: 'bad' }],
      shares: [1000],
      payment: {},
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.error.fields['participants.0.email'], 'Enter a valid email address.');
    assert.equal(body.error.fields['payment.cardNumber'], 'Enter a 16-digit card number.');
  });

  it('rejects a non-object body', async () => {
    const response = await post('/api/bookings', ['not', 'an', 'object']);
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
  });
});

describe('booking and payment links', () => {
  async function createSplitBooking() {
    const response = await post('/api/bookings', {
      eventSlug: 'desert-night',
      packageId: 'triple-room',
      participants: [guest(1), guest(2), guest(3)],
      shares: [900, 900, 900],
      payment: validPayment,
    });
    return response.json();
  }

  it('walks the whole split journey to a completed booking', async () => {
    const booking = await createSplitBooking();

    const guestView = await fetch(`${baseUrl}/api${booking.participants[1].payPath}`);
    const guestBody = await guestView.json();
    assert.equal(guestView.status, 200);
    assert.equal(guestBody.amount, 900);
    assert.equal(guestBody.shareStatus, 'pending');

    const firstPayment = await post(`/api${booking.participants[1].payPath}`, { payment: validPayment });
    assert.equal(firstPayment.status, 200);
    assert.equal((await firstPayment.json()).shareStatus, 'paid');

    const midway = await fetch(`${baseUrl}/api/bookings/${booking.organizerToken}`);
    const midwayBody = await midway.json();
    assert.equal(midwayBody.status, 'pending');
    assert.equal(midwayBody.amountPaid, 1800);
    assert.deepEqual(
      midwayBody.participants.map((participant) => participant.shareStatus),
      ['paid', 'paid', 'pending'],
    );

    const lastPayment = await post(`/api${booking.participants[2].payPath}`, { payment: validPayment });
    assert.equal((await lastPayment.json()).bookingStatus, 'completed');

    const finished = await fetch(`${baseUrl}/api/bookings/${booking.organizerToken}`);
    const finishedBody = await finished.json();
    assert.equal(finishedBody.status, 'completed');
    assert.equal(finishedBody.amountRemaining, 0);
    assert.equal(
      finishedBody.participants.every((participant) => participant.ticket.status === 'issued'),
      true,
    );
  });

  it('returns 409 when a share is paid twice', async () => {
    const booking = await createSplitBooking();
    await post(`/api${booking.participants[1].payPath}`, { payment: validPayment });
    const second = await post(`/api${booking.participants[1].payPath}`, { payment: validPayment });

    assert.equal(second.status, 409);
    assert.equal((await second.json()).error.code, 'SHARE_ALREADY_PAID');
  });

  it('returns 404 for unknown tokens', async () => {
    const organizer = await fetch(`${baseUrl}/api/bookings/nope`);
    const share = await fetch(`${baseUrl}/api/pay/nope`);

    assert.equal(organizer.status, 404);
    assert.equal(share.status, 404);
    assert.equal((await share.json()).error.code, 'NOT_FOUND');
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

```bash
npm test
```

Expected: FAIL — `POST /api/bookings` returns 404 because the route does not exist.

- [ ] **Step 3: Replace the purchase route with the booking routes**

In `server/index.js`, replace the `createPurchase` import with:

```js
import {
  createBooking,
  getBookingByOrganizerToken,
  getShareByPayToken,
  payShare,
} from './bookings.js';
```

and replace the whole `app.post('/api/purchases', ...)` handler with:

```js
  function requireObjectBody(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw {
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Please correct the highlighted fields.',
        fields: { body: 'Send a JSON request body.' },
      };
    }
    return body;
  }

  app.post('/api/bookings', (req, res) => {
    const body = requireObjectBody(req.body);
    const booking = createBooking({
      eventSlug: body.eventSlug,
      packageId: body.packageId,
      participants: body.participants,
      shares: body.shares,
      payment: body.payment,
    });

    res.status(201).json(booking);
  });

  app.get('/api/bookings/:organizerToken', (req, res) => {
    res.json(getBookingByOrganizerToken(req.params.organizerToken));
  });

  app.get('/api/pay/:payToken', (req, res) => {
    res.json(getShareByPayToken(req.params.payToken));
  });

  app.post('/api/pay/:payToken', (req, res) => {
    const body = requireObjectBody(req.body);
    res.json(payShare({ payToken: req.params.payToken, payment: body.payment }));
  });
```

- [ ] **Step 4: Delete the purchase module**

```bash
git rm server/purchases.js server/purchases.test.js
```

Then delete `collectValidationErrors` from `server/validation.js` — the whole function at the bottom of the file. Task 2 deliberately left it in place because `server/purchases.js` still imported it; that caller is now gone, so the old path retires whole. `collectBookingErrors` stays. Confirm nothing else referenced it:

```bash
grep -rn "collectValidationErrors" server src
```

Expected: no matches.

- [ ] **Step 5: Run the tests to verify they pass**

```bash
npm test
```

Expected: PASS, with no remaining references to `purchases`. Confirm with:

```bash
grep -rn "purchases" server src --include=*.js --include=*.jsx
```

Expected: `src/api.js` and `src/Checkout.jsx` still reference `createPurchase` — those are fixed in Task 5 and Task 7. Nothing under `server/` should match.

- [ ] **Step 6: Commit**

```bash
git add server/index.js server/index.test.js
git commit -m "Serve bookings over HTTP and retire the purchase endpoint"
```

---

### Task 5: Client routing and API client

Gives the app three addressable pages and the fetch helpers behind them. Nothing renders differently yet; this is the wiring the UI tasks build on.

**Files:**
- Create: `src/router.js`
- Create: `src/router.test.js`
- Modify: `src/api.js`
- Modify: `src/format.js` (add `parseAmount` and `participantLabel`)
- Modify: `package.json` (test glob picks up `src/*.test.js`)

**Interfaces:**
- Produces, from `src/router.js`:
  - `parseRoute(pathname: string) -> { name: 'checkout' } | { name: 'booking', token } | { name: 'pay', token } | { name: 'not-found' }`
  - `navigate(path: string) -> void`
  - `useRoute() -> Route`
- Produces, from `src/api.js`:
  - `createBooking({ packageId, participants, shares, payment }) -> Promise<PublicBooking>`
  - `fetchBooking(organizerToken) -> Promise<PublicBooking>`
  - `fetchShare(payToken) -> Promise<PublicShare>`
  - `payShare(payToken, payment) -> Promise<PublicShare>`
- Produces, from `src/format.js`:
  - `parseAmount(value: string) -> number` — returns `NaN` for anything that is not a run of digits, so `validateShares` reports it as a bad amount.
  - `participantLabel(index: number) -> string` — `'You (organizer)'` for index 0, `'Guest N'` otherwise. Tasks 6, 7, and 8 all import it from here; it is defined once.

- [ ] **Step 1: Let the test runner see `src`**

In `package.json`, change the test script to:

```json
    "test": "node --test --test-concurrency=1 --test-reporter=spec server/*.test.js src/*.test.js"
```

- [ ] **Step 2: Write the failing router tests**

Create `src/router.test.js`:

```js
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseRoute } from './router.js';

describe('parseRoute', () => {
  it('maps the root path to checkout', () => {
    assert.deepEqual(parseRoute('/'), { name: 'checkout' });
    assert.deepEqual(parseRoute(''), { name: 'checkout' });
  });

  it('maps a booking path to the organizer page', () => {
    assert.deepEqual(parseRoute('/booking/abc-123'), { name: 'booking', token: 'abc-123' });
  });

  it('maps a pay path to the guest page', () => {
    assert.deepEqual(parseRoute('/pay/abc-123'), { name: 'pay', token: 'abc-123' });
  });

  it('ignores a trailing slash', () => {
    assert.deepEqual(parseRoute('/pay/abc-123/'), { name: 'pay', token: 'abc-123' });
  });

  it('reports anything else as not found', () => {
    assert.deepEqual(parseRoute('/booking'), { name: 'not-found' });
    assert.deepEqual(parseRoute('/pay/abc/extra'), { name: 'not-found' });
    assert.deepEqual(parseRoute('/whatever'), { name: 'not-found' });
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

```bash
npm test
```

Expected: FAIL — cannot find module `./router.js`.

- [ ] **Step 4: Implement the router**

Create `src/router.js`. `parseRoute` stays free of browser globals so it can be unit-tested under Node; `window` is only touched inside `navigate` and the hook.

```js
import { useEffect, useState } from 'react';

export function parseRoute(pathname) {
  const segments = pathname.split('/').filter(Boolean);

  if (segments.length === 0) {
    return { name: 'checkout' };
  }
  if (segments.length === 2 && (segments[0] === 'booking' || segments[0] === 'pay')) {
    return { name: segments[0], token: segments[1] };
  }
  return { name: 'not-found' };
}

export function navigate(path) {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function useRoute() {
  const [route, setRoute] = useState(() => parseRoute(window.location.pathname));

  useEffect(() => {
    function syncRoute() {
      setRoute(parseRoute(window.location.pathname));
    }
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  return route;
}
```

- [ ] **Step 5: Run the tests to verify they pass**

```bash
npm test
```

Expected: PASS.

- [ ] **Step 6: Replace the API client**

In `src/api.js`, replace the `createPurchase` export with:

```js
export function createBooking(payload) {
  return fetch('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventSlug: EVENT_SLUG, ...payload }),
  }).then(readJson);
}

export function fetchBooking(organizerToken) {
  return fetch(`/api/bookings/${encodeURIComponent(organizerToken)}`).then(readJson);
}

export function fetchShare(payToken) {
  return fetch(`/api/pay/${encodeURIComponent(payToken)}`).then(readJson);
}

export function payShare(payToken, payment) {
  return fetch(`/api/pay/${encodeURIComponent(payToken)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payment }),
  }).then(readJson);
}
```

- [ ] **Step 7: Add the amount parser and the participant label**

Append to `src/format.js`. `participantLabel` lives here — beside the existing `participantCountLabel` — because Tasks 6, 7, and 8 all need it; defining it once keeps the wording of "You (organizer)" in a single place.

```js
export function parseAmount(value) {
  const trimmed = String(value).trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

export function participantLabel(index) {
  return index === 0 ? 'You (organizer)' : `Guest ${index + 1}`;
}
```

- [ ] **Step 8: Commit**

```bash
git add src/router.js src/router.test.js src/api.js src/format.js package.json
git commit -m "Add client routing and the booking API client"
```

---

### Task 6: Room choice and per-guest detail forms

Turns the single-room checkout into one that offers both rooms and collects details for however many guests the chosen room holds.

**Files:**
- Create: `src/PackageChoice.jsx`
- Modify: `src/Checkout.jsx`
- Modify: `src/fields.jsx` (`SchemaField` gains `idPrefix`)
- Modify: `src/App.jsx` (route switch; stop rendering `Confirmation`)
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `useRoute`, `navigate` from `src/router.js`; `createBooking` from `src/api.js`; `validateParticipants` from `server/validation.js`.
- Produces:
  - `<PackageChoice packages value onChange disabled />` from `src/PackageChoice.jsx`
  - `<SchemaField field value error disabled onChange idPrefix />` — `idPrefix` defaults to `'participant'`; `onChange(field.key, value)` is unchanged.
  - `<Checkout event />` — no longer takes `onPaid`; it navigates to `/booking/:token` itself.

- [ ] **Step 1: Give `SchemaField` a unique id prefix**

In `src/fields.jsx`, change the signature and the id line:

```jsx
export function SchemaField({ field, value, error, disabled, onChange, idPrefix = 'participant' }) {
  if (!FIELD_TYPES.has(field.type)) {
    throw new Error(`Unknown participant field type: ${field.type}`);
  }

  const fieldId = `${idPrefix}-${field.key}`;
```

The rest of the component is unchanged — `helpId` and `errorId` already derive from `fieldId`.

- [ ] **Step 2: Create the room picker**

Create `src/PackageChoice.jsx`:

```jsx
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
```

- [ ] **Step 3: Rewrite `Checkout.jsx` for N participants**

Replace `src/Checkout.jsx` entirely. Shares are hard-coded to "organizer pays everything" in this task; Task 7 adds the split editor.

```jsx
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
```

- [ ] **Step 4: Switch `App.jsx` to the router**

In `src/App.jsx`: remove the `Confirmation` import and the `result` state, import `useRoute` from `./router.js`, and replace the `<main>` body. The organizer and guest pages arrive in Tasks 8 and 9 — until then they render a placeholder so the app still runs.

```jsx
import { useEffect, useState } from 'react';
import { fetchEvent } from './api.js';
import { Checkout } from './Checkout.jsx';
import { formatEventWhen } from './format.js';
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
            {route.name === 'booking' ? <p className="banner">Booking page coming in Task 8.</p> : null}
            {route.name === 'pay' ? <p className="banner">Guest page coming in Task 9.</p> : null}
            {route.name === 'not-found' ? <LoadError message="This link is no longer valid." /> : null}
          </>
        ) : null}
      </main>
    </div>
  );
}
```

Keep `hasKnownFields`, `themeVars`, `EventHero`, and `LoadError` exactly as they are.

- [ ] **Step 5: Delete the old confirmation screen**

```bash
git rm src/Confirmation.jsx
```

- [ ] **Step 6: Style the room picker**

Append to `src/styles.css`:

```css
.package-choices {
  display: grid;
  gap: 12px;
}

.package-choice {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 14px;
  cursor: pointer;
}

.package-choice-selected {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.package-choice input {
  margin-top: 4px;
}

.package-choice-body {
  display: grid;
  gap: 4px;
}

.package-choice-name {
  font-weight: 700;
}

.package-choice-desc {
  color: var(--muted);
  font-size: 0.9rem;
}
```

- [ ] **Step 7: Verify in the browser**

```bash
npm run dev
```

At http://localhost:5050: both rooms are listed; picking the three-person room shows three detail forms with distinct, non-colliding field ids; buying a one-person room lands on `/booking/<token>` showing the Task 8 placeholder. Confirm the booking really was created:

```bash
curl -s localhost:5050/api/bookings/<token-from-the-url> | head -40
```

- [ ] **Step 8: Run the tests and commit**

```bash
npm test
git add src/Checkout.jsx src/PackageChoice.jsx src/fields.jsx src/App.jsx src/styles.css
git commit -m "Offer both rooms and collect details for every guest"
```

---

### Task 7: Split editor

Lets the organizer divide the price, with live feedback and the assignment's rules enforced before submission.

**Files:**
- Create: `src/SplitEditor.jsx`
- Modify: `src/Checkout.jsx`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `parseAmount`, `formatMoney` from `src/format.js`; `validateShares` from `server/validation.js`; `SplitEditor` from Task 7 itself.
- Produces: `<SplitEditor selectedPackage mode onModeChange amounts onAmountChange onSplitEvenly errors disabled />` where `amounts` is an array of strings and `errors` uses the `shares` / `shares.<index>` keys from `validateShares`.

- [ ] **Step 1: Create the split editor**

Create `src/SplitEditor.jsx`:

```jsx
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
```

Note on the running total: amounts that are not yet valid numbers are skipped rather than treated as zero, so a half-typed field does not make the indicator jump around. `validateShares` is what rejects them on submit.

That skip is why the "covered" state needs `everyAmountEntered` as well as `remaining === 0`. Without it, `['1350', '1350', '']` would announce "the room is covered" — the two filled amounts already sum to the price — while the submitted shares are `[1350, 1350, NaN]` and the server rejects them. The organizer would be told the room is paid for and then bounced. The indicator must never state a money conclusion the submit path contradicts.

- [ ] **Step 2: Wire the editor into `Checkout.jsx`**

Four changes to `src/Checkout.jsx`:

Extend the imports:

```jsx
import { SplitEditor, splitEvenly } from './SplitEditor.jsx';
import { formatMoney, parseAmount, participantCountLabel } from './format.js';
import { validateParticipants, validatePayment, validateShares } from '../server/validation.js';
```

Add state next to the existing state hooks:

```jsx
  const [payMode, setPayMode] = useState('full');
  const [amounts, setAmounts] = useState(['']);
```

Replace the hard-coded `shares` line with a computed one, and keep the amount inputs in step with the room size by extending the existing resize effect:

```jsx
  useEffect(() => {
    if (!selectedPackage) {
      return;
    }
    setParticipants((current) =>
      resize(current, selectedPackage.participantCount, () => emptyParticipant(event.participantFields)));
    setAmounts((current) => resize(current, selectedPackage.participantCount, () => ''));
    if (selectedPackage.participantCount === 1) {
      setPayMode('full');
    }
    setErrors(withoutFormScopedErrors);
    setFormError(null);
  }, [selectedPackage?.participantCount]);

  const shares = payMode === 'split'
    ? amounts.map(parseAmount)
    : participants.map((_, index) => (index === 0 ? selectedPackage.price : 0));
```

Add the amount handlers beside `updateParticipant`:

```jsx
  function updateAmount(index, value) {
    setAmounts((current) => current.map((amount, position) => (position === index ? value : amount)));
    clearError(`shares.${index}`);
    clearError('shares');
  }

  function handleSplitEvenly() {
    setAmounts(splitEvenly(selectedPackage.price, selectedPackage.participantCount));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(next)) {
        if (key === 'shares' || key.startsWith('shares.')) {
          delete next[key];
        }
      }
      return next;
    });
    setFormError(null);
  }
```

Include share errors in submission validation:

```jsx
    const nextErrors = {
      ...validateParticipants(event.participantFields, participants, selectedPackage.participantCount),
      ...validateShares(shares, selectedPackage),
      ...validatePayment(payment),
    };
```

Render the editor after the participant fieldsets and before `<PaymentFields>`, but only when the room holds more than one guest:

```jsx
        {selectedPackage.participantCount > 1 ? (
          <SplitEditor
            selectedPackage={selectedPackage}
            mode={payMode}
            onModeChange={setPayMode}
            amounts={amounts}
            onAmountChange={updateAmount}
            onSplitEvenly={handleSplitEvenly}
            errors={errors}
            disabled={submitting}
          />
        ) : null}
```

Finally make the summary say what is charged now versus what the room costs:

```jsx
  const organizerShare = Number.isInteger(shares[0]) ? shares[0] : 0;
  const dueNow = formatMoney(organizerShare, selectedPackage.currency);
```

and add a row to the summary `<dl>`, above `summary-total`:

```jsx
            <div>
              <dt>You pay now</dt>
              <dd>{dueNow}</dd>
            </div>
```

- [ ] **Step 3: Style the split editor**

Append to `src/styles.css`:

```css
.pay-modes {
  display: grid;
  gap: 10px;
  margin-bottom: 8px;
}

.pay-mode {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  cursor: pointer;
}

.pay-mode-selected {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.split-editor {
  display: grid;
  gap: 12px;
  padding-top: 6px;
}

.split-head {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
}

.split-remaining {
  margin: 0;
  font-weight: 700;
}

.split-remaining-done {
  color: var(--accent);
}

.split-head .ghost {
  width: auto;
  padding: 8px 14px;
  font-size: 0.9rem;
}
```

- [ ] **Step 4: Verify in the browser**

```bash
npm run dev
```

Walk these cases at http://localhost:5050 with the three-person room:

- "Split evenly" fills 900 / 900 / 900 and the indicator reads "the room is covered".
- Typing 899 / 901 / 900 and submitting shows "more than your own share" under guests 2 and 3, and the booking is not created.
- 900 / 900 / 800 shows the "must add up to" message.
- 1350 / 1350 / 0 submits, the button reads "Pay ₪1,350", and the resulting booking has one payment link.
- Switching back to "Pay yourself" charges the full ₪2,700.

- [ ] **Step 5: Run the tests and commit**

```bash
npm test
git add src/SplitEditor.jsx src/Checkout.jsx src/styles.css
git commit -m "Let the organizer divide the room price between guests"
```

---

### Task 8: Organizer status page

The page the organizer returns to: who has paid, what is outstanding, the links to send, and the tickets once the room is covered.

**Files:**
- Create: `src/Ticket.jsx`
- Create: `src/BookingStatus.jsx`
- Modify: `src/App.jsx`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `fetchBooking` from `src/api.js`; the `PublicBooking` shape from Task 2.
- Produces:
  - `<Ticket event ticket eventPackage holderLabel />` from `src/Ticket.jsx` — the prop is named `holderLabel`, not `participantLabel`, so it does not shadow the helper of that name that `BookingStatus` imports from `format.js`
  - `<BookingStatus event token />` from `src/BookingStatus.jsx`

- [ ] **Step 1: Extract the ticket card**

Create `src/Ticket.jsx`, carrying over the markup from the deleted `Confirmation.jsx` so the existing `.ticket` styles keep applying:

```jsx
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
```

- [ ] **Step 2: Create the organizer page**

Create `src/BookingStatus.jsx`. It polls every five seconds while the booking is pending so shares appear without a manual refresh, and stops once the booking completes.

Two details here are load-bearing, not incidental. **A successful poll clears `loadError`.** Without that, one transient network blip would replace a working page with "This booking could not be loaded" permanently — the polling interval keeps running and keeps succeeding behind the frozen error screen, and nothing ever clears it, so only a manual reload recovers. This page is meant to be left open for hours while guests pay, which is exactly the window in which a blip is likely. **The copy button has a distinct failure state.** `navigator.clipboard` is undefined on insecure origins and `writeText` can reject; resetting to the idle "Copy" label would tell the organizer nothing, and they could paste unrelated clipboard content into a message to a guest.

The revert timer is held in a ref and cleared at the start of every `copy()` call for a reason that only bites once the failure state exists: a successful copy arms a 2-second revert, and if the next click fails before that timer fires, the stale timer would clobber `'failed'` back to `'idle'` and silently erase the warning. Clearing it on entry also covers unmount, for the case where a share is paid while a revert is still pending.

```jsx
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
      <section className="panel load-error">
        <h1>This booking could not be loaded</h1>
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
      <h2 id="booking-heading" ref={headingRef} tabIndex={-1}>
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
          return (
            <li className="share-row" key={participant.index}>
              <div className="share-who">
                <p className="share-name">{participantLabel(participant.index)}</p>
                <p className="share-contact">{participant.details.email}</p>
              </div>
              <p className="share-amount">{formatMoney(participant.amount, booking.currency)}</p>
              <p className={badge.className}>{badge.text}</p>
              {participant.payPath && participant.shareStatus === 'pending' ? (
                <CopyLink path={participant.payPath} />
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

function CopyLink({ path }) {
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
      <input className="copy-input" type="text" value={url} readOnly aria-label="Payment link" />
      <button className="ghost" type="button" onClick={copy}>
        {buttonText}
      </button>
      {copyState === 'failed' ? (
        <span className="copy-failed" role="alert">Copy the link from the box instead.</span>
      ) : null}
    </span>
  );
}
```

- [ ] **Step 3: Render it from `App.jsx`**

Import it and replace the Task 8 placeholder line:

```jsx
import { BookingStatus } from './BookingStatus.jsx';
```

```jsx
            {route.name === 'booking' ? <BookingStatus event={event} token={route.token} /> : null}
```

- [ ] **Step 4: Style the status page**

Append to `src/styles.css`:

```css
.booking {
  background: var(--cream);
  color: var(--ink);
  border-radius: var(--radius);
  padding: 28px;
  box-shadow: var(--shadow);
  display: grid;
  gap: 18px;
}

.share-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 10px;
}

.share-row {
  display: grid;
  grid-template-columns: minmax(140px, 1fr) auto auto minmax(0, 1.4fr);
  gap: 12px;
  align-items: center;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: 14px;
}

.share-name {
  margin: 0;
  font-weight: 700;
}

.share-contact {
  margin: 0;
  color: var(--muted);
  font-size: 0.85rem;
}

.share-amount {
  margin: 0;
  font-weight: 700;
  white-space: nowrap;
}

.badge {
  margin: 0;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(20, 12, 36, 0.08);
  font-size: 0.8rem;
  white-space: nowrap;
}

.badge-paid {
  background: var(--accent-soft);
  color: var(--accent);
}

.badge-pending {
  background: var(--danger-bg);
  color: var(--danger);
}

.copy-link {
  display: flex;
  gap: 8px;
  min-width: 0;
}

.copy-input {
  flex: 1;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 10px;
  font-size: 0.85rem;
}

.copy-link .ghost {
  width: auto;
  padding: 8px 14px;
  font-size: 0.9rem;
}

.copy-failed {
  color: var(--danger);
  font-size: 0.85rem;
}

.tickets {
  display: grid;
  gap: 14px;
}

@media (max-width: 760px) {
  .share-row {
    grid-template-columns: 1fr auto;
  }

  .copy-link {
    grid-column: 1 / -1;
  }
}
```

- [ ] **Step 5: Verify in the browser**

```bash
npm run dev
```

- Buy the one-person room: the page lands on `/booking/<token>` already complete, with one ticket.
- Create a 900/900/900 split: the page shows ₪900 of ₪2,700 collected, two "Waiting for payment" rows with copyable links, and no tickets.
- Reload the page: the state survives.
- In a second tab, pay one guest's link by hand and watch the first tab update within five seconds:
  ```bash
  curl -s -X POST localhost:5050/api/pay/<pay-token> -H 'Content-Type: application/json' \
    -d '{"payment":{"cardholderName":"Test User","cardNumber":"4242424242424242","expiry":"12/30","cvv":"123"}}'
  ```
- Open `/booking/garbage`: the page says the booking could not be loaded.

- [ ] **Step 6: Run the tests and commit**

```bash
npm test
git add src/BookingStatus.jsx src/Ticket.jsx src/App.jsx src/styles.css
git commit -m "Add the organizer booking status page"
```

---

### Task 9: Guest payment page

The page behind a payment link: what the booking is, what this guest owes, and a card form. No sign-up.

**Files:**
- Create: `src/GuestPayment.jsx`
- Modify: `src/App.jsx`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `fetchShare`, `payShare` from `src/api.js`; `PaymentFields`, `emptyPayment` from `src/fields.jsx`; `validatePayment` from `server/validation.js`; `Ticket` from Task 8.
- Produces: `<GuestPayment event token />`

- [ ] **Step 1: Create the guest page**

Create `src/GuestPayment.jsx`:

```jsx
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
  }, [Boolean(share)]);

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
      setShare(await payShare(token, payment));
    } catch (error) {
      setErrors(error.fields ?? {});
      setFormError(error.message ?? 'Payment could not be completed.');
      if (error.code === 'SHARE_ALREADY_PAID') {
        fetchShare(token).then(setShare).catch(() => {});
      }
    } finally {
      setSubmitting(false);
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
          {formError ? <p className="banner banner-error" role="alert">{formError}</p> : null}
          <button className="pay" type="submit" disabled={submitting}>
            {submitting ? 'Paying…' : `Pay ${amountDue}`}
          </button>
          <p className="summary-note">No account needed. Payment is simulated.</p>
        </div>
      </aside>
    </form>
  );
}
```

- [ ] **Step 2: Render it from `App.jsx`**

Import it and replace the Task 9 placeholder line:

```jsx
import { GuestPayment } from './GuestPayment.jsx';
```

```jsx
            {route.name === 'pay' ? <GuestPayment event={event} token={route.token} /> : null}
```

- [ ] **Step 3: Verify in the browser**

```bash
npm run dev
```

- Create a 900/900/900 split, copy guest 2's link, open it in a private window: the page shows the room, "You pay ₪900", and a card form — no sign-up anywhere.
- Pay it: the page thanks the guest and says ₪900 is still outstanding, with no ticket yet.
- Reopen the same link: it shows the paid state, not the form.
- Pay guest 3's link: that page shows a ticket, and the organizer tab now shows all three tickets.
- Open `/pay/garbage`: "This link is no longer valid".

- [ ] **Step 4: Run the tests and commit**

```bash
npm test
git add src/GuestPayment.jsx src/App.jsx src/styles.css
git commit -m "Add the guest share payment page"
```

---

### Task 10: End-to-end verification and documentation

Walks every scenario the assignment lists, then writes the run instructions and the decision note it asks for as deliverables.

**Files:**
- Modify: `server/bookings.test.js` (replace the flaky card-leak assertion, add a whitelist test)
- Create: `src/SplitEditor.test.js`
- Modify: `README.md`
- Create: `NOTES.md`

- [ ] **Step 1: Fix the flaky card-leak assertion**

`server/bookings.test.js`'s "never exposes the internal id or the card details" test asserts:

```js
assert.equal(JSON.stringify(booking).includes('4242'), false);
```

A serialized booking carries `randomUUID()` values — hex strings in which `4` and `2` are ordinary digits — so `4242` appears there by coincidence in roughly 1 run in 1130. The assertion is both flaky and weak: it would also pass if the code leaked a *differently formatted* card number.

Replace that one line with two that are neither:

```js
    assert.equal(JSON.stringify(booking).includes(validPayment.cardNumber), false);
    assert.deepEqual(
      Object.keys(booking.participants[0].details).sort(),
      ['birthDate', 'email', 'idNumber', 'phone'],
    );
```

The first searches for the whole card number, which cannot collide with hex. The second pins the `participantFields` whitelist in `server/bookings.js` — the mechanism that stops an arbitrary client-supplied key from being stored and echoed back — which until now had no test at all.

Then prove the whitelist assertion is load-bearing by adding a test beside it:

```js
  it('stores only the declared participant fields', () => {
    const booking = createBooking({
      eventSlug: 'desert-night',
      packageId: 'single-room',
      participants: [{ ...guest(1), cardNumber: '4242424242424242', role: 'admin' }],
      shares: [1000],
      payment: validPayment,
    });

    assert.deepEqual(
      Object.keys(booking.participants[0].details).sort(),
      ['birthDate', 'email', 'idNumber', 'phone'],
    );
    assert.equal(JSON.stringify(booking).includes('4242424242424242'), false);
  });
```

- [ ] **Step 2: Lock the splitEvenly invariants**

`splitEvenly` is new money math with no test, in a repo that already unit-tests pure client logic (`src/router.test.js`). Its two invariants are exactly the assignment's rules, so assert them directly.

Create `src/SplitEditor.test.js`:

```js
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getEventBySlug, getPackage } from '../server/events.js';
import { validateShares } from '../server/validation.js';
import { splitEvenly } from './SplitEditor.jsx';

const event = getEventBySlug('desert-night');
const triple = getPackage(event, 'triple-room');

describe('splitEvenly', () => {
  it('divides a price that splits exactly', () => {
    assert.deepEqual(splitEvenly(2700, 3), ['900', '900', '900']);
  });

  it('gives the remainder to the organizer', () => {
    assert.deepEqual(splitEvenly(2701, 3), ['901', '900', '900']);
    assert.deepEqual(splitEvenly(2702, 3), ['902', '900', '900']);
  });

  it('produces a division the server accepts', () => {
    const shares = splitEvenly(triple.price, triple.participantCount).map(Number);
    assert.deepEqual(validateShares(shares, triple), {});
  });

  it('never gives a guest more than the organizer, for any remainder', () => {
    for (let price = 2700; price <= 2708; price += 1) {
      const shares = splitEvenly(price, 3).map(Number);
      assert.equal(shares.reduce((sum, share) => sum + share, 0), price);
      assert.equal(shares.every((share) => share <= shares[0]), true);
    }
  });
});
```

Importing a `.jsx` file from a `node:test` file works here because `splitEvenly` is a plain function and Node parses the module's other JSX only when it is evaluated — if Node rejects the import, move `splitEvenly` into `src/format.js` and import it from there instead, updating `src/SplitEditor.jsx` and `src/Checkout.jsx` to match.

- [ ] **Step 3: Run the full suite**

```bash
npm test
```

Expected: every suite passes. Record the actual counts; do not claim a pass without seeing it. Run it several times — the assertion you just replaced was the suite's only known source of nondeterminism, so repeated green runs are the evidence that it is gone.

- [ ] **Step 4: Walk the seven assignment scenarios in the browser**

```bash
npm run dev
```

Confirm each one, and check the server log prints a state line for each booking and share change:

1. One-person room for ₪1,000 completes and issues a ticket.
2. Three-person room paid in full for ₪2,700 completes and issues three tickets.
3. Three-person room split 900/900/900: the organizer is charged ₪900 and the booking stays pending.
4. Both guests pay through their own links.
5. The organizer's page between payments shows exactly who has paid.
6. 899/901/900 and 900/900/800 cannot be submitted, and the messages say what to fix.
7. When the room is fully paid, all three participants have tickets.

- [ ] **Step 5: Rewrite the README's usage section**

Replace the "Try a purchase" section of `README.md` with:

````markdown
## Run

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open [http://localhost:5050](http://localhost:5050).

## Test

```bash
npm test
```

## Try a booking

Use obviously fictional details, for example:

- Phone: `0500000001`
- ID number: `000000001`
- Email: `guest@example.com`
- Birth date: any past date
- Card name: `Test User`
- Card number: `4242424242424242`
- Expiry: `12/30`
- CVV: `123`

**One-person room (₪1,000).** Pick the private room, fill in the details, pay. The
booking completes immediately and the ticket appears.

**Three-person room (₪2,700), paid by the organizer.** Pick the three-person room,
fill in details for all three guests, keep "Pay ₪2,700 yourself", and pay. All
three tickets are issued at once.

**Three-person room, split.** Choose "Split it between the guests" and either press
"Split evenly" or type the amounts. The amounts must add up to ₪2,700 and no guest
may be assigned more than you. Paying charges only your share; the booking page
then lists a payment link for each guest who still owes money. Open a link in
another browser window — no account is needed — and pay that share. The organizer's
page updates on its own. Once every share is paid, all three tickets appear.

Bookings live in memory: restarting the server clears them and invalidates the links.
````

- [ ] **Step 6: Write the decision note**

Create `NOTES.md`:

```markdown
# Product decisions and assumptions

## One model for every purchase

A one-person purchase and a three-person split are the same thing at different
sizes, so there is a single `Booking` with N participants, each holding an
assigned share. The one-person room is shares `[1000]`; an organizer paying for
everyone is `[2700, 0, 0]`; a split is e.g. `[900, 900, 900]`. A booking
completes — and issues a ticket to every participant — when every share is paid
or is zero. All the journeys in the assignment run through that one rule, and a
four-person room would only need a new entry in `server/data/events.json`.

## Links instead of accounts

The organizer and every paying guest reach the booking through an unguessable
token in the URL. A guest opening their link sees the room, their own share, and
a card form — no sign-up, and none of the other guests' personal details. In a
real product those links would arrive by SMS; here they are shown for copying, as
the assignment allows.

The organizer's link is durable rather than a one-off confirmation screen: they
can close the tab, come back, and still see who has paid. The page refreshes
itself every few seconds so a share landing shows up without a manual reload.

## Dividing the price

The organizer types each share, or presses "Split evenly", which divides the
price and gives any remainder to the organizer — which satisfies the rule that
the organizer pays at least as much as every guest. While typing, the form shows
how much of the room is assigned and how much is left. The same validation module
runs in the browser and on the server, so the rules cannot be bypassed by calling
the API directly.

A guest assigned ₪0 gets no payment link and is shown as having nothing to pay,
rather than as already paid — a distinction the organizer needs when chasing money.

## Assumptions

- Amounts are whole shekels.
- The organizer is always the first participant.
- The token in the link is the only access control.
- Tickets are issued only once the whole room is paid for.
- Duplicate guests (same email or ID) are allowed; the assignment does not ask
  otherwise.
- State is in memory and is lost when the server restarts, as the assignment allows.

## Out of scope

Authentication, sending SMS or email, refunds, cancellations, payment holds,
booking timers, inventory, and deployment — all excluded by the assignment. The
model leaves room for them: shares carry their own status and timestamps, so a
future hold-and-capture flow or a per-share refund would extend the participant
record rather than restructure the booking.
```

- [ ] **Step 7: Commit**

```bash
git add README.md NOTES.md
git commit -m "Document how to run the app and the decisions behind it"
```

---

## Verification checklist

Run before calling the work done:

- [ ] `npm test` passes in full, with output seen rather than assumed.
- [ ] `grep -rn "purchase" server src --include=*.js --include=*.jsx` returns nothing.
- [ ] No response body contains card details: covered by the assertions in `bookings.test.js` and `index.test.js`.
- [ ] All seven assignment scenarios walked in the browser.
- [ ] The server log prints a state line for `booking.created`, `share.paid`, and `booking.completed`.
