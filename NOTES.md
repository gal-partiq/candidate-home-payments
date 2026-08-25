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
how much of the room is assigned and how much is left, and says as soon as a guest
is given more than the organizer rather than waiting for the payment to be
rejected. It also says, before any money moves, that paying will produce a
payment link for each guest who still owes something — the part of the flow a
first-time organizer cannot otherwise predict. The rules cannot be bypassed
by calling the API directly because the server enforces them; the same validation
module also running in the browser just keeps its messages identical to the
server's.

A guest assigned ₪0 gets no payment link and is shown as having nothing to pay,
rather than as already paid — a distinction the organizer needs when chasing money.

## One person per seat, and everyone an adult

Each participant is a distinct person, so the phone number, ID number and email
address of one guest cannot repeat on another in the same booking: their tickets
and payment links are addressed by those details, and a repeat is almost always a
copy-paste slip rather than an intention. The comparison ignores formatting and
case, so `050-000-0001` and `0500000001`, or `guest@example.com` and
`GUEST@Example.com`, are the same person. The rule flags the later guest, since
the first entry is usually the one that is right. Birth dates may of course repeat.

The room is an overnight stay at a late-night party, so every participant must be
at least 18. The rule lives in the field schema (`minAge`) beside the existing
ones rather than in code, which also lets the date picker cap itself at the
eighteenth birthday instead of merely at today.

## Assumptions

- Amounts are whole shekels.
- The organizer is always the first participant.
- The token in the link is the only access control.
- Tickets are issued only once the whole room is paid for.
- Age is measured on the day of booking, not on the night of the event: a guest
  who turns 18 between the two has to be added by someone else.
- Contact details are unique within a booking, not across bookings; the same
  person may book a second room.
- State is in memory and is lost when the server restarts, as the assignment allows.

## Out of scope

Authentication, sending SMS or email, refunds, cancellations, payment holds,
booking timers, inventory, and deployment — all excluded by the assignment. The
model leaves room for them: shares carry their own status and timestamps, so a
future hold-and-capture flow or a per-share refund would extend the participant
record rather than restructure the booking.
