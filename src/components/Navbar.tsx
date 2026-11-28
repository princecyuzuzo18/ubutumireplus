import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { HeritageBand } from './heritage/HeritageMotifs';
import { LanguageSwitcher } from './LanguageSwitcher';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useAuth();
  const { t } = useLanguage();
  const location = useLocation();

  const isAdmin = user?.roles?.includes('super_admin');
  const dashboardPath = isAdmin ? '/admin' : '/dashboard';

  const navLinks = [
    { to: '/', label: t.nav.home },
    { to: '/templates', label: t.nav.templates },
    { to: '/categories', label: t.nav.categories },
    { to: '/services', label: t.advanced.marketplace },
    { to: '/how-it-works', label: t.nav.howItWorks },
    { to: '/about', label: t.nav.about },
  ];

  const isCurrent = (to: string) => {
    if (to === '/') return location.pathname === '/';
    return location.pathname.startsWith(to);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-brand-hairline bg-white/95 backdrop-blur-sm">
      <HeritageBand
        variant="textile"
        className="absolute inset-x-0 bottom-0 h-1 text-brand-gold"
        opacity={0.35}
      />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link
          to="/"
          className="whitespace-nowrap shrink-0 rounded focus-visible:outline-none"
          aria-label="UBUTUMIRE PLUS Home"
        >
          <BrandLogo />
        </Link>

        {/* Primary Desktop Links */}
        <nav
          className="hidden lg:flex items-center gap-6 text-[15px] font-medium text-brand-text"
          aria-label="Primary navigation"
        >
          {navLinks.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`hover:text-brand-navy transition-colors whitespace-nowrap shrink-0 py-1 ${
                isCurrent(item.to)
                  ? 'text-brand-navy font-semibold underline underline-offset-8 decoration-2 decoration-brand-gold'
                  : 'text-brand-muted'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Actions + Language Switcher */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <div className="hidden sm:block">
            <LanguageSwitcher compact />
          </div>

          {!user && (
            <Link
              to="/login"
              className="hidden sm:inline-flex items-center px-3 py-2 text-[15px] font-medium text-brand-navy hover:text-brand-gold-deep transition-colors whitespace-nowrap"
            >
              {t.nav.login}
            </Link>
          )}

          <Link
            to={user ? dashboardPath : '/register'}
            className="hidden sm:inline-flex items-center justify-center min-h-[40px] px-4 py-2 text-[14px] font-semibold rounded-lg bg-brand-navy text-white hover:bg-brand-navy-deep transition-colors whitespace-nowrap"
          >
            {user ? (isAdmin ? t.nav.adminPanel : t.nav.dashboard) : t.nav.register}
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-brand-navy hover:bg-brand-cream"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile & Tablet Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-brand-hairline bg-white px-4 py-4 space-y-1 shadow-lg max-h-[calc(100dvh-4rem)] overflow-y-auto">
          {[
            ...navLinks,
            { to: '/pricing', label: t.nav.pricing },
            { to: '/faq', label: t.nav.faq },
            { to: '/contact', label: t.nav.contact },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={`block px-3 py-2.5 rounded-lg text-[14px] font-medium transition-colors ${
                isCurrent(item.to)
                  ? 'bg-brand-cream text-brand-navy font-semibold border-l-2 border-brand-gold'
                  : 'text-brand-text hover:bg-brand-cream'
              }`}
            >
              {item.label}
            </Link>
          ))}

          <div className="pt-3 mt-2 border-t border-brand-hairline flex flex-wrap items-center justify-between gap-3 px-1">
            <LanguageSwitcher />
            <div className="flex items-center gap-2">
              {user ? (
                <Link
                  to={dashboardPath}
                  onClick={() => setMobileOpen(false)}
                  className="min-h-[40px] inline-flex items-center px-4 py-2 text-[14px] font-semibold rounded-lg bg-brand-navy text-white"
                >
                  {isAdmin ? t.nav.adminPanel : t.nav.dashboard}
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="min-h-[40px] inline-flex items-center px-3.5 py-2 text-[14px] font-medium rounded-lg border border-brand-hairline text-brand-navy"
                  >
                    {t.nav.login}
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="min-h-[40px] inline-flex items-center px-4 py-2 text-[14px] font-semibold rounded-lg bg-brand-navy text-white"
                  >
                    {t.nav.register}
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
