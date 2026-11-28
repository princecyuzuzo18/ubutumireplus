import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart, Monitor, Search, Smartphone } from 'lucide-react';
import { HeritageDivider } from '../../components/heritage/HeritageMotifs';
import { InvitationCanvas } from '../../components/InvitationCanvas';
import { TemplateCard } from '../../components/TemplateCard';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { marketplaceStrings } from '../../locales/marketplace';
import { apiRequest } from '../../services/api';
import type { EventCategory, InvitationTemplate } from '../../types';

interface TemplateCollection {
  id: number;
  slug: string;
  name_en: string;
  name_rw: string;
  template_count?: number;
}

const COLOR_SWATCHES = [
  { label: 'Navy', hex: '#172554' },
  { label: 'Gold', hex: '#D4AF37' },
  { label: 'Ivory', hex: '#FAF8F2' },
  { label: 'Black', hex: '#111111' },
  { label: 'Rose', hex: '#A85D70' },
  { label: 'Emerald', hex: '#124B3A' },
  { label: 'Terracotta', hex: '#853F2B' },
];

const STYLES = ['heritage', 'luxury', 'minimal', 'romantic', 'festive', 'playful', 'corporate', 'academic', 'religious', 'memorial', 'classic'];

export function TemplatesPage() {
  const { lang } = useLanguage();
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const s = marketplaceStrings(lang);
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [tier, setTier] = useState('');
  const [colorFilter, setColorFilter] = useState('');
  const [style, setStyle] = useState('');
  const [collection, setCollection] = useState(searchParams.get('collection') || '');
  const [sort, setSort] = useState('default');
  const [favoritesOnly, setFavoritesOnly] = useState(searchParams.get('favorites') === '1');
  const [previewTpl, setPreviewTpl] = useState<InvitationTemplate | null>(null);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [guestPreviewName, setGuestPreviewName] = useState('Jean Claude & Family');

  useEffect(() => {
    const slug = searchParams.get('preview');
    if (!slug) return;
    void apiRequest<{ template: InvitationTemplate }>(`/api/public/templates/${slug}`)
      .then((data) => setPreviewTpl(data.template))
      .catch(() => undefined);
  }, [searchParams]);

  const { data: bootstrap } = useQuery({
    queryKey: ['public-bootstrap'],
    queryFn: () => apiRequest<{ categories: EventCategory[]; templates: InvitationTemplate[] }>('/api/public/bootstrap'),
  });

  const { data: collectionsData } = useQuery({
    queryKey: ['public-collections'],
    queryFn: () => apiRequest<{ collections: TemplateCollection[] }>('/api/public/collections'),
  });

  const { data: templatesRes, isLoading } = useQuery({
    queryKey: ['marketplace-templates', user?.id || 'guest', search, category, tier, colorFilter, style, collection, sort, favoritesOnly],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (category) qs.set('category', category);
      if (tier) qs.set('tier', tier);
      if (colorFilter) qs.set('color', colorFilter);
      if (style) qs.set('style', style);
      if (collection) qs.set('collection', collection);
      if (sort !== 'default') qs.set('sort', sort);
      const path = user ? '/api/templates' : '/api/public/templates';
      return apiRequest<{ templates: InvitationTemplate[] }>(`${path}?${qs.toString()}`);
    },
  });

  const favoriteMutation = useMutation({
    mutationFn: (tpl: InvitationTemplate) =>
      apiRequest<{ isFavorite: boolean }>(`/api/templates/${tpl.id}/favorite`, { method: 'POST' }),
    onSuccess: (data) => {
      showToast(data.isFavorite ? s.favorite : s.unfavorite, 'success');
      void queryClient.invalidateQueries({ queryKey: ['marketplace-templates'] });
      void queryClient.invalidateQueries({ queryKey: ['auth-templates'] });
      void queryClient.invalidateQueries({ queryKey: ['public-bootstrap'] });
    },
    onError: (error: Error) => showToast(error.message || s.loginToFavorite, 'error'),
  });

  const trackUsage = (tpl: InvitationTemplate) => {
    if (!user) return;
    void apiRequest(`/api/templates/${tpl.id}/usage`, {
      method: 'POST',
      body: JSON.stringify({ action: 'selected' }),
    }).catch(() => undefined);
  };

  const allTemplates = templatesRes?.templates || bootstrap?.templates || [];
  const filtered = favoritesOnly && user ? allTemplates.filter((tpl) => tpl.isFavorite) : allTemplates;
  const categories = bootstrap?.categories || [];
  const collections = collectionsData?.collections || [];
  const hasFilters = Boolean(search || category || tier || colorFilter || style || collection || favoritesOnly || sort !== 'default');

  const resetFilters = () => {
    setSearch('');
    setCategory('');
    setTier('');
    setColorFilter('');
    setStyle('');
    setCollection('');
    setSort('default');
    setFavoritesOnly(false);
  };

  const selectClass =
    'w-full min-h-[40px] px-3 py-2 text-[14px] rounded-lg border border-brand-hairline bg-white focus:outline-none focus:border-brand-navy';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
      <HeritageDivider variant="agaseke" className="mb-10 text-brand-gold-deep" />
      <div className="max-w-2xl">
        <p className="text-[12px] font-semibold uppercase tracking-wider text-brand-gold-deep">{s.eyebrow}</p>
        <h1 className="mt-2 type-section text-brand-navy">{s.title}</h1>
        <p className="mt-2 text-[15px] text-brand-muted leading-relaxed">{s.subtitle}</p>
        <p className="mt-2 text-[12px] text-brand-muted italic">{s.personalizeNote}</p>
      </div>

      {/* Collections */}
      {collections.length > 0 && (
        <div className="mt-8 flex gap-2 overflow-x-auto pb-2" role="list" aria-label={s.allCollections}>
          <button
            type="button"
            onClick={() => setCollection('')}
            className={`shrink-0 min-h-[36px] px-4 rounded-full border text-[13px] font-semibold cursor-pointer ${
              !collection ? 'bg-brand-navy text-white border-brand-navy' : 'bg-white text-brand-navy border-brand-hairline'
            }`}
          >
            {s.allCollections}
          </button>
          {collections.map((item) => (
            <button
              key={item.slug}
              type="button"
              onClick={() => setCollection(collection === item.slug ? '' : item.slug)}
              className={`shrink-0 min-h-[36px] px-4 rounded-full border text-[13px] font-semibold cursor-pointer ${
                collection === item.slug ? 'bg-brand-navy text-white border-brand-navy' : 'bg-white text-brand-navy border-brand-hairline'
              }`}
            >
              {lang === 'rw' ? item.name_rw : item.name_en}
              {typeof item.template_count === 'number' ? ` · ${item.template_count}` : ''}
            </button>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="mt-5 bg-white rounded-xl border border-brand-hairline p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div className="md:col-span-4 relative">
          <Search className="w-4 h-4 text-brand-muted absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={s.searchPlaceholder}
            aria-label={s.searchPlaceholder}
            className="w-full min-h-[40px] pl-9 pr-3 py-2 text-[14px] rounded-lg border border-brand-hairline focus:outline-none focus:border-brand-navy"
          />
        </div>

        <div className="md:col-span-2">
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label={s.allCategories} className={selectClass}>
            <option value="">{s.allCategories}</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.slug}>
                {lang === 'rw' ? cat.name_rw : cat.name_en}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select value={tier} onChange={(e) => setTier(e.target.value)} aria-label={s.allTiers} className={selectClass}>
            <option value="">{s.allTiers}</option>
            <option value="free">{s.free}</option>
            <option value="premium">{s.premium}</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <select value={style} onChange={(e) => setStyle(e.target.value)} aria-label={s.allStyles} className={selectClass}>
            <option value="">{s.allStyles}</option>
            {STYLES.map((item) => (
              <option key={item} value={item}>
                {item.charAt(0).toUpperCase() + item.slice(1)}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort templates" className={selectClass}>
            <option value="default">{s.sortCurated}</option>
            <option value="newest">{s.sortNewest}</option>
            <option value="popular">{s.sortPopular}</option>
          </select>
        </div>

        <div className="md:col-span-12 flex items-center gap-2 flex-wrap pt-1">
          <span className="text-[13px] text-brand-muted">{s.allColors}:</span>
          {COLOR_SWATCHES.map((sw) => (
            <button
              key={sw.hex}
              type="button"
              title={sw.label}
              aria-label={`${s.allColors} ${sw.label}`}
              aria-pressed={colorFilter === sw.hex}
              onClick={() => setColorFilter(colorFilter === sw.hex ? '' : sw.hex)}
              className={`w-6 h-6 rounded-full border transition-transform cursor-pointer ${
                colorFilter === sw.hex ? 'ring-2 ring-brand-navy scale-110' : 'border-brand-hairline'
              }`}
              style={{ backgroundColor: sw.hex }}
            />
          ))}
          <button
            type="button"
            onClick={() => setFavoritesOnly(!favoritesOnly)}
            aria-pressed={favoritesOnly}
            className={`ml-2 inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full border text-[13px] font-semibold cursor-pointer ${
              favoritesOnly ? 'bg-[#FDF0F2] border-[#A85D70] text-[#A85D70]' : 'bg-white border-brand-hairline text-brand-navy'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${favoritesOnly ? 'fill-current' : ''}`} /> {s.favoritesOnly}
          </button>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-[13px] font-semibold text-brand-navy underline ml-auto cursor-pointer"
            >
              {s.reset}
            </button>
          )}
        </div>
      </div>

      {!isLoading && (
        <p className="mt-4 text-[13px] text-brand-muted">
          {filtered.length} {s.results}
        </p>
      )}

      {/* Grid */}
      {isLoading ? (
        <div className="mt-8">
          <LoadingState message={s.loading} />
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-10">
          <EmptyState title={s.emptyTitle} description={s.emptyBody} />
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {filtered.map((tpl) => (
            <TemplateCard
              key={tpl.id}
              template={tpl}
              lang={lang}
              onPreview={setPreviewTpl}
              onFavorite={user ? (tpl) => favoriteMutation.mutate(tpl) : undefined}
            />
          ))}
        </div>
      )}

      {/* Preview Modal */}
      <Modal
        open={Boolean(previewTpl)}
        onClose={() => setPreviewTpl(null)}
        title={previewTpl?.name}
        subtitle={
          previewTpl
            ? `${(previewTpl.collection_slug || previewTpl.category_slug).replace(/-/g, ' ')} · ${
                previewTpl.tier === 'free' ? s.free : s.premium
              }`
            : undefined
        }
        size="xl"
      >
        {previewTpl && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-[14px] text-brand-muted max-w-xl">
                {lang === 'rw' ? previewTpl.description_rw : previewTpl.description_en}
                {' · '}
                {lang === 'rw'
                  ? `${previewTpl.layout_config.frames?.length || previewTpl.frameCount || 0} ibyuma by’ubutumire byahindurwa`
                  : lang === 'fr'
                    ? `${previewTpl.layout_config.frames?.length || previewTpl.frameCount || 0} cadres modifiables`
                    : `${previewTpl.layout_config.frames?.length || previewTpl.frameCount || 0} editable frames`}
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={guestPreviewName}
                  onChange={(e) => setGuestPreviewName(e.target.value)}
                  aria-label={s.guestPreviewName}
                  placeholder={s.guestPreviewName}
                  className="min-h-[36px] px-3 rounded-lg border border-brand-hairline text-[13px] focus:outline-none focus:border-brand-navy"
                />
                <div className="flex items-center rounded-lg border border-brand-hairline p-0.5 bg-brand-ivory shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('desktop')}
                    className={`p-1.5 rounded cursor-pointer ${previewDevice === 'desktop' ? 'bg-white shadow-xs text-brand-navy' : 'text-brand-muted'}`}
                    aria-label={s.desktopPreview}
                    title={s.desktopPreview}
                  >
                    <Monitor className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('mobile')}
                    className={`p-1.5 rounded cursor-pointer ${previewDevice === 'mobile' ? 'bg-white shadow-xs text-brand-navy' : 'text-brand-muted'}`}
                    aria-label={s.mobilePreview}
                    title={s.mobilePreview}
                  >
                    <Smartphone className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="py-4 flex justify-center bg-brand-ivory rounded-xl px-4 border border-brand-hairline max-h-[70vh] overflow-y-auto">
              <div className={previewDevice === 'mobile' ? 'w-full max-w-[340px]' : 'w-full max-w-lg'}>
                <InvitationCanvas
                  config={previewTpl.layout_config}
                  template={previewTpl}
                  guestName={guestPreviewName}
                  viewport={previewDevice}
                />
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPreviewTpl(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-brand-hairline text-[14px] font-medium text-brand-text hover:bg-brand-ivory cursor-pointer"
              >
                {s.close}
              </button>
              <Link
                to={`/dashboard/designer?template=${previewTpl.slug}`}
                onClick={() => trackUsage(previewTpl)}
                className="min-h-[40px] inline-flex items-center px-5 py-2 rounded-lg bg-brand-navy text-white text-[14px] font-semibold hover:bg-brand-navy-deep"
              >
                {s.useTemplate}
              </Link>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
