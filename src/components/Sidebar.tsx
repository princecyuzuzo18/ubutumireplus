import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogOut, X, type LucideIcon } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

export interface SidebarNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  navItems: SidebarNavItem[];
  workspaceTitle: string;
  workspaceSubtitle: string;
  workspaceIcon?: React.ReactNode;
  footerLink?: { to: string; label: string; icon: React.ReactNode };
  logoutLabel: string;
  onLogout: () => void;
  homeHref?: string;
}

export function Sidebar({
  open,
  onClose,
  navItems,
  workspaceTitle,
  workspaceSubtitle,
  workspaceIcon,
  footerLink,
  logoutLabel,
  onLogout,
  homeHref = '/',
}: SidebarProps) {
  const location = useLocation();

  const isActive = (to: string, exact?: boolean) => {
    if (exact) return location.pathname === to;
    return location.pathname.startsWith(to);
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-[#172554] text-slate-200 flex flex-col transition-transform duration-200 border-r border-white/10 ${
          open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
          <Link to={homeHref} onClick={onClose}>
            <BrandLogo variant="light" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-3.5 border-b border-white/10 text-xs flex items-center gap-2.5 bg-white/[0.03]">
          {workspaceIcon}
          <div className="min-w-0">
            <div className="text-[#D4AF37] text-[11px] uppercase tracking-wider font-semibold">
              {workspaceSubtitle}
            </div>
            <div className="font-semibold text-white truncate mt-0.5 text-[13px]">{workspaceTitle}</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1" aria-label="Workspace navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.to, item.exact);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={onClose}
                className={`relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white/12 text-white font-semibold'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                {active && (
                  <span
                    className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-[#D4AF37]"
                    aria-hidden="true"
                  />
                )}
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#D4AF37]' : 'text-slate-300'}`} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-1.5">
          {footerLink && (
            <Link
              to={footerLink.to}
              onClick={onClose}
              className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[13px] font-semibold text-[#D4AF37] hover:bg-[#D4AF37]/25 transition-colors"
            >
              {footerLink.icon}
              <span className="truncate">{footerLink.label}</span>
            </Link>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{logoutLabel}</span>
          </button>
        </div>
      </aside>
    </>
  );
}
