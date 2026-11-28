import React, { useState } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlarmClock,
  BarChart3,
  Bell,
  Briefcase,
  BriefcaseBusiness,
  Calendar,
  ClipboardList,
  CreditCard,
  FileText,
  FolderHeart,
  Gauge,
  Gift,
  Images,
  Ticket,
  HelpCircle,
  LayoutDashboard,
  LayoutGrid,
  Mail,
  Palette,
  PlusCircle,
  QrCode,
  Settings,
  Shield,
  Sparkles,
  User,
  UserCheck,
  Users,
  UsersRound,
} from 'lucide-react';
import { Sidebar, type SidebarNavItem } from '../components/Sidebar';
import { DashboardHeader } from '../components/DashboardHeader';
import { LoadingState } from '../components/ui/LoadingState';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';

export function DashboardLayout() {
  const { user, loading, logout } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F6FA] flex items-center justify-center p-4">
        <LoadingState message={t.common.loading} compact />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.mustChangePassword && location.pathname !== '/dashboard/profile') {
    return <Navigate to="/dashboard/profile" replace />;
  }

  const navItems: SidebarNavItem[] = [
    { to: '/dashboard', label: t.dashboard.overview, icon: LayoutDashboard, exact: true },
    { to: '/dashboard/command-center', label: t.commandCenter.title, icon: Gauge },
    { to: '/dashboard/onboarding', label: t.dashboard.onboarding, icon: Sparkles },
    { to: '/dashboard/events', label: t.dashboard.myEvents, icon: Calendar, exact: true },
    { to: '/dashboard/events/new', label: t.dashboard.createEvent, icon: PlusCircle },
    { to: '/dashboard/planner', label: t.advanced.planner, icon: ClipboardList },
    { to: '/dashboard/reminders', label: t.advanced.reminders, icon: AlarmClock },
    { to: '/dashboard/event-team', label: t.advanced.teamWorkspace, icon: UsersRound },
    { to: '/dashboard/services', label: t.advanced.marketplace, icon: BriefcaseBusiness },
    { to: '/dashboard/gallery', label: t.advanced.gallery, icon: Images },
    { to: '/dashboard/gifts', label: t.advanced.gifts, icon: Gift },
    { to: '/dashboard/tickets', label: t.advanced.tickets, icon: Ticket },
    { to: '/dashboard/invitations', label: t.dashboard.invitations, icon: Mail },
    { to: '/dashboard/designer', label: t.dashboard.designer, icon: Palette },
    { to: '/dashboard/templates', label: t.nav.templates, icon: LayoutGrid },
    { to: '/dashboard/guests', label: t.dashboard.guests, icon: Users },
    { to: '/dashboard/guest-groups', label: t.dashboard.guestGroups, icon: UsersRound },
    { to: '/dashboard/rsvps', label: t.dashboard.rsvps, icon: UserCheck },
    { to: '/dashboard/checkin', label: t.dashboard.checkin, icon: QrCode },
    { to: '/dashboard/analytics', label: t.dashboard.analytics, icon: BarChart3 },
    { to: '/dashboard/reports', label: t.dashboard.reports, icon: FileText },
    { to: '/dashboard/contributions', label: t.dashboard.contributions, icon: FolderHeart },
    { to: '/dashboard/notifications', label: t.dashboard.notifications, icon: Bell },
    { to: '/dashboard/subscription', label: t.dashboard.subscription, icon: CreditCard },
    { to: '/dashboard/team', label: t.dashboard.team, icon: Shield },
    { to: '/dashboard/profile', label: t.dashboard.profile, icon: User },
    { to: '/dashboard/settings', label: t.dashboard.settings, icon: Settings },
    { to: '/dashboard/help', label: t.dashboard.help, icon: HelpCircle },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#F5F6FA] text-[#1F2937] flex">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        navItems={navItems}
        workspaceSubtitle={t.dashboard.home.eyebrow}
        workspaceTitle={user.organizationName || 'Personal Workspace'}
        workspaceIcon={<Briefcase className="w-4 h-4 text-[#D4AF37] shrink-0" />}
        footerLink={
          user.roles.includes('super_admin')
            ? {
                to: '/admin',
                label: t.nav.adminPanel,
                icon: <Shield className="w-4 h-4 shrink-0" />,
              }
            : undefined
        }
        logoutLabel={t.nav.logout}
        onLogout={handleLogout}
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
              <span className="capitalize text-[#6B7280]">
                {user.organizationRole?.replace('_', ' ') || 'Organizer'}
              </span>
            </>
          }
          rightAction={
            <Link
              to="/dashboard/events/new"
              aria-label={t.dashboard.createEvent}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3 sm:px-4 rounded-lg bg-[#172554] text-white text-[13px] font-semibold hover:bg-[#0F1B3D] transition-colors whitespace-nowrap"
            >
              <PlusCircle className="w-4 h-4 text-[#D4AF37]" />
              <span className="hidden sm:inline">{t.dashboard.createEvent}</span>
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
