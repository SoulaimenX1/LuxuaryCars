'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Star } from 'lucide-react';

import { useToast } from '@/components/toast';
import { AppAlert, AppButton, AppModal } from '@/components/ui';
import { VehicleIdentity } from '@/components/vehicles/VehicleIdentity';
import { extractErrorMessage } from '@/lib/error-messages';
import styles from './review-popup.module.css';

// ==========================================================
// AVIS APRÈS LOCATION — complètement optionnel pour le client
// ----------------------------------------------------------
// Après une location terminée, le client peut donner son avis s'il le
// souhaite. La démarche est 100% facultative :
//   • Fermeture / Échap / « Maybe later » reporte l'affichage pour la session
//   • « Skip review » ignore définitivement la demande pour cette réservation
//   • Les champs titre et commentaire sont strictement optionnels
//   • La navigation et l'accès au compte ne sont jamais bloqués
// ==========================================================

interface Reviewable {
  reservationNumber: string;
  vehicleId: string;
  closedAt: string;
  vehicleLabel: string | null;
  brandId?: string | null;
  brandName?: string | null;
  modelName?: string | null;
  brandLogoUrl?: string | null;
  imageUrl?: string | null;
  hasServices: boolean;
  services: string[];
}

export default function ReviewPopup() {
  const toast = useToast();

  const [queue, setQueue] = useState<Reviewable[]>([]);
  const [open, setOpen] = useState(false);

  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [serviceRating, setServiceRating] = useState(5);
  const [serviceComment, setServiceComment] = useState('');

  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const current = queue[0] ?? null;
  const total = queue.length;

  // ----------------------------------------------------------
  // Chargement des réservations éligibles
  // Respecte le choix du client : si reporté dans la session
  // ou explicitement ignoré, la modale ne s'ouvre pas.
  // ----------------------------------------------------------
  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        if (typeof window !== 'undefined' && sessionStorage.getItem('luxuar_review_postponed') === 'true') {
          return;
        }

        const response = await fetch('/api/premium/me/reviewable', {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!response.ok) return;
        const rows: Reviewable[] = await response.json();
        if (controller.signal.aborted) return;
        if (Array.isArray(rows) && rows.length > 0) {
          let skipped: string[] = [];
          try {
            skipped = JSON.parse(localStorage.getItem('luxuar_skipped_reviews') || '[]');
          } catch {
            skipped = [];
          }
          const unskipped = rows.filter((r) => !skipped.includes(r.reservationNumber));
          if (unskipped.length > 0) {
            setQueue(unskipped);
            setOpen(true);
          }
        }
      } catch {
        // Silencieux : une fenêtre d'avis ne doit jamais gêner la navigation.
      }
    }

    void load();
    return () => {};
  }, []);

  const resetForm = useCallback(() => {
    setRating(5);
    setTitle('');
    setComment('');
    setServiceRating(5);
    setServiceComment('');
    setProblem('');
  }, []);

  // Reporte la demande pour la session actuelle (fermeture non bloquante)
  const postponeReview = useCallback(() => {
    try {
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('luxuar_review_postponed', 'true');
      }
    } catch {
      // ignore
    }
    setProblem('');
    setOpen(false);
  }, []);

  // Ignore définitivement cette réservation sans bloquer le client
  const skipReview = useCallback(() => {
    if (!current) return;
    try {
      if (typeof window !== 'undefined') {
        const skipped: string[] = JSON.parse(localStorage.getItem('luxuar_skipped_reviews') || '[]');
        if (!skipped.includes(current.reservationNumber)) {
          skipped.push(current.reservationNumber);
          localStorage.setItem('luxuar_skipped_reviews', JSON.stringify(skipped));
        }
      }
    } catch {
      // ignore
    }
    toast.info('Review skipped. Your feedback is always optional and can be submitted anytime from your account.', 'Feedback');
    const remaining = queue.slice(1);
    setQueue(remaining);
    resetForm();
    setOpen(false);
  }, [current, queue, resetForm, toast]);

  const vehicleName = useMemo(
    () => current?.vehicleLabel ?? current?.vehicleId.slice(0, 8) ?? '',
    [current],
  );

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!current) return;

    setProblem('');
    setBusy(true);
    try {
      const finalTitle = title.trim() || `${rating} Star Experience`;
      const finalComment = comment.trim() || `Customer rated vehicle ${rating} out of 5 stars for ${vehicleName}.`;

      const payload: {
        reservationNumber: string;
        rating: number;
        title: string;
        comment: string;
        serviceRating?: number;
        serviceComment?: string;
      } = {
        reservationNumber: current.reservationNumber,
        rating,
        title: finalTitle,
        comment: finalComment,
      };

      if (current.hasServices && (serviceRating || serviceComment.trim())) {
        payload.serviceRating = serviceRating;
        payload.serviceComment = serviceComment.trim() || `Service rated ${serviceRating} out of 5 stars.`;
      }

      const response = await fetch('/api/premium/me/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setProblem(
          extractErrorMessage(data, {
            status: response.status,
            fallback: 'Unable to publish your review right now.',
          }),
        );
        return;
      }

      try {
        if (typeof window !== 'undefined') {
          const skipped: string[] = JSON.parse(localStorage.getItem('luxuar_skipped_reviews') || '[]');
          if (!skipped.includes(current.reservationNumber)) {
            skipped.push(current.reservationNumber);
            localStorage.setItem('luxuar_skipped_reviews', JSON.stringify(skipped));
          }
        }
      } catch {
        // ignore
      }

      toast.success('Thank you. Your review has been published.', 'Review');

      const remaining = queue.slice(1);
      setQueue(remaining);
      resetForm();
      if (remaining.length === 0) setOpen(false);
    } catch {
      setProblem('Unable to save review');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppModal
      open={Boolean(open && current)}
      onClose={postponeReview}
      size="md"
      eyebrow="Drive Review · Optional"
      title="How was your experience?"
      description="Optional · Share your drive in seconds."
      dismissDisabled={busy}
      footer={
        <>
          <AppButton variant="ghost" onClick={skipReview} disabled={busy}>
            Skip review
          </AppButton>
          <AppButton variant="secondary" onClick={postponeReview} disabled={busy}>
            Maybe later
          </AppButton>
          <AppButton
            type="submit"
            form="review-popup-form"
            variant="primary"
            isLoading={busy}
            loadingLabel="Publishing review…"
          >
            Publish review
          </AppButton>
        </>
      }
    >
      {current && (
        <>
          <div className={styles.context}>
            <VehicleIdentity
              variant="compact"
              size="sm"
              vehicleId={current.vehicleId}
              brandName={current.brandName}
              modelName={current.modelName}
              vehicleName={current.vehicleLabel}
              brandLogoUrl={current.brandLogoUrl}
              imageUrl={current.imageUrl}
            />
            <span className={styles.contextMeta}>
              {current.reservationNumber}
              {total > 1 ? ` · ${total} rentals to review` : ''}
            </span>
          </div>

          <form
            id="review-popup-form"
            className={styles.form}
            onSubmit={(event) => void submit(event)}
          >
            <fieldset className={styles.section}>
              <legend>About the vehicle</legend>

              <div className={styles.field}>
                <span>Rating</span>
                <div className={styles.starRow} role="radiogroup" aria-label="Vehicle rating">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={rating === value}
                      aria-label={`${value} star${value > 1 ? 's' : ''}`}
                      className={`${styles.starOption} ${value <= rating ? styles.starOptionActive : ''}`}
                      onClick={() => setRating(value)}
                    >
                      <Star size={16} fill={value <= rating ? 'currentColor' : 'none'} strokeWidth={1.7} />
                    </button>
                  ))}
                  <span className={styles.starScore}>{rating}.0 / 5</span>
                </div>
              </div>

              <label className={styles.field}>
                <span>Title <span className={styles.optionalTag}>Optional</span></span>
                <input
                  maxLength={100}
                  placeholder="A memorable drive"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </label>

              <label className={styles.field}>
                <span>Your experience <span className={styles.optionalTag}>Optional</span></span>
                <textarea
                  maxLength={1500}
                  rows={2}
                  placeholder="What stood out during your drive..."
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                />
              </label>
            </fieldset>

            {current.hasServices ? (
              <fieldset className={styles.section}>
                <legend>Services · Optional</legend>

                {current.services.length > 0 ? (
                  <ul className={styles.services}>
                    {current.services.map((service) => (
                      <li key={service} className={styles.service}>
                        {service}
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className={styles.field}>
                  <span>Service rating</span>
                  <div className={styles.starRow} role="radiogroup" aria-label="Service rating">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={serviceRating === value}
                        aria-label={`${value} star${value > 1 ? 's' : ''}`}
                        className={`${styles.starOption} ${value <= serviceRating ? styles.starOptionActive : ''}`}
                        onClick={() => setServiceRating(value)}
                      >
                        <Star size={16} fill={value <= serviceRating ? 'currentColor' : 'none'} strokeWidth={1.7} />
                      </button>
                    ))}
                    <span className={styles.starScore}>{serviceRating}.0 / 5</span>
                  </div>
                </div>

                <label className={styles.field}>
                  <span>Service feedback <span className={styles.optionalTag}>Optional</span></span>
                  <textarea
                    maxLength={1500}
                    rows={2}
                    placeholder="How did our concierge & add-ons perform..."
                    value={serviceComment}
                    onChange={(event) => setServiceComment(event.target.value)}
                  />
                </label>
              </fieldset>
            ) : null}

            {problem ? (
              <AppAlert tone="error" title="Unable to save review">
                {problem}
              </AppAlert>
            ) : null}
          </form>
        </>
      )}
    </AppModal>
  );
}
