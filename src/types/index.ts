export type Language = 'en' | 'rw' | 'fr';

export interface AuthUser {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  country: string;
  preferredLanguage: Language;
  status: string;
  mustChangePassword: boolean;
  roles: string[];
  permissions: string[];
  organizationId: number | null;
  organizationName: string | null;
  organizationRole: string | null;
}

export interface EventSubcategory {
  id: number;
  category_id: number;
  slug: string;
  name_en: string;
  name_rw: string;
  description_en?: string | null;
  description_rw?: string | null;
  icon_name: string;
  image_url?: string | null;
  is_active?: number;
  sort_order?: number;
  event_count?: number;
  translations?: {
    en: { name: string; description: string | null };
    rw: { name: string; description: string | null };
  };
}

export interface EventCategory {
  id: number;
  slug: string;
  name_en: string;
  name_rw: string;
  description_en?: string | null;
  description_rw?: string | null;
  icon_name: string;
  image_url?: string | null;
  is_custom?: number;
  created_by_organization_id?: number | null;
  created_by_organization_name?: string | null;
  review_status?: 'approved' | 'pending' | 'rejected';
  is_active?: number;
  sort_order?: number;
  event_count?: number;
  template_count?: number;
  translations?: {
    en: { name: string; description: string | null };
    rw: { name: string; description: string | null };
  };
  subcategories?: EventSubcategory[];
}

export interface SubscriptionPlan {
  id: number;
  code: string;
  name_en: string;
  name_rw: string;
  description_en: string;
  description_rw: string;
  price_rwf: number;
  duration_days: number;
  event_limit: number;
  invitation_limit: number;
  storage_limit_mb: number;
  team_member_limit: number;
  features: string[];
  is_active?: number;
}

import type { TemplateFrame } from '../../shared/templateFrames';

export type DesignerElementType =
  | 'text'
  | 'divider'
  | 'badge'
  | 'event-meta'
  | 'rsvp-cta'
  | 'image'
  | 'shape'
  | 'schedule'
  | 'qr';

export interface DesignerElement {
  id: string;
  type: DesignerElementType;
  label: string;
  text?: string;
  imageUrl?: string;
  x: number;
  y: number;
  width: number;
  height?: number;
  fontSize: number;
  fontWeight: string;
  fontFamily: string;
  color: string;
  backgroundColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  shadow?: boolean;
  align: 'left' | 'center' | 'right';
  opacity?: number;
  lineHeight?: number;
  letterSpacing?: number;
  padding?: number;
  zIndex?: number;
  rotation?: number;
  objectFit?: 'cover' | 'contain';
  focalX?: number;
  focalY?: number;
  locked?: boolean;
  hidden?: boolean;
  frameId?: string;
  frameType?: string;
  bindingKey?: string;
  overflow?: 'wrap' | 'clip' | 'autofit';
  autoFit?: boolean;
  minFontSize?: number;
  maxLines?: number;
  responsive?: Record<string, any>;
}

export interface TemplateLayoutConfig {
  motif: string;
  frameStyle: string;
  alignment: 'center' | 'left';
  headerKicker: string;
  headerKickerRw?: string;
  defaultHeadline: string;
  defaultSubheadline: string;
  defaultBody: string;
  accentShape: string;
  themePreset?: string;
  decorativeScript?: boolean;
  backgroundColor?: string;
  primaryColor?: string;
  secondaryColor?: string;
  backgroundImageUrl?: string;
  schemaVersion?: number;
  visual?: {
    variant?: string;
    frame?: string;
    ornament?: string;
    divider?: string;
    pattern?: string;
    header?: string;
    footer?: string;
    badgeText?: string;
    scriptHeadline?: boolean;
    compactHeadline?: boolean;
  };
  elements: DesignerElement[];
  frames?: TemplateFrame[];
  frameEngineVersion?: number;
}

export interface InvitationTemplate {
  id: number;
  slug: string;
  name: string;
  category_slug: string;
  description_en: string;
  description_rw: string;
  preview_image_url: string | null;
  primary_color: string;
  secondary_color: string;
  background_color: string;
  text_color: string;
  font_heading: string;
  font_body: string;
  tier: 'free' | 'premium';
  layout_config: TemplateLayoutConfig;
  isFavorite?: boolean;
  is_active?: number;
  collection_slug?: string | null;
  style?: string | null;
  design_variant?: string | null;
  usage_count?: number;
  frameCount?: number;
  sort_order?: number;
}

export interface EventItem {
  id: number;
  organization_id: number;
  category_id: number | null;
  subcategory_id?: number | null;
  category_name_en?: string;
  category_name_rw?: string;
  subcategory_name_en?: string;
  subcategory_name_rw?: string;
  category_details_json?: string | null;
  title: string;
  slug: string;
  description: string;
  organizer_name: string;
  main_image_url: string | null;
  event_date: string;
  start_time: string;
  end_time: string;
  timezone: string;
  venue_name: string;
  full_address: string;
  google_maps_url: string;
  contact_name: string;
  contact_phone: string;
  contact_email: string;
  event_website: string;
  dress_code: string;
  additional_instructions: string;
  privacy: 'public' | 'invite_only' | 'private';
  status: 'draft' | 'published' | 'archived' | 'completed';
  rsvp_deadline: string | null;
  max_capacity: number;
  allow_maybe_rsvp: number | boolean;
  contributions_enabled: number | boolean;
  contribution_target_rwf: number;
  contribution_instructions: string;
  rsvp_enabled?: number | boolean;
  default_max_attendees?: number;
  allow_accompanying_guests?: number | boolean;
  require_accompanying_names?: number | boolean;
  require_rsvp_phone?: number | boolean;
  allow_rsvp_updates?: number | boolean;
  show_qr_after_confirmation?: number | boolean;
  enable_checkin?: number | boolean;
  enable_downloadable_invitation?: number | boolean;
  enable_programme?: number | boolean;
  enable_gallery?: number | boolean;
  enable_countdown?: number | boolean;
  enable_directions?: number | boolean;
  gallery_urls_json?: string | null;
  guest_count?: number;
  invitation_count?: number;
  accepted_count?: number;
  checkin_count?: number;
}

export interface GuestGroupItem {
  id: number;
  event_id: number;
  name: string;
  description: string | null;
  default_max_attendees: number | null;
}

export interface GuestItem {
  id: number;
  event_id: number;
  group_id: number | null;
  group_name?: string | null;
  group_default_max_attendees?: number | null;
  first_name: string;
  last_name: string;
  phone: string | null;
  email: string | null;
  family_name: string | null;
  accompanying_guests_allowed: number;
  authorized_guest_count?: number;
  special_notes: string | null;
  reference_code: string;
  invitation_id?: number | null;
  public_token?: string | null;
  invitation_status?: string | null;
  rsvp_response?: string | null;
  attendee_count?: number | null;
  accompanying_count?: number | null;
  dietary_preferences?: string | null;
  message_to_organizer?: string | null;
  checked_in_count?: number;
}

export interface RsvpDashboardMetrics {
  totalInvitations: number;
  totalInvitedGuests: number;
  confirmedInvitations: number;
  confirmedAttendees: number;
  declinedInvitations: number;
  maybeResponses: number;
  pendingResponses: number;
  totalAccompanyingGuests: number;
  expectedAttendance: number;
  actualCheckedInAttendance: number;
}

export interface RsvpDashboardRow {
  id: number;
  event_id: number;
  guest_id: number;
  first_name: string;
  last_name: string;
  phone: string | null;
  email: string | null;
  family_name: string | null;
  group_name: string | null;
  reference_code: string;
  public_token: string;
  invitation_status: string;
  authorized_guest_count: number;
  rsvp_id: number | null;
  rsvp_response: 'accepted' | 'declined' | 'maybe' | null;
  attendee_count: number | null;
  accompanying_count: number | null;
  accompanying_names: string | null;
  accompanying_guests: string[];
  dietary_preferences: string | null;
  message_to_organizer: string | null;
  guest_phone: string | null;
  responded_at: string | null;
  qr_token: string | null;
  qr_status: string | null;
  checked_in_count: number | null;
  checked_in_at: string | null;
  history_count: number;
}

export interface RsvpHistoryEntry {
  id: number;
  invitation_id: number;
  previous_response: string | null;
  new_response: string;
  previous_count: number | null;
  new_count: number;
  changed_by: string;
  notes: string | null;
  changed_at: string;
}

export type { TemplateFrame, TemplateFrameType, FrameViewport } from '../../shared/templateFrames';
