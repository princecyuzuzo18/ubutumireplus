import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, ShieldCheck, UsersRound } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { Button } from '../../components/ui/Button';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';

export function TeamInvitePage() {
  const { token = '' } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [invitation, setInvitation] = useState<any>(null);
  const [error, setError] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<any>(`/api/public/team-invites/${encodeURIComponent(token)}`)
      .then((res) => active && setInvitation(res.invitation))
      .catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [token]);

  const accept = async () => {
    setBusy(true);
    try {
      await apiRequest(`/api/public/team-invites/${encodeURIComponent(token)}/accept`, { method: 'POST', body: '{}' });
      setAccepted(true);
      showToast('Invitation accepted. Your event permissions are active.', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-cream flex flex-col">
      <header className="bg-brand-navy py-4">
        <div className="max-w-5xl mx-auto px-4"><BrandLogo variant="light" /></div>
      </header>
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-lg bg-white rounded-xl border border-brand-line p-6 sm:p-8 space-y-5">
          {error ? (
            <div>
              <h1 className="type-page text-brand-navy">Invitation unavailable</h1>
              <p className="mt-2 text-[14px] text-brand-muted">{error}</p>
            </div>
          ) : !invitation ? (
            <LoadingState message="Loading invitation..." />
          ) : accepted ? (
            <div className="text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-brand-gold-deep mx-auto" />
              <h1 className="type-page text-brand-navy">You joined the team</h1>
              <p className="text-[14px] text-brand-muted">Your role-specific permissions are now active for this event.</p>
              <Link to="/dashboard/planner" className="inline-flex items-center justify-center min-h-[42px] px-5 rounded-lg bg-brand-navy text-white text-[14px] font-semibold">
                Open planning workspace
              </Link>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 text-brand-gold-deep">
                <UsersRound className="w-5 h-5" />
                <span className="text-[12px] font-semibold uppercase tracking-widest">Event team invitation</span>
              </div>
              <h1 className="type-page text-brand-navy">{invitation.eventTitle}</h1>
              <p className="text-[14px] text-brand-muted">
                {invitation.organizationName} invited you to serve as <strong className="text-brand-navy">{invitation.roleLabel}</strong>.
              </p>
              <div className="rounded-lg border border-brand-line bg-brand-ivory p-4">
                <div className="text-[12px] font-semibold text-brand-navy flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-brand-gold-deep" /> What you can access
                </div>
                <p className="mt-2 text-[12px] text-brand-muted">{invitation.permissions.join(' · ') || 'View-only access'}</p>
              </div>
              {user ? (
                <Button variant="gold" className="w-full" loading={busy} onClick={accept}>Accept invitation</Button>
              ) : (
                <div className="space-y-2">
                  <p className="text-[13px] text-brand-muted">Sign in with the email that received this invitation, then return to this link.</p>
                  <Link to="/login" className="inline-flex items-center justify-center min-h-[42px] px-5 rounded-lg bg-brand-navy text-white text-[14px] font-semibold w-full">Sign in to continue</Link>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
