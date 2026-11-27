# 12 — Script Oral en Anglais pour le Professeur (Professor Presentation Script)

Ce script vous donne exactement **quoi dire à voix haute en anglais simple, clair et professionnel** pendant toute votre démonstration, segment par segment, plus les réponses prêtes à l'emploi pour les questions exigeantes du jury.

---

## 0. Introduction (30 secondes)

> "Good morning / afternoon Professor. Today I am presenting **LUXUAR**, a full-stack luxury car rental platform built with **Next.js 16** on the frontend, **NestJS 12** and TypeScript on the backend, and **PostgreSQL 15** across **92 database tables**.
>
> Instead of just showing screens, I will take you through one continuous, connected story: starting as a public visitor, registering and verifying a customer account, booking a luxury vehicle with dynamic pricing and real-time concurrency protection, unlocking our Zero-Trust admin console with MFA, processing Stripe test payments and PDF documents, inspecting our statistical and rule-based algorithms, and finally verifying PostgreSQL records and automated tests."

---

## 1. Site Public (`DEMO-001` à `DEMO-008`)

- **Page d'accueil & Catalogue :**
  > "Starting on the public storefront, visitors can browse all **59 physical vehicles** across **14 luxury brands**, switch seamlessly between **light and dark modes**, preview prices in **EUR, USD, GBP, or CHF**, and filter vehicles by live date availability, category, brand, and sorting."
- **Détail véhicule & Disponibilité :**
  > "When opening a vehicle detail page, all specifications, photo galleries, verified customer reviews, and showroom handover hours come directly from PostgreSQL. Each physical car is bound to one dedicated flagship showroom for pickup and return."

---

## 2. Authentification Client & Profil (`DEMO-009` à `DEMO-021`)

- **Inscription & Mailpit :**
  > "Next, let's create a customer account. Passwords require at least 12 characters and are hashed with **Argon2id**. Registration immediately enqueues a time-limited verification email—valid for 5 minutes—into our encrypted outbox, which we can see arriving right away in **Mailpit**."
- **Vérification e-mail anti-scanner & Cookies HttpOnly :**
  > "Notice that clicking the Mailpit link sends a secure **POST** request from the verification page rather than verifying on GET, preventing email security scanners from consuming the token. When signing in, our Next.js Backend-for-Frontend stores short-lived 15-minute access tokens and rotating refresh tokens inside **HttpOnly cookies**, keeping tokens invisible to browser JavaScript."
- **Profil & Passkeys :**
  > "In the client profile, we register a valid driving licence—verified against age and expiry rules—and we can also enroll a biometric **FIDO2 Passkey** via Windows Hello for passwordless login."

---

## 3. Cycle Complet de Réservation (`DEMO-047` à `DEMO-053`)

- **Création de réservation :**
  > "Now let's book a luxury vehicle through our eight-step booking workflow. The monthly calendar shows real slot availability in 30-minute increments inside agency hours, lets us select optional services and a valid promo code like `WELCOME10`, and submits an authoritative server-side reservation in **pending** status."
- **Approbation & Paiement Stripe Test Mode :**
  > "Switching to the Admin Console, once I approve this pending booking, PostgreSQL sets a 24-hour payment window and pushes a real-time **Server-Sent Event** alert to the customer's notification bell plus an email in Mailpit. On the customer's payment portal, we pay both the rental amount and the refundable security deposit using **Stripe Test Mode** (or request counter settlement at the agency), immediately confirming the booking and generating the customer's 8-digit one-time check-in pass and downloadable PDF contract."
- **Location active & Retour / Caution :**
  > "When pickup time arrives, confirmed rentals transition to active custody, where telemetry, PDF contracts, and overdue monitoring apply. At return, staff confirm vehicle condition and settle the escrow deposit—choosing full, partial, or zero refund—which closes the lifecycle, frees the vehicle, issues the PDF invoice, and unlocks verified review submission."

---

## 4. Disponibilité Temps Réel & Concurrence (`DEMO-054`)

> "To prove real-time availability without race conditions, I have two separate customer sessions open on the exact same physical car and dates. Both initially see green availability. When Session A confirms first, if Session B clicks Confirm—even without refreshing the page—PostgreSQL rejects the second request with a **409 Conflict** thanks to row-level locking (`FOR UPDATE SKIP LOCKED`) and a database **GiST exclusion constraint** (`EXCLUDE USING gist`). Once refreshed, Session B immediately displays the next free 90-day date slot and up to six available alternative cars. And when Session A cancels, availability is restored instantly."

---

## 5. Console d'Administration — 14 Modules (`DEMO-022` à `DEMO-046`)

> "Our executive admin console covers 14 dedicated workspaces: executive telemetry across 7, 30, and 90-day windows; fleet management with a 4-tab studio for inventory, 8MB media galleries, public catalog preview, and brand/model taxonomy; monthly maintenance blocking with non-destructive release auditing; CRM customer inspection and safe suspension; reservation editing with two-step price preview; financial ledgers and agency payment approvals; active rentals; return deposit settlements; immutable system audit logs; dynamic pricing intelligence; real-time SSE notifications; Zero-Trust security controls; and 13 live platform settings."

---

## 6. Moteur de Tarification & Algorithmes (`DEMO-063` à `DEMO-073`)

- **Tarification dynamique :**
  > "When Dynamic Pricing is turned on, each day is priced by combining four transparent factors: vehicle **Category** (up to +10%), **Seasonality** (-10% off-peak to +20% winter peak), **Weekend** (+8% Sunday, +12% Friday/Saturday), and **Demand Pressure** (only active when a category has at least 2 cars and 3 recent bookings). The combined daily multiplier is strictly clamped between **0.75x and 1.45x**, followed by tiered duration discounts up to **20% off** for 30+ days and promo codes."
- **Honnêteté scientifique sur les algorithmes :**
  > "I want to be completely transparent about our algorithms: LUXUAR does **not** use trained black-box Machine Learning or neural networks. Instead, every analytics feature uses **auditable deterministic rules and classical statistics**:
  > - **Demand Forecasting** combines Exponentially Weighted Moving Averages (**alpha = 0.22**), ordinary least-squares trend slope, seasonal indexes, and square-root uncertainty intervals.
  > - **Smart Pricing Recommendations** use a six-signal score where category occupancy is smoothed with **Empirical Bayes shrinkage (prior k = 3)** alongside peer price Z-scores, simulated through a constant-elasticity model (`-0.75` to `-1.10`) with a strict **±50% single-step guardrail**.
  > - **Predictive Maintenance** tracks deterministic **10,000-kilometer** service intervals with **1,500-km / 14-day** early warnings and recurring damage zones.
  > This keeps every financial and safety decision deterministic, explainable, and auditable."

---

## 7. Sécurité Zero-Trust (`DEMO-074` à `DEMO-085`)

> "Security is enforced at every layer:
> 1. **Zero-Trust Admin MFA:** Admin password login stops at a pre-auth token. Skipping MFA allows Read-Only browsing, while any write operation returns **403 `ADMIN_MFA_STEP_UP_REQUIRED`**. Our client interceptor captures that 403, prompts for a WebAuthn Passkey or single-use recovery code—granting a 30-minute elevation—and replays the action transparently. Sensitive credential changes like regenerating recovery codes strictly demand a fresh Passkey verified within **120 seconds**.
> 2. **Token & Brute-Force Protection:** Refresh tokens rotate on every call with global reuse detection, login failures equalize timing at ~45ms, and multi-axis rate limits ignore spoofed `X-Forwarded-For` headers.
> 3. **Data Protection at Rest:** Queued emails containing tokens are encrypted with **AES-256-GCM** and overwritten with `[REDACTED AFTER DELIVERY]` as soon as SMTP completes, while PostgreSQL triggers lock payments and audit logs into immutable append-only history."

---

## 8. Base de Données & Tests (`DEMO-099` à `DEMO-102` + Partie 12)

> "Here in PostgreSQL, we have **92 tables** with **0 unindexed foreign keys**, exclusion constraints preventing overlapping rentals at the engine level, and append-only financial triggers.
>
> To prove software quality, we ran our entire verification suite:
> - **45 backend unit test files — 469 tests passed** (covering 65.84% of statements directly, including pricing math, outbox encryption, PDF generation, and 18 auto-archive blockers),
> - **11 real PostgreSQL E2E suites — 106 tests passed** verifying real HTTP security, rate limiting, MFA Zero-Trust, Stripe webhooks, and concurrent booking conflicts,
> - Zero errors on backend `oxlint`, frontend `eslint --max-warnings=0`, TypeScript compilation, and both NestJS SWC and Next.js 16 production builds."

---

## 9. Réponses prêtes aux questions difficiles du Professeur (Q&A)

1. **Q : "Wait—if you call this 'Predictive Analytics', why didn't you train an ML model with TensorFlow/scikit-learn?"**
   > *"In a luxury fleet of ~59 high-value vehicles, historical booking counts per individual chassis are sparse—far too small for deep learning without severe overfitting. Using Empirical Bayes shrinkage (k=3), EWMA smoothing (alpha=0.22), and deterministic 10,000 km maintenance thresholds gives us mathematically sound, cold-start-safe, and fully explainable pricing and maintenance decisions that management can audit line by line."*

2. **Q : "Why did I see two ways to handle rental handover and return (`active_rental`/`completed` vs `converted`/`closed`)?"**
   > *"Great observation! We implemented two complementary paths in the backend: an Express Stripe lifecycle (`active_rental` -> `completed`) wired directly into our current Admin UI auto-activation and returns screens, and a full agency-counter inspection path (`converted` -> `returned` -> `closed`) using one-time 8-digit customer check-in PINs, handover photos, and automatic late/fuel/mileage penalty policies—verified directly in our E2E tests and ready for agency tablet expansion."*

3. **Q : "Why does your reservation API reject `DOOR_TO_DOOR` delivery even though `service_zones` and `delivery_quotes` exist in the database?"**
   > *"The zone calculation and quote engine were built first, and we intentionally kept those modules tested cleanly. Later, we enforced a strict single-agency showroom handover business policy in `AvailabilityService` and `ReservationsService` for high-value vehicle custody and insurance reasons, so door-to-door requests are safely rejected server-side while agency quoting remains consistent."*

4. **Q : "If there are no WebSockets on the booking page, what happens if two people click Confirm at the exact same millisecond?"**
   > *"Notifications use Server-Sent Events (`EventSource`), while availability uses uncached live API checks plus PostgreSQL's `FOR UPDATE SKIP LOCKED` and a GiST `EXCLUDE USING gist` constraint. Even if two users bypass the UI simultaneously, PostgreSQL atomically commits the first transaction and rejects the second with SQL error `23P01`, which our API translates cleanly into a 409 Conflict."*

5. **Q : "Are there any gaps in your automated tests?"**
   > *"Yes, honestly: our 469 backend unit tests and 106 PostgreSQL E2E tests pass completely, and both frontend linting and production builds pass with zero warnings or errors. However, we do not yet have frontend React component unit tests (Jest/Vitest) or a dedicated high-volume HTTP load testing suite like k6—browser UI flows are covered by three Playwright verification scripts instead."*
