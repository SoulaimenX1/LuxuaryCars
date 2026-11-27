'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminSelect, type AdminSelectOption } from '@/components/admin-controls';
import { Price } from '@/components/currency-provider';
import { useToast } from '@/components/toast';
import { AppErrorState, AppSkeleton } from '@/components/ui';
import { VehicleBrandLogo } from '@/components/vehicles/VehicleBrandLogo';
import { VehicleIdentity } from '@/components/vehicles/VehicleIdentity';
import { VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';
import { readApiError } from '@/lib/error-messages';
import styles from './premium.module.css';

interface Favorite {
  vehicleId: string;
  createdAt: string;
  brandId?: string | null;
  brandName?: string | null;
  modelName?: string | null;
  brandLogoUrl?: string | null;
  categoryName?: string | null;
  manufactureYear?: number | null;
  dailyPrice?: string | null;
  status?: string | null;
  imageUrl?: string | null;
}
interface Vehicle {
  id: string;
  brandId?: string | null;
  brandName: string;
  modelName: string;
  brandLogoUrl?: string | null;
  dailyPrice: string;
  status?: string | null;
  imageUrl?: string | null;
}
interface Loyalty { tier: string; completedRentals: number; spentEur: string; note: string }
interface Reviewable {
  reservationNumber: string;
  vehicleId: string;
  closedAt: string;
  vehicleLabel?: string | null;
  brandId?: string | null;
  brandName?: string | null;
  modelName?: string | null;
  brandLogoUrl?: string | null;
  imageUrl?: string | null;
  hasServices?: boolean;
  services?: string[];
}

const RATING_OPTIONS: AdminSelectOption[] = [
  { value: '5', label: '5 ★ — Extraordinary' },
  { value: '4', label: '4 ★ — Very good' },
  { value: '3', label: '3 ★ — Satisfactory' },
  { value: '2', label: '2 ★ — Needs improvement' },
  { value: '1', label: '1 ★ — Disappointing' },
];

export default function PremiumCustomerPage() {
  const toast = useToast();
  const [favorite, setFavorite] = useState<Favorite[]>([]);
  const [catalog, setCatalog] = useState<Vehicle[]>([]);
  const [loyalty, setLoyalty] = useState<Loyalty | null>(null);
  const [reviewable, setReviewable] = useState<Reviewable[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [reviewReservation, setReviewReservation] = useState('');
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [serviceRating, setServiceRating] = useState(5);
  const [serviceComment, setServiceComment] = useState('');
   const loadCollection = useCallback(async (silentStart = false) => {
    setLoading(true);
    if (!silentStart) setError('');
    try{
     const [f,c,l,r]=await Promise.all([
      fetch('/api/premium/me/favorites',{cache:'no-store'}),
      fetch('/api/vehicles/catalog',{cache:'no-store'}),
      fetch('/api/premium/me/loyalty',{cache:'no-store'}),
      fetch('/api/premium/me/reviewable',{cache:'no-store'})
     ]);
     if(!f.ok||!c.ok||!l.ok||!r.ok) {
       const failedRes = [f,c,l,r].find((res) => !res.ok)!;
       const parsed = await readApiError(failedRes, 'Please sign in to view your private collection.');
       throw new Error(parsed.message);
     }
     const [fav,cars,tier,reservs]=await Promise.all([f.json(),c.json(),l.json(),r.json()]);
     setError('');
     setFavorite(fav);setCatalog(cars);setLoyalty(tier);setReviewable(reservs);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load your private collection.');
    } finally {
      setLoading(false);
    }
   }, []);

   useEffect(()=>{
    const timer = window.setTimeout(() => {
      void loadCollection(true);
    }, 0);
    return () => window.clearTimeout(timer);
   },[loadCollection]);
   async function removeFavorite(id:string){
    const response=await fetch(`/api/premium/me/favorites/${id}`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    if(response.ok){setFavorite(previous=>previous.filter(v=>v.vehicleId!==id));toast.success('Removed from your saved vehicles.','Saved vehicles');}
    else {const parsed = await readApiError(response, 'Unable to update your saved vehicles.');toast.error(parsed.message,'Saved vehicles');}
   }
 async function submitReview(e:React.FormEvent){
  e.preventDefault();setMessage('');
  const selected=reviewable.find(r=>r.reservationNumber===reviewReservation);
  const finalTitle = title.trim() || `${rating} Star Experience`;
  const finalComment = comment.trim() || `Customer rated vehicle ${rating} out of 5 stars.`;
  const payload:{reservationNumber:string;rating:number;title:string;comment:string;serviceRating?:number;serviceComment?:string}=
   {reservationNumber:reviewReservation,rating,title:finalTitle,comment:finalComment};
  if(selected?.hasServices){
    payload.serviceRating=serviceRating;
    payload.serviceComment=serviceComment.trim() || `Service rated ${serviceRating} out of 5 stars.`;
  }
  const res=await fetch('/api/premium/me/reviews',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(res.ok){
    const done=reviewReservation;
    const ok='Thank you. Your review has been published.';
    setMessage(ok);
    toast.success(ok,'Review');
    setReviewReservation('');
    setTitle('');
    setComment('');
    setServiceComment('');
    setServiceRating(5);
    setReviewable(previous=>previous.filter(r=>r.reservationNumber!==done));
    try {
      const skipped = JSON.parse(localStorage.getItem('luxuar_skipped_reviews') || '[]');
      if (!skipped.includes(done)) {
        skipped.push(done);
        localStorage.setItem('luxuar_skipped_reviews', JSON.stringify(skipped));
      }
    } catch {}
  }
  else {const parsed = await readApiError(res, 'Unable to save review.');setMessage(parsed.message);toast.error(parsed.message,'Review');}
 }
  const saved = useMemo(() => {
    return favorite
      .map((f): Vehicle | null => {
        const c = catalog.find((item) => item.id === f.vehicleId);
        const brandName = f.brandName || c?.brandName;
        const modelName = f.modelName || c?.modelName;
        if (!brandName && !modelName && !c) return null;
        return {
          id: f.vehicleId,
          brandId: f.brandId ?? c?.brandId ?? null,
          brandName: brandName || 'Vehicle',
          modelName: modelName || '',
          brandLogoUrl: f.brandLogoUrl ?? c?.brandLogoUrl ?? null,
          dailyPrice: f.dailyPrice || c?.dailyPrice || '0',
          status: f.status ?? (c ? 'active' : null),
          imageUrl: f.imageUrl ?? c?.imageUrl ?? null,
        };
      })
      .filter((v): v is Vehicle => Boolean(v));
  }, [favorite, catalog]);
  const eligible = reviewable;
  const selected = eligible.find((r) => r.reservationNumber === reviewReservation);

  const reviewReservationOptions = useMemo<AdminSelectOption[]>(() => {
    const labelFor = (r: Reviewable) => {
      if (r.vehicleLabel) return r.vehicleLabel;
      if (r.brandName || r.modelName) return `${r.brandName || ''} ${r.modelName || ''}`.trim();
      const v = catalog.find((c) => c.id === r.vehicleId);
      return v ? `${v.brandName} ${v.modelName}` : r.vehicleId.slice(0, 8);
    };
    return [
      { value: '', label: 'Select your reservation' },
      ...eligible.map((r) => {
        const v = catalog.find((c) => c.id === r.vehicleId);
        return {
          value: r.reservationNumber,
          label: `${labelFor(r)} — ${r.reservationNumber}`,
          subtitle: r.closedAt ? `Closed ${new Date(r.closedAt).toLocaleDateString('en-GB')}` : undefined,
          brandLogoUrl: r.brandLogoUrl ?? v?.brandLogoUrl ?? null,
          brandName: r.brandName ?? v?.brandName ?? null,
        };
      }),
    ];
  }, [eligible, catalog]);

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <Link href="/account" className={styles.backLink}>
          ← Back to account
        </Link>
        <p className={styles.eyebrow}>THE PRIVATE COLLECTION</p>
        <h1>Your premium experience</h1>

        {error && !loyalty ? (
          <AppErrorState
            title="Could not load private collection"
            message={error}
            onRetry={() => void loadCollection()}
          />
        ) : error ? (
          <p role="alert" className={styles.errorBanner}>
            {error}
          </p>
        ) : null}

        {loyalty && (
          <section className={styles.panel}>
            <p className={styles.eyebrow}>MEMBERSHIP</p>
            <h2>{loyalty.tier}</h2>
            <p>
              {loyalty.completedRentals} completed rentals · <Price value={loyalty.spentEur} /> in recorded rentals
            </p>
            <small>{loyalty.note}</small>
          </section>
        )}

        <section className={styles.panel}>
          <h2>Saved vehicles ({saved.length})</h2>
          {loading ? (
            <div className={styles.collection} aria-busy="true" aria-label="Loading saved vehicles">
              <AppSkeleton height={220} />
              <AppSkeleton height={220} />
            </div>
          ) : saved.length === 0 ? (
            <p>No saved vehicles yet.</p>
          ) : (
            <div className={styles.collection}>
              {saved.map((v) => {
                return (
                  <article key={v.id} className={styles.item}>
                    <div className={styles.itemMedia} style={{ padding: 6 }}>
                      <VehicleThumbnail
                        imageUrl={v.imageUrl}
                        brandName={v.brandName}
                        modelName={v.modelName}
                        variant="card"
                        fillContainer
                      />
                    </div>
                    <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <VehicleBrandLogo
                        brandName={v.brandName}
                        brandLogoUrl={v.brandLogoUrl}
                        size={20}
                      />
                      <span>
                        {v.brandName} {v.modelName}
                      </span>
                    </h3>
                    <p>
                      From <Price value={v.dailyPrice} /> / day
                    </p>
                    <div className={styles.itemActions}>
                      <Link href={`/vehicles/${encodeURIComponent(v.id)}`}>View vehicle</Link>
                      <button
                        className={styles.removeBtn}
                        onClick={() => void removeFavorite(v.id)}
                        type="button"
                      >
                        Remove
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className={styles.panel}>
          <h2>Drive reviews · Optional</h2>
          <p>Eligible completed drives appear below.</p>
          {loading ? (
            <AppSkeleton height={110} />
          ) : eligible.length === 0 ? (
            <p>No completed rental ready to review.</p>
          ) : (
            <form onSubmit={(e) => void submitReview(e)} className={styles.form}>
              <div className={styles.fieldGroup}>
                <label htmlFor="premium-review-reservation" className={styles.fieldLabel}>
                  Your reservation
                </label>
                <AdminSelect
                  id="premium-review-reservation"
                  ariaLabel="Your reservation"
                  value={reviewReservation}
                  options={reviewReservationOptions}
                  onChange={setReviewReservation}
                  placeholder="Select your reservation"
                />
                {selected && (
                  <div style={{ marginTop: 8 }}>
                    <VehicleIdentity
                      variant="compact"
                      size="sm"
                      vehicleId={selected.vehicleId}
                      brandName={selected.brandName}
                      modelName={selected.modelName}
                      vehicleName={selected.vehicleLabel}
                      brandLogoUrl={selected.brandLogoUrl}
                      imageUrl={selected.imageUrl}
                    />
                  </div>
                )}
              </div>

              <div className={styles.fieldGroup}>
                <label htmlFor="premium-review-rating" className={styles.fieldLabel}>
                  Rating
                </label>
                <AdminSelect
                  id="premium-review-rating"
                  ariaLabel="Rating"
                  value={String(rating)}
                  options={RATING_OPTIONS}
                  onChange={(val) => setRating(Number(val))}
                />
              </div>

              <label className={styles.fieldLabel}>
                Title (optional)
                <input
                  className={styles.fieldInput}
                  maxLength={100}
                  placeholder="A memorable drive (optional)"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>

              <label className={styles.fieldLabel}>
                Your experience (optional)
                <textarea
                  className={styles.fieldInput}
                  maxLength={1500}
                  rows={4}
                  placeholder="Share what stood out during your rental (optional)..."
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
              </label>

              {selected?.hasServices && (
                <fieldset className={styles.reviewService}>
                  <legend>About the services (optional)</legend>
                  {selected.services && selected.services.length > 0 && (
                    <ul className={styles.reviewServices}>
                      {selected.services.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  )}
                  <div className={styles.fieldGroup}>
                    <label htmlFor="premium-service-rating" className={styles.fieldLabel}>
                      Service rating
                    </label>
                    <AdminSelect
                      id="premium-service-rating"
                      ariaLabel="Service rating"
                      value={String(serviceRating)}
                      options={RATING_OPTIONS}
                      onChange={(val) => setServiceRating(Number(val))}
                    />
                  </div>
                  <label className={styles.fieldLabel}>
                    Your opinion on the service (optional)
                    <textarea
                      className={styles.fieldInput}
                      maxLength={1500}
                      rows={3}
                      placeholder="How did our team and optional services do? (optional)..."
                      value={serviceComment}
                      onChange={(e) => setServiceComment(e.target.value)}
                    />
                  </label>
                </fieldset>
              )}

              <button
                type="submit"
                className={styles.submitButton}
                disabled={!reviewReservation}
              >
                Publish review
              </button>
              {message && (
                <p role="status" className={styles.statusNote}>
                  {message}
                </p>
              )}
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
