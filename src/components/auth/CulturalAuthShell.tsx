import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import culturalPerformanceImg from '../../assets/images/cat_cultural_traditional_1795842143318.jpg';
import heritageImg from '../../assets/images/template_african_heritage_1795840269521.jpg';
import ceremonyImg from '../../assets/images/cat_religious_spiritual_1795842141983.jpg';
import landscapeImg from '../../assets/images/auth/rwanda_landscape.jpg';
import { BrandLogo } from '../BrandLogo';
import { LanguageSwitcher } from '../LanguageSwitcher';
import { resolveCategoryImage } from '../../utils/categoryAssets';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiRequest } from '../../services/api';
import type { InvitationTemplate } from '../../types';

interface CulturalAuthShellProps {
  children: React.ReactNode;
  mode: 'login' | 'register' | 'recovery';
}

/**
 * A fan of plumes inspired by the headdress of an Intore performer. Decorative
 * only: abstract curved strokes, no sacred or ceremonial symbols are reproduced.
 */
function IntoreCrest({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 240 240"
      fill="none"
      className={`pointer-events-none ${className}`}
    >
      <circle cx="120" cy="120" r="108" stroke="currentColor" strokeWidth="1" opacity="0.35" />
      <circle cx="120" cy="120" r="76" stroke="currentColor" strokeWidth="0.8" opacity="0.22" />
      {Array.from({ length: 16 }).map((_, index) => (
        <g key={index} transform={`rotate(${index * 22.5} 120 120)`}>
          <path
            d="M120 120 C108 78 110 46 120 20 C130 46 132 78 120 120Z"
            stroke="currentColor"
            strokeWidth="0.75"
            opacity="0.5"
          />
          <circle cx="120" cy="28" r="1.8" fill="currentColor" opacity="0.65" />
        </g>
      ))}
      <circle cx="120" cy="120" r="11" fill="currentColor" fillOpacity="0.18" />
      <circle cx="120" cy="120" r="4" fill="currentColor" fillOpacity="0.5" />
    </svg>
  );
}

/** Layered contour lines inspired by Rwanda's rolling countryside hills. */
function RollingHills({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 600 180"
      preserveAspectRatio="none"
      fill="none"
      className={`pointer-events-none ${className}`}
    >
      <path
        d="M0 118 C80 66 150 142 245 98 C340 54 430 118 600 82 L600 180 L0 180Z"
        fill="currentColor"
        fillOpacity="0.10"
      />
      <path
        d="M0 148 C110 104 190 170 300 132 C410 94 500 150 600 116 L600 180 L0 180Z"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path
        d="M0 118 C80 66 150 142 245 98 C340 54 430 118 600 82"
        stroke="currentColor"
        strokeWidth="1"
        opacity="0.38"
      />
      <path
        d="M0 148 C110 104 190 170 300 132 C410 94 500 150 600 116"
        stroke="currentColor"
        strokeWidth="1"
        opacity="0.26"
      />
    </svg>
  );
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(query.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/** Real invitation templates loaded from the platform catalog. */
function InvitationPreviewCarousel() {
  const { t } = useLanguage();
  const reducedMotion = usePrefersReducedMotion();
  const [index, setIndex] = useState(0);
  const { data, isLoading } = useQuery({
    queryKey: ['public-bootstrap'],
    queryFn: () =>
      apiRequest<{ templates: InvitationTemplate[] }>('/api/public/bootstrap'),
    staleTime: 60_000,
  });
  const templates = (data?.templates || []).slice(0, 6);
  const template = templates[index % Math.max(templates.length, 1)];

  useEffect(() => {
    if (reducedMotion || templates.length < 2) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % templates.length), 7000);
    return () => window.clearInterval(timer);
  }, [reducedMotion, templates.length]);

  const image = template
    ? resolveCategoryImage(template.category_slug, template.preview_image_url) || template.preview_image_url
    : null;

  return (
    <div className="w-[210px] shrink-0 rounded-xl border border-white/25 bg-white/10 p-2 shadow-lg backdrop-blur-sm xl:w-[240px]">
      <div className="h-28 overflow-hidden rounded-lg bg-white/90 xl:h-32">
        {image ? (
          <img
            key={image}
            src={image}
            alt={template?.name || t.auth.preview.eyebrow}
            referrerPolicy="no-referrer"
            className="auth-photo h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center px-3 text-center text-[11px] text-brand-muted">
            {isLoading ? t.auth.preview.loading : t.auth.preview.eyebrow}
          </div>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="truncate text-[11px] font-semibold text-white">
          {template?.name || t.auth.preview.eyebrow}
        </p>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setIndex((current) => (current - 1 + templates.length) % Math.max(templates.length, 1))}
            disabled={templates.length < 2}
            aria-label={t.auth.preview.previous}
            className="rounded-md p-1 text-white/80 hover:bg-white/15 hover:text-white disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIndex((current) => (current + 1) % Math.max(templates.length, 1))}
            disabled={templates.length < 2}
            aria-label={t.auth.preview.next}
            className="rounded-md p-1 text-white/80 hover:bg-white/15 hover:text-white disabled:opacity-40"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {templates.length > 1 && (
        <div className="mt-1.5 flex gap-1" aria-hidden="true">
          {templates.map((item, dotIndex) => (
            <span
              key={item.id}
              className={`h-1 flex-1 rounded-full ${dotIndex === index % templates.length ? 'bg-brand-gold' : 'bg-white/30'}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Shared frame for the sign-in and registration screens. The desktop view is a
 * split-screen; small screens get a compact cultural header above a full-width
 * card. All copy comes from the active language dictionary.
 */
export function CulturalAuthShell({ children, mode }: CulturalAuthShellProps) {
  const { t } = useLanguage();
  const culture = t.auth.culture;
  const reducedMotion = usePrefersReducedMotion();

  const slides = useMemo(
    () => [
      { image: culturalPerformanceImg, caption: t.auth.slides.intore },
      { image: heritageImg, caption: t.auth.slides.agaseke },
      { image: ceremonyImg, caption: t.auth.slides.ceremony },
      { image: landscapeImg, caption: t.auth.slides.landscape },
    ],
    [t.auth.slides],
  );
  const [slideIndex, setSlideIndex] = useState(0);
  const slide = slides[slideIndex];

  useEffect(() => {
    if (reducedMotion) return;
    const timer = window.setInterval(() => setSlideIndex((current) => (current + 1) % slides.length), 6500);
    return () => window.clearInterval(timer);
  }, [reducedMotion, slides.length]);

  return (
    <main className="min-h-screen bg-brand-cream lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      {/* Desktop cultural panel */}
      <section className="relative hidden min-h-screen overflow-hidden bg-brand-navy lg:block">
        <img
          key={slide.image}
          src={slide.image}
          alt={slide.caption}
          referrerPolicy="no-referrer"
          className="auth-photo absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-brand-navy/80 via-brand-navy/70 to-brand-navy/95" />
        <div aria-hidden="true" className="absolute inset-0 text-brand-gold">
          <IntoreCrest className="absolute -right-20 top-4 h-[26rem] w-[26rem] opacity-[0.28]" />
          <RollingHills className="absolute inset-x-0 bottom-0 h-48 w-full" />
        </div>

        <div className="relative z-10 flex min-h-screen flex-col justify-between px-10 py-10 xl:px-16 xl:py-14">
          <div className="flex items-center gap-3">
            <span className="h-px w-9 bg-brand-gold" aria-hidden="true" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-brand-gold">
              UBUTUMIRE PLUS
            </span>
          </div>

          <div className="max-w-xl pb-4">
            <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-brand-gold">
              {culture.eyebrow}
            </p>
            <h2 className="mt-5 font-serif text-[2.5rem] leading-[1.12] tracking-tight text-white xl:text-[3.35rem]">
              {culture.headline}
            </h2>
            <p className="mt-6 font-serif text-xl text-brand-gold xl:text-2xl">{culture.slogan}</p>
            <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-white/80">{culture.description}</p>
            <div aria-hidden="true" className="mt-8 flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-gold" />
              <span className="h-1.5 w-7 rounded-full bg-brand-gold/60" />
              <span className="h-1.5 w-1.5 rounded-full bg-brand-gold/80" />
              <span className="h-px w-14 bg-brand-gold/40" />
            </div>
          </div>

          <div className="flex items-end justify-between gap-5 border-t border-white/20 pt-4">
            <div className="min-w-0">
              <p aria-live="polite" className="text-[11px] uppercase tracking-[0.18em] text-white/65">
                {slide.caption}
              </p>
              <p aria-hidden="true" className="mt-2 flex gap-1.5">
                {slides.map((item, dotIndex) => (
                  <span
                    key={item.image}
                    className={`h-1.5 rounded-full transition-all ${dotIndex === slideIndex ? 'w-6 bg-brand-gold' : 'w-1.5 bg-white/40'}`}
                  />
                ))}
              </p>
            </div>
            <InvitationPreviewCarousel />
          </div>
        </div>
      </section>

      {/* Compact cultural header on small screens */}
      <header className="relative overflow-hidden bg-brand-navy lg:hidden">
        <img
          key={slide.image}
          src={slide.image}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="auth-photo absolute inset-0 h-full w-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-brand-navy via-brand-navy/90 to-brand-navy/70" />
        <div aria-hidden="true" className="absolute inset-0 text-brand-gold">
          <IntoreCrest className="absolute -right-8 -top-14 h-44 w-44 opacity-25" />
        </div>
        <div className="relative z-10 flex items-center justify-between gap-3 px-5 py-4">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-brand-gold">
              {culture.eyebrow}
            </p>
            <p className="mt-1 truncate font-serif text-[15px] text-white">{culture.mobileSlogan}</p>
            <p aria-live="polite" className="mt-0.5 truncate text-[10px] text-white/60">
              {slide.caption}
            </p>
          </div>
          <span aria-hidden="true" className="shrink-0 text-[11px] uppercase tracking-[0.16em] text-white/55">
            Rwanda
          </span>
        </div>
        <div aria-hidden="true" className="h-0.5 w-full bg-brand-gold/70" />
      </header>

      {/* Form panel */}
      <section className="flex flex-col bg-brand-cream lg:min-h-screen">
        <div className="flex items-center justify-between gap-3 px-5 py-5 sm:px-8 lg:px-10 lg:py-7">
          <Link to="/" aria-label={t.nav.home}>
            <BrandLogo />
          </Link>
          <LanguageSwitcher compact />
        </div>

        <div className="flex flex-1 items-center justify-center px-4 pb-10 sm:px-6 sm:pb-12">
          <div
            className={`w-full rounded-2xl border border-brand-hairline border-t-4 border-t-brand-gold bg-white p-6 shadow-[0_24px_60px_-45px_rgba(23,37,84,0.6)] sm:p-8 ${
              mode === 'register' ? 'max-w-xl' : 'max-w-md'
            }`}
          >
            {children}
          </div>
        </div>

        <p className="pb-6 text-center text-[12px] text-brand-muted">
          © {new Date().getFullYear()} UBUTUMIRE PLUS · {culture.slogan}
        </p>
      </section>
    </main>
  );
}
