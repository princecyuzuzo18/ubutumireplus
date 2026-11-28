import React, { useId, useMemo, useRef, useState } from 'react';
import type { DesignerElement, InvitationTemplate, TemplateLayoutConfig } from '../types';
import type { DesignerStrings } from '../locales/marketplace';
import {
  buildTokenValues,
  fitFrameText,
  normalizeFrames,
  viewportFrame,
  type FrameViewport,
  type PersonalizationValues,
} from '../../shared/templateFrames';

/**
 * One renderer shared by the visual designer, the marketplace preview, the
 * saved-design preview and the guest invitation. This is what makes the editor
 * a true WYSIWYG: every surface interprets the same saved design the same way.
 */
interface InvitationCanvasProps {
  config: TemplateLayoutConfig;
  template?: InvitationTemplate | null;
  event?: Record<string, any> | null;
  schedules?: Array<Record<string, any>>;
  guestName?: string;
  strings?: DesignerStrings;
  interactive?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onChange?: (id: string, patch: Partial<DesignerElement>) => void;
  canvasRef?: React.Ref<HTMLDivElement>;
  className?: string;
  viewport?: FrameViewport;
  showGuides?: boolean;
  personalization?: PersonalizationValues;
}

type DragState = {
  id: string;
  mode: 'move' | 'resize';
  pointerX: number;
  pointerY: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

function fontFamily(value?: string): string {
  if (!value) return 'var(--font-sans)';
  if (value.includes('Playfair') || value.includes('Cormorant') || value.includes('Georgia')) return 'var(--font-serif)';
  if (value.includes('Great Vibes')) return 'var(--font-script)';
  if (value.includes('Mono')) return 'var(--font-mono)';
  return 'var(--font-sans)';
}

function escapePatternId(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function InvitationCanvas({
  config,
  template,
  event,
  schedules = [],
  guestName,
  strings,
  interactive = false,
  selectedId,
  onSelect,
  onChange,
  canvasRef,
  className = '',
  viewport = 'desktop',
  showGuides = false,
  personalization,
}: InvitationCanvasProps) {
  const generatedId = escapePatternId(useId());
  const rootRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  const tokenValues = useMemo(() => {
    const values = buildTokenValues({
      event: {
        title: event?.title || config.defaultHeadline || template?.name || 'Celebration',
        description: event?.description || config.defaultBody || '',
        organizer_name: event?.organizer_name || 'The Organizing Family',
        category: event?.category_name_en || event?.categoryNameEn || '',
        celebrating_names: event?.celebrating_names || '',
        event_date: event?.event_date || '',
        start_time: event?.start_time || '',
        end_time: event?.end_time || '',
        venue_name: event?.venue_name || '',
        full_address: event?.full_address || '',
        dress_code: event?.dress_code || '',
        rsvp_deadline: event?.rsvp_deadline || '',
        rsvp_link: event?.rsvp_link || '',
        main_image_url: event?.main_image_url || '',
        logo: event?.logo || event?.organization_logo_url || '',
        ...(personalization?.event || {}),
      },
      guest: {
        full_name: guestName || '',
        first_name: event?.guest_first_name || '',
        last_name: event?.guest_last_name || '',
        family_name: event?.family_name || event?.guest_family_name || '',
        ...(personalization?.guest || {}),
      },
      invitation: {
        heading: event?.heading || config.headerKicker || '',
        message: event?.message || config.defaultBody || '',
        qr_code: event?.qr_code || event?.qrCodeDataUrl || '',
        ...(personalization?.invitation || {}),
      },
      schedules,
      overrides: personalization?.overrides || {},
    });
    return values;
  }, [config, event, guestName, personalization, schedules, template]);

  const frameMap = useMemo(() => {
    const frames = normalizeFrames(config.frames || []);
    return new Map(frames.map((frame) => [frame.id, frame]));
  }, [config.frames]);

  const resolveText = (text?: string): string =>
    String(text || '').replace(/{{\s*([\w.]+)\s*}}/g, (_match: string, key: string) => tokenValues[key] ?? '');

  const bg = config.backgroundImageUrl
    ? `${config.backgroundColor || '#FAF8F2'} url(${config.backgroundImageUrl}) center/cover no-repeat`
    : config.backgroundColor || template?.background_color || '#FAF8F2';
  const visual = config.visual || {};
  const accent = config.secondaryColor || template?.secondary_color || '#D4AF37';
  const primary = config.primaryColor || template?.primary_color || '#172554';
  const frame = config.frameStyle || visual.frame || '';
  const pattern = visual.pattern || '';
  const patternColor = accent;

  const patternMarkup = (() => {
    if (pattern === 'imigongo' || pattern === 'agaseke') {
      const path = pattern === 'imigongo'
        ? 'M0 18 L18 0 L36 18 L18 36 Z'
        : 'M0 18 H36 M18 0 V36 M0 0 L36 36 M36 0 L0 36';
      return (
        <svg className="pointer-events-none absolute inset-0 w-full h-full opacity-20" aria-hidden="true">
          <defs>
            <pattern id={`pattern-${generatedId}`} width="36" height="36" patternUnits="userSpaceOnUse">
              <path d={path} fill="none" stroke={patternColor} strokeWidth="1.1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#pattern-${generatedId})`} />
        </svg>
      );
    }
    if (pattern === 'dots' || pattern === 'stripes' || pattern === 'botanical' || pattern === 'confetti') {
      return (
        <svg className="pointer-events-none absolute inset-0 w-full h-full opacity-15" aria-hidden="true">
          <defs>
            <pattern id={`pattern-${generatedId}`} width="34" height="34" patternUnits="userSpaceOnUse">
              {pattern === 'dots' && <circle cx="7" cy="7" r="2" fill={patternColor} />}
              {pattern === 'stripes' && <path d="M0 34 L34 0" stroke={patternColor} strokeWidth="2" />}
              {pattern === 'botanical' && <path d="M17 34 Q6 18 17 2 Q28 18 17 34" fill="none" stroke={patternColor} strokeWidth="1" />}
              {pattern === 'confetti' && (
                <>
                  <circle cx="6" cy="8" r="2" fill={patternColor} />
                  <rect x="22" y="20" width="5" height="5" fill={patternColor} transform="rotate(25 24 22)" />
                </>
              )}
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#pattern-${generatedId})`} />
        </svg>
      );
    }
    return null;
  })();

  const frameMarkup = (() => {
    if (!frame || frame === 'none') return null;
    if (frame === 'double') {
      return (
        <div className="pointer-events-none absolute inset-3 border" style={{ borderColor: accent }} aria-hidden="true">
          <div className="absolute inset-1.5 border" style={{ borderColor: accent, opacity: 0.55 }} />
        </div>
      );
    }
    if (frame === 'hairline') {
      return <div className="pointer-events-none absolute inset-5 border" style={{ borderColor: accent, opacity: 0.6 }} aria-hidden="true" />;
    }
    if (frame === 'arch') {
      return <div className="pointer-events-none absolute inset-4 rounded-t-[45%] border" style={{ borderColor: accent }} aria-hidden="true" />;
    }
    if (frame === 'dark-corner') {
      return (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <span className="absolute left-6 top-6 h-10 w-10 border-l-2 border-t-2" style={{ borderColor: accent }} />
          <span className="absolute right-6 top-6 h-10 w-10 border-r-2 border-t-2" style={{ borderColor: accent }} />
          <span className="absolute bottom-6 left-6 h-10 w-10 border-b-2 border-l-2" style={{ borderColor: accent }} />
          <span className="absolute bottom-6 right-6 h-10 w-10 border-b-2 border-r-2" style={{ borderColor: accent }} />
        </div>
      );
    }
    if (frame === 'rounded') {
      return <div className="pointer-events-none absolute inset-4 rounded-3xl border border-dashed" style={{ borderColor: accent }} aria-hidden="true" />;
    }
    if (frame === 'split') {
      return (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <span className="absolute left-6 top-8 bottom-8 w-1" style={{ backgroundColor: accent }} />
          <span className="absolute left-12 right-8 top-24 h-px" style={{ backgroundColor: accent, opacity: 0.45 }} />
        </div>
      );
    }
    if (frame === 'grid') {
      return (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <span className="absolute left-8 top-24 right-8 h-px" style={{ backgroundColor: accent, opacity: 0.4 }} />
          <span className="absolute left-8 bottom-24 right-8 h-px" style={{ backgroundColor: accent, opacity: 0.4 }} />
        </div>
      );
    }
    if (frame === 'ornate') {
      return (
        <div className="pointer-events-none absolute inset-3 rounded-[40px] border" style={{ borderColor: accent }} aria-hidden="true">
          <div className="absolute inset-2 rounded-[34px] border" style={{ borderColor: accent, opacity: 0.55 }} />
        </div>
      );
    }
    // imigongo / agaseke frames use a double patterned rule.
    return (
      <div className="pointer-events-none absolute inset-3 border-2" style={{ borderColor: accent }} aria-hidden="true">
        <div className="absolute inset-1.5 border" style={{ borderColor: accent, opacity: 0.65 }} />
      </div>
    );
  })();

  const elements = [...(config.elements || [])]
    .filter((el) => !el.hidden)
    .map((el) => {
      const frame = frameMap.get(String(el.frameId || el.id));
      const active = frame ? viewportFrame(frame, viewport) : null;
      const fit = frame ? fitFrameText(frame, tokenValues, viewport) : null;
      return {
        el,
        active,
        fontSize: fit?.fontSize || el.fontSize,
        maxLines: fit?.maxLines,
      };
    })
    .sort((a, b) => (a.el.zIndex ?? 0) - (b.el.zIndex ?? 0));

  const startDrag = (event: React.PointerEvent<HTMLElement>, el: DesignerElement, mode: 'move' | 'resize') => {
    if (!interactive || el.locked || !onChange) return;
    event.stopPropagation();
    onSelect?.(el.id);
    (event.currentTarget as HTMLDivElement).setPointerCapture(event.pointerId);
    dragRef.current = {
      id: el.id,
      mode,
      pointerX: event.clientX,
      pointerY: event.clientY,
      x: el.x,
      y: el.y,
      width: el.width,
      height: el.height || 100,
    };
    setDragId(el.id);
  };

  const handleDragMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const rect = rootRef.current?.getBoundingClientRect();
    if (!drag || !rect || !onChange) return;
    const dx = ((event.clientX - drag.pointerX) / rect.width) * 100;
    const dy = ((event.clientY - drag.pointerY) / rect.height) * 100;
    if (drag.mode === 'move') {
      onChange(drag.id, {
        x: Math.max(0, Math.min(100 - drag.width, Number((drag.x + dx).toFixed(1)))),
        y: Math.max(0, Math.min(95, Number((drag.y + dy).toFixed(1)))),
      });
    } else {
      onChange(drag.id, {
        width: Math.max(10, Math.min(100 - drag.x, Number((drag.width + dx).toFixed(1)))),
        height: Math.max(24, Math.round(drag.height + (event.clientY - drag.pointerY))),
      });
    }
  };

  const endDrag = () => {
    dragRef.current = null;
    setDragId(null);
  };

  const setRefs = (node: HTMLDivElement | null) => {
    rootRef.current = node;
    if (typeof canvasRef === 'function') canvasRef(node);
    else if (canvasRef && 'current' in canvasRef) (canvasRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
  };

  return (
    <div
      ref={setRefs}
      onClick={() => interactive && onSelect?.(null)}
      className={`relative overflow-hidden select-none ${interactive ? '' : 'shadow-sm'} ${className}`}
      style={{ background: bg, aspectRatio: '5 / 7' }}
      data-testid="invitation-canvas"
    >
      {patternMarkup}
      {frameMarkup}
      {showGuides && (
        <div className="pointer-events-none absolute inset-0 z-[60]" aria-hidden="true">
          <div className="absolute inset-[6%] border border-dashed border-[#D4AF37]/55" />
          <div className="absolute left-1/2 top-0 h-full w-px bg-[#D4AF37]/20" />
          <div className="absolute left-0 top-1/2 h-px w-full bg-[#D4AF37]/20" />
        </div>
      )}

      {elements.map(({ el, active, fontSize, maxLines }) => {
        const isSelected = interactive && selectedId === el.id;
        const commonStyle: React.CSSProperties = {
          position: 'absolute',
          left: `${active?.x ?? el.x}%`,
          top: `${active?.y ?? el.y}%`,
          width: `${active?.width ?? el.width}%`,
          textAlign: el.align || 'center',
          fontFamily: fontFamily(el.fontFamily),
          fontSize: `${fontSize}px`,
          fontWeight: el.fontWeight,
          color: el.color,
          backgroundColor: el.backgroundColor,
          border: el.borderColor
            ? `${el.borderWidth || 1}px solid ${el.borderColor}`
            : undefined,
          borderRadius: el.borderRadius ? `${el.borderRadius}px` : undefined,
          boxShadow: el.shadow ? '0 8px 22px rgba(15,23,42,0.14)' : undefined,
          opacity: el.opacity ?? 1,
          lineHeight: el.lineHeight ?? 1.4,
          letterSpacing: el.letterSpacing ? `${el.letterSpacing}px` : undefined,
          padding: el.padding ? `${el.padding}px` : undefined,
          zIndex: isSelected ? 50 : el.zIndex ?? 1,
          transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
          cursor: interactive && !el.locked ? (dragId === el.id ? 'grabbing' : 'grab') : interactive ? 'not-allowed' : 'default',
        };

        const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => startDrag(e, el, 'move');

        if (el.type === 'image' && el.imageUrl) {
          return (
            <div
              key={el.id}
              style={commonStyle}
              onPointerDown={handlePointerDown}
              onPointerMove={handleDragMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              className={isSelected ? 'ring-2 ring-[#D4AF37] ring-offset-1' : interactive ? 'hover:ring-1 hover:ring-[#D4AF37]/60' : ''}
            >
              <img
                src={el.imageUrl}
                alt={el.label || 'Invitation photo'}
                draggable={false}
                className="w-full object-cover"
                style={{
                  height: `${el.height || 120}px`,
                  objectFit: el.objectFit || 'cover',
                  objectPosition: `${el.focalX ?? 50}% ${el.focalY ?? 50}%`,
                  borderRadius: el.borderRadius ? `${el.borderRadius}px` : undefined,
                }}
              />
              {isSelected && (
                <span
                  onPointerDown={(e) => startDrag(e, el, 'resize')}
                  onPointerMove={handleDragMove}
                  onPointerUp={endDrag}
                  className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-sm border border-white bg-[#D4AF37] shadow"
                  aria-label={strings?.width || 'Resize'}
                />
              )}
            </div>
          );
        }

        if (el.type === 'divider') {
          return (
            <div
              key={el.id}
              style={commonStyle}
              onPointerDown={handlePointerDown}
              onPointerMove={handleDragMove}
              onPointerUp={endDrag}
              className={isSelected ? 'ring-2 ring-[#D4AF37] ring-offset-1' : interactive ? 'hover:ring-1 hover:ring-[#D4AF37]/60' : ''}
            >
              <div className="h-0.5 w-full" style={{ backgroundColor: el.color }} />
            </div>
          );
        }

        if (el.type === 'event-meta') {
          const date = event?.event_date || '';
          const time = event?.start_time || '';
          const venue = event?.venue_name || '';
          const address = event?.full_address || '';
          return (
            <div
              key={el.id}
              style={{ ...commonStyle, padding: el.padding ?? 8 }}
              onPointerDown={handlePointerDown}
              onPointerMove={handleDragMove}
              onPointerUp={endDrag}
              className={isSelected ? 'ring-2 ring-[#D4AF37] ring-offset-1' : interactive ? 'hover:ring-1 hover:ring-[#D4AF37]/60' : ''}
            >
              {el.text ? (
                <div>{resolveText(el.text)}</div>
              ) : (
                <div className="space-y-1">
                  <div className="font-semibold">{[date, time].filter(Boolean).join(' · ') || tokenValues['event.date']}</div>
                  {venue && <div className="text-[0.9em] opacity-90">{venue}</div>}
                  {address && <div className="text-[0.78em] opacity-75">{address}</div>}
                </div>
              )}
            </div>
          );
        }

        if (el.type === 'schedule') {
          const rows = schedules.length
            ? schedules
            : [{ start_time: '', title: tokenValues['event.programme'] || 'Programme details' }];
          return (
            <div
              key={el.id}
              style={{ ...commonStyle, padding: el.padding ?? 8 }}
              onPointerDown={handlePointerDown}
              onPointerMove={handleDragMove}
              onPointerUp={endDrag}
              className={isSelected ? 'ring-2 ring-[#D4AF37] ring-offset-1' : interactive ? 'hover:ring-1 hover:ring-[#D4AF37]/60' : ''}
            >
              <div className="text-[0.82em] font-bold uppercase tracking-wider" style={{ color: accent }}>
                {el.text || 'Programme'}
              </div>
              <div className="mt-1 space-y-1">
                {rows.map((row, index) => (
                  <div key={row.id || index} className="flex gap-2 text-[0.85em]">
                    <span className="font-mono opacity-75">{row.start_time || ''}</span>
                    <span>{row.title || row.description || ''}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (el.type === 'qr') {
          const qrUrl = String(el.imageUrl || tokenValues['invitation.qr_code'] || '');
          const realQr = qrUrl.startsWith('data:image') || /^https?:\/\//.test(qrUrl);
          return (
            <div
              key={el.id}
              style={{ ...commonStyle, padding: el.padding ?? 6 }}
              onPointerDown={handlePointerDown}
              onPointerMove={handleDragMove}
              onPointerUp={endDrag}
              className={isSelected ? 'ring-2 ring-[#D4AF37] ring-offset-1' : interactive ? 'hover:ring-1 hover:ring-[#D4AF37]/60' : ''}
            >
              {realQr ? (
                <img src={qrUrl} alt="Invitation QR code" className="mx-auto h-20 w-20 object-contain" />
              ) : (
                <div
                  className="mx-auto grid h-20 w-20 grid-cols-5 gap-0.5 border-2 p-1"
                  style={{ borderColor: el.color || primary }}
                  aria-label="QR code placeholder"
                >
                  {Array.from({ length: 25 }).map((_, index) => (
                    <span key={index} style={{ backgroundColor: index % 3 === 0 ? el.color || primary : 'transparent' }} />
                  ))}
                </div>
              )}
              {el.text && <div className="mt-1 text-[0.7em]">{resolveText(el.text)}</div>}
            </div>
          );
        }

        return (
          <div
            key={el.id}
            style={{ ...commonStyle, padding: el.padding ?? 2 }}
            onPointerDown={handlePointerDown}
            onPointerMove={handleDragMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className={isSelected ? 'ring-2 ring-[#D4AF37] ring-offset-1' : interactive ? 'hover:ring-1 hover:ring-[#D4AF37]/60' : ''}
          >
            <div
              className="whitespace-pre-wrap break-words"
              style={maxLines ? { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: maxLines, overflow: 'hidden' } : undefined}
            >
              {resolveText(el.text)}
            </div>
            {isSelected && (
              <span
                onPointerDown={(e) => startDrag(e, el, 'resize')}
                onPointerMove={handleDragMove}
                onPointerUp={endDrag}
                className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-sm border border-white bg-[#D4AF37] shadow"
                aria-label={strings?.width || 'Resize'}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
