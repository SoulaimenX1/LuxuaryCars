import { describe, expect, it } from 'vitest';

import { checkLicence } from './licence-check.js';

const rules = { supercarMinAge: 25, hypercarMinAge: 28, minLicenceYears: 2 };
const now = new Date('2026-12-28T12:00:00Z');
const good = { dateOfBirth: '1990-05-05', issuedOn: '2012-01-01', expiresOn: '2035-01-01' };
const check = (change: Partial<typeof good>) => checkLicence({ ...good, ...change }, rules, now).join(' ');

describe('checkLicence', () => {
    it('has nothing to say about an experienced driver', () => expect(check({})).toBe(''));

    it('gives the first possible booking day of a new driver', () =>
        expect(check({ issuedOn: '2025-03-01' })).toContain('from 2027-03-01'));

    it('gives the age limits that still apply', () => {
        expect(check({ dateOfBirth: '2000-02-29', issuedOn: '2019-01-01' })).toBe('Hypercars are available from age 28 (2028-02-29).');
        expect(check({ dateOfBirth: '2003-01-01', issuedOn: '2021-06-01' })).toContain('Supercars are available from age 25 (2028-01-01).');
    });

    it('warns about a close expiry and impossible dates', () => {
        expect(check({ expiresOn: '2027-01-15' })).toContain('expires soon, on 2027-01-15');
        expect(check({ dateOfBirth: '2000-01-01' })).toContain('before the age of 16');
    });
});
