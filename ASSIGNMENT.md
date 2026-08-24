# Group room purchase

## Background

The starter application sells a party ticket that includes overnight accommodation. Today, a customer can buy a one-person room for ₪1,000.

The existing purchase journey is intentionally small:

- The customer enters the participant's phone number, ID number, email address, and birth date.
- The customer enters credit-card details in the same purchase form (use fake details)
- One **Purchase** action completes the payment and saves the participant details.
- Payment and storage are simulated. No real payment provider or database is involved.

## The opportunity

We would also like groups of three friends to be able to reserve a room together. A three-person room costs ₪2,700.

Groups do not always pay in the same way. One person may pay the entire price, or the friends may divide it between them. When payment is divided, the person starting the booking needs a practical way to involve the other guests and understand whether the room has been fully paid for.

## Your assignment

Extend the product to support the three-person room while preserving the existing one-person purchase.

### Choosing a room

A customer should be able to choose between:

- A one-person room for ₪1,000
- A three-person room for ₪2,700

The customer should be able to understand what they selected and how much it costs before committing to the purchase.

### Booking a three-person room

For a three-person room, collect the required participant details for all three guests:

- Phone number
- ID number
- Email address
- Birth date

The person starting the booking is one of the three participants.

### Choosing how to pay

The person starting the booking should be able to:

- Pay the full ₪2,700 immediately; or
- Divide the ₪2,700 between the three participants.

For a split payment:

- The person starting the booking chooses the amount assigned to each participant.
- A guest may be assigned ₪0 and therefore not need to pay.
- The three amounts must total ₪2,700.
- No other guest may be assigned more than the person starting the booking. In other words, the organizer must pay the largest share, although another guest may pay the same amount.
- Their own share is paid when the booking is created.
- The booking remains pending until the entire ₪2,700 has been paid.

Examples of valid divisions include ₪900 / ₪900 / ₪900, ₪1,350 / ₪1,350 / ₪0, and ₪901 / ₪900 / ₪899, with the organizer listed first. Examples such as ₪899 / ₪901 / ₪900 and ₪900 / ₪1,800 / ₪0 are not valid.

### Collecting the remaining payments

After the first payment succeeds, provide a separate payment link for each participant who still owes money. Each link should allow that participant to pay the amount assigned to them.

In the real product, these links would be sent by SMS to the relevant paying guests. For this exercise, the links only need to be displayed so they can be copied; no SMS integration is required. A guest assigned ₪0 does not need a payment link.

The booking organizer should have a place where they can:

- See each participant and their assigned amount
- See which shares have been paid and which are still pending
- Copy the outstanding payment links
- Clearly understand when the booking is fully paid

Once every assigned share has been paid, the booking should be shown as complete and all three guests should receive their tickets. Ticket delivery may be represented within the application; no real SMS, email, or ticketing integration is required.

## Expected scenarios

Your solution should support these journeys:

1. A customer buys the existing one-person room for ₪1,000.
2. A customer books a three-person room and pays the full ₪2,700.
3. A customer books a three-person room, assigns valid shares totaling ₪2,700, and pays at least ₪900.
4. The other participants open their individual links and pay their assigned shares.
5. The organizer checks the booking between payments and sees an up-to-date status.
6. Invalid payment divisions cannot be submitted, and the customer can understand what needs to be corrected.
7. When the full room price has been paid, all three participants receive tickets.

## Scope

This is a simulated product:

- Do not use a real payment provider or real card details.
- Data may remain in memory and may be lost when the server restarts.
- There is no database. Keep the working state in memory and print useful, non-sensitive booking and payment state changes in the backend logs.
- Links only need to work while the starter server and its in-memory data are running.
- Authentication, sending messages, refunds, cancellations, inventory management, and production deployment are outside the assignment.

Use obviously fictional participant and payment details while developing or demonstrating the solution.

## Product expectations

- Treat this as a solution intended for actual buyers, not only as a demonstration of the required operations.
- Real room packages are customizable. Although this exercise introduces a three-person room, prefer decisions that can reasonably support different group sizes in the future.

## Deliverables

Submit the completed application together with:

- Clear instructions for installing and running it
- A short note describing important product decisions or assumptions you made
- Any tests you chose to include

