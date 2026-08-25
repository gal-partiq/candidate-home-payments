# Group room booking with split payment — design

Date: 2026-08-25
Branch: `anatoly-solution`
Source requirements: [ASSIGNMENT.md](../../../ASSIGNMENT.md)

## Goal

Extend the Desert Night checkout so groups can book a three-person room (₪2,700)
and divide the price between the three guests, while the existing one-person
room (₪1,000) keeps working.

## Scope

The scope is exactly what ASSIGNMENT.md asks for. Deliberately excluded, because
the assignment excludes them: authentication, sending SMS or email, refunds,
cancellations, payment holds and authorizations, booking timers, inventory, and
deployment. Where a decision is cheap, we prefer the option that leaves room for
those features later rather than the one that blocks them.

Group sizes other than three are not implemented, but nothing in the model,
validation, or UI hard-codes the number three: participant count comes from the
package definition.

## Architecture

### One model for every purchase

A purchase and a group booking are the same thing at different sizes. Rather
than a separate "split payment" feature living beside the existing purchase
flow, there is a single `Booking` with N participants, each holding an assigned
share. The three journeys the assignment lists are three shapes of one model:

| Journey | Shares | Result on creation |
|---|---|---|
| One-person room | `[1000]` | Booking completes immediately |
| Three-person room, organizer pays all | `[2700, 0, 0]` | Booking completes immediately |
| Three-person room, split | e.g. `[900, 900, 900]` | Booking stays pending until the last share is paid |

This removes the "pay in full" special case from the server entirely: paying in
full is a division where the organizer's share equals the package price. One
code path serves every journey, and adding a four-person package later means
adding a package to `events.json`, not new logic.

`server/purchases.js` and `POST /api/purchases` are replaced by the booking
module and its endpoints. Their test coverage moves to the booking tests rather
than being dropped. Preserving the one-person purchase is a product requirement,
not a requirement to keep an internal URL that nothing calls.

### Data model

Bookings live in an in-memory `Map`, following the existing `purchases.js`
pattern.

```
Booking {
  id: uuid                       // internal, never exposed
  eventId, packageId, currency
  totalPrice: number             // package price, whole shekels
  status: 'pending' | 'completed'
  organizerToken: uuid           // capability URL for the status page
  participants: [                // participants[0] is always the organizer
    {
      details: { phone, idNumber, email, birthDate }
      amount: number             // assigned share, integer >= 0
      shareStatus: 'pending' | 'paid' | 'not_required'
      payToken: uuid | null      // guest shares that owe money; outlives payment
      paidAt: iso8601 | null
      ticket: { id, status } | null
    }
  ]
  createdAt: iso8601
}
```

Decisions embedded here:

- **`not_required` is a distinct share status**, not `paid` with amount 0. A
  guest assigned ₪0 owes nothing and gets no payment link, and the UI says so in
  those words rather than claiming they paid.
- **Tokens are capabilities.** The internal booking `id` is never sent to a
  client. The organizer reaches the booking through `organizerToken`; each
  paying guest reaches their share through their own `payToken`. Unguessable
  UUIDs stand in for the SMS-delivered links the real product would use. A
  `payToken` keeps resolving after the share is paid, so a guest who reopens
  their link sees the paid state and, once the room is fully paid, their ticket.
- **Tickets hang off participants, not the booking**, and stay `null` until the
  booking completes. The assignment issues a ticket per guest.
- **Money is whole shekels.** Non-integer shares are a validation error. This
  keeps split arithmetic exact without introducing a money type.

### Completion rule

A booking is `completed` when every share is `paid` or `not_required`. At that
moment every participant is issued a ticket. This single rule covers all three
journeys, including the ones that complete during creation, so there is no
separate "is this a group booking?" branch.

### API

Error handling follows the existing convention: `{ error: { code, message,
fields? } }`, with `VALIDATION_ERROR` and a `fields` map for form errors.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/bookings` | Create a booking: package, participants with shares, organizer card. Charges the organizer's share. Returns the organizer token and the payment links |
| `GET` | `/api/bookings/:organizerToken` | Organizer status: participants, shares, who has paid, outstanding links, tickets |
| `GET` | `/api/pay/:payToken` | Guest view: what the booking is, the share owed, whether it is already paid |
| `POST` | `/api/pay/:payToken` | Pay that share with card details |

Responses never echo card details — asserted in tests, as the starter does today.

### Share validation

Validation lives in `server/validation.js` and is imported by both the server
and the React form, matching how the starter already shares participant and
payment validation. It is written for N participants:

1. The number of shares equals the package's `participantCount`.
2. Every share is an integer ≥ 0.
3. The shares sum exactly to the package price.
4. No share exceeds the organizer's share (equal is allowed).

Assignment examples used directly as test cases: `900/900/900`, `1350/1350/0`,
and `901/900/899` are valid; `899/901/900` and `900/1800/0` are not.

### Logging

State changes print to the server log in the starter's style: booking created,
share paid, booking completed — with amounts and status, without card details or
participant personal data.

## Frontend

### Routing

A small History API router (roughly 30 lines, no new dependency, consistent with
the starter's dependency-light setup) serves three routes:

- `/` — checkout
- `/booking/:organizerToken` — organizer status page
- `/pay/:payToken` — guest payment page

### Checkout (`/`)

One page that unfolds as choices are made:

1. **Room choice** — radio cards rendered from `event.packages`, so a new package
   in `events.json` appears in the UI without code changes.
2. **Participant details** — one block per participant, built from the existing
   `participantFields` schema and `SchemaField` component. The three-person room
   labels them "You (organizer)", "Guest 2", "Guest 3".
3. **Payment choice** — "Pay the full ₪2,700" or "Divide between participants".
   Choosing to divide reveals an amount input per participant, a live
   "₪X of ₪2,700 assigned, ₪Y left" indicator, a **Split evenly** helper that
   prefills equal shares and gives any remainder to the organizer (which
   satisfies the organizer-pays-most rule by construction), and inline errors in
   the assignment's own terms.
4. **Organizer card details** and a submit button reading `Pay ₪X`, where X is
   the organizer's share — not the room price — so the amount being charged now
   is unambiguous.

On success the app navigates to `/booking/:organizerToken`. Bookings that
complete on creation land on the same page in its completed state; this replaces
the current `Confirmation.jsx` screen.

### Organizer status page (`/booking/:organizerToken`)

A headline state ("₪1,800 of ₪2,700 collected — waiting on 1 guest"), then a row
per participant showing an identifying detail, the assigned share, and a badge:
paid, pending, or nothing to pay. Pending rows carry the payment link with a
Copy button. The page polls every few seconds so an organizer watching it sees
shares land without a manual refresh. Once complete, it shows the paid state and
all three tickets.

Because the URL is a durable capability link, the organizer can close the tab
and come back — the status survives a refresh, which a session-only confirmation
screen would not.

### Guest payment page (`/pay/:payToken`)

Three things only, no sign-up: what the booking is (event, room, total price),
the share owed, and a card form with a pay button. The event's own schema
collects no names, so the guest page identifies the booking by the event and
room rather than by the organizer. After paying: a thank-you state, plus the
guest's ticket if that payment completed the booking.

### Error states

Unknown or malformed token → "This link is no longer valid." Already-paid share
→ the paid state instead of a form; the `POST` is guarded server-side and returns
409 if it races.

## Tests

`node:test` with a real `app.listen(0)` and `fetch`, matching the starter.

**`validation.test.js`** — share division: the assignment's valid examples
(`900/900/900`, `1350/1350/0`, `901/900/899`), its invalid examples
(`899/901/900`, `900/1800/0`), wrong total, wrong number of shares, negative and
non-integer amounts.

**`bookings.test.js`** — covering the assignment's seven scenarios:

- One-person room completes on creation, issues a ticket, and does not echo card
  details (carried over from the current purchase tests).
- Three-person room paid in full completes on creation with three tickets.
- Three-person split: creation leaves the booking pending with the organizer's
  share paid; payment links exist only for guests who owe money; a ₪0 guest has
  no link.
- A guest reads their share through `GET /api/pay/:payToken` and pays it.
- The organizer's status between payments reflects exactly who has paid.
- The final payment completes the booking and issues all three tickets.
- Invalid divisions return 400 with field errors; repeat payment returns 409;
  unknown tokens return 404.

Pure client logic — route parsing, and `splitEvenly`'s division invariants — is
unit-tested under `node --test`, while the React components themselves have no
automated tests and are verified by walking the scenarios in a browser.

## Assumptions

- Amounts are whole shekels.
- The organizer is always the first participant.
- Token links are the only access control; the real product would send them by
  SMS.
- Tickets are issued only when the whole room is paid for.
- Participants are not checked for uniqueness (duplicate email or ID is allowed);
  the assignment does not ask for it.
- State is in memory and is lost when the server restarts, as the assignment
  permits.

## Deliverables

- Updated `README.md`: install, run, and how to walk the group scenarios.
- `NOTES.md`: product decisions and assumptions, as the assignment requests.
