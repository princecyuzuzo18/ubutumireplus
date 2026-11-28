import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  Briefcase,
  Cake,
  Check,
  ChevronRight,
  Crown,
  Flame,
  GraduationCap,
  HeartHandshake,
  Landmark,
  Search,
  Sparkles,
  Sun,
  Trophy,
  X,
} from 'lucide-react';
import {
  CategoryMotif,
  HeritageBand,
  HeritageDivider,
  HeritagePattern,
} from '../../components/heritage/HeritageMotifs';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiRequest } from '../../services/api';
import type { EventCategory, EventSubcategory } from '../../types';
import { resolveCategoryImage } from '../../utils/categoryAssets';

function CategoryIcon({ name, className = 'w-5 h-5' }: { name: string; className?: string }) {
  switch (name) {
    case 'Crown':
      return <Crown className={className} />;
    case 'Cake':
      return <Cake className={className} />;
    case 'Sun':
      return <Sun className={className} />;
    case 'Briefcase':
      return <Briefcase className={className} />;
    case 'GraduationCap':
      return <GraduationCap className={className} />;
    case 'Landmark':
      return <Landmark className={className} />;
    case 'Trophy':
      return <Trophy className={className} />;
    case 'HeartHandshake':
      return <HeartHandshake className={className} />;
    case 'Candle':
    case 'Flame':
      return <Flame className={className} />;
    case 'Award':
      return <Award className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

function MemorialEditorialIllustration() {
  return (
    <div className="w-full h-full bg-gradient-to-br from-slate-800 via-[#172554] to-slate-900 flex items-center justify-center p-6 relative overflow-hidden">
      <svg
        viewBox="0 0 320 200"
        className="w-full h-full max-w-[260px]"
        role="img"
        aria-label="Solemn memorial candlelight illustration"
      >
        <defs>
          <radialGradient id="memGlow" cx="50%" cy="38%" r="48%">
            <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#172554" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="12" y="12" width="296" height="176" rx="6" fill="none" stroke="#D4AF37" strokeOpacity="0.35" strokeWidth="1" />
        <rect x="18" y="18" width="284" height="164" rx="4" fill="none" stroke="#D4AF37" strokeOpacity="0.18" strokeWidth="0.75" />
        <circle cx="160" cy="74" r="64" fill="url(#memGlow)" />
        {/* Flame */}
        <path
          d="M160 44 C167 56, 170 66, 160 76 C150 66, 153 56, 160 44 Z"
          fill="#FBBF24"
        />
        <path
          d="M160 53 C164 60, 165 66, 160 72 C155 66, 156 60, 160 53 Z"
          fill="#FEF3C7"
        />
        {/* Candle body */}
        <rect x="148" y="80" width="24" height="62" rx="3" fill="#FAF8F2" />
        <ellipse cx="160" cy="80" rx="12" ry="3.2" fill="#E2E8F0" />
        {/* Base & olive branches */}
        <path d="M126 146 H194" stroke="#D4AF37" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M104 134 C118 144, 134 146, 144 144" fill="none" stroke="#C2A878" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M216 134 C202 144, 186 146, 176 144" fill="none" stroke="#C2A878" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export function CategoriesPage() {
  const { lang } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState<EventSubcategory | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['public-categories', search],
    queryFn: () =>
      apiRequest<{ categories: EventCategory[] }>(
        `/api/public/categories${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ''}`,
      ),
  });

  const categories = data?.categories || [];

  const activeCategory = useMemo(() => {
    if (categories.length === 0) return null;
    return categories.find((c) => c.id === selectedCategoryId) || categories[0];
  }, [categories, selectedCategoryId]);

  const totalSubcategories = useMemo(
    () => categories.reduce((sum, cat) => sum + (cat.subcategories?.length || 0), 0),
    [categories],
  );

  const handleSelectCategory = (cat: EventCategory) => {
    setSelectedCategoryId(cat.id);
    setSelectedSubcategory(cat.subcategories?.[0] || null);
    const panel = document.getElementById('subcategory-explorer');
    if (panel && window.innerWidth < 1024) {
      panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleCreateEvent = (cat: EventCategory, sub?: EventSubcategory | null) => {
    const params = new URLSearchParams();
    params.set('categoryId', String(cat.id));
    if (sub?.id) params.set('subcategoryId', String(sub.id));
    const target = `/dashboard/events/new?${params.toString()}`;
    if (!user) {
      navigate(`/register?next=${encodeURIComponent(target)}`);
      return;
    }
    navigate(target);
  };

  return (
    <div className="min-h-screen bg-brand-cream">
      {/* Header & Search Band */}
      <section className="relative overflow-hidden border-b border-brand-hairline bg-brand-cream">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-brand-gold">
          <HeritagePattern variant="imigongo" opacity={0.09} className="absolute -right-16 -top-16 h-80 w-80" />
        </div>
        <HeritageBand variant="agaseke" className="absolute inset-x-0 top-0 h-2 text-brand-gold" opacity={0.35} />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-gold-deep">
                {lang === 'rw' ? 'Ibyiciro by’Ibikorwa n’Imihango' : 'Rwanda, Africa & International Occasions'}
              </p>
              <h1 className="mt-2 font-serif text-3xl sm:text-5xl font-semibold tracking-tight text-brand-navy">
                {lang === 'rw' ? 'Hitamo Icyiciro cy’Igikorwa Cyawe' : 'Select Your Event & Ceremony Category'}
              </h1>
              <p className="mt-3 text-sm sm:text-base text-brand-muted max-w-2xl leading-relaxed">
                {lang === 'rw'
                  ? 'Shakisha mu byiciro 10 byagutse n’amashami arenga 85 — kuva ku mihango yo Gusaba no Gukwa, ibirori by’umuryango, inama z’ubucuruzi, kugeza ku mihango yo kwibuka.'
                  : 'Explore 10 curated main categories and over 85 specialized ceremony types — from Gusaba no Gukwa weddings and family milestones to executive summits, cultural festivals, and memorials.'}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-brand-muted tabular-nums">
                <span>
                  {categories.length} {lang === 'rw' ? 'Ibyiciro Bikuru' : 'Main Categories'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {totalSubcategories} {lang === 'rw' ? 'Amashami y’Ibikorwa' : 'Specialized Subcategories'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{lang === 'rw' ? 'Indimi zombi: EN & RW' : 'English & Kinyarwanda'}</span>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-xl border border-brand-hairline bg-white p-3 shadow-sm">
                <label htmlFor="category-search" className="sr-only">
                  Search categories and subcategories
                </label>
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted" />
                  <input
                    id="category-search"
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={
                      lang === 'rw'
                        ? 'Shakisha ubukwe, isabukuru, inama, umubatizo...'
                        : 'Search Gusaba, wedding, birthday, conference, graduation...'
                    }
                    className="w-full pl-10 pr-9 py-2.5 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Split Directory: Category Cards + Subcategory Selection Panel */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-12">
        <HeritageDivider variant="agaseke" className="mb-8 text-brand-gold-deep" />
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="bg-white rounded-xl border border-slate-200 h-72 animate-pulse" />
            ))}
          </div>
        ) : categories.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center max-w-xl mx-auto">
            <Sparkles className="w-8 h-8 text-brand-gold mx-auto" />
            <h2 className="mt-3 font-serif text-2xl font-semibold text-brand-navy">
              {lang === 'rw' ? 'Nta cyiciro cyabonetse' : 'No matching categories found'}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {lang === 'rw'
                ? 'Gerageza irindi jambo cyangwa usabe icyiciro gishya wihariye mu igihe utegura igikorwa.'
                : 'Try another search keyword, or propose a custom event category directly inside the event creator.'}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setSearch('')}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {lang === 'rw' ? 'Reba Ibyiciro Byose' : 'Show All Categories'}
              </button>
              <Link
                to="/dashboard/events/new?customCategory=1"
                className="px-4 py-2 rounded-lg bg-brand-navy text-white text-xs font-semibold hover:bg-slate-900"
              >
                {lang === 'rw' ? 'Kora Icyiciro Cyihariye' : 'Create Custom Category'}
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left/Main Grid of Category Cards */}
            <div className="lg:col-span-7 xl:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {categories.map((cat) => {
                const isSelected = activeCategory?.id === cat.id;
                const imgSrc = resolveCategoryImage(cat.slug, cat.image_url);
                const subs = cat.subcategories || [];

                return (
                  <div
                    key={cat.id}
                    className={`bg-white rounded-2xl border transition-all overflow-hidden flex flex-col ${
                      isSelected
                        ? 'border-brand-gold ring-2 ring-brand-gold/30'
                        : 'border-slate-200 hover:border-brand-navy/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectCategory(cat)}
                      className="text-left flex-1 flex flex-col focus:outline-none"
                    >
                      <div className="aspect-[16/10] w-full bg-slate-100 relative overflow-hidden">
                        {imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={lang === 'rw' ? cat.name_rw : cat.name_en}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <MemorialEditorialIllustration />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-brand-navy/75 via-brand-navy/15 to-transparent" />
                        <CategoryMotif slug={cat.slug} className="bg-brand-ivory/75 text-brand-gold-deep" />
                        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-white">
                          <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide">
                            <span className="w-7 h-7 rounded-lg bg-brand-navy/90 border border-brand-gold/60 flex items-center justify-center text-brand-gold">
                              <CategoryIcon name={cat.icon_name} className="w-4 h-4" />
                            </span>
                            <span className="tabular-nums">
                              {subs.length} {lang === 'rw' ? 'amashami' : 'subcategories'}
                            </span>
                          </span>
                          {isSelected && (
                            <span className="w-6 h-6 rounded-md bg-brand-gold text-brand-navy flex items-center justify-center">
                              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="p-5 flex-1 flex flex-col justify-between">
                        <div>
                          <h2 className="font-serif text-xl font-semibold text-brand-navy leading-snug">
                            {lang === 'rw' ? cat.name_rw : cat.name_en}
                          </h2>
                          <p className="mt-0.5 text-[11px] font-medium text-brand-gold-deep">
                            {lang === 'rw' ? cat.name_en : cat.name_rw}
                          </p>
                          <p className="mt-2 text-xs text-slate-600 leading-relaxed line-clamp-2">
                            {lang === 'rw' ? cat.description_rw : cat.description_en}
                          </p>
                        </div>

                        {subs.length > 0 && (
                          <p className="mt-3 pt-3 border-t border-slate-100 text-[11px] text-slate-500 line-clamp-1">
                            {subs
                              .slice(0, 3)
                              .map((s) => (lang === 'rw' ? s.name_rw : s.name_en))
                              .join(' · ')}
                            {subs.length > 3 ? ` · +${subs.length - 3}` : ''}
                          </p>
                        )}
                      </div>
                    </button>

                    <div className="px-5 pb-4 flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => handleSelectCategory(cat)}
                        className="font-semibold text-brand-navy hover:text-brand-gold-deep inline-flex items-center gap-1"
                      >
                        <span>{lang === 'rw' ? 'Reba Amashami' : 'Select Subcategory'}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <Link
                        to={`/templates?category=${cat.slug}`}
                        className="text-slate-500 hover:text-brand-navy underline"
                      >
                        {lang === 'rw' ? 'Ikarita' : 'Templates'} ({cat.template_count || 0})
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Right Sticky Subcategory Selection & Action Panel */}
            {activeCategory && (
              <aside
                id="subcategory-explorer"
                className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-6 bg-white rounded-2xl border border-slate-200 overflow-hidden"
              >
                <div className="bg-brand-navy text-white p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-gold">
                    {lang === 'rw' ? 'Icyiciro Cyahiswemo' : 'Selected Category'}
                  </p>
                  <h2 className="mt-1 font-serif text-2xl font-semibold">
                    {lang === 'rw' ? activeCategory.name_rw : activeCategory.name_en}
                  </h2>
                  <p className="mt-1.5 text-xs text-slate-200 leading-relaxed">
                    {lang === 'rw' ? activeCategory.description_rw : activeCategory.description_en}
                  </p>
                </div>

                <div className="p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      {lang === 'rw' ? 'Hitamo Ishami ry’Igikorwa' : 'Choose a Subcategory'}
                    </h3>
                    <span className="text-xs font-medium text-brand-navy tabular-nums">
                      {activeCategory.subcategories?.length || 0} {lang === 'rw' ? 'ubwoko' : 'types'}
                    </span>
                  </div>

                  <div className="max-h-[380px] overflow-y-auto pr-1 space-y-2">
                    {(activeCategory.subcategories || []).map((sub) => {
                      const isSubActive = selectedSubcategory?.id === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => setSelectedSubcategory(sub)}
                          className={`w-full text-left p-3 rounded-xl border transition-colors ${
                            isSubActive
                              ? 'border-brand-navy bg-brand-ivory'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-brand-navy">
                              {lang === 'rw' ? sub.name_rw : sub.name_en}
                            </span>
                            {isSubActive && <Check className="w-4 h-4 text-brand-gold-deep shrink-0" />}
                          </div>
                          {(sub.description_en || sub.description_rw) && (
                            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                              {lang === 'rw' ? sub.description_rw : sub.description_en}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => handleCreateEvent(activeCategory, selectedSubcategory)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-brand-navy text-white text-xs font-semibold hover:bg-slate-900 transition-colors"
                    >
                      <span>
                        {lang === 'rw' ? 'Tangira Gutegura Iki Gikorwa' : 'Create Event with Selection'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <Link
                      to={`/templates?category=${activeCategory.slug}`}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-brand-line text-xs font-semibold text-brand-navy hover:bg-brand-ivory"
                    >
                      <span>
                        {lang === 'rw'
                          ? 'Reba Ubutumire bw’Iki Cyiciro'
                          : 'Browse Templates for This Category'}
                      </span>
                    </Link>
                  </div>
                </div>
              </aside>
            )}
          </div>
        )}

        {/* Custom Category Footer Banner */}
        <div className="mt-12 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-gold-deep">
              {lang === 'rw' ? 'Icyiciro Cyihariye' : 'Custom Ceremony Support'}
            </p>
            <h2 className="mt-1 font-serif text-2xl font-semibold text-brand-navy">
              {lang === 'rw'
                ? 'Ntiboneka mu byiciro byatanzwe? Kora icyiciro cyihariye'
                : 'Organizing a unique gathering not listed above?'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {lang === 'rw'
                ? 'Abategura ibirori bashobora kwiyandikira icyiciro gishya bagakomeza gutegura ubutumire, maze ubuyobozi bukacyemeza.'
                : 'Organizers can define a custom event category directly during event setup while keeping full bilingual templates, multi-session programmes, and QR check-in.'}
            </p>
          </div>
          <Link
            to="/dashboard/events/new?customCategory=1"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-brand-gold text-brand-navy text-xs font-semibold hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
          >
            <span>{lang === 'rw' ? 'Kora Icyiciro Cyihariye' : 'Create Custom Event Category'}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
