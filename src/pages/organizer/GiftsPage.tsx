import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Gift, Plus, Trash2 } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useToast } from '../../contexts/ToastContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiRequest } from '../../services/api';

export function GiftsPage() {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const eventId = Number(params.get('eventId') || 0);
  const [visibility, setVisibility] = useState('public');
  const [welcomeMessage, setWelcomeMessage] = useState('');
  const [item, setItem] = useState({ name: '', description: '', imageUrl: '', priceRwf: 0 });

  const eventsQuery = useQuery({
    queryKey: ['events-list', 'all'],
    queryFn: () => apiRequest<{ events: any[] }>('/api/events?status=all'),
  });
  const events = eventsQuery.data?.events || [];
  const selectedEventId = eventId || events[0]?.id || 0;

  const giftsQuery = useQuery({
    queryKey: ['gifts-admin', selectedEventId],
    queryFn: () => apiRequest<any>(`/api/events/${selectedEventId}/gifts/admin`),
    enabled: selectedEventId > 0,
  });

  const registry = giftsQuery.data?.registry;
  const items = giftsQuery.data?.items || [];

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['gifts-admin', selectedEventId] });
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

  const saveRegistry = async (event: React.FormEvent) => {
    event.preventDefault();
    await run(
      () => apiRequest(`/api/events/${selectedEventId}/gifts`, {
        method: 'POST',
        body: JSON.stringify({ visibility, welcomeMessage }),
      }),
      'Gift registry settings saved.',
    );
  };

  const addItem = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!registry) {
      showToast('Save the registry settings first.', 'error');
      return;
    }
    await run(
      () => apiRequest(`/api/gifts/registries/${registry.id}/items`, { method: 'POST', body: JSON.stringify(item) }),
      'Gift added to the registry.',
    );
    setItem({ name: '', description: '', imageUrl: '', priceRwf: 0 });
  };

  const updateItem = async (itemId: number, payload: Record<string, unknown>, success: string) => {
    await run(() => apiRequest(`/api/gifts/items/${itemId}`, { method: 'PATCH', body: JSON.stringify(payload) }), success);
  };

  const removeItem = async (itemId: number) => {
    await run(() => apiRequest(`/api/gifts/items/${itemId}`, { method: 'DELETE' }), 'Gift removed.');
  };

  return (
    <div className="max-w-5xl space-y-5">
      <PageHeader
        eyebrow={t.advanced.gifts}
        title="Gift Registry"
        subtitle="Share gift preferences with guests without exposing contact or payment details."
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
        <EmptyState icon={<Gift className="w-6 h-6 text-brand-gold-deep" />} title="Create an event first" description="Gift registries are attached to an event." />
      ) : (
        <>
          <form onSubmit={saveRegistry} className="bg-white rounded-xl border border-brand-line p-5 space-y-4">
            <h2 className="type-card text-brand-navy">Registry visibility</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[12px] font-medium text-brand-muted">Who can view this registry?</span>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line bg-white text-[13px]"
                >
                  <option value="public">Anyone with the event link</option>
                  <option value="guests">Invited guests only</option>
                  <option value="private">Organizer only</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[12px] font-medium text-brand-muted">Welcome message</span>
                <input
                  value={welcomeMessage}
                  onChange={(e) => setWelcomeMessage(e.target.value)}
                  placeholder="Thank you for celebrating with us..."
                  className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
                />
              </label>
            </div>
            <Button type="submit" variant="gold" size="sm">Save registry</Button>
          </form>

          {registry && (
            <form onSubmit={addItem} className="bg-white rounded-xl border border-brand-line p-5 space-y-4">
              <h2 className="type-card text-brand-navy">Add a gift</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[12px] font-medium text-brand-muted">Gift name</span>
                  <input
                    required
                    minLength={2}
                    value={item.name}
                    onChange={(e) => setItem({ ...item, name: e.target.value })}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[12px] font-medium text-brand-muted">Estimated price (RWF, optional)</span>
                  <input
                    type="number"
                    min={0}
                    value={item.priceRwf}
                    onChange={(e) => setItem({ ...item, priceRwf: Number(e.target.value) })}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
                  />
                </label>
              </div>
              <input
                value={item.description}
                onChange={(e) => setItem({ ...item, description: e.target.value })}
                placeholder="Short description"
                className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
              />
              <input
                value={item.imageUrl}
                onChange={(e) => setItem({ ...item, imageUrl: e.target.value })}
                placeholder="Image URL (optional)"
                className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
              />
              <Button type="submit" variant="gold" size="sm" leftIcon={<Plus className="w-4 h-4" />}>Add gift</Button>
            </form>
          )}

          {items.length === 0 ? (
            <EmptyState icon={<Gift className="w-6 h-6 text-brand-gold-deep" />} title="No gifts yet" description="Add gift ideas so guests can choose what would be meaningful." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {items.map((gift: any) => (
                <article key={gift.id} className="bg-white rounded-xl border border-brand-line p-4 space-y-3">
                  {gift.image_url && <img src={gift.image_url} alt="" className="w-full h-32 object-cover rounded-lg" />}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-[15px] font-semibold text-brand-navy">{gift.name}</h3>
                      <p className="text-[12px] text-brand-muted mt-0.5">
                        {gift.price_rwf ? `${Number(gift.price_rwf).toLocaleString()} RWF` : 'Price not set'}
                      </p>
                    </div>
                    <Badge tone={gift.status === 'reserved' ? 'warning' : 'success'}>{gift.status}</Badge>
                  </div>
                  {gift.description && <p className="text-[13px] text-brand-text">{gift.description}</p>}
                  {gift.reserved_by_name && (
                    <p className="text-[12px] text-brand-muted">Reserved by {gift.reserved_by_name}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    {gift.status === 'reserved' ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => updateItem(gift.id, { status: 'available' }, 'Gift marked available.')}
                      >
                        Mark available
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => updateItem(gift.id, { status: 'reserved', reservedByName: 'Organizer' }, 'Gift marked reserved.')}
                      >
                        Mark reserved
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" leftIcon={<Trash2 className="w-3.5 h-3.5" />} onClick={() => removeItem(gift.id)}>
                      Delete
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
