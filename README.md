# Desert Night checkout

Checkout for a party ticket with an overnight room. A group can book the three-person room and divide the price between them, or one person can pay for the whole room. Payment and storage are simulated: nothing is charged, and bookings live in memory until the server restarts.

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
- Birth date: any date at least 18 years ago, for example `1990-01-01`
- Card name: `Test User`
- Card number: `4242424242424242`
- Expiry: `12/30`
- CVV: `123`

**One-person room (₪1,000).** Pick the private room, fill in the details, pay. The
booking completes immediately and the ticket appears.

**Three-person room (₪2,700), paid by the organizer.** Pick the three-person room,
fill in details for all three guests — each needs their own phone number, ID number
and email address — keep "Pay ₪2,700 yourself", and pay. All three tickets are
issued at once.

**Three-person room, split.** Choose "Split it between the guests" and either press
"Split evenly" or type the amounts. The amounts must add up to ₪2,700 and no guest
may be assigned more than you. Paying charges only your share; the booking page
then lists a payment link for each guest who still owes money. Open a link in
another browser window — no account is needed — and pay that share. The organizer's
page updates on its own. Once every share is paid, all three tickets appear.

Bookings live in memory: restarting the server clears them and invalidates the links.

## What the form enforces

The rules below are checked in the browser as the form is filled in and again on
the server when the booking is posted, so calling the API directly cannot bypass
them. Both sides run `server/validation.js`, which keeps the wording identical.

**Every participant is 18 or older.** The minimum comes from `minAge` in the
`birthDate` field of `server/data/events.json`, and the date picker caps itself at
the eighteenth birthday rather than at today. Age is measured on the day of
booking, not on the night of the event.

**No two guests share contact details.** Phone number, ID number and email address
are marked `unique` in the same schema: within one booking each must belong to a
single person, since tickets and payment links are addressed by them. Formatting
and case are ignored, so `050-000-0001` matches `0500000001` and
`GUEST@Example.com` matches `guest@example.com`. The later guest is flagged, not
the first. Birth dates may repeat.

**The organizer pays the largest share.** The amounts must total the room price,
and no guest may be assigned more than the organizer. The split editor says so
while the amounts are being typed, naming the guests who are over, instead of
waiting for the payment to be rejected.

**Payment links are announced before they are needed.** Before any money moves,
the split editor states that paying your own share produces a copyable payment
link for each guest who still owes money, and that tickets are issued once the
room is fully paid.

Adding a rule is usually a schema edit, not a code change: `required`, `minDigits`,
`maxDigits`, `pattern`, `notFuture`, `minAge`, `unique` and `fullWidth` are all read
from the event's `participantFields`.

## Layout notes

Two rules in `src/styles.css` look like mistakes and should be left alone; a
third explains why widths are declared where they are.

**The panel legend is floated.** Every card is a `<fieldset>` and its title a
`<legend>`. Browsers place a legend in the fieldset's top border area, which the
card's background and padding never reach, so the top half of every title used to
render outside the card. Floating the legend is how the spec lets an author opt out
of that placement; `clear` on the element after it keeps the original spacing.

**`.field` sets `align-content: start`.** Fields share a grid row and stretch to the
tallest field in it. Left to stretch, the spare height is divided between the label
and input rows, so a field whose neighbour carries an error or help text it does not
drew a taller input sitting lower than that neighbour.

**Field width comes from the schema, not the grid position.** A field spans the row
because it is marked `fullWidth`, which renders as `.field-wide`. The rule this
replaced keyed off `:nth-child(1)` and `:nth-child(2)`, which happened to suit the
participant card but also stretched the first two amounts in a split, leaving the
third one half the size of the others.

## Assignment

See [ASSIGNMENT.md](./ASSIGNMENT.md).
