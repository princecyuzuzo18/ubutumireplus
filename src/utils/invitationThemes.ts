export type InvitationThemeId =
  | 'black-gold'
  | 'ivory-champagne'
  | 'blush-rose'
  | 'emerald-gold'
  | 'african-terracotta'
  | 'royal-silver'
  | 'modern-white';

export interface InvitationThemeConfig {
  id: InvitationThemeId;
  nameEn: string;
  nameRw: string;
  outerBg: string;
  cardBg: string;
  panelBg: string;
  primaryColor: string;
  accentColor: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  isDarkOuter: boolean;
  isDarkCard: boolean;
  buttonBg: string;
  buttonText: string;
}

export const INVITATION_THEMES: InvitationThemeConfig[] = [
  {
    id: 'ivory-champagne',
    nameEn: 'Ivory & Champagne',
    nameRw: 'Umweru wa Ivory & Zahabu',
    outerBg: '#FAF8F2',
    cardBg: '#FFFFFF',
    panelBg: '#F1EDE3',
    primaryColor: '#172554',
    accentColor: '#D4AF37',
    textColor: '#1F2937',
    mutedColor: '#6B7280',
    borderColor: '#E5DEC9',
    isDarkOuter: false,
    isDarkCard: false,
    buttonBg: '#172554',
    buttonText: '#FFFFFF',
  },
  {
    id: 'black-gold',
    nameEn: 'Black & Gold Luxury',
    nameRw: 'Umukara & Zahabu',
    outerBg: '#111111',
    cardBg: '#18181B',
    panelBg: '#FFFFFF',
    primaryColor: '#D4AF37',
    accentColor: '#D4AF37',
    textColor: '#FAF8F2',
    mutedColor: '#D1D5DB',
    borderColor: '#D4AF37',
    isDarkOuter: true,
    isDarkCard: true,
    buttonBg: '#D4AF37',
    buttonText: '#111111',
  },
  {
    id: 'blush-rose',
    nameEn: 'Blush Pink & Rose Gold',
    nameRw: 'Roze Yoroheje & Zahabu',
    outerBg: '#FDF6F7',
    cardBg: '#FFFFFF',
    panelBg: '#FBF0F2',
    primaryColor: '#A85D70',
    accentColor: '#A85D70',
    textColor: '#1F2937',
    mutedColor: '#6B7280',
    borderColor: '#EAD4DA',
    isDarkOuter: false,
    isDarkCard: false,
    buttonBg: '#A85D70',
    buttonText: '#FFFFFF',
  },
  {
    id: 'emerald-gold',
    nameEn: 'Emerald Green & Gold',
    nameRw: 'Icyatsi cya Emerald & Zahabu',
    outerBg: '#124B3A',
    cardBg: '#FAF8F2',
    panelBg: '#FFFFFF',
    primaryColor: '#124B3A',
    accentColor: '#D4AF37',
    textColor: '#1F2937',
    mutedColor: '#4B5563',
    borderColor: '#D4AF37',
    isDarkOuter: true,
    isDarkCard: false,
    buttonBg: '#124B3A',
    buttonText: '#FFFFFF',
  },
  {
    id: 'african-terracotta',
    nameEn: 'African Heritage Terracotta & Cream',
    nameRw: 'Umuco Nyafurika (Terracotta & Cream)',
    outerBg: '#853F2B',
    cardBg: '#FAF8F2',
    panelBg: '#F1EDE3',
    primaryColor: '#853F2B',
    accentColor: '#D4AF37',
    textColor: '#1F2937',
    mutedColor: '#5C4A42',
    borderColor: '#D4AF37',
    isDarkOuter: true,
    isDarkCard: false,
    buttonBg: '#853F2B',
    buttonText: '#FFFFFF',
  },
  {
    id: 'royal-silver',
    nameEn: 'Royal Blue & Silver',
    nameRw: 'Ubururu Bw’Ubwami & Feza',
    outerBg: '#172554',
    cardBg: '#FFFFFF',
    panelBg: '#F8FAFC',
    primaryColor: '#172554',
    accentColor: '#94A3B8',
    textColor: '#1F2937',
    mutedColor: '#475569',
    borderColor: '#CBD5E1',
    isDarkOuter: true,
    isDarkCard: false,
    buttonBg: '#172554',
    buttonText: '#FFFFFF',
  },
  {
    id: 'modern-white',
    nameEn: 'Modern White & Charcoal',
    nameRw: 'Umweru Ugezweho & Umukara',
    outerBg: '#F5F6FA',
    cardBg: '#FFFFFF',
    panelBg: '#FFFFFF',
    primaryColor: '#111111',
    accentColor: '#6B7280',
    textColor: '#1F2937',
    mutedColor: '#6B7280',
    borderColor: '#E5E7EB',
    isDarkOuter: false,
    isDarkCard: false,
    buttonBg: '#111111',
    buttonText: '#FFFFFF',
  },
];

export function resolveInvitationTheme(design?: Record<string, any> | null): InvitationThemeConfig {
  const themeId = design?.themePreset as InvitationThemeId | undefined;
  if (themeId) {
    const exact = INVITATION_THEMES.find((t) => t.id === themeId);
    if (exact) return exact;
  }

  const bg = String(design?.backgroundColor || '').toUpperCase();
  const primary = String(design?.primaryColor || '').toUpperCase();

  if (bg === '#111111' || bg === '#0F172A') return INVITATION_THEMES[1];
  if (primary === '#A85D70' || bg === '#FDF6F7' || bg === '#FFF5F7') return INVITATION_THEMES[2];
  if (primary === '#124B3A' || bg === '#124B3A') return INVITATION_THEMES[3];
  if (primary === '#853F2B' || bg === '#853F2B' || primary === '#8B3A2B') return INVITATION_THEMES[4];
  if (bg === '#172554') return INVITATION_THEMES[5];
  if (bg === '#FFFFFF' && primary === '#111111') return INVITATION_THEMES[6];

  return INVITATION_THEMES[0];
}

export function isWeddingCategorySlug(slug?: string | null): boolean {
  if (!slug) return false;
  return slug.includes('wedding') || slug.includes('marriage') || slug.includes('gusaba');
}
