import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { PageHeader } from '../../components/ui/PageHeader';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import type { EventCategory, InvitationTemplate } from '../../types';

const STEPS = [
  '1. Account Ready',
  '2. Organizer Info',
  '3. Event Category',
  '4. Event Details',
  '5. Choose Template',
  '6. Customize Design',
  '7. Add Guests',
  '8. Preview & Publish',
  '9. Share Invitations',
  '10. Track Responses',
];

export function OnboardingWizardPage() {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);

  const [orgName, setOrgName] = useState(user?.organizationName || '');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [eventForm, setEventForm] = useState({
    title: '',
    eventDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    startTime: '14:00',
    venueName: 'Kigali Convention Centre',
    description: '',
  });
  const [createdEventId, setCreatedEventId] = useState<number | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<InvitationTemplate | null>(null);
  const [guestForm, setGuestForm] = useState({ firstName: '', lastName: '', phone: '' });
  const [busy, setBusy] = useState(false);

  const { data: bootstrap } = useQuery({
    queryKey: ['public-bootstrap'],
    queryFn: () =>
      apiRequest<{ categories: EventCategory[]; templates: InvitationTemplate[] }>('/api/public/bootstrap'),
  });

  const categories = bootstrap?.categories || [];
  const templates = bootstrap?.templates || [];

  const saveOrganizer = async () => {
    setBusy(true);
    try {
      await apiRequest('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          firstName: user?.firstName,
          lastName: user?.lastName,
          phone: user?.phone || '',
          country: user?.country || 'Rwanda',
          preferredLanguage: user?.preferredLanguage || 'en',
          organizationName: orgName,
        }),
      });
      await refreshUser();
      setStep(2);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const createEventNow = async () => {
    if (!eventForm.title.trim()) {
      showToast('Please enter an event title.', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ event: { id: number } }>('/api/events', {
        method: 'POST',
        body: JSON.stringify({
          title: eventForm.title,
          categoryId,
          organizerName: orgName || `${user?.firstName} ${user?.lastName}`,
          eventDate: eventForm.eventDate,
          startTime: eventForm.startTime,
          venueName: eventForm.venueName,
          description: eventForm.description,
        }),
      });
      setCreatedEventId(res.event.id);
      showToast('Event created!', 'success');
      setStep(4);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const applyTemplateNow = async (tpl: InvitationTemplate) => {
    setSelectedTemplate(tpl);
    if (!createdEventId) return;
    setBusy(true);
    try {
      await apiRequest(`/api/designer/${createdEventId}`, {
        method: 'POST',
        body: JSON.stringify({
          templateId: tpl.id,
          config: {
            ...tpl.layout_config,
            backgroundColor: tpl.background_color,
            primaryColor: tpl.primary_color,
            secondaryColor: tpl.secondary_color,
            defaultHeadline: eventForm.title,
          },
          isPublished: false,
        }),
      });
      showToast(`Template "${tpl.name}" applied.`, 'success');
      setStep(5);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const addFirstGuest = async () => {
    if (!createdEventId || !guestForm.firstName.trim() || !guestForm.lastName.trim()) {
      setStep(7);
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/api/guests', {
        method: 'POST',
        body: JSON.stringify({
          eventId: createdEventId,
          firstName: guestForm.firstName,
          lastName: guestForm.lastName,
          phone: guestForm.phone,
        }),
      });
      await apiRequest('/api/invitations/generate', {
        method: 'POST',
        body: JSON.stringify({ eventId: createdEventId }),
      });
      showToast('Guest added and invitation generated!', 'success');
      setStep(7);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const publishEvent = async () => {
    if (!createdEventId) return;
    setBusy(true);
    try {
      await apiRequest(`/api/events/${createdEventId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'published' }),
      });
      showToast('Event published!', 'success');
      setStep(8);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <PageHeader
        eyebrow="Guided Onboarding"
        title="10-Step Event Setup Wizard"
        subtitle="Follow this guided path from organizer setup to live guest invitations."
        actions={<Badge tone="gold">{`Step ${step + 1} of ${STEPS.length}`}</Badge>}
      />

      {/* Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => idx <= step && setStep(idx)}
            className={`text-left px-3 py-2.5 rounded-lg border text-xs transition-colors cursor-pointer ${
              idx === step
                ? 'border-[#172554] bg-[#172554] text-white font-semibold shadow-2xs'
                : idx < step
                  ? 'border-[#124B3A]/30 bg-emerald-50 text-[#124B3A] font-medium'
                  : 'border-[#E5E7EB] bg-white text-[#6B7280]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 shadow-2xs">
        {step === 0 && (
          <div className="space-y-4">
            <CheckCircle2 className="w-8 h-8 text-[#124B3A]" />
            <h2 className="font-serif text-xl font-semibold text-[#172554]">Step 1: Account Active</h2>
            <p className="text-[14px] text-[#6B7280]">Signed in as {user?.email}.</p>
            <Button onClick={() => setStep(1)} rightIcon={<ArrowRight className="w-4 h-4" />}>
              Continue
            </Button>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-semibold text-[#172554]">Step 2: Organizer Information</h2>
            <div>
              <label className="block text-[14px] font-medium text-[#1F2937] mb-1.5">
                Organizer / Family / Brand Name
              </label>
              <input
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full max-w-md px-3.5 py-2.5 text-[14px] rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
              />
            </div>
            <Button
              loading={busy}
              onClick={saveOrganizer}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              Save &amp; Continue
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-semibold text-[#172554]">Step 3: Select Event Category</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategoryId(c.id)}
                  className={`p-3.5 rounded-xl border text-left text-[13px] font-medium transition-colors cursor-pointer ${
                    categoryId === c.id
                      ? 'border-[#172554] bg-[#172554] text-white'
                      : 'border-[#E5E7EB] bg-white text-[#1F2937] hover:border-[#D4AF37]'
                  }`}
                >
                  {c.name_en}
                </button>
              ))}
            </div>
            <Button onClick={() => setStep(3)} rightIcon={<ArrowRight className="w-4 h-4" />}>
              Next: Event Information
            </Button>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-semibold text-[#172554]">Step 4: Enter Event Information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-[14px] font-medium text-[#1F2937] mb-1.5">Event Title *</label>
                <input
                  value={eventForm.title}
                  onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                  placeholder="e.g., Wedding of Aline & Thierry"
                  className="w-full px-3.5 py-2.5 text-[14px] rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
                />
              </div>
              <div>
                <label className="block text-[14px] font-medium text-[#1F2937] mb-1.5">Event Date *</label>
                <input
                  type="date"
                  value={eventForm.eventDate}
                  onChange={(e) => setEventForm({ ...eventForm, eventDate: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-[14px] rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
                />
              </div>
              <div>
                <label className="block text-[14px] font-medium text-[#1F2937] mb-1.5">Start Time *</label>
                <input
                  type="time"
                  value={eventForm.startTime}
                  onChange={(e) => setEventForm({ ...eventForm, startTime: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-[14px] rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[14px] font-medium text-[#1F2937] mb-1.5">Venue Name *</label>
                <input
                  value={eventForm.venueName}
                  onChange={(e) => setEventForm({ ...eventForm, venueName: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-[14px] rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary" onClick={() => setStep(2)} leftIcon={<ArrowLeft className="w-4 h-4" />}>
                Back
              </Button>
              <Button loading={busy} onClick={createEventNow}>
                {busy ? 'Creating...' : 'Create Event & Choose Template'}
              </Button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-semibold text-[#172554]">Step 5: Choose an Invitation Template</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {templates.slice(0, 6).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  disabled={busy}
                  onClick={() => applyTemplateNow(tpl)}
                  className="p-4 rounded-xl border border-[#E5E7EB] hover:border-[#D4AF37] text-left bg-white transition-colors cursor-pointer"
                >
                  <div className="h-3 rounded mb-2.5" style={{ backgroundColor: tpl.primary_color }} />
                  <div className="text-[14px] font-semibold text-[#172554]">{tpl.name}</div>
                  <div className="text-[12px] text-[#6B7280] mt-1">{tpl.tier.toUpperCase()}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-semibold text-[#172554]">Step 6: Customize Invitation</h2>
            <p className="text-[14px] text-[#6B7280]">
              Template <strong className="text-[#172554]">{selectedTemplate?.name}</strong> is linked to your event. Open the full visual Invitation Designer to tweak fonts, photos, and decorations, or continue adding guests.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to={`/dashboard/designer/${createdEventId}`}
                className="inline-flex items-center px-4 py-2.5 rounded-lg border border-[#172554] text-[#172554] text-[14px] font-semibold hover:bg-[#FAF8F2]"
              >
                Open Visual Designer
              </Link>
              <Button onClick={() => setStep(6)}>Continue to Step 7: Add Guests</Button>
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-semibold text-[#172554]">Step 7: Add Your First Guest</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                placeholder="First Name"
                value={guestForm.firstName}
                onChange={(e) => setGuestForm({ ...guestForm, firstName: e.target.value })}
                className="px-3.5 py-2.5 text-[14px] rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
              />
              <input
                placeholder="Last Name"
                value={guestForm.lastName}
                onChange={(e) => setGuestForm({ ...guestForm, lastName: e.target.value })}
                className="px-3.5 py-2.5 text-[14px] rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
              />
              <input
                placeholder="Phone (+250...)"
                value={guestForm.phone}
                onChange={(e) => setGuestForm({ ...guestForm, phone: e.target.value })}
                className="px-3.5 py-2.5 text-[14px] rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <Button loading={busy} onClick={addFirstGuest}>
                {busy ? 'Saving...' : 'Save Guest & Generate Invitation'}
              </Button>
              <Button variant="secondary" onClick={() => setStep(7)}>
                Skip for now
              </Button>
            </div>
          </div>
        )}

        {step === 7 && (
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-semibold text-[#172554]">Step 8: Preview &amp; Publish Event</h2>
            <p className="text-[14px] text-[#6B7280]">
              Publish your event so personal guest invitation links and RSVPs become active.
            </p>
            <Button
              loading={busy}
              onClick={publishEvent}
              className="bg-[#124B3A] hover:bg-[#0D392C]"
            >
              {busy ? 'Publishing...' : 'Publish Event Now'}
            </Button>
          </div>
        )}

        {step === 8 && (
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-semibold text-[#172554]">Step 9: Share Invitations</h2>
            <p className="text-[14px] text-[#6B7280]">
              Your event is live! Go to Invitations to send personalized WhatsApp or email links.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => navigate('/dashboard/invitations')}>Open Invitations &amp; Share</Button>
              <Button variant="secondary" onClick={() => setStep(9)}>
                Next: Step 10
              </Button>
            </div>
          </div>
        )}

        {step === 9 && (
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-semibold text-[#172554]">Step 10: Track Responses &amp; Check-In</h2>
            <p className="text-[14px] text-[#6B7280]">
              Monitor RSVPs, export reports, and verify QR codes at your venue entrance.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/dashboard"
                className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[#172554] text-white text-[14px] font-semibold hover:bg-[#0F1B3D]"
              >
                Go to Dashboard Overview
              </Link>
              <Link
                to="/dashboard/rsvps"
                className="inline-flex items-center px-4 py-2.5 rounded-lg border border-[#E5E7EB] text-[14px] font-medium text-[#172554] hover:bg-[#FAF8F2]"
              >
                View RSVPs
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
