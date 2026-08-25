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

## Assignment

See [ASSIGNMENT.md](./ASSIGNMENT.md).
