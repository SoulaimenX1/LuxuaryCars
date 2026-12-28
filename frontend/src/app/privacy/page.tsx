import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage from '@/components/legal-page';
import { SITE_CONTACT as contact } from '@/lib/site-contact';
import { getSiteSettings } from '@/lib/site-settings';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'What personal data Luxury Cars collects, why, and how to have it corrected or deleted.',
};

export default async function PrivacyPage() {
  const settings = await getSiteSettings();
  const email = <a href={`mailto:${settings.supportEmail}`}>{settings.supportEmail}</a>;

  return (
    <LegalPage title="Privacy policy" updated="28 December 2026">
      <section>
        <h2>Who is responsible</h2>
        <p>
          {contact.legalName}, {contact.addressLine}, {contact.postalCode} {contact.city},{' '}
          {contact.country}. For any question about your data, write to {email}.
        </p>
      </section>
      <section>
        <h2>What we collect</h2>
        <ul>
          <li>Your account: name, email, phone number and an encrypted form of your password.</li>
          <li>Your driver profile: date of birth, address and driving licence details.</li>
          <li>Your bookings: cars, dates, prices, contracts, invoices, and vehicle condition at pickup and return.</li>
          <li>Your payments: amount, date and status. Card numbers are entered on Stripe and never reach our servers.</li>
          <li>Your messages, reviews and saved cars.</li>
          <li>Security records: sign-in times, IP address and browser type.</li>
        </ul>
      </section>
      <section>
        <h2>Why we use it</h2>
        <ul>
          <li>To prepare and carry out your rental contract, including checking your age and licence.</li>
          <li>To meet our legal duties, such as keeping invoices.</li>
          <li>To protect accounts, cars and payments against fraud. This is our legitimate interest.</li>
          <li>To answer the messages you send us.</li>
        </ul>
        <p>We do not sell your data and we do not use it for advertising.</p>
      </section>
      <section>
        <h2>Who receives it</h2>
        <ul>
          <li>Our showroom team, only as needed for their work.</li>
          <li>Stripe, which processes online payments under its own privacy policy.</li>
          <li>Our hosting and email providers, which act on our instructions.</li>
          <li>Public authorities, when the law requires it, for example for a traffic fine.</li>
        </ul>
        <p>
          Some providers may process data outside the European Economic Area. They must then use the
          safeguards required by European law.
        </p>
      </section>
      <section>
        <h2>How long we keep it</h2>
        <p>
          We keep your account while it is open. Contracts, invoices and payment records are kept for as
          long as accounting and tax law requires.
        </p>
      </section>
      <section id="cookies">
        <h2>Cookies</h2>
        <p>
          We only use what the site needs to work: two cookies that keep you signed in, and small settings
          stored in your browser, such as your chosen currency and the light or dark theme. There are no advertising or tracking cookies.
        </p>
      </section>
      <section>
        <h2>Your rights</h2>
        <p>
          You can ask to see, correct, delete, limit or receive a copy of your data, and object to its use.
          Write to {email}. You can correct most details yourself in{' '}
          <Link href="/account/profile">your profile</Link>.
        </p>
        <p>
          You can also complain to the data protection authority of your country. In Hungary, this is the
          NAIH (<a href="https://www.naih.hu" rel="noopener noreferrer" target="_blank">naih.hu</a>).
        </p>
      </section>
    </LegalPage>
  );
}
