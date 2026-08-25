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

## Layout notes

Two rules in `src/styles.css` look like mistakes and should be left alone.

**The panel legend is floated.** Every card is a `<fieldset>` and its title a
`<legend>`. Browsers place a legend in the fieldset's top border area, which the
card's background and padding never reach, so the top half of every title used to
render outside the card. Floating the legend is how the spec lets an author opt out
of that placement; `clear` on the element after it keeps the original spacing.

**`.field` sets `align-content: start`.** Fields share a two-column grid and stretch
to the tallest field in their row. Left to stretch, the spare height is divided
between the label and input rows, so a field with no help text or error — Birth date,
beside Email address — drew a taller input sitting lower than its neighbour.

## Assignment

See [ASSIGNMENT.md](./ASSIGNMENT.md).
