import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Check, ImagePlus, Trash2, X } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useToast } from '../../contexts/ToastContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiRequest } from '../../services/api';

export function GalleryPage() {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const eventId = Number(params.get('eventId') || 0);
  const [album, setAlbum] = useState({ name: '', description: '', visibility: 'public', guestContributionsEnabled: false, coverImageUrl: '' });
  const [photoUrls, setPhotoUrls] = useState<Record<number, { imageUrl: string; caption: string }>>({});

  const eventsQuery = useQuery({
    queryKey: ['events-list', 'all'],
    queryFn: () => apiRequest<{ events: any[] }>('/api/events?status=all'),
  });
  const events = eventsQuery.data?.events || [];
  const selectedEventId = eventId || events[0]?.id || 0;

  const galleryQuery = useQuery({
    queryKey: ['gallery-admin', selectedEventId],
    queryFn: () => apiRequest<any>(`/api/events/${selectedEventId}/gallery/admin`),
    enabled: selectedEventId > 0,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['gallery-admin', selectedEventId] });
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

  const createAlbum = async (event: React.FormEvent) => {
    event.preventDefault();
    await run(
      () => apiRequest(`/api/events/${selectedEventId}/gallery/albums`, { method: 'POST', body: JSON.stringify(album) }),
      'Album created.',
    );
    setAlbum({ name: '', description: '', visibility: 'public', guestContributionsEnabled: false, coverImageUrl: '' });
  };

  const addPhotoUrl = async (albumId: number) => {
    const entry = photoUrls[albumId] || { imageUrl: '', caption: '' };
    if (!entry.imageUrl) {
      showToast('Enter an image URL first.', 'error');
      return;
    }
    await run(
      () => apiRequest(`/api/gallery/albums/${albumId}/photos`, { method: 'POST', body: JSON.stringify(entry) }),
      'Photo added and approved.',
    );
    setPhotoUrls((current) => ({ ...current, [albumId]: { imageUrl: '', caption: '' } }));
  };

  const uploadPhoto = async (albumId: number, file: File | undefined) => {
    if (!file) return;
    const form = new FormData();
    form.set('file', file);
    form.set('caption', file.name);
    await run(
      () => apiRequest(`/api/gallery/albums/${albumId}/photos/upload`, { method: 'POST', body: form }),
      'Photo uploaded and approved.',
    );
  };

  const setStatus = async (photoId: number, status: 'approved' | 'rejected') => {
    await run(
      () => apiRequest(`/api/gallery/photos/${photoId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
      `Photo ${status}.`,
    );
  };

  const removePhoto = async (photoId: number) => {
    await run(() => apiRequest(`/api/gallery/photos/${photoId}`, { method: 'DELETE' }), 'Photo removed.');
  };

  const albums = galleryQuery.data?.albums || [];
  const photos = galleryQuery.data?.photos || [];
  const pending = photos.filter((photo: any) => photo.status === 'pending');

  return (
    <div className="max-w-5xl space-y-5">
      <PageHeader
        eyebrow={t.advanced.gallery}
        title="Live Gallery"
        subtitle="Publish approved photos, review guest contributions and control album visibility."
        actions={
          events.length > 0 ? (
            <select
              value={selectedEventId}
              onChange={(e) => {
                setParams({ eventId: e.target.value });
                queryClient.invalidateQueries({ queryKey: ['gallery-admin', selectedEventId] });
              }}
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
        <EmptyState icon={<ImagePlus className="w-6 h-6 text-brand-gold-deep" />} title="Create an event first" description="Albums are attached to an event." />
      ) : (
        <>
          <form onSubmit={createAlbum} className="bg-white rounded-xl border border-brand-line p-5 space-y-4">
            <h2 className="type-card text-brand-navy">New album</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[12px] font-medium text-brand-muted">Album name</span>
                <input
                  required
                  minLength={2}
                  value={album.name}
                  onChange={(e) => setAlbum({ ...album, name: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[12px] font-medium text-brand-muted">Visibility</span>
                <select
                  value={album.visibility}
                  onChange={(e) => setAlbum({ ...album, visibility: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line bg-white text-[13px]"
                >
                  <option value="public">Public</option>
                  <option value="guests">Invited guests</option>
                  <option value="private">Private</option>
                </select>
              </label>
            </div>
            <input
              value={album.description}
              onChange={(e) => setAlbum({ ...album, description: e.target.value })}
              placeholder="Short description (optional)"
              className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
            />
            <input
              value={album.coverImageUrl}
              onChange={(e) => setAlbum({ ...album, coverImageUrl: e.target.value })}
              placeholder="Cover image URL (optional)"
              className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
            />
            <label className="flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={album.guestContributionsEnabled}
                onChange={(e) => setAlbum({ ...album, guestContributionsEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#D4AF37]"
              />
              Allow guests to contribute photos (require organizer approval)
            </label>
            <Button type="submit" variant="gold" size="sm" leftIcon={<PlusIcon />}>
              Create album
            </Button>
          </form>

          {pending.length > 0 && (
            <section className="bg-white rounded-xl border border-brand-line p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="type-card text-brand-navy">Awaiting approval ({pending.length})</h2>
                <Badge tone="warning">Guest contributions</Badge>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {pending.map((photo: any) => (
                  <div key={photo.id} className="border border-brand-line rounded-lg p-3 space-y-2">
                    <img src={photo.image_url} alt={photo.caption || ''} className="w-full h-28 object-cover rounded" />
                    <p className="text-[12px] text-brand-muted">
                      {photo.contributor_name ? `From ${photo.contributor_name}` : photo.album_name}
                      {photo.caption ? ` · ${photo.caption}` : ''}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="gold" size="sm" leftIcon={<Check className="w-3.5 h-3.5" />} onClick={() => setStatus(photo.id, 'approved')}>
                        Approve
                      </Button>
                      <Button variant="secondary" size="sm" leftIcon={<X className="w-3.5 h-3.5" />} onClick={() => setStatus(photo.id, 'rejected')}>
                        Reject
                      </Button>
                      <Button variant="ghost" size="sm" leftIcon={<Trash2 className="w-3.5 h-3.5" />} onClick={() => removePhoto(photo.id)}>
                        Delete
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {albums.length === 0 ? (
            <EmptyState icon={<ImagePlus className="w-6 h-6 text-brand-gold-deep" />} title="No albums yet" description="Create an album to start sharing approved photos." />
          ) : (
            <div className="space-y-3">
              {albums.map((item: any) => (
                <section key={item.id} className="bg-white rounded-xl border border-brand-line p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-[15px] font-semibold text-brand-navy">{item.name}</h3>
                      <p className="text-[12px] text-brand-muted mt-1">
                        {item.photo_count || 0} photos · {item.pending_count || 0} awaiting approval
                      </p>
                    </div>
                    <Badge tone={item.visibility === 'public' ? 'success' : item.visibility === 'private' ? 'danger' : 'gold'}>
                      {item.visibility}
                    </Badge>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <p className="text-[12px] font-medium text-brand-muted">Add photo by URL</p>
                      <input
                        value={photoUrls[item.id]?.imageUrl || ''}
                        onChange={(e) => setPhotoUrls((current) => ({ ...current, [item.id]: { imageUrl: e.target.value, caption: current[item.id]?.caption || '' } }))}
                        placeholder="/uploads/photo.jpg or https://..."
                        className="w-full min-h-[38px] px-3 rounded-lg border border-brand-line text-[13px]"
                      />
                      <input
                        value={photoUrls[item.id]?.caption || ''}
                        onChange={(e) => setPhotoUrls((current) => ({ ...current, [item.id]: { imageUrl: current[item.id]?.imageUrl || '', caption: e.target.value } }))}
                        placeholder="Caption"
                        className="w-full min-h-[38px] px-3 rounded-lg border border-brand-line text-[13px]"
                      />
                      <Button variant="secondary" size="sm" onClick={() => addPhotoUrl(item.id)}>Add photo</Button>
                    </div>
                    <div className="space-y-2">
                      <p className="text-[12px] font-medium text-brand-muted">Or upload an image</p>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => uploadPhoto(item.id, e.target.files?.[0])}
                        className="w-full text-[12px] file:mr-3 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-brand-navy file:text-white file:cursor-pointer"
                      />
                      <p className="text-[11px] text-brand-muted">JPG, PNG or WebP, up to 5 MB. Uploads are approved immediately.</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      defaultValue={item.visibility}
                      onChange={(e) => run(
                        () => apiRequest(`/api/gallery/albums/${item.id}`, { method: 'PATCH', body: JSON.stringify({ visibility: e.target.value }) }),
                        'Album visibility updated.',
                      )}
                      className="min-h-[38px] px-3 rounded-lg border border-brand-line text-[13px]"
                      aria-label={`Visibility for ${item.name}`}
                    >
                      <option value="public">Public</option>
                      <option value="guests">Invited guests</option>
                      <option value="private">Private</option>
                    </select>
                    <label className="flex items-center gap-2 text-[12px]">
                      <input
                        type="checkbox"
                        defaultChecked={item.guest_contributions_enabled}
                        onChange={(e) => run(
                          () => apiRequest(`/api/gallery/albums/${item.id}`, { method: 'PATCH', body: JSON.stringify({ guestContributionsEnabled: e.target.checked }) }),
                          'Guest contributions updated.',
                        )}
                        className="w-4 h-4 accent-[#D4AF37]"
                      />
                      Guest contributions
                    </label>
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function PlusIcon() {
  return <ImagePlus className="w-3.5 h-3.5" />;
}
