import React, { useState } from 'react';
import { Link, Navigate, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  CreditCard,
  ExternalLink,
  FolderKanban,
  LayoutDashboard,
  Palette,
  Receipt,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Sidebar, type SidebarNavItem } from '../components/Sidebar';
import { DashboardHeader } from '../components/DashboardHeader';
import { LoadingState } from '../components/ui/LoadingState';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';

const ADMIN_NAV: SidebarNavItem[] = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/organizers', label: 'Organizers', icon: Building2 },
  { to: '/admin/events', label: 'Events', icon: Calendar },
  { to: '/admin/templates', label: 'Templates', icon: Palette },
  { to: '/admin/categories', label: 'Event Categories', icon: FolderKanban },
  { to: '/admin/plans', label: 'Subscription Plans', icon: CreditCard },
  { to: '/admin/payments', label: 'Payments', icon: Receipt },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/activity-logs', label: 'Activity Logs', icon: Activity },
  { to: '/admin/settings', label: 'System Settings', icon: Settings },
];

export function AdminLayout() {
  const { user, loading, logout } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F6FA] flex items-center justify-center p-4">
        <LoadingState message={t.common.loading} compact />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!user.roles.includes('super_admin')) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-[#1F2937] flex">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        navItems={ADMIN_NAV}
        workspaceSubtitle="Platform Governance"
        workspaceTitle="Super Admin Console"
        workspaceIcon={<ShieldCheck className="w-5 h-5 text-[#D4AF37] shrink-0" />}
        footerLink={
          user.organizationId
            ? {
                to: '/dashboard',
                label: 'Organizer Workspace',
                icon: <Calendar className="w-4 h-4 shrink-0" />,
              }
            : undefined
        }
        logoutLabel={t.nav.logout}
        onLogout={handleLogout}
        homeHref="/admin"
      />

      <div className="flex-1 flex flex-col min-w-0">
        <DashboardHeader
          onOpenMenu={() => setSidebarOpen(true)}
          title={
            <>
              <span className="font-semibold text-[#172554]">
                {user.firstName} {user.lastName}
              </span>
              <span className="text-[#6B7280] mx-1.5">·</span>
              <span className="text-[#6B7280]">Platform Administration</span>
            </>
          }
          badgeText="Super Admin"
          rightAction={
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#FAF8F2] text-[13px] font-semibold text-[#172554] hover:bg-[#F1EDE3] transition-colors whitespace-nowrap"
            >
              <span>Public Site</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#9A7B2C]" />
            </Link>
          }
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
