import React from 'react';
import { Menu } from 'lucide-react';
import { LanguageSwitcher } from './LanguageSwitcher';

interface DashboardHeaderProps {
  onOpenMenu: () => void;
  title: React.ReactNode;
  badgeText?: string;
  rightAction?: React.ReactNode;
}

export function DashboardHeader({ onOpenMenu, title, badgeText, rightAction }: DashboardHeaderProps) {
  return (
    <header className="h-16 bg-white border-b border-[#E5E7EB] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMenu}
          className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-[#172554] hover:bg-[#FAF8F2]"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="text-[14px] font-medium text-[#1F2937] truncate">{title}</div>
          {badgeText && (
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-[#FAF8F2] border border-[#D4AF37]/50 text-[11px] font-semibold text-[#172554] whitespace-nowrap">
              {badgeText}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <LanguageSwitcher compact />
        {rightAction}
      </div>
    </header>
  );
}
