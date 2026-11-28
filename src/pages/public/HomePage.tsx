import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  Globe,
  Mail,
  QrCode,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import heroCelebrationImg from '../../assets/images/hero_celebration_rwanda_1795840269366.jpg';
import {
  CategoryMotif,
  HeritageBand,
  HeritageCorner,
  HeritageDivider,
  HeritageMark,
  HeritagePattern,
} from '../../components/heritage/HeritageMotifs';
import { TemplateArtwork } from '../../components/TemplateArtwork';
import { TemplateCard } from '../../components/TemplateCard';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiRequest } from '../../services/api';
import { resolveCategoryImage } from '../../utils/categoryAssets';
import type { EventCategory, InvitationTemplate, SubscriptionPlan } from '../../types';

const HOME_FAQS = [
  {
    q: 'Do my guests need an account to view their invitation or RSVP?',
    a: 'No. Every guest receives a unique private link and QR pass that opens directly on any phone or computer without registration.',
  },
  {
    q: 'Can I import guests from Excel or CSV?',
    a: 'Yes. Upload any CSV or .xlsx file, preview validation and duplicate checks before saving, and generate personalized links in one click.',
  },
  {
    q: 'Does UBUTUMIRE PLUS support Kinyarwanda and RWF?',
    a: 'Yes. Both English and Kinyarwanda are supported across the platform, and RWF is configured as the default currency.',
  },
  {
    q: 'How does QR check-in prevent duplicate entries?',
    a: 'Each invitation has an encrypted opaque QR token. When scanned at the door, staff see instant verification or an already-checked-in alert.',
  },
];

const FEATURE_ICONS = [Mail, Users, UserCheck, QrCode, BarChart3, Globe];

export function HomePage() {
  const { lang, t } = useLanguage();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [previewIdx, setPreviewIdx] = useState(0);

  const { data } = useQuery({
    queryKey: ['public-bootstrap'],
    queryFn: () =>
      apiRequest<{
        categories: EventCategory[];
        plans: SubscriptionPlan[];
        templates: InvitationTemplate[];
      }>('/api/public/bootstrap'),
  });

  const templates = data?.templates || [];
  const categories = data?.categories || [];
  const plans = data?.plans || [];
  const featuredTemplates = templates.slice(0, 6);
  const showcaseCategories = categories.slice(0, 6);
  const activePreviewTemplate = templates[previewIdx] || templates[0];

  return (
    <div className="bg-brand-cream">
      {/* 1. Hero Section — cream canvas, navy typography, gold heritage accents */}
      <section className="relative overflow-hidden border-b border-brand-hairline bg-brand-cream">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-brand-gold">
          <HeritagePattern
            variant="imigongo"
            opacity={0.1}
            className="absolute -right-16 -top-20 h-80 w-80 sm:h-[30rem] sm:w-[30rem]"
          />
          <HeritagePattern
            variant="agaseke"
            opacity={0.09}
            className="absolute -bottom-24 -left-20 h-72 w-72 sm:h-96 sm:w-96"
          />
        </div>
        <HeritageBand variant="agaseke" className="absolute inset-x-0 top-0 h-2 text-brand-gold" opacity={0.35} />
        <HeritageBand variant="textile" className="absolute inset-x-0 bottom-0 h-2 text-brand-navy" opacity={0.18} />

        <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:py-20">
          <div className="flex flex-col justify-center lg:col-span-6">
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="h-px w-8 bg-brand-gold" />
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-brand-gold-deep">
                {t.hero.eyebrow}
              </p>
            </div>

            <h1 className="type-hero mt-5 max-w-2xl text-brand-navy">
              {t.hero.headline}
            </h1>

            <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-brand-text/85 sm:text-lg">
              {t.hero.subheadline}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/register"
                className="inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-xl bg-brand-gold px-6 py-3 text-[15px] font-semibold text-brand-navy shadow-sm transition-colors hover:bg-brand-gold-deep hover:text-white"
              >
                <span>{t.hero.ctaPrimary}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/templates"
                className="inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-xl border border-brand-navy/25 bg-white/70 px-6 py-3 text-[15px] font-medium text-brand-navy transition-colors hover:border-brand-navy/50 hover:bg-white"
              >
                {t.hero.ctaSecondary}
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-brand-hairline pt-6 text-[13px] text-brand-muted">
              <span className="inline-flex items-center gap-2 font-semibold text-brand-navy">
                <HeritageMark className="h-4 w-4 text-brand-gold" />
                {t.brand.sloganRw}
              </span>
              <span aria-hidden="true">·</span>
              <span>10 Event Categories</span>
              <span aria-hidden="true">·</span>
              <span>QR Verification Ready</span>
            </div>
          </div>

          {/* Framed cultural photograph with a live invitation preview */}
          <div className="lg:col-span-6">
            <div className="relative mx-auto max-w-xl">
              <div className="overflow-hidden rounded-[26px] border-4 border-white bg-white shadow-[0_30px_70px_-40px_rgba(23,37,84,0.55)]">
                <div className="relative">
                  <img
                    src={heroCelebrationImg}
                    alt="Rwandan cultural celebration at golden hour"
                    referrerPolicy="no-referrer"
                    className="h-64 w-full object-cover sm:h-72 lg:h-80"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-brand-navy/85 via-brand-navy/30 to-transparent px-5 pb-5 pt-14">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-gold">
                      Kigali · Rwanda
                    </p>
                    <p className="mt-1 font-serif text-xl text-white">Celebrate with elegance</p>
                  </div>
                  <HeritageCorner position="top-left" className="left-3 top-3 text-white/70" />
                  <HeritageCorner position="bottom-right" className="-bottom-1 right-3 text-brand-gold/80" />
                </div>

                <div className="hidden px-4 pb-4 pt-3 lg:block">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-gold-deep">
                      Invitation Preview
                    </span>
                    <div className="flex items-center gap-1.5">
                      {templates.slice(0, 3).map((tpl, idx) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => setPreviewIdx(idx)}
                          className={`cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
                            previewIdx === idx
                              ? 'bg-brand-navy font-semibold text-white'
                              : 'text-brand-muted hover:bg-brand-ivory hover:text-brand-navy'
                          }`}
                        >
                          {tpl.name.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-2">
                    {activePreviewTemplate ? (
                      <TemplateArtwork template={activePreviewTemplate} guestName="Jean Bosco & Family" compact />
                    ) : (
                      <div className="flex h-56 items-center justify-center rounded-xl bg-brand-ivory text-sm text-brand-muted">
                        Loading invitation preview...
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <HeritageBand
                variant="textile"
                className="absolute -bottom-2 left-10 right-10 h-2 text-brand-gold"
                opacity={0.45}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Event Categories Showcase with Real Category Photography */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-20">
        <HeritageDivider className="mb-10 text-brand-gold-deep" />
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-brand-gold-deep">
              {t.nav.categories}
            </p>
            <h2 className="mt-2 type-section text-brand-navy">
              Tailored for Every Rwandan &amp; International Occasion
            </h2>
            <p className="mt-3 text-[16px] text-brand-muted leading-relaxed">
              From Gusaba no Gukwa and weddings to birthdays, graduations, religious ceremonies, cultural festivals, corporate events, conferences and memorial tributes.
            </p>
          </div>
          <Link
            to="/categories"
            className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-brand-navy hover:text-brand-gold-deep transition-colors whitespace-nowrap shrink-0"
          >
            <span>View All {categories.length || 10} Categories</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {showcaseCategories.map((cat) => {
            const imgSrc = resolveCategoryImage(cat.slug, cat.image_url);
            return (
              <Link
                key={cat.id}
                to={`/templates?category=${cat.slug}`}
                className="group bg-white rounded-xl border border-brand-hairline overflow-hidden hover:border-brand-gold transition-colors flex flex-col"
              >
                <div className="aspect-[16/10] bg-brand-beige overflow-hidden relative">
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={lang === 'rw' ? cat.name_rw : cat.name_en}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full bg-brand-navy flex items-center justify-center text-brand-gold">
                      <Sparkles className="w-8 h-8" />
                    </div>
                  )}
                  <CategoryMotif slug={cat.slug} className="bg-brand-ivory/75 text-brand-gold-deep" />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="type-card text-brand-navy group-hover:text-brand-gold-deep transition-colors">
                      {lang === 'rw' ? cat.name_rw : cat.name_en}
                    </h3>
                    <p className="mt-1.5 text-[14px] text-brand-muted line-clamp-2 leading-relaxed">
                      {lang === 'rw' ? cat.description_rw : cat.description_en}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-brand-hairline flex items-center justify-between text-[13px] font-medium text-brand-navy">
                    <span className="tabular-nums">{cat.subcategories?.length || 0} ceremony types</span>
                    <span className="inline-flex items-center gap-1 text-brand-gold-deep">
                      Explore <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 3. Featured Templates */}
      <section className="bg-brand-beige/70 border-y border-brand-hairline py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-[12px] font-semibold uppercase tracking-wider text-brand-gold-deep">
                Featured Designs
              </p>
              <h2 className="mt-2 type-section text-brand-navy">
                Crafted Digital Invitation Templates
              </h2>
            </div>
            <Link
              to="/templates"
              className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-brand-navy hover:text-brand-gold-deep transition-colors whitespace-nowrap shrink-0"
            >
              <span>Browse All {templates.length} Templates</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {featuredTemplates.map((tpl) => (
              <TemplateCard key={tpl.id} template={tpl} lang={lang} />
            ))}
          </div>
        </div>
      </section>

      {/* 4. How It Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-20">
        <HeritageDivider variant="agaseke" className="mb-10 text-brand-gold-deep" />
        <div className="max-w-2xl">
          <p className="text-[12px] font-semibold uppercase tracking-wider text-brand-gold-deep">
            {t.nav.howItWorks}
          </p>
          <h2 className="mt-2 type-section text-brand-navy">{t.howItWorks.title}</h2>
          <p className="mt-3 text-[16px] text-brand-muted leading-relaxed">{t.howItWorks.subtitle}</p>
        </div>

        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {t.howItWorks.steps.map((step) => (
            <div
              key={step.title}
              className="bg-white rounded-xl border border-brand-hairline border-t-2 border-t-brand-gold p-6"
            >
              <h3 className="type-card text-brand-navy">{step.title}</h3>
              <p className="mt-2.5 text-[14px] text-brand-muted leading-relaxed">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. 6 Core Platform Features */}
      <section className="bg-white border-y border-brand-hairline py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-brand-gold-deep">
              Platform Capabilities
            </p>
            <h2 className="mt-2 type-section text-brand-navy">{t.benefits.title}</h2>
            <p className="mt-3 text-[16px] text-brand-muted leading-relaxed">{t.benefits.subtitle}</p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {t.benefits.items.map((item, idx) => {
              const Icon = FEATURE_ICONS[idx % FEATURE_ICONS.length];
              return (
                <div
                  key={item.title}
                  className="bg-brand-ivory rounded-xl border border-brand-hairline p-6 flex flex-col gap-3"
                >
                  <div className="w-10 h-10 rounded-lg bg-brand-navy text-brand-gold flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="type-card text-brand-navy">{item.title}</h3>
                  <p className="text-[14px] text-brand-muted leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Pricing Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-20">
        <HeritageDivider variant="textile" className="mb-10 text-brand-gold-deep" />
        <div className="max-w-2xl">
          <p className="text-[12px] font-semibold uppercase tracking-wider text-brand-gold-deep">
            Transparent Plans · RWF
          </p>
          <h2 className="mt-2 type-section text-brand-navy">
            Flexible Plans for Every Size of Celebration
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {plans.map((plan) => {
            const isPopular = plan.code === 'PROFESSIONAL';
            return (
              <div
                key={plan.id}
                className={`rounded-xl border p-6 flex flex-col justify-between bg-white ${
                  isPopular ? 'border-brand-gold ring-1 ring-brand-gold/40' : 'border-brand-hairline'
                }`}
              >
                <div>
                  <h3 className="type-card text-brand-navy">
                    {lang === 'rw' ? plan.name_rw : plan.name_en}
                  </h3>
                  <p className="mt-1.5 text-[13px] text-brand-muted min-h-[2.5rem]">
                    {lang === 'rw' ? plan.description_rw : plan.description_en}
                  </p>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-brand-navy font-mono tabular-nums">
                      {plan.price_rwf === 0 ? 'Free' : `${plan.price_rwf.toLocaleString()} RWF`}
                    </span>
                    {plan.price_rwf > 0 && (
                      <span className="text-[13px] text-brand-muted">/ {plan.duration_days}d</span>
                    )}
                  </div>
                  <ul className="mt-5 space-y-2 text-[13px] text-brand-text">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-[#124B3A] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Link
                  to="/register"
                  className={`mt-6 inline-flex items-center justify-center min-h-[42px] px-4 py-2 rounded-lg text-[14px] font-semibold transition-colors ${
                    isPopular
                      ? 'bg-brand-navy text-white hover:bg-brand-navy-deep'
                      : 'border border-brand-hairline text-brand-navy hover:bg-brand-ivory'
                  }`}
                >
                  Choose {lang === 'rw' ? plan.name_rw : plan.name_en}
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* 7. FAQ Section */}
      <section className="bg-white border-t border-brand-hairline py-16 lg:py-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <HeritageDivider className="mb-8 text-brand-gold-deep" />
          <h2 className="type-section text-brand-navy text-center">Frequently Asked Questions</h2>
          <div className="mt-8 divide-y divide-brand-hairline border border-brand-hairline rounded-xl bg-brand-ivory">
            {HOME_FAQS.map((faq, idx) => (
              <div key={faq.q} className="p-5">
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  aria-expanded={openFaq === idx}
                  className="w-full flex items-center justify-between gap-4 text-left font-semibold text-[15px] text-brand-navy cursor-pointer"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
                {openFaq === idx && (
                  <p className="mt-2.5 text-[14px] text-brand-muted leading-relaxed">{faq.a}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
