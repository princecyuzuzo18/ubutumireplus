import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { PageHeader } from '../../components/ui/PageHeader';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import type { EventItem, GuestGroupItem } from '../../types';

export function GuestGroupsPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [selectedEventId, setSelectedEventId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [defaultMaxAttendees, setDefaultMaxAttendees] = useState<string>('2');

  const { data: eventsData } = useQuery({
    queryKey: ['events-list', 'all'],
    queryFn: () => apiRequest<{ events: EventItem[] }>('/api/events?status=all'),
  });
  const events = eventsData?.events || [];

  useEffect(() => {
    if (!selectedEventId && events.length > 0) setSelectedEventId(String(events[0].id));
  }, [events, selectedEventId]);

  const { data: guestsData } = useQuery({
    queryKey: ['event-guests', selectedEventId],
    queryFn: () => apiRequest<{ groups: GuestGroupItem[] }>(`/api/guests/event/${selectedEventId}`),
    enabled: Boolean(selectedEventId),
  });
  const groups = guestsData?.groups || [];

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId || !name.trim()) return;
    try {
      await apiRequest('/api/guests/groups', {
        method: 'POST',
        body: JSON.stringify({
          eventId: Number(selectedEventId),
          name,
          description,
          defaultMaxAttendees: defaultMaxAttendees ? Number(defaultMaxAttendees) : null,
        }),
      });
      setName('');
      setDescription('');
      setDefaultMaxAttendees('2');
      showToast('Guest group created.', 'success');
      queryClient.invalidateQueries({ queryKey: ['event-guests', selectedEventId] });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleUpdateLimit = async (grp: GuestGroupItem, nextMax: number) => {
    try {
      await apiRequest(`/api/guests/groups/${grp.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: grp.name,
          description: grp.description || '',
          defaultMaxAttendees: Math.max(1, Math.min(50, nextMax)),
        }),
      });
      showToast(`Updated ${grp.name} capacity to ${nextMax}.`, 'success');
      queryClient.invalidateQueries({ queryKey: ['event-guests', selectedEventId] });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (groupId: number) => {
    try {
      await apiRequest(`/api/guests/groups/${groupId}`, { method: 'DELETE' });
      showToast('Group removed.', 'success');
      queryClient.invalidateQueries({ queryKey: ['event-guests', selectedEventId] });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        eyebrow="Capacity Rules"
        title="Guest Groups & Attendee Limits"
        subtitle="Configure group-specific attendee capacities (e.g., VIP = 4, Family = 5, Individual = 1)."
        actions={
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
        }
      />

      <form onSubmit={handleAdd} className="bg-white rounded-xl border border-slate-200 p-5 grid grid-cols-1 sm:grid-cols-12 gap-3">
        <input
          required
          placeholder="Group name (e.g., VIP Guests, Family, Individual)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="sm:col-span-4 px-3 py-2 text-xs rounded-lg border border-slate-200"
        />
        <input
          placeholder="Description (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="sm:col-span-4 px-3 py-2 text-xs rounded-lg border border-slate-200"
        />
        <div className="sm:col-span-2">
          <input
            type="number"
            min={1}
            max={50}
            value={defaultMaxAttendees}
            onChange={(e) => setDefaultMaxAttendees(e.target.value)}
            title="Maximum people per invitation in this group"
            placeholder="Max guests"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 tabular-nums"
          />
        </div>
        <Button type="submit" className="sm:col-span-2" leftIcon={<Plus className="w-4 h-4" />}>
          Add Group
        </Button>
      </form>

      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
        {groups.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">No guest groups defined yet.</div>
        ) : (
          groups.map((grp) => (
            <div key={grp.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="font-semibold text-sm text-[#172554]">{grp.name}</div>
                {grp.description && <div className="text-xs text-slate-500">{grp.description}</div>}
              </div>
              <div className="flex items-center gap-3">
                <label className="text-xs text-slate-600 flex items-center gap-2">
                  <span>Max capacity:</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    defaultValue={grp.default_max_attendees ?? 2}
                    onBlur={(e) => {
                      const val = Number(e.target.value);
                      if (val >= 1 && val !== grp.default_max_attendees) {
                        handleUpdateLimit(grp, val);
                      }
                    }}
                    className="w-16 px-2 py-1 text-xs rounded-lg border border-slate-200 text-center tabular-nums font-mono"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => handleDelete(grp.id)}
                  className="text-red-500 hover:text-red-700 p-1"
                  aria-label="Delete group"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
