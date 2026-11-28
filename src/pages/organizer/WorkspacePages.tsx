import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, HelpCircle, Plus, Shield, Trash2 } from 'lucide-react';
import { TwoFactorSettings } from '../../components/auth/TwoFactorSettings';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [filter, setFilter] = useState<'all' | 'unread' | string>('all');
  const [showPreferences, setShowPreferences] = useState(false);

  const notificationsQuery = useQuery({
    queryKey: ['notifications', filter],
    queryFn: () => apiRequest<any>(`/api/notifications?limit=100${filter === 'unread' ? '&unread=true' : filter !== 'all' ? `&type=${filter}` : ''}`),
  });
  const summaryQuery = useQuery({
    queryKey: ['notifications-summary'],
    queryFn: () => apiRequest<any>('/api/notifications/summary'),
  });
  const preferencesQuery = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: () => apiRequest<any>('/api/notifications/preferences'),
    enabled: showPreferences,
  });
  const deliveryQuery = useQuery({
    queryKey: ['notification-delivery'],
    queryFn: () => apiRequest<any>('/api/notifications/delivery-status'),
  });
  const notifications = notificationsQuery.data?.notifications || [];
  const typeLabels = notificationsQuery.data?.types || {};

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['notifications-summary'] });
    queryClient.invalidateQueries({ queryKey: ['notification-preferences'] });
  };

  const markRead = async (id?: number) => {
    try {
      await apiRequest(id ? `/api/notifications/${id}/read` : '/api/notifications/mark-read', {
        method: 'POST',
        body: id ? '{}' : JSON.stringify({}),
      });
      showToast(id ? 'Notification marked read.' : 'All notifications marked read.', 'success');
      refresh();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const savePreferences = async (prefs: any) => {
    try {
      await apiRequest('/api/notifications/preferences', { method: 'PUT', body: JSON.stringify(prefs) });
      showToast('Notification preferences saved.', 'success');
      refresh();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const generateUpcoming = async () => {
    try {
      const res = await apiRequest<{ generated: number }>('/api/notifications/generate-upcoming', {
        method: 'POST',
        body: JSON.stringify({ days: 7 }),
      });
      showToast(`${res.generated} upcoming-event reminder(s) created.`, 'success');
      refresh();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const prefs = preferencesQuery.data?.preferences;

  return (
    <div className="max-w-4xl space-y-5">
      <PageHeader
        eyebrow="Workspace Alerts"
        title="Notification Center"
        subtitle="RSVPs, event changes, deadlines, assignments, tickets and check-ins — all in one inbox."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowPreferences(!showPreferences)}>
              {showPreferences ? 'Hide preferences' : 'Preferences'}
            </Button>
            <Button variant="secondary" size="sm" onClick={generateUpcoming}>Upcoming reminders</Button>
            {notifications.length > 0 && (
              <Button variant="gold" size="sm" onClick={() => markRead()}>Mark All Read</Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap gap-2">
        {['all', 'unread', 'rsvp', 'rsvp_update', 'event_changed', 'event_upcoming', 'task_deadline', 'task_assignment', 'team_assignment'].map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`px-3 py-1.5 rounded-full border text-[12px] font-medium cursor-pointer ${
              filter === key ? 'bg-brand-navy text-white border-brand-navy' : 'bg-white text-brand-muted border-brand-line hover:bg-brand-ivory'
            }`}
          >
            {key === 'all' ? 'All' : key === 'unread' ? `Unread (${summaryQuery.data?.unread || 0})` : typeLabels[key] || key.replace('_', ' ')}
          </button>
        ))}
      </div>

      {showPreferences && prefs && (
        <section className="bg-white rounded-xl border border-brand-line p-5 space-y-4">
          <h2 className="type-card text-brand-navy">Notification preferences</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="flex items-center justify-between gap-3 text-[13px]">
              In-app notifications
              <input type="checkbox" checked={prefs.inAppEnabled} onChange={(e) => savePreferences({ ...prefs, inAppEnabled: e.target.checked })} className="w-4 h-4 accent-[#D4AF37]" />
            </label>
            <label className="flex items-center justify-between gap-3 text-[13px]">
              Email notifications
              <input
                type="checkbox"
                checked={prefs.emailEnabled}
                disabled={!deliveryQuery.data?.externalConfigured}
                onChange={(e) => savePreferences({ ...prefs, emailEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#D4AF37]"
              />
            </label>
          </div>
          <div>
            <label className="block text-[13px] font-medium mb-1.5">Digest frequency</label>
            <select
              value={prefs.digestFrequency}
              onChange={(e) => savePreferences({ ...prefs, digestFrequency: e.target.value })}
              className="min-h-[40px] px-3 rounded-lg border border-brand-line bg-white text-[13px]"
            >
              <option value="instant">Instant</option><option value="daily">Daily</option><option value="weekly">Weekly</option>
            </select>
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            {preferencesQuery.data?.availableTypes?.map((item: any) => (
              <label key={item.type} className="flex items-center justify-between gap-2 text-[12px] text-brand-text">
                {item.label}
                <input
                  type="checkbox"
                  checked={prefs.types[item.type] !== false}
                  onChange={(e) => savePreferences({ ...prefs, types: { ...prefs.types, [item.type]: e.target.checked } })}
                  className="w-4 h-4 accent-[#D4AF37]"
                />
              </label>
            ))}
          </div>
          <p className="text-[12px] text-brand-muted">
            {deliveryQuery.data?.note || 'Loading delivery status...'}
          </p>
        </section>
      )}

      <div className="bg-white rounded-xl border border-brand-line divide-y divide-brand-line/60">
        {notificationsQuery.isLoading ? (
          <div className="p-5 text-[13px] text-brand-muted">Loading notifications...</div>
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={<Bell className="w-6 h-6 text-[#9A7B2C]" />}
            title="No notifications here"
            description="Responses, deadlines and event updates will appear here."
          />
        ) : (
          notifications.map((n: any) => (
            <div key={n.id} className={`p-4 flex items-start justify-between gap-4 ${n.is_read ? 'opacity-75' : 'bg-[#FAF8F2]'}`}>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[14px] font-semibold text-[#172554]">{n.title}</span>
                  <Badge tone="neutral">{typeLabels[n.type] || n.type}</Badge>
                  {!n.is_read && <Badge tone="gold">Unread</Badge>}
                </div>
                <p className="text-[13px] text-[#6B7280] mt-1">{n.message}</p>
                <div className="text-[11px] text-[#6B7280] mt-1 font-mono tabular-nums">{n.created_at}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {n.link_url && (
                  <a href={n.link_url} className="text-[12px] font-medium text-brand-navy hover:underline">Open</a>
                )}
                {!n.is_read && (
                  <button type="button" onClick={() => markRead(n.id)} className="p-1.5 rounded text-brand-muted hover:text-brand-gold-deep cursor-pointer" aria-label="Mark notification read">
                    <Check className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function SubscriptionPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [provider, setProvider] = useState<'mtn_momo' | 'airtel_money' | 'card_gateway'>('mtn_momo');

  const { data } = useQuery({
    queryKey: ['org-subscription'],
    queryFn: () => apiRequest<any>('/api/subscription'),
  });

  const sub = data?.subscription;
  const usage = data?.usage || {};
  const plans = data?.plans || [];

  const requestUpgrade = async (planId: number) => {
    try {
      const res = await apiRequest<{ message: string }>('/api/subscription/request-upgrade', {
        method: 'POST',
        body: JSON.stringify({ planId, provider }),
      });
      showToast(res.message, 'success');
      queryClient.invalidateQueries({ queryKey: ['org-subscription'] });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Billing & Plan Quotas"
        title="Subscription & Usage"
        subtitle="Current plan limits are enforced securely on the server."
        actions={
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value as any)}
            aria-label="Payment provider"
            className="min-h-[40px] px-3.5 py-2 text-[14px] rounded-lg border border-[#E5E7EB] bg-white font-medium text-[#1F2937] focus:outline-none focus:border-[#172554]"
          >
            <option value="mtn_momo">Pay via MTN MoMo</option>
            <option value="airtel_money">Pay via Airtel Money</option>
            <option value="card_gateway">Pay via Card Gateway</option>
          </select>
        }
      />

      {sub && (
        <div className="bg-white rounded-xl border border-[#E5E7EB] border-t-2 border-t-[#D4AF37] p-6 grid grid-cols-1 sm:grid-cols-4 gap-4 text-[13px]">
          <div>
            <div className="text-[#6B7280]">Active Plan</div>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-lg font-bold text-[#172554]">{sub.name_en}</span>
              <Badge tone="gold">Active</Badge>
            </div>
          </div>
          <div>
            <div className="text-[#6B7280]">Events Used</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#172554] tabular-nums">
              {usage.eventsUsed} / {sub.event_limit}
            </div>
          </div>
          <div>
            <div className="text-[#6B7280]">Guests Used</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#172554] tabular-nums">
              {usage.guestsUsed} / {sub.invitation_limit}
            </div>
          </div>
          <div>
            <div className="text-[#6B7280]">Team Members</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#172554] tabular-nums">
              {usage.membersUsed} / {sub.team_member_limit}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {plans.map((p: any) => {
          const isCurrent = sub?.plan_id === p.id;
          return (
            <div
              key={p.id}
              className={`bg-white rounded-xl border p-5 flex flex-col justify-between ${
                isCurrent ? 'border-[#D4AF37] ring-1 ring-[#D4AF37]/30' : 'border-[#E5E7EB]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-serif text-[18px] font-semibold text-[#172554]">{p.name_en}</h2>
                  {isCurrent && <Badge tone="gold">Current</Badge>}
                </div>
                <div className="mt-2 font-mono text-xl font-bold text-[#172554] tabular-nums">
                  {p.price_rwf === 0 ? 'Free' : `${Number(p.price_rwf).toLocaleString()} RWF`}
                </div>
                <ul className="mt-4 space-y-1.5 text-[13px] text-[#6B7280]">
                  {p.features.map((f: string) => (
                    <li key={f} className="flex items-start gap-1.5">
                      <Check className="w-3.5 h-3.5 text-[#124B3A] shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Button
                type="button"
                size="sm"
                variant={isCurrent ? 'secondary' : 'primary'}
                disabled={isCurrent}
                onClick={() => requestUpgrade(p.id)}
                className="mt-5 w-full"
              >
                {isCurrent ? 'Current Plan' : `Select ${p.name_en}`}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function TeamPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    roleName: 'checkin_staff',
    temporaryPassword: '',
  });

  const { data } = useQuery({
    queryKey: ['org-team'],
    queryFn: () => apiRequest<{ members: any[] }>('/api/team'),
  });
  const members = data?.members || [];

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/team', { method: 'POST', body: JSON.stringify(form) });
      showToast('Team member added.', 'success');
      setForm({ firstName: '', lastName: '', email: '', phone: '', roleName: 'checkin_staff', temporaryPassword: '' });
      queryClient.invalidateQueries({ queryKey: ['org-team'] });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const removeMember = async (id: number) => {
    try {
      await apiRequest(`/api/team/${id}`, { method: 'DELETE' });
      showToast('Team member removed.', 'success');
      queryClient.invalidateQueries({ queryKey: ['org-team'] });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        eyebrow="Access & Delegation"
        title="Team Members & Roles"
        subtitle="Assign Event Managers, Invitation Designers, and Check-in Staff with isolated permissions."
      />

      <form onSubmit={handleAdd} className="bg-white rounded-xl border border-[#E5E7EB] p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-[13px]">
        <input
          required
          placeholder="First Name"
          value={form.firstName}
          onChange={(e) => setForm({ ...form, firstName: e.target.value })}
          className="px-3 py-2.5 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
        />
        <input
          required
          placeholder="Last Name"
          value={form.lastName}
          onChange={(e) => setForm({ ...form, lastName: e.target.value })}
          className="px-3 py-2.5 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
        />
        <input
          required
          type="email"
          placeholder="Email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="px-3 py-2.5 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
        />
        <select
          value={form.roleName}
          onChange={(e) => setForm({ ...form, roleName: e.target.value })}
          className="px-3 py-2.5 rounded-lg border border-[#E5E7EB] bg-white focus:outline-none focus:border-[#172554]"
        >
          <option value="event_manager">Event Manager</option>
          <option value="invitation_designer">Invitation Designer</option>
          <option value="checkin_staff">Check-in Staff</option>
        </select>
        <input
          required
          type="password"
          placeholder="Temp Password (8+ chars, A-Z, 0-9)"
          value={form.temporaryPassword}
          onChange={(e) => setForm({ ...form, temporaryPassword: e.target.value })}
          className="px-3 py-2.5 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
        />
        <Button type="submit" size="sm" leftIcon={<Plus className="w-4 h-4" />}>
          Add Team Member
        </Button>
      </form>

      <div className="bg-white rounded-xl border border-[#E5E7EB] divide-y divide-[#E5E7EB]/60">
        {members.map((m) => (
          <div key={m.id} className="p-4 flex items-center justify-between gap-4 text-[13px]">
            <div>
              <div className="font-semibold text-[#172554] flex items-center gap-2">
                <Shield className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>
                  {m.first_name} {m.last_name}
                </span>
                <Badge tone={m.role_name === 'organizer' ? 'gold' : 'navy'}>
                  <span className="capitalize">{m.role_name.replace('_', ' ')}</span>
                </Badge>
              </div>
              <div className="text-[#6B7280] mt-1">{m.email}</div>
            </div>
            {m.role_name !== 'organizer' && (
              <button
                type="button"
                onClick={() => removeMember(m.id)}
                className="text-red-600 hover:text-red-700 p-1.5 rounded-lg hover:bg-red-50 cursor-pointer"
                aria-label="Remove team member"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProfileSettingsPage({ mode }: { mode: 'profile' | 'settings' }) {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    phone: user?.phone || '',
    country: user?.country || 'Rwanda',
    preferredLanguage: user?.preferredLanguage || 'en',
    organizationName: user?.organizationName || '',
  });
  const [passForm, setPassForm] = useState({ currentPassword: '', newPassword: '' });

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/profile', { method: 'PUT', body: JSON.stringify(form) });
      await refreshUser();
      showToast('Profile and settings saved.', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const changePass = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/change-password', { method: 'POST', body: JSON.stringify(passForm) });
      setPassForm({ currentPassword: '', newPassword: '' });
      await refreshUser();
      showToast('Password updated successfully.', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Account Preferences"
        title={mode === 'profile' ? 'My Profile' : 'Workspace Settings'}
        subtitle="Update organizer contact details, workspace brand name, language preference, and password."
      />

      {user?.mustChangePassword && (
        <div
          role="alert"
          className="rounded-xl border-2 border-amber-500 bg-amber-50 p-4 text-[14px] text-amber-950"
        >
          <strong className="block font-semibold">Action required: change your temporary password.</strong>
          <span>
            Use the form below with the password given to you by your organizer. The rest of the dashboard unlocks after you set a new password.
          </span>
        </div>
      )}

      <form onSubmit={saveProfile} className="bg-white rounded-xl border border-[#E5E7EB] p-6 space-y-4 text-[14px]">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-medium text-[#1F2937] mb-1.5">First Name</label>
            <input
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#1F2937] mb-1.5">Last Name</label>
            <input
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#1F2937] mb-1.5">Phone</label>
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#1F2937] mb-1.5">Workspace / Organization Name</label>
            <input
              value={form.organizationName}
              onChange={(e) => setForm({ ...form, organizationName: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#1F2937] mb-1.5">Country</label>
            <input
              value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#1F2937] mb-1.5">Preferred Language</label>
            <select
              value={form.preferredLanguage}
              onChange={(e) => setForm({ ...form, preferredLanguage: e.target.value as any })}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E7EB] bg-white focus:outline-none focus:border-[#172554]"
            >
              <option value="en">English</option>
              <option value="rw">Kinyarwanda</option>
              <option value="fr">Français</option>
            </select>
          </div>
        </div>
        <Button type="submit">Save Changes</Button>
      </form>

      <form onSubmit={changePass} className="bg-white rounded-xl border border-[#E5E7EB] p-6 space-y-4 text-[14px]">
        <h2 className="font-serif text-[20px] font-semibold text-[#172554]">Change Password</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input
            type="password"
            required
            placeholder="Current Password"
            value={passForm.currentPassword}
            onChange={(e) => setPassForm({ ...passForm, currentPassword: e.target.value })}
            className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
          />
          <input
            type="password"
            required
            placeholder="New Password (8+ chars, A-Z, 0-9)"
            value={passForm.newPassword}
            onChange={(e) => setPassForm({ ...passForm, newPassword: e.target.value })}
            className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
          />
        </div>
        <Button type="submit" variant="outline">
          Update Password
        </Button>
      </form>

      <TwoFactorSettings />
    </div>
  );
}

export function HelpSupportPage() {
  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader
        eyebrow="Documentation & Assistance"
        title="Help & Support"
        subtitle="Guidance on event setup, WhatsApp/email delivery, and venue check-in."
      />
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-6 space-y-3 text-[15px] text-[#6B7280] leading-relaxed">
        <div className="flex items-center gap-2 text-[#172554] font-semibold">
          <HelpCircle className="w-5 h-5 text-[#D4AF37]" />
          <span>Getting Started with UBUTUMIRE PLUS</span>
        </div>
        <p>
          <strong className="text-[#172554]">Need assistance setting up your event?</strong> Use our 10-step Setup Wizard from the sidebar to create your event, apply a template, import guests, and publish.
        </p>
        <p>
          <strong className="text-[#172554]">External WhatsApp / Email Gateways:</strong> Initial WhatsApp sharing uses official click-to-share links (wa.me) with personalized bilingual messages. Configure SMTP credentials in environment variables for automated email delivery.
        </p>
        <p>
          <strong className="text-[#172554]">Contact Support:</strong> support@ubutumire.rw · +250 788 000 000 (Kigali, Rwanda)
        </p>
      </div>
    </div>
  );
}
