'use client';

import Link from 'next/link';
import { useMemo, useState, type FormEvent } from 'react';

import { readApiError } from '@/lib/error-messages';

import styles from './verify-email.module.css';

/** Every country with its name, sorted. Codes without a name are not countries. */
function listCountries(): [string, string][] {
  const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
  const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const notCountries = new Set(['EU', 'EZ', 'UN', 'XA', 'XB', 'ZZ', 'QO']);
  return letters
    .flatMap((a) => letters.map((b) => a + b))
    .filter((code) => !notCountries.has(code) && Intl.getCanonicalLocales(`und-${code}`)[0] === `und-${code}`)
    .map((code): [string, string] => [code, names.of(code) ?? ''])
    .filter(([, name]) => name)
    .sort((x, y) => x[1].localeCompare(y[1]));
}

const FIELDS = [
  { name: 'dateOfBirth', label: 'Date of birth' },
  { name: 'licenseIssuedOn', label: 'Licence issued on' },
  { name: 'licenseExpiresOn', label: 'Licence expires on' },
] as const;

/** Driving licence, entered right after the e-mail link without signing in. */
export function LicenceForm({ token }: { token: string }) {
  const countries = useMemo(() => listCountries(), []);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notes, setNotes] = useState<string[] | null>(null);
  const today = new Date().toISOString().slice(0, 10);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    if (String(values.licenseExpiresOn) <= String(values.licenseIssuedOn)) {
      setError('The expiry date must be after the issue date.');
      return;
    }
    setSaving(true);
    try {
      const response = await fetch('/api/customer-profile/email-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, licenceToken: token }),
      });
      if (!response.ok) {
        setError((await readApiError(response, 'Unable to save your driving licence. Please try again.')).message);
        return;
      }
      const data = (await response.json()) as { notes?: string[] };
      setNotes(data.notes ?? []);
    } catch {
      setError('Unable to save your driving licence. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  if (notes) {
    return (
      <div role="status">
        <h2 className={styles.title}>Driving licence saved</h2>
        <p className={styles.subtitle}>
          {notes.length ? 'Good to know before you book:' : 'Everything is ready. You can now book a car.'}
        </p>
        {notes.length > 0 && (
          <ul className={styles.infoBox}>
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        )}
        <Link href="/vehicles" className={styles.btnPrimary}>
          Choose a car
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit}>
      <h2 className={styles.title}>Email verified. Now your driving licence</h2>
      <p className={styles.subtitle}>We check it automatically and tell you right away.</p>
      {error && (
        <div className={styles.errorBanner} role="alert">
          {error}
        </div>
      )}
      <div className={styles.fieldGroup}>
        <label htmlFor="licenseNumber" className={styles.fieldLabel}>
          Licence number
        </label>
        <input id="licenseNumber" name="licenseNumber" className={styles.textInput} required maxLength={50} autoComplete="off" />
      </div>
      <div className={styles.fieldGroup}>
        <label htmlFor="licenseCountry" className={styles.fieldLabel}>
          Licence country
        </label>
        <select id="licenseCountry" name="licenseCountry" className={styles.textInput} required defaultValue="">
          <option value="" disabled>
            Choose a country
          </option>
          {countries.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {FIELDS.map(({ name, label }) => (
        <div key={name} className={styles.fieldGroup}>
          <label htmlFor={name} className={styles.fieldLabel}>
            {label}
          </label>
          <input
            id={name}
            name={name}
            type="date"
            className={styles.textInput}
            required
            {...(name === 'licenseExpiresOn' ? { min: today } : { max: today })}
          />
        </div>
      ))}
      <button type="submit" className={styles.btnPrimary} disabled={saving}>
        {saving ? 'Checking…' : 'Save my driving licence'}
      </button>
    </form>
  );
}
