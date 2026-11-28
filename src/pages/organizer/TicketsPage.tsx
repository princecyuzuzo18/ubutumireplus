import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, ClipboardCheck, Plus, Ticket } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';

export function TicketsPage() {
  const { t } = useLanguage();
  const copy = t.advanced.ticketsUI;
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const eventId = Number(params.get('eventId') || 0);
  const [category, setCategory] = useState({
    name: '',
    description: '',
    kind: 'free',
    priceRwf: 0,
    capacity: '',
    salesDeadline: '',
    isActive: true,
  });
  const [validationCode, setValidationCode] = useState('');

  const eventsQuery = useQuery({
    queryKey: ['events-list', 'all'],
    queryFn: () => apiRequest<{ events: any[] }>('/api/events?status=all'),
  });
  const events = eventsQuery.data?.events || [];
  const selectedEventId = eventId || events[0]?.id || 0;

  const ticketsQuery = useQuery({
    queryKey: ['tickets-admin', selectedEventId],
    queryFn: () => apiRequest<any>(`/api/events/${selectedEventId}/tickets/admin`),
    enabled: selectedEventId > 0,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['tickets-admin', selectedEventId] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action();
      showToast(success, 'success');
      refresh();
    } catch (err: any) {
      showToast(err.message || 'Request failed.', 'error');
    }
  };

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    await run(
      () =>
        apiRequest(`/api/events/${selectedEventId}/tickets/categories`, {
          method: 'POST',
          body: JSON.stringify({
            ...category,
            priceRwf: Number(category.priceRwf),
            capacity: category.capacity ? Number(category.capacity) : null,
            salesDeadline: category.salesDeadline || null,
          }),
        }),
      'Ticket category saved.',
    );
    setCategory({
      name: '',
      description: '',
      kind: 'free',
      priceRwf: 0,
      capacity: '',
      salesDeadline: '',
      isActive: true,
    });
  };

  const toggleCategory = async (id: number, isActive: boolean) => {
    await run(
      () => apiRequest(`/api/tickets/categories/${id}`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),
      isActive ? 'Ticket category opened.' : 'Ticket category closed.',
    );
  };

  const validate = async (code: string) => {
    const clean = code.trim();
    if (clean.length < 4) {
      showToast(copy.lookupPlaceholder, 'error');
      return;
    }
    await run(
      () =>
        apiRequest('/api/tickets/validate', {
          method: 'POST',
          body: JSON.stringify({ eventId: selectedEventId, code: clean }),
        }),
      'Ticket validated and attendance recorded.',
    );
    setValidationCode('');
  };

  const categories = ticketsQuery.data?.categories || [];
  const registrations = ticketsQuery.data?.registrations || [];
  const report = ticketsQuery.data?.report;

  return (
    <div className="max-w-6xl space-y-5">
      <PageHeader
        eyebrow={t.advanced.tickets}
        title="Digital Tickets"
        subtitle={copy.subtitle}
        actions={
          events.length > 0 ? (
            <select
              value={selectedEventId}
              onChange={(e) => setParams({ eventId: e.target.value })}
              className="min-h-[40px] px-3 rounded-lg border border-brand-line bg-white text-[13px]"
              aria-label="Select event"
            >
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title}
                </option>
              ))}
            </select>
          ) : undefined
        }
      />

      {selectedEventId === 0 ? (
        <EmptyState icon={<Ticket className="w-6 h-6 text-brand-gold-deep" />} title="Create an event first" description="Tickets are attached to an event." />
      ) : (
        <>
          <form onSubmit={saveCategory} className="bg-white rounded-xl border border-brand-line p-5 space-y-4">
            <h2 className="type-card text-brand-navy">{copy.newCategory}</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="space-y-1">
                <span className="text-[12px] font-medium text-brand-muted">{copy.name}</span>
                <input
                  required
                  minLength={2}
                  value={category.name}
                  onChange={(e) => setCategory({ ...category, name: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[12px] font-medium text-brand-muted">{copy.kind}</span>
                <select
                  value={category.kind}
                  onChange={(e) => setCategory({ ...category, kind: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line bg-white text-[13px]"
                >
                  <option value="free">{copy.free}</option>
                  <option value="paid">{copy.paid}</option>
                </select>
              </label>
              {category.kind === 'paid' && (
                <label className="space-y-1">
                  <span className="text-[12px] font-medium text-brand-muted">{copy.price}</span>
                  <input
                    type="number"
                    min={1}
                    value={category.priceRwf}
                    onChange={(e) => setCategory({ ...category, priceRwf: Number(e.target.value) })}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
                  />
                </label>
              )}
              <label className="space-y-1">
                <span className="text-[12px] font-medium text-brand-muted">{copy.capacity}</span>
                <input
                  type="number"
                  min={1}
                  value={category.capacity}
                  onChange={(e) => setCategory({ ...category, capacity: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[12px] font-medium text-brand-muted">{copy.deadline}</span>
                <input
                  type="date"
                  value={category.salesDeadline}
                  onChange={(e) => setCategory({ ...category, salesDeadline: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
                />
              </label>
            </div>
            <input
              value={category.description}
              onChange={(e) => setCategory({ ...category, description: e.target.value })}
              placeholder={copy.description}
              className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
            />
            <label className="flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={category.isActive}
                onChange={(e) => setCategory({ ...category, isActive: e.target.checked })}
                className="w-4 h-4 accent-[#D4AF37]"
              />
              {copy.active}
            </label>
            <Button type="submit" variant="gold" size="sm" leftIcon={<Plus className="w-4 h-4" />}>
              {copy.saveCategory}
            </Button>
          </form>

          {report && (
            <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: copy.registrations, value: report.registrations },
                { label: copy.confirmed, value: report.confirmed },
                { label: copy.pendingPayment, value: report.pendingPayment },
                { label: copy.checkedIn, value: report.checkedIn },
              ].map((stat) => (
                <div key={stat.label} className="bg-white rounded-xl border border-brand-line p-4">
                  <p className="text-[11px] uppercase tracking-wide text-brand-muted">{stat.label}</p>
                  <p className="text-[22px] font-semibold text-brand-navy mt-1">{stat.value}</p>
                </div>
              ))}
            </section>
          )}

          <section className="bg-white rounded-xl border border-brand-line p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="type-card text-brand-navy">{copy.validate}</h2>
              <p className="text-[12px] text-brand-muted">{copy.validateHint}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                value={validationCode}
                onChange={(e) => setValidationCode(e.target.value)}
                placeholder={copy.lookupPlaceholder}
                className="min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px] flex-1 min-w-[220px]"
              />
              <Button variant="secondary" size="sm" leftIcon={<ClipboardCheck className="w-4 h-4" />} onClick={() => validate(validationCode)}>
                {copy.validate}
              </Button>
            </div>
          </section>

          <section className="bg-white rounded-xl border border-brand-line p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="type-card text-brand-navy">{copy.categories}</h2>
              {report && (
                <Badge tone="gold">
                  {copy.revenue}: {Number(report.confirmedRevenueRwf).toLocaleString()} RWF
                </Badge>
              )}
            </div>
            {categories.length === 0 ? (
              <EmptyState icon={<Ticket className="w-6 h-6 text-brand-gold-deep" />} title={copy.noCategories} description={copy.subtitle} />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {categories.map((item: any) => (
                  <article key={item.id} className="border border-brand-line rounded-lg p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-[14px] font-semibold text-brand-navy">{item.name}</h3>
                        <p className="text-[12px] text-brand-muted mt-0.5">
                          {item.kind === 'free' ? copy.free : `${Number(item.priceRwf).toLocaleString()} RWF`} ·{' '}
                          {item.capacity === null ? copy.unlimited : `${item.remaining} ${copy.remaining}`}
                        </p>
                      </div>
                      <Badge tone={item.isActive ? 'success' : 'danger'}>{item.isActive ? copy.active : copy.salesClosed}</Badge>
                    </div>
                    <p className="text-[11px] text-brand-muted">
                      {item.sold} {copy.registrations.toLowerCase()} · {item.confirmed || 0} {copy.confirmed.toLowerCase()} ·{' '}
                      {item.checkedIn || 0} {copy.checkedIn.toLowerCase()}
                    </p>
                    <Button variant="ghost" size="sm" onClick={() => toggleCategory(item.id, !item.isActive)}>
                      {item.isActive ? copy.salesClosed : copy.active}
                    </Button>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white rounded-xl border border-brand-line p-5 space-y-3 overflow-x-auto">
            <h2 className="type-card text-brand-navy">{copy.registrations}</h2>
            {registrations.length === 0 ? (
              <p className="text-[13px] text-brand-muted">No registrations yet.</p>
            ) : (
              <table className="w-full text-[12px] min-w-[640px]">
                <thead>
                  <tr className="text-left text-brand-muted border-b border-brand-line">
                    <th className="py-2">{copy.reference}</th>
                    <th className="py-2">{copy.guest}</th>
                    <th className="py-2">{copy.categories}</th>
                    <th className="py-2">{copy.status}</th>
                    <th className="py-2">{copy.checkedIn}</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {registrations.map((row: any) => (
                    <tr key={row.id} className="border-b border-brand-line/60">
                      <td className="py-2 font-mono">{row.referenceCode}</td>
                      <td className="py-2">{row.guestName}</td>
                      <td className="py-2">{row.categoryName}</td>
                      <td className="py-2">
                        <Badge tone={row.status === 'confirmed' ? 'success' : 'warning'}>{row.status}</Badge>
                        {row.status === 'confirmed' && row.categoryKind === 'paid' && Boolean(row.providerConfirmed) && (
                          <span className="ml-1 text-[11px] text-[#124B3A]">{copy.verified}</span>
                        )}
                      </td>
                      <td className="py-2">{row.checkedInAt ? new Date(row.checkedInAt).toLocaleString() : '—'}</td>
                      <td className="py-2 text-right">
                        {row.status === 'confirmed' && !row.checkedInAt && (
                          <Button variant="ghost" size="sm" onClick={() => validate(row.code || row.referenceCode)}>
                            <CheckCircle2 className="w-4 h-4" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </div>
  );
}
