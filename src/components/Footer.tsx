import React from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from './BrandLogo';
import { HeritageBand } from './heritage/HeritageMotifs';
import { LanguageSwitcher } from './LanguageSwitcher';
import { useLanguage } from '../contexts/LanguageContext';

export function Footer() {
  const { t } = useLanguage();

  return (
    <footer className="relative bg-brand-navy text-white">
      <HeritageBand
        variant="agaseke"
        className="absolute inset-x-0 top-0 h-3 text-brand-gold"
        opacity={0.45}
      />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-14 grid grid-cols-1 md:grid-cols-4 gap-10">
        <div className="md:col-span-1 space-y-3">
          <BrandLogo variant="light" />
          <p className="text-[13px] font-semibold text-brand-gold tracking-wide">
            {t.brand.slogan} · {t.brand.sloganRw}
          </p>
          <p className="text-[14px] text-slate-200 leading-relaxed">{t.brand.mission}</p>
          <div className="pt-2">
            <LanguageSwitcher tone="dark" />
          </div>
        </div>

        <div>
          <h4 className="text-[14px] font-semibold text-brand-gold uppercase tracking-wider mb-3">
            Platform
          </h4>
          <ul className="space-y-2.5 text-[14px] text-slate-200">
            <li>
              <Link to="/templates" className="hover:text-brand-gold transition-colors">
                {t.nav.templates}
              </Link>
            </li>
            <li>
              <Link to="/categories" className="hover:text-brand-gold transition-colors">
                {t.nav.categories}
              </Link>
            </li>
            <li>
              <Link to="/how-it-works" className="hover:text-brand-gold transition-colors">
                {t.nav.howItWorks}
              </Link>
            </li>
            <li>
              <Link to="/pricing" className="hover:text-brand-gold transition-colors">
                {t.nav.pricing}
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-[14px] font-semibold text-brand-gold uppercase tracking-wider mb-3">
            Company
          </h4>
          <ul className="space-y-2.5 text-[14px] text-slate-200">
            <li>
              <Link to="/about" className="hover:text-brand-gold transition-colors">
                {t.nav.about}
              </Link>
            </li>
            <li>
              <Link to="/faq" className="hover:text-brand-gold transition-colors">
                {t.nav.faq}
              </Link>
            </li>
            <li>
              <Link to="/contact" className="hover:text-brand-gold transition-colors">
                {t.nav.contact}
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-[14px] font-semibold text-brand-gold uppercase tracking-wider mb-3">
            Account & Legal
          </h4>
          <ul className="space-y-2.5 text-[14px] text-slate-200">
            <li>
              <Link to="/login" className="hover:text-brand-gold transition-colors">
                {t.nav.login}
              </Link>
            </li>
            <li>
              <Link to="/register" className="hover:text-brand-gold transition-colors">
                {t.nav.register}
              </Link>
            </li>
            <li>
              <Link to="/privacy" className="hover:text-brand-gold transition-colors">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link to="/terms" className="hover:text-brand-gold transition-colors">
                Terms &amp; Conditions
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 text-[13px] text-slate-300 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>© {new Date().getFullYear()} UBUTUMIRE PLUS · Kigali, Rwanda</span>
          <span className="text-brand-gold">Create. Invite. Celebrate. · Tegura. Tumira. Twishimane.</span>
        </div>
      </div>
      <HeritageBand
        variant="textile"
        className="absolute inset-x-0 bottom-0 h-1.5 text-brand-gold"
        opacity={0.3}
      />
    </footer>
  );
}
