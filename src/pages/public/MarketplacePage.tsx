import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BadgeCheck, MapPin, Search, Star } from 'lucide-react';
import { HeritageBand, HeritagePattern } from '../../components/heritage/HeritageMotifs';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiRequest } from '../../services/api';

interface ServiceCategory {
  id: number;
  slug: string;
  name_en: string;
  name_rw: string;
  description_en?: string;
  description_rw?: string;
  icon_name?: string;
}

interface PublicProvider {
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
  coverImageUrl?: string;
  isVerified: boolean;
  averageRating: number | null;
  verifiedReviewCount: number;
}

function Rating({ provider }: { provider: PublicProvider }) {
  if (!provider.verifiedReviewCount || provider.averageRating === null) return null;
  return (
    <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand-gold-deep">
      <Star className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
      {Number(provider.averageRating).toFixed(1)}
      <span className="font-normal text-brand-muted">({provider.verifiedReviewCount})</span>
    </span>
  );
}

export function MarketplacePage() {
  const { slug } = useParams();
  const { lang, t } = useLanguage();
  const { user } = useAuth();
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [location, setLocation] = useState('');

  const categoriesQuery = useQuery({
    queryKey: ['service-categories'],
    queryFn: () => apiRequest<{ categories: ServiceCategory[] }>('/api/public/marketplace/categories'),
  });

  const providersQuery = useQuery({
    queryKey: ['service-providers', category, search, location],
    queryFn: () => {
      const params = new URLSearchParams();
      if (category) params.set('category', category);
      if (search.trim()) params.set('q', search.trim());
      if (location.trim()) params.set('location', location.trim());
      const query = params.toString();
      return apiRequest<{ providers: PublicProvider[] }>(
        `/api/public/marketplace/providers${query ? `?${query}` : ''}`,
      );
    },
    enabled: !slug,
  });

  const detailQuery = useQuery({
    queryKey: ['service-provider-detail', slug],
    queryFn: () =>
      apiRequest<{
        provider: PublicProvider;
        portfolio: { id: number; image_url: string; caption?: string }[];
        reviews: { id: number; rating: number; comment?: string; first_name: string; last_name: string; created_at: string }[];
      }>(`/api/public/marketplace/providers/${slug}`),
    enabled: Boolean(slug),
  });

  const categories = categoriesQuery.data?.categories || [];
  const providers = providersQuery.data?.providers || [];
  const contactTarget = detailQuery.data?.provider?.id
    ? `/dashboard/services?provider=${detailQuery.data.provider.id}`
    : '/dashboard/services';
  const contactHref = user
    ? contactTarget
    : `/register?next=${encodeURIComponent(contactTarget)}`;

  if (slug) {
    const detail = detailQuery.data;
    return (
      <div className="min-h-screen bg-brand-cream">
        <HeritageBand variant="agaseke" className="h-1.5 text-brand-gold" opacity={0.4} />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 lg:py-12 space-y-6">
          <Link
            to="/services"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-brand-navy hover:text-brand-gold-deep"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            {t.advanced.marketplace}
          </Link>

          {detailQuery.isLoading ? (
            <p className="text-[14px] text-brand-muted">{t.common.loading}</p>
          ) : !detail ? (
            <EmptyState title={t.advanced.marketplace} description="This provider profile is not available." />
          ) : (
            <>
              <section className="bg-white rounded-2xl border border-brand-line overflow-hidden">
                {detail.provider.coverImageUrl && (
                  <img
                    src={detail.provider.coverImageUrl}
                    alt=""
                    className="w-full h-56 sm:h-72 object-cover"
                  />
                )}
                <div className="p-5 sm:p-8 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h1 className="type-page text-brand-navy">{detail.provider.businessName}</h1>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge tone="gold">
                          {lang === 'rw'
                            ? detail.provider.categoryNameRw
                            : lang === 'fr'
                              ? detail.provider.categoryNameEn
                              : detail.provider.categoryNameEn}
                        </Badge>
                        {detail.provider.isVerified && (
                          <Badge tone="success">
                            <BadgeCheck className="w-3.5 h-3.5 mr-1 inline" aria-hidden="true" />
                            Verified provider
                          </Badge>
                        )}
                        <Rating provider={detail.provider} />
                      </div>
                    </div>
                    <Link to={contactHref}>
                      <Button variant="gold">{t.advanced.marketplaceUI.contactProvider}</Button>
                    </Link>
                  </div>

                  {detail.provider.location && (
                    <p className="flex items-center gap-1.5 text-[13px] text-brand-muted">
                      <MapPin className="w-4 h-4" aria-hidden="true" /> {detail.provider.location}
                    </p>
                  )}
                  <p className="text-[14px] leading-relaxed text-brand-text max-w-3xl">
                    {(lang === 'rw' ? detail.provider.descriptionRw : detail.provider.descriptionEn) ||
                      (lang === 'fr' ? detail.provider.descriptionEn : detail.provider.descriptionRw) ||
                      t.advanced.marketplaceUI.noDescription}
                  </p>
                  {detail.provider.priceFromRwf > 0 && (
                    <p className="text-[14px] font-semibold text-brand-navy">
                      {t.advanced.marketplaceUI.from}: {detail.provider.priceFromRwf.toLocaleString()} RWF
                    </p>
                  )}
                </div>
              </section>

              {detail.portfolio.length > 0 && (
                <section className="space-y-3">
                  <h2 className="type-card text-brand-navy">Portfolio</h2>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {detail.portfolio.map((item) => (
                      <figure key={item.id} className="bg-white rounded-xl border border-brand-line overflow-hidden">
                        <img src={item.image_url} alt={item.caption || ''} className="w-full h-36 object-cover" />
                        {item.caption && (
                          <figcaption className="p-2.5 text-[12px] text-brand-muted">{item.caption}</figcaption>
                        )}
                      </figure>
                    ))}
                  </div>
                </section>
              )}

              <section className="space-y-3">
                <h2 className="type-card text-brand-navy">{t.advanced.marketplaceUI.verifiedReviews}</h2>
                {detail.reviews.length === 0 ? (
                  <div className="bg-white rounded-xl border border-brand-line p-5 text-[13px] text-brand-muted">
                    {t.advanced.marketplaceUI.noReviews}
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {detail.reviews.map((review) => (
                      <article key={review.id} className="bg-white rounded-xl border border-brand-line p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="flex text-brand-gold-deep" aria-label={`${review.rating} out of 5`}>
                            {Array.from({ length: review.rating }, (_, i) => (
                              <Star key={i} className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                            ))}
                          </span>
                          <span className="text-[12px] font-semibold text-brand-navy">
                            {review.first_name} {review.last_name}
                          </span>
                          <Badge tone="success">Verified</Badge>
                        </div>
                        <p className="text-[13px] text-brand-text">{review.comment}</p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-brand-cream relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-brand-gold">
        <HeritagePattern variant="imigongo" opacity={0.08} className="absolute -right-20 -top-20 h-80 w-80" />
      </div>
      <HeritageBand variant="agaseke" className="absolute inset-x-0 top-0 h-2 text-brand-gold" opacity={0.35} />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14 space-y-7">
        <div className="max-w-3xl space-y-2">
          <p className="text-[12px] font-semibold uppercase tracking-wider text-brand-gold-deep">
            {t.advanced.services}
          </p>
          <h1 className="type-hero text-brand-navy">{t.advanced.marketplace}</h1>
          <p className="text-[15px] text-brand-muted">{t.advanced.marketplaceUI.subtitle}</p>
        </div>

        <div className="bg-white rounded-2xl border border-brand-line p-4 sm:p-5 grid gap-3 md:grid-cols-[1.4fr_1fr_1fr]">
          <label className="relative block">
            <span className="sr-only">{t.common.search}</span>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-muted" aria-hidden="true" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t.advanced.marketplaceUI.searchPlaceholder}
              className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-brand-line bg-white text-[14px]"
            />
          </label>
          <input
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            placeholder={t.advanced.marketplaceUI.locationPlaceholder}
            aria-label={t.advanced.marketplaceUI.locationPlaceholder}
            className="w-full min-h-[42px] px-3 rounded-lg border border-brand-line bg-white text-[14px]"
          />
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            aria-label={t.advanced.marketplace}
            className="w-full min-h-[42px] px-3 rounded-lg border border-brand-line bg-white text-[14px]"
          >
            <option value="">{t.common.all}</option>
            {categories.map((item) => (
              <option key={item.id} value={item.slug}>
                {lang === 'rw' ? item.name_rw : item.name_en}
              </option>
            ))}
          </select>
        </div>

        {providersQuery.isLoading ? (
          <p className="text-[14px] text-brand-muted">{t.common.loading}</p>
        ) : providers.length === 0 ? (
          <EmptyState
            icon={<Search className="w-6 h-6 text-brand-gold-deep" />}
            title={t.advanced.marketplaceUI.noProviders}
            description={t.advanced.marketplaceUI.noProvidersHint}
            action={
              <Link to="/dashboard/services">
                <Button variant="gold">{t.advanced.marketplaceUI.becomeProvider}</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {providers.map((provider) => (
              <Link
                key={provider.id}
                to={`/services/${provider.slug}`}
                className="bg-white rounded-2xl border border-brand-line overflow-hidden hover:border-brand-gold transition-colors"
              >
                {provider.coverImageUrl ? (
                  <img src={provider.coverImageUrl} alt="" className="w-full h-40 object-cover" />
                ) : (
                  <div className="w-full h-40 bg-gradient-to-br from-[#172554] to-[#0F1B3D]" />
                )}
                <div className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-[16px] font-semibold text-brand-navy">{provider.businessName}</h2>
                    {provider.isVerified && <BadgeCheck className="w-4 h-4 text-[#124B3A] shrink-0" aria-hidden="true" />}
                  </div>
                  <p className="text-[12px] text-brand-muted">
                    {lang === 'rw' ? provider.categoryNameRw : provider.categoryNameEn}
                    {provider.location ? ` · ${provider.location}` : ''}
                  </p>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <Rating provider={provider} />
                    {provider.priceFromRwf > 0 && (
                      <span className="text-[12px] font-semibold text-brand-navy">
                        {provider.priceFromRwf.toLocaleString()} RWF
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
