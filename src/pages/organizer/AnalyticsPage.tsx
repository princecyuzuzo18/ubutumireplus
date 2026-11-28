import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { Bar, BarChart, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatisticsCard } from '../../components/ui/StatisticsCard';
import { apiRequest } from '../../services/api';
import type { EventItem } from '../../types';

export function AnalyticsPage() {
  const [selectedEventId, setSelectedEventId] = useState('');
  const { data: eventsData } = useQuery({
    queryKey: ['events-list', 'all'],
    queryFn: () => apiRequest<{ events: EventItem[] }>('/api/events?status=all'),
  });
  const events = eventsData?.events || [];

  useEffect(() => {
    if (!selectedEventId && events.length > 0) setSelectedEventId(String(events[0].id));
  }, [events, selectedEventId]);

  const activeEvent = events.find((e) => String(e.id) === selectedEventId);

  const { data } = useQuery({
    queryKey: ['event-analytics', selectedEventId],
    queryFn: () => apiRequest<any>(`/api/analytics/events/${selectedEventId}`),
    enabled: Boolean(selectedEventId),
  });

  const m = data?.metrics || {};
  const groupDist = data?.groupDistribution || [];
  const timeline = data?.activityTimeline || [];

  const rsvpPie = [
    { name: 'Accepted', value: Number(m.accepted || 0), color: '#124B3A' },
    { name: 'Declined', value: Number(m.declined || 0), color: '#DC2626' },
    { name: 'Maybe', value: Number(m.maybe || 0), color: '#D4AF37' },
    { name: 'Pending', value: Number(m.pending || 0), color: '#94A3B8' },
  ].filter((x) => x.value > 0);

  const exportReport = (format: 'csv' | 'xlsx') => {
    const rows = [
      { Metric: 'Total Guests', Value: m.totalGuests ?? 0 },
      { Metric: 'Invitations Generated', Value: m.invitationsGenerated ?? 0 },
      { Metric: 'Invitations Sent', Value: m.invitationsSent ?? 0 },
      { Metric: 'Opened', Value: m.opened ?? 0 },
      { Metric: 'Accepted', Value: m.accepted ?? 0 },
      { Metric: 'Declined', Value: m.declined ?? 0 },
      { Metric: 'Pending', Value: m.pending ?? 0 },
      { Metric: 'Checked In', Value: m.checkedIn ?? 0 },
      { Metric: 'Attendance %', Value: `${m.attendancePercentage ?? 0}%` },
    ];
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'EventReport');
    XLSX.writeFile(wb, `analytics_${activeEvent?.slug || 'event'}.${format}`);
  };

  const exportPdfReport = () => {
    const pdf = new jsPDF();
    pdf.setFontSize(18);
    pdf.text('UBUTUMIRE PLUS — Event Analytics Report', 20, 24);
    pdf.setFontSize(12);
    pdf.text(`Event: ${activeEvent?.title || ''}`, 20, 36);
    pdf.text(`Date: ${activeEvent?.event_date || ''} | Venue: ${activeEvent?.venue_name || ''}`, 20, 44);
    const lines = [
      `Total Guests: ${m.totalGuests ?? 0}`,
      `Invitations Generated: ${m.invitationsGenerated ?? 0}`,
      `Invitations Sent: ${m.invitationsSent ?? 0}`,
      `Opened (Measurable): ${m.opened ?? 0}`,
      `Accepted RSVPs: ${m.accepted ?? 0}`,
      `Declined RSVPs: ${m.declined ?? 0}`,
      `Pending RSVPs: ${m.pending ?? 0}`,
      `Checked-In Guests: ${m.checkedIn ?? 0}`,
      `Attendance Rate: ${m.attendancePercentage ?? 0}%`,
    ];
    lines.forEach((line, idx) => pdf.text(line, 20, 62 + idx * 9));
    pdf.save(`analytics_${activeEvent?.slug || 'event'}.pdf`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Live Metrics"
        title="Event Analytics & Reports"
        subtitle="Real database telemetry for invitations, RSVPs, guest groups, and attendance."
        actions={
          <>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              aria-label="Select event"
              className="min-h-[42px] px-3 py-2 text-[13px] rounded-lg border border-[#E5E7EB] bg-white font-medium text-[#172554]"
            >
              {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
            </select>
            <Button type="button" variant="secondary" onClick={() => exportReport('csv')} leftIcon={<Download className="w-4 h-4" />}>
              CSV
            </Button>
            <Button type="button" variant="secondary" onClick={() => exportReport('xlsx')} leftIcon={<FileSpreadsheet className="w-4 h-4" />}>
              Excel
            </Button>
            <Button type="button" onClick={exportPdfReport} leftIcon={<FileText className="w-4 h-4" />}>
              PDF Report
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        <StatisticsCard label="Total Guests" value={m.totalGuests ?? 0} accent="navy" />
        <StatisticsCard label="Sent" value={m.invitationsSent ?? 0} accent="gold" />
        <StatisticsCard label="Opened" value={m.opened ?? 0} accent="navy" />
        <StatisticsCard label="Accepted" value={m.accepted ?? 0} accent="emerald" />
        <StatisticsCard label="Attendance %" value={`${m.attendancePercentage ?? 0}%`} accent="gold" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="text-sm font-semibold text-[#172554]">RSVP Breakdown</h2>
          <div className="h-56 mt-3">
            {rsvpPie.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={rsvpPie} dataKey="value" nameKey="name" innerRadius={42} outerRadius={72}>
                    {rsvpPie.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">No RSVP responses yet.</div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="text-sm font-semibold text-[#172554]">Guest Group Distribution</h2>
          <div className="h-56 mt-3">
            {groupDist.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={groupDist}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#172554" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">Add guests to view group counts.</div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="text-sm font-semibold text-[#172554]">RSVP Activity Over Time</h2>
          <div className="h-56 mt-3">
            {timeline.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={timeline}>
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="rsvps" stroke="#D4AF37" strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">Timeline populates as guests RSVP.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
