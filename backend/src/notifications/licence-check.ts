/** Automatic reading of a driving licence, used in the customer and admin notices. */
export interface LicenceDates {
    dateOfBirth: string;
    issuedOn: string;
    expiresOn: string;
}

export interface LicenceRules {
    supercarMinAge: number;
    hypercarMinAge: number;
    minLicenceYears: number;
}

const EXPIRY_WARNING_DAYS = 90;
const YOUNGEST_DRIVER = 16;

/** Same day, some years later. 29 February becomes 1 March in a common year. */
function yearsAfter(isoDate: string, years: number): string {
    const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number);
    return new Date(Date.UTC(year + years, month - 1, day)).toISOString().slice(0, 10);
}

/** What the customer and the team should know. An empty list means nothing to report. */
export function checkLicence(licence: LicenceDates, rules: LicenceRules, now = new Date()): string[] {
    const today = now.toISOString().slice(0, 10);
    const notes: string[] = [];

    if (licence.issuedOn < yearsAfter(licence.dateOfBirth, YOUNGEST_DRIVER)) {
        notes.push(`The licence was issued before the age of ${YOUNGEST_DRIVER}: check the dates.`);
    }

    const experienced = yearsAfter(licence.issuedOn, rules.minLicenceYears);
    if (experienced > today) {
        notes.push(`Bookings are possible from ${experienced}: the licence must be held for ${rules.minLicenceYears} years.`);
    }

    const supercar = yearsAfter(licence.dateOfBirth, rules.supercarMinAge);
    const hypercar = yearsAfter(licence.dateOfBirth, rules.hypercarMinAge);
    if (supercar > today) notes.push(`Supercars are available from age ${rules.supercarMinAge} (${supercar}).`);
    if (hypercar > today) notes.push(`Hypercars are available from age ${rules.hypercarMinAge} (${hypercar}).`);

    const daysLeft = Math.floor((Date.parse(licence.expiresOn) - Date.parse(today)) / 86_400_000);
    if (daysLeft <= EXPIRY_WARNING_DAYS) notes.push(`The licence expires soon, on ${licence.expiresOn.slice(0, 10)}.`);

    return notes;
}
