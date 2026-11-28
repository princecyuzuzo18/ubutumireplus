import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Edit, MapPin, Palette, Trash2, Users } from 'lucide-react';
import type { EventItem } from '../types';
import { Badge } from './ui/Badge';

interface EventCardProps {
  event: EventItem;
  onDelete: (event: EventItem) => void;
}

export function EventCard({ event, onDelete }: EventCardProps) {
  const statusTone =
    event.status === 'published'
      ? 'success'
      : event.status === 'archived'
        ? 'neutral'
        : 'warning';

  return (
    <article className="bg-white rounded-xl border border-[#E5E7EB] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-[#D4AF37]/70 transition-colors">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={statusTone} className="uppercase text-[11px]">
            {event.status}
          </Badge>
          {event.category_name_en && (
            <span className="text-[12px] text-[#6B7280] font-medium">
              {event.category_name_en}
              {event.subcategory_name_en ? ` · ${event.subcategory_name_en}` : ''}
            </span>
          )}
        </div>

        <h2 className="type-card text-[#172554] truncate">{event.title}</h2>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#6B7280] tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
            {event.event_date} · {event.start_time}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
            {event.venue_name}
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-[#172554]">
            <Users className="w-3.5 h-3.5 text-[#124B3A]" aria-hidden="true" />
            {event.accepted_count ?? 0} accepted / {event.guest_count ?? 0} guests
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Link
          to={`/dashboard/guests?eventId=${event.id}`}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-[13px] font-medium text-[#1F2937] hover:bg-[#FAF8F2]"
        >
          <Users className="w-3.5 h-3.5" aria-hidden="true" /> Guests
        </Link>
        <Link
          to={`/dashboard/designer/${event.id}`}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#FAF8F2] text-[13px] font-medium text-[#172554] hover:bg-[#F1EDE3]"
        >
          <Palette className="w-3.5 h-3.5 text-[#9A7B2C]" aria-hidden="true" /> Design
        </Link>
        <Link
          to={`/dashboard/events/${event.id}/edit`}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-[13px] font-medium text-[#172554] hover:bg-[#FAF8F2]"
        >
          <Edit className="w-3.5 h-3.5" aria-hidden="true" /> Edit
        </Link>
        <button
          type="button"
          onClick={() => onDelete(event)}
          className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition-colors"
          aria-label={`Delete ${event.title}`}
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
