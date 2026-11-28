import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  History,
  MessageCircle,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import type { EventItem, RsvpDashboardMetrics, RsvpDashboardRow, RsvpHistoryEntry } from '../../types';

type FilterMode = 'all' | 'accepted' | 'declined' | 'maybe' | 'pending' | 'checked_in' | 'not_checked_in';

const EMPTY_METRICS: RsvpDashboardMetrics = {
  totalInvitations: 0,
  totalInvitedGuests: 0,
  confirmedInvitations: 0,
  confirmedAttendees: 0,
  declinedInvitations: 0,
  maybeResponses: 0,
  pendingResponses: 0,
  totalAccompanyingGuests: 0,
  expectedAttendance: 0,
  actualCheckedInAttendance: 0,
};

export function RsvpManagementPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [selectedEventId, setSelectedEventId] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [search, setSearch] = useState('');

  // Modals
  const [detailRow, setDetailRow] = useState<RsvpDashboardRow | null>(null);
  const [capacityRow, setCapacityRow] = useState<RsvpDashboardRow | null>(null);
  const [capacityValue, setCapacityValue] = useState(1);
  const [manualRow, setManualRow] = useState<RsvpDashboardRow | null>(null);
  const [manualForm, setManualForm] = useState({
    response: 'accepted' as 'accepted' | 'declined' | 'maybe',
    attendeeCount: 1,
    accompanyingNames: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const { data: eventsData } = useQuery({
    queryKey: ['events-list', 'all'],
    queryFn: () => apiRequest<{ events: EventItem[] }>('/api/events?status=all'),
  });
  const events = eventsData?.events || [];

  useEffect(() => {
    if (!selectedEventId && events.length > 0) setSelectedEventId(String(events[0].id));
  }, [events, selectedEventId]);

  const activeEvent = events.find((e) => String(e.id) === selectedEventId);

  const { data: dashData, isLoading } = useQuery({
    queryKey: ['rsvp-dashboard', selectedEventId],
    queryFn: () =>
      apiRequest<{ metrics: RsvpDashboardMetrics; invitations: RsvpDashboardRow[] }>(
        `/api/invitations/event/${selectedEventId}/rsvp-dashboard`,
      ),
    enabled: Boolean(selectedEventId),
  });

  const { data: historyData, isLoading: loadingHistory } = useQuery({
    queryKey: ['invitation-history', detailRow?.id],
    queryFn: () =>
      apiRequest<{ history: RsvpHistoryEntry[]; checkins: any[] }>(`/api/invitations/${detailRow?.id}/history`),
    enabled: Boolean(detailRow?.id),
  });

  const metrics = dashData?.metrics || EMPTY_METRICS;
  const invitations = dashData?.invitations || [];

  const filtered = useMemo(() => {
    return invitations.filter((row) => {
      const rsvpStatus = row.rsvp_response || 'pending';
      const isCheckedIn = row.checked_in_count != null && Number(row.checked_in_count) > 0;

      if (filter === 'accepted' && rsvpStatus !== 'accepted') return false;
      if (filter === 'declined' && rsvpStatus !== 'declined') return false;
      if (filter === 'maybe' && rsvpStatus !== 'maybe') return false;
      if (filter === 'pending' && rsvpStatus !== 'pending') return false;
      if (filter === 'checked_in' && !isCheckedIn) return false;
      if (filter === 'not_checked_in' && isCheckedIn) return false;

      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const haystack = `${row.first_name} ${row.last_name} ${row.phone || ''} ${row.guest_phone || ''} ${row.email || ''} ${row.family_name || ''} ${row.reference_code}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [invitations, filter, search]);

  const invalidateDashboard = () => {
    queryClient.invalidateQueries({ queryKey: ['rsvp-dashboard', selectedEventId] });
    queryClient.invalidateQueries({ queryKey: ['event-invitations', selectedEventId] });
    queryClient.invalidateQueries({ queryKey: ['event-guests', selectedEventId] });
  };

  const getInvitationLink = (token: string) => `${window.location.origin}/invitation/${token}`;

  const copyInvitationLink = async (row: RsvpDashboardRow) => {
    const link = getInvitationLink(row.public_token);
    await navigator.clipboard.writeText(link);
    await apiRequest(`/api/invitations/${row.id}/share-log`, {
      method: 'POST',
      body: JSON.stringify({ channel: 'copy_link', recipient: row.phone || '' }),
    });
    showToast(`Copied invitation link for ${row.first_name} ${row.last_name}.`, 'success');
    invalidateDashboard();
  };

  const getWhatsAppShareUrl = (row: RsvpDashboardRow) => {
    const link = getInvitationLink(row.public_token);
    const msg = encodeURIComponent(
      `Dear ${row.first_name} ${row.last_name},\n\nYou are invited to ${activeEvent?.title || 'our event'} on ${activeEvent?.event_date || ''} at ${activeEvent?.venue_name || ''}.\n\nView your personal invitation and confirm attendance:\n${link}`,
    );
    const digits = (row.phone || row.guest_phone || '').replace(/[^\d]/g, '');
    return digits ? `https://wa.me/${digits}?text=${msg}` : `https://wa.me/?text=${msg}`;
  };

  const handleSaveCapacity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!capacityRow) return;
    setSaving(true);
    try {
      await apiRequest(`/api/invitations/${capacityRow.id}/capacity`, {
        method: 'PATCH',
        body: JSON.stringify({ authorizedGuestCount: Number(capacityValue) }),
      });
      showToast('Authorized guest capacity updated.', 'success');
      setCapacityRow(null);
      invalidateDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const openManualModal = (row: RsvpDashboardRow) => {
    setManualRow(row);
    setManualForm({
      response: row.rsvp_response || 'accepted',
      attendeeCount: row.attendee_count && row.attendee_count > 0 ? row.attendee_count : 1,
      accompanyingNames:
        row.accompanying_guests?.length > 0
          ? row.accompanying_guests.join(', ')
          : row.accompanying_names || '',
      notes: '',
    });
  };

  const handleSaveManualRsvp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualRow) return;
    setSaving(true);
    try {
      const namesList = manualForm.accompanyingNames
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiRequest(`/api/invitations/${manualRow.id}/manual-rsvp`, {
        method: 'PUT',
        body: JSON.stringify({
          response: manualForm.response,
          attendeeCount: manualForm.response === 'declined' ? 1 : Number(manualForm.attendeeCount),
          accompanyingGuestNames: namesList,
          notes: manualForm.notes || 'Manual RSVP update by organizer',
        }),
      });
      showToast('RSVP updated and recorded in audit history.', 'success');
      setManualRow(null);
      invalidateDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const exportReport = (format: 'xlsx' | 'csv') => {
    const rows = filtered.map((r) => ({
      Guest: `${r.first_name} ${r.last_name}`,
      Group: r.group_name || '',
      Phone: r.guest_phone || r.phone || '',
      Capacity: r.authorized_guest_count,
      RSVP: r.rsvp_response ? r.rsvp_response : 'Pending',
      ConfirmedHeadcount: r.rsvp_response === 'accepted' ? r.attendee_count || 1 : 0,
      AccompanyingCount:
        r.rsvp_response === 'accepted'
          ? r.accompanying_count ?? Math.max(0, (r.attendee_count || 1) - 1)
          : 0,
      AccompanyingNames: r.accompanying_guests?.join(', ') || r.accompanying_names || '',
      CheckInStatus:
        r.checked_in_count != null && r.checked_in_count > 0
          ? `Checked in (${r.checked_in_count})`
          : 'Not checked in',
      CheckedInAt: r.checked_in_at || '',
      Message: r.message_to_organizer || '',
      RespondedAt: r.responded_at || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'RSVP_Attendance_Report');
    XLSX.writeFile(wb, `rsvp_attendance_report.${format}`);
  };

  const statCards = [
    { label: 'Total invitations', value: metrics.totalInvitations, tone: 'text-[#172554]' },
    { label: 'Total invited guests', value: metrics.totalInvitedGuests, tone: 'text-[#172554]' },
    { label: 'Confirmed invitations', value: metrics.confirmedInvitations, tone: 'text-emerald-700' },
    { label: 'Confirmed attendees', value: metrics.confirmedAttendees, tone: 'text-emerald-700' },
    { label: 'Declined invitations', value: metrics.declinedInvitations, tone: 'text-red-600' },
    { label: 'Maybe responses', value: metrics.maybeResponses, tone: 'text-amber-700' },
    { label: 'Pending responses', value: metrics.pendingResponses, tone: 'text-slate-600' },
    { label: 'Total accompanying guests', value: metrics.totalAccompanyingGuests, tone: 'text-[#172554]' },
    { label: 'Expected attendance', value: metrics.expectedAttendance, tone: 'text-[#172554]' },
    { label: 'Actual checked-in attendance', value: metrics.actualCheckedInAttendance, tone: 'text-[#9A7B2C]' },
  ];

  const filterTabs: Array<{ key: FilterMode; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'accepted', label: 'Accepted' },
    { key: 'declined', label: 'Declined' },
    { key: 'maybe', label: 'Maybe' },
    { key: 'pending', label: 'Pending' },
    { key: 'checked_in', label: 'Checked in' },
    { key: 'not_checked_in', label: 'Not checked in' },
  ];

  const formatRsvpLabel = (r: string | null) => {
    if (r === 'accepted') return 'Accepted';
    if (r === 'declined') return 'Declined';
    if (r === 'maybe') return 'Maybe';
    return 'Pending';
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Attendance & Limits"
        title="RSVP & Attendance Dashboard"
        subtitle="Monitor invited headcounts, accompanying guests, manual overrides, audit trails, and gate arrivals."
        actions={
          <>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              aria-label="Select event"
              className="min-h-[42px] px-3 py-2 text-[13px] rounded-lg border border-[#E5E7EB] bg-white font-medium text-[#172554]"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
            <Button type="button" variant="secondary" onClick={() => exportReport('csv')} leftIcon={<Download className="w-4 h-4" />}>
              CSV
            </Button>
            <Button type="button" onClick={() => exportReport('xlsx')} leftIcon={<FileSpreadsheet className="w-4 h-4" />}>
              Export Report
            </Button>
          </>
        }
      />

      {/* 10 Organizer RSVP Statistics (§8) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {statCards.map((card) => (
          <div key={card.label} className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-[11px] font-medium text-slate-500">{card.label}</div>
            <div className={`mt-1 font-mono text-2xl font-bold tabular-nums ${card.tone}`}>{card.value}</div>
          </div>
        ))}
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {filterTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  filter === tab.key
                    ? 'bg-[#172554] text-white border-[#172554]'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[240px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by guest name or phone..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200"
            />
          </div>
        </div>
      </div>

      {/* Guest Table (§8) */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-[13px]">
          <thead className="bg-[#FAF8F2] border-b border-[#E5E7EB] text-[#6B7280] font-semibold">
            <tr>
              <th className="p-3.5">Guest</th>
              <th className="p-3.5 text-right">Invitation capacity</th>
              <th className="p-3.5">RSVP</th>
              <th className="p-3.5 text-right">Accompanying guests</th>
              <th className="p-3.5">Check-in</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-[#6B7280]">
                  Loading RSVP dashboard...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-[#6B7280]">
                  No invitations match the selected filter.
                </td>
              </tr>
            ) : (
              filtered.map((row) => {
                const isCheckedIn = row.checked_in_count != null && Number(row.checked_in_count) > 0;
                const accCount =
                  row.rsvp_response === 'accepted'
                    ? row.accompanying_count ?? Math.max(0, Number(row.attendee_count || 1) - 1)
                    : 0;
                return (
                  <tr key={row.id} className="hover:bg-[#FAF8F2]/60">
                    <td className="p-3.5">
                      <div className="font-semibold text-[#172554]">
                        {row.first_name} {row.last_name}
                      </div>
                      <div className="text-[12px] text-[#6B7280]">
                        {row.guest_phone || row.phone || row.reference_code}
                        {row.group_name ? ` · ${row.group_name}` : ''}
                      </div>
                    </td>
                    <td className="p-3.5 text-right font-mono tabular-nums font-semibold text-[#172554]">
                      {row.authorized_guest_count}
                    </td>
                    <td className="p-3.5">
                      <Badge
                        tone={
                          row.rsvp_response === 'accepted'
                            ? 'success'
                            : row.rsvp_response === 'declined'
                              ? 'danger'
                              : row.rsvp_response === 'maybe'
                                ? 'warning'
                                : 'neutral'
                        }
                      >
                        {formatRsvpLabel(row.rsvp_response)}
                      </Badge>
                      {row.rsvp_response === 'accepted' && row.attendee_count != null && (
                        <span className="text-[12px] text-[#6B7280] ml-1.5 tabular-nums">
                          ({row.attendee_count} total)
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-right">
                      <span className="font-mono tabular-nums text-[#172554]">{accCount}</span>
                      {row.accompanying_guests?.length > 0 && (
                        <div className="text-[12px] text-[#6B7280] truncate max-w-[180px] ml-auto">
                          {row.accompanying_guests.join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="p-3.5">
                      {isCheckedIn ? (
                        <Badge tone="success" className="tabular-nums">
                          Checked in ({row.checked_in_count})
                        </Badge>
                      ) : (
                        <span className="text-[#6B7280]">Not checked in</span>
                      )}
                    </td>
                    <td className="p-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailRow(row)}
                          title="View guest details & RSVP history"
                          className="p-2 rounded-lg border border-[#E5E7EB] text-[#172554] hover:bg-[#FAF8F2]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCapacityRow(row);
                            setCapacityValue(row.authorized_guest_count);
                          }}
                          title="Change authorized capacity"
                          className="p-2 rounded-lg border border-[#E5E7EB] text-[#172554] hover:bg-[#FAF8F2]"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openManualModal(row)}
                          title="Update RSVP manually"
                          className="p-2 rounded-lg border border-[#E5E7EB] text-[#172554] hover:bg-[#FAF8F2]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => copyInvitationLink(row)}
                          title="Copy invitation link"
                          className="p-2 rounded-lg border border-[#E5E7EB] text-[#172554] hover:bg-[#FAF8F2]"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={getWhatsAppShareUrl(row)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Resend via WhatsApp"
                          className="p-2 rounded-lg border border-emerald-200 text-[#124B3A] hover:bg-emerald-50"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Guest Details & RSVP Audit History Modal */}
      <Modal
        open={Boolean(detailRow)}
        onClose={() => setDetailRow(null)}
        title={detailRow ? `${detailRow.first_name} ${detailRow.last_name}` : undefined}
        subtitle={detailRow ? `Ref: ${detailRow.reference_code} · Authorized Capacity: ${detailRow.authorized_guest_count}` : undefined}
        size="lg"
      >
        {detailRow && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-[13px] bg-[#FAF8F2] p-4 rounded-xl border border-[#E5E7EB]">
              <div>
                <span className="text-[#6B7280] block">Phone</span>
                <strong className="text-[#172554]">{detailRow.guest_phone || detailRow.phone || '—'}</strong>
              </div>
              <div>
                <span className="text-[#6B7280] block">Email</span>
                <strong className="text-[#172554]">{detailRow.email || '—'}</strong>
              </div>
              <div>
                <span className="text-[#6B7280] block">Current RSVP</span>
                <strong className="capitalize text-[#172554]">{formatRsvpLabel(detailRow.rsvp_response)}</strong>
              </div>
              <div>
                <span className="text-[#6B7280] block">Check-In</span>
                <strong className="text-[#172554]">
                  {detailRow.checked_in_count ? `Checked in (${detailRow.checked_in_count})` : 'Not checked in'}
                </strong>
              </div>
              {(detailRow.accompanying_guests?.length > 0 || detailRow.accompanying_names) && (
                <div className="col-span-2">
                  <span className="text-[#6B7280] block">Accompanying Guests</span>
                  <strong className="text-[#172554]">
                    {detailRow.accompanying_guests?.length > 0
                      ? detailRow.accompanying_guests.join(', ')
                      : detailRow.accompanying_names}
                  </strong>
                </div>
              )}
              {detailRow.message_to_organizer && (
                <div className="col-span-2">
                  <span className="text-[#6B7280] block">Guest Message</span>
                  <p className="text-[#1F2937] mt-0.5">{detailRow.message_to_organizer}</p>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#172554]">
                <History className="w-3.5 h-3.5" /> RSVP Audit History
              </div>
              {loadingHistory ? (
                <p className="text-[13px] text-[#6B7280]">Loading history...</p>
              ) : !historyData?.history?.length ? (
                <p className="text-[13px] text-[#6B7280]">No RSVP changes recorded yet.</p>
              ) : (
                <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-xl">
                  {historyData.history.map((h) => (
                    <div key={h.id} className="p-3 text-[13px] flex items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold text-[#172554]">
                          {h.previous_response ? `${h.previous_response} → ` : ''}
                          <span className="capitalize">{h.new_response}</span> ({h.new_count} attendee(s))
                        </div>
                        <div className="text-[12px] text-[#6B7280] mt-0.5">
                          By {h.changed_by} {h.notes ? `· ${h.notes}` : ''}
                        </div>
                      </div>
                      <span className="font-mono text-[12px] text-[#6B7280] tabular-nums shrink-0">{h.changed_at}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Change Authorized Capacity Modal */}
      <Modal
        open={Boolean(capacityRow)}
        onClose={() => setCapacityRow(null)}
        title="Authorized Capacity"
        subtitle={capacityRow ? `Maximum attendees for ${capacityRow.first_name} ${capacityRow.last_name}` : undefined}
        size="sm"
      >
        {capacityRow && (
          <form onSubmit={handleSaveCapacity} className="space-y-4">
            <div>
              <label className="block text-[13px] font-medium text-[#1F2937] mb-1">Maximum Attendees (1–50)</label>
              <input
                type="number"
                min={1}
                max={50}
                required
                value={capacityValue}
                onChange={(e) => setCapacityValue(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                className="w-full px-3.5 py-2 text-[15px] rounded-lg border border-[#E5E7EB] tabular-nums"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setCapacityRow(null)}>Cancel</Button>
              <Button type="submit" loading={saving}>Update Capacity</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Manual RSVP Update Modal */}
      <Modal
        open={Boolean(manualRow)}
        onClose={() => setManualRow(null)}
        title={manualRow ? `Update RSVP: ${manualRow.first_name} ${manualRow.last_name}` : undefined}
      >
        {manualRow && (
          <form onSubmit={handleSaveManualRsvp} className="space-y-4 text-[13px]">
            <div>
              <label className="block font-medium text-[#1F2937] mb-1">Response</label>
              <select
                value={manualForm.response}
                onChange={(e) => setManualForm({ ...manualForm, response: e.target.value as any })}
                className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] bg-white"
              >
                <option value="accepted">Accepted (Attending)</option>
                <option value="declined">Declined</option>
                <option value="maybe">Maybe</option>
              </select>
            </div>

            {manualForm.response !== 'declined' && (
              <>
                <div>
                  <label className="block font-medium text-[#1F2937] mb-1">
                    Confirmed Attendees (Max {manualRow.authorized_guest_count})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={manualRow.authorized_guest_count}
                    value={manualForm.attendeeCount}
                    onChange={(e) =>
                      setManualForm({
                        ...manualForm,
                        attendeeCount: Math.min(manualRow.authorized_guest_count, Math.max(1, Number(e.target.value) || 1)),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] tabular-nums"
                  />
                </div>
                {manualForm.attendeeCount > 1 && (
                  <div>
                    <label className="block font-medium text-[#1F2937] mb-1">Accompanying Names (comma-separated)</label>
                    <input
                      value={manualForm.accompanyingNames}
                      onChange={(e) => setManualForm({ ...manualForm, accompanyingNames: e.target.value })}
                      placeholder="e.g., Marie Uwase, Eric Mugisha"
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB]"
                    />
                  </div>
                )}
              </>
            )}

            <div>
              <label className="block font-medium text-[#1F2937] mb-1">Audit Reason / Note</label>
              <input
                value={manualForm.notes}
                onChange={(e) => setManualForm({ ...manualForm, notes: e.target.value })}
                placeholder="e.g., Confirmed by phone call"
                className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setManualRow(null)}>Cancel</Button>
              <Button type="submit" loading={saving} leftIcon={<CheckCircle2 className="w-4 h-4" />}>
                Save RSVP Override
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
