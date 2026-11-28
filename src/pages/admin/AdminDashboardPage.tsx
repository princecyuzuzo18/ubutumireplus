import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import {
  Activity,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Mail,
  Palette,
  Plus,
  Receipt,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { TemplateArtwork } from '../../components/TemplateArtwork';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatisticsCard } from '../../components/ui/StatisticsCard';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import type { InvitationTemplate } from '../../types';
import { AdminCategoriesConsole } from './AdminCategoriesConsole';

export type AdminSection =
  | 'overview'
  | 'users'
  | 'organizers'
  | 'events'
  | 'templates'
  | 'categories'
  | 'plans'
  | 'payments'
  | 'reports'
  | 'notifications'
  | 'activity-logs'
  | 'settings';

function normalizeTemplateRow(row: any): InvitationTemplate {
  let layoutConfig = row.layout_config;
  if (!layoutConfig && row.layout_config_json) {
    try {
      layoutConfig = JSON.parse(row.layout_config_json);
    } catch {
      layoutConfig = { motif: 'royal_seal', frameStyle: 'double-gold', alignment: 'center', headerKicker: 'SPECIAL INVITATION', defaultHeadline: row.name, defaultSubheadline: '', defaultBody: row.description_en, accentShape: 'wax-seal', elements: [] };
    }
  }
  return { ...row, layout_config: layoutConfig };
}

export function AdminDashboardPage({ section }: { section: AdminSection }) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState('');
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    destructive: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // Forms
  const [showTemplateForm, setShowTemplateForm] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<number | null>(null);
  const emptyTemplateForm = {
    name: '',
    categorySlug: 'weddings-marriage-ceremonies',
    descriptionEn: '',
    descriptionRw: '',
    primaryColor: '#172554',
    secondaryColor: '#D4AF37',
    backgroundColor: '#FAF8F2',
    textColor: '#1F2937',
    tier: 'free' as 'free' | 'premium',
    collectionSlug: '',
    style: 'classic',
    previewImageUrl: '',
  };
  const [templateForm, setTemplateForm] = useState(emptyTemplateForm);

  const [editingPlan, setEditingPlan] = useState<any | null>(null);
  const [settingsMap, setSettingsMap] = useState<Record<string, string>>({});

  // Queries
  const overviewQuery = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => apiRequest<{ stats: any; recentLogs: any[] }>('/api/admin/overview'),
    enabled: section === 'overview' || section === 'reports' || section === 'notifications',
  });

  const usersQuery = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => apiRequest<{ users: any[] }>('/api/admin/users'),
    enabled: section === 'users',
  });

  const organizersQuery = useQuery({
    queryKey: ['admin-organizers'],
    queryFn: () => apiRequest<{ organizers: any[] }>('/api/admin/organizers'),
    enabled: section === 'organizers' || section === 'reports',
  });

  const eventsQuery = useQuery({
    queryKey: ['admin-events'],
    queryFn: () => apiRequest<{ events: any[] }>('/api/admin/events'),
    enabled: section === 'events' || section === 'reports',
  });

  const templatesQuery = useQuery({
    queryKey: ['admin-templates'],
    queryFn: () => apiRequest<{ templates: any[] }>('/api/admin/templates'),
    enabled: section === 'templates',
  });

  const categoriesQuery = useQuery({
    queryKey: ['admin-categories'],
    queryFn: () => apiRequest<{ categories: any[] }>('/api/admin/categories'),
    enabled: section === 'templates',
  });

  const collectionsQuery = useQuery({
    queryKey: ['admin-collections'],
    queryFn: () => apiRequest<{ collections: any[] }>('/api/admin/collections'),
    enabled: section === 'templates',
  });

  const plansQuery = useQuery({
    queryKey: ['admin-plans'],
    queryFn: () => apiRequest<{ plans: any[] }>('/api/admin/plans'),
    enabled: section === 'plans',
  });

  const paymentsQuery = useQuery({
    queryKey: ['admin-payments'],
    queryFn: () => apiRequest<{ payments: any[] }>('/api/admin/payments'),
    enabled: section === 'payments' || section === 'reports',
  });

  const logsQuery = useQuery({
    queryKey: ['admin-logs'],
    queryFn: () => apiRequest<{ logs: any[] }>('/api/admin/activity-logs'),
    enabled: section === 'activity-logs' || section === 'notifications',
  });

  const settingsQuery = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => apiRequest<{ settings: Array<{ setting_key: string; setting_value: string }> }>('/api/admin/settings'),
    enabled: section === 'settings' || section === 'notifications',
  });

  useEffect(() => {
    if (settingsQuery.data?.settings) {
      const next: Record<string, string> = {};
      for (const s of settingsQuery.data.settings) {
        next[s.setting_key] = s.setting_value;
      }
      setSettingsMap(next);
    }
  }, [settingsQuery.data]);

  const runConfirm = async () => {
    if (!confirmState) return;
    setConfirmLoading(true);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setConfirmLoading(false);
    }
  };

  const toggleUserStatus = (user: any) => {
    const nextStatus = user.status === 'active' ? 'suspended' : 'active';
    setConfirmState({
      open: true,
      title: nextStatus === 'suspended' ? 'Suspend User Account' : 'Reactivate User Account',
      message: `Are you sure you want to set ${user.first_name} ${user.last_name} (${user.email}) to ${nextStatus}?`,
      confirmLabel: nextStatus === 'suspended' ? 'Suspend User' : 'Reactivate User',
      destructive: nextStatus === 'suspended',
      onConfirm: async () => {
        await apiRequest(`/api/admin/users/${user.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        });
        showToast(`User status updated to ${nextStatus}.`, 'success');
        queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      },
    });
  };

  const resetTemplateForm = () => {
    setTemplateForm(emptyTemplateForm);
    setEditingTemplateId(null);
    setShowTemplateForm(false);
  };

  const saveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const body = {
        ...templateForm,
        collectionSlug: templateForm.collectionSlug || null,
        previewImageUrl: templateForm.previewImageUrl || null,
      };
      if (editingTemplateId) {
        await apiRequest(`/api/admin/templates/${editingTemplateId}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
        showToast('Template updated.', 'success');
      } else {
        await apiRequest('/api/admin/templates', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        showToast('Template created and published.', 'success');
      }
      resetTemplateForm();
      queryClient.invalidateQueries({ queryKey: ['admin-templates'] });
      queryClient.invalidateQueries({ queryKey: ['public-collections'] });
      queryClient.invalidateQueries({ queryKey: ['marketplace-templates'] });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const editTemplate = async (tplId: number) => {
    try {
      const { template } = await apiRequest<{ template: any }>(`/api/admin/templates/${tplId}`);
      setTemplateForm({
        name: template.name || '',
        categorySlug: template.category_slug || 'weddings-marriage-ceremonies',
        descriptionEn: template.description_en || '',
        descriptionRw: template.description_rw || '',
        primaryColor: template.primary_color || '#172554',
        secondaryColor: template.secondary_color || '#D4AF37',
        backgroundColor: template.background_color || '#FAF8F2',
        textColor: template.text_color || '#1F2937',
        tier: template.tier === 'premium' ? 'premium' : 'free',
        collectionSlug: template.collection_slug || '',
        style: template.style || 'classic',
        previewImageUrl: template.preview_image_url || '',
      });
      setEditingTemplateId(tplId);
      setShowTemplateForm(true);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const setTemplateAvailability = async (tplId: number, active: boolean) => {
    try {
      await apiRequest(`/api/admin/templates/${tplId}/${active ? 'publish' : 'deactivate'}`, { method: 'PATCH' });
      showToast(active ? 'Template published.' : 'Template deactivated.', 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-templates'] });
      queryClient.invalidateQueries({ queryKey: ['marketplace-templates'] });
      queryClient.invalidateQueries({ queryKey: ['public-bootstrap'] });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const uploadTemplatePreview = async (file?: File) => {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      const result = await apiRequest<{ url: string }>('/api/admin/templates/preview-upload', { method: 'POST', body: fd });
      setTemplateForm((prev) => ({ ...prev, previewImageUrl: result.url }));
      showToast('Preview image uploaded.', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const savePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    try {
      await apiRequest(`/api/admin/plans/${editingPlan.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          nameEn: editingPlan.name_en,
          nameRw: editingPlan.name_rw,
          priceRwf: Number(editingPlan.price_rwf),
          durationDays: Number(editingPlan.duration_days),
          eventLimit: Number(editingPlan.event_limit),
          invitationLimit: Number(editingPlan.invitation_limit),
          storageLimitMb: Number(editingPlan.storage_limit_mb),
          teamMemberLimit: Number(editingPlan.team_member_limit),
          isActive: Boolean(editingPlan.is_active),
        }),
      });
      showToast('Subscription plan updated.', 'success');
      setEditingPlan(null);
      queryClient.invalidateQueries({ queryKey: ['admin-plans'] });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const updatePaymentStatus = (payment: any, status: 'successful' | 'failed' | 'refunded') => {
    setConfirmState({
      open: true,
      title: `Update Payment #${payment.id}`,
      message: `Mark payment ${payment.reference} (${Number(payment.amount).toLocaleString()} ${payment.currency}) as ${status}?`,
      confirmLabel: `Mark ${status}`,
      destructive: status !== 'successful',
      onConfirm: async () => {
        await apiRequest(`/api/admin/payments/${payment.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        });
        showToast(`Payment marked ${status}.`, 'success');
        queryClient.invalidateQueries({ queryKey: ['admin-payments'] });
      },
    });
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings: settingsMap }),
      });
      showToast('System settings saved.', 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const exportPlatformExcel = () => {
    const wb = XLSX.utils.book_new();
    const stats = overviewQuery.data?.stats || {};
    const summarySheet = XLSX.utils.json_to_sheet([
      { Metric: 'Total Users', Value: stats.totalUsers || 0 },
      { Metric: 'Total Organizations', Value: stats.totalOrganizations || 0 },
      { Metric: 'Total Events', Value: stats.totalEvents || 0 },
      { Metric: 'Total Invitations', Value: stats.totalInvitations || 0 },
      { Metric: 'Active Templates', Value: stats.activeTemplates || 0 },
      { Metric: 'Confirmed Revenue (RWF)', Value: stats.totalRevenueRwf || 0 },
    ]);
    XLSX.utils.book_append_sheet(wb, summarySheet, 'Platform Summary');
    if (eventsQuery.data?.events?.length) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(eventsQuery.data.events), 'Events');
    }
    if (paymentsQuery.data?.payments?.length) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paymentsQuery.data.payments), 'Payments');
    }
    XLSX.writeFile(wb, 'ubutumire-plus-platform-report.xlsx');
    showToast('Platform Excel report downloaded.', 'success');
  };

  const exportPlatformPdf = () => {
    const stats = overviewQuery.data?.stats || {};
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('UBUTUMIRE PLUS — Platform Report', 14, 20);
    doc.setFontSize(10);
    doc.text(`Generated: ${new Date().toISOString().slice(0, 10)}`, 14, 28);
    const lines = [
      `Total Users: ${stats.totalUsers || 0}`,
      `Total Organizations: ${stats.totalOrganizations || 0}`,
      `Total Events: ${stats.totalEvents || 0}`,
      `Total Invitations Issued: ${stats.totalInvitations || 0}`,
      `Active Templates: ${stats.activeTemplates || 0}`,
      `Total Confirmed Revenue: ${Number(stats.totalRevenueRwf || 0).toLocaleString()} RWF`,
    ];
    lines.forEach((line, idx) => doc.text(line, 14, 42 + idx * 8));
    doc.save('ubutumire-plus-platform-report.pdf');
    showToast('Platform PDF report downloaded.', 'success');
  };

  return (
    <div className="space-y-6">
      {confirmState && (
        <ConfirmDialog
          open={confirmState.open}
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          destructive={confirmState.destructive}
          loading={confirmLoading}
          onConfirm={runConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}

      {/* OVERVIEW */}
      {section === 'overview' && (
        <div className="space-y-6">
          <PageHeader
            eyebrow="Super Admin Console"
            title="Platform Overview"
            subtitle="Operational summary across organizations, events, templates, and RWF transactions."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <StatisticsCard
              label="Total Users"
              value={overviewQuery.data?.stats?.totalUsers ?? 0}
              accent="navy"
              icon={<Users className="w-5 h-5" />}
            />
            <StatisticsCard
              label="Organizer Workspaces"
              value={overviewQuery.data?.stats?.totalOrganizations ?? 0}
              accent="gold"
              icon={<Building2 className="w-5 h-5 text-[#9A7B2C]" />}
            />
            <StatisticsCard
              label="Total Events"
              value={overviewQuery.data?.stats?.totalEvents ?? 0}
              accent="emerald"
              icon={<Calendar className="w-5 h-5 text-[#124B3A]" />}
            />
            <StatisticsCard
              label="Invitations Issued"
              value={overviewQuery.data?.stats?.totalInvitations ?? 0}
              accent="navy"
              icon={<Mail className="w-5 h-5" />}
            />
            <StatisticsCard
              label="Active Templates"
              value={overviewQuery.data?.stats?.activeTemplates ?? 0}
              accent="rose"
              icon={<Palette className="w-5 h-5 text-[#A85D70]" />}
            />
            <StatisticsCard
              label="Confirmed Revenue (RWF)"
              value={`${Number(overviewQuery.data?.stats?.totalRevenueRwf ?? 0).toLocaleString()} RWF`}
              accent="gold"
              icon={<Receipt className="w-5 h-5 text-[#9A7B2C]" />}
            />
          </div>

          <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#172554]">Recent Platform Activity</h2>
              <span className="text-xs text-[#6B7280] tabular-nums">Latest 15 audit events</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F2] text-[#6B7280] border-b border-[#E5E7EB]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Action</th>
                    <th className="py-3 px-4 font-semibold">Actor</th>
                    <th className="py-3 px-4 font-semibold">Entity</th>
                    <th className="py-3 px-4 font-semibold">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]/60">
                  {(overviewQuery.data?.recentLogs || []).map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-medium text-[#172554]">{log.action}</td>
                      <td className="py-3 px-4 text-slate-600">{log.user_email || 'Guest / System'}</td>
                      <td className="py-3 px-4 text-slate-600">{log.entity_type}{log.entity_id ? ` #${log.entity_id}` : ''}</td>
                      <td className="py-3 px-4 text-slate-500 font-mono tabular-nums">{log.created_at}</td>
                    </tr>
                  ))}
                  {(!overviewQuery.data?.recentLogs || overviewQuery.data.recentLogs.length === 0) && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-500">No activity recorded yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* USERS */}
      {section === 'users' && (
        <div className="space-y-5">
          <PageHeader
            eyebrow="Platform Governance"
            title="Users Management"
            subtitle="Inspect user accounts, assigned roles, and account standing."
            actions={
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-2.5" />
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search name or email..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#E5E7EB] bg-white focus:outline-none focus:border-[#172554]"
                />
              </div>
            }
          />

          <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F2] text-[#6B7280] border-b border-[#E5E7EB]">
                <tr>
                  <th className="py-3 px-4 font-semibold">User</th>
                  <th className="py-3 px-4 font-semibold">Phone</th>
                  <th className="py-3 px-4 font-semibold">Roles</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Last Login</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]/60">
                {(usersQuery.data?.users || [])
                  .filter((u) => {
                    const q = searchTerm.toLowerCase();
                    return !q || `${u.first_name} ${u.last_name} ${u.email}`.toLowerCase().includes(q);
                  })
                  .map((u) => (
                    <tr key={u.id} className="hover:bg-[#FAF8F2]/60">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#172554]">{u.first_name} {u.last_name}</div>
                        <div className="text-[#6B7280]">{u.email}</div>
                      </td>
                      <td className="py-3 px-4 text-[#6B7280] tabular-nums">{u.phone || '—'}</td>
                      <td className="py-3 px-4 font-mono text-[#1F2937]">{u.roles || 'user'}</td>
                      <td className="py-3 px-4">
                        <Badge tone={u.status === 'active' ? 'success' : 'danger'}>
                          <span className="capitalize">{u.status}</span>
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-[#6B7280] font-mono tabular-nums">{u.last_login_at || 'Never'}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => toggleUserStatus(u)}
                          className={`px-3 py-1.5 rounded-lg border font-medium whitespace-nowrap ${
                            u.status === 'active'
                              ? 'border-red-200 text-red-700 hover:bg-red-50'
                              : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ORGANIZERS */}
      {section === 'organizers' && (
        <div className="space-y-5">
          <PageHeader
            eyebrow="Platform Governance"
            title="Organizer Workspaces"
            subtitle="Organizations registered on UBUTUMIRE PLUS with active subscription plans."
          />

          <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F2] text-[#6B7280] border-b border-[#E5E7EB]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Workspace</th>
                  <th className="py-3 px-4 font-semibold">Owner</th>
                  <th className="py-3 px-4 font-semibold">Country · Currency</th>
                  <th className="py-3 px-4 font-semibold">Plan</th>
                  <th className="py-3 px-4 font-semibold text-right">Events</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]/60">
                {(organizersQuery.data?.organizers || []).map((org) => (
                  <tr key={org.id} className="hover:bg-[#FAF8F2]/60">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#172554]">{org.name}</div>
                      <div className="text-[#6B7280] font-mono">{org.slug}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div>{org.first_name} {org.last_name}</div>
                      <div className="text-[#6B7280]">{org.owner_email}</div>
                    </td>
                    <td className="py-3 px-4 text-[#1F2937]">{org.country} · {org.currency}</td>
                    <td className="py-3 px-4">
                      <Badge tone="gold">{org.plan_name || 'Free'}</Badge>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">{org.event_count}</td>
                  </tr>
                ))}
                {(organizersQuery.data?.organizers || []).length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#6B7280]">No organizer workspaces found yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* EVENTS */}
      {section === 'events' && (
        <div className="space-y-5">
          <PageHeader
            eyebrow="Platform Governance"
            title="All Platform Events"
            subtitle="Monitor scheduled events across all organizations."
          />
          <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F2] text-[#6B7280] border-b border-[#E5E7EB]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Event Title</th>
                  <th className="py-3 px-4 font-semibold">Organization</th>
                  <th className="py-3 px-4 font-semibold">Date &amp; Venue</th>
                  <th className="py-3 px-4 font-semibold">Privacy · Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Guests</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]/60">
                {(eventsQuery.data?.events || []).map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#FAF8F2]/60">
                    <td className="py-3 px-4 font-semibold text-[#172554]">{ev.title}</td>
                    <td className="py-3 px-4 text-[#6B7280]">{ev.organization_name}</td>
                    <td className="py-3 px-4 text-[#6B7280] tabular-nums">{ev.event_date} · {ev.venue_name}</td>
                    <td className="py-3 px-4 capitalize text-[#1F2937]">
                      {ev.privacy.replace('_', ' ')} ·{' '}
                      <Badge tone={ev.status === 'published' ? 'success' : 'neutral'}>{ev.status}</Badge>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">{ev.guest_count}</td>
                  </tr>
                ))}
                {(eventsQuery.data?.events || []).length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#6B7280]">No events created yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TEMPLATES */}
      {section === 'templates' && (
        <div className="space-y-6">
          <PageHeader
            eyebrow="Platform Governance"
            title="Templates Catalog"
            subtitle="Publish new cultural or corporate templates and manage marketplace availability."
            actions={
              <Button
                type="button"
                variant="gold"
                size="sm"
                leftIcon={<Plus className="w-4 h-4" />}
                onClick={() => (showTemplateForm ? resetTemplateForm() : (setEditingTemplateId(null), setTemplateForm(emptyTemplateForm), setShowTemplateForm(true)))}
              >
                {showTemplateForm ? 'Close Form' : 'New Template'}
              </Button>
            }
          />

          {showTemplateForm && (
            <form onSubmit={saveTemplate} className="bg-white rounded-xl border border-slate-200 p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-medium mb-1">Template Name</label>
                <input required value={templateForm.name} onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label className="block font-medium mb-1">Category</label>
                <select value={templateForm.categorySlug} onChange={(e) => setTemplateForm({ ...templateForm, categorySlug: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white">
                  {(categoriesQuery.data?.categories || []).filter((c) => c.is_active).map((c) => (
                    <option key={c.slug} value={c.slug}>{c.name_en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Description (English)</label>
                <input required value={templateForm.descriptionEn} onChange={(e) => setTemplateForm({ ...templateForm, descriptionEn: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label className="block font-medium mb-1">Description (Kinyarwanda)</label>
                <input required value={templateForm.descriptionRw} onChange={(e) => setTemplateForm({ ...templateForm, descriptionRw: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="block font-medium mb-1">Primary</label>
                  <input type="color" value={templateForm.primaryColor} onChange={(e) => setTemplateForm({ ...templateForm, primaryColor: e.target.value })} className="w-full h-9 rounded border border-slate-200" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Gold/Accent</label>
                  <input type="color" value={templateForm.secondaryColor} onChange={(e) => setTemplateForm({ ...templateForm, secondaryColor: e.target.value })} className="w-full h-9 rounded border border-slate-200" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Background</label>
                  <input type="color" value={templateForm.backgroundColor} onChange={(e) => setTemplateForm({ ...templateForm, backgroundColor: e.target.value })} className="w-full h-9 rounded border border-slate-200" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Text</label>
                  <input type="color" value={templateForm.textColor} onChange={(e) => setTemplateForm({ ...templateForm, textColor: e.target.value })} className="w-full h-9 rounded border border-slate-200" />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Tier</label>
                <select value={templateForm.tier} onChange={(e) => setTemplateForm({ ...templateForm, tier: e.target.value as any })} className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white">
                  <option value="free">Free</option>
                  <option value="premium">Premium</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Collection</label>
                <select value={templateForm.collectionSlug} onChange={(e) => setTemplateForm({ ...templateForm, collectionSlug: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white">
                  <option value="">No collection</option>
                  {(collectionsQuery.data?.collections || []).map((collection) => (
                    <option key={collection.slug} value={collection.slug}>{collection.name_en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Style</label>
                <input value={templateForm.style} onChange={(e) => setTemplateForm({ ...templateForm, style: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Preview image</label>
                <div className="flex items-center gap-2">
                  <input value={templateForm.previewImageUrl} onChange={(e) => setTemplateForm({ ...templateForm, previewImageUrl: e.target.value })} placeholder="/uploads/..." className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                  <label className="shrink-0 cursor-pointer rounded-lg border border-slate-200 px-3 py-2 font-medium text-[#172554]">
                    Upload
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { void uploadTemplatePreview(e.target.files?.[0]); e.target.value = ''; }} />
                  </label>
                </div>
                {templateForm.previewImageUrl && (
                  <img src={templateForm.previewImageUrl} alt="Template preview" className="mt-2 h-24 rounded-lg object-cover" />
                )}
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2">
                <button type="button" onClick={resetTemplateForm} className="px-4 py-2 rounded-lg border border-slate-200 font-semibold">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-[#172554] text-white font-semibold">
                  {editingTemplateId ? 'Save Changes' : 'Publish Template'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {(templatesQuery.data?.templates || []).map((rawTpl) => {
              const tpl = normalizeTemplateRow(rawTpl);
              return (
                <div key={tpl.id} className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-4">
                  <TemplateArtwork template={tpl} compact />
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-[#172554]">{tpl.name}</div>
                      <div className="text-slate-500 capitalize">{tpl.category_slug.replace('_', ' ')} · {tpl.tier}</div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <button type="button" onClick={() => void editTemplate(tpl.id)} className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold text-[#172554] hover:border-[#D4AF37]">
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void setTemplateAvailability(tpl.id, !tpl.is_active)}
                        className={`px-3 py-1.5 rounded-lg border font-semibold whitespace-nowrap ${
                          tpl.is_active
                            ? 'border-emerald-200 text-emerald-700 bg-emerald-50'
                            : 'border-slate-200 text-slate-600 bg-slate-50'
                        }`}
                      >
                        {tpl.is_active ? 'Deactivate' : 'Publish'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CATEGORIES */}
      {section === 'categories' && <AdminCategoriesConsole />}

      {/* SUBSCRIPTION PLANS */}
      {section === 'plans' && (
        <div className="space-y-6">
          <PageHeader
            eyebrow="Platform Governance"
            title="Subscription Plans (RWF)"
            subtitle="Configure pricing, event quotas, guest limits, and team seat allowances."
          />

          {editingPlan && (
            <form onSubmit={savePlan} className="bg-white rounded-xl border border-[#D4AF37] p-6 space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#172554]">Edit Plan: {editingPlan.code}</h2>
                <button type="button" onClick={() => setEditingPlan(null)} className="text-[#6B7280] hover:text-[#172554] cursor-pointer">
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium mb-1">Name (EN)</label>
                  <input value={editingPlan.name_en} onChange={(e) => setEditingPlan({ ...editingPlan, name_en: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB]" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Name (RW)</label>
                  <input value={editingPlan.name_rw} onChange={(e) => setEditingPlan({ ...editingPlan, name_rw: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB]" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Price (RWF)</label>
                  <input type="number" min={0} value={editingPlan.price_rwf} onChange={(e) => setEditingPlan({ ...editingPlan, price_rwf: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] font-mono" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Event Limit</label>
                  <input type="number" min={1} value={editingPlan.event_limit} onChange={(e) => setEditingPlan({ ...editingPlan, event_limit: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] font-mono" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Guest / Invitation Limit</label>
                  <input type="number" min={1} value={editingPlan.invitation_limit} onChange={(e) => setEditingPlan({ ...editingPlan, invitation_limit: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] font-mono" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Team Member Limit</label>
                  <input type="number" min={1} value={editingPlan.team_member_limit} onChange={(e) => setEditingPlan({ ...editingPlan, team_member_limit: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] font-mono" />
                </div>
              </div>
              <div className="flex items-center justify-between pt-2">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={Boolean(editingPlan.is_active)} onChange={(e) => setEditingPlan({ ...editingPlan, is_active: e.target.checked ? 1 : 0 })} />
                  <span>Plan active for checkout</span>
                </label>
                <Button type="submit" size="sm">
                  Save Plan
                </Button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {(plansQuery.data?.plans || []).map((plan) => (
              <div key={plan.id} className="bg-white rounded-xl border border-[#E5E7EB] p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-[#6B7280]">{plan.code}</span>
                    <Badge tone={plan.is_active ? 'success' : 'neutral'}>
                      {plan.is_active ? 'Active' : 'Disabled'}
                    </Badge>
                  </div>
                  <h2 className="mt-2 font-serif text-lg font-semibold text-[#172554]">{plan.name_en}</h2>
                  <div className="mt-2 font-mono text-xl font-bold text-[#172554] tabular-nums">
                    {Number(plan.price_rwf).toLocaleString()} RWF
                  </div>
                  <div className="mt-4 space-y-1.5 text-xs text-[#6B7280] tabular-nums">
                    <div>Events: <strong className="text-[#172554]">{plan.event_limit}</strong></div>
                    <div>Invitations: <strong className="text-[#172554]">{plan.invitation_limit}</strong></div>
                    <div>Team seats: <strong className="text-[#172554]">{plan.team_member_limit}</strong></div>
                    <div>Duration: <strong className="text-[#172554]">{plan.duration_days} days</strong></div>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setEditingPlan({ ...plan })}
                  className="mt-5 w-full"
                >
                  Edit Quotas &amp; Price
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PAYMENTS */}
      {section === 'payments' && (
        <div className="space-y-5">
          <PageHeader
            eyebrow="Platform Governance"
            title="Payments & Settlements"
            subtitle="Verify pending MTN MoMo, Airtel Money, and Card Gateway payments to activate subscriptions or confirm gifts."
          />
          <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F2] text-[#6B7280] border-b border-[#E5E7EB]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Reference</th>
                  <th className="py-3 px-4 font-semibold">Purpose</th>
                  <th className="py-3 px-4 font-semibold">Organization / Event</th>
                  <th className="py-3 px-4 font-semibold">Provider</th>
                  <th className="py-3 px-4 font-semibold">Amount</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Verify</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]/60">
                {(paymentsQuery.data?.payments || []).map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAF8F2]/60">
                    <td className="py-3 px-4 font-mono text-[#172554]">{p.reference}</td>
                    <td className="py-3 px-4 capitalize">{p.purpose}</td>
                    <td className="py-3 px-4 text-[#6B7280]">{p.organization_name || '—'}{p.event_title ? ` · ${p.event_title}` : ''}</td>
                    <td className="py-3 px-4 uppercase text-[#6B7280]">{p.provider.replace('_', ' ')}</td>
                    <td className="py-3 px-4 font-mono font-semibold tabular-nums">{Number(p.amount).toLocaleString()} {p.currency}</td>
                    <td className="py-3 px-4">
                      <Badge
                        tone={
                          p.status === 'successful'
                            ? 'success'
                            : p.status === 'pending'
                              ? 'warning'
                              : 'danger'
                        }
                      >
                        <span className="capitalize">{p.status}</span>
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      {p.status !== 'successful' && (
                        <button
                          type="button"
                          onClick={() => updatePaymentStatus(p, 'successful')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-200 text-[#124B3A] bg-emerald-50 font-semibold hover:bg-emerald-100 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Confirm
                        </button>
                      )}
                      {p.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => updatePaymentStatus(p, 'failed')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 text-red-700 hover:bg-red-50 font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Fail
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {(paymentsQuery.data?.payments || []).length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#6B7280]">No payment records found yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* REPORTS */}
      {section === 'reports' && (
        <div className="space-y-6 max-w-4xl">
          <PageHeader
            eyebrow="Platform Governance"
            title="Platform Reports & Exports"
            subtitle="Download full Excel workbooks or executive PDF summaries."
            actions={
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leftIcon={<FileSpreadsheet className="w-4 h-4 text-[#124B3A]" />}
                  onClick={exportPlatformExcel}
                >
                  Export Excel
                </Button>
                <Button
                  type="button"
                  variant="gold"
                  size="sm"
                  leftIcon={<Download className="w-4 h-4" />}
                  onClick={exportPlatformPdf}
                >
                  Download PDF
                </Button>
              </div>
            }
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatisticsCard
              label="Registered Organizations"
              value={overviewQuery.data?.stats?.totalOrganizations ?? 0}
              accent="navy"
            />
            <StatisticsCard
              label="Published & Draft Events"
              value={overviewQuery.data?.stats?.totalEvents ?? 0}
              accent="emerald"
            />
            <StatisticsCard
              label="Total Confirmed RWF"
              value={`${Number(overviewQuery.data?.stats?.totalRevenueRwf ?? 0).toLocaleString()} RWF`}
              accent="gold"
            />
          </div>
        </div>
      )}

      {/* NOTIFICATIONS */}
      {section === 'notifications' && (
        <div className="space-y-5 max-w-4xl">
          <PageHeader
            eyebrow="Platform Governance"
            title="System Notifications & Delivery Readiness"
            subtitle="Audit administrative security events and messaging configuration."
          />
          <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2 font-semibold text-[#172554]">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              <span>Platform Governance Alerts</span>
            </div>
            <p className="text-[#6B7280]">
              Active language support: <strong className="uppercase text-[#172554]">{settingsMap.enabled_languages || 'en,rw'}</strong> · Default currency: <strong className="text-[#172554]">{settingsMap.default_currency || 'RWF'}</strong>.
            </p>
          </div>
          <div className="bg-white rounded-xl border border-[#E5E7EB] divide-y divide-[#E5E7EB]/60">
            {(logsQuery.data?.logs || []).slice(0, 20).map((log) => (
              <div key={log.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-mono font-semibold text-[#172554]">{log.action}</div>
                  <div className="text-[#6B7280] mt-0.5">{log.user_email || 'System'} · IP {log.ip_address || 'local'}</div>
                </div>
                <div className="text-[#6B7280] font-mono tabular-nums">{log.created_at}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ACTIVITY LOGS */}
      {section === 'activity-logs' && (
        <div className="space-y-5">
          <PageHeader
            eyebrow="Security & Audit"
            title="Security & Activity Logs"
            subtitle="Operational audit trail for authentication, events, check-ins, and admin actions."
            actions={
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-2.5" />
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filter action or email..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#E5E7EB] bg-white focus:outline-none focus:border-[#172554]"
                />
              </div>
            }
          />

          <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F2] text-[#6B7280] border-b border-[#E5E7EB]">
                <tr>
                  <th className="py-3 px-4 font-semibold">ID</th>
                  <th className="py-3 px-4 font-semibold">Action</th>
                  <th className="py-3 px-4 font-semibold">Actor</th>
                  <th className="py-3 px-4 font-semibold">Entity</th>
                  <th className="py-3 px-4 font-semibold">IP</th>
                  <th className="py-3 px-4 font-semibold">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]/60">
                {(logsQuery.data?.logs || [])
                  .filter((l) => {
                    const q = searchTerm.toLowerCase();
                    return !q || `${l.action} ${l.user_email || ''} ${l.entity_type}`.toLowerCase().includes(q);
                  })
                  .map((log) => (
                    <tr key={log.id} className="hover:bg-[#FAF8F2]/60">
                      <td className="py-2.5 px-4 font-mono text-[#6B7280] tabular-nums">#{log.id}</td>
                      <td className="py-2.5 px-4 font-mono font-medium text-[#172554]">{log.action}</td>
                      <td className="py-2.5 px-4 text-[#1F2937]">{log.user_email || 'Guest / System'}</td>
                      <td className="py-2.5 px-4 text-[#6B7280]">{log.entity_type}{log.entity_id ? ` #${log.entity_id}` : ''}</td>
                      <td className="py-2.5 px-4 font-mono text-[#6B7280]">{log.ip_address || '—'}</td>
                      <td className="py-2.5 px-4 font-mono text-[#6B7280] tabular-nums">{log.created_at}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SYSTEM SETTINGS */}
      {section === 'settings' && (
        <div className="max-w-3xl space-y-6">
          <PageHeader
            eyebrow="Platform Governance"
            title="System Settings"
            subtitle="Configure platform branding, supported languages, and default RWF governance."
            actions={<Settings className="w-6 h-6 text-[#D4AF37]" />}
          />

          <form onSubmit={saveSettings} className="bg-white rounded-xl border border-[#E5E7EB] p-6 space-y-4 text-xs">
            {Object.entries(settingsMap).map(([key, value]) => (
              <div key={key}>
                <label className="block font-mono font-medium text-[#1F2937] mb-1">{key}</label>
                <input
                  value={value}
                  onChange={(e) => setSettingsMap({ ...settingsMap, [key]: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
                />
              </div>
            ))}
            {Object.keys(settingsMap).length === 0 && (
              <p className="text-[#6B7280]">Loading platform settings...</p>
            )}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 text-[#6B7280]">
                <ShieldAlert className="w-4 h-4 text-amber-600" />
                <span>Changes apply globally and are recorded in Activity Logs.</span>
              </div>
              <Button type="submit" variant="gold" size="sm">
                Save Settings
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
