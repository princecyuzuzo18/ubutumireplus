import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { BadgeCheck, BriefcaseBusiness, Mail, Plus } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useToast } from '../../contexts/ToastContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiRequest } from '../../services/api';

interface Category {
  id: number;
  slug: string;
  name_en: string;
  name_rw: string;
}

interface Provider {
  id: number;
  slug: string;
  businessName: string;
  categorySlug: string;
  categoryNameEn: string;
  categoryNameRw: string;
  descriptionEn?: string;
  descriptionRw?: string;
  location?: string;
  priceFromRwf: number;
  isVerified: boolean;
  verifiedReviewCount: number;
  averageRating: number | null;
  phone?: string;
  email?: string;
}

interface Booking {
  id: number;
  providerId: number;
  businessName: string;
  organizerName: string;
  message: string;
  status: string;
  providerConfirmed: boolean;
  createdAt: string;
  contact: { phone?: string; email?: string } | null;
  canReview: boolean;
}

const EMPTY_PROFILE = {
  categoryId: 0,
  businessName: '',
  descriptionEn: '',
  descriptionRw: '',
  location: '',
  phone: '',
  email: '',
  priceFromRwf: 0,
  coverImageUrl: '',
};

export function ServicesPage() {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<'profiles' | 'enquiries'>('profiles');
  const [showForm, setShowForm] = useState(false);
  const [profile, setProfile] = useState({ ...EMPTY_PROFILE });
  const [portfolio, setPortfolio] = useState<Record<number, { imageUrl: string; caption: string }>>({});
  const [contactProviderId, setContactProviderId] = useState(searchParams.get('provider') || '');
  const [contactMessage, setContactMessage] = useState('');
  const [review, setReview] = useState<Record<number, { rating: number; comment: string }>>({});

  const categoriesQuery = useQuery({
    queryKey: ['service-categories'],
    queryFn: () => apiRequest<{ categories: Category[] }>('/api/public/marketplace/categories'),
  });
  const myProvidersQuery = useQuery({
    queryKey: ['my-service-providers'],
    queryFn: () => apiRequest<{ providers: Provider[] }>('/api/marketplace/my-providers'),
  });
  const publicProvidersQuery = useQuery({
    queryKey: ['service-providers-all'],
    queryFn: () => apiRequest<{ providers: Provider[] }>('/api/public/marketplace/providers'),
  });
  const bookingsQuery = useQuery({
    queryKey: ['service-bookings'],
    queryFn: () => apiRequest<{ bookings: Booking[] }>('/api/marketplace/bookings'),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['my-service-providers'] });
    queryClient.invalidateQueries({ queryKey: ['service-bookings'] });
    queryClient.invalidateQueries({ queryKey: ['service-providers-all'] });
  };

  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action();
      showToast(success, 'success');
      refresh();
    } catch (err: any) {
      showToast(err.message || 'Request failed.', 'error');
    }
  };

  const createProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    await run(
      () =>
        apiRequest('/api/marketplace/providers', {
          method: 'POST',
          body: JSON.stringify({
            ...profile,
            categoryId: Number(profile.categoryId),
            priceFromRwf: Number(profile.priceFromRwf) || 0,
          }),
        }),
      'Provider profile created. It is now visible in the marketplace.',
    );
    setProfile({ ...EMPTY_PROFILE });
    setShowForm(false);
  };

  const addPortfolio = async (providerId: number) => {
    const item = portfolio[providerId] || { imageUrl: '', caption: '' };
    if (!item.imageUrl) {
      showToast('Enter an image URL first.', 'error');
      return;
    }
    await run(
      () =>
        apiRequest(`/api/marketplace/providers/${providerId}/portfolio`, {
          method: 'POST',
          body: JSON.stringify(item),
        }),
      'Portfolio photo added.',
    );
    setPortfolio((current) => ({ ...current, [providerId]: { imageUrl: '', caption: '' } }));
  };

  const sendEnquiry = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!contactProviderId) {
      showToast('Choose a service provider.', 'error');
      return;
    }
    await run(
      () =>
        apiRequest(`/api/marketplace/providers/${Number(contactProviderId)}/contact`, {
          method: 'POST',
          body: JSON.stringify({ message: contactMessage, eventId: null }),
        }),
      'Enquiry sent to the service provider.',
    );
    setContactMessage('');
  };

  const updateBooking = async (bookingId: number, status: 'confirmed' | 'completed' | 'cancelled') => {
    await run(
      () =>
        apiRequest(`/api/marketplace/bookings/${bookingId}`, {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        }),
      `Enquiry marked ${status}.`,
    );
  };

  const submitReview = async (booking: Booking) => {
    const entry = review[booking.id] || { rating: 5, comment: '' };
    await run(
      () =>
        apiRequest(`/api/marketplace/providers/${booking.providerId}/reviews`, {
          method: 'POST',
          body: JSON.stringify({ bookingId: booking.id, rating: entry.rating, comment: entry.comment }),
        }),
      'Verified review published.',
    );
    setReview((current) => ({ ...current, [booking.id]: { rating: 5, comment: '' } }));
  };

  const myProviders = myProvidersQuery.data?.providers || [];
  const bookings = bookingsQuery.data?.bookings || [];
  const publicProviders = publicProvidersQuery.data?.providers || [];

  return (
    <div className="max-w-5xl space-y-5">
      <PageHeader
        eyebrow={t.advanced.services}
        title={t.advanced.marketplace}
        subtitle="List your services, contact providers, and leave reviews only after a confirmed booking."
        actions={
          <Button variant="gold" size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setShowForm(!showForm)}>
            {showForm ? t.common.cancel : 'Add provider profile'}
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {(['profiles', 'enquiries'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-lg border text-[13px] font-medium cursor-pointer ${
              tab === key
                ? 'bg-brand-navy text-white border-brand-navy'
                : 'bg-white text-brand-navy border-brand-line hover:bg-brand-ivory'
            }`}
          >
            {key === 'profiles' ? 'My provider profiles' : `Enquiries (${bookings.length})`}
          </button>
        ))}
      </div>

      {showForm && (
        <form onSubmit={createProfile} className="bg-white rounded-xl border border-brand-line p-5 space-y-4">
          <h2 className="type-card text-brand-navy">Provider profile</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[12px] font-medium text-brand-muted">Business name</span>
              <input
                required
                minLength={3}
                value={profile.businessName}
                onChange={(e) => setProfile({ ...profile, businessName: e.target.value })}
                className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[12px] font-medium text-brand-muted">Category</span>
              <select
                required
                value={profile.categoryId}
                onChange={(e) => setProfile({ ...profile, categoryId: Number(e.target.value) })}
                className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line bg-white text-[13px]"
              >
                <option value={0}>Choose a category</option>
                {(categoriesQuery.data?.categories || []).map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name_en}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[12px] font-medium text-brand-muted">Location</span>
              <input
                value={profile.location}
                onChange={(e) => setProfile({ ...profile, location: e.target.value })}
                className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[12px] font-medium text-brand-muted">Price from (RWF)</span>
              <input
                type="number"
                min={0}
                value={profile.priceFromRwf}
                onChange={(e) => setProfile({ ...profile, priceFromRwf: Number(e.target.value) })}
                className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[12px] font-medium text-brand-muted">Phone</span>
              <input
                value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[12px] font-medium text-brand-muted">Email</span>
              <input
                type="email"
                value={profile.email}
                onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-[12px] font-medium text-brand-muted">Description (English)</span>
            <textarea
              rows={2}
              value={profile.descriptionEn}
              onChange={(e) => setProfile({ ...profile, descriptionEn: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-brand-line text-[13px]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[12px] font-medium text-brand-muted">Ibisobanuro (Kinyarwanda)</span>
            <textarea
              rows={2}
              value={profile.descriptionRw}
              onChange={(e) => setProfile({ ...profile, descriptionRw: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-brand-line text-[13px]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[12px] font-medium text-brand-muted">Cover image URL (optional)</span>
            <input
              value={profile.coverImageUrl}
              onChange={(e) => setProfile({ ...profile, coverImageUrl: e.target.value })}
              className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
            />
          </label>
          <Button type="submit" variant="gold" size="sm">
            Publish profile
          </Button>
        </form>
      )}

      {tab === 'profiles' ? (
        myProviders.length === 0 ? (
          <EmptyState
            icon={<BriefcaseBusiness className="w-6 h-6 text-brand-gold-deep" />}
            title="No provider profiles yet"
            description="Create a profile to appear in the public service marketplace."
          />
        ) : (
          <div className="space-y-3">
            {myProviders.map((provider) => (
              <div key={provider.id} className="bg-white rounded-xl border border-brand-line p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-[15px] font-semibold text-brand-navy">{provider.businessName}</h3>
                      {provider.isVerified && <BadgeCheck className="w-4 h-4 text-[#124B3A]" aria-hidden="true" />}
                    </div>
                    <p className="text-[12px] text-brand-muted mt-1">
                      {provider.categoryNameEn} · {provider.location || 'Location not set'}
                    </p>
                  </div>
                  <Badge tone={provider.verifiedReviewCount ? 'success' : 'neutral'}>
                    {provider.verifiedReviewCount} verified review(s)
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={portfolio[provider.id]?.imageUrl || ''}
                    onChange={(e) =>
                      setPortfolio((current) => ({
                        ...current,
                        [provider.id]: { imageUrl: e.target.value, caption: current[provider.id]?.caption || '' },
                      }))
                    }
                    placeholder="/uploads/photo.jpg or https://..."
                    aria-label="Portfolio image URL"
                    className="flex-1 min-w-[200px] min-h-[38px] px-3 rounded-lg border border-brand-line text-[13px]"
                  />
                  <input
                    value={portfolio[provider.id]?.caption || ''}
                    onChange={(e) =>
                      setPortfolio((current) => ({
                        ...current,
                        [provider.id]: { imageUrl: current[provider.id]?.imageUrl || '', caption: e.target.value },
                      }))
                    }
                    placeholder="Caption"
                    aria-label="Portfolio caption"
                    className="flex-1 min-w-[140px] min-h-[38px] px-3 rounded-lg border border-brand-line text-[13px]"
                  />
                  <Button variant="secondary" size="sm" onClick={() => addPortfolio(provider.id)}>
                    Add photo
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-5">
          <form onSubmit={sendEnquiry} className="bg-white rounded-xl border border-brand-line p-5 space-y-3">
            <h2 className="type-card text-brand-navy">Contact a service provider</h2>
            <div className="grid sm:grid-cols-[1fr_2fr] gap-3">
              <select
                value={contactProviderId}
                onChange={(e) => setContactProviderId(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-lg border border-brand-line bg-white text-[13px]"
              >
                <option value="">Choose a provider</option>
                {publicProviders.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.businessName}
                  </option>
                ))}
              </select>
              <input
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                minLength={5}
                required
                placeholder="Tell them about your event and what you need..."
                className="w-full min-h-[42px] px-3 rounded-lg border border-brand-line text-[13px]"
              />
            </div>
            <Button type="submit" variant="gold" size="sm" leftIcon={<Mail className="w-4 h-4" />}>
              Send enquiry
            </Button>
            <p className="text-[12px] text-brand-muted">
              Contact details are revealed only after the provider confirms the booking.
            </p>
          </form>

          {bookings.length === 0 ? (
            <EmptyState
              icon={<Mail className="w-6 h-6 text-brand-gold-deep" />}
              title="No enquiries yet"
              description="Enquiries you send or receive will appear here."
            />
          ) : (
            <div className="space-y-3">
              {bookings.map((booking) => (
                <div key={booking.id} className="bg-white rounded-xl border border-brand-line p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-[15px] font-semibold text-brand-navy">{booking.businessName}</h3>
                      <p className="text-[12px] text-brand-muted mt-0.5">
                        {booking.organizerName} · {booking.createdAt}
                      </p>
                    </div>
                    <Badge tone={booking.status === 'completed' ? 'success' : booking.status === 'cancelled' ? 'danger' : 'gold'}>
                      {booking.status}
                    </Badge>
                  </div>
                  <p className="text-[13px] text-brand-text">{booking.message}</p>
                  {booking.contact && (
                    <p className="text-[12px] text-brand-muted">
                      Contact: {booking.contact.phone || '—'} {booking.contact.email ? `· ${booking.contact.email}` : ''}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    {myProviders.some((provider) => provider.id === booking.providerId) && (
                      <>
                        <Button variant="secondary" size="sm" onClick={() => updateBooking(booking.id, 'confirmed')}>
                          Confirm
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => updateBooking(booking.id, 'completed')}>
                          Complete
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => updateBooking(booking.id, 'cancelled')}>
                          Cancel
                        </Button>
                      </>
                    )}
                    {booking.canReview && (
                      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                        <select
                          value={review[booking.id]?.rating || 5}
                          onChange={(e) =>
                            setReview((current) => ({
                              ...current,
                              [booking.id]: {
                                rating: Number(e.target.value),
                                comment: current[booking.id]?.comment || '',
                              },
                            }))
                          }
                          aria-label="Rating"
                          className="min-h-[38px] px-2 rounded-lg border border-brand-line text-[13px]"
                        >
                          {[5, 4, 3, 2, 1].map((value) => (
                            <option key={value} value={value}>
                              {value} stars
                            </option>
                          ))}
                        </select>
                        <input
                          value={review[booking.id]?.comment || ''}
                          onChange={(e) =>
                            setReview((current) => ({
                              ...current,
                              [booking.id]: { rating: current[booking.id]?.rating || 5, comment: e.target.value },
                            }))
                          }
                          placeholder="Your verified review"
                          className="min-h-[38px] px-3 rounded-lg border border-brand-line text-[13px] flex-1 min-w-[180px]"
                        />
                        <Button variant="gold" size="sm" onClick={() => submitReview(booking)}>
                          Publish review
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
