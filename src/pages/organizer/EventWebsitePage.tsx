import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, ExternalLink, Globe2, Megaphone, Plus, Trash2, Upload } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';

const SECTIONS = [
  ['hero', 'Hero & countdown'],
  ['hosts', 'Host information'],
  ['story', 'Event description'],
  ['venue', 'Venue & directions'],
  ['programme', 'Event programme'],
  ['gallery', 'Photo gallery'],
  ['dressCode', 'Dress code'],
  ['rsvp', 'RSVP form'],
  ['contact', 'Contact information'],
  ['announcements', 'Important announcements'],
  ['gifts', 'Gift registry'],
  ['tickets', 'Digital tickets'],
] as const;

type ProgrammeItem = { title: string; startTime: string; endTime: string; description: string; location: string };

const emptyForm = {
  customTitle: '',
  coverImageUrl: '',
  hostInfo: '',
  description: '',
  venueName: '',
  directionsText: '',
  directionsUrl: '',
  programme: [] as ProgrammeItem[],
  dressCode: '',
  contactName: '',
  contactPhone: '',
  contactEmail: '',
  sections: Object.fromEntries(SECTIONS.map(([key]) => [key, true])) as Record<string, boolean>,
  theme: { primary: '#172554', accent: '#D4AF37', background: '#FAF5E9' },
};

export function EventWebsitePage() {
  const { id } = useParams();
  const eventId = Number(id);
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(emptyForm);
  const [announcement, setAnnouncement] = useState({ title: '', body: '', isPinned: false });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['event-website', eventId],
    queryFn: () => apiRequest<any>(`/api/events/${eventId}/website`),
    enabled: Number.isFinite(eventId),
  });

  useEffect(() => {
    if (!data) return;
    setForm({
      ...emptyForm,
      customTitle: data.website?.custom_title || data.defaults?.customTitle || '',
      coverImageUrl: data.website?.cover_image_url || data.defaults?.coverImageUrl || '',
      hostInfo: data.website?.host_info || data.defaults?.hostInfo || '',
      description: data.website?.description || data.defaults?.description || '',
      venueName: data.website?.venue_name || data.defaults?.venueName || '',
      directionsText: data.website?.directions_text || data.defaults?.directionsText || '',
      directionsUrl: data.website?.directions_url || data.defaults?.directionsUrl || '',
      programme: data.website?.programme || [],
      dressCode: data.website?.dress_code || data.defaults?.dressCode || '',
      contactName: data.website?.contact_name || data.defaults?.contactName || '',
      contactPhone: data.website?.contact_phone || data.defaults?.contactPhone || '',
      contactEmail: data.website?.contact_email || data.defaults?.contactEmail || '',
      sections: data.website?.sections || emptyForm.sections,
      theme: data.website?.theme || emptyForm.theme,
    });
  }, [data]);

  const website = data?.website;
  const publicUrl = website?.slug ? `${window.location.origin}/event/${website.slug}` : '';

  const update = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }));

  const save = async () => {
    setSaving(true);
    try {
      await apiRequest(`/api/events/${eventId}/website`, { method: 'PUT', body: JSON.stringify(form) });
      showToast('Event website saved.', 'success');
      queryClient.invalidateQueries({ queryKey: ['event-website', eventId] });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async () => {
    try {
      const res = await apiRequest<{ website: any }>(`/api/events/${eventId}/website/publish`, {
        method: 'POST',
        body: JSON.stringify({ published: !website?.isPublished }),
      });
      showToast(res.website.isPublished ? 'Website published.' : 'Website unpublished.', 'success');
      queryClient.invalidateQueries({ queryKey: ['event-website', eventId] });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const uploadCover = async (file: File) => {
    setUploading(true);
    try {
      const body = new FormData();
      body.append('file', file);
      const res = await apiRequest<{ media: { url: string } }>('/api/media/upload', { method: 'POST', body });
      update({ coverImageUrl: res.media.url });
      showToast('Cover photograph uploaded.', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const addAnnouncement = async () => {
    try {
      await apiRequest(`/api/events/${eventId}/website/announcements`, {
        method: 'POST',
        body: JSON.stringify(announcement),
      });
      setAnnouncement({ title: '', body: '', isPinned: false });
      showToast('Announcement published.', 'success');
      queryClient.invalidateQueries({ queryKey: ['event-website', eventId] });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const removeAnnouncement = async (announcementId: number) => {
    try {
      await apiRequest(`/api/events/${eventId}/website/announcements/${announcementId}`, { method: 'DELETE' });
      queryClient.invalidateQueries({ queryKey: ['event-website', eventId] });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const copyUrl = async () => {
    if (!publicUrl) return;
    await navigator.clipboard.writeText(publicUrl);
    showToast('Public link copied.', 'success');
  };

  if (isLoading) return <LoadingState message="Loading event website..." />;
  if (!data?.event) return <div className="text-sm text-brand-muted">Event not found.</div>;

  return (
    <div className="space-y-6 max-w-6xl">
      <PageHeader
        eyebrow="Event Mini-Website"
        title={form.customTitle || 'Create your event website'}
        subtitle="Build a dedicated public page with only the sections you choose. Save your work, then publish when the event is public."
        actions={
          <>
            {publicUrl && (
              <Button variant="secondary" size="sm" leftIcon={<Copy className="w-4 h-4" />} onClick={copyUrl}>
                Copy link
              </Button>
            )}
            {publicUrl && (
              <Link
                to={`/event/${website.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-lg border border-brand-line text-[13px] font-medium hover:bg-brand-ivory"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Preview
              </Link>
            )}
            <Button variant="gold" size="sm" onClick={togglePublish}>
              {website?.isPublished ? 'Unpublish' : 'Publish website'}
            </Button>
            <Button size="sm" loading={saving} onClick={save}>
              Save changes
            </Button>
          </>
        }
      />

      <div className="bg-white rounded-xl border border-brand-line p-4 sm:p-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Globe2 className="w-4 h-4 text-brand-gold-deep" />
            <span className="text-[13px] font-semibold text-brand-navy">Public URL</span>
            {website?.isPublished ? <Badge tone="success">Live</Badge> : <Badge tone="warning">Draft</Badge>}
          </div>
          <p className="mt-1 text-[13px] text-brand-muted break-all">{publicUrl || 'Save your website to generate a unique link.'}</p>
        </div>
        <p className="text-[12px] text-brand-muted max-w-sm">
          {data.event.status !== 'published' || data.event.privacy === 'invite_only'
            ? 'Publish the event and set privacy to Public before the website can go live.'
            : 'Your event is ready for a public website.'}
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 space-y-5">
          <section className="bg-white rounded-xl border border-brand-line p-5 sm:p-6 space-y-4">
            <h2 className="type-card text-brand-navy">Page content</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Custom event title" value={form.customTitle} onChange={(e) => update({ customTitle: e.target.value })} />
              <Input label="Host information" value={form.hostInfo} onChange={(e) => update({ hostInfo: e.target.value })} />
            </div>
            <div>
              <label className="block text-[14px] font-medium text-brand-text mb-1.5">Event cover photograph</label>
              <div className="flex flex-col sm:flex-row gap-3 items-start">
                {form.coverImageUrl && (
                  <img src={form.coverImageUrl} alt="Event cover" className="w-full sm:w-40 h-28 object-cover rounded-lg border border-brand-line" />
                )}
                <div className="space-y-2 flex-1 w-full">
                  <Input value={form.coverImageUrl} onChange={(e) => update({ coverImageUrl: e.target.value })} placeholder="/uploads/cover.jpg" />
                  <label className="inline-flex items-center gap-2 min-h-[38px] px-3 rounded-lg border border-brand-line text-[13px] font-medium cursor-pointer hover:bg-brand-ivory">
                    <Upload className="w-3.5 h-3.5" /> {uploading ? 'Uploading...' : 'Upload JPG, PNG or WebP (max 5 MB)'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && uploadCover(e.target.files[0])}
                    />
                  </label>
                </div>
              </div>
            </div>
            <div>
              <label className="block text-[14px] font-medium text-brand-text mb-1.5">Event description</label>
              <textarea
                value={form.description}
                onChange={(e) => update({ description: e.target.value })}
                rows={4}
                className="w-full px-3.5 py-2 text-[15px] rounded-lg border border-brand-line focus:outline-none focus:border-brand-navy"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Venue" value={form.venueName} onChange={(e) => update({ venueName: e.target.value })} />
              <Input label="Dress code" value={form.dressCode} onChange={(e) => update({ dressCode: e.target.value })} />
              <Input label="Directions text" value={form.directionsText} onChange={(e) => update({ directionsText: e.target.value })} />
              <Input label="Map link" value={form.directionsUrl} onChange={(e) => update({ directionsUrl: e.target.value })} />
              <Input label="Contact name" value={form.contactName} onChange={(e) => update({ contactName: e.target.value })} />
              <Input label="Contact phone" value={form.contactPhone} onChange={(e) => update({ contactPhone: e.target.value })} />
              <Input label="Contact email" type="email" value={form.contactEmail} onChange={(e) => update({ contactEmail: e.target.value })} />
            </div>
          </section>

          <section className="bg-white rounded-xl border border-brand-line p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="type-card text-brand-navy">Event programme</h2>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => update({ programme: [...form.programme, { title: '', startTime: '', endTime: '', description: '', location: '' }] })}
              >
                Add session
              </Button>
            </div>
            {form.programme.length === 0 && <p className="text-[13px] text-brand-muted">No programme sessions yet.</p>}
            {form.programme.map((item, index) => (
              <div key={index} className="rounded-lg border border-brand-line bg-brand-ivory/50 p-3 grid grid-cols-1 sm:grid-cols-4 gap-2 items-start">
                <Input
                  value={item.title}
                  placeholder="Session title"
                  onChange={(e) => {
                    const next = [...form.programme];
                    next[index] = { ...item, title: e.target.value };
                    update({ programme: next });
                  }}
                />
                <Input
                  value={item.startTime}
                  placeholder="Start"
                  onChange={(e) => {
                    const next = [...form.programme];
                    next[index] = { ...item, startTime: e.target.value };
                    update({ programme: next });
                  }}
                />
                <Input
                  value={item.endTime}
                  placeholder="End"
                  onChange={(e) => {
                    const next = [...form.programme];
                    next[index] = { ...item, endTime: e.target.value };
                    update({ programme: next });
                  }}
                />
                <Input
                  value={item.location}
                  placeholder="Location"
                  onChange={(e) => {
                    const next = [...form.programme];
                    next[index] = { ...item, location: e.target.value };
                    update({ programme: next });
                  }}
                />
                <Input
                  className="sm:col-span-3"
                  value={item.description}
                  placeholder="Short description"
                  onChange={(e) => {
                    const next = [...form.programme];
                    next[index] = { ...item, description: e.target.value };
                    update({ programme: next });
                  }}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  onClick={() => update({ programme: form.programme.filter((_, i) => i !== index) })}
                >
                  Remove
                </Button>
              </div>
            ))}
          </section>

          <section className="bg-white rounded-xl border border-brand-line p-5 sm:p-6 space-y-3">
            <h2 className="type-card text-brand-navy flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-brand-gold-deep" /> Important announcements
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Title" value={announcement.title} onChange={(e) => setAnnouncement({ ...announcement, title: e.target.value })} />
              <Input label="Message" value={announcement.body} onChange={(e) => setAnnouncement({ ...announcement, body: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-[13px] text-brand-text">
              <input type="checkbox" checked={announcement.isPinned} onChange={(e) => setAnnouncement({ ...announcement, isPinned: e.target.checked })} />
              Pin to top
            </label>
            <Button size="sm" variant="secondary" onClick={addAnnouncement}>Publish announcement</Button>
            <div className="divide-y divide-brand-line">
              {(data.announcements || []).map((a: any) => (
                <div key={a.id} className="py-2 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[13px] font-semibold text-brand-navy">{a.title}</div>
                    <div className="text-[12px] text-brand-muted">{a.body}</div>
                  </div>
                  <button type="button" onClick={() => removeAnnouncement(a.id)} className="text-brand-muted hover:text-red-600" aria-label="Delete announcement">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-5">
          <section className="bg-white rounded-xl border border-brand-line p-5 space-y-3">
            <h2 className="type-card text-brand-navy">Visible sections</h2>
            <p className="text-[12px] text-brand-muted">Guests only see the sections you enable here.</p>
            <div className="space-y-2">
              {SECTIONS.map(([key, label]) => (
                <label key={key} className="flex items-center justify-between gap-3 text-[13px] text-brand-text cursor-pointer">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(form.sections[key])}
                    onChange={(e) => update({ sections: { ...form.sections, [key]: e.target.checked } })}
                    className="w-4 h-4 accent-[#D4AF37]"
                  />
                </label>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-xl border border-brand-line p-5 space-y-3">
            <h2 className="type-card text-brand-navy">Theme</h2>
            {(['primary', 'accent', 'background'] as const).map((key) => (
              <label key={key} className="flex items-center justify-between gap-3 text-[13px] capitalize">
                {key}
                <input
                  type="color"
                  value={form.theme[key] || '#172554'}
                  onChange={(e) => update({ theme: { ...form.theme, [key]: e.target.value } })}
                  className="w-12 h-8 rounded border border-brand-line cursor-pointer"
                />
              </label>
            ))}
          </section>

          <section className="bg-white rounded-xl border border-brand-line p-5 space-y-2">
            <h2 className="type-card text-brand-navy">Website RSVPs</h2>
            <p className="text-[12px] text-brand-muted">Separate from private invitation RSVPs.</p>
            {(data.rsvps || []).length === 0 ? (
              <p className="text-[13px] text-brand-muted">No website RSVPs yet.</p>
            ) : (
              <div className="divide-y divide-brand-line">
                {data.rsvps.map((r: any) => (
                  <div key={r.id} className="py-2 text-[12px]">
                    <div className="font-semibold text-brand-navy">{r.guest_name}</div>
                    <div className="text-brand-muted">{r.attendee_count} attendee(s) · {r.created_at}</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="rounded-xl border border-brand-hairline bg-brand-cream p-4 text-[12px] text-brand-muted">
            <Check className="w-4 h-4 text-brand-gold-deep mb-1" />
            Rwandan heritage accents are intentionally subtle: navy, champagne gold, cream and clean geometry.
          </div>
        </div>
      </div>
    </div>
  );
}
