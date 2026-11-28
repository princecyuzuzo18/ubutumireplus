import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import { Download, FileSpreadsheet, FileText, Table2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatisticsCard } from '../../components/ui/StatisticsCard';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiRequest } from '../../services/api';

interface ReportRow {
  id: number;
  title: string;
  slug: string;
  event_date: string;
  venue_name: string;
  status: string;
  guests: number;
  invitationsGenerated: number;
  invitationsSent: number;
  deliveredInvitations: number;
  invitationsOpened: number;
  acceptedRsvps: number;
  declinedRsvps: number;
  maybeRsvps: number;
  pendingRsvps: number;
  expectedAttendance: number;
  actualAttendance: number;
  checkedIn: number;
  checkInPercentage: number;
}

interface ReportSummary {
  totals: Record<string, number>;
  events: ReportRow[];
}

export function ReportsPage() {
  const { t } = useLanguage();
  const r = t.dashboard.reportCenter;
  const [selectedEventId, setSelectedEventId] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['reports-summary'],
    queryFn: () => apiRequest<ReportSummary>('/api/reports/summary'),
  });

  const events = data?.events || [];
  const totals = data?.totals || {};

  useEffect(() => {
    if (!selectedEventId && events.length > 0) setSelectedEventId(String(events[0].id));
  }, [events, selectedEventId]);

  const { data: detail } = useQuery({
    queryKey: ['report-detail', selectedEventId],
    queryFn: () => apiRequest<any>(`/api/analytics/events/${selectedEventId}`),
    enabled: Boolean(selectedEventId),
  });

  const fmt = (value: unknown) => Number(value ?? 0).toLocaleString();
  const selectedEvent = events.find((event) => String(event.id) === selectedEventId);

  const summaryCards = [
    { label: r.event, value: fmt(totals.totalEvents) },
    { label: r.guests, value: fmt(totals.totalGuests) },
    { label: r.summary, value: fmt(totals.invitationsGenerated) },
    { label: r.accepted, value: fmt(totals.acceptedRsvps) },
    { label: r.actual, value: fmt(totals.actualAttendance) },
    { label: r.checkInRate, value: `${fmt(totals.checkInPercentage)}%` },
  ];

  const reportRows = events.map((event) => ({
    [r.event]: event.title,
    [r.date]: event.event_date,
    [r.venue]: event.venue_name,
    [r.status]: event.status,
    [r.guests]: Number(event.guests || 0),
    [r.sent]: Number(event.invitationsSent || 0),
    [r.delivered]: Number(event.deliveredInvitations || 0),
    [r.opened]: Number(event.invitationsOpened || 0),
    [r.accepted]: Number(event.acceptedRsvps || 0),
    [r.declined]: Number(event.declinedRsvps || 0),
    [r.maybe]: Number(event.maybeRsvps || 0),
    [r.pending]: Number(event.pendingRsvps || 0),
    [r.expected]: Number(event.expectedAttendance || 0),
    [r.actual]: Number(event.actualAttendance || 0),
    [r.checkInRate]: `${Number(event.checkInPercentage || 0)}%`,
  }));

  const exportTable = (format: 'csv' | 'xlsx') => {
    const ws = XLSX.utils.json_to_sheet(reportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'OrganizationReport');
    XLSX.writeFile(wb, `ubutumire_report.${format}`);
  };

  const exportPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('UBUTUMIRE PLUS - Organization Report', 14, 18);
    doc.setFontSize(10);
    doc.text(
      `${r.totals}: ${fmt(totals.totalEvents)} | ${r.guests}: ${fmt(totals.totalGuests)} | ${r.accepted}: ${fmt(totals.acceptedRsvps)} | ${r.actual}: ${fmt(totals.actualAttendance)}`,
      14,
      28,
    );
    let y = 40;
    reportRows.forEach((row, index) => {
      if (y > 275) {
        doc.addPage();
        y = 20;
      }
      const title = String(row[r.event] || `#${index + 1}`).slice(0, 48);
      doc.setFont('helvetica', 'bold');
      doc.text(`${index + 1}. ${title}`, 14, y);
      doc.setFont('helvetica', 'normal');
      doc.text(
        `${r.date}: ${row[r.date]} | ${r.guests}: ${row[r.guests]} | ${r.accepted}: ${row[r.accepted]} | ${r.actual}: ${row[r.actual]} | ${r.checkInRate}: ${row[r.checkInRate]}`,
        18,
        y + 6,
      );
      y += 16;
    });
    doc.save('ubutumire_report.pdf');
  };

  const groupDistribution = detail?.groupDistribution || [];
  const timeline = detail?.activityTimeline || [];
  const detailMetrics = detail?.metrics || {};

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={r.eyebrow}
        title={r.title}
        subtitle={r.subtitle}
        actions={
          <>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              aria-label={r.selectEvent}
              className="w-full min-h-[44px] max-w-full px-3 py-2 text-[13px] rounded-lg border border-[#E5E7EB] bg-white font-medium text-[#172554] sm:w-auto"
            >
              <option value="">{r.allEvents}</option>
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title}
                </option>
              ))}
            </select>
            <Button variant="secondary" onClick={() => exportTable('csv')} leftIcon={<Download className="w-4 h-4" />}>
              {r.exportCsv}
            </Button>
            <Button variant="secondary" onClick={() => exportTable('xlsx')} leftIcon={<FileSpreadsheet className="w-4 h-4" />}>
              {r.exportExcel}
            </Button>
            <Button onClick={exportPdf} leftIcon={<FileText className="w-4 h-4" />}>
              {r.exportPdf}
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {summaryCards.map((card) => (
          <StatisticsCard key={card.label} label={card.label} value={isLoading ? '—' : card.value} />
        ))}
      </div>

      {events.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#E5E7EB] py-8">
          <EmptyState
            icon={<Table2 className="w-6 h-6 text-[#9A7B2C]" />}
            title={r.noEvents}
            description={r.noEventsDesc}
          />
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3">
            <h2 className="text-[16px] font-semibold text-[#172554]">{r.summary}</h2>
            <span className="text-[12px] text-[#6B7280] tabular-nums">{events.length} {r.event}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-[13px]">
              <thead className="bg-[#FAF8F2] text-[#172554]">
                <tr>
                  {[r.event, r.date, r.status, r.guests, r.sent, r.delivered, r.opened, r.accepted, r.declined, r.maybe, r.pending, r.expected, r.actual, r.checkInRate].map((label) => (
                    <th key={label} className="text-left px-4 py-3 font-semibold whitespace-nowrap">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {events.map((event) => (
                  <tr key={event.id} className="hover:bg-[#FAF8F2]/60">
                    <td className="px-4 py-3 font-medium text-[#172554] whitespace-nowrap">{event.title}</td>
                    <td className="px-4 py-3 tabular-nums whitespace-nowrap">{event.event_date}</td>
                    <td className="px-4 py-3 capitalize whitespace-nowrap">{event.status}</td>
                    <td className="px-4 py-3 tabular-nums">{fmt(event.guests)}</td>
                    <td className="px-4 py-3 tabular-nums">{fmt(event.invitationsSent)}</td>
                    <td className="px-4 py-3 tabular-nums">{fmt(event.deliveredInvitations)}</td>
                    <td className="px-4 py-3 tabular-nums">{fmt(event.invitationsOpened)}</td>
                    <td className="px-4 py-3 tabular-nums">{fmt(event.acceptedRsvps)}</td>
                    <td className="px-4 py-3 tabular-nums">{fmt(event.declinedRsvps)}</td>
                    <td className="px-4 py-3 tabular-nums">{fmt(event.maybeRsvps)}</td>
                    <td className="px-4 py-3 tabular-nums">{fmt(event.pendingRsvps)}</td>
                    <td className="px-4 py-3 tabular-nums">{fmt(event.expectedAttendance)}</td>
                    <td className="px-4 py-3 tabular-nums">{fmt(event.actualAttendance)}</td>
                    <td className="px-4 py-3 tabular-nums">{fmt(event.checkInPercentage)}%</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#FAF8F2] font-semibold text-[#172554]">
                <tr>
                  <td className="px-4 py-3">{r.totals}</td>
                  <td className="px-4 py-3">—</td>
                  <td className="px-4 py-3">—</td>
                  <td className="px-4 py-3 tabular-nums">{fmt(totals.totalGuests)}</td>
                  <td className="px-4 py-3 tabular-nums">{fmt(totals.invitationsSent)}</td>
                  <td className="px-4 py-3 tabular-nums">{fmt(totals.deliveredInvitations)}</td>
                  <td className="px-4 py-3 tabular-nums">{fmt(totals.invitationsOpened)}</td>
                  <td className="px-4 py-3 tabular-nums">{fmt(totals.acceptedRsvps)}</td>
                  <td className="px-4 py-3 tabular-nums">{fmt(totals.declinedRsvps)}</td>
                  <td className="px-4 py-3 tabular-nums">{fmt(totals.maybeRsvps)}</td>
                  <td className="px-4 py-3 tabular-nums">{fmt(totals.pendingRsvps)}</td>
                  <td className="px-4 py-3 tabular-nums">{fmt(totals.expectedAttendance)}</td>
                  <td className="px-4 py-3 tabular-nums">{fmt(totals.actualAttendance)}</td>
                  <td className="px-4 py-3 tabular-nums">{fmt(totals.checkInPercentage)}%</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {selectedEvent ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-xl border border-[#E5E7EB] p-5">
            <h2 className="text-[16px] font-semibold text-[#172554]">
              {r.detailTitle}: {selectedEvent.title}
            </h2>
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                [r.guests, detailMetrics.totalGuests],
                [r.delivered, detailMetrics.deliveryConfirmations],
                [r.accepted, detailMetrics.accepted],
                [r.checkInRate, `${Number(detailMetrics.attendancePercentage || 0)}%`],
              ].map(([label, value]) => (
                <div key={String(label)} className="border-l-2 border-[#E5E7EB] pl-3">
                  <div className="text-[12px] text-[#6B7280]">{label}</div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#172554] tabular-nums">{String(value ?? 0)}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="bg-white rounded-xl border border-[#E5E7EB] p-5">
            <h2 className="text-[16px] font-semibold text-[#172554]">{r.groupDistribution}</h2>
            <div className="mt-3 space-y-2">
              {groupDistribution.length === 0 ? (
                <p className="text-[13px] text-[#6B7280]">{t.common.noData}</p>
              ) : (
                groupDistribution.map((g: any) => (
                  <div key={g.name} className="flex items-center justify-between text-[13px]">
                    <span className="text-[#6B7280] truncate">{g.name}</span>
                    <span className="font-mono font-semibold text-[#172554] tabular-nums">{fmt(g.count)}</span>
                  </div>
                ))
              )}
            </div>
            <h2 className="mt-5 text-[16px] font-semibold text-[#172554]">{r.timeline}</h2>
            <div className="mt-3 space-y-2">
              {timeline.length === 0 ? (
                <p className="text-[13px] text-[#6B7280]">{t.common.noData}</p>
              ) : (
                timeline.slice(-5).map((item: any) => (
                  <div key={item.date} className="flex items-center justify-between text-[13px]">
                    <span className="text-[#6B7280] tabular-nums">{item.date}</span>
                    <span className="font-mono font-semibold text-[#172554] tabular-nums">{fmt(item.rsvps)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        <p className="text-[13px] text-[#6B7280]">{r.noDetail}</p>
      )}
    </div>
  );
}
