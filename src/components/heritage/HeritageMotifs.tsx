import React, { useId } from 'react';

/**
 * Original geometric motifs inspired by Rwandan imigongo painting, agaseke
 * basket weaving and traditional textile banding. They are decorative,
 * intentionally subtle, and inherit color via `currentColor` so every motif
 * can be themed with the heritage palette or a guest's invitation accent.
 */

export type HeritageMotifVariant = 'imigongo' | 'agaseke' | 'textile';

export interface HeritagePatternProps {
  variant?: HeritageMotifVariant;
  className?: string;
  opacity?: number;
  tileSize?: number;
}

function MotifTile({ variant }: { variant: HeritageMotifVariant }) {
  if (variant === 'agaseke') {
    // Interlaced diagonal strips echo the tight weave of an agaseke basket.
    return (
      <>
        <path d="M0 0 20 20M20 0 0 20" stroke="currentColor" strokeWidth="0.9" opacity="0.55" />
        <path d="M10 0 20 10 10 20 0 10Z" fill="none" stroke="currentColor" strokeWidth="0.9" />
        <path d="M10 5 15 10 10 15 5 10Z" fill="currentColor" fillOpacity="0.16" />
      </>
    );
  }

  if (variant === 'textile') {
    // Parallel bands and stepped ticks, without borrowing symbols from other traditions.
    return (
      <>
        <path d="M0 2H24M0 10H24" stroke="currentColor" strokeWidth="0.9" opacity="0.7" />
        <path d="M0 6H24" stroke="currentColor" strokeWidth="0.5" opacity="0.4" />
        <path d="M3 2V10M9 2V10M15 2V10M21 2V10" stroke="currentColor" strokeWidth="0.7" opacity="0.45" />
        <path d="m0 12 6-4 6 4 6-4 6 4" fill="none" stroke="currentColor" strokeWidth="0.7" opacity="0.55" />
      </>
    );
  }

  // Nested stepped diamonds: an abstract nod to imigongo geometry.
  return (
    <>
      <path d="M12 1 23 12 12 23 1 12Z" fill="none" stroke="currentColor" strokeWidth="1" />
      <path d="M12 5.5 18.5 12 12 18.5 5.5 12Z" fill="none" stroke="currentColor" strokeWidth="0.8" opacity="0.75" />
      <path d="M12 9 15 12 12 15 9 12Z" fill="currentColor" fillOpacity="0.2" />
      <path d="M0 12h3M21 12h3" stroke="currentColor" strokeWidth="0.8" opacity="0.6" />
    </>
  );
}

/** A repeatable, subtle pattern fill. Colors come from the parent's text color. */
export function HeritagePattern({
  variant = 'imigongo',
  className = '',
  opacity = 0.18,
  tileSize,
}: HeritagePatternProps) {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const patternId = `heritage-${variant}-${rawId}`;
  const tile = tileSize ?? (variant === 'agaseke' ? 20 : variant === 'textile' ? 24 : 24);

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className={`pointer-events-none ${className}`}
      style={{ opacity }}
      width="100%"
      height="100%"
    >
      <defs>
        <pattern id={patternId} width={tile} height={tile} patternUnits="userSpaceOnUse">
          <MotifTile variant={variant} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
    </svg>
  );
}

/** A thin woven / painted band for section separators, footer edges and invitations. */
export function HeritageBand({
  variant = 'agaseke',
  className = '',
  opacity = 0.28,
}: HeritagePatternProps) {
  return (
    <div aria-hidden="true" className={`relative overflow-hidden ${className}`}>
      <HeritagePattern variant={variant} opacity={opacity} className="absolute inset-0 h-full w-full" />
    </div>
  );
}

/** A single heritage mark used between content blocks. */
export function HeritageMark({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className={className} fill="none">
      <path d="M12 1 23 12 12 23 1 12Z" stroke="currentColor" strokeWidth="1" />
      <path d="M12 5.5 18.5 12 12 18.5 5.5 12Z" stroke="currentColor" strokeWidth="0.8" />
      <path d="M12 9 15 12 12 15 9 12Z" fill="currentColor" fillOpacity="0.28" />
    </svg>
  );
}

/** Centered hairline divider with a small heritage mark. */
export function HeritageDivider({
  variant = 'imigongo',
  className = '',
}: {
  variant?: HeritageMotifVariant;
  className?: string;
}) {
  return (
    <div aria-hidden="true" className={`flex w-full items-center gap-3 ${className}`}>
      <span className="h-px flex-1 bg-current opacity-20" />
      <HeritageMark className="h-5 w-5 shrink-0 opacity-50" />
      {variant === 'textile' && <HeritageMark className="hidden h-5 w-5 shrink-0 opacity-50 sm:block" />}
      {variant === 'agaseke' && <HeritageMark className="hidden h-5 w-5 shrink-0 opacity-50 sm:block" />}
      <span className="h-px flex-1 bg-current opacity-20" />
    </div>
  );
}

export type HeritageCornerPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

/** Corner ornament for hero artwork, section frames and invitation covers. */
export function HeritageCorner({
  position = 'top-left',
  className = '',
}: {
  position?: HeritageCornerPosition;
  className?: string;
}) {
  const rotation = {
    'top-left': '',
    'top-right': 'rotate-90',
    'bottom-right': 'rotate-180',
    'bottom-left': '-rotate-90',
  }[position];

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 64 64"
      fill="none"
      className={`pointer-events-none absolute h-14 w-14 sm:h-20 sm:w-20 ${rotation} ${className}`}
    >
      <path d="M0 0H64M0 0V64" stroke="currentColor" strokeWidth="1.2" opacity="0.7" />
      <path d="M7 7H47M7 7V47" stroke="currentColor" strokeWidth="0.9" opacity="0.55" />
      <path d="M14 14H38M14 14V38" stroke="currentColor" strokeWidth="0.7" opacity="0.4" />
      <path d="M21 21h11M21 21v11" stroke="currentColor" strokeWidth="0.6" opacity="0.3" />
      <path d="M32 0 40 8 32 16 24 8Z" fill="currentColor" fillOpacity="0.15" />
    </svg>
  );
}

const CATEGORY_MOTIF: Record<string, HeritageMotifVariant> = {
  'weddings-marriage-ceremonies': 'agaseke',
  'cultural-traditional-events': 'imigongo',
  'personal-celebrations': 'textile',
  'religious-spiritual-events': 'textile',
  'education-academic-events': 'imigongo',
  'business-professional-events': 'textile',
  'sports-entertainment': 'agaseke',
  'community-charity-events': 'agaseke',
  'special-other-events': 'imigongo',
};

export function resolveCategoryMotif(slug: string): HeritageMotifVariant {
  return CATEGORY_MOTIF[slug] || 'imigongo';
}

/** Small category-card corner accent; global geometric motifs, not cultural symbols. */
export function CategoryMotif({
  slug,
  className = '',
}: {
  slug: string;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute right-0 top-0 h-12 w-16 overflow-hidden rounded-bl-lg ${className}`}
    >
      <HeritagePattern
        variant={resolveCategoryMotif(slug)}
        opacity={0.55}
        className="h-full w-full"
      />
    </div>
  );
}
