/**
 * Universal editable frame engine for UBUTUMIRE PLUS templates.
 *
 * This module is deliberately dependency-free so the API, seed scripts and
 * React editor can all use the exact same frame contract. It extends the
 * existing `layout_config.elements` pipeline instead of replacing it: frames
 * are the editable source of truth, and `framesToElements()` projects them
 * into the canvas elements the current renderer already understands.
 */

export const TEMPLATE_FRAME_SCHEMA_VERSION = 3;

export type FrameViewport = 'desktop' | 'mobile' | 'print';

export type TemplateFrameType =
  | 'event_title'
  | 'event_category'
  | 'celebrating_names'
  | 'host_names'
  | 'guest_name'
  | 'guest_family_name'
  | 'invitation_heading'
  | 'invitation_message'
  | 'event_date'
  | 'start_time'
  | 'end_time'
  | 'venue'
  | 'address_map'
  | 'programme'
  | 'dress_code'
  | 'rsvp_deadline'
  | 'contact_info'
  | 'qr_code'
  | 'logo'
  | 'main_photo'
  | 'gallery_images'
  | 'support_family'
  | 'gift_info'
  | 'footer_notes'
  | 'event_details'
  | 'decorative_divider'
  | 'decorative_shape'
  | 'background';

export interface FramePositionOverride {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fontSize?: number;
  visible?: boolean;
}

export interface TemplateFrame {
  id: string;
  type: TemplateFrameType;
  bindingKey: string;
  label: string;
  labelRw?: string;
  content?: string;
  required?: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  fontFamily: string;
  fontSize: number;
  fontWeight: string;
  color: string;
  align: 'left' | 'center' | 'right';
  lineHeight: number;
  letterSpacing: number;
  rotation: number;
  padding: number;
  borderWidth: number;
  borderColor?: string;
  borderRadius: number;
  backgroundColor?: string;
  visible: boolean;
  locked?: boolean;
  zIndex: number;
  overflow: 'wrap' | 'clip' | 'autofit';
  autoFit: boolean;
  minFontSize: number;
  maxLines: number;
  objectFit?: 'cover' | 'contain';
  responsive: Partial<Record<FrameViewport, FramePositionOverride>>;
}

export interface FrameValidationWarning {
  frameId: string;
  code: 'text_overflow' | 'overlap' | 'missing_value' | 'missing_frame';
  message: string;
  viewport: FrameViewport;
}

export interface PersonalizationValues {
  event?: Record<string, any>;
  guest?: Record<string, any>;
  invitation?: Record<string, any>;
  schedules?: Array<Record<string, any>>;
  strings?: Record<string, string>;
  overrides?: Record<string, string>;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const finite = (value: any, fallback: number) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
};

/** Required placeholder map exposed to organizers and the merge engine. */
export const TEMPLATE_BINDINGS = [
  { key: 'event.title', type: 'event_title' as const, label: 'Event title' },
  { key: 'event.category', type: 'event_category' as const, label: 'Event category' },
  { key: 'event.celebrating_names', type: 'celebrating_names' as const, label: 'Celebrating names' },
  { key: 'event.host_names', type: 'host_names' as const, label: 'Host or family names' },
  { key: 'guest.full_name', type: 'guest_name' as const, label: 'Guest or family name' },
  { key: 'guest.family_name', type: 'guest_family_name' as const, label: 'Guest family name' },
  { key: 'invitation.heading', type: 'invitation_heading' as const, label: 'Invitation heading' },
  { key: 'invitation.message', type: 'invitation_message' as const, label: 'Invitation message' },
  { key: 'event.date', type: 'event_date' as const, label: 'Date' },
  { key: 'event.start_time', type: 'start_time' as const, label: 'Start time' },
  { key: 'event.end_time', type: 'end_time' as const, label: 'End time' },
  { key: 'event.venue', type: 'venue' as const, label: 'Venue' },
  { key: 'event.address', type: 'address_map' as const, label: 'Address and map link' },
  { key: 'event.programme', type: 'programme' as const, label: 'Programme and schedule' },
  { key: 'event.dress_code', type: 'dress_code' as const, label: 'Dress code' },
  { key: 'event.rsvp_deadline', type: 'rsvp_deadline' as const, label: 'RSVP deadline' },
  { key: 'event.contact', type: 'contact_info' as const, label: 'Contact information' },
  { key: 'invitation.qr_code', type: 'qr_code' as const, label: 'QR code' },
  { key: 'event.logo', type: 'logo' as const, label: 'Logo' },
  { key: 'event.main_photo', type: 'main_photo' as const, label: 'Main photograph' },
  { key: 'event.gallery_images', type: 'gallery_images' as const, label: 'Gallery images' },
  { key: 'event.support_message', type: 'support_family' as const, label: 'Support-family section' },
  { key: 'event.gift_info', type: 'gift_info' as const, label: 'Gift information' },
  { key: 'event.footer_notes', type: 'footer_notes' as const, label: 'Footer and notes' },
];

const FRAME_DEFAULTS: Record<TemplateFrameType, Omit<TemplateFrame, 'id' | 'x' | 'y' | 'width' | 'height' | 'zIndex' | 'responsive'>> = {
  event_title: { type: 'event_title', bindingKey: 'event.title', label: 'Event title', labelRw: 'Umutwe w’ibirori', required: true, content: '{{event.title}}', fontFamily: 'Playfair Display', fontSize: 40, fontWeight: '600', color: '#172554', align: 'center', lineHeight: 1.2, letterSpacing: 0, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: true, overflow: 'autofit', autoFit: true, minFontSize: 20, maxLines: 4 },
  event_category: { type: 'event_category', bindingKey: 'event.category', label: 'Event category', labelRw: 'Ubwoko bw’ibirori', content: '{{event.category}}', fontFamily: 'Inter', fontSize: 11, fontWeight: '600', color: '#D4AF37', align: 'center', lineHeight: 1.3, letterSpacing: 1.4, rotation: 0, padding: 1, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'wrap', autoFit: true, minFontSize: 8, maxLines: 2 },
  celebrating_names: { type: 'celebrating_names', bindingKey: 'event.celebrating_names', label: 'Celebrating names', labelRw: 'Amazina y’abizihizwa', content: '{{event.celebrating_names}}', fontFamily: 'Great Vibes', fontSize: 25, fontWeight: '400', color: '#D4AF37', align: 'center', lineHeight: 1.25, letterSpacing: 0, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'autofit', autoFit: true, minFontSize: 14, maxLines: 3 },
  host_names: { type: 'host_names', bindingKey: 'event.host_names', label: 'Host or family names', labelRw: 'Amazina y’abatumire', content: '{{event.host_names}}', fontFamily: 'Inter', fontSize: 12, fontWeight: '500', color: '#172554', align: 'center', lineHeight: 1.35, letterSpacing: 0, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'wrap', autoFit: true, minFontSize: 9, maxLines: 2 },
  guest_name: { type: 'guest_name', bindingKey: 'guest.full_name', label: 'Personalized guest name', labelRw: 'Izina ry’umushyitsi', content: '{{guest.full_name}}', fontFamily: 'Inter', fontSize: 14, fontWeight: '600', color: '#D4AF37', align: 'center', lineHeight: 1.3, letterSpacing: 0, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'autofit', autoFit: true, minFontSize: 10, maxLines: 2 },
  guest_family_name: { type: 'guest_family_name', bindingKey: 'guest.family_name', label: 'Guest family name', labelRw: 'Izina ry’umuryango w’umushyitsi', content: '{{guest.family_name}}', fontFamily: 'Inter', fontSize: 11, fontWeight: '500', color: '#6B7280', align: 'center', lineHeight: 1.3, letterSpacing: 0, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'autofit', autoFit: true, minFontSize: 8, maxLines: 2 },
  invitation_heading: { type: 'invitation_heading', bindingKey: 'invitation.heading', label: 'Invitation heading', labelRw: 'Umutwe w’ubutumire', content: '{{invitation.heading}}', fontFamily: 'Inter', fontSize: 11, fontWeight: '600', color: '#D4AF37', align: 'center', lineHeight: 1.3, letterSpacing: 1.6, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: true, overflow: 'wrap', autoFit: true, minFontSize: 8, maxLines: 2 },
  invitation_message: { type: 'invitation_message', bindingKey: 'invitation.message', label: 'Invitation message', labelRw: 'Ubutumwa bw’ubutumire', required: true, content: '{{invitation.message}}', fontFamily: 'Inter', fontSize: 14, fontWeight: '400', color: '#1F2937', align: 'center', lineHeight: 1.55, letterSpacing: 0, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: true, overflow: 'autofit', autoFit: true, minFontSize: 10, maxLines: 8 },
  event_date: { type: 'event_date', bindingKey: 'event.date', label: 'Date', labelRw: 'Itariki', required: true, content: '{{event.date}}', fontFamily: 'Inter', fontSize: 14, fontWeight: '600', color: '#172554', align: 'center', lineHeight: 1.3, letterSpacing: 0, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'wrap', autoFit: true, minFontSize: 9, maxLines: 2 },
  start_time: { type: 'start_time', bindingKey: 'event.start_time', label: 'Start time', labelRw: 'Igihe cyo gutangira', content: '{{event.start_time}}', fontFamily: 'Inter', fontSize: 12, fontWeight: '500', color: '#172554', align: 'center', lineHeight: 1.3, letterSpacing: 0, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'wrap', autoFit: true, minFontSize: 9, maxLines: 1 },
  end_time: { type: 'end_time', bindingKey: 'event.end_time', label: 'End time', labelRw: 'Igihe cyo kurangira', content: '{{event.end_time}}', fontFamily: 'Inter', fontSize: 12, fontWeight: '500', color: '#172554', align: 'center', lineHeight: 1.3, letterSpacing: 0, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'wrap', autoFit: true, minFontSize: 9, maxLines: 1 },
  venue: { type: 'venue', bindingKey: 'event.venue', label: 'Venue', labelRw: 'Aho birori bibera', required: true, content: '{{event.venue}}', fontFamily: 'Inter', fontSize: 13, fontWeight: '500', color: '#172554', align: 'center', lineHeight: 1.3, letterSpacing: 0, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'wrap', autoFit: true, minFontSize: 9, maxLines: 2 },
  address_map: { type: 'address_map', bindingKey: 'event.address', label: 'Address and map link', labelRw: 'Aderesi na karita', content: '{{event.address}}', fontFamily: 'Inter', fontSize: 11, fontWeight: '400', color: '#4B5563', align: 'center', lineHeight: 1.4, letterSpacing: 0, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'wrap', autoFit: true, minFontSize: 8, maxLines: 3 },
  programme: { type: 'programme', bindingKey: 'event.programme', label: 'Programme', labelRw: 'Gahunda', content: 'Programme', fontFamily: 'Inter', fontSize: 11, fontWeight: '500', color: '#172554', align: 'center', lineHeight: 1.35, letterSpacing: 0, rotation: 0, padding: 4, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'wrap', autoFit: true, minFontSize: 8, maxLines: 10 },
  dress_code: { type: 'dress_code', bindingKey: 'event.dress_code', label: 'Dress code', labelRw: 'Imyambaro', content: 'Dress code: {{event.dress_code}}', fontFamily: 'Inter', fontSize: 10, fontWeight: '400', color: '#4B5563', align: 'center', lineHeight: 1.3, letterSpacing: 0, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'wrap', autoFit: true, minFontSize: 8, maxLines: 2 },
  rsvp_deadline: { type: 'rsvp_deadline', bindingKey: 'event.rsvp_deadline', label: 'RSVP deadline', labelRw: 'Itariki ntarengwa ya RSVP', content: 'Kindly RSVP by {{event.rsvp_deadline}}', fontFamily: 'Inter', fontSize: 10, fontWeight: '500', color: '#172554', align: 'center', lineHeight: 1.3, letterSpacing: 0, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'wrap', autoFit: true, minFontSize: 8, maxLines: 2 },
  contact_info: { type: 'contact_info', bindingKey: 'event.contact', label: 'Contact information', labelRw: 'Amakuru y’itumanaho', content: '{{event.contact}}', fontFamily: 'Inter', fontSize: 10, fontWeight: '400', color: '#4B5563', align: 'center', lineHeight: 1.4, letterSpacing: 0, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'wrap', autoFit: true, minFontSize: 8, maxLines: 3 },
  qr_code: { type: 'qr_code', bindingKey: 'invitation.qr_code', label: 'QR code', labelRw: 'Kodi ya QR', content: '{{invitation.qr_code}}', fontFamily: 'Inter', fontSize: 9, fontWeight: '400', color: '#172554', align: 'center', lineHeight: 1.2, letterSpacing: 0, rotation: 0, padding: 6, borderWidth: 1, borderColor: '#D4AF37', borderRadius: 8, visible: false, overflow: 'clip', autoFit: false, minFontSize: 8, maxLines: 1 },
  logo: { type: 'logo', bindingKey: 'event.logo', label: 'Logo', labelRw: 'Ikimenyetso', fontFamily: 'Inter', fontSize: 10, fontWeight: '400', color: '#172554', align: 'center', lineHeight: 1.2, letterSpacing: 0, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'clip', autoFit: false, minFontSize: 8, maxLines: 1, objectFit: 'contain' },
  main_photo: { type: 'main_photo', bindingKey: 'event.main_photo', label: 'Main photograph', labelRw: 'Ifoto nyamukuru', fontFamily: 'Inter', fontSize: 10, fontWeight: '400', color: '#172554', align: 'center', lineHeight: 1.2, letterSpacing: 0, rotation: 0, padding: 0, borderWidth: 0, borderRadius: 8, visible: false, overflow: 'clip', autoFit: false, minFontSize: 8, maxLines: 1, objectFit: 'cover' },
  gallery_images: { type: 'gallery_images', bindingKey: 'event.gallery_images', label: 'Gallery images', labelRw: 'Zifoto z’inyongera', fontFamily: 'Inter', fontSize: 10, fontWeight: '400', color: '#172554', align: 'center', lineHeight: 1.2, letterSpacing: 0, rotation: 0, padding: 0, borderWidth: 0, borderRadius: 8, visible: false, overflow: 'clip', autoFit: false, minFontSize: 8, maxLines: 1, objectFit: 'cover' },
  support_family: { type: 'support_family', bindingKey: 'event.support_message', label: 'Support-family section', labelRw: 'Umuryango w’inkunga', content: '{{event.support_message}}', fontFamily: 'Inter', fontSize: 11, fontWeight: '400', color: '#4B5563', align: 'center', lineHeight: 1.45, letterSpacing: 0, rotation: 0, padding: 4, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'wrap', autoFit: true, minFontSize: 8, maxLines: 4 },
  gift_info: { type: 'gift_info', bindingKey: 'event.gift_info', label: 'Gift information', labelRw: 'Amakuru y’impano', content: '{{event.gift_info}}', fontFamily: 'Inter', fontSize: 11, fontWeight: '400', color: '#4B5563', align: 'center', lineHeight: 1.45, letterSpacing: 0, rotation: 0, padding: 4, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'wrap', autoFit: true, minFontSize: 8, maxLines: 4 },
  footer_notes: { type: 'footer_notes', bindingKey: 'event.footer_notes', label: 'Footer and notes', labelRw: 'Inyandiko yo hasi', content: '{{event.footer_notes}}', fontFamily: 'Inter', fontSize: 9, fontWeight: '400', color: '#6B7280', align: 'center', lineHeight: 1.4, letterSpacing: 0, rotation: 0, padding: 2, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'wrap', autoFit: true, minFontSize: 7, maxLines: 3 },
  event_details: { type: 'event_details', bindingKey: 'event.date', label: 'Date and venue block', labelRw: 'Itariki n’aho birori bibera', fontFamily: 'Inter', fontSize: 13, fontWeight: '500', color: '#172554', align: 'center', lineHeight: 1.5, letterSpacing: 0, rotation: 0, padding: 6, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'wrap', autoFit: true, minFontSize: 9, maxLines: 6 },
  decorative_divider: { type: 'decorative_divider', bindingKey: 'design.divider', label: 'Divider', labelRw: 'Umurongo', fontFamily: 'Inter', fontSize: 12, fontWeight: '400', color: '#D4AF37', align: 'center', lineHeight: 1, letterSpacing: 0, rotation: 0, padding: 0, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'clip', autoFit: false, minFontSize: 8, maxLines: 1 },
  decorative_shape: { type: 'decorative_shape', bindingKey: 'design.shape', label: 'Shape', labelRw: 'Imiterere', fontFamily: 'Inter', fontSize: 12, fontWeight: '400', color: '#D4AF37', align: 'center', lineHeight: 1, letterSpacing: 0, rotation: 0, padding: 0, borderWidth: 0, borderRadius: 0, visible: false, overflow: 'clip', autoFit: false, minFontSize: 8, maxLines: 1 },
  background: { type: 'background', bindingKey: 'design.background', label: 'Background', labelRw: 'Inyuma', fontFamily: 'Inter', fontSize: 12, fontWeight: '400', color: '#172554', align: 'center', lineHeight: 1, letterSpacing: 0, rotation: 0, padding: 0, borderWidth: 0, borderRadius: 0, visible: true, overflow: 'clip', autoFit: false, minFontSize: 8, maxLines: 1 },
};

const FRAME_POSITIONS: Record<TemplateFrameType, { x: number; y: number; width: number; height: number }> = {
  event_title: { x: 12, y: 22, width: 76, height: 96 },
  event_category: { x: 12, y: 16, width: 76, height: 24 },
  celebrating_names: { x: 12, y: 19, width: 76, height: 50 },
  host_names: { x: 12, y: 33, width: 76, height: 30 },
  guest_name: { x: 12, y: 15, width: 76, height: 28 },
  guest_family_name: { x: 12, y: 18, width: 76, height: 24 },
  invitation_heading: { x: 12, y: 11, width: 76, height: 24 },
  invitation_message: { x: 12, y: 42, width: 76, height: 150 },
  event_date: { x: 12, y: 62, width: 76, height: 28 },
  start_time: { x: 12, y: 66, width: 36, height: 24 },
  end_time: { x: 52, y: 66, width: 36, height: 24 },
  venue: { x: 12, y: 70, width: 76, height: 30 },
  address_map: { x: 12, y: 74, width: 76, height: 40 },
  programme: { x: 12, y: 78, width: 76, height: 110 },
  dress_code: { x: 12, y: 84, width: 76, height: 26 },
  rsvp_deadline: { x: 12, y: 88, width: 76, height: 28 },
  contact_info: { x: 12, y: 91, width: 76, height: 36 },
  qr_code: { x: 38, y: 84, width: 24, height: 100 },
  logo: { x: 42, y: 6, width: 16, height: 46 },
  main_photo: { x: 18, y: 28, width: 64, height: 150 },
  gallery_images: { x: 12, y: 46, width: 76, height: 120 },
  support_family: { x: 12, y: 56, width: 76, height: 50 },
  gift_info: { x: 12, y: 72, width: 76, height: 50 },
  footer_notes: { x: 12, y: 93, width: 76, height: 30 },
  event_details: { x: 12, y: 62, width: 76, height: 86 },
  decorative_divider: { x: 34, y: 39, width: 32, height: 10 },
  decorative_shape: { x: 44, y: 5, width: 12, height: 34 },
  background: { x: 0, y: 0, width: 100, height: 700 },
};

function mobileOverride(type: TemplateFrameType): FramePositionOverride {
  const base = FRAME_POSITIONS[type];
  return {
    x: Math.max(4, base.x - 2),
    width: Math.min(92, base.width + 4),
    fontSize: Math.max(8, Math.round(FRAME_DEFAULTS[type].fontSize * 0.86)),
  };
}

export function createFrame(
  type: TemplateFrameType,
  overrides: Partial<TemplateFrame> = {},
  index = 0,
): TemplateFrame {
  const defaults = FRAME_DEFAULTS[type];
  const position = FRAME_POSITIONS[type];
  return {
    ...defaults,
    ...position,
    zIndex: index + 1,
    responsive: { mobile: mobileOverride(type), print: {} },
    ...overrides,
    id: overrides.id || `frame-${type}`,
    type,
  };
}

export function normalizeFrame(raw: any, index = 0): TemplateFrame | null {
  if (!raw || typeof raw !== 'object') return null;
  const type = String(raw.type || '') as TemplateFrameType;
  if (!FRAME_DEFAULTS[type]) return null;
  return createFrame(type, {
    ...raw,
    id: String(raw.id || `frame-${type}-${index}`),
    x: clamp(finite(raw.x, FRAME_POSITIONS[type].x), 0, 100),
    y: clamp(finite(raw.y, FRAME_POSITIONS[type].y), 0, 100),
    width: clamp(finite(raw.width, FRAME_POSITIONS[type].width), 4, 100),
    height: Math.max(8, finite(raw.height, FRAME_POSITIONS[type].height)),
    fontSize: clamp(finite(raw.fontSize, FRAME_DEFAULTS[type].fontSize), 6, 120),
    zIndex: finite(raw.zIndex, index + 1),
    visible: raw.visible !== false,
    align: raw.align === 'left' || raw.align === 'right' ? raw.align : 'center',
    overflow: raw.overflow === 'clip' || raw.overflow === 'wrap' ? raw.overflow : 'autofit',
    responsive: raw.responsive && typeof raw.responsive === 'object' ? raw.responsive : { mobile: mobileOverride(type), print: {} },
  }, index);
}

export function normalizeFrames(raw: unknown): TemplateFrame[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw
    .map((item, index) => normalizeFrame(item, index))
    .filter((frame): frame is TemplateFrame => Boolean(frame))
    .map((frame) => {
      let id = frame.id;
      let suffix = 2;
      while (seen.has(id)) {
        id = `${frame.id}-${suffix}`;
        suffix += 1;
      }
      seen.add(id);
      return { ...frame, id };
    });
}

function categoryKind(categorySlug = ''): TemplateFrameType[] {
  const slug = categorySlug.toLowerCase();
  if (slug.includes('gusaba') || slug.includes('gukwa') || slug.includes('introduction')) {
    return ['celebrating_names', 'host_names', 'gift_info', 'support_family'];
  }
  if (slug.includes('wedding') || slug.includes('marriage') || slug.includes('traditional')) {
    return ['celebrating_names', 'host_names', 'main_photo', 'support_family', 'gift_info'];
  }
  if (slug.includes('engagement')) {
    return ['celebrating_names', 'main_photo', 'gift_info'];
  }
  if (slug.includes('birthday') || slug.includes('celebration') || slug.includes('personal')) {
    return ['celebrating_names', 'main_photo', 'gallery_images'];
  }
  if (slug.includes('graduation') || slug.includes('education') || slug.includes('academic')) {
    return ['celebrating_names', 'programme', 'main_photo'];
  }
  if (slug.includes('baby')) {
    return ['celebrating_names', 'gift_info', 'gallery_images'];
  }
  if (slug.includes('religious') || slug.includes('church') || slug.includes('spiritual')) {
    return ['host_names', 'programme', 'footer_notes'];
  }
  if (slug.includes('business') || slug.includes('corporate') || slug.includes('professional')) {
    return ['host_names', 'programme', 'logo', 'contact_info'];
  }
  if (slug.includes('school')) {
    return ['celebrating_names', 'programme', 'footer_notes'];
  }
  if (slug.includes('cultural') || slug.includes('heritage')) {
    return ['host_names', 'gallery_images', 'footer_notes'];
  }
  if (slug.includes('family')) {
    return ['host_names', 'gallery_images', 'gift_info'];
  }
  if (slug.includes('memorial') || slug.includes('remembrance')) {
    return ['host_names', 'support_family', 'footer_notes'];
  }
  return ['host_names', 'main_photo', 'footer_notes'];
}

/** All supported frames for a category, with category-appropriate defaults. */
export function createFramesForCategory(
  categorySlug = '',
  style: Partial<TemplateFrame> & { color?: string; fontFamily?: string } = {},
): TemplateFrame[] {
  const relevant = new Set<TEMPLATE_FRAME_TYPE_SET>(['background']);
  TEMPLATE_BINDINGS.forEach((binding) => relevant.add(binding.type as TemplateFrameType));
  relevant.add('decorative_divider');
  relevant.add('event_details');
  const priority = new Set(categoryKind(categorySlug));
  const core = new Set<TemplateFrameType>([
    'background', 'invitation_heading', 'event_title', 'invitation_message', 'event_details',
    'decorative_divider', 'event_category', 'guest_name', 'celebrating_names', 'host_names',
  ]);
  const ordered: TemplateFrame[] = [];
  let index = 0;
  for (const type of relevant) {
    const visible = core.has(type) || priority.has(type);
    const frame = createFrame(type, {
      ...(visible ? {} : { visible: false }),
      ...(style.color ? { color: style.color } : {}),
      ...(style.fontFamily ? { fontFamily: style.fontFamily } : {}),
    }, index);
    ordered.push(frame);
    index += 1;
  }
  return ordered;
}

type TEMPLATE_FRAME_TYPE_SET = TemplateFrameType;

const ELEMENT_FRAME_HINTS: Record<string, { type: TemplateFrameType; bindingKey: string; label: string }> = {
  'el-kicker': { type: 'invitation_heading', bindingKey: 'invitation.heading', label: 'Invitation heading' },
  'el-title': { type: 'event_title', bindingKey: 'event.title', label: 'Event title' },
  'el-div': { type: 'decorative_divider', bindingKey: 'design.divider', label: 'Divider' },
  'el-body': { type: 'invitation_message', bindingKey: 'invitation.message', label: 'Invitation message' },
  'el-meta': { type: 'event_details', bindingKey: 'event.date', label: 'Date and venue block' },
  'el-guest': { type: 'guest_name', bindingKey: 'guest.full_name', label: 'Personalized guest name' },
  'el-hosts': { type: 'host_names', bindingKey: 'event.host_names', label: 'Host or family names' },
  'el-address': { type: 'address_map', bindingKey: 'event.address', label: 'Address and map link' },
  'el-programme': { type: 'programme', bindingKey: 'event.programme', label: 'Programme' },
  'el-dress': { type: 'dress_code', bindingKey: 'event.dress_code', label: 'Dress code' },
  'el-rsvp': { type: 'rsvp_deadline', bindingKey: 'event.rsvp_deadline', label: 'RSVP deadline' },
};

function inferFrameType(element: any): { type: TemplateFrameType; bindingKey: string; label: string } {
  const hint = ELEMENT_FRAME_HINTS[String(element?.id || '')];
  if (hint) return hint;
  const text = String(element?.text || '');
  const label = String(element?.label || '').toLowerCase();
  if (String(element?.type) === 'qr') return { type: 'qr_code', bindingKey: 'invitation.qr_code', label: 'QR code' };
  if (String(element?.type) === 'schedule' || label.includes('programme')) return { type: 'programme', bindingKey: 'event.programme', label: 'Programme' };
  if (String(element?.type) === 'image') return { type: 'main_photo', bindingKey: 'event.main_photo', label: 'Main photograph' };
  if (text.includes('{{guest.')) return { type: 'guest_name', bindingKey: 'guest.full_name', label: 'Personalized guest name' };
  if (text.includes('{{event.address')) return { type: 'address_map', bindingKey: 'event.address', label: 'Address and map link' };
  if (text.includes('{{event.dress')) return { type: 'dress_code', bindingKey: 'event.dress_code', label: 'Dress code' };
  if (text.includes('{{event.rsvp')) return { type: 'rsvp_deadline', bindingKey: 'event.rsvp_deadline', label: 'RSVP deadline' };
  if (text.includes('{{event.title')) return { type: 'event_title', bindingKey: 'event.title', label: 'Event title' };
  if (text.includes('{{event.description')) return { type: 'invitation_message', bindingKey: 'invitation.message', label: 'Invitation message' };
  return { type: 'footer_notes', bindingKey: 'event.footer_notes', label: String(element?.label || 'Additional notes') };
}

/** Converts existing canvas elements into frames without losing their design. */
export function elementsToFrames(elements: unknown[], categorySlug = ''): TemplateFrame[] {
  const list = Array.isArray(elements) ? elements : [];
  const frames: TemplateFrame[] = [];
  list.forEach((raw, index) => {
    const el = raw as Record<string, any>;
    const hint = inferFrameType(el);
    const frame = createFrame(hint.type, {
      id: String(el.id || `frame-${hint.type}-${index}`),
      label: String(el.label || hint.label),
      bindingKey: String(el.bindingKey || hint.bindingKey),
      content: el.text ?? (el.imageUrl ? String(el.imageUrl) : '') ?? '',
      x: finite(el.x, FRAME_POSITIONS[hint.type].x),
      y: finite(el.y, FRAME_POSITIONS[hint.type].y),
      width: finite(el.width, FRAME_POSITIONS[hint.type].width),
      height: finite(el.height, FRAME_POSITIONS[hint.type].height),
      fontFamily: String(el.fontFamily || FRAME_DEFAULTS[hint.type].fontFamily),
      fontSize: finite(el.fontSize, FRAME_DEFAULTS[hint.type].fontSize),
      fontWeight: String(el.fontWeight || FRAME_DEFAULTS[hint.type].fontWeight),
      color: String(el.color || FRAME_DEFAULTS[hint.type].color),
      align: el.align === 'left' || el.align === 'right' ? el.align : 'center',
      lineHeight: finite(el.lineHeight, FRAME_DEFAULTS[hint.type].lineHeight),
      letterSpacing: finite(el.letterSpacing, FRAME_DEFAULTS[hint.type].letterSpacing),
      rotation: finite(el.rotation, 0),
      padding: finite(el.padding, FRAME_DEFAULTS[hint.type].padding),
      borderWidth: finite(el.borderWidth, FRAME_DEFAULTS[hint.type].borderWidth),
      borderColor: el.borderColor,
      borderRadius: finite(el.borderRadius, FRAME_DEFAULTS[hint.type].borderRadius),
      backgroundColor: el.backgroundColor,
      visible: el.hidden !== true,
      locked: el.locked === true,
      zIndex: finite(el.zIndex, index + 1),
      overflow: (el.overflow as TemplateFrame['overflow']) || FRAME_DEFAULTS[hint.type].overflow,
      autoFit: el.autoFit !== false && FRAME_DEFAULTS[hint.type].autoFit,
      minFontSize: finite(el.minFontSize, FRAME_DEFAULTS[hint.type].minFontSize),
      maxLines: finite(el.maxLines, FRAME_DEFAULTS[hint.type].maxLines),
      objectFit: el.objectFit === 'contain' ? 'contain' : el.objectFit === 'cover' ? 'cover' : FRAME_DEFAULTS[hint.type].objectFit,
      responsive: el.responsive || { mobile: mobileOverride(hint.type), print: {} },
    }, index);
    frames.push(frame);
  });

  const present = new Set(frames.map((frame) => frame.type));
  createFramesForCategory(categorySlug).forEach((frame) => {
    if (present.has(frame.type)) return;
    frames.push({ ...frame, visible: false, id: `frame-${frame.type}` });
  });
  return normalizeFrames(frames);
}

const TEXT_FRAME_TYPES = new Set<TemplateFrameType>([
  'event_title', 'event_category', 'celebrating_names', 'host_names', 'guest_name', 'guest_family_name', 'invitation_heading',
  'invitation_message', 'event_date', 'start_time', 'end_time', 'venue', 'address_map', 'dress_code',
  'rsvp_deadline', 'contact_info', 'support_family', 'gift_info', 'footer_notes', 'event_details',
]);
const IMAGE_FRAME_TYPES = new Set<TemplateFrameType>(['logo', 'main_photo', 'gallery_images']);

function elementTypeForFrame(frame: TemplateFrame): string {
  if (IMAGE_FRAME_TYPES.has(frame.type)) return 'image';
  if (frame.type === 'qr_code') return 'qr';
  if (frame.type === 'programme') return 'schedule';
  if (frame.type === 'rsvp_deadline') return 'rsvp-cta';
  if (frame.type === 'event_details') return 'event-meta';
  if (frame.type === 'decorative_divider') return 'divider';
  if (frame.type === 'decorative_shape' || frame.type === 'background') return 'shape';
  return 'text';
}

function frameText(frame: TemplateFrame): string {
  if (frame.type === 'programme') return 'Programme';
  if (frame.type === 'event_details') return '';
  if (IMAGE_FRAME_TYPES.has(frame.type)) return '';
  return String(frame.content ?? `{{${frame.bindingKey}}}`);
}

/** Projects frames into the canvas element format used by the existing renderer. */
export function framesToElements(frames: TemplateFrame[]): any[] {
  return normalizeFrames(frames).map((frame) => ({
    id: frame.id,
    frameId: frame.id,
    frameType: frame.type,
    bindingKey: frame.bindingKey,
    type: elementTypeForFrame(frame),
    label: frame.label,
    text: frameText(frame),
    imageUrl: IMAGE_FRAME_TYPES.has(frame.type) || frame.type === 'qr_code' || frame.type === 'logo'
      ? String(frame.content || '')
      : undefined,
    x: frame.x,
    y: frame.y,
    width: frame.width,
    height: frame.height,
    fontSize: frame.fontSize,
    fontWeight: frame.fontWeight,
    fontFamily: frame.fontFamily,
    color: frame.color,
    backgroundColor: frame.backgroundColor,
    borderColor: frame.borderColor,
    borderWidth: frame.borderWidth,
    borderRadius: frame.borderRadius,
    align: frame.align,
    lineHeight: frame.lineHeight,
    letterSpacing: frame.letterSpacing,
    rotation: frame.rotation,
    padding: frame.padding,
    zIndex: frame.zIndex,
    locked: frame.locked,
    hidden: !frame.visible,
    objectFit: frame.objectFit,
    overflow: frame.overflow,
    autoFit: frame.autoFit,
    minFontSize: frame.minFontSize,
    maxLines: frame.maxLines,
    responsive: frame.responsive,
  }));
}

/** Keeps frame definitions aligned after an organizer edits canvas elements. */
export function syncFramesFromElements(config: Record<string, any>, categorySlug = ''): TemplateFrame[] {
  const existing = normalizeFrames(config?.frames);
  const byId = new Map(existing.map((frame) => [frame.id, frame]));
  const edited = elementsToFrames(config?.elements || [], categorySlug);
  const merged = edited.map((frame) => {
    const original = byId.get(frame.id);
    return original ? { ...original, ...frame, type: original.type, bindingKey: original.bindingKey } : frame;
  });
  const ids = new Set(merged.map((frame) => frame.id));
  existing.forEach((frame) => {
    if (!ids.has(frame.id)) merged.push(frame);
  });
  return normalizeFrames(merged);
}

export function viewportFrame(frame: TemplateFrame, viewport: FrameViewport): TemplateFrame {
  const override = frame.responsive?.[viewport];
  if (!override) return frame;
  return {
    ...frame,
    x: finite(override.x, frame.x),
    y: finite(override.y, frame.y),
    width: finite(override.width, frame.width),
    height: finite(override.height, frame.height),
    fontSize: finite(override.fontSize, frame.fontSize),
    visible: override.visible === undefined ? frame.visible : Boolean(override.visible),
  };
}

function titleCase(value: string): string {
  return value.replace(/[_-]+/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

function contactString(event: Record<string, any>): string {
  return [event.contact_name, event.contact_phone, event.contact_email]
    .filter((value) => value && String(value).trim())
    .join(' · ');
}

/** Builds all supported placeholders, including the legacy camelCase aliases. */
export function buildTokenValues(values: PersonalizationValues): Record<string, string> {
  const event = values.event || {};
  const guest = values.guest || {};
  const invitation = values.invitation || {};
  const schedules = Array.isArray(values.schedules) ? values.schedules : [];
  const fullName = String(guest.full_name || guest.fullName || [guest.first_name || guest.firstName, guest.last_name || guest.lastName].filter(Boolean).join(' ')).trim();
  const familyName = String(guest.family_name || guest.familyName || guest.family || '').trim();
  const programme = schedules
    .map((row) => [row.start_time || row.startTime, row.title || row.description].filter(Boolean).join(' '))
    .filter(Boolean)
    .join(' · ');
  const gallery = Array.isArray(event.gallery_images || event.galleryUrls)
    ? (event.gallery_images || event.galleryUrls).join(', ')
    : '';
  const tokens: Record<string, string> = {
    'event.title': String(event.title || ''),
    'event.category': String(event.category || event.category_name_en || event.categoryNameEn || ''),
    'event.celebrating_names': String(event.celebrating_names || event.celebratingNames || ''),
    'event.host_names': String(event.host_names || event.hostNames || event.organizer_name || event.organizerName || ''),
    'guest.full_name': fullName,
    'guest.family_name': familyName,
    'invitation.heading': String(invitation.heading || event.heading || ''),
    'invitation.message': String(invitation.message || event.description || ''),
    'event.date': String(event.date || event.event_date || event.eventDate || ''),
    'event.start_time': String(event.start_time || event.startTime || ''),
    'event.end_time': String(event.end_time || event.endTime || ''),
    'event.venue': String(event.venue || event.venue_name || event.venueName || ''),
    'event.address': String(event.address || event.full_address || event.fullAddress || ''),
    'event.map_link': String(event.map_link || event.google_maps_url || event.googleMapsUrl || ''),
    'event.dress_code': String(event.dress_code || event.dressCode || ''),
    'event.rsvp_deadline': String(event.rsvp_deadline || event.rsvpDeadline || ''),
    'event.description': String(event.description || ''),
    'event.contact': contactString(event),
    'invitation.qr_code': String(invitation.qr_code || invitation.qrCode || invitation.qrCodeDataUrl || ''),
    'event.logo': String(event.logo || event.logo_url || event.organization_logo_url || ''),
    'event.main_photo': String(event.main_photo || event.main_image_url || event.mainImageUrl || ''),
    'event.gallery_images': gallery,
    'event.support_message': String(event.support_message || event.supportMessage || ''),
    'event.gift_info': String(event.gift_info || event.giftInfo || ''),
    'event.footer_notes': String(event.footer_notes || event.footerNotes || event.additional_instructions || ''),
    'event.programme': programme,
    // Aliases kept for the existing canvas renderer.
    'guest.name': fullName || 'Distinguished Guest',
    'guest.firstName': String(guest.first_name || guest.firstName || fullName.split(/\s+/)[0] || ''),
    'guest.family': familyName,
    'event.hosts': String(event.host_names || event.hostNames || event.organizer_name || event.organizerName || ''),
    'event.time': String(event.start_time || event.startTime || ''),
    'event.endTime': String(event.end_time || event.endTime || ''),
    'event.rsvpLink': String(invitation.rsvp_link || event.rsvp_link || event.rsvpLink || ''),
    'event.rsvp_link': String(invitation.rsvp_link || event.rsvp_link || event.rsvpLink || ''),
    'event.address_value': String(event.address || event.full_address || event.fullAddress || ''),
  };
  Object.entries(values.overrides || {}).forEach(([key, value]) => {
    tokens[key] = String(value ?? '');
  });
  return tokens;
}

export function resolveTokens(text: string | undefined, values: Record<string, string>): string {
  return String(text || '').replace(/{{\s*([\w.]+)\s*}}/g, (_match, key: string) => values[key] ?? '');
}

export interface TextFitResult {
  fontSize: number;
  lineCount: number;
  maxLines: number;
  overflow: boolean;
  resolved: string;
}

/** Deterministic estimate so long English/Kinyarwanda text never silently collides. */
export function fitFrameText(
  frame: TemplateFrame,
  values: Record<string, string>,
  viewport: FrameViewport = 'desktop',
  canvasWidthPx = 600,
): TextFitResult {
  const active = viewportFrame(frame, viewport);
  const resolved = resolveTokens(String(frame.content || ''), values);
  if (!TEXT_FRAME_TYPES.has(frame.type) || !resolved.trim()) {
    return { fontSize: active.fontSize, lineCount: 0, maxLines: active.maxLines, overflow: false, resolved };
  }
  const widthPx = Math.max(40, (active.width / 100) * canvasWidthPx - active.padding * 2);
  const heightPx = Math.max(16, (active.height / 100) * (canvasWidthPx * 1.4) - active.padding * 2);
  const words = resolved.split(/\s+/).filter(Boolean);
  const measure = (fontSize: number) => {
    const charsPerLine = Math.max(5, Math.floor(widthPx / Math.max(4, fontSize * 0.54)));
    let lines = 1;
    let column = 0;
    for (const word of words) {
      if (column === 0) {
        column = Math.min(word.length, charsPerLine);
        if (word.length > charsPerLine) lines += Math.ceil((word.length - charsPerLine) / charsPerLine);
      } else if (column + 1 + word.length <= charsPerLine) {
        column += word.length + 1;
      } else {
        lines += 1;
        column = Math.min(word.length, charsPerLine);
      }
    }
    return lines;
  };

  let fontSize = active.fontSize;
  let lineCount = measure(fontSize);
  const maxLines = Math.max(1, active.maxLines);
  if (active.autoFit) {
    while (lineCount > maxLines && fontSize > active.minFontSize) {
      fontSize = Math.max(active.minFontSize, fontSize - 1);
      lineCount = measure(fontSize);
    }
  }
  const lineHeightPx = fontSize * active.lineHeight;
  const heightOverflow = lineCount * lineHeightPx > heightPx + 1;
  return {
    fontSize,
    lineCount,
    maxLines,
    overflow: lineCount > maxLines || heightOverflow,
    resolved,
  };
}

// Canvas height is 5:7; a 600px-wide reference canvas is 840px tall. Keeping
// this shared with fitFrameText() makes overlap warnings and auto-arrangement
// use the same geometry as the renderer.
const CANVAS_REFERENCE_HEIGHT_PX = 840;
const heightPercent = (frame: TemplateFrame) => (frame.height / CANVAS_REFERENCE_HEIGHT_PX) * 100;

function overlaps(a: TemplateFrame, b: TemplateFrame): boolean {
  if (a.type === 'background' || b.type === 'background') return false;
  if (!TEXT_FRAME_TYPES.has(a.type) && !IMAGE_FRAME_TYPES.has(a.type)) return false;
  if (!TEXT_FRAME_TYPES.has(b.type) && !IMAGE_FRAME_TYPES.has(b.type)) return false;
  const left = Math.max(a.x, b.x);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const top = Math.max(a.y, b.y);
  const bottom = Math.min(a.y + heightPercent(a), b.y + heightPercent(b));
  if (right <= left || bottom <= top) return false;
  const area = (right - left) * (bottom - top);
  const smaller = Math.min(a.width * heightPercent(a), b.width * heightPercent(b));
  return smaller > 0 && area / smaller > 0.18;
}

/** Moves later overlapping content frames below earlier ones without changing their size. */
export function resolveFrameOverlaps(frames: TemplateFrame[]): TemplateFrame[] {
  const result = normalizeFrames(frames);
  for (let pass = 0; pass < 3; pass += 1) {
    for (let i = 1; i < result.length; i += 1) {
      for (let j = 0; j < i; j += 1) {
        if (!overlaps(result[i], result[j])) continue;
        const bottom = result[j].y + heightPercent(result[j]);
        const maxY = Math.max(0, 96 - heightPercent(result[i]));
        result[i] = { ...result[i], y: Number(Math.min(maxY, Math.max(result[i].y, bottom + 1)).toFixed(1)) };
      }
    }
  }
  return result;
}

/** Produces machine-checkable warnings for text fit, collisions and missing data. */
export function analyzeFrames(
  frames: TemplateFrame[],
  values: PersonalizationValues,
  viewport: FrameViewport = 'desktop',
): FrameValidationWarning[] {
  const tokens = buildTokenValues(values);
  const active = normalizeFrames(frames).filter((frame) => frame.visible).map((frame) => viewportFrame(frame, viewport));
  const warnings: FrameValidationWarning[] = [];
  active.forEach((frame) => {
    const fit = fitFrameText(frame, tokens, viewport);
    if (fit.overflow) {
      warnings.push({
        frameId: frame.id,
        code: 'text_overflow',
        message: `${frame.label} may not fit at ${fit.fontSize}px (${fit.lineCount}/${fit.maxLines} lines).`,
        viewport,
      });
    }
    if (frame.required && !fit.resolved.trim()) {
      warnings.push({
        frameId: frame.id,
        code: 'missing_value',
        message: `${frame.label} has no value yet.`,
        viewport,
      });
    }
  });
  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      if (overlaps(active[i], active[j])) {
        warnings.push({
          frameId: active[j].id,
          code: 'overlap',
          message: `${active[j].label} overlaps ${active[i].label}.`,
          viewport,
        });
      }
    }
  }
  return warnings;
}

/**
 * Creates a guest-specific copy. The master config is never mutated; only the
 * returned copy has resolved frame content and canvas elements.
 */
export function personalizeConfig(
  config: Record<string, any>,
  values: PersonalizationValues,
  viewport: FrameViewport = 'desktop',
): Record<string, any> {
  const categorySlug = String(config?.category_slug || config?.categorySlug || '');
  const frames = normalizeFrames(config?.frames?.length ? config.frames : elementsToFrames(config?.elements || [], categorySlug));
  const tokens = buildTokenValues(values);
  const personalizedFrames = frames.map((frame) => {
    const fit = fitFrameText(frame, tokens, viewport);
    const resolved = resolveTokens(String(frame.content || ''), tokens);
    return {
      ...frame,
      content: resolved || frame.content,
      fontSize: TEXT_FRAME_TYPES.has(frame.type) ? fit.fontSize : frame.fontSize,
      personalized: true,
    };
  });
  return {
    ...config,
    frames: personalizedFrames,
    elements: framesToElements(personalizedFrames),
    schemaVersion: TEMPLATE_FRAME_SCHEMA_VERSION,
    personalizedAt: new Date().toISOString(),
  };
}

/** Ensures an older layout/config has a complete frame set without changing its elements. */
export function withUniversalFrames(
  config: Record<string, any>,
  categorySlug = '',
): Record<string, any> {
  const normalized = normalizeFrames(config?.frames);
  const frames = normalized.length
    ? normalized
    : elementsToFrames(config?.elements || [], categorySlug);
  const existingElements = Array.isArray(config?.elements) ? [...config.elements] : [];
  const elementIds = new Set(existingElements.map((element: any) => String(element?.id || '')));
  // Every frame gets a canvas element, including hidden optional frames, so it
  // can be selected, edited and persisted from the three-panel editor.
  for (const element of framesToElements(frames)) {
    if (!elementIds.has(String(element.id))) {
      existingElements.push(element);
      elementIds.add(String(element.id));
    }
  }
  return {
    ...config,
    frames,
    elements: existingElements,
    schemaVersion: TEMPLATE_FRAME_SCHEMA_VERSION,
    frameEngineVersion: 1,
  };
}

export function frameLibrary() {
  return (Object.keys(FRAME_DEFAULTS) as TemplateFrameType[]).map((type) => ({
    type,
    bindingKey: FRAME_DEFAULTS[type].bindingKey,
    label: FRAME_DEFAULTS[type].label,
    labelRw: FRAME_DEFAULTS[type].labelRw,
    defaults: FRAME_DEFAULTS[type],
  }));
}

export function frameTypeLabel(type: TemplateFrameType): string {
  return FRAME_DEFAULTS[type]?.label || titleCase(type);
}
