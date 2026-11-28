import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Calendar, CheckCircle2, Copy, Edit, Globe, Globe2, Palette, PlusCircle, RotateCcw, Trash2, Users } from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import type { EventItem } from '../../types';

export function EventsPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['events-list', filter],
    queryFn: () => apiRequest<{ events: EventItem[] }>(`/api/events?status=${filter}`),
  });
  const events = data?.events || [];

  const updateStatus = async (id: number, status: string) => {
    try {
      await apiRequest(`/api/events/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(`Event updated to ${status}.`, 'success');
      queryClient.invalidateQueries({ queryKey: ['events-list'] });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const duplicateEvent = async (id: number) => {
    try {
      await apiRequest(`/api/events/${id}/duplicate`, { method: 'POST' });
      showToast('Event duplicated as draft.', 'success');
      queryClient.invalidateQueries({ queryKey: ['events-list'] });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/events/${deleteTarget.id}`, { method: 'DELETE' });
      showToast('Event deleted.', 'success');
      queryClient.invalidateQueries({ queryKey: ['events-list'] });
      setDeleteTarget(null);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Event Management"
        title="My Events"
        subtitle="Create, edit, publish, duplicate, or archive your events across all ceremony categories."
        actions={
          <Link
            to="/dashboard/events/new"
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#172554] text-white text-[14px] font-semibold hover:bg-[#0F1B3D] transition-colors whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4" aria-hidden="true" />
            Create Event
          </Link>
        }
      />

      <div className="flex items-center gap-1 bg-white border border-[#E5E7EB] p-1 rounded-xl w-fit max-w-full overflow-x-auto">
        {['all', 'upcoming', 'ongoing', 'completed', 'draft', 'archived'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`min-h-[44px] px-3.5 rounded-lg text-[13px] font-medium capitalize whitespace-nowrap transition-colors ${
              filter === st ? 'bg-[#172554] text-white' : 'text-[#6B7280] hover:text-[#172554]'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {isLoading ? (
        <LoadingState message="Loading your events..." />
      ) : events.length === 0 ? (
        <EmptyState
          icon={<Calendar className="w-5 h-5 text-[#9A7B2C]" />}
          title="No events found under this filter"
          description="Create an event to customize your invitation theme, import guests, and track live RSVPs."
          action={
            <Link
              to="/dashboard/events/new"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#172554] text-white text-[13px] font-semibold hover:bg-[#0F1B3D]"
            >
              <PlusCircle className="w-4 h-4" />
              Create Your First Event
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {events.map((ev) => {
            const statusTone =
              ev.status === 'published' || ev.status === 'completed'
                ? 'success'
                : ev.status === 'archived'
                  ? 'neutral'
                  : 'warning';

            return (
              <div
                key={ev.id}
                className="bg-white rounded-xl border border-[#E5E7EB] p-5 flex flex-col justify-between hover:border-[#D4AF37]/70 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[12px] text-[#6B7280]">
                    <span className="truncate font-medium">
                      {ev.category_name_en || 'Event'}
                      {ev.subcategory_name_en ? ` · ${ev.subcategory_name_en}` : ''}
                    </span>
                    <Badge tone={statusTone} className="uppercase text-[11px] shrink-0">
                      {ev.status}
                    </Badge>
                  </div>
                  <h2 className="mt-2 type-card text-[#172554]">{ev.title}</h2>
                  <p className="mt-1 text-[13px] text-[#6B7280] tabular-nums">
                    {ev.event_date} · {ev.start_time} · {ev.venue_name}
                  </p>

                  <div className="mt-4 grid grid-cols-3 gap-2 pt-3 border-t border-[#E5E7EB] text-[13px] tabular-nums">
                    <div>
                      <div className="text-[12px] text-[#6B7280]">Guests</div>
                      <div className="font-mono font-bold text-[#172554]">{ev.guest_count ?? 0}</div>
                    </div>
                    <div>
                      <div className="text-[12px] text-[#6B7280]">Accepted</div>
                      <div className="font-mono font-bold text-[#124B3A]">{ev.accepted_count ?? 0}</div>
                    </div>
                    <div>
                      <div className="text-[12px] text-[#6B7280]">Checked In</div>
                      <div className="font-mono font-bold text-[#172554]">{ev.checkin_count ?? 0}</div>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-3.5 border-t border-[#E5E7EB] flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/dashboard/events/${ev.id}/edit`)}
                    className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-[13px] font-medium text-[#1F2937] hover:bg-[#FAF8F2]"
                  >
                    <Edit className="w-3.5 h-3.5" /> Edit
                  </button>
                  <Link
                    to={`/dashboard/designer/${ev.id}`}
                    className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#FAF8F2] text-[13px] font-medium text-[#172554] hover:bg-[#F1EDE3]"
                  >
                    <Palette className="w-3.5 h-3.5 text-[#9A7B2C]" /> Design
                  </Link>
                  <Link
                    to={`/dashboard/guests?eventId=${ev.id}`}
                    className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-[13px] font-medium text-[#1F2937] hover:bg-[#FAF8F2]"
                  >
                    <Users className="w-3.5 h-3.5" /> Guests
                  </Link>
                  <Link
                    to={`/dashboard/events/${ev.id}/website`}
                    className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#FAF8F2] text-[13px] font-medium text-[#172554] hover:bg-[#F1EDE3]"
                  >
                    <Globe2 className="w-3.5 h-3.5 text-[#9A7B2C]" /> Website
                  </Link>
                  {ev.status === 'draft' ? (
                    <button
                      type="button"
                      onClick={() => updateStatus(ev.id, 'published')}
                      className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#124B3A] text-white text-[13px] font-semibold hover:bg-[#0D3A2D]"
                    >
                      <Globe className="w-3.5 h-3.5" /> Publish
                    </button>
                  ) : ev.status === 'published' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => updateStatus(ev.id, 'draft')}
                        className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-[13px] font-medium text-[#1F2937] hover:bg-[#FAF8F2]"
                      >
                        Unpublish
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStatus(ev.id, 'completed')}
                        className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#124B3A]/40 text-[13px] font-medium text-[#124B3A] hover:bg-[#124B3A]/5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                      </button>
                    </>
                  ) : ev.status === 'archived' ? (
                    <button
                      type="button"
                      onClick={() => updateStatus(ev.id, 'draft')}
                      className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#FAF8F2] text-[13px] font-medium text-[#172554] hover:bg-[#F1EDE3]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Restore
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => duplicateEvent(ev.id)}
                    className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] p-2 rounded-lg border border-[#E5E7EB] text-[#6B7280] hover:text-[#172554] hover:bg-[#FAF8F2]"
                    title="Duplicate event"
                    aria-label="Duplicate event"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {ev.status !== 'archived' && (
                    <button
                      type="button"
                      onClick={() => updateStatus(ev.id, 'archived')}
                      className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] p-2 rounded-lg border border-[#E5E7EB] text-[#6B7280] hover:text-[#172554] hover:bg-[#FAF8F2]"
                      title="Archive event"
                      aria-label="Archive event"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(ev)}
                    className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 ml-auto"
                    title="Delete event"
                    aria-label={`Delete ${ev.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Event?"
        message={`Are you sure you want to permanently delete "${deleteTarget?.title}" and all associated guests, invitations, and check-ins?`}
        confirmLabel="Delete Event"
        loading={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
