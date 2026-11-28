/**
 * Original SVG preview generator for marketplace template cards.
 *
 * Previews are generated from the same design configuration the editor uses,
 * so every template has a real, distinct image without relying on licensed
 * third-party invitation artwork.
 */

interface SvgVisual {
  variant?: string;
  frame?: string;
  ornament?: string;
  divider?: string;
  pattern?: string;
  header?: string;
  footer?: string;
  badgeText?: string;
  scriptHeadline?: boolean;
}

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function isDark(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 < 128;
}

function ornamentSvg(ornament: string, x: number, y: number, color: string): string {
  const common = `fill="none" stroke="${esc(color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;
  switch (ornament) {
    case 'agaseke':
      return `<g transform="translate(${x},${y})" ${common}><path d="M-18 0 L0 -18 L18 0 L0 18 Z"/><path d="M-10 0 L0 -10 L10 0 L0 10 Z"/><path d="M-18 0 H18 M0 -18 V18"/></g>`;
    case 'imigongo':
      return `<g transform="translate(${x},${y})" ${common}><path d="M-20 0 L-8 -12 L4 0 L16 -12 L24 -4"/><path d="M-20 10 L-8 -2 L4 10 L16 -2 L24 6"/></g>`;
    case 'crescent':
      return `<path transform="translate(${x},${y})" d="M8 -16 A16 16 0 1 0 8 16 A13 13 0 1 1 8 -16 Z" ${common}/>`;
    case 'cross':
      return `<g transform="translate(${x},${y})" ${common}><path d="M0 -18 V16 M-10 -6 H10"/></g>`;
    case 'laurel':
      return `<g transform="translate(${x},${y})" ${common}><path d="M-14 14 Q-22 0 -10 -14 M14 14 Q22 0 10 -14"/><path d="M-14 6 q-8 -4 -6 -10 M-12 -4 q-5 -5 -2 -10 M14 6 q8 -4 6 -10 M12 -4 q5 -5 2 -10"/></g>`;
    case 'crown':
      return `<path transform="translate(${x},${y})" d="M-18 8 L-20 -12 L-8 -2 L0 -16 L8 -2 L20 -12 L18 8 Z" ${common}/>`;
    case 'diamond':
      return `<g transform="translate(${x},${y})" ${common}><path d="M0 -18 L18 0 L0 18 L-18 0 Z"/><path d="M0 -10 L10 0 L0 10 L-10 0 Z"/></g>`;
    case 'star':
      return `<path transform="translate(${x},${y})" d="M0 -18 L4 -6 L17 -6 L7 2 L11 15 L0 8 L-11 15 L-7 2 L-17 -6 L-4 -6 Z" ${common}/>`;
    case 'heart':
      return `<path transform="translate(${x},${y})" d="M0 14 C-20 2 -14 -16 -4 -12 C0 -10 0 -6 0 -6 C0 -6 0 -10 4 -12 C14 -16 20 2 0 14 Z" ${common}/>`;
    case 'baby':
      return `<g transform="translate(${x},${y})" ${common}><circle cx="0" cy="-6" r="8"/><path d="M-8 8 q8 8 16 0 M-3 -7 h.1 M3 -7 h.1"/></g>`;
    case 'cap':
      return `<g transform="translate(${x},${y})" ${common}><path d="M-20 -2 L0 -12 L20 -2 L0 8 Z"/><path d="M12 2 v8 q-12 6 -24 0 V2"/></g>`;
    case 'note':
      return `<g transform="translate(${x},${y})" ${common}><circle cx="-7" cy="10" r="5"/><circle cx="11" cy="6" r="5"/><path d="M-2 10 V-14 L16 -18 V6"/></g>`;
    case 'tree':
      return `<g transform="translate(${x},${y})" ${common}><path d="M0 16 V-4 M0 0 L-12 -12 M0 2 L12 -10 M0 -4 L-6 -16 M0 -4 L6 -16"/></g>`;
    case 'gift':
      return `<g transform="translate(${x},${y})" ${common}><rect x="-16" y="-4" width="32" height="22" rx="2"/><path d="M-18 -4 h36 M0 -4 V18 M0 -4 q-12 -2 -10 -12 q6 -4 10 12 M0 -4 q12 -2 10 -12 q-6 -4 -10 12"/></g>`;
    case 'dove':
      return `<g transform="translate(${x},${y})" ${common}><path d="M-18 4 q12 -16 26 -14 q4 -10 12 -10 q-4 8 -2 14 q-8 12 -22 10 L-18 18 v-14 Z"/><circle cx="11" cy="-10" r="1.5"/></g>`;
    case 'floral':
      return `<g transform="translate(${x},${y})" ${common}><circle cx="0" cy="0" r="4"/><ellipse cx="0" cy="-12" rx="6" ry="9"/><ellipse cx="0" cy="12" rx="6" ry="9"/><ellipse cx="-12" cy="0" rx="9" ry="6"/><ellipse cx="12" cy="0" rx="9" ry="6"/></g>`;
    case 'seal':
      return `<g transform="translate(${x},${y})" ${common}><circle r="16"/><circle r="11"/><path d="M-6 0 L-2 6 L8 -6"/></g>`;
    case 'candle':
      return `<g transform="translate(${x},${y})" ${common}><path d="M-8 8 h16 v14 h-16 Z M0 8 q-5 -6 0 -12 q5 6 0 12"/></g>`;
    default:
      return '';
  }
}

function patternSvg(pattern: string, color: string): string {
  const opacity = 0.16;
  switch (pattern) {
    case 'imigongo':
      return `<pattern id="p" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M0 24 L24 0 L48 24 L24 48 Z" fill="none" stroke="${esc(color)}" stroke-width="1.5" opacity="${opacity}"/></pattern>`;
    case 'agaseke':
      return `<pattern id="p" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M0 18 H36 M18 0 V36 M0 0 L36 36 M36 0 L0 36" fill="none" stroke="${esc(color)}" stroke-width="1" opacity="${opacity}"/></pattern>`;
    case 'dots':
      return `<pattern id="p" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="1.6" fill="${esc(color)}" opacity="${opacity}"/></pattern>`;
    case 'stripes':
      return `<pattern id="p" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M0 18 L18 0" stroke="${esc(color)}" stroke-width="2" opacity="${opacity}"/></pattern>`;
    case 'botanical':
      return `<pattern id="p" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M30 60 Q14 36 30 8 Q46 36 30 60 M30 40 q-12 -4 -12 -14 M30 28 q12 -4 12 -14" fill="none" stroke="${esc(color)}" stroke-width="1.2" opacity="${opacity}"/></pattern>`;
    case 'confetti':
      return `<pattern id="p" width="50" height="50" patternUnits="userSpaceOnUse"><circle cx="8" cy="10" r="2" fill="${esc(color)}" opacity="${opacity}"/><rect x="28" y="24" width="5" height="5" fill="${esc(color)}" opacity="${opacity}" transform="rotate(25 30 26)"/><circle cx="44" cy="42" r="2.5" fill="${esc(color)}" opacity="${opacity}"/></pattern>`;
    default:
      return `<pattern id="p" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="none"/></pattern>`;
  }
}

function frameSvg(frame: string, color: string): string {
  switch (frame) {
    case 'double':
      return `<rect x="20" y="20" width="560" height="800" rx="4" fill="none" stroke="${esc(color)}" stroke-width="2"/><rect x="28" y="28" width="544" height="784" rx="3" fill="none" stroke="${esc(color)}" stroke-width="1" opacity="0.5"/>`;
    case 'hairline':
      return `<rect x="32" y="32" width="536" height="776" fill="none" stroke="${esc(color)}" stroke-width="1" opacity="0.6"/>`;
    case 'imigongo':
    case 'agaseke':
      return `<rect x="14" y="14" width="572" height="812" fill="none" stroke="${esc(color)}" stroke-width="4"/><rect x="24" y="24" width="552" height="792" fill="none" stroke="${esc(color)}" stroke-width="1" opacity="0.7"/>`;
    case 'arch':
      return `<path d="M40 780 V250 Q300 20 560 250 V780" fill="none" stroke="${esc(color)}" stroke-width="2"/>`;
    case 'dark-corner':
      return `<path d="M26 90 V26 H90 M510 26 H574 V90 M26 750 V814 H90 M510 814 H574 V750" fill="none" stroke="${esc(color)}" stroke-width="3"/>`;
    case 'rounded':
      return `<rect x="22" y="22" width="556" height="796" rx="38" fill="none" stroke="${esc(color)}" stroke-width="2" stroke-dasharray="10 6"/>`;
    case 'split':
      return `<rect x="28" y="28" width="10" height="784" fill="${esc(color)}"/><path d="M60 200 H540" stroke="${esc(color)}" stroke-width="1" opacity="0.5"/>`;
    case 'grid':
      return `<path d="M40 180 H560 M40 620 H560 M40 28 V812 M560 28 V812" stroke="${esc(color)}" stroke-width="1" opacity="0.35"/>`;
    case 'ornate':
      return `<rect x="18" y="18" width="564" height="804" rx="60" fill="none" stroke="${esc(color)}" stroke-width="2"/><rect x="30" y="30" width="540" height="780" rx="50" fill="none" stroke="${esc(color)}" stroke-width="1" opacity="0.6"/>`;
    default:
      return '';
  }
}

function dividerSvg(divider: string, x: number, y: number, color: string): string {
  switch (divider) {
    case 'diamond':
      return `<path d="M${x - 70} ${y} H${x - 12} L${x} ${y - 8} L${x + 12} ${y} H${x + 70}" fill="none" stroke="${esc(color)}" stroke-width="2"/>`;
    case 'dots':
      return `<circle cx="${x - 20}" cy="${y}" r="2" fill="${esc(color)}"/><circle cx="${x}" cy="${y}" r="3" fill="${esc(color)}"/><circle cx="${x + 20}" cy="${y}" r="2" fill="${esc(color)}"/>`;
    case 'vine':
      return `<path d="M${x - 60} ${y} Q${x - 30} ${y - 12} ${x} ${y} T${x + 60} ${y}" fill="none" stroke="${esc(color)}" stroke-width="2"/>`;
    case 'wave':
      return `<path d="M${x - 60} ${y} q15 -10 30 0 t30 0 t30 0 t30 0" fill="none" stroke="${esc(color)}" stroke-width="2"/>`;
    case 'star':
      return `<path d="M${x - 60} ${y} H${x - 16} L${x - 10} ${y - 7} L${x - 4} ${y} H${x + 60}" fill="none" stroke="${esc(color)}" stroke-width="2"/>`;
    case 'double':
      return `<path d="M${x - 60} ${y - 3} H${x + 60} M${x - 60} ${y + 3} H${x + 60}" stroke="${esc(color)}" stroke-width="1.5"/>`;
    case 'none':
      return '';
    default:
      return `<path d="M${x - 60} ${y} H${x + 60}" stroke="${esc(color)}" stroke-width="2"/>`;
  }
}

export function renderTemplatePreviewSvg(template: Record<string, any>): string {
  let layout: Record<string, any> = {};
  try {
    layout = JSON.parse(template.layout_config_json || '{}');
  } catch {
    layout = {};
  }
  const visual: SvgVisual = layout.visual || {};
  const bg = String(template.background_color || layout.backgroundColor || '#FAF8F2');
  const primary = String(template.primary_color || layout.primaryColor || '#172554');
  const secondary = String(template.secondary_color || layout.secondaryColor || '#D4AF37');
  const dark = isDark(bg);
  const bodyColor = dark ? '#E8E4D8' : '#4B5563';
  const left = visual.frame === 'split' || visual.variant === 'modern-minimal';
  const anchor = left ? 'start' : 'middle';
  const cx = left ? 76 : 300;
  const kicker = String(visual.badgeText || layout.headerKicker || 'INVITATION').toUpperCase().slice(0, 34);
  const title = String(layout.defaultHeadline || template.name || 'Celebration').slice(0, 30);
  const body = String(layout.defaultBody || template.description_en || '').slice(0, 56);
  const ornamentX = left ? 520 : 300;
  const ornamentY = visual.variant === 'kids-celebration' ? 118 : 126;
  const script = Boolean(visual.scriptHeadline);

  const titleFont = script ? 'Georgia, serif' : String(template.font_heading || 'Georgia').includes('Inter') ? 'Arial, sans-serif' : 'Georgia, serif';
  const bodyFont = String(template.font_body || 'Inter').includes('Inter') ? 'Arial, sans-serif' : 'Arial, sans-serif';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="840" viewBox="0 0 600 840" role="img" aria-label="${esc(template.name)} invitation preview">
  <defs>${patternSvg(String(visual.pattern || 'none'), secondary)}</defs>
  <rect width="600" height="840" fill="${esc(bg)}"/>
  <rect width="600" height="840" fill="url(#p)"/>
  ${frameSvg(String(visual.frame || 'hairline'), secondary)}
  ${ornamentSvg(String(visual.ornament || 'none'), ornamentX, ornamentY, secondary)}
  <text x="${cx}" y="225" text-anchor="${anchor}" font-family="${bodyFont}" font-size="13" letter-spacing="3" fill="${esc(secondary)}">${esc(kicker)}</text>
  <text x="${cx}" y="${script ? 330 : 320}" text-anchor="${anchor}" font-family="${titleFont}" font-size="${script ? 50 : 42}" font-weight="600" fill="${esc(dark ? '#FFFFFF' : primary)}">${esc(title)}</text>
  ${dividerSvg(String(visual.divider || 'rule'), left ? 300 : 300, 372, secondary)}
  <text x="${cx}" y="430" text-anchor="${anchor}" font-family="${bodyFont}" font-size="16" fill="${esc(bodyColor)}">${esc(body.slice(0, 30))}</text>
  ${body.length > 30 ? `<text x="${cx}" y="456" text-anchor="${anchor}" font-family="${bodyFont}" font-size="16" fill="${esc(bodyColor)}">${esc(body.slice(30))}</text>` : ''}
  <path d="M76 660 H524" stroke="${esc(secondary)}" stroke-width="1" opacity="0.6"/>
  <text x="${cx}" y="700" text-anchor="${anchor}" font-family="${bodyFont}" font-size="15" font-weight="600" fill="${esc(dark ? '#FFFFFF' : primary)}">SATURDAY, 18 JULY 2026 · 14:00</text>
  <text x="${cx}" y="728" text-anchor="${anchor}" font-family="${bodyFont}" font-size="14" fill="${esc(bodyColor)}">Kigali Convention Centre</text>
  <text x="300" y="800" text-anchor="middle" font-family="${bodyFont}" font-size="11" letter-spacing="2" fill="${esc(secondary)}">UBUTUMIRE PLUS · ${esc(String(visual.variant || 'classic').toUpperCase().slice(0, 22))}</text>
</svg>`;
}
