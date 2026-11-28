import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { ToastProvider } from './contexts/ToastContext';
import { AdminLayout } from './layouts/AdminLayout';
import { DashboardLayout } from './layouts/DashboardLayout';
import { PublicLayout } from './layouts/PublicLayout';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminSetupPage } from './pages/auth/AdminSetupPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { PublicInvitationPage } from './pages/guest/PublicInvitationPage';
import { AnalyticsPage } from './pages/organizer/AnalyticsPage';
import { CommandCenterPage } from './pages/organizer/CommandCenterPage';
import { ContributionsPage } from './pages/organizer/ContributionsPage';
import { EventFormPage } from './pages/organizer/EventFormPage';
import { EventTeamPage } from './pages/organizer/EventTeamPage';
import { EventWebsitePage } from './pages/organizer/EventWebsitePage';
import { EventsPage } from './pages/organizer/EventsPage';
import { GalleryPage } from './pages/organizer/GalleryPage';
import { GiftsPage } from './pages/organizer/GiftsPage';
import { GuestGroupsPage } from './pages/organizer/GuestGroupsPage';
import { GuestsPage } from './pages/organizer/GuestsPage';
import { InvitationDesignerPage } from './pages/organizer/InvitationDesignerPage';
import { InvitationsPage } from './pages/organizer/InvitationsPage';
import { OnboardingWizardPage } from './pages/organizer/OnboardingWizardPage';
import { OverviewPage } from './pages/organizer/OverviewPage';
import { PlanningPage } from './pages/organizer/PlanningPage';
import { ServicesPage } from './pages/organizer/ServicesPage';
import { TicketsPage } from './pages/organizer/TicketsPage';
import { QrCheckinPage } from './pages/organizer/QrCheckinPage';
import { ReminderSettingsPage } from './pages/organizer/ReminderSettingsPage';
import { ReportsPage } from './pages/organizer/ReportsPage';
import { RsvpManagementPage } from './pages/organizer/RsvpManagementPage';
import {
  HelpSupportPage,
  NotificationsPage,
  ProfileSettingsPage,
  SubscriptionPage,
  TeamPage,
} from './pages/organizer/WorkspacePages';
import { CategoriesPage } from './pages/public/CategoriesPage';
import { EventWebsitePage as PublicEventWebsitePage } from './pages/public/EventWebsitePage';
import { HomePage } from './pages/public/HomePage';
import { MarketplacePage } from './pages/public/MarketplacePage';
import { TeamInvitePage } from './pages/public/TeamInvitePage';
import {
  AboutPage,
  ContactPage,
  FaqPage,
  HowItWorksPage,
  PricingPage,
  PrivacyPage,
  TermsPage,
} from './pages/public/PublicSubpages';
import { TemplatesPage } from './pages/public/TemplatesPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 20_000,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                {/* Public Website */}
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/how-it-works" element={<HowItWorksPage />} />
                  <Route path="/templates" element={<TemplatesPage />} />
                  <Route path="/categories" element={<CategoriesPage />} />
                  <Route path="/services" element={<MarketplacePage />} />
                  <Route path="/services/:slug" element={<MarketplacePage />} />
                  <Route path="/pricing" element={<PricingPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/faq" element={<FaqPage />} />
                  <Route path="/privacy" element={<PrivacyPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                </Route>

                {/* Authentication & First-Run Admin Bootstrap */}
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/admin-setup" element={<AdminSetupPage />} />

                {/* Personalized Guest Invitation & RSVP */}
                <Route path="/invite/:token" element={<PublicInvitationPage />} />
                <Route path="/invitation/:token" element={<PublicInvitationPage />} />
                <Route path="/event/:slug" element={<PublicEventWebsitePage />} />
                <Route path="/team-invite/:token" element={<TeamInvitePage />} />

                {/* Organizer & Team Workspace */}
                <Route path="/dashboard" element={<DashboardLayout />}>
                  <Route index element={<OverviewPage />} />
                  <Route path="command-center" element={<CommandCenterPage />} />
                  <Route path="onboarding" element={<OnboardingWizardPage />} />
                  <Route path="events" element={<EventsPage />} />
                  <Route path="events/new" element={<EventFormPage />} />
                  <Route path="events/:id/edit" element={<EventFormPage />} />
                  <Route path="events/:id/website" element={<EventWebsitePage />} />
                  <Route path="planner" element={<PlanningPage />} />
                  <Route path="reminders" element={<ReminderSettingsPage />} />
                  <Route path="event-team" element={<EventTeamPage />} />
                  <Route path="services" element={<ServicesPage />} />
                  <Route path="gallery" element={<GalleryPage />} />
                  <Route path="gifts" element={<GiftsPage />} />
                  <Route path="tickets" element={<TicketsPage />} />
                  <Route path="invitations" element={<InvitationsPage />} />
                  <Route path="designer" element={<InvitationDesignerPage />} />
                  <Route path="designer/:eventId" element={<InvitationDesignerPage />} />
                  <Route path="templates" element={<TemplatesPage />} />
                  <Route path="guests" element={<GuestsPage />} />
                  <Route path="guest-groups" element={<GuestGroupsPage />} />
                  <Route path="rsvps" element={<RsvpManagementPage />} />
                  <Route path="checkin" element={<QrCheckinPage />} />
                  <Route path="analytics" element={<AnalyticsPage />} />
                  <Route path="reports" element={<ReportsPage />} />
                  <Route path="contributions" element={<ContributionsPage />} />
                  <Route path="notifications" element={<NotificationsPage />} />
                  <Route path="subscription" element={<SubscriptionPage />} />
                  <Route path="team" element={<TeamPage />} />
                  <Route path="profile" element={<ProfileSettingsPage mode="profile" />} />
                  <Route path="settings" element={<ProfileSettingsPage mode="settings" />} />
                  <Route path="help" element={<HelpSupportPage />} />
                </Route>

                {/* Protected Super Admin Console */}
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<AdminDashboardPage section="overview" />} />
                  <Route path="users" element={<AdminDashboardPage section="users" />} />
                  <Route path="organizers" element={<AdminDashboardPage section="organizers" />} />
                  <Route path="events" element={<AdminDashboardPage section="events" />} />
                  <Route path="templates" element={<AdminDashboardPage section="templates" />} />
                  <Route path="categories" element={<AdminDashboardPage section="categories" />} />
                  <Route path="plans" element={<AdminDashboardPage section="plans" />} />
                  <Route path="payments" element={<AdminDashboardPage section="payments" />} />
                  <Route path="reports" element={<AdminDashboardPage section="reports" />} />
                  <Route path="notifications" element={<AdminDashboardPage section="notifications" />} />
                  <Route path="activity-logs" element={<AdminDashboardPage section="activity-logs" />} />
                  <Route path="settings" element={<AdminDashboardPage section="settings" />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </QueryClientProvider>
  );
}
