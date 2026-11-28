import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import {
  AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp, Copy, Download, Eye, FileText,
  Heart, Image as ImageIcon, Layers, Lock, Minus, Monitor, Palette, Plus, Redo2, Save,
  Smartphone, Sparkles, Trash2, Type, Undo2, Unlock, Upload, Users, EyeOff, X, Printer, Grid2X2,
} from 'lucide-react';
import { InvitationCanvas } from '../../components/InvitationCanvas';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/EmptyState';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { designerStrings, marketplaceStrings } from '../../locales/marketplace';
import { apiRequest } from '../../services/api';
import type { DesignerElement, DesignerElementType, EventItem, InvitationTemplate, TemplateLayoutConfig } from '../../types';
import { INVITATION_THEMES } from '../../utils/invitationThemes';
import {
  analyzeFrames,
  buildTokenValues,
  createFrame,
  frameLibrary,
  framesToElements,
  normalizeFrames,
  resolveFrameOverlaps,
  syncFramesFromElements,
  withUniversalFrames,
  type TemplateFrame,
  type TemplateFrameType,
} from '../../../shared/templateFrames';

type LeftTab = 'templates' | 'frames' | 'text' | 'photos' | 'colors' | 'decor' | 'event' | 'layers' | 'personalize';

const INITIAL_CONFIG_RAW: TemplateLayoutConfig = {
  motif: 'royal_seal',
  frameStyle: 'double-gold',
  alignment: 'center',
  headerKicker: 'SPECIAL INVITATION',
  defaultHeadline: 'Celebration Title',
  defaultSubheadline: 'Warmly invites you',
  defaultBody: 'Join us to celebrate this special occasion in Kigali.',
  accentShape: 'wax-seal',
  themePreset: 'ivory-champagne',
  backgroundColor: '#FAF8F2',
  primaryColor: '#172554',
  secondaryColor: '#D4AF37',
  schemaVersion: 2,
  elements: [
    { id: 'el-kicker', type: 'text', label: 'Kicker', text: 'SPECIAL INVITATION', x: 12, y: 13, width: 76, fontSize: 11, fontWeight: '600', fontFamily: 'Inter', color: '#D4AF37', align: 'center', zIndex: 1 },
    { id: 'el-title', type: 'text', label: 'Headline', text: '{{event.title}}', x: 10, y: 24, width: 80, fontSize: 38, fontWeight: '600', fontFamily: 'Playfair Display', color: '#172554', align: 'center', zIndex: 2 },
    { id: 'el-div', type: 'divider', label: 'Divider', x: 34, y: 39, width: 32, fontSize: 12, fontWeight: '400', fontFamily: 'Inter', color: '#D4AF37', align: 'center', zIndex: 3 },
    { id: 'el-body', type: 'text', label: 'Message', text: '{{event.description}}', x: 12, y: 46, width: 76, fontSize: 14, fontWeight: '400', fontFamily: 'Inter', color: '#1F2937', align: 'center', zIndex: 4 },
    { id: 'el-meta', type: 'event-meta', label: 'Date & Venue', x: 12, y: 64, width: 76, fontSize: 13, fontWeight: '500', fontFamily: 'Inter', color: '#172554', align: 'center', zIndex: 5 },
  ],
};

const INITIAL_CONFIG = withUniversalFrames(INITIAL_CONFIG_RAW, 'custom') as TemplateLayoutConfig;

const FONT_OPTIONS = ['Playfair Display', 'Inter', 'Great Vibes', 'JetBrains Mono', 'Cormorant Garamond', 'Plus Jakarta Sans'];
const FRAME_OPTIONS = ['double-gold', 'imigongo-border', 'arch-frame', 'minimal-hairline', 'dark-frame', 'agaseke-weave', 'none'];
const BACKGROUND_SWATCHES = ['#FAF8F2', '#FFFFFF', '#111111', '#172554', '#FDF6F7', '#124B3A', '#853F2B', '#F7F4EA'];

function newElement(type: DesignerElementType, label: string, overrides: Partial<DesignerElement> = {}): DesignerElement {
  return {
    id: `el-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    label,
    x: 12,
    y: 30,
    width: 76,
    fontSize: 14,
    fontWeight: '400',
    fontFamily: 'Inter',
    color: '#172554',
    align: 'center',
    zIndex: 10,
    ...overrides,
  };
}

/** Fills the saved design with real event and guest data using stable merge tokens. */
function personalizeDesign(config: TemplateLayoutConfig): TemplateLayoutConfig {
  const has = (id: string) => config.elements.some((el) => el.id === id);
  const elements = config.elements.map((el) => {
    if (el.id === 'el-title' || el.label.toLowerCase().includes('headline')) {
      return { ...el, text: '{{event.title}}' };
    }
    if (el.id === 'el-body' || el.label.toLowerCase().includes('message')) {
      return { ...el, text: '{{event.description}}' };
    }
    if (el.id === 'el-meta') {
      return { ...el, type: 'event-meta' as const, text: undefined };
    }
    return el;
  });
  const additions: DesignerElement[] = [];
  const add = (el: DesignerElement) => {
    if (!has(el.id)) additions.push(el);
  };
  add(newElement('text', 'Guest', { id: 'el-guest', text: '{{guest.full_name}}', x: 12, y: 18, width: 76, fontSize: 13, fontWeight: '600', color: '#D4AF37', zIndex: 2 }));
  add(newElement('text', 'Hosts', { id: 'el-hosts', text: 'Hosted by {{event.host_names}}', x: 12, y: 35, width: 76, fontSize: 12, zIndex: 3 }));
  add(newElement('text', 'Address', { id: 'el-address', text: '{{event.address}}', x: 12, y: 70, width: 76, fontSize: 11, zIndex: 6 }));
  add(newElement('schedule', 'Programme', { id: 'el-programme', text: 'Programme', x: 12, y: 75, width: 76, fontSize: 11, zIndex: 7 }));
  add(newElement('text', 'Dress code', { id: 'el-dress', text: 'Dress code: {{event.dress_code}}', x: 12, y: 84, width: 76, fontSize: 10, zIndex: 8 }));
  add(newElement('rsvp-cta', 'RSVP', { id: 'el-rsvp', text: 'Kindly RSVP by {{event.rsvp_deadline}} · {{event.rsvp_link}}', x: 12, y: 89, width: 76, fontSize: 10, zIndex: 9 }));
  return withUniversalFrames({
    ...config,
    schemaVersion: 3,
    elements: [...elements, ...additions],
  }, String((config as any).category_slug || (config as any).categorySlug || '')) as TemplateLayoutConfig;
}

function framePatchFromElement(patch: Partial<DesignerElement>): Partial<TemplateFrame> {
  const result: Record<string, any> = {};
  const keys: Array<keyof TemplateFrame> = [
    'x', 'y', 'width', 'height', 'fontSize', 'fontWeight', 'fontFamily', 'color',
    'align', 'lineHeight', 'letterSpacing', 'rotation', 'padding', 'borderWidth',
    'borderColor', 'borderRadius', 'backgroundColor', 'zIndex', 'locked',
  ];
  for (const key of keys) {
    if ((patch as any)[key] !== undefined) result[key as string] = (patch as any)[key];
  }
  if (patch.hidden !== undefined) result.visible = !patch.hidden;
  if (patch.text !== undefined) result.content = patch.text || '';
  if (patch.imageUrl !== undefined) result.content = patch.imageUrl || '';
  if (patch.overflow !== undefined) result.overflow = patch.overflow;
  if (patch.autoFit !== undefined) result.autoFit = patch.autoFit;
  if (patch.minFontSize !== undefined) result.minFontSize = patch.minFontSize;
  if (patch.maxLines !== undefined) result.maxLines = patch.maxLines;
  return result as Partial<TemplateFrame>;
}

function PanelButton({
  icon: Icon, label, onClick, disabled,
}: {
  icon: React.ElementType;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center gap-3 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2.5 text-left text-[13px] font-medium text-[#1F2937] hover:border-[#D4AF37] hover:bg-[#FAF8F2] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
    >
      <Icon className="h-4 w-4 shrink-0 text-[#9A7B2C]" aria-hidden="true" /> {label}
    </button>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">{children}</span>;
}

export function InvitationDesignerPage() {
  const { eventId: paramEventId } = useParams<{ eventId?: string }>();
  const [searchParams] = useSearchParams();
  const templateSlugParam = searchParams.get('template');
  const queryClient = useQueryClient();
  const { lang } = useLanguage();
  const { showToast } = useToast();
  const s = designerStrings(lang);
  const market = marketplaceStrings(lang);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const [selectedEventId, setSelectedEventId] = useState(paramEventId || '');
  const [config, setConfig] = useState<TemplateLayoutConfig>(INITIAL_CONFIG);
  const configRef = useRef<TemplateLayoutConfig>(INITIAL_CONFIG);
  const baselineRef = useRef<string>(JSON.stringify(INITIAL_CONFIG));
  const dirtyRef = useRef(false);
  const [activeTemplateId, setActiveTemplateId] = useState<number | null>(null);
  const [leftTab, setLeftTab] = useState<LeftTab>('templates');
  const [deviceMode, setDeviceMode] = useState<'desktop' | 'mobile' | 'print'>('desktop');
  const [zoom, setZoom] = useState(100);
  const [showGuides, setShowGuides] = useState(true);
  const [frameSearch, setFrameSearch] = useState('');
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [history, setHistory] = useState<TemplateLayoutConfig[]>([]);
  const [redoStack, setRedoStack] = useState<TemplateLayoutConfig[]>([]);
  const lastCommitRef = useRef<{ key: string | null; at: number }>({ key: null, at: 0 });
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState('');
  const [designLoadedFor, setDesignLoadedFor] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [guestName, setGuestName] = useState('Distinguished Guest');
  const [templateSearch, setTemplateSearch] = useState('');
  const [snapshotName, setSnapshotName] = useState('');
  const [textLanguage, setTextLanguage] = useState<'en' | 'rw'>('en');
  const [uploading, setUploading] = useState(false);

  const { data: eventsData } = useQuery({
    queryKey: ['events-list', 'all'],
    queryFn: () => apiRequest<{ events: EventItem[] }>('/api/events?status=all'),
  });

  const { data: templatesData } = useQuery({
    queryKey: ['designer-templates', templateSearch],
    queryFn: () =>
      apiRequest<{ templates: InvitationTemplate[] }>(
        `/api/templates?sort=popular${templateSearch.trim() ? `&search=${encodeURIComponent(templateSearch.trim())}` : ''}`,
      ),
  });

  const { data: mediaData, refetch: refetchMedia } = useQuery({
    queryKey: ['org-media'],
    queryFn: () => apiRequest<{ media: Array<{ id: number; url: string; original_name: string }> }>('/api/media'),
  });

  const { data: eventDetail } = useQuery({
    queryKey: ['designer-event', selectedEventId],
    queryFn: () => apiRequest<{ event: Record<string, any>; schedules: Array<Record<string, any>> }>(`/api/events/${selectedEventId}`),
    enabled: Boolean(selectedEventId),
  });

  const { data: invitationsData } = useQuery({
    queryKey: ['designer-invitations', selectedEventId],
    queryFn: () =>
      apiRequest<{ invitations: Array<{ id: number; first_name: string; last_name: string; family_name?: string; reference_code: string }> }>(
        `/api/invitations/event/${selectedEventId}`,
      ),
    enabled: Boolean(selectedEventId),
  });

  const { data: snapshotsData } = useQuery({
    queryKey: ['design-snapshots', selectedEventId],
    queryFn: () => apiRequest<{ snapshots: Array<{ id: number; name: string; created_at: string }> }>(`/api/designer/${selectedEventId}/snapshots`),
    enabled: Boolean(selectedEventId),
  });

  const events = eventsData?.events || [];
  const templates = templatesData?.templates || [];
  const selectedEvent = eventDetail?.event || events.find((e) => String(e.id) === selectedEventId) || null;
  const schedules = eventDetail?.schedules || [];
  const invitations = invitationsData?.invitations || [];
  const selectedEl = config.elements.find((el) => el.id === selectedElementId) || null;
  const activeTemplate = templates.find((t) => t.id === activeTemplateId) || null;

  useEffect(() => {
    if (!selectedEventId && events.length > 0) setSelectedEventId(String(events[0].id));
  }, [events, selectedEventId]);

  // Load the saved design before any query-param template is applied.
  useEffect(() => {
    if (!selectedEventId) return;
    setDesignLoadedFor('');
    void apiRequest<{ design: Record<string, any> | null }>(`/api/designer/${selectedEventId}`)
      .then((res) => {
        if (res.design?.config?.elements) {
          const normalized = withUniversalFrames(res.design.config, '') as TemplateLayoutConfig;
          const next = { ...normalized, schemaVersion: res.design.schemaVersion || normalized.schemaVersion || 3 } as TemplateLayoutConfig;
          setConfig(next);
          configRef.current = next;
          baselineRef.current = JSON.stringify(next);
          dirtyRef.current = false;
          setActiveTemplateId(res.design.templateId || null);
          setLastSaved(res.design.lastAutosavedAt ? String(res.design.lastAutosavedAt) : '');
        } else {
          const fresh = {
            ...INITIAL_CONFIG,
            elements: INITIAL_CONFIG.elements.map((el) => ({ ...el })),
            frames: normalizeFrames(INITIAL_CONFIG.frames || []),
          } as TemplateLayoutConfig;
          setConfig(fresh);
          configRef.current = fresh;
          baselineRef.current = JSON.stringify(fresh);
          dirtyRef.current = false;
          setActiveTemplateId(null);
        }
        setSelectedElementId(null);
        setHistory([]);
        setRedoStack([]);
        setDesignLoadedFor(selectedEventId);
      })
      .catch((error: Error) => showToast(error.message, 'error'));
  }, [selectedEventId, showToast]);

  useEffect(() => {
    if (!templateSlugParam || !templates.length || designLoadedFor !== selectedEventId) return;
    const match = templates.find((t) => t.slug === templateSlugParam);
    if (match) {
      applyTemplate(match, false);
      showToast(s.templateApplied, 'success');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateSlugParam, templates, designLoadedFor, selectedEventId]);

  useEffect(() => {
    if (!invitations.length || guestName !== 'Distinguished Guest') return;
    const first = invitations[0];
    setGuestName([first.first_name, first.last_name].filter(Boolean).join(' '));
  }, [invitations, guestName]);

  // Autosave runs on a stable interval and only writes when something changed.
  useEffect(() => {
    if (!selectedEventId) return;
    const timer = window.setInterval(() => {
      if (dirtyRef.current) void saveDesign(false, true);
    }, 20000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEventId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (!typing && (e.key === 'Delete' || e.key === 'Backspace') && selectedElementId) {
        e.preventDefault();
        deleteElement(selectedElementId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, redoStack, selectedElementId]);

  const commitConfig = (next: TemplateLayoutConfig, coalesceKey?: string) => {
    const now = Date.now();
    const shouldPush =
      !coalesceKey || lastCommitRef.current.key !== coalesceKey || now - lastCommitRef.current.at > 1500;
    if (shouldPush) {
      setHistory((prev) => [...prev.slice(-39), configRef.current]);
      setRedoStack([]);
    }
    lastCommitRef.current = { key: coalesceKey || null, at: now };
    setConfig(next);
    configRef.current = next;
    dirtyRef.current = true;
  };

  const handleUndo = () => {
    if (!history.length) return;
    const previous = history[history.length - 1];
    setRedoStack((prev) => [...prev, configRef.current]);
    setHistory((prev) => prev.slice(0, -1));
    setConfig(previous);
    configRef.current = previous;
    dirtyRef.current = true;
  };

  const handleRedo = () => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setHistory((prev) => [...prev, configRef.current]);
    setRedoStack((prev) => prev.slice(0, -1));
    setConfig(next);
    configRef.current = next;
    dirtyRef.current = true;
  };

  const updateElement = (id: string, patch: Partial<DesignerElement>, coalesceKey?: string) => {
    const current = configRef.current;
    const framePatch = framePatchFromElement(patch);
    const frames = normalizeFrames(current.frames || []).map((frame) =>
      frame.id === id || frame.id === current.elements.find((el) => el.id === id)?.frameId
        ? { ...frame, ...framePatch }
        : frame,
    );
    const next = {
      ...current,
      frames,
      elements: current.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)),
    };
    commitConfig(next, coalesceKey);
  };

  const addElement = (type: DesignerElementType, label: string, overrides: Partial<DesignerElement> = {}) => {
    const current = configRef.current;
    const maxZ = Math.max(0, ...current.elements.map((el) => el.zIndex || 0));
    const element = newElement(type, label, { ...overrides, zIndex: maxZ + 1 });
    const frameType: TemplateFrameType =
      type === 'image' ? 'main_photo'
        : type === 'qr' ? 'qr_code'
          : type === 'schedule' ? 'programme'
            : type === 'event-meta' ? 'event_details'
              : type === 'divider' ? 'decorative_divider'
                : type === 'rsvp-cta' ? 'rsvp_deadline'
                  : type === 'shape' ? 'decorative_shape'
                    : type === 'badge' ? 'event_category'
                      : 'footer_notes';
    const frame = createFrame(frameType, {
      id: element.id,
      label,
      content: element.text || element.imageUrl || '',
      x: element.x,
      y: element.y,
      width: element.width,
      height: element.height || 40,
      color: element.color,
      fontSize: element.fontSize,
      zIndex: maxZ + 1,
    }, maxZ);
    commitConfig({
      ...current,
      frames: [...normalizeFrames(current.frames || []), frame],
      elements: [...current.elements, { ...element, frameId: frame.id, frameType: frame.type, bindingKey: frame.bindingKey }],
    });
    setSelectedElementId(element.id);
  };

  const deleteElement = (id: string) => {
    const current = configRef.current;
    const element = current.elements.find((el) => el.id === id);
    const frameId = element?.frameId || id;
    commitConfig({
      ...current,
      frames: normalizeFrames(current.frames || []).filter((frame) => frame.id !== frameId),
      elements: current.elements.filter((el) => el.id !== id),
    });
    setSelectedElementId(null);
  };

  const duplicateElement = (el: DesignerElement) => {
    const current = configRef.current;
    const maxZ = Math.max(0, ...current.elements.map((item) => item.zIndex || 0));
    const copyId = `frame-${Date.now().toString(36)}`;
    const copy = { ...el, id: `el-${Date.now().toString(36)}`, frameId: copyId, label: `${el.label} copy`, x: Math.min(85, el.x + 3), y: Math.min(90, el.y + 3), zIndex: maxZ + 1 };
    const sourceFrame = normalizeFrames(current.frames || []).find((frame) => frame.id === (el.frameId || el.id));
    const frameCopy = sourceFrame ? { ...sourceFrame, id: copyId, x: copy.x, y: copy.y, zIndex: maxZ + 1 } : null;
    commitConfig({
      ...current,
      frames: [...normalizeFrames(current.frames || []), ...(frameCopy ? [frameCopy] : [])],
      elements: [...current.elements, copy],
    });
    setSelectedElementId(copy.id);
  };

  const moveLayer = (el: DesignerElement, direction: 1 | -1) => {
    const maxZ = Math.max(0, ...configRef.current.elements.map((item) => item.zIndex || 0));
    const target = Math.max(1, Math.min(maxZ, (el.zIndex || 1) + direction));
    updateElement(el.id, { zIndex: target });
  };

  const frames = useMemo(() => normalizeFrames(config.frames || []), [config.frames]);
  const selectedFrame = useMemo(
    () => frames.find((frame) => frame.id === (selectedEl?.frameId || selectedElementId)) || null,
    [frames, selectedEl, selectedElementId],
  );
  const frameLibraryItems = useMemo(() => frameLibrary(), []);
  const layoutWarnings = useMemo(() => {
    const tokens = buildTokenValues({
      event: {
        title: selectedEvent?.title,
        description: selectedEvent?.description,
        organizer_name: selectedEvent?.organizer_name,
        event_date: (selectedEvent as any)?.event_date,
        start_time: (selectedEvent as any)?.start_time,
        venue: (selectedEvent as any)?.venue_name,
        address: (selectedEvent as any)?.full_address,
      },
      guest: { full_name: guestName },
    });
    return {
      desktop: analyzeFrames(frames, {
        event: { title: tokens['event.title'], date: tokens['event.date'] },
        guest: { full_name: tokens['guest.full_name'] },
        invitation: { message: tokens['invitation.message'] },
      }, 'desktop'),
      mobile: analyzeFrames(frames, {
        event: { title: tokens['event.title'], date: tokens['event.date'] },
        guest: { full_name: tokens['guest.full_name'] },
        invitation: { message: tokens['invitation.message'] },
      }, 'mobile'),
    };
  }, [frames, guestName, selectedEvent]);

  const addFrame = (type: TemplateFrameType) => {
    const current = configRef.current;
    const maxZ = Math.max(0, ...frames.map((frame) => frame.zIndex), ...current.elements.map((el) => el.zIndex || 0));
    const frame = createFrame(type, {}, maxZ);
    const [element] = framesToElements([frame]);
    commitConfig({
      ...current,
      frames: [...frames, frame],
      elements: [...current.elements, { ...element, frameId: frame.id, frameType: frame.type } as DesignerElement],
    });
    setSelectedElementId(frame.id);
  };

  const updateFrame = (id: string, patch: Partial<TemplateFrame>) => {
    const current = configRef.current;
    const updated = normalizeFrames(current.frames || []).map((frame) => (frame.id === id ? { ...frame, ...patch } : frame));
    const frame = updated.find((item) => item.id === id);
    const elementPatch: Partial<DesignerElement> = {};
    if (frame) {
      (['x', 'y', 'width', 'height', 'fontSize', 'fontWeight', 'fontFamily', 'color', 'align', 'lineHeight',
        'letterSpacing', 'rotation', 'padding', 'borderWidth', 'borderColor', 'borderRadius',
        'backgroundColor', 'zIndex', 'locked'] as const).forEach((key) => {
        (elementPatch as any)[key] = (frame as any)[key];
      });
      elementPatch.hidden = !frame.visible;
      if (['logo', 'main_photo', 'gallery_images', 'qr_code'].includes(frame.type)) {
        elementPatch.imageUrl = frame.content || '';
      } else {
        elementPatch.text = frame.content || '';
      }
    }
    commitConfig({
      ...current,
      frames: updated,
      elements: current.elements.map((el) =>
        el.id === id || el.frameId === id ? { ...el, ...elementPatch } : el,
      ),
    });
  };

  const autoArrangeFrames = () => {
    const current = configRef.current;
    const arranged = resolveFrameOverlaps(frames);
    const positions = new Map(arranged.map((frame) => [frame.id, { x: frame.x, y: frame.y }]));
    const elements = current.elements.map((el) => {
      const position = positions.get(String(el.frameId || el.id));
      return position ? { ...el, ...position } : el;
    });
    commitConfig({ ...current, frames: arranged, elements });
    showToast(
      lang === 'rw' ? 'Ibyuma byahinduriwe kutavugana.' : lang === 'fr' ? 'Cadres réorganisés sans chevauchement.' : 'Frames arranged without overlaps.',
      'success',
    );
  };

  const applyTemplate = (tpl: InvitationTemplate, recordHistory = true) => {
    const next = personalizeDesign({
      ...tpl.layout_config,
      backgroundColor: tpl.background_color,
      primaryColor: tpl.primary_color,
      secondaryColor: tpl.secondary_color,
      schemaVersion: 3,
    });
    setActiveTemplateId(tpl.id);
    if (recordHistory) commitConfig(next);
    else {
      setConfig(next);
      configRef.current = next;
      dirtyRef.current = true;
    }
    setSelectedElementId(null);
    if (recordHistory) showToast(s.appliedTemplate, 'success');
  };

  const applyTheme = (themeId: string) => {
    const theme = INVITATION_THEMES.find((item) => item.id === themeId);
    if (!theme) return;
    const elements = configRef.current.elements.map((el) => {
      if (el.type === 'divider' || el.type === 'badge') return { ...el, color: theme.accentColor };
      if (el.type === 'event-meta' || el.type === 'schedule') return { ...el, color: theme.isDarkCard ? theme.textColor : theme.primaryColor };
      if (el.type === 'text') {
        if (el.id === 'el-kicker' || el.fontSize <= 12) return { ...el, color: theme.accentColor };
        return { ...el, color: theme.isDarkCard ? '#FFFFFF' : theme.textColor };
      }
      return el;
    });
    commitConfig({
      ...configRef.current,
      themePreset: themeId,
      backgroundColor: theme.cardBg,
      primaryColor: theme.primaryColor,
      secondaryColor: theme.accentColor,
      elements,
    });
  };

  const saveDesign = async (publish = false, autosave = false) => {
    if (!selectedEventId) {
      showToast(s.chooseEventFirst, 'error');
      return;
    }
    setSaving(true);
    try {
      const snapshot = withUniversalFrames(
        syncFramesFromElements(configRef.current, String((configRef.current as any).category_slug || '')),
        String((configRef.current as any).category_slug || ''),
      ) as TemplateLayoutConfig;
      setConfig(snapshot);
      configRef.current = snapshot;
      await apiRequest(`/api/designer/${selectedEventId}`, {
        method: 'POST',
        body: JSON.stringify({
          templateId: activeTemplateId,
          config: snapshot,
          isPublished: publish,
          isAutosave: autosave,
          schemaVersion: 3,
        }),
      });
      baselineRef.current = JSON.stringify(snapshot);
      dirtyRef.current = false;
      const stamp = new Date().toLocaleTimeString(lang === 'rw' ? 'rw-RW' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
      setLastSaved(stamp);
      if (!autosave) showToast(publish ? s.publishedInvitation : s.savedDraft, 'success');
      void queryClient.invalidateQueries({ queryKey: ['public-invite'] });
    } catch (error) {
      if (!autosave) showToast((error as Error).message || 'Could not save the design.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const photoUpload = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiRequest<{ media: { url: string } }>('/api/media/upload', { method: 'POST', body: fd });
      await refetchMedia();
      addElement('image', 'Photo', { imageUrl: res.media.url, x: 25, y: 12, width: 50, height: 110, borderRadius: 8 });
      showToast(s.photoUploaded, 'success');
    } catch (error) {
      showToast((error as Error).message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const exportCanvas = async (format: 'png' | 'pdf') => {
    if (!canvasRef.current) return;
    const previousSelection = selectedElementId;
    setSelectedElementId(null);
    await new Promise((resolve) => window.setTimeout(resolve, 90));
    try {
      const canvas = await html2canvas(canvasRef.current, { scale: 2, useCORS: true, backgroundColor: null });
      const fileName = (selectedEvent?.title || 'ubutumire-invitation').replace(/[^a-z0-9-]+/gi, '-').toLowerCase();
      if (format === 'png') {
        const link = document.createElement('a');
        link.download = `${fileName}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
      } else {
        const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const imageWidth = pageWidth - 80;
        const imageHeight = (canvas.height * imageWidth) / canvas.width;
        const scale = Math.min(1, (pageHeight - 80) / imageHeight);
        pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 40, 40, imageWidth * scale, imageHeight * scale);
        pdf.save(`${fileName}.pdf`);
      }
    } catch (error) {
      showToast((error as Error).message || 'Export failed.', 'error');
    } finally {
      setSelectedElementId(previousSelection);
    }
  };

  const snapshotMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/designer/${selectedEventId}/snapshots`, {
        method: 'POST',
        body: JSON.stringify({
          name: snapshotName.trim() || `Design copy ${new Date().toLocaleDateString()}`,
          config: configRef.current,
          templateId: activeTemplateId,
        }),
      }),
    onSuccess: () => {
      setSnapshotName('');
      showToast(s.designDuplicated, 'success');
      void queryClient.invalidateQueries({ queryKey: ['design-snapshots', selectedEventId] });
    },
    onError: (error: Error) => showToast(error.message, 'error'),
  });

  const restoreMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/api/designer/${selectedEventId}/snapshots/${id}/restore`, { method: 'POST' }),
    onSuccess: (data: { config: TemplateLayoutConfig }) => {
      const next = withUniversalFrames(data.config, '') as TemplateLayoutConfig;
      commitConfig(next);
      setSelectedElementId(null);
      showToast(s.designRestored, 'success');
    },
    onError: (error: Error) => showToast(error.message, 'error'),
  });

  const applyDesignLanguage = async (language: 'en' | 'rw') => {
    setTextLanguage(language);
    if (!activeTemplate) return;
    try {
      const { template } = await apiRequest<{ template: InvitationTemplate & { translations?: Array<{ language: string; customText: Record<string, string> }> } }>(
        `/api/public/templates/${activeTemplate.slug}`,
      );
      const translation = template.translations?.find((item) => item.language === language);
      if (!translation?.customText) return;
      const elements = configRef.current.elements.map((el) => {
        if (el.id === 'el-kicker') return { ...el, text: translation.customText.kicker || el.text };
        if (el.id === 'el-title' && String(el.text || '').indexOf('{{') === -1) {
          return { ...el, text: translation.customText.headline || el.text };
        }
        if (el.id === 'el-body' && String(el.text || '').indexOf('{{') === -1) {
          return { ...el, text: translation.customText.body || el.text };
        }
        return el;
      });
      commitConfig({ ...configRef.current, elements });
    } catch {
      // Custom text is always editable; translation is only a convenience.
    }
  };

  const tabs: Array<{ id: LeftTab; label: string; icon: React.ElementType }> = [
    { id: 'templates', label: s.templateTab, icon: Layers },
    { id: 'frames', label: lang === 'rw' ? 'Ibyuma by’ubutumire' : lang === 'fr' ? 'Cadres' : 'Frames', icon: Layers },
    { id: 'text', label: s.textTab, icon: Type },
    { id: 'photos', label: s.photosTab, icon: ImageIcon },
    { id: 'colors', label: s.colorsTab, icon: Palette },
    { id: 'decor', label: s.decorTab, icon: Sparkles },
    { id: 'event', label: s.eventTab, icon: FileText },
    { id: 'layers', label: s.layersTab, icon: Users },
    { id: 'personalize', label: s.personalizeTab, icon: Heart },
  ];

  const sortedLayers = useMemo(
    () => [...config.elements].sort((a, b) => (b.zIndex || 0) - (a.zIndex || 0)),
    [config.elements],
  );

  const inputClass =
    'w-full min-h-[36px] rounded-lg border border-[#E5E7EB] px-2.5 py-1.5 text-[13px] focus:outline-none focus:border-[#172554]';

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-8 lg:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-wider text-[#9A7B2C]">UBUTUMIRE PLUS</p>
          <h1 className="mt-1 font-serif text-2xl font-semibold text-[#172554]">{s.title}</h1>
          <p className="mt-1 text-[13px] text-[#6B7280]">
            {dirtyRef.current ? s.unsaved : lastSaved ? `${s.autosaved} ${lastSaved}` : s.saved}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            aria-label={s.selectEvent}
            className="min-h-[38px] max-w-[230px] rounded-lg border border-[#E5E7EB] bg-white px-3 text-[13px] text-[#172554] focus:outline-none focus:border-[#172554]"
          >
            {events.length === 0 ? (
              <option value="">{s.noEvents}</option>
            ) : (
              events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))
            )}
          </select>
          <button type="button" onClick={handleUndo} disabled={!history.length} title={s.undo} aria-label={s.undo} className="grid h-9 w-9 place-items-center rounded-lg border border-[#E5E7EB] text-[#172554] disabled:opacity-40 cursor-pointer">
            <Undo2 className="h-4 w-4" />
          </button>
          <button type="button" onClick={handleRedo} disabled={!redoStack.length} title={s.redo} aria-label={s.redo} className="grid h-9 w-9 place-items-center rounded-lg border border-[#E5E7EB] text-[#172554] disabled:opacity-40 cursor-pointer">
            <Redo2 className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => setPreviewOpen(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-3 text-[13px] font-semibold text-[#172554] hover:border-[#D4AF37] cursor-pointer">
            <Eye className="h-4 w-4" /> {market.preview}
          </button>
          <button type="button" onClick={() => void exportCanvas('png')} title={`${s.png} export`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-3 text-[13px] font-medium text-[#172554] hover:border-[#D4AF37] cursor-pointer">
            <Download className="h-4 w-4" /> {s.png}
          </button>
          <button type="button" onClick={() => void exportCanvas('pdf')} title={`${s.pdf} export`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-3 text-[13px] font-medium text-[#172554] hover:border-[#D4AF37] cursor-pointer">
            <Download className="h-4 w-4" /> {s.pdf}
          </button>
          <button type="button" onClick={() => void saveDesign(false)} disabled={saving} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#172554] px-3 text-[13px] font-semibold text-[#172554] hover:bg-[#FAF8F2] disabled:opacity-60 cursor-pointer">
            <Save className="h-4 w-4" /> {saving ? s.saving : s.saveDraft}
          </button>
          <button type="button" onClick={() => void saveDesign(true)} disabled={saving} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#172554] px-4 text-[13px] font-semibold text-white hover:bg-[#0F1B3D] disabled:opacity-60 cursor-pointer">
            {s.publish}
          </button>
        </div>
      </div>

      {!selectedEventId && (
        <div className="mt-8">
          <EmptyState title={s.chooseEventFirst} description={s.noEvents} />
        </div>
      )}

      {selectedEventId && (
        <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-[270px_minmax(0,1fr)_290px]">
          {/* Left panel */}
          <aside className="rounded-xl border border-[#E5E7EB] bg-white">
            <div className="grid grid-cols-4 border-b border-[#E5E7EB]">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLeftTab(tab.id)}
                  title={tab.label}
                  aria-label={tab.label}
                  aria-pressed={leftTab === tab.id}
                  className={`flex min-h-[52px] flex-col items-center justify-center gap-1 text-[10px] font-medium cursor-pointer ${
                    leftTab === tab.id ? 'border-b-2 border-[#D4AF37] text-[#172554] bg-[#FAF8F2]' : 'text-[#6B7280] hover:text-[#172554]'
                  }`}
                >
                  <tab.icon className="h-4 w-4" aria-hidden="true" />
                  <span className="truncate max-w-[62px]">{tab.label}</span>
                </button>
              ))}
            </div>

            <div className="max-h-[650px] space-y-2 overflow-y-auto p-3">
              {leftTab === 'templates' && (
                <>
                  <input
                    type="search"
                    value={templateSearch}
                    onChange={(e) => setTemplateSearch(e.target.value)}
                    placeholder={s.searchTemplates}
                    aria-label={s.searchTemplates}
                    className={inputClass}
                  />
                  {templates.length === 0 && <p className="px-1 py-3 text-[12px] text-[#6B7280]">{s.noEvents}</p>}
                  {templates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      className="flex w-full items-center gap-3 rounded-lg border border-[#E5E7EB] p-2 text-left hover:border-[#D4AF37] cursor-pointer"
                    >
                      <span
                        className="h-12 w-9 shrink-0 rounded border border-black/10"
                        style={{ backgroundColor: tpl.background_color, borderColor: tpl.secondary_color }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold text-[#172554]">{tpl.name}</span>
                        <span className="block truncate text-[11px] capitalize text-[#6B7280]">
                          {tpl.collection_slug?.replace(/-/g, ' ') || tpl.category_slug.replace(/-/g, ' ')} · {tpl.tier === 'free' ? market.free : market.premium}
                        </span>
                      </span>
                      {tpl.isFavorite && <Heart className="h-3.5 w-3.5 fill-[#A85D70] text-[#A85D70]" />}
                    </button>
                  ))}
                </>
              )}

              {leftTab === 'frames' && (
                <>
                  <p className="px-1 text-[11px] leading-relaxed text-[#6B7280]">
                    {lang === 'rw'
                      ? 'Hitamo ubwoko bw’ikadiri hanyuma uhindure ibirimo n’imiterere yayo.'
                      : lang === 'fr'
                        ? 'Choisissez un cadre, puis modifiez son contenu et son style.'
                        : 'Choose a frame type, then edit its content and styling in the right panel.'}
                  </p>
                  <input
                    type="search"
                    value={frameSearch}
                    onChange={(e) => setFrameSearch(e.target.value)}
                    placeholder={lang === 'rw' ? 'Shakisha ibyuma…' : lang === 'fr' ? 'Rechercher des cadres…' : 'Search frames…'}
                    aria-label="Search frames"
                    className={inputClass}
                  />
                  <div className="space-y-1">
                    {frameLibraryItems
                      .filter((item) => `${item.label} ${item.bindingKey}`.toLowerCase().includes(frameSearch.toLowerCase()))
                      .map((item) => (
                        <div key={item.type} className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] px-2.5 py-2">
                          <span className="min-w-0">
                            <span className="block truncate text-[12px] font-medium text-[#172554]">
                              {lang === 'rw' && item.labelRw ? item.labelRw : item.label}
                            </span>
                            <span className="block truncate font-mono text-[10px] text-[#9A7B2C]">{`{{${item.bindingKey}}}`}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => addFrame(item.type)}
                            aria-label={`Add ${item.label}`}
                            className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-[#D4AF37] text-[#9A7B2C] hover:bg-[#FAF8F2] cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                  </div>
                  <div className="mt-4 border-t border-[#E5E7EB] pt-3">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
                      {lang === 'rw' ? 'Ibyuma biri ku kadi' : lang === 'fr' ? 'Cadres sur le canevas' : 'Frames on canvas'}
                    </p>
                    {frames.map((frame) => (
                      <div key={frame.id} className="flex items-center justify-between gap-2 rounded-md px-1 py-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedElementId(frame.id)}
                          className={`min-w-0 flex-1 truncate text-left text-[12px] cursor-pointer ${
                            selectedElementId === frame.id ? 'font-semibold text-[#172554]' : 'text-[#4B5563]'
                          }`}
                        >
                          {frame.label}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateFrame(frame.id, { visible: !frame.visible })}
                          aria-label={`${frame.visible ? 'Hide' : 'Show'} ${frame.label}`}
                          className="text-[#6B7280] hover:text-[#172554] cursor-pointer"
                        >
                          {frame.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    ))}
                  </div>
                  <PanelButton
                    icon={Sparkles}
                    label={lang === 'rw' ? 'Hindura ibyuma birenze' : lang === 'fr' ? 'Réorganiser les cadres' : 'Auto-arrange overlapping frames'}
                    onClick={autoArrangeFrames}
                    disabled={![...layoutWarnings.desktop, ...layoutWarnings.mobile].some((warning) => warning.code === 'overlap')}
                  />
                  {(layoutWarnings.desktop.length > 0 || layoutWarnings.mobile.length > 0) && (
                    <div className="mt-3 rounded-lg border border-[#F3C9C9] bg-[#FFF7F7] p-2 text-[11px] text-[#8B2E2E]">
                      {Array.from(new Set([...layoutWarnings.desktop, ...layoutWarnings.mobile].map((warning) => warning.message)))
                        .slice(0, 3)
                        .map((message, index) => (
                          <p key={`${index}-${message}`}>• {message}</p>
                        ))}
                    </div>
                  )}
                </>
              )}

              {leftTab === 'text' && (
                <>
                  <PanelButton icon={Type} label={s.addHeading} onClick={() => addElement('text', 'Heading', { text: '{{event.title}}', fontSize: 34, fontWeight: '600', fontFamily: 'Playfair Display', y: 28 })} />
                  <PanelButton icon={Type} label={s.addSubheading} onClick={() => addElement('text', 'Subheading', { text: '{{event.hosts}}', fontSize: 16, fontWeight: '500', y: 34 })} />
                  <PanelButton icon={Type} label={s.addBody} onClick={() => addElement('text', 'Body paragraph', { text: '{{event.description}}', fontSize: 13, y: 48 })} />
                  <PanelButton icon={FileText} label={s.autoFill} onClick={() => commitConfig(personalizeDesign(configRef.current))} />
                </>
              )}

              {leftTab === 'photos' && (
                <>
                  <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-[#D4AF37] bg-[#FAF8F2] px-3 py-6 text-center">
                    <Upload className="h-5 w-5 text-[#9A7B2C]" aria-hidden="true" />
                    <span className="text-[13px] font-semibold text-[#172554]">{uploading ? s.saving : s.uploadPhoto}</span>
                    <span className="text-[11px] text-[#6B7280]">{s.photoHint}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        void photoUpload(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(mediaData?.media || []).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => addElement('image', 'Photo', { imageUrl: item.url, x: 25, y: 12, width: 50, height: 110, borderRadius: 6 })}
                        className="overflow-hidden rounded-lg border border-[#E5E7EB] hover:border-[#D4AF37] cursor-pointer"
                        title={item.original_name}
                      >
                        <img src={item.url} alt={item.original_name} className="h-16 w-full object-cover" />
                      </button>
                    ))}
                  </div>
                  {(mediaData?.media || []).length === 0 && <p className="text-[12px] text-[#6B7280]">{s.photoHint}</p>}
                </>
              )}

              {leftTab === 'colors' && (
                <>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">{market.style}</p>
                  <div className="grid grid-cols-1 gap-2">
                    {INVITATION_THEMES.map((theme) => (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => applyTheme(theme.id)}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left cursor-pointer ${
                          config.themePreset === theme.id ? 'border-[#D4AF37] bg-[#FAF8F2]' : 'border-[#E5E7EB]'
                        }`}
                      >
                        <span className="text-[12px] font-medium text-[#172554]">{lang === 'rw' ? theme.nameRw : theme.nameEn}</span>
                        <span className="flex gap-1">
                          {[theme.primaryColor, theme.accentColor, theme.cardBg].map((color) => (
                            <span key={color} className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ backgroundColor: color }} />
                          ))}
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-4 gap-2 pt-2">
                    {BACKGROUND_SWATCHES.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => commitConfig({ ...configRef.current, backgroundColor: color })}
                        aria-label={`Background ${color}`}
                        className="h-8 rounded-lg border border-black/10 hover:border-[#D4AF37] cursor-pointer"
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2">
                    {([
                      ['backgroundColor', s.background],
                      ['primaryColor', s.color],
                      ['secondaryColor', market.style],
                    ] as const).map(([key, label]) => (
                      <label key={key} className="block">
                        <FieldLabel>{label}</FieldLabel>
                        <input
                          type="color"
                          value={String((config as Record<string, any>)[key] || '#172554')}
                          onChange={(e) => commitConfig({ ...configRef.current, [key]: e.target.value })}
                          className="h-9 w-full cursor-pointer rounded border border-[#E5E7EB] bg-white p-1"
                        />
                      </label>
                    ))}
                  </div>
                  <label className="block pt-2">
                    <FieldLabel>{market.style}</FieldLabel>
                    <select
                      value={config.frameStyle || ''}
                      onChange={(e) => commitConfig({ ...configRef.current, frameStyle: e.target.value })}
                      className={inputClass}
                    >
                      {FRAME_OPTIONS.map((frame) => (
                        <option key={frame} value={frame}>
                          {frame.replace(/-/g, ' ')}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}

              {leftTab === 'decor' && (
                <>
                  <PanelButton icon={Minus} label={s.addDivider} onClick={() => addElement('divider', 'Divider', { x: 34, y: 55, width: 32, color: config.secondaryColor })} />
                  <PanelButton icon={Sparkles} label={s.addBadge} onClick={() => addElement('badge', 'Badge', { text: 'U+', fontWeight: '700', fontSize: 18, color: config.secondaryColor, y: 20 })} />
                  <PanelButton icon={Palette} label={s.addShape} onClick={() => addElement('shape', 'Highlight panel', { backgroundColor: '#F3E5AB', borderRadius: 12, padding: 10, y: 58 })} />
                  <PanelButton icon={FileText} label={s.addSchedule} onClick={() => addElement('schedule', 'Programme', { text: 'Programme', y: 76, fontSize: 11 })} />
                  <PanelButton icon={FileText} label={s.addRsvp} onClick={() => addElement('rsvp-cta', 'RSVP', { text: 'Kindly RSVP by {{event.rsvpDeadline}} · {{event.rsvpLink}}', y: 88, fontSize: 10 })} />
                  <PanelButton icon={FileText} label={s.addMeta} onClick={() => addElement('event-meta', 'Date & Venue', { y: 66 })} />
                  <PanelButton icon={Sparkles} label={s.addQr} onClick={() => addElement('qr', 'QR code', { y: 82, fontSize: 10 })} />
                </>
              )}

              {leftTab === 'event' && (
                <>
                  <div className="rounded-lg border border-[#E5E7EB] bg-[#FAF8F2] p-3 text-[12px] leading-relaxed text-[#374151]">
                    <p><strong>{s.selectEvent}:</strong> {selectedEvent?.title || '—'}</p>
                    <p><strong>Date:</strong> {String(selectedEvent?.event_date || '—')} {String(selectedEvent?.start_time || '')}</p>
                    <p><strong>Venue:</strong> {selectedEvent?.venue_name || '—'}</p>
                    <p><strong>Hosts:</strong> {selectedEvent?.organizer_name || '—'}</p>
                    <p><strong>Dress code:</strong> {selectedEvent?.dress_code || '—'}</p>
                    <p><strong>RSVP:</strong> {selectedEvent?.rsvp_deadline || '—'}</p>
                  </div>
                  <PanelButton icon={FileText} label={s.autoFill} onClick={() => commitConfig(personalizeDesign(configRef.current))} />
                  <PanelButton icon={FileText} label={s.addMeta} onClick={() => addElement('event-meta', 'Date & Venue', { y: 66 })} />
                  <PanelButton icon={FileText} label={s.addSchedule} onClick={() => addElement('schedule', 'Programme', { text: 'Programme', y: 76, fontSize: 11 })} />
                  <PanelButton icon={FileText} label={s.addRsvp} onClick={() => addElement('rsvp-cta', 'RSVP', { text: 'Kindly RSVP by {{event.rsvpDeadline}} · {{event.rsvpLink}}', y: 88, fontSize: 10 })} />
                </>
              )}

              {leftTab === 'layers' && (
                <>
                  {sortedLayers.map((el) => (
                    <div key={el.id} className="flex items-center gap-1 rounded-lg border border-[#E5E7EB] px-2 py-1.5">
                      <button type="button" onClick={() => setSelectedElementId(el.id)} className="min-w-0 flex-1 truncate text-left text-[12px] font-medium text-[#172554] cursor-pointer">
                        {el.label || el.type}
                      </button>
                      <button type="button" onClick={() => moveLayer(el, 1)} title={s.bringForward} aria-label={s.bringForward} className="cursor-pointer text-[#6B7280] hover:text-[#172554]"><ArrowUp className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => moveLayer(el, -1)} title={s.sendBackward} aria-label={s.sendBackward} className="cursor-pointer text-[#6B7280] hover:text-[#172554]"><ArrowDown className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => updateElement(el.id, { hidden: !el.hidden })} title={el.hidden ? s.show : s.hide} aria-label={el.hidden ? s.show : s.hide} className="cursor-pointer text-[#6B7280] hover:text-[#172554]"><EyeOff className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => updateElement(el.id, { locked: !el.locked })} title={el.locked ? s.unlock : s.lock} aria-label={el.locked ? s.unlock : s.lock} className="cursor-pointer text-[#6B7280] hover:text-[#172554]">{el.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}</button>
                    </div>
                  ))}
                  {sortedLayers.length === 0 && <p className="text-[12px] text-[#6B7280]">{s.noSelection}</p>}
                </>
              )}

              {leftTab === 'personalize' && (
                <>
                  <label className="block">
                    <FieldLabel>{s.guestName}</FieldLabel>
                    <input value={guestName} onChange={(e) => setGuestName(e.target.value)} className={inputClass} />
                  </label>
                  {invitations.length > 0 && (
                    <label className="block">
                      <FieldLabel>{s.personalizeTab}</FieldLabel>
                      <select
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        className={inputClass}
                      >
                        {invitations.map((invitation) => {
                          const name = [invitation.first_name, invitation.last_name].filter(Boolean).join(' ');
                          return <option key={invitation.id} value={name}>{name} · {invitation.reference_code}</option>;
                        })}
                      </select>
                    </label>
                  )}
                  <div>
                    <FieldLabel>{s.editLanguage}</FieldLabel>
                    <div className="flex gap-2">
                      {(['en', 'rw'] as const).map((language) => (
                        <button
                          key={language}
                          type="button"
                          onClick={() => void applyDesignLanguage(language)}
                          className={`min-h-[34px] flex-1 rounded-lg border text-[12px] font-semibold cursor-pointer ${
                            textLanguage === language ? 'border-[#D4AF37] bg-[#FAF8F2] text-[#172554]' : 'border-[#E5E7EB] text-[#6B7280]'
                          }`}
                        >
                          {language === 'en' ? 'English' : 'Kinyarwanda'}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1 text-[11px] text-[#6B7280]">{s.customLanguageHint}</p>
                  </div>
                  <p className="rounded-lg bg-[#FAF8F2] p-3 text-[12px] leading-relaxed text-[#6B7280]">{market.personalizeNote}</p>
                  <PanelButton icon={FileText} label={s.autoFill} onClick={() => commitConfig(personalizeDesign(configRef.current))} />
                  <div className="border-t border-[#E5E7EB] pt-3">
                    <FieldLabel>{s.snapshots}</FieldLabel>
                    <div className="flex gap-2">
                      <input
                        value={snapshotName}
                        onChange={(e) => setSnapshotName(e.target.value)}
                        placeholder={s.snapshotName}
                        aria-label={s.snapshotName}
                        className={inputClass}
                      />
                      <button
                        type="button"
                        onClick={() => snapshotMutation.mutate()}
                        disabled={snapshotMutation.isPending}
                        title={s.saveSnapshot}
                        aria-label={s.saveSnapshot}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#172554] text-white disabled:opacity-50 cursor-pointer"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                    </div>
                    {(snapshotsData?.snapshots || []).map((snapshot) => (
                      <div key={snapshot.id} className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] px-2 py-1.5">
                        <span className="min-w-0 truncate text-[12px] text-[#374151]">{snapshot.name}</span>
                        <button type="button" onClick={() => restoreMutation.mutate(snapshot.id)} className="text-[12px] font-semibold text-[#172554] underline cursor-pointer">
                          {s.restore}
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </aside>

          {/* Center canvas */}
          <section className="rounded-xl border border-[#E5E7EB] bg-[#F5F3ED]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white px-4 py-3">
              <input
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                aria-label={s.guestName}
                placeholder={s.guestName}
                className="min-h-[34px] w-56 rounded-lg border border-[#E5E7EB] px-3 text-[13px] focus:outline-none focus:border-[#172554]"
              />
              <div className="flex items-center gap-2">
                <div className="flex items-center rounded-lg border border-[#E5E7EB] bg-white p-0.5">
                  <button type="button" onClick={() => setDeviceMode('desktop')} aria-label={s.desktop} title={s.desktop} className={`rounded p-1.5 cursor-pointer ${deviceMode === 'desktop' ? 'bg-[#FAF8F2] text-[#172554]' : 'text-[#6B7280]'}`}>
                    <Monitor className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => setDeviceMode('mobile')} aria-label={s.mobile} title={s.mobile} className={`rounded p-1.5 cursor-pointer ${deviceMode === 'mobile' ? 'bg-[#FAF8F2] text-[#172554]' : 'text-[#6B7280]'}`}>
                    <Smartphone className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => setDeviceMode('print')} aria-label="Print layout" title="Print layout" className={`rounded p-1.5 cursor-pointer ${deviceMode === 'print' ? 'bg-[#FAF8F2] text-[#172554]' : 'text-[#6B7280]'}`}>
                    <Printer className="h-4 w-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuides((value) => !value)}
                  aria-label="Toggle safe margins and guides"
                  title="Safe margins and guides"
                  className={`grid h-9 w-9 place-items-center rounded-lg border cursor-pointer ${showGuides ? 'border-[#D4AF37] bg-[#FAF8F2] text-[#9A7B2C]' : 'border-[#E5E7EB] text-[#6B7280]'}`}
                >
                  <Grid2X2 className="h-4 w-4" />
                </button>
                <div className="flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2">
                  <button type="button" onClick={() => setZoom((z) => Math.max(60, z - 10))} aria-label="Zoom out" className="cursor-pointer px-1 text-[#6B7280]"><Minus className="h-3.5 w-3.5" /></button>
                  <span className="w-10 text-center text-[12px] font-medium text-[#172554]">{zoom}%</span>
                  <button type="button" onClick={() => setZoom((z) => Math.min(125, z + 10))} aria-label="Zoom in" className="cursor-pointer px-1 text-[#6B7280]"><Plus className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            </div>
            <div className="max-h-[690px] overflow-auto touch-pan-x p-6">
              <div className="mx-auto" style={{ width: deviceMode === 'mobile' ? 340 : 480, transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}>
                <InvitationCanvas
                  canvasRef={canvasRef}
                  config={config}
                  template={activeTemplate}
                  event={selectedEvent}
                  schedules={schedules}
                  guestName={guestName}
                  strings={s}
                  interactive
                  selectedId={selectedElementId}
                  onSelect={setSelectedElementId}
                  onChange={(id, patch) => updateElement(id, patch, `drag:${id}`)}
                  viewport={deviceMode}
                  showGuides={showGuides}
                />
              </div>
            </div>
          </section>

          {/* Right properties panel */}
          <aside className="rounded-xl border border-[#E5E7EB] bg-white">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
              <h2 className="font-serif text-[16px] font-semibold text-[#172554]">{s.properties}</h2>
              {selectedEl && (
                <button
                  type="button"
                  onClick={() => deleteElement(selectedEl.id)}
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-red-600 hover:underline cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" /> {s.delete}
                </button>
              )}
            </div>
            <div className="max-h-[650px] space-y-3 overflow-y-auto p-4">
              {!selectedEl ? (
                <p className="text-[13px] leading-relaxed text-[#6B7280]">{s.noSelection}</p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => duplicateElement(selectedEl)} className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] px-2 py-1 text-[11px] font-medium text-[#374151] cursor-pointer"><Copy className="h-3 w-3" />{s.duplicate}</button>
                    <button type="button" onClick={() => updateElement(selectedEl.id, { locked: !selectedEl.locked })} className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] px-2 py-1 text-[11px] font-medium text-[#374151] cursor-pointer">{selectedEl.locked ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}{selectedEl.locked ? s.unlock : s.lock}</button>
                    <button type="button" onClick={() => updateElement(selectedEl.id, { hidden: !selectedEl.hidden })} className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] px-2 py-1 text-[11px] font-medium text-[#374151] cursor-pointer"><EyeOff className="h-3 w-3" />{selectedEl.hidden ? s.show : s.hide}</button>
                    <button type="button" onClick={() => moveLayer(selectedEl, 1)} className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] px-2 py-1 text-[11px] font-medium text-[#374151] cursor-pointer"><ArrowUp className="h-3 w-3" />{s.bringForward}</button>
                    <button type="button" onClick={() => moveLayer(selectedEl, -1)} className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] px-2 py-1 text-[11px] font-medium text-[#374151] cursor-pointer"><ArrowDown className="h-3 w-3" />{s.sendBackward}</button>
                  </div>

                  {selectedFrame && (
                    <div className="space-y-3 rounded-lg border border-[#E5E7EB] bg-[#FAF8F2] p-3">
                      <div>
                        <FieldLabel>Frame</FieldLabel>
                        <p className="truncate text-[12px] font-semibold text-[#172554]">{selectedFrame.label}</p>
                        <code className="text-[10px] text-[#6B7280]">{`{{${selectedFrame.bindingKey}}}`}</code>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block">
                          <FieldLabel>Overflow</FieldLabel>
                          <select value={selectedFrame.overflow} onChange={(e) => updateFrame(selectedFrame.id, { overflow: e.target.value as TemplateFrame['overflow'] })} className={inputClass}>
                            <option value="autofit">Auto-fit</option>
                            <option value="wrap">Wrap</option>
                            <option value="clip">Clip</option>
                          </select>
                        </label>
                        <label className="block">
                          <FieldLabel>Max lines</FieldLabel>
                          <input type="number" min={1} max={20} value={selectedFrame.maxLines} onChange={(e) => updateFrame(selectedFrame.id, { maxLines: Number(e.target.value) || 1 })} className={inputClass} />
                        </label>
                        <label className="block">
                          <FieldLabel>Min font</FieldLabel>
                          <input type="number" min={6} max={80} value={selectedFrame.minFontSize} onChange={(e) => updateFrame(selectedFrame.id, { minFontSize: Number(e.target.value) || 8 })} className={inputClass} />
                        </label>
                        <label className="block">
                          <FieldLabel>Rotation</FieldLabel>
                          <input type="number" min={-45} max={45} value={selectedFrame.rotation} onChange={(e) => updateFrame(selectedFrame.id, { rotation: Number(e.target.value) || 0 })} className={inputClass} />
                        </label>
                      </div>
                      <label className="flex items-center gap-2 text-[12px] text-[#374151]">
                        <input type="checkbox" checked={selectedFrame.autoFit} onChange={(e) => updateFrame(selectedFrame.id, { autoFit: e.target.checked })} className="accent-[#172554]" />
                        Automatically shrink long text
                      </label>
                      <div className="border-t border-[#E5E7EB] pt-2">
                        <FieldLabel>Mobile position</FieldLabel>
                        <div className="grid grid-cols-3 gap-2">
                          {(['x', 'width', 'fontSize'] as const).map((key) => (
                            <label key={key} className="block">
                              <FieldLabel>{key === 'fontSize' ? 'Size' : key}</FieldLabel>
                              <input
                                type="number"
                                value={selectedFrame.responsive.mobile?.[key] ?? (selectedFrame as any)[key]}
                                onChange={(e) => updateFrame(selectedFrame.id, {
                                  responsive: {
                                    ...selectedFrame.responsive,
                                    mobile: { ...selectedFrame.responsive.mobile, [key]: Number(e.target.value) },
                                  },
                                })}
                                className={inputClass}
                              />
                            </label>
                          ))}
                        </div>
                      </div>
                      <label className="flex items-center gap-2 text-[12px] text-[#374151]">
                        <input
                          type="checkbox"
                          checked={selectedFrame.responsive.print?.visible ?? selectedFrame.visible}
                          onChange={(e) => updateFrame(selectedFrame.id, {
                            responsive: {
                              ...selectedFrame.responsive,
                              print: { ...selectedFrame.responsive.print, visible: e.target.checked },
                            },
                          })}
                          className="accent-[#172554]"
                        />
                        Visible in print layout
                      </label>
                    </div>
                  )}

                  <label className="block">
                    <FieldLabel>{s.label || 'Label'}</FieldLabel>
                    <input value={selectedEl.label} onChange={(e) => updateElement(selectedEl.id, { label: e.target.value }, `label:${selectedEl.id}`)} className={inputClass} />
                  </label>

                  {(selectedEl.text !== undefined || ['image', 'divider', 'qr'].includes(selectedEl.type)) && (
                    <label className="block">
                      <FieldLabel>{s.content}</FieldLabel>
                      <textarea
                        rows={3}
                        value={selectedEl.text || ''}
                        onChange={(e) => updateElement(selectedEl.id, { text: e.target.value }, `text:${selectedEl.id}`)}
                        className={inputClass}
                        placeholder="{{event.title}} · {{guest.name}}"
                      />
                    </label>
                  )}

                  {selectedEl.type === 'image' && (
                    <label className="block">
                      <FieldLabel>{s.photosTab}</FieldLabel>
                      <input
                        type="url"
                        value={selectedEl.imageUrl || ''}
                        onChange={(e) => updateElement(selectedEl.id, { imageUrl: e.target.value }, `image:${selectedEl.id}`)}
                        className={inputClass}
                        placeholder="/uploads/..."
                      />
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <label className="block">
                          <FieldLabel>H {s.height}</FieldLabel>
                          <input type="number" min={24} max={600} value={selectedEl.height || 120} onChange={(e) => updateElement(selectedEl.id, { height: Number(e.target.value) }, `h:${selectedEl.id}`)} className={inputClass} />
                        </label>
                        <label className="block">
                          <FieldLabel>{market.style}</FieldLabel>
                          <select value={selectedEl.objectFit || 'cover'} onChange={(e) => updateElement(selectedEl.id, { objectFit: e.target.value as 'cover' | 'contain' })} className={inputClass}>
                            <option value="cover">cover</option>
                            <option value="contain">contain</option>
                          </select>
                        </label>
                      </div>
                    </label>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <FieldLabel>{s.font}</FieldLabel>
                      <select value={selectedEl.fontFamily} onChange={(e) => updateElement(selectedEl.id, { fontFamily: e.target.value })} className={inputClass}>
                        {FONT_OPTIONS.map((font) => <option key={font} value={font}>{font}</option>)}
                      </select>
                    </label>
                    <label className="block">
                      <FieldLabel>{s.size}</FieldLabel>
                      <input type="number" min={8} max={96} value={selectedEl.fontSize} onChange={(e) => updateElement(selectedEl.id, { fontSize: Number(e.target.value) || 14 }, `size:${selectedEl.id}`)} className={inputClass} />
                    </label>
                    <label className="block">
                      <FieldLabel>{s.weight}</FieldLabel>
                      <select value={selectedEl.fontWeight} onChange={(e) => updateElement(selectedEl.id, { fontWeight: e.target.value })} className={inputClass}>
                        {['400', '500', '600', '700'].map((weight) => <option key={weight} value={weight}>{weight}</option>)}
                      </select>
                    </label>
                    <label className="block">
                      <FieldLabel>{s.lineHeight}</FieldLabel>
                      <input type="number" min={1} max={3} step={0.1} value={selectedEl.lineHeight || 1.4} onChange={(e) => updateElement(selectedEl.id, { lineHeight: Number(e.target.value) || 1.4 }, `lh:${selectedEl.id}`)} className={inputClass} />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <FieldLabel>{s.color}</FieldLabel>
                      <input type="color" value={selectedEl.color || '#172554'} onChange={(e) => updateElement(selectedEl.id, { color: e.target.value }, `color:${selectedEl.id}`)} className="h-9 w-full cursor-pointer rounded border border-[#E5E7EB] bg-white p-1" />
                    </label>
                    <label className="block">
                      <FieldLabel>{s.background}</FieldLabel>
                      <input type="color" value={selectedEl.backgroundColor || '#FFFFFF'} onChange={(e) => updateElement(selectedEl.id, { backgroundColor: e.target.value }, `bg:${selectedEl.id}`)} className="h-9 w-full cursor-pointer rounded border border-[#E5E7EB] bg-white p-1" />
                    </label>
                    <label className="block">
                      <FieldLabel>{s.border}</FieldLabel>
                      <input type="color" value={selectedEl.borderColor || '#D4AF37'} onChange={(e) => updateElement(selectedEl.id, { borderColor: e.target.value }, `border:${selectedEl.id}`)} className="h-9 w-full cursor-pointer rounded border border-[#E5E7EB] bg-white p-1" />
                    </label>
                    <label className="block">
                      <FieldLabel>{s.radius}</FieldLabel>
                      <input type="number" min={0} max={80} value={selectedEl.borderRadius || 0} onChange={(e) => updateElement(selectedEl.id, { borderRadius: Number(e.target.value) }, `radius:${selectedEl.id}`)} className={inputClass} />
                    </label>
                  </div>

                  <label className="block">
                    <FieldLabel>{s.opacity}</FieldLabel>
                    <input type="range" min={10} max={100} value={Math.round((selectedEl.opacity ?? 1) * 100)} onChange={(e) => updateElement(selectedEl.id, { opacity: Number(e.target.value) / 100 }, `opacity:${selectedEl.id}`)} className="w-full accent-[#172554]" />
                  </label>

                  <div>
                    <FieldLabel>{s.properties}</FieldLabel>
                    <div className="flex gap-1">
                      {([['left', AlignLeft, s.alignLeft], ['center', AlignCenter, s.alignCenter], ['right', AlignRight, s.alignRight]] as const).map(([value, Icon, label]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => updateElement(selectedEl.id, { align: value })}
                          title={label}
                          aria-label={label}
                          className={`grid h-9 flex-1 place-items-center rounded-lg border cursor-pointer ${selectedEl.align === value ? 'border-[#D4AF37] bg-[#FAF8F2] text-[#172554]' : 'border-[#E5E7EB] text-[#6B7280]'}`}
                        >
                          <Icon className="h-4 w-4" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {([
                      ['x', 'X (%)'], ['y', 'Y (%)'], ['width', s.width],
                    ] as const).map(([key, label]) => (
                      <label key={key} className="block">
                        <FieldLabel>{label}</FieldLabel>
                        <input type="number" min={0} max={100} step={0.5} value={selectedEl[key]} onChange={(e) => updateElement(selectedEl.id, { [key]: Number(e.target.value) }, `pos:${selectedEl.id}:${key}`)} className={inputClass} />
                      </label>
                    ))}
                  </div>

                  <label className="flex items-center gap-2 text-[12px] text-[#374151]">
                    <input type="checkbox" checked={Boolean(selectedEl.shadow)} onChange={(e) => updateElement(selectedEl.id, { shadow: e.target.checked })} className="accent-[#172554]" />
                    {s.properties} · shadow
                  </label>
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title={s.previewTitle} subtitle={selectedEvent?.title} size="lg">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[13px] text-[#6B7280]">{guestName}</p>
            <div className="flex items-center rounded-lg border border-[#E5E7EB] p-0.5">
              <button type="button" onClick={() => setDeviceMode('desktop')} aria-label={s.desktop} className={`rounded p-1.5 cursor-pointer ${deviceMode === 'desktop' ? 'bg-[#FAF8F2] text-[#172554]' : 'text-[#6B7280]'}`}><Monitor className="h-4 w-4" /></button>
              <button type="button" onClick={() => setDeviceMode('mobile')} aria-label={s.mobile} className={`rounded p-1.5 cursor-pointer ${deviceMode === 'mobile' ? 'bg-[#FAF8F2] text-[#172554]' : 'text-[#6B7280]'}`}><Smartphone className="h-4 w-4" /></button>
            </div>
          </div>
          <div className="mx-auto w-full max-w-full overflow-x-auto" style={{ width: deviceMode === 'mobile' ? 320 : 430, maxWidth: '100%' }}>
            <InvitationCanvas config={config} event={selectedEvent} schedules={schedules} guestName={guestName} viewport={deviceMode} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPreviewOpen(false)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-3 text-[13px] font-semibold text-[#172554] cursor-pointer"><X className="h-4 w-4" />{market.close}</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
