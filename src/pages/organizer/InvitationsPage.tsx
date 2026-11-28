import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, ExternalLink, Mail, MessageCircle, QrCode, RefreshCw, Sparkles } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import type { EventItem } from '../../types';

export function InvitationsPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [selectedEventId, setSelectedEventId] = useState('');
  const [qrModal, setQrModal] = useState<{ guestName: string; dataUrl: string; qrToken: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: eventsData } = useQuery({
    queryKey: ['events-list', 'all'],
    queryFn: () => apiRequest<{ events: EventItem[] }>('/api/events?status=all'),
  });
  const events = eventsData?.events || [];

  useEffect(() => {
    if (!selectedEventId && events.length > 0) setSelectedEventId(String(events[0].id));
  }, [events, selectedEventId]);

  const activeEvent = events.find((e) => String(e.id) === selectedEventId);

  const { data: invData, isLoading } = useQuery({
    queryKey: ['event-invitations', selectedEventId],
    queryFn: () => apiRequest<{ invitations: any[] }>(`/api/invitations/event/${selectedEventId}`),
    enabled: Boolean(selectedEventId),
  });
  const invitations = invData?.invitations || [];

  const getPublicUrl = (token: string) => `${window.location.origin}/invitation/${token}`;

  const buildMessage = (inv: any) => {
    const link = getPublicUrl(inv.public_token);
    return `Hello ${inv.first_name} ${inv.last_name},\n\nYou are warmly invited to ${activeEvent?.title || 'our celebration'}.\n\nDate: ${activeEvent?.event_date || ''}\nTime: ${activeEvent?.start_time || ''}\nVenue: ${activeEvent?.venue_name || ''}\n\nPlease confirm your attendance using your personal invitation link:\n${link}\n\nWe look forward to celebrating with you!\nUBUTUMIRE PLUS`;
  };

  const generateAll = async () => {
    if (!selectedEventId) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ generatedCount: number }>('/api/invitations/generate', {
        method: 'POST',
        body: JSON.stringify({ eventId: Number(selectedEventId) }),
      });
      showToast(`Generated ${res.generatedCount} invitation(s).`, 'success');
      queryClient.invalidateQueries({ queryKey: ['event-invitations', selectedEventId] });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async (inv: any) => {
    await navigator.clipboard.writeText(getPublicUrl(inv.public_token));
    await apiRequest(`/api/invitations/${inv.id}/share-log`, {
      method: 'POST',
      body: JSON.stringify({ channel: 'copy_link' }),
    });
    showToast('Personal invitation link copied.', 'success');
    queryClient.invalidateQueries({ queryKey: ['event-invitations', selectedEventId] });
  };

  const getWhatsAppUrl = (inv: any) => {
    const msg = encodeURIComponent(buildMessage(inv));
    const cleanPhone = (inv.phone || '').replace(/[^\d]/g, '');
    return cleanPhone ? `https://wa.me/${cleanPhone}?text=${msg}` : `https://wa.me/?text=${msg}`;
  };

  const logWhatsAppShare = async (inv: any) => {
    try {
      await apiRequest(`/api/invitations/${inv.id}/share-log`, {
        method: 'POST',
        body: JSON.stringify({ channel: 'whatsapp_link', recipient: inv.phone || '' }),
      });
      queryClient.invalidateQueries({ queryKey: ['event-invitations', selectedEventId] });
    } catch {
      // ignore tracking error on external link click
    }
  };

  const shareEmail = async (inv: any) => {
    const subject = encodeURIComponent(`Invitation: ${activeEvent?.title || 'Event'}`);
    const body = encodeURIComponent(buildMessage(inv));
    await apiRequest(`/api/invitations/${inv.id}/share-log`, {
      method: 'POST',
      body: JSON.stringify({ channel: 'email', recipient: inv.email || '' }),
    });
    queryClient.invalidateQueries({ queryKey: ['event-invitations', selectedEventId] });
    window.location.href = `mailto:${inv.email || ''}?subject=${subject}&body=${body}`;
  };

  const regenerateToken = async (invId: number) => {
    try {
      await apiRequest(`/api/invitations/${invId}/regenerate`, { method: 'POST' });
      showToast('Invitation link & QR regenerated. Previous link invalidated.', 'info');
      queryClient.invalidateQueries({ queryKey: ['event-invitations', selectedEventId] });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const openQr = async (inv: any) => {
    try {
      const res = await apiRequest<{ dataUrl: string; qrToken: string }>(`/api/invitations/${inv.id}/qr`);
      setQrModal({
        guestName: `${inv.first_name} ${inv.last_name}`,
        dataUrl: res.dataUrl,
        qrToken: res.qrToken,
      });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Distribution & QR"
        title="Personalized Invitations"
        subtitle="Share individual guest links via WhatsApp or email and inspect personal QR entry passes."
        actions={
          <>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              aria-label="Select event"
              className="w-full min-h-[44px] max-w-full px-3 py-2 text-[13px] rounded-lg border border-[#E5E7EB] bg-white font-medium text-[#172554] sm:w-auto"
            >
              {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
            </select>
            <Button
              type="button"
              loading={busy}
              disabled={!selectedEventId}
              onClick={generateAll}
              leftIcon={<Sparkles className="w-4 h-4" />}
            >
              Generate Missing Invitations
            </Button>
          </>
        }
      />

      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-[13px]">
          <thead className="bg-[#FAF8F2] border-b border-[#E5E7EB] text-[#6B7280] font-semibold">
            <tr>
              <th className="p-3.5">Guest</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5">RSVP</th>
              <th className="p-3.5">Personal Link</th>
              <th className="p-3.5 text-right">Share &amp; Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {isLoading ? (
              <tr><td colSpan={5} className="p-8 text-center text-[#6B7280]">Loading invitations...</td></tr>
            ) : invitations.length === 0 ? (
              <tr><td colSpan={5} className="p-8 text-center text-[#6B7280]">No invitations generated yet. Add guests first, then click "Generate Missing Invitations".</td></tr>
            ) : (
              invitations.map((inv) => (
                <tr key={inv.id} className="hover:bg-[#FAF8F2]/60">
                  <td className="p-3.5">
                    <div className="font-semibold text-[#172554]">{inv.first_name} {inv.last_name}</div>
                    <div className="text-[12px] text-[#6B7280]">{inv.phone || inv.email || inv.reference_code}</div>
                  </td>
                  <td className="p-3.5 capitalize">
                    <Badge tone={inv.status === 'sent' || inv.status === 'opened' ? 'gold' : 'neutral'}>{inv.status}</Badge>
                  </td>
                  <td className="p-3.5 capitalize">
                    <Badge
                      tone={
                        inv.rsvp_response === 'accepted'
                          ? 'success'
                          : inv.rsvp_response === 'declined'
                            ? 'danger'
                            : inv.rsvp_response === 'maybe'
                              ? 'warning'
                              : 'neutral'
                      }
                    >
                      {inv.rsvp_response || 'Pending'}
                    </Badge>
                  </td>
                  <td className="p-3.5">
                    <a
                      href={`/invitation/${inv.public_token}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#172554] underline font-mono text-[12px]"
                    >
                      /invitation/{inv.public_token.slice(0, 12)}... <ExternalLink className="w-3 h-3" />
                    </a>
                  </td>
                  <td className="p-3.5">
                    <div className="flex items-center justify-end gap-1.5">
                      <a
                        href={getWhatsAppUrl(inv)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => logWhatsAppShare(inv)}
                        title="Share via WhatsApp"
                        className="min-h-[44px] min-w-[44px] rounded-lg border border-emerald-200 text-[#124B3A] hover:bg-emerald-50 inline-flex items-center justify-center"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                      <button type="button" onClick={() => shareEmail(inv)} title="Share via Email" className="min-h-[44px] min-w-[44px] rounded-lg border border-[#E5E7EB] text-[#172554] hover:bg-[#FAF8F2]">
                        <Mail className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => copyLink(inv)} title="Copy Link" className="min-h-[44px] min-w-[44px] rounded-lg border border-[#E5E7EB] text-[#172554] hover:bg-[#FAF8F2]">
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => openQr(inv)} title="View QR Pass" className="min-h-[44px] min-w-[44px] rounded-lg border border-[#E5E7EB] text-[#172554] hover:bg-[#FAF8F2]">
                        <QrCode className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => regenerateToken(inv.id)} title="Regenerate Link" className="min-h-[44px] min-w-[44px] rounded-lg border border-[#E5E7EB] text-[#6B7280] hover:text-[#172554] hover:bg-[#FAF8F2]">
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={Boolean(qrModal)}
        onClose={() => setQrModal(null)}
        title={qrModal?.guestName}
        subtitle="Personal QR Entry Pass"
        size="sm"
      >
        {qrModal && (
          <div className="text-center space-y-4">
            <img src={qrModal.dataUrl} alt="Guest QR Code" className="w-48 h-48 mx-auto border border-[#E5E7EB] rounded-xl p-2 bg-white" />
            <p className="text-[12px] font-mono text-[#6B7280] break-all">{qrModal.qrToken}</p>
            <a
              href={qrModal.dataUrl}
              download={`qr-${qrModal.guestName.toLowerCase().replace(/\s+/g, '-')}.png`}
              className="inline-flex w-full min-h-[42px] items-center justify-center px-4 py-2.5 rounded-lg bg-[#172554] text-white text-[13px] font-semibold hover:bg-[#0F1B3D]"
            >
              Download QR Pass (PNG)
            </a>
          </div>
        )}
      </Modal>
    </div>
  );
}
