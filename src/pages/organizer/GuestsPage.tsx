import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import { Download, FileSpreadsheet, Plus, Search, Sparkles, Trash2, Upload } from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import type { EventItem, GuestItem } from '../../types';

export function GuestsPage() {
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [selectedEventId, setSelectedEventId] = useState(searchParams.get('eventId') || '');
  const [search, setSearch] = useState('');
  const [rsvpFilter, setRsvpFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [deleteGuest, setDeleteGuest] = useState<GuestItem | null>(null);
  const [editingGuestId, setEditingGuestId] = useState<number | null>(null);
  const [importPreview, setImportPreview] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const [guestForm, setGuestForm] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    groupId: '',
    familyName: '',
    accompanyingGuestsAllowed: 0,
    specialNotes: '',
  });

  const { data: eventsData } = useQuery({
    queryKey: ['events-list', 'all'],
    queryFn: () => apiRequest<{ events: EventItem[] }>('/api/events?status=all'),
  });
  const events = eventsData?.events || [];

  useEffect(() => {
    if (!selectedEventId && events.length > 0) {
      setSelectedEventId(String(events[0].id));
    }
  }, [events, selectedEventId]);

  const { data: guestsData, isLoading } = useQuery({
    queryKey: ['event-guests', selectedEventId],
    queryFn: () =>
      apiRequest<{ guests: GuestItem[]; groups: Array<{ id: number; name: string }> }>(
        `/api/guests/event/${selectedEventId}`,
      ),
    enabled: Boolean(selectedEventId),
  });

  const guests = guestsData?.guests || [];
  const groups = guestsData?.groups || [];

  const filtered = useMemo(() => {
    return guests.filter((g) => {
      if (rsvpFilter !== 'all') {
        const status = g.rsvp_response || 'pending';
        if (status !== rsvpFilter) return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const text = `${g.first_name} ${g.last_name} ${g.phone || ''} ${g.email || ''} ${g.family_name || ''} ${g.reference_code}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [guests, rsvpFilter, search]);

  const handleAddGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId) return;
    setBusy(true);
    try {
      const payload = {
        eventId: Number(selectedEventId),
        groupId: guestForm.groupId ? Number(guestForm.groupId) : null,
        firstName: guestForm.firstName,
        lastName: guestForm.lastName,
        phone: guestForm.phone,
        email: guestForm.email,
        familyName: guestForm.familyName,
        accompanyingGuestsAllowed: Number(guestForm.accompanyingGuestsAllowed),
        specialNotes: guestForm.specialNotes,
      };
      if (editingGuestId) {
        const { eventId: _eventId, ...updatePayload } = payload;
        await apiRequest(`/api/guests/${editingGuestId}`, {
          method: 'PUT',
          body: JSON.stringify(updatePayload),
        });
        showToast('Guest updated.', 'success');
      } else {
        await apiRequest('/api/guests', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Guest added.', 'success');
      }
      setShowAddModal(false);
      setEditingGuestId(null);
      setGuestForm({ firstName: '', lastName: '', phone: '', email: '', groupId: '', familyName: '', accompanyingGuestsAllowed: 0, specialNotes: '' });
      queryClient.invalidateQueries({ queryKey: ['event-guests', selectedEventId] });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const openEditGuest = (guest: GuestItem) => {
    setEditingGuestId(guest.id);
    setGuestForm({
      firstName: guest.first_name,
      lastName: guest.last_name,
      phone: guest.phone || '',
      email: guest.email || '',
      groupId: guest.group_id ? String(guest.group_id) : '',
      familyName: guest.family_name || '',
      accompanyingGuestsAllowed: Number(guest.accompanying_guests_allowed || 0),
      specialNotes: guest.special_notes || '',
    });
    setShowAddModal(true);
  };

  const confirmDeleteGuest = async () => {
    if (!deleteGuest) return;
    setBusy(true);
    try {
      await apiRequest(`/api/guests/${deleteGuest.id}`, { method: 'DELETE' });
      showToast('Guest removed.', 'success');
      setDeleteGuest(null);
      queryClient.invalidateQueries({ queryKey: ['event-guests', selectedEventId] });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateAll = async () => {
    if (!selectedEventId) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ generatedCount: number }>('/api/invitations/generate', {
        method: 'POST',
        body: JSON.stringify({ eventId: Number(selectedEventId) }),
      });
      showToast(`Generated ${res.generatedCount} new personalized invitation(s).`, 'success');
      queryClient.invalidateQueries({ queryKey: ['event-guests', selectedEventId] });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedEventId) return;
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(firstSheet);
    try {
      const preview = await apiRequest('/api/guests/import/preview', {
        method: 'POST',
        body: JSON.stringify({ eventId: Number(selectedEventId), rows }),
      });
      setImportPreview(preview);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const confirmImport = async () => {
    if (!importPreview || !selectedEventId) return;
    const validRows = importPreview.rows.filter((r: any) => r.isValid && !r.isDuplicate);
    if (validRows.length === 0) {
      showToast('No new valid rows to import.', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ imported: number }>('/api/guests/import/confirm', {
        method: 'POST',
        body: JSON.stringify({ eventId: Number(selectedEventId), rows: validRows }),
      });
      showToast(`Successfully imported ${res.imported} guests.`, 'success');
      setImportPreview(null);
      setShowImportModal(false);
      queryClient.invalidateQueries({ queryKey: ['event-guests', selectedEventId] });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const downloadImportTemplate = () => {
    const sample = [
      {
        first_name: 'Aline',
        last_name: 'Mukamana',
        phone: '+250788111222',
        email: 'aline@example.com',
        group: 'VIP Family',
        family_name: 'Mukamana Family',
        accompanying_guests: 1,
        special_notes: 'Front row table',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Guests');
    XLSX.writeFile(wb, 'ubutumire_guest_import_template.xlsx');
  };

  const exportGuests = (format: 'csv' | 'xlsx') => {
    const rows = filtered.map((g) => ({
      Reference: g.reference_code,
      FirstName: g.first_name,
      LastName: g.last_name,
      Phone: g.phone || '',
      Email: g.email || '',
      Group: g.group_name || '',
      Family: g.family_name || '',
      AccompanyingAllowed: g.accompanying_guests_allowed,
      InvitationStatus: g.invitation_status || 'not_generated',
      RSVP: g.rsvp_response || 'pending',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'GuestList');
    XLSX.writeFile(wb, `guests_export.${format}`);
  };

  const handleBulkDelete = async () => {
    if (!selectedEventId || selectedIds.length === 0) return;
    setBusy(true);
    try {
      await apiRequest('/api/guests/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ eventId: Number(selectedEventId), guestIds: selectedIds }),
      });
      showToast(`Deleted ${selectedIds.length} guest(s).`, 'success');
      setSelectedIds([]);
      setConfirmBulkDelete(false);
      queryClient.invalidateQueries({ queryKey: ['event-guests', selectedEventId] });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Guest Directory"
        title="Guest Management"
        subtitle="Add guests, import CSV/Excel spreadsheets, configure party limits, and generate personal invitations."
        actions={
          <>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              aria-label="Select event"
              className="w-full min-h-[44px] max-w-full px-3 py-2 text-[13px] rounded-lg border border-[#E5E7EB] bg-white font-medium text-[#172554] sm:w-auto"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>{ev.title}</option>
              ))}
            </select>
            <Button type="button" variant="secondary" onClick={() => setShowImportModal(true)} leftIcon={<Upload className="w-4 h-4" />}>
              Import CSV/Excel
            </Button>
            <Button
              type="button"
              onClick={() => {
                setEditingGuestId(null);
                setGuestForm({ firstName: '', lastName: '', phone: '', email: '', groupId: '', familyName: '', accompanyingGuestsAllowed: 0, specialNotes: '' });
                setShowAddModal(true);
              }}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              Add Guest
            </Button>
          </>
        }
      />

      {/* Controls Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, ref..."
              className="w-full min-h-[44px] pl-9 pr-3 text-sm rounded-lg border border-slate-200"
            />
          </div>
          <select
            value={rsvpFilter}
            onChange={(e) => setRsvpFilter(e.target.value)}
            className="min-h-[44px] max-w-full px-3 text-sm rounded-lg border border-slate-200 bg-white"
          >
            <option value="all">All RSVP Statuses</option>
            <option value="accepted">Accepted</option>
            <option value="declined">Declined</option>
            <option value="maybe">Maybe</option>
            <option value="pending">Pending</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmBulkDelete(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete ({selectedIds.length})
            </button>
          )}
          <button
            type="button"
            disabled={busy || !selectedEventId}
            onClick={handleGenerateAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#D4AF37] text-[#172554] text-xs font-semibold hover:bg-amber-300"
          >
            <Sparkles className="w-3.5 h-3.5" /> Generate Invitations
          </button>
          <button
            type="button"
            onClick={() => exportGuests('csv')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => exportGuests('xlsx')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-[13px]">
          <thead className="bg-[#FAF8F2] border-b border-[#E5E7EB] text-[#6B7280] font-semibold">
            <tr>
              <th className="p-3.5 w-8">
                <input
                  type="checkbox"
                  checked={filtered.length > 0 && selectedIds.length === filtered.length}
                  onChange={(e) => setSelectedIds(e.target.checked ? filtered.map((g) => g.id) : [])}
                />
              </th>
              <th className="p-3.5">Guest</th>
              <th className="p-3.5">Contact</th>
              <th className="p-3.5">Group / Family</th>
              <th className="p-3.5 text-right">Extra</th>
              <th className="p-3.5">Invitation</th>
              <th className="p-3.5">RSVP</th>
              <th className="p-3.5">Ref</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {isLoading ? (
              <tr><td colSpan={9} className="p-8 text-center text-[#6B7280]">Loading guests...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={9} className="p-8 text-center text-[#6B7280]">No guests found for this event.</td></tr>
            ) : (
              filtered.map((g) => (
                <tr key={g.id} className="hover:bg-[#FAF8F2]/60">
                  <td className="p-3.5">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(g.id)}
                      onChange={(e) =>
                        setSelectedIds((prev) =>
                          e.target.checked ? [...prev, g.id] : prev.filter((id) => id !== g.id),
                        )
                      }
                    />
                  </td>
                  <td className="p-3.5 font-semibold text-[#172554]">
                    {g.first_name} {g.last_name}
                  </td>
                  <td className="p-3.5 text-[#1F2937]">
                    <div>{g.phone || '—'}</div>
                    <div className="text-[12px] text-[#6B7280]">{g.email || ''}</div>
                  </td>
                  <td className="p-3.5 text-[#1F2937]">{g.group_name || g.family_name || '—'}</td>
                  <td className="p-3.5 text-right font-mono tabular-nums">+{g.accompanying_guests_allowed}</td>
                  <td className="p-3.5 capitalize">
                    <Badge tone={g.invitation_status ? 'gold' : 'neutral'}>{g.invitation_status || 'Not generated'}</Badge>
                  </td>
                  <td className="p-3.5 capitalize">
                    <Badge
                      tone={
                        g.rsvp_response === 'accepted'
                          ? 'success'
                          : g.rsvp_response === 'declined'
                            ? 'danger'
                            : g.rsvp_response === 'maybe'
                              ? 'warning'
                              : 'neutral'
                      }
                    >
                      {g.rsvp_response || 'Pending'}
                    </Badge>
                  </td>
                  <td className="p-3.5 font-mono text-[12px] text-[#6B7280]">{g.reference_code}</td>
                  <td className="p-3.5">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => openEditGuest(g)}
                        className="min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] text-[12px] font-medium text-[#172554] hover:bg-[#FAF8F2]"
                        aria-label={`Edit ${g.first_name} ${g.last_name}`}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteGuest(g)}
                        className="min-h-[44px] min-w-[44px] rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                        aria-label={`Remove ${g.first_name} ${g.last_name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add Guest Modal */}
      <Modal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="Add Guest"
        subtitle="Register an invited guest and assign their maximum party size."
      >
        <form onSubmit={handleAddGuest} className="space-y-4 text-[13px]">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-medium text-[#1F2937] mb-1">First Name *</label>
              <input required value={guestForm.firstName} onChange={(e) => setGuestForm({ ...guestForm, firstName: e.target.value })} className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB]" />
            </div>
            <div>
              <label className="block font-medium text-[#1F2937] mb-1">Last Name *</label>
              <input required value={guestForm.lastName} onChange={(e) => setGuestForm({ ...guestForm, lastName: e.target.value })} className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB]" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-medium text-[#1F2937] mb-1">Phone</label>
              <input value={guestForm.phone} onChange={(e) => setGuestForm({ ...guestForm, phone: e.target.value })} placeholder="+250..." className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB]" />
            </div>
            <div>
              <label className="block font-medium text-[#1F2937] mb-1">Email</label>
              <input type="email" value={guestForm.email} onChange={(e) => setGuestForm({ ...guestForm, email: e.target.value })} className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB]" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block font-medium text-[#1F2937] mb-1">Guest Group</label>
              <select
                value={guestForm.groupId}
                onChange={(e) => {
                  const nextGroupId = e.target.value;
                  const grp = groups.find((item: any) => String(item.id) === nextGroupId) as any;
                  const ev = events.find((item) => String(item.id) === selectedEventId);
                  const fallbackMax = ev?.default_max_attendees || 1;
                  const targetMax = grp?.default_max_attendees ?? fallbackMax;
                  setGuestForm({
                    ...guestForm,
                    groupId: nextGroupId,
                    accompanyingGuestsAllowed: Math.max(0, Number(targetMax) - 1),
                  });
                }}
                className="w-full min-h-[44px] px-2 rounded-lg border border-[#E5E7EB] bg-white"
              >
                <option value="">None</option>
                {groups.map((grp: any) => (
                  <option key={grp.id} value={grp.id}>
                    {grp.name} {grp.default_max_attendees ? `(Max ${grp.default_max_attendees})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#1F2937] mb-1">Family Name</label>
              <input value={guestForm.familyName} onChange={(e) => setGuestForm({ ...guestForm, familyName: e.target.value })} className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB]" />
            </div>
            <div>
              <label className="block font-medium text-[#1F2937] mb-1">
                Extra Guests (Total: {1 + Number(guestForm.accompanyingGuestsAllowed || 0)})
              </label>
              <input type="number" min={0} max={49} value={guestForm.accompanyingGuestsAllowed} onChange={(e) => setGuestForm({ ...guestForm, accompanyingGuestsAllowed: Math.max(0, Number(e.target.value) || 0) })} className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] tabular-nums" />
            </div>
          </div>
          <div className="pt-3 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setShowAddModal(false)}>Cancel</Button>
            <Button type="submit" loading={busy}>Save Guest</Button>
          </div>
        </form>
      </Modal>

      {/* Import Modal */}
      <Modal
        open={showImportModal}
        onClose={() => setShowImportModal(false)}
        title="Import Guests from CSV or Excel"
        subtitle="Upload an .xlsx or .csv file to preview and validate guest records."
        size="lg"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
            <button type="button" onClick={downloadImportTemplate} className="text-[#172554] font-semibold underline">
              Download Sample Excel Template (.xlsx)
            </button>
            <input type="file" accept=".csv,.xlsx,.xls" onChange={handleFileUpload} className="text-[13px]" />
          </div>

          {importPreview && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-4 text-[13px] bg-[#FAF8F2] p-3.5 rounded-xl border border-[#E5E7EB] tabular-nums">
                <span>Total Rows: <strong>{importPreview.total}</strong></span>
                <span className="text-[#124B3A]">Ready to Import: <strong>{importPreview.validCount}</strong></span>
                <span className="text-amber-800">Duplicates Skipped: <strong>{importPreview.duplicateCount}</strong></span>
                <span className="text-red-600">Invalid Rows: <strong>{importPreview.invalidCount}</strong></span>
              </div>
              <div className="max-h-60 overflow-auto border border-[#E5E7EB] rounded-lg">
                <table className="w-full min-w-[560px] text-[12px] text-left">
                  <thead className="bg-[#FAF8F2] border-b border-[#E5E7EB]">
                    <tr>
                      <th className="p-2.5">#</th>
                      <th className="p-2.5">Name</th>
                      <th className="p-2.5">Phone / Email</th>
                      <th className="p-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {importPreview.rows.map((r: any) => (
                      <tr key={r.rowNumber}>
                        <td className="p-2.5 tabular-nums">{r.rowNumber}</td>
                        <td className="p-2.5">{r.firstName} {r.lastName}</td>
                        <td className="p-2.5">{r.phone || r.email || '—'}</td>
                        <td className="p-2.5">
                          {!r.isValid ? (
                            <span className="text-red-600">{r.errors.join(', ')}</span>
                          ) : r.isDuplicate ? (
                            <span className="text-amber-700">Duplicate</span>
                          ) : (
                            <span className="text-[#124B3A] font-medium">Valid</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setImportPreview(null)}>Reset</Button>
                <Button type="button" loading={busy} disabled={importPreview.validCount === 0} onClick={confirmImport}>
                  Confirm Import ({importPreview.validCount})
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmBulkDelete}
        title="Delete Selected Guests?"
        message={`This will permanently remove ${selectedIds.length} guest(s) and their invitations/RSVPs.`}
        confirmLabel="Delete Guests"
        loading={busy}
        onConfirm={handleBulkDelete}
        onCancel={() => setConfirmBulkDelete(false)}
      />
    </div>
  );
}
