/** Standard terms, shared by the quotation PDF and the online quote. */

export const DEPOSIT_TERMS = `A deposit is required to secure the aircon package at the quoted price. This price is valid for 30 days from an official payment details (quotation / invoice) issued date. Any changes, upgrades, or revisions made after 30 days will be subject to the latest rates and a revised deposit amount.`;

export const INSTALLATION_TERMS = `All aircon installation works are carried out in accordance to MOM & BCA safety rules & regulations.

Aircon installation involves hacking and drilling of walls and tiles.
Owners are responsible to protect their tiles, vinyl flooring, wall papers, limewash painting, doors and furnitures.
Highly recommend for aircon works to be completed before installation of any surface design works.

If Aircon installation cannot be proceeded on booked installation date due to unfinished existing renovation works, tiling, electrical wiring etc…
$160 will be charged for each rescheduled trip.

Please observe if there are any water seepage for HDB installation without aircon ledge as we are unable to test for water seepage from exterior HDB holes. Above All Aircon are not liable for water seeping as it is the owner's responsibility to observe and update us if there's water coming in after rain.`;

/** Share of the total normally asked for upfront. */
export const DEPOSIT_RATE = 0.4;
/** How long a quote stays open. */
export const QUOTE_VALID_DAYS = 30;

export const suggestedDeposit = (total: number) => Math.round(Math.max(0, total) * DEPOSIT_RATE * 100) / 100;
