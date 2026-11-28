import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CalendarDays, Camera, Clock3, Gift, ImagePlus, MapPin, Navigation, Sparkles, Ticket } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { LoadingState } from '../../components/ui/LoadingState';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import { zonedDateTimeToDate } from '../../utils/timezone';

const COUNTDOWN_LABELS: Record<string, { days: string; hours: string; minutes: string; seconds: string }> = {
  en: { days: 'Days', hours: 'Hours', minutes: 'Minutes', seconds: 'Seconds' },
  rw: { days: 'Iminsi', hours: 'Isaha', minutes: 'Iminota', seconds: 'Amasegonda' },
  fr: { days: 'Jours', hours: 'Heures', minutes: 'Minutes', seconds: 'Secondes' },
};

function Countdown({ date, time, timeZone }: { date: string; time: string; timeZone?: string }) {
  const { lang } = useLanguage();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const target = useMemo(
    () => zonedDateTimeToDate(date, time || '00:00', timeZone || 'Africa/Kigali')?.getTime() || 0,
    [date, time, timeZone],
  );
  const diff = Math.max(0, target - now);
  const labels = COUNTDOWN_LABELS[lang] || COUNTDOWN_LABELS.en;
  const parts = [
    { label: labels.days, value: Math.floor(diff / 86400000) },
    { label: labels.hours, value: Math.floor((diff / 3600000) % 24) },
    { label: labels.minutes, value: Math.floor((diff / 60000) % 60) },
    { label: labels.seconds, value: Math.floor((diff / 1000) % 60) },
  ];
  return (
    <div className="grid grid-cols-4 gap-2 max-w-md">
      {parts.map((p) => (
        <div key={p.label} className="rounded-lg bg-white/10 border border-white/20 px-2 py-3 text-center">
          <div className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-brand-gold">{String(p.value).padStart(2, '0')}</div>
          <div className="text-[10px] uppercase tracking-widest text-white/70">{p.label}</div>
        </div>
      ))}
    </div>
  );
}

export function EventWebsitePage() {
  const { slug = '' } = useParams();
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [rsvp, setRsvp] = useState({ guestName: '', guestEmail: '', guestPhone: '', attendeeCount: 1, message: '' });
  const [contribution, setContribution] = useState({ albumId: 0, contributorName: '', caption: '' });
  const [contributionFile, setContributionFile] = useState<File | null>(null);
  const [reserverNames, setReserverNames] = useState<Record<number, string>>({});
  const [ticketForm, setTicketForm] = useState({ categoryId: 0, guestName: '', guestEmail: '', guestPhone: '' });
  const [issuedTicket, setIssuedTicket] = useState<any>(null);
  const [ticketLookup, setTicketLookup] = useState('');
  const [foundTicket, setFoundTicket] = useState<any>(null);

  useEffect(() => {
    let active = true;
    apiRequest<any>(`/api/public/event-sites/${encodeURIComponent(slug)}`)
      .then((res) => active && setData(res))
      .catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [slug]);

  if (error) {
    return (
      <div className="min-h-screen bg-brand-cream flex items-center justify-center px-4">
        <div className="bg-white rounded-xl border border-brand-line p-8 max-w-md text-center">
          <h1 className="type-page text-brand-navy">Event website unavailable</h1>
          <p className="mt-2 text-[14px] text-brand-muted">{error}</p>
        </div>
      </div>
    );
  }
  if (!data) return <div className="min-h-screen bg-brand-cream"><LoadingState message="Loading event website..." /></div>;

  const site = data.website;
  const event = data.event;
  const s = site.sections || {};
  const programme = site.programme?.length ? site.programme : (data.schedules || []).map((x: any) => ({
    title: x.title, startTime: x.start_time, endTime: x.end_time, description: x.description, location: x.location,
  }));

  const submitRsvp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ reference: string; message: string }>(`/api/public/event-sites/${encodeURIComponent(slug)}/rsvp`, {
        method: 'POST',
        body: JSON.stringify(rsvp),
      });
      showToast(`${res.message} Reference: ${res.reference}`, 'success');
      setRsvp({ guestName: '', guestEmail: '', guestPhone: '', attendeeCount: 1, message: '' });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const reload = async () => {
    const res = await apiRequest<any>(`/api/public/event-sites/${encodeURIComponent(slug)}`);
    setData(res);
  };

  const submitContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contributionFile) {
      showToast('Choose a JPG, PNG or WebP photo.', 'error');
      return;
    }
    const form = new FormData();
    form.set('albumId', String(contribution.albumId));
    form.set('contributorName', contribution.contributorName);
    form.set('caption', contribution.caption);
    form.set('file', contributionFile);
    try {
      await apiRequest(`/api/public/events/${event.id}/gallery/contribute`, { method: 'POST', body: form });
      showToast('Thank you! Your photo is waiting for organizer approval.', 'success');
      setContribution({ albumId: 0, contributorName: '', caption: '' });
      setContributionFile(null);
      await reload();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const reserveGift = async (itemId: number) => {
    const guestName = (reserverNames[itemId] || '').trim();
    if (guestName.length < 2) {
      showToast('Enter your name to reserve this gift.', 'error');
      return;
    }
    try {
      const res = await apiRequest<{ message: string }>(`/api/public/events/${event.id}/gifts/${itemId}/reserve`, {
        method: 'POST',
        body: JSON.stringify({ guestName }),
      });
      showToast(res.message, 'success');
      await reload();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const registerTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const categoryId = Number(ticketForm.categoryId || data.tickets?.categories?.[0]?.id || 0);
    if (!categoryId) {
      showToast(t.advanced.ticketsUI.noTicketsAvailable, 'error');
      return;
    }
    try {
      const res = await apiRequest<{ registration: any; message: string }>(
        `/api/public/events/${event.id}/tickets/register`,
        {
          method: 'POST',
          body: JSON.stringify({ ...ticketForm, categoryId }),
        },
      );
      setIssuedTicket(res.registration);
      showToast(res.message, 'success');
      setTicketForm({ categoryId: 0, guestName: '', guestEmail: '', guestPhone: '' });
      await reload();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const findTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = ticketLookup.trim();
    if (code.length < 4) {
      showToast(t.advanced.ticketsUI.lookupPlaceholder, 'error');
      return;
    }
    try {
      const res = await apiRequest<{ ticket: any }>(`/api/public/tickets/${encodeURIComponent(code)}`);
      setFoundTicket(res.ticket);
    } catch (err: any) {
      setFoundTicket(null);
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="min-h-screen bg-brand-cream text-brand-text" style={{ backgroundColor: site.theme?.background }}>
      <header className="bg-brand-navy text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <BrandLogo variant="light" />
          <span className="text-[11px] uppercase tracking-widest text-brand-gold">
            {lang === 'rw' ? 'Ubutumire bwa digitale' : 'Digital celebration'}
          </span>
        </div>
      </header>

      <section className="relative bg-brand-navy text-white overflow-hidden">
        {site.coverImageUrl && (
          <img src={site.coverImageUrl} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover opacity-25" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-brand-navy/70 via-brand-navy/85 to-brand-navy" />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
          <div className="flex items-center gap-2 text-brand-gold text-[12px] font-semibold uppercase tracking-[0.2em]">
            <Sparkles className="w-4 h-4" /> {data.organization?.name || 'UBUTUMIRE PLUS'}
          </div>
          <h1 className="font-serif text-4xl sm:text-6xl leading-tight mt-4 max-w-3xl">{site.customTitle}</h1>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 sm:gap-6 text-[14px] text-white/85">
            <span className="inline-flex items-center gap-2"><CalendarDays className="w-4 h-4 text-brand-gold" />{event.eventDate}</span>
            <span className="inline-flex items-center gap-2"><Clock3 className="w-4 h-4 text-brand-gold" />{event.startTime}{event.endTime ? ` – ${event.endTime}` : ''}</span>
            {s.venue && <span className="inline-flex items-center gap-2"><MapPin className="w-4 h-4 text-brand-gold" />{site.venueName}</span>}
          </div>
          {s.countdown && (
            <div className="mt-8">
              <Countdown date={event.eventDate} time={event.startTime} timeZone={event.timezone} />
            </div>
          )}
        </div>
        <div className="h-1 bg-brand-gold" />
      </section>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
        {s.announcements && data.announcements?.length > 0 && (
          <section className="rounded-xl border-l-4 border-brand-gold bg-white p-5 sm:p-6 shadow-sm">
            <h2 className="type-section text-brand-navy">{lang === 'rw' ? 'Amatangazo' : 'Important announcements'}</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {data.announcements.map((a: any) => (
                <article key={a.id} className="rounded-lg bg-brand-cream p-4">
                  <div className="font-semibold text-brand-navy text-[14px]">{a.is_pinned ? '★ ' : ''}{a.title}</div>
                  <p className="mt-1 text-[13px] text-brand-muted whitespace-pre-wrap">{a.body}</p>
                </article>
              ))}
            </div>
          </section>
        )}

        {s.hosts && site.hostInfo && (
          <section className="grid sm:grid-cols-3 gap-5 items-start">
            <div className="sm:col-span-1">
              <p className="text-[11px] uppercase tracking-widest text-brand-gold-deep font-semibold">{lang === 'rw' ? 'Abakiriye' : 'Your hosts'}</p>
              <h2 className="type-section text-brand-navy mt-1">{site.hostInfo}</h2>
            </div>
            <div className="sm:col-span-2 text-[15px] leading-relaxed text-brand-text whitespace-pre-wrap">
              {s.story ? site.description : ''}
            </div>
          </section>
        )}

        {s.story && !s.hosts && site.description && (
          <section>
            <p className="text-[11px] uppercase tracking-widest text-brand-gold-deep font-semibold">The celebration</p>
            <p className="mt-2 text-[15px] leading-relaxed whitespace-pre-wrap max-w-3xl">{site.description}</p>
          </section>
        )}

        {s.venue && (
          <section className="bg-white rounded-xl border border-brand-line p-5 sm:p-6 grid gap-4 md:grid-cols-2">
            <div>
              <p className="text-[11px] uppercase tracking-widest text-brand-gold-deep font-semibold">Venue</p>
              <h2 className="type-card text-brand-navy mt-1">{site.venueName}</h2>
              <p className="mt-2 text-[13px] text-brand-muted whitespace-pre-wrap">{site.directionsText}</p>
            </div>
            {site.directionsUrl && (
              <a
                href={site.directionsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-fit items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-navy text-white text-[13px] font-semibold hover:bg-brand-navy-deep w-fit"
              >
                <Navigation className="w-4 h-4 text-brand-gold" /> Get directions
              </a>
            )}
          </section>
        )}

        {s.programme && programme.length > 0 && (
          <section>
            <p className="text-[11px] uppercase tracking-widest text-brand-gold-deep font-semibold">Programme</p>
            <h2 className="type-section text-brand-navy">The day, moment by moment</h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {programme.map((item: any, i: number) => (
                <div key={i} className="bg-white rounded-lg border border-brand-line p-4 flex gap-4">
                  <div className="font-mono text-[12px] text-brand-gold-deep font-semibold pt-0.5 w-24 shrink-0 tabular-nums">
                    {item.startTime}{item.endTime ? `–${item.endTime}` : ''}
                  </div>
                  <div>
                    <div className="font-semibold text-brand-navy text-[14px]">{item.title}</div>
                    {item.location && <div className="text-[12px] text-brand-muted mt-0.5">{item.location}</div>}
                    {item.description && <div className="text-[13px] text-brand-muted mt-1">{item.description}</div>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {s.dressCode && site.dressCode && (
          <section className="rounded-xl border border-brand-hairline bg-white p-5 sm:p-6">
            <p className="text-[11px] uppercase tracking-widest text-brand-gold-deep font-semibold">Dress code</p>
            <p className="mt-1 text-[15px] text-brand-navy">{site.dressCode}</p>
          </section>
        )}

        {s.gallery && data.gallery && (
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Camera className="w-5 h-5 text-brand-gold-deep" />
              <div>
                <p className="text-[11px] uppercase tracking-widest text-brand-gold-deep font-semibold">Live gallery</p>
                <h2 className="type-section text-brand-navy">Moments from the celebration</h2>
              </div>
            </div>
            {data.gallery.photos.length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {data.gallery.photos.map((photo: any) => (
                  <figure key={photo.id} className="bg-white rounded-xl border border-brand-line overflow-hidden">
                    <img src={photo.image_url} alt={photo.caption || ''} className="w-full h-40 object-cover" />
                    {(photo.caption || photo.contributor_name) && (
                      <figcaption className="p-2 text-[11px] text-brand-muted">
                        {photo.caption || `Shared by ${photo.contributor_name}`}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            ) : (
              <p className="text-[13px] text-brand-muted">Approved photos will appear here.</p>
            )}

            {data.gallery.albums.some((a: any) => a.guest_contributions_enabled) && (
              <form onSubmit={submitContribution} className="bg-white rounded-xl border border-brand-line p-4 sm:p-5 grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2 flex items-center gap-2">
                  <ImagePlus className="w-4 h-4 text-brand-gold-deep" />
                  <p className="text-[13px] font-semibold text-brand-navy">Share a photo (approved before publishing)</p>
                </div>
                <select
                  value={contribution.albumId || data.gallery.albums.find((a: any) => a.guest_contributions_enabled)?.id || ''}
                  onChange={(e) => setContribution({ ...contribution, albumId: Number(e.target.value) })}
                  className="min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
                  aria-label="Album"
                >
                  {data.gallery.albums
                    .filter((a: any) => a.guest_contributions_enabled)
                    .map((a: any) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                </select>
                <input
                  required
                  minLength={2}
                  value={contribution.contributorName}
                  onChange={(e) => setContribution({ ...contribution, contributorName: e.target.value })}
                  placeholder="Your name"
                  className="min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
                />
                <input
                  value={contribution.caption}
                  onChange={(e) => setContribution({ ...contribution, caption: e.target.value })}
                  placeholder="Caption (optional)"
                  className="min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
                />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setContributionFile(e.target.files?.[0] || null)}
                  className="min-h-[40px] text-[12px] file:mr-3 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-brand-navy file:text-white file:cursor-pointer"
                />
                <Button type="submit" variant="gold" size="sm" className="sm:col-span-2 w-fit">Submit photo</Button>
              </form>
            )}
          </section>
        )}

        {s.gifts && data.gifts?.registry && (
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Gift className="w-5 h-5 text-brand-gold-deep" />
              <div>
                <p className="text-[11px] uppercase tracking-widest text-brand-gold-deep font-semibold">Gift registry</p>
                <h2 className="type-section text-brand-navy">Gift ideas from the hosts</h2>
              </div>
            </div>
            {data.gifts.registry.welcome_message && (
              <p className="text-[14px] text-brand-muted max-w-2xl whitespace-pre-wrap">{data.gifts.registry.welcome_message}</p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {data.gifts.items.map((gift: any) => (
                <article key={gift.id} className="bg-white rounded-xl border border-brand-line p-4 space-y-2">
                  <div className="flex items-start gap-3">
                    {gift.image_url && <img src={gift.image_url} alt="" className="w-16 h-16 rounded-lg object-cover shrink-0" />}
                    <div className="min-w-0">
                      <h3 className="text-[14px] font-semibold text-brand-navy">{gift.name}</h3>
                      {gift.description && <p className="text-[12px] text-brand-muted mt-0.5">{gift.description}</p>}
                      {gift.price_rwf > 0 && (
                        <p className="text-[12px] text-brand-navy mt-1">{Number(gift.price_rwf).toLocaleString()} RWF</p>
                      )}
                    </div>
                  </div>
                  {gift.status === 'reserved' ? (
                    <p className="text-[12px] font-medium text-[#124B3A]">Already reserved — thank you!</p>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={reserverNames[gift.id] || ''}
                        onChange={(e) => setReserverNames((current) => ({ ...current, [gift.id]: e.target.value }))}
                        placeholder="Your name to reserve"
                        className="min-h-[36px] px-3 rounded-lg border border-brand-line text-[12px] flex-1 min-w-[150px]"
                      />
                      <Button variant="secondary" size="sm" onClick={() => reserveGift(gift.id)}>Reserve</Button>
                    </div>
                  )}
                </article>
              ))}
            </div>
            <p className="text-[11px] text-brand-muted">Reservations are recorded privately. No payment details are collected.</p>
          </section>
        )}

        {s.tickets && (data.tickets?.categories?.length || 0) > 0 && (
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Ticket className="w-5 h-5 text-brand-gold-deep" />
              <div>
                <p className="text-[11px] uppercase tracking-widest text-brand-gold-deep font-semibold">{t.advanced.tickets}</p>
                <h2 className="type-section text-brand-navy">{t.advanced.ticketsUI.registerTitle}</h2>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.tickets.categories.map((category: any) => {
                const closed =
                  category.remaining === 0 ||
                  (Boolean(category.salesDeadline) && new Date(`${category.salesDeadline}T23:59:59`) < new Date());
                return (
                  <article key={category.id} className="bg-white rounded-xl border border-brand-line p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[14px] font-semibold text-brand-navy">{category.name}</h3>
                      <span className="text-[12px] font-semibold text-brand-gold-deep">
                        {category.kind === 'free' ? t.advanced.ticketsUI.free : `${Number(category.priceRwf).toLocaleString()} RWF`}
                      </span>
                    </div>
                    {category.description && <p className="text-[12px] text-brand-muted">{category.description}</p>}
                    <p className="text-[11px] text-brand-muted">
                      {category.remaining === null
                        ? t.advanced.ticketsUI.unlimited
                        : `${category.remaining} ${t.advanced.ticketsUI.remaining}`}
                      {category.salesDeadline ? ` · ${t.advanced.ticketsUI.deadline}: ${category.salesDeadline}` : ''}
                    </p>
                    {closed && <p className="text-[11px] font-medium text-[#A3402E]">{t.advanced.ticketsUI.salesClosed}</p>}
                  </article>
                );
              })}
            </div>

            <form onSubmit={registerTicket} className="bg-white rounded-xl border border-brand-line p-4 sm:p-5 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2 text-[13px] font-semibold text-brand-navy">{t.advanced.ticketsUI.registerTitle}</div>
              <select
                value={ticketForm.categoryId || data.tickets.categories[0]?.id || ''}
                onChange={(e) => setTicketForm({ ...ticketForm, categoryId: Number(e.target.value) })}
                className="min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
                aria-label={t.advanced.ticketsUI.kind}
              >
                {data.tickets.categories.map((category: any) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
              <input
                required
                minLength={2}
                value={ticketForm.guestName}
                onChange={(e) => setTicketForm({ ...ticketForm, guestName: e.target.value })}
                placeholder={t.advanced.ticketsUI.yourName}
                className="min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
              />
              <input
                type="email"
                value={ticketForm.guestEmail}
                onChange={(e) => setTicketForm({ ...ticketForm, guestEmail: e.target.value })}
                placeholder={t.advanced.ticketsUI.emailOptional}
                className="min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
              />
              <input
                value={ticketForm.guestPhone}
                onChange={(e) => setTicketForm({ ...ticketForm, guestPhone: e.target.value })}
                placeholder={t.advanced.ticketsUI.phoneOptional}
                className="min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
              />
              <Button type="submit" variant="gold" size="sm" className="sm:col-span-2 w-fit">
                {t.advanced.ticketsUI.registerCta}
              </Button>
            </form>

            {issuedTicket && (
              <div className="bg-white rounded-xl border border-brand-line p-4 sm:p-5 grid gap-4 sm:grid-cols-[auto_1fr] items-center">
                {issuedTicket.qrDataUrl ? (
                  <img src={issuedTicket.qrDataUrl} alt={t.advanced.ticketsUI.qrPass} className="w-32 h-32" />
                ) : (
                  <div className="w-32 h-32 rounded-lg bg-brand-cream flex items-center justify-center text-[11px] text-brand-muted text-center px-2">
                    {t.advanced.ticketsUI.pendingPayment}
                  </div>
                )}
                <div>
                  <p className="text-[13px] font-semibold text-brand-navy">{t.advanced.ticketsUI.qrPass}</p>
                  <p className="text-[12px] text-brand-muted mt-1 font-mono">{issuedTicket.referenceCode}</p>
                  <p className="text-[12px] text-brand-muted mt-1">
                    {issuedTicket.status === 'confirmed'
                      ? t.advanced.ticketsUI.confirmFree
                      : t.advanced.ticketsUI.paidPending}
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={findTicket} className="bg-white rounded-xl border border-brand-line p-4 sm:p-5 flex flex-wrap gap-2">
              <p className="w-full text-[13px] font-semibold text-brand-navy">{t.advanced.ticketsUI.lookupTitle}</p>
              <input
                value={ticketLookup}
                onChange={(e) => setTicketLookup(e.target.value)}
                placeholder={t.advanced.ticketsUI.lookupPlaceholder}
                className="min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px] flex-1 min-w-[220px]"
              />
              <Button type="submit" variant="secondary" size="sm">{t.advanced.ticketsUI.lookupButton}</Button>
              {foundTicket && (
                <div className="w-full flex flex-wrap items-center gap-4 pt-2 border-t border-brand-line">
                  <div className="text-[12px]">
                    <p className="font-mono text-brand-navy">{foundTicket.referenceCode}</p>
                    <p className="text-brand-muted mt-0.5">
                      {foundTicket.categoryName} · {foundTicket.status}
                      {foundTicket.checkedInAt ? ` · ${t.advanced.ticketsUI.checkedIn}` : ''}
                    </p>
                  </div>
                  {foundTicket.qrDataUrl && (
                    <img src={foundTicket.qrDataUrl} alt={t.advanced.ticketsUI.qrPass} className="w-20 h-20" />
                  )}
                </div>
              )}
            </form>
            <p className="text-[11px] text-brand-muted">{t.advanced.ticketsUI.paidPending}</p>
          </section>
        )}

        {s.rsvp && (
          <section className="bg-brand-navy text-white rounded-xl p-5 sm:p-8 grid gap-6 lg:grid-cols-2">
            <div>
              <p className="text-[11px] uppercase tracking-widest text-brand-gold font-semibold">RSVP</p>
              <h2 className="font-serif text-3xl mt-1">We would love to know you are coming</h2>
              <p className="mt-3 text-[14px] text-white/75 max-w-md">
                {event.rsvpDeadline ? `Please respond before ${event.rsvpDeadline}. ` : ''}This form is for the public event website and is separate from private invitations.
              </p>
            </div>
            <form onSubmit={submitRsvp} className="bg-white text-brand-text rounded-lg p-4 sm:p-5 space-y-3">
              <Input label="Your full name" required value={rsvp.guestName} onChange={(e) => setRsvp({ ...rsvp, guestName: e.target.value })} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Email (optional)" type="email" value={rsvp.guestEmail} onChange={(e) => setRsvp({ ...rsvp, guestEmail: e.target.value })} />
                <Input label="Phone (optional)" value={rsvp.guestPhone} onChange={(e) => setRsvp({ ...rsvp, guestPhone: e.target.value })} />
              </div>
              <Input
                label="Number of attendees"
                type="number"
                min={1}
                max={30}
                value={rsvp.attendeeCount}
                onChange={(e) => setRsvp({ ...rsvp, attendeeCount: Number(e.target.value) })}
              />
              <div>
                <label className="block text-[14px] font-medium mb-1.5">Message to the hosts</label>
                <textarea rows={2} value={rsvp.message} onChange={(e) => setRsvp({ ...rsvp, message: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-brand-line focus:outline-none focus:border-brand-navy" />
              </div>
              <Button type="submit" variant="gold" loading={busy} className="w-full">Send RSVP</Button>
            </form>
          </section>
        )}

        {s.contact && (
          <section className="border-t border-brand-line pt-6 text-[13px] text-brand-muted">
            <p className="font-semibold text-brand-navy">Contact the organizers</p>
            <p>{site.contactName} · {site.contactPhone} · {site.contactEmail}</p>
          </section>
        )}
      </main>

      <footer className="bg-brand-navy text-white/70 py-6 text-center text-[12px]">
        Created with UBUTUMIRE PLUS · Tegura. Tumira. Twishimane.
      </footer>
    </div>
  );
}
