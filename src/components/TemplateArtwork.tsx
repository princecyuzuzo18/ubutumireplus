import React from 'react';
import { Calendar, MapPin, Clock } from 'lucide-react';
import { HeritageBand } from './heritage/HeritageMotifs';
import type { InvitationTemplate, TemplateLayoutConfig } from '../types';

interface TemplateArtworkProps {
  template: InvitationTemplate;
  guestName?: string;
  eventTitle?: string;
  eventDate?: string;
  eventTime?: string;
  venueName?: string;
  compact?: boolean;
  customConfig?: TemplateLayoutConfig | null;
}

export function TemplateArtwork({
  template,
  guestName,
  eventTitle,
  eventDate = 'Saturday, 18 July 2026',
  eventTime = '14:00 CAT',
  venueName = 'Kigali Convention Centre',
  compact = false,
  customConfig,
}: TemplateArtworkProps) {
  const cfg = customConfig || template.layout_config;
  const motif = cfg?.motif || 'royal_seal';
  const bg = cfg?.backgroundColor || template.background_color;
  const primary = cfg?.primaryColor || template.primary_color;
  const secondary = cfg?.secondaryColor || template.secondary_color;
  const textColor = template.text_color;
  const isDark =
    bg === '#0F172A' ||
    bg === '#172554' ||
    bg === '#111111' ||
    bg === '#18181B' ||
    bg === '#124B3A' ||
    bg === '#853F2B';

  const headline = eventTitle || cfg?.defaultHeadline || template.name;
  const kicker = cfg?.headerKicker || 'SPECIAL INVITATION';
  const body = cfg?.defaultBody || template.description_en;

  const isWeddingScript =
    template.font_heading === 'Great Vibes' ||
    cfg?.decorativeScript === true ||
    template.category_slug?.includes('wedding');

  return (
    <div
      className={`relative overflow-hidden rounded-xl border ${
        isDark ? 'border-[#D4AF37]/40' : 'border-[#E5E7EB]'
      } select-none flex flex-col justify-between`}
      style={{
        backgroundColor: bg,
        color: isDark ? '#FAF8F2' : textColor,
        minHeight: compact ? '270px' : '420px',
        padding: compact ? '1.25rem' : '2.25rem',
      }}
    >
      {motif === 'imigongo' && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-25" preserveAspectRatio="none">
          <defs>
            <pattern id={`imigongo-${template.id}`} width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M0 16 L16 0 L32 16 L16 32 Z" fill="none" stroke="#D4AF37" strokeWidth="1.2" />
              <path d="M8 16 L16 8 L24 16 L16 24 Z" fill="none" stroke="#D4AF37" strokeWidth="0.8" />
            </pattern>
          </defs>
          <rect x="8" y="8" width="calc(100% - 16px)" height="calc(100% - 16px)" fill="none" stroke="#D4AF37" strokeWidth="1.5" />
          <rect x="0" y="0" width="100%" height="18" fill={`url(#imigongo-${template.id})`} />
          <rect x="0" y="calc(100% - 18px)" width="100%" height="18" fill={`url(#imigongo-${template.id})`} />
        </svg>
      )}

      {(motif === 'royal_seal' || motif === 'confetti_celebration') && (
        <div
          className="absolute inset-3 pointer-events-none rounded-lg border"
          style={{ borderColor: `${secondary}66` }}
        >
          <div className="absolute inset-1.5 rounded border" style={{ borderColor: `${secondary}33` }} />
        </div>
      )}

      {(motif === 'botanical_arch' || motif === 'sanctuary_cross') && (
        <div
          className="absolute inset-3 pointer-events-none rounded-t-full rounded-b-lg border"
          style={{ borderColor: `${secondary}70` }}
        />
      )}

      {motif === 'obsidian_gold' && (
        <div className="absolute inset-4 pointer-events-none border border-[#D4AF37]/50">
          <div className="w-3 h-3 border-t-2 border-l-2 border-[#D4AF37] -mt-0.5 -ml-0.5" />
          <div className="w-3 h-3 border-b-2 border-r-2 border-[#D4AF37] absolute -bottom-0.5 -right-0.5" />
        </div>
      )}

      {motif === 'executive_grid' && (
        <div
          className="absolute left-0 top-0 bottom-0 w-1.5 pointer-events-none"
          style={{ backgroundColor: secondary }}
        />
      )}

      {motif === 'playful_blocks' && (
        <div className="absolute top-0 left-0 right-0 h-2.5 flex pointer-events-none">
          <span className="flex-1 bg-amber-400" />
          <span className="flex-1 bg-sky-600" />
          <span className="flex-1 bg-[#124B3A]" />
          <span className="flex-1 bg-[#A85D70]" />
        </div>
      )}

      {motif === 'minimal_editorial' && (
        <div className="absolute top-4 right-4 w-8 h-8 border-t border-r border-slate-300 pointer-events-none" />
      )}

      {/* Subtle imigongo / agaseke edge decoration on heritage-leaning designs. */}
      {(motif === 'imigongo' || motif === 'royal_seal' || motif === 'obsidian_gold' || motif === 'academic_crest') && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 bottom-0" style={{ color: secondary }}>
          <HeritageBand
            variant={motif === 'imigongo' ? 'imigongo' : 'agaseke'}
            opacity={isDark ? 0.5 : 0.32}
            className="absolute inset-x-0 top-0 h-3 w-full"
          />
          <HeritageBand
            variant={motif === 'imigongo' ? 'imigongo' : 'agaseke'}
            opacity={isDark ? 0.5 : 0.32}
            className="absolute inset-x-0 bottom-0 h-3 w-full"
          />
        </div>
      )}

      <div className={`relative z-10 ${cfg?.alignment === 'left' ? 'text-left' : 'text-center'}`}>
        {motif === 'academic_crest' && (
          <div className="mx-auto mb-2 w-8 h-8 rounded-full border border-[#D4AF37] flex items-center justify-center text-xs font-serif font-bold text-[#D4AF37]">
            26
          </div>
        )}
        {motif === 'royal_seal' && (
          <div className="mx-auto mb-2 w-7 h-7 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/60 flex items-center justify-center text-[10px] font-serif font-semibold text-[#D4AF37]">
            U+
          </div>
        )}
        <p
          className="text-[10px] tracking-[0.18em] font-semibold uppercase"
          style={{ color: isDark ? '#D4AF37' : primary }}
        >
          {kicker}
        </p>

        {guestName && (
          <p className="mt-2 text-xs font-medium opacity-90">
            Dear{' '}
            <span className={isWeddingScript ? 'font-script text-xl align-middle ml-1 text-[#D4AF37]' : 'font-semibold'}>
              {guestName}
            </span>
            ,
          </p>
        )}

        <h4
          className={`mt-2 leading-tight ${
            isWeddingScript && !compact ? 'text-4xl sm:text-5xl font-script' : compact ? 'text-2xl' : 'text-3xl sm:text-4xl'
          }`}
          style={{
            fontFamily:
              isWeddingScript && !compact
                ? 'var(--font-script)'
                : template.font_heading === 'Inter' || template.font_heading === 'Plus Jakarta Sans'
                  ? 'var(--font-sans)'
                  : 'var(--font-serif)',
            fontWeight: isWeddingScript && !compact ? 400 : 600,
            color: isDark ? '#FFFFFF' : primary,
          }}
        >
          {headline}
        </h4>

        <div
          className={`my-3 h-px ${cfg?.alignment === 'left' ? 'w-12' : 'w-16 mx-auto'}`}
          style={{ backgroundColor: secondary }}
        />

        <p
          className={`text-xs sm:text-sm leading-relaxed ${compact ? 'line-clamp-2' : 'max-w-md mx-auto'} ${
            isDark ? 'text-slate-200' : 'text-[#6B7280]'
          }`}
        >
          {body}
        </p>
      </div>

      <div
        className={`relative z-10 mt-5 pt-3 border-t text-xs space-y-1.5 ${
          isDark ? 'border-white/15 text-slate-200' : 'border-[#E5E7EB] text-[#1F2937]'
        } ${cfg?.alignment === 'left' ? 'text-left' : 'text-center'}`}
      >
        <div
          className={`flex items-center gap-3 flex-wrap ${
            cfg?.alignment === 'left' ? 'justify-start' : 'justify-center'
          }`}
        >
          <span className="inline-flex items-center gap-1 font-medium tabular-nums">
            <Calendar className="w-3.5 h-3.5" style={{ color: secondary }} />
            {eventDate}
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Clock className="w-3.5 h-3.5" style={{ color: secondary }} />
            {eventTime}
          </span>
        </div>
        <div
          className={`flex items-center gap-1 ${
            cfg?.alignment === 'left' ? 'justify-start' : 'justify-center'
          }`}
        >
          <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: secondary }} />
          <span className="truncate">{venueName}</span>
        </div>
      </div>
    </div>
  );
}
