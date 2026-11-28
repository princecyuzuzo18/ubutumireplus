import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Pencil, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import type { EventCategory } from '../../types';
import { getCategorySpecificFields } from '../../utils/categoryFieldConfigs';

export function EventFormPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(id);
  const { user } = useAuth();
  const { lang } = useLanguage();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    title: '',
    categoryId: searchParams.get('categoryId') || '',
    subcategoryId: searchParams.get('subcategoryId') || '',
    categoryDetails: {} as Record<string, string>,
    description: '',
    organizerName: user?.organizationName || `${user?.firstName || ''} ${user?.lastName || ''}`.trim(),
    mainImageUrl: '',
    eventDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    startTime: '14:00',
    endTime: '22:00',
    timezone: 'Africa/Kigali',
    venueName: '',
    fullAddress: '',
    googleMapsUrl: '',
    contactName: `${user?.firstName || ''} ${user?.lastName || ''}`.trim(),
    contactPhone: user?.phone || '',
    contactEmail: user?.email || '',
    eventWebsite: '',
    dressCode: '',
    additionalInstructions: '',
    privacy: 'invite_only',
    rsvpDeadline: '',
    maxCapacity: 300,
    allowMaybeRsvp: true,
    contributionsEnabled: false,
    contributionTargetRwf: 0,
    contributionInstructions: '',
    // Organizer Invitation & RSVP Settings (§9)
    rsvpEnabled: true,
    defaultMaxAttendees: 2,
    allowAccompanyingGuests: true,
    requireAccompanyingNames: false,
    requireRsvpPhone: false,
    allowRsvpUpdates: true,
    showQrAfterConfirmation: true,
    enableCheckin: true,
    enableDownloadableInvitation: true,
    enableProgramme: true,
    enableGallery: true,
    enableCountdown: true,
    enableDirections: true,
    galleryUrls: [] as string[],
  });

  const [schedules, setSchedules] = useState<any[]>([]);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [editingSchedule, setEditingSchedule] = useState({ title: '', startTime: '', endTime: '', location: '' });
  const [newSchedule, setNewSchedule] = useState({ title: '', startTime: '14:00', endTime: '15:00', location: '' });
  const [saving, setSaving] = useState(false);
  const [showCustomCatForm, setShowCustomCatForm] = useState(searchParams.get('customCategory') === '1');
  const [customCatForm, setCustomCatForm] = useState({ nameEn: '', nameRw: '', descriptionEn: '' });
  const [creatingCustomCat, setCreatingCustomCat] = useState(false);

  const { data: categoryRes } = useQuery({
    queryKey: ['organizer-categories'],
    queryFn: () => apiRequest<{ categories: EventCategory[] }>('/api/events/categories'),
  });

  const { data: existingEvent } = useQuery({
    queryKey: ['event-detail', id],
    queryFn: () => apiRequest<{ event: any; schedules: any[] }>(`/api/events/${id}`),
    enabled: isEdit,
  });

  useEffect(() => {
    if (existingEvent?.event) {
      const e = existingEvent.event;
      let gallery: string[] = [];
      if (e.gallery_urls_json) {
        try {
          const parsed = JSON.parse(e.gallery_urls_json);
          if (Array.isArray(parsed)) gallery = parsed;
        } catch {
          gallery = [];
        }
      }
      let catDetails: Record<string, string> = {};
      if (e.category_details_json) {
        try {
          const parsedDetails = JSON.parse(e.category_details_json);
          if (parsedDetails && typeof parsedDetails === 'object') catDetails = parsedDetails;
        } catch {
          catDetails = {};
        }
      }
      setForm({
        title: e.title || '',
        categoryId: e.category_id ? String(e.category_id) : '',
        subcategoryId: e.subcategory_id ? String(e.subcategory_id) : '',
        categoryDetails: catDetails,
        description: e.description || '',
        organizerName: e.organizer_name || '',
        mainImageUrl: e.main_image_url || '',
        eventDate: e.event_date || '',
        startTime: e.start_time || '',
        endTime: e.end_time || '',
        timezone: e.timezone || 'Africa/Kigali',
        venueName: e.venue_name || '',
        fullAddress: e.full_address || '',
        googleMapsUrl: e.google_maps_url || '',
        contactName: e.contact_name || '',
        contactPhone: e.contact_phone || '',
        contactEmail: e.contact_email || '',
        eventWebsite: e.event_website || '',
        dressCode: e.dress_code || '',
        additionalInstructions: e.additional_instructions || '',
        privacy: e.privacy || 'invite_only',
        rsvpDeadline: e.rsvp_deadline || '',
        maxCapacity: e.max_capacity || 300,
        allowMaybeRsvp: Boolean(e.allow_maybe_rsvp),
        contributionsEnabled: Boolean(e.contributions_enabled),
        contributionTargetRwf: e.contribution_target_rwf || 0,
        contributionInstructions: e.contribution_instructions || '',
        rsvpEnabled: e.rsvp_enabled === undefined ? true : Boolean(e.rsvp_enabled),
        defaultMaxAttendees: Number(e.default_max_attendees || 2),
        allowAccompanyingGuests:
          e.allow_accompanying_guests === undefined ? true : Boolean(e.allow_accompanying_guests),
        requireAccompanyingNames: Boolean(e.require_accompanying_names),
        requireRsvpPhone: Boolean(e.require_rsvp_phone),
        allowRsvpUpdates: e.allow_rsvp_updates === undefined ? true : Boolean(e.allow_rsvp_updates),
        showQrAfterConfirmation:
          e.show_qr_after_confirmation === undefined ? true : Boolean(e.show_qr_after_confirmation),
        enableCheckin: e.enable_checkin === undefined ? true : Boolean(e.enable_checkin),
        enableDownloadableInvitation:
          e.enable_downloadable_invitation === undefined ? true : Boolean(e.enable_downloadable_invitation),
        enableProgramme: e.enable_programme === undefined ? true : Boolean(e.enable_programme),
        enableGallery: e.enable_gallery === undefined ? true : Boolean(e.enable_gallery),
        enableCountdown: e.enable_countdown === undefined ? true : Boolean(e.enable_countdown),
        enableDirections: e.enable_directions === undefined ? true : Boolean(e.enable_directions),
        galleryUrls: gallery,
      });
      setSchedules(existingEvent.schedules || []);
    }
  }, [existingEvent]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await apiRequest<{ media: { url: string } }>('/api/media/upload', {
        method: 'POST',
        body: fd,
      });
      setForm((prev) => ({ ...prev, mainImageUrl: res.media.url }));
      showToast('Event cover photo uploaded.', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await apiRequest<{ media: { url: string } }>('/api/media/upload', {
        method: 'POST',
        body: fd,
      });
      setForm((prev) => ({ ...prev, galleryUrls: [...prev.galleryUrls, res.media.url] }));
      showToast('Gallery photo added.', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateCustomCategory = async () => {
    if (!customCatForm.nameEn.trim()) {
      showToast('Please enter a name for your custom category.', 'error');
      return;
    }
    setCreatingCustomCat(true);
    try {
      const res = await apiRequest<{ category: EventCategory }>('/api/events/custom-category', {
        method: 'POST',
        body: JSON.stringify(customCatForm),
      });
      await queryClient.invalidateQueries({ queryKey: ['organizer-categories'] });
      setForm((prev) => ({ ...prev, categoryId: String(res.category.id), subcategoryId: '' }));
      setCustomCatForm({ nameEn: '', nameRw: '', descriptionEn: '' });
      setShowCustomCatForm(false);
      showToast('Custom category added and submitted for Super Admin review.', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setCreatingCustomCat(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent, asDraft = false) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanedDetails: Record<string, string> = {};
      for (const [k, v] of Object.entries(form.categoryDetails || {})) {
        if (typeof v === 'string' && v.trim()) cleanedDetails[k] = v.trim();
      }
      const payload = {
        ...form,
        categoryId: form.categoryId ? Number(form.categoryId) : null,
        subcategoryId: form.subcategoryId ? Number(form.subcategoryId) : null,
        categoryDetails: cleanedDetails,
        maxCapacity: Number(form.maxCapacity),
        defaultMaxAttendees: Math.max(1, Math.min(50, Number(form.defaultMaxAttendees) || 1)),
        contributionTargetRwf: Number(form.contributionTargetRwf),
        rsvpDeadline: form.rsvpDeadline || null,
      };
      if (isEdit) {
        await apiRequest(`/api/events/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        if (asDraft) {
          await apiRequest(`/api/events/${id}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'draft' }),
          });
          showToast('Event saved as a draft.', 'success');
        } else {
          showToast('Event & invitation settings updated.', 'success');
        }
        queryClient.invalidateQueries({ queryKey: ['events-list'] });
      } else {
        const res = await apiRequest<{ event: { id: number } }>('/api/events', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        // Persist any pre-added programme sessions created before submitting the event
        for (let idx = 0; idx < schedules.length; idx++) {
          const s = schedules[idx];
          await apiRequest(`/api/events/${res.event.id}/schedules`, {
            method: 'POST',
            body: JSON.stringify({
              title: s.title,
              startTime: s.start_time,
              endTime: s.end_time || '',
              location: s.location || '',
              sortOrder: idx + 1,
            }),
          });
        }
        showToast('Event created! You can now design your invitation.', 'success');
        queryClient.invalidateQueries({ queryKey: ['events-list'] });
        navigate(`/dashboard/designer/${res.event.id}`);
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const addScheduleItem = async () => {
    if (!newSchedule.title.trim()) return;
    if (!isEdit) {
      setSchedules((prev) => [
        ...prev,
        {
          id: `draft-${Date.now()}`,
          title: newSchedule.title.trim(),
          start_time: newSchedule.startTime,
          end_time: newSchedule.endTime,
          location: newSchedule.location.trim(),
        },
      ]);
      setNewSchedule({ title: '', startTime: '15:00', endTime: '16:00', location: '' });
      return;
    }
    try {
      const res = await apiRequest<{ schedule: any }>(`/api/events/${id}/schedules`, {
        method: 'POST',
        body: JSON.stringify({ ...newSchedule, sortOrder: schedules.length + 1 }),
      });
      setSchedules((prev) => [...prev, res.schedule]);
      setNewSchedule({ title: '', startTime: '15:00', endTime: '16:00', location: '' });
      showToast('Programme session added.', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const beginScheduleEdit = (item: any) => {
    setEditingScheduleId(String(item.id));
    setEditingSchedule({
      title: item.title || '',
      startTime: item.start_time || '',
      endTime: item.end_time || '',
      location: item.location || '',
    });
  };

  const saveScheduleEdit = async () => {
    const targetId = editingScheduleId;
    if (!targetId) return;
    const body = {
      title: editingSchedule.title.trim(),
      startTime: editingSchedule.startTime,
      endTime: editingSchedule.endTime,
      location: editingSchedule.location.trim(),
    };
    if (!body.title) {
      showToast('Session title is required.', 'error');
      return;
    }
    if (!isEdit || targetId.startsWith('draft-')) {
      setSchedules((prev) =>
        prev.map((s) =>
          String(s.id) === targetId
            ? { ...s, title: body.title, start_time: body.startTime, end_time: body.endTime, location: body.location }
            : s,
        ),
      );
    } else {
      try {
        const res = await apiRequest<{ schedule: any }>(`/api/events/${id}/schedules/${targetId}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
        setSchedules((prev) => prev.map((s) => (String(s.id) === targetId ? res.schedule : s)));
        showToast('Programme session updated.', 'success');
      } catch (err: any) {
        showToast(err.message, 'error');
        return;
      }
    }
    setEditingScheduleId(null);
  };

  const removeScheduleItem = async (scheduleId: number | string) => {
    if (!isEdit || String(scheduleId).startsWith('draft-')) {
      setSchedules((prev) => prev.filter((s) => s.id !== scheduleId));
      return;
    }
    try {
      await apiRequest(`/api/events/${id}/schedules/${scheduleId}`, { method: 'DELETE' });
      setSchedules((prev) => prev.filter((s) => s.id !== scheduleId));
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const categories = categoryRes?.categories || [];
  const selectedCategory = useMemo(
    () => categories.find((c) => String(c.id) === String(form.categoryId)) || null,
    [categories, form.categoryId],
  );
  const availableSubcategories = selectedCategory?.subcategories || [];
  const categorySpecificFields = useMemo(
    () => getCategorySpecificFields(selectedCategory?.slug),
    [selectedCategory?.slug],
  );

  const toggleItems: Array<{ key: keyof typeof form; label: string; help: string }> = [
    { key: 'rsvpEnabled', label: 'Enable Online RSVP', help: 'Allow guests to respond on their invitation page.' },
    { key: 'allowMaybeRsvp', label: 'Allow "Maybe" Response', help: 'Include tentative response before deadline.' },
    { key: 'allowAccompanyingGuests', label: 'Allow Accompanying Guests', help: 'Permit guests to bring additional attendees up to their limit.' },
    { key: 'requireAccompanyingNames', label: 'Require Accompanying Names', help: 'Guests must enter names for extra attendees.' },
    { key: 'requireRsvpPhone', label: 'Require Contact Phone on RSVP', help: 'Collect guest phone number during RSVP confirmation.' },
    { key: 'allowRsvpUpdates', label: 'Allow RSVP Updates', help: 'Guests can change answers until RSVP deadline.' },
    { key: 'showQrAfterConfirmation', label: 'Activate QR After Confirmation', help: 'Show personal gate QR pass once guest confirms attendance.' },
    { key: 'enableCheckin', label: 'Enable Gate QR Check-In', help: 'Allow staff to scan and check in guests at the entrance.' },
    { key: 'enableDownloadableInvitation', label: 'Enable Downloadable Pass & Print', help: 'Allow guests to download PNG/PDF passes or print invitation.' },
    { key: 'enableProgramme', label: 'Show Event Programme', help: 'Display ceremony timeline and sessions on the invitation.' },
    { key: 'enableGallery', label: 'Show Photo Gallery', help: 'Display event cover & uploaded gallery photos.' },
    { key: 'enableCountdown', label: 'Show Live Countdown', help: 'Display countdown timer to the event date and time.' },
    { key: 'enableDirections', label: 'Show Venue Directions Button', help: 'Display Google Maps directions link for the venue.' },
  ];

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        eyebrow="Event Configuration"
        title={isEdit ? 'Edit Event' : 'Create New Event'}
        subtitle="Configure event details, venue directions, invitation sections, RSVP rules, and optional contributions."
      />

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-7 space-y-6 shadow-2xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Event Title *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Wedding Celebration of Aline & Thierry"
              className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-slate-700">Event Category</label>
              <button
                type="button"
                onClick={() => setShowCustomCatForm((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9A7B2C] hover:text-[#172554]"
              >
                <Sparkles className="w-3 h-3" />
                <span>{showCustomCatForm ? 'Close Custom' : '+ Propose Custom Category'}</span>
              </button>
            </div>
            <select
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value, subcategoryId: '' })}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 bg-white"
            >
              <option value="">Select category...</option>
              {isEdit &&
                existingEvent?.event?.category_id &&
                !categories.some((c) => c.id === existingEvent.event.category_id) && (
                  <option value={existingEvent.event.category_id}>
                    {existingEvent.event.category_name_en || 'Previous Category'} (Preserved)
                  </option>
                )}
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'rw' ? c.name_rw : c.name_en}
                  {c.is_custom ? ` (${c.review_status === 'pending' ? 'Custom · Pending Review' : 'Custom'})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Event Subcategory</label>
            <select
              value={form.subcategoryId}
              onChange={(e) => setForm({ ...form, subcategoryId: e.target.value })}
              disabled={!form.categoryId || availableSubcategories.length === 0}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 bg-white disabled:bg-slate-50 disabled:text-slate-400"
            >
              <option value="">
                {!form.categoryId
                  ? 'Choose main category first...'
                  : availableSubcategories.length === 0
                    ? 'General / No subcategories'
                    : 'Select subcategory...'}
              </option>
              {isEdit &&
                existingEvent?.event?.subcategory_id &&
                !availableSubcategories.some((s) => s.id === existingEvent.event.subcategory_id) && (
                  <option value={existingEvent.event.subcategory_id}>
                    {existingEvent.event.subcategory_name_en || 'Previous Subcategory'} (Preserved)
                  </option>
                )}
              {availableSubcategories.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {lang === 'rw' ? sub.name_rw : sub.name_en}
                </option>
              ))}
            </select>
          </div>

          {showCustomCatForm && (
            <div className="sm:col-span-2 bg-[#FAF8F2] border border-[#D4AF37]/50 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#172554]">
                  Propose a Custom Event Category
                </p>
                <span className="text-[11px] text-slate-500">Available immediately for your event · Reviewed by Super Admin</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  value={customCatForm.nameEn}
                  onChange={(e) => setCustomCatForm({ ...customCatForm, nameEn: e.target.value })}
                  placeholder="Custom category name (English) *"
                  className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                />
                <input
                  value={customCatForm.nameRw}
                  onChange={(e) => setCustomCatForm({ ...customCatForm, nameRw: e.target.value })}
                  placeholder="Izina mu Kinyarwanda (optional)"
                  className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  value={customCatForm.descriptionEn}
                  onChange={(e) => setCustomCatForm({ ...customCatForm, descriptionEn: e.target.value })}
                  placeholder="Brief description of this ceremony or event type"
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                />
                <button
                  type="button"
                  disabled={creatingCustomCat}
                  onClick={handleCreateCustomCategory}
                  className="px-4 py-2 rounded-lg bg-[#172554] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-60"
                >
                  {creatingCustomCat ? 'Saving...' : 'Save & Use Category'}
                </button>
              </div>
            </div>
          )}

          {selectedCategory && categorySpecificFields.length > 0 && (
            <div className="sm:col-span-2 bg-[#FAF8F2] border border-[#E5E7EB] rounded-xl p-4 space-y-3">
              <div>
                <p className="text-xs font-semibold text-[#172554]">
                  Category-Specific Highlights ({lang === 'rw' ? selectedCategory.name_rw : selectedCategory.name_en})
                </p>
                <p className="text-[11px] text-slate-500">
                  Optional tailored fields displayed cleanly on guest invitations.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {categorySpecificFields.map((field) => (
                  <div key={field.key}>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      {lang === 'rw' ? field.labelRw : field.labelEn}
                    </label>
                    <input
                      value={form.categoryDetails[field.key] || ''}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          categoryDetails: { ...prev.categoryDetails, [field.key]: e.target.value },
                        }))
                      }
                      placeholder={lang === 'rw' ? field.placeholderRw : field.placeholderEn}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Host / Family / Organizer Name *</label>
            <input
              required
              value={form.organizerName}
              onChange={(e) => setForm({ ...form, organizerName: e.target.value })}
              placeholder="e.g., Families of Mugisha & Uwimana"
              className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Invitation Message / Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Event Date *</label>
            <input
              type="date"
              required
              value={form.eventDate}
              onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
              className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Start Time *</label>
              <input
                type="time"
                required
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">End Time</label>
              <input
                type="time"
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Venue Name *</label>
            <input
              required
              value={form.venueName}
              onChange={(e) => setForm({ ...form, venueName: e.target.value })}
              placeholder="e.g., Kigali Serena Hotel"
              className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Address</label>
            <input
              value={form.fullAddress}
              onChange={(e) => setForm({ ...form, fullAddress: e.target.value })}
              placeholder="KN 3 Ave, Kigali"
              className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Google Maps URL</label>
            <input
              value={form.googleMapsUrl}
              onChange={(e) => setForm({ ...form, googleMapsUrl: e.target.value })}
              placeholder="https://maps.google.com/..."
              className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Time Zone</label>
            <select
              value={form.timezone}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 bg-white"
            >
              <option value="Africa/Kigali">Africa/Kigali (CAT)</option>
              <option value="Africa/Nairobi">Africa/Nairobi (EAT)</option>
              <option value="Africa/Kampala">Africa/Kampala (EAT)</option>
              <option value="UTC">UTC</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Contact Person</label>
            <input
              value={form.contactName}
              onChange={(e) => setForm({ ...form, contactName: e.target.value })}
              placeholder="Coordinator name"
              className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contact Phone</label>
              <input
                value={form.contactPhone}
                onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                placeholder="+250788..."
                className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contact Email</label>
              <input
                type="email"
                value={form.contactEmail}
                onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">RSVP Deadline</label>
            <input
              type="date"
              value={form.rsvpDeadline}
              onChange={(e) => setForm({ ...form, rsvpDeadline: e.target.value })}
              className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Event Venue Capacity</label>
              <input
                type="number"
                min={1}
                value={form.maxCapacity}
                onChange={(e) => setForm({ ...form, maxCapacity: Number(e.target.value) || 100 })}
                className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Default Max Per Invitation</label>
              <input
                type="number"
                min={1}
                max={50}
                value={form.defaultMaxAttendees}
                onChange={(e) => setForm({ ...form, defaultMaxAttendees: Number(e.target.value) || 1 })}
                className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Dress Code</label>
            <input
              value={form.dressCode}
              onChange={(e) => setForm({ ...form, dressCode: e.target.value })}
              placeholder="Formal / Traditional Mushanana"
              className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Privacy</label>
            <select
              value={form.privacy}
              onChange={(e) => setForm({ ...form, privacy: e.target.value })}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 bg-white"
            >
              <option value="invite_only">Invite Only (Personal Token)</option>
              <option value="private">Private</option>
              <option value="public">Public</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Main Artwork / Cover Image &amp; Photo Gallery</label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Cover Photo</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImageUpload} className="hidden" />
              </label>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Add Gallery Photo</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleGalleryUpload} className="hidden" />
              </label>
              {form.mainImageUrl && (
                <span className="text-xs text-emerald-700 truncate max-w-xs">Cover: {form.mainImageUrl}</span>
              )}
            </div>
            {form.galleryUrls.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {form.galleryUrls.map((url, idx) => (
                  <div key={`${url}-${idx}`} className="relative w-20 h-20 rounded-lg overflow-hidden border border-slate-200">
                    <img src={url} alt={`Gallery ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          galleryUrls: prev.galleryUrls.filter((_, i) => i !== idx),
                        }))
                      }
                      className="absolute top-1 right-1 bg-slate-900/75 text-white rounded p-0.5"
                      aria-label="Remove gallery photo"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* §9 Invitation Sections & RSVP Rules */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[#172554]">Invitation Experience &amp; RSVP Settings</h2>
            <p className="text-xs text-slate-500">Control which sections guests see on their personalized invitation link and how RSVPs &amp; QR passes behave.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {toggleItems.map((item) => (
              <label
                key={item.key}
                className="flex items-start gap-2.5 p-3 rounded-xl border border-[#E5E7EB] hover:bg-[#FAF8F2] cursor-pointer transition-colors"
              >
                <input
                  type="checkbox"
                  checked={Boolean(form[item.key])}
                  onChange={(e) => setForm({ ...form, [item.key]: e.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  <span className="block font-semibold text-[#172554]">{item.label}</span>
                  <span className="block text-[11px] text-slate-500 mt-0.5">{item.help}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        {/* Optional Contributions */}
        <div className="pt-4 border-t border-slate-100 space-y-3 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-[#172554]">
            <input
              type="checkbox"
              checked={form.contributionsEnabled}
              onChange={(e) => setForm({ ...form, contributionsEnabled: e.target.checked })}
            />
            <span>Enable Optional Event Contributions (RWF)</span>
          </label>

          {form.contributionsEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Contribution Target (RWF)</label>
                <input
                  type="number"
                  min={0}
                  value={form.contributionTargetRwf}
                  onChange={(e) => setForm({ ...form, contributionTargetRwf: Number(e.target.value) || 0 })}
                  className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Contribution Instructions</label>
                <input
                  value={form.contributionInstructions}
                  onChange={(e) => setForm({ ...form, contributionInstructions: e.target.value })}
                  placeholder="Optional gift instructions or MoMo code"
                  className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-slate-200"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => navigate('/dashboard/events')}
            className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
          >
            Cancel
          </button>
          {isEdit && (
            <button
              type="button"
              disabled={saving}
              onClick={(e) => handleSubmit(e, true)}
              className="px-4 py-2.5 rounded-lg border border-[#D4AF37]/60 bg-[#FAF8F2] text-xs font-semibold text-[#172554] hover:bg-[#F1EDE3] disabled:opacity-60"
            >
              Save as Draft
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-lg bg-[#172554] text-white text-xs font-semibold hover:bg-slate-900 disabled:opacity-60"
          >
            {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Event & Open Designer'}
          </button>
        </div>
      </form>

      {/* Multi-Session Programme (available during creation and editing) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[#172554]">Event Programme &amp; Sessions</h2>
          <p className="text-xs text-slate-500">
            Add multiple ceremony sessions, workshops, or reception activities shown on the guest invitation.
          </p>
        </div>
        {schedules.length > 0 && (
          <div className="divide-y divide-slate-100">
            {schedules.map((s) => (
              <div key={s.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                {editingScheduleId === String(s.id) ? (
                  <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <input
                      aria-label="Session title"
                      value={editingSchedule.title}
                      onChange={(e) => setEditingSchedule({ ...editingSchedule, title: e.target.value })}
                      className="col-span-2 sm:col-span-1 px-2 py-1.5 text-xs rounded-lg border border-slate-200"
                    />
                    <input
                      type="time"
                      aria-label="Session start time"
                      value={editingSchedule.startTime}
                      onChange={(e) => setEditingSchedule({ ...editingSchedule, startTime: e.target.value })}
                      className="px-2 py-1.5 text-xs rounded-lg border border-slate-200"
                    />
                    <input
                      type="time"
                      aria-label="Session end time"
                      value={editingSchedule.endTime}
                      onChange={(e) => setEditingSchedule({ ...editingSchedule, endTime: e.target.value })}
                      className="px-2 py-1.5 text-xs rounded-lg border border-slate-200"
                    />
                    <input
                      aria-label="Session location"
                      value={editingSchedule.location}
                      onChange={(e) => setEditingSchedule({ ...editingSchedule, location: e.target.value })}
                      className="px-2 py-1.5 text-xs rounded-lg border border-slate-200"
                    />
                  </div>
                ) : (
                  <div className="min-w-0">
                    <span className="font-medium text-[#172554]">{s.title}</span>
                    <span className="text-xs text-slate-500 ml-2 tabular-nums">
                      {s.start_time} {s.end_time ? `– ${s.end_time}` : ''} {s.location ? `· ${s.location}` : ''}
                    </span>
                  </div>
                )}
                <div className="flex items-center gap-1 shrink-0">
                  {editingScheduleId === String(s.id) ? (
                    <>
                      <button
                        type="button"
                        onClick={saveScheduleEdit}
                        className="px-2 py-1 text-xs font-semibold rounded-lg bg-[#124B3A] text-white"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingScheduleId(null)}
                        className="px-2 py-1 text-xs rounded-lg border border-slate-200"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => beginScheduleEdit(s)}
                      className="text-[#172554] hover:text-[#9A7B2C] p-1"
                      aria-label="Edit schedule session"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removeScheduleItem(s.id)}
                    className="text-red-500 hover:text-red-700 p-1"
                    aria-label="Remove schedule session"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 pt-2">
          <input
            placeholder="Session title (e.g., Church Ceremony)"
            value={newSchedule.title}
            onChange={(e) => setNewSchedule({ ...newSchedule, title: e.target.value })}
            className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-200"
          />
          <input
            type="time"
            value={newSchedule.startTime}
            onChange={(e) => setNewSchedule({ ...newSchedule, startTime: e.target.value })}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200"
          />
          <input
            type="time"
            value={newSchedule.endTime}
            onChange={(e) => setNewSchedule({ ...newSchedule, endTime: e.target.value })}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200"
          />
          <input
            placeholder="Location"
            value={newSchedule.location}
            onChange={(e) => setNewSchedule({ ...newSchedule, location: e.target.value })}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200"
          />
          <button
            type="button"
            onClick={addScheduleItem}
            className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#172554] text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> Add Session
          </button>
        </div>
      </div>
    </div>
  );
}
