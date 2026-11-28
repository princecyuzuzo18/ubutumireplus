import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
  Edit3,
  Minus,
  Plus,
  QrCode,
  Search,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { Select } from '../../components/ui/Select';
import { StatisticsCard } from '../../components/ui/StatisticsCard';
import { useToast } from '../../contexts/ToastContext';
import { apiDownload, apiRequest } from '../../services/api';
import type { EventItem } from '../../types';

export function QrCheckinPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [selectedEventId, setSelectedEventId] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [activeCode, setActiveCode] = useState('');
  const [arrivingCount, setArrivingCount] = useState(1);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [correctionLog, setCorrectionLog] = useState<any>(null);
  const [correctionCount, setCorrectionCount] = useState(1);
  const [correctionNote, setCorrectionNote] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const { data: eventsData } = useQuery({
    queryKey: ['events-list', 'all'],
    queryFn: () => apiRequest<{ events: EventItem[] }>('/api/events?status=all'),
  });
  const events = eventsData?.events || [];

  useEffect(() => {
    if (!selectedEventId && events.length > 0) setSelectedEventId(String(events[0].id));
  }, [events, selectedEventId]);

  const { data: checkinData } = useQuery({
    queryKey: ['event-checkins', selectedEventId],
    queryFn: () => apiRequest<{ logs: any[]; summary: any }>(`/api/checkin/event/${selectedEventId}`),
    enabled: Boolean(selectedEventId),
  });

  const logs = checkinData?.logs || [];
  const summary = checkinData?.summary || {
    total_guests: 0,
    total_accepted: 0,
    total_accepted_attendees: 0,
    total_checked_in: 0,
    total_checked_in_attendees: 0,
  };

  // Step 1: Verify QR pass (preview guest, RSVP status, authorized capacity) without committing immediately
  const verifyPass = async (code: string) => {
    if (!selectedEventId || !code.trim()) return;
    setBusy(true);
    try {
      const trimmed = code.trim();
      setActiveCode(trimmed);
      const res = await apiRequest('/api/checkin/verify', {
        method: 'POST',
        body: JSON.stringify({
          eventId: Number(selectedEventId),
          code: trimmed,
          commitCheckIn: false,
        }),
      });
      setResult(res);
      if (res.guest) {
        const defaultCount = Math.min(
          res.guest.maxAttendees || 1,
          Math.max(1, Number(res.guest.rsvpAttendeeCount || res.guest.maxAttendees || 1)),
        );
        setArrivingCount(defaultCount);
      }
    } catch (err: any) {
      setResult({ valid: false, status: 'invalid', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  // Step 2: Confirm arriving attendee count and record attendance in transaction
  const commitAttendance = async (forceOverride = false, reason = '') => {
    if (!selectedEventId || !activeCode) return;
    if (forceOverride && reason.trim().length < 5) {
      showToast('Please give a clear reason before overriding a check-in.', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest('/api/checkin/verify', {
        method: 'POST',
        body: JSON.stringify({
          eventId: Number(selectedEventId),
          code: activeCode,
          attendeesCount: Number(arrivingCount),
          commitCheckIn: true,
          forceOverride,
          overrideReason: forceOverride ? reason.trim() : undefined,
        }),
      });
      setResult(res);
      setOverrideModalOpen(false);
      setOverrideReason('');
      queryClient.invalidateQueries({ queryKey: ['event-checkins', selectedEventId] });
      queryClient.invalidateQueries({ queryKey: ['rsvp-dashboard', selectedEventId] });
      if (res.status === 'checked_in') {
        showToast(`${res.guest?.firstName} ${res.guest?.lastName} checked in (${arrivingCount}).`, 'success');
      }
    } catch (err: any) {
      const failedStatus = /maximum of/.test(err.message) ? 'guest_limit_exceeded' : 'invalid';
      setResult((prev: any) => ({ ...prev, valid: false, status: failedStatus, message: err.message }));
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctionLog) return;
    setBusy(true);
    try {
      await apiRequest(`/api/checkin/${correctionLog.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          attendeesCount: Number(correctionCount),
          notes: correctionNote,
        }),
      });
      showToast('Check-in count corrected and audited.', 'success');
      setCorrectionLog(null);
      setCorrectionNote('');
      queryClient.invalidateQueries({ queryKey: ['event-checkins', selectedEventId] });
      queryClient.invalidateQueries({ queryKey: ['rsvp-dashboard', selectedEventId] });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const exportAttendance = async () => {
    if (!selectedEventId) return;
    try {
      await apiDownload(
        `/api/checkin/event/${selectedEventId}/export`,
        `attendance-event-${selectedEventId}.csv`,
      );
      showToast('Attendance CSV downloaded.', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const startScanner = async () => {
    try {
      setScanning(true);
      await new Promise((r) => setTimeout(r, 80));
      const qr = new Html5Qrcode('qr-reader-container');
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          // Keep the viewfinder smaller than the rendered scanner on phones;
          // a fixed 220px box fails on narrow or zoomed screens.
          qrbox: (width, height) => ({
            width: Math.max(120, Math.min(220, Math.floor(width * 0.8))),
            height: Math.max(120, Math.min(220, Math.floor(height * 0.6))),
          }),
        },
        (decodedText) => {
          setManualCode(decodedText);
          verifyPass(decodedText);
          stopScanner();
        },
        () => {},
      );
    } catch {
      setScanning(false);
      showToast('Camera unavailable or permission denied. Use manual lookup below.', 'error');
    }
  };

  const stopScanner = async () => {
    try {
      if (scannerRef.current) {
        await scannerRef.current.stop();
        await scannerRef.current.clear();
        scannerRef.current = null;
      }
    } catch {
      // ignore
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Door Control"
        title="Event Entrance & QR Check-In"
        subtitle="Ultra-clear gate verification for scanning guest QR passes, confirming headcount limits, and logging arrivals."
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <div className="w-full sm:w-72">
              <Select
                aria-label="Select event for QR check-in"
                value={selectedEventId}
                onChange={(e) => {
                  setSelectedEventId(e.target.value);
                  setResult(null);
                }}
              >
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              type="button"
              variant="secondary"
              leftIcon={<Download className="w-4 h-4" />}
              onClick={exportAttendance}
              disabled={!selectedEventId}
            >
              Export CSV
            </Button>
          </div>
        }
      />

      {/* High-Contrast Attendance Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatisticsCard
          label="Total Invited Parties"
          value={summary.total_guests}
          icon={<Users className="w-4 h-4 text-[#172554]" />}
          accent="navy"
        />
        <StatisticsCard
          label="Confirmed Attendees (RSVP)"
          value={summary.total_accepted_attendees ?? summary.total_accepted}
          icon={<CheckCircle2 className="w-4 h-4 text-[#124B3A]" />}
          accent="emerald"
        />
        <StatisticsCard
          label="Parties Checked In"
          value={summary.total_checked_in}
          icon={<QrCode className="w-4 h-4 text-[#172554]" />}
          accent="navy"
        />
        <StatisticsCard
          label="Actual Checked-In People"
          value={summary.total_checked_in_attendees ?? summary.total_checked_in}
          icon={<UserCheck className="w-4 h-4 text-[#9A7B2C]" />}
          accent="gold"
        />
      </div>

      {/* High-Contrast Gate Scanner Console & Attendance Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white rounded-2xl border-2 border-[#172554] p-6 space-y-5 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-[18px] font-semibold text-[#172554]">Gate Pass Scanner</h2>
              <p className="text-[13px] text-[#6B7280]">Scan camera QR or enter guest code below</p>
            </div>
            {!scanning ? (
              <Button type="button" size="lg" onClick={startScanner} leftIcon={<Camera className="w-4 h-4" />} className="w-full sm:w-auto">
                Start Camera
              </Button>
            ) : (
              <Button type="button" size="lg" variant="danger" onClick={stopScanner} leftIcon={<CameraOff className="w-4 h-4" />} className="w-full sm:w-auto">
                Stop Camera
              </Button>
            )}
          </div>

          {scanning && (
            <div id="qr-reader-container" className="min-w-0 w-full rounded-xl overflow-hidden border-2 border-[#172554] bg-[#111111]" />
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              verifyPass(manualCode);
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <div className="flex-1">
              <Input
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Scan QR token or Ref (GST-...)"
                leftIcon={<Search className="w-4 h-4" />}
                className="min-h-[48px]"
              />
            </div>
            <Button type="submit" variant="gold" size="lg" loading={busy}>
              Verify Pass
            </Button>
          </form>

          {result && (
            <div
              role="status"
              aria-live="polite"
              className={`rounded-xl border-2 p-5 space-y-4 ${
                result.status === 'checked_in' || result.status === 'verified'
                  ? 'border-[#124B3A] bg-emerald-50 text-[#0A2E23]'
                  : result.status === 'already_checked_in' || result.status === 'not_confirmed'
                    ? 'border-amber-600 bg-amber-50 text-amber-950'
                    : 'border-red-600 bg-red-50 text-red-950'
              }`}
            >
              <div className="flex items-start gap-3">
                {(result.status === 'checked_in' || result.status === 'verified') && (
                  <CheckCircle2 className="w-6 h-6 text-[#124B3A] shrink-0 mt-0.5" />
                )}
                {(result.status === 'already_checked_in' || result.status === 'not_confirmed') && (
                  <AlertTriangle className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
                )}
                {(result.status === 'invalid' || result.status === 'guest_limit_exceeded') && (
                  <XCircle className="w-6 h-6 text-red-700 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="text-[12px] font-bold uppercase tracking-wider opacity-80">
                    {result.status === 'checked_in'
                      ? 'Checked In'
                      : result.status === 'verified'
                        ? 'Pass Verified'
                        : result.status === 'already_checked_in'
                          ? 'Already Checked In'
                          : result.status === 'not_confirmed'
                            ? 'RSVP Not Confirmed'
                            : 'Verification Denied'}
                  </div>
                  <div className="text-[15px] font-semibold mt-0.5">{result.message}</div>
                </div>
              </div>

              {result.guest && (
                <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 space-y-2 text-[14px] text-[#1F2937]">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#6B7280]">Guest Name</span>
                    <strong className="text-[#172554]">
                      {result.guest.firstName} {result.guest.lastName}
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#6B7280]">RSVP Status</span>
                    <strong className="capitalize">{result.guest.rsvpResponse}</strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#6B7280]">Authorized Capacity</span>
                    <strong className="tabular-nums font-mono text-[#172554]">{result.guest.maxAttendees}</strong>
                  </div>
                  {result.checkIn && (
                    <div className="flex justify-between gap-2">
                      <span className="text-[#6B7280]">Recorded Arriving</span>
                      <strong className="text-[#124B3A] tabular-nums font-mono">
                        {result.checkIn.attendeesCheckedIn} attendee(s)
                      </strong>
                    </div>
                  )}
                </div>
              )}

              {result.status === 'verified' && result.guest && (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between gap-3 bg-white rounded-xl border border-[#E5E7EB] p-3">
                    <span className="text-[14px] font-semibold text-[#172554]">Arriving Today</span>
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setArrivingCount((c) => Math.max(1, c - 1))}
                        className="w-11 h-11 rounded-lg border border-[#E5E7EB] bg-[#F5F6FA] text-[#172554] hover:bg-[#E5E7EB] flex items-center justify-center"
                        aria-label="Decrease arriving guests"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-10 text-center font-mono text-lg font-bold tabular-nums text-[#172554]">
                        {arrivingCount}
                      </span>
                      <button
                        type="button"
                        onClick={() => setArrivingCount((c) => Math.min(result.guest.maxAttendees, c + 1))}
                        className="w-11 h-11 rounded-lg border border-[#E5E7EB] bg-[#F5F6FA] text-[#172554] hover:bg-[#E5E7EB] flex items-center justify-center"
                        aria-label="Increase arriving guests"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="lg"
                    loading={busy}
                    onClick={() => commitAttendance(false)}
                    className="w-full whitespace-normal text-center"
                  >
                    Record Check-In ({arrivingCount}/{result.guest.maxAttendees})
                  </Button>
                </div>
              )}

              {(result.status === 'already_checked_in' || result.status === 'not_confirmed') && result.guest && (
                <Button
                  type="button"
                  size="lg"
                  loading={busy}
                  onClick={() => setOverrideModalOpen(true)}
                  className="w-full whitespace-normal text-center bg-amber-700 hover:bg-amber-800 text-white"
                >
                  Staff Override Check-In ({arrivingCount})
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Attendance History & Staff Corrections */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6">
          <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
            <h2 className="text-[18px] font-semibold text-[#172554]">Attendance Log &amp; Staff Corrections</h2>
            <Badge tone="navy" className="tabular-nums">{logs.length} arrivals</Badge>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead className="text-[#6B7280] border-b border-[#E5E7EB]">
                <tr>
                  <th className="py-2.5">Guest</th>
                  <th className="py-2.5 text-right">Checked In</th>
                  <th className="py-2.5">Verified By</th>
                  <th className="py-2.5">Timestamp</th>
                  <th className="py-2.5 text-right">Correction</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#6B7280]">
                      No guests checked in yet for this event.
                    </td>
                  </tr>
                ) : (
                  logs.map((log: any) => {
                    const maxCap = Number(log.authorized_guest_count || 1 + Number(log.accompanying_guests_allowed || 0));
                    return (
                      <tr key={log.id} className="hover:bg-[#FAF8F2]/60">
                        <td className="py-3">
                          <div className="font-semibold text-[#172554]">
                            {log.first_name} {log.last_name}
                          </div>
                          <div className="text-[12px] font-mono text-[#6B7280]">{log.reference_code}</div>
                          {log.notes && <div className="text-[12px] text-amber-800 mt-0.5">{log.notes}</div>}
                        </td>
                        <td className="py-3 text-right font-mono tabular-nums font-bold text-[#172554]">
                          {log.attendees_checked_in} / {maxCap}
                        </td>
                        <td className="py-3 text-[#1F2937]">
                          {log.staff_first_name} {log.staff_last_name}
                        </td>
                        <td className="py-3 font-mono text-[#6B7280] tabular-nums text-[12px]">{log.checked_in_at}</td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setCorrectionLog(log);
                              setCorrectionCount(log.attendees_checked_in);
                              setCorrectionNote('');
                            }}
                            title="Correct attendee count"
                            aria-label={`Correct check-in count for ${log.first_name} ${log.last_name}`}
                            className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E5E7EB] text-[#172554] hover:bg-[#FAF8F2]"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Staff Correction Modal */}
      <Modal
        open={Boolean(correctionLog)}
        onClose={() => setCorrectionLog(null)}
        title="Correct Check-In Count"
        subtitle={correctionLog ? `Update arrived attendee count for ${correctionLog.first_name} ${correctionLog.last_name}` : undefined}
        size="sm"
      >
        {correctionLog && (
          <form onSubmit={handleSaveCorrection} className="space-y-4">
            <Input
              label={`Corrected Attendees (Max ${correctionLog.authorized_guest_count || 1 + (correctionLog.accompanying_guests_allowed || 0)})`}
              type="number"
              min={1}
              max={correctionLog.authorized_guest_count || 1 + (correctionLog.accompanying_guests_allowed || 0)}
              required
              value={correctionCount}
              onChange={(e) => setCorrectionCount(Math.max(1, Number(e.target.value) || 1))}
              className="tabular-nums"
            />
            <Input
              label="Reason for Correction"
              required
              value={correctionNote}
              onChange={(e) => setCorrectionNote(e.target.value)}
              placeholder="e.g., Spouse arrived 20 minutes later"
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setCorrectionLog(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={busy}>
                Save Correction
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Required reason for any staff override */}
      <Modal
        open={overrideModalOpen}
        onClose={() => {
          setOverrideModalOpen(false);
          setOverrideReason('');
        }}
        title="Staff Override Check-In"
        subtitle="Overrides are recorded in the audit log. Explain why this guest may enter."
        size="sm"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            commitAttendance(true, overrideReason);
          }}
        >
          <Input
            label="Reason for Override"
            required
            minLength={5}
            maxLength={255}
            value={overrideReason}
            onChange={(e) => setOverrideReason(e.target.value)}
            placeholder="e.g., Guest confirmed by phone at the gate"
          />
          <p className="text-[13px] text-[#6B7280]">
            The reason is saved with the attendance record and shown to other organizers.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setOverrideModalOpen(false);
                setOverrideReason('');
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={busy}>
              Confirm Override
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
