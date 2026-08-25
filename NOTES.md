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
how much of the room is assigned and how much is left. The rules cannot be bypassed
by calling the API directly because the server enforces them; the same validation
module also running in the browser just keeps its messages identical to the
server's.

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
