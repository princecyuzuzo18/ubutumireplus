import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Card } from '../../components/ui/Card';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import type { SubscriptionPlan } from '../../types';

export function AboutPage() {
  const { t } = useLanguage();
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 space-y-8">
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-wider text-brand-gold-deep">
          About UBUTUMIRE PLUS
        </p>
        <h1 className="mt-2 type-section text-brand-navy">
          Celebrating Rwanda’s Traditions with Modern Precision
        </h1>
        <p className="mt-4 text-[16px] text-brand-muted leading-relaxed">
          {t.brand.mission} Born in Kigali, UBUTUMIRE PLUS bridges cultural elegance—from Gusaba no Gukwa ceremonies to contemporary weddings, graduations, and continental conferences—with reliable guest management, RSVP tracking, and QR entry verification.
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <h2 className="type-card text-brand-navy">Our Mission</h2>
          <p className="mt-2 text-[14px] text-brand-muted leading-relaxed">
            Eliminate lost paper cards, last-minute headcount guesswork, and manual gate lists by giving every organizer a dignified, bilingual digital workflow.
          </p>
        </Card>
        <Card>
          <h2 className="type-card text-brand-navy">Built to Scale Across Africa</h2>
          <p className="mt-2 text-[14px] text-brand-muted leading-relaxed">
            Defaulting to Rwandan Francs (RWF), English, and Kinyarwanda while supporting multi-currency operations and modular regional mobile money adapters.
          </p>
        </Card>
      </div>
    </div>
  );
}

export function HowItWorksPage() {
  const { t } = useLanguage();
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-14">
      <p className="text-[12px] font-semibold uppercase tracking-wider text-brand-gold-deep">Workflow</p>
      <h1 className="mt-2 type-section text-brand-navy">{t.howItWorks.title}</h1>
      <p className="mt-3 text-[16px] text-brand-muted">{t.howItWorks.subtitle}</p>
      <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
        {t.howItWorks.steps.map((s) => (
          <Card key={s.title} className="border-t-2 border-t-brand-gold">
            <h2 className="type-card text-brand-navy">{s.title}</h2>
            <p className="mt-2 text-[14px] text-brand-muted leading-relaxed">{s.desc}</p>
          </Card>
        ))}
      </div>
      <div className="mt-10">
        <Link
          to="/register"
          className="inline-flex items-center min-h-[46px] px-6 py-3 rounded-xl bg-brand-navy text-white text-[15px] font-semibold hover:bg-brand-navy-deep"
        >
          Start Your First Event
        </Link>
      </div>
    </div>
  );
}

export { CategoriesPage } from './CategoriesPage';

export function PricingPage() {
  const { lang } = useLanguage();
  const [currency, setCurrency] = useState<'RWF' | 'USD'>('RWF');
  const { data } = useQuery({
    queryKey: ['public-bootstrap'],
    queryFn: () => apiRequest<{ plans: SubscriptionPlan[] }>('/api/public/bootstrap'),
  });
  const plans = data?.plans || [];

  const formatPrice = (rwf: number) => {
    if (rwf === 0) return 'Free';
    if (currency === 'RWF') return `${rwf.toLocaleString()} RWF`;
    return `$${Math.max(1, Math.round(rwf / 1350))} USD`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-wider text-brand-gold-deep">
            Subscription Plans
          </p>
          <h1 className="mt-2 type-section text-brand-navy">Simple, Scalable Pricing</h1>
        </div>
        <div className="inline-flex rounded-lg border border-brand-hairline bg-white p-1 text-xs">
          <button
            type="button"
            onClick={() => setCurrency('RWF')}
            className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
              currency === 'RWF' ? 'bg-brand-navy text-white' : 'text-brand-muted'
            }`}
          >
            RWF
          </button>
          <button
            type="button"
            onClick={() => setCurrency('USD')}
            className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
              currency === 'USD' ? 'bg-brand-navy text-white' : 'text-brand-muted'
            }`}
          >
            USD (Approx)
          </button>
        </div>
      </div>

      <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {plans.map((plan) => (
          <div
            key={plan.id}
            className={`rounded-xl border p-6 flex flex-col justify-between bg-white ${
              plan.code === 'PROFESSIONAL' ? 'border-brand-gold ring-1 ring-brand-gold/40' : 'border-brand-hairline'
            }`}
          >
            <div>
              <h2 className="type-card text-brand-navy">
                {lang === 'rw' ? plan.name_rw : plan.name_en}
              </h2>
              <p className="mt-1 text-[13px] text-brand-muted">
                {lang === 'rw' ? plan.description_rw : plan.description_en}
              </p>
              <div className="mt-5 font-mono text-2xl font-bold text-brand-navy tabular-nums">
                {formatPrice(plan.price_rwf)}
              </div>
              <div className="mt-4 pt-4 border-t border-brand-hairline text-[13px] text-brand-muted space-y-1.5 tabular-nums">
                <div>
                  Events: <strong className="text-brand-navy">{plan.event_limit}</strong>
                </div>
                <div>
                  Invitations: <strong className="text-brand-navy">{plan.invitation_limit.toLocaleString()}</strong>
                </div>
                <div>
                  Team Members: <strong className="text-brand-navy">{plan.team_member_limit}</strong>
                </div>
              </div>
              <ul className="mt-4 space-y-2 text-[13px] text-brand-text">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#124B3A] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Link
              to="/register"
              className="mt-6 min-h-[42px] inline-flex items-center justify-center py-2 px-4 rounded-lg bg-brand-navy text-white text-[14px] font-semibold hover:bg-brand-navy-deep"
            >
              Get Started
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ContactPage() {
  const { showToast } = useToast();
  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: '', message: '' });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/public/contact', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      showToast(res.message, 'success');
      setForm({ name: '', email: '', phone: '', subject: '', message: '' });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
      <p className="text-[12px] font-semibold uppercase tracking-wider text-brand-gold-deep">
        Support &amp; Partnerships
      </p>
      <h1 className="mt-2 type-section text-brand-navy">Contact UBUTUMIRE PLUS</h1>
      <p className="mt-2 text-[15px] text-brand-muted">
        Questions about enterprise summits, weddings, or custom integrations in Kigali and beyond? Write to us.
      </p>

      <Card className="mt-8">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Full Name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <Input
              label="Email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="+250 78..."
            />
            <Input
              label="Subject"
              required
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-[14px] font-medium text-brand-text mb-1.5">
              Message <span className="text-red-600">*</span>
            </label>
            <textarea
              required
              rows={4}
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              className="w-full px-3.5 py-2.5 text-[15px] rounded-lg border border-brand-hairline bg-white focus:outline-none focus:border-brand-navy"
            />
          </div>
          <Button type="submit" loading={submitting}>
            Send Message
          </Button>
        </form>
      </Card>
    </div>
  );
}

export function FaqPage() {
  const items = [
    {
      q: 'How do I share invitations via WhatsApp?',
      a: 'After generating invitations, click the WhatsApp button beside any guest to launch a personalized invitation message with their unique RSVP link.',
    },
    {
      q: 'Can guests bring extra people beyond their allowance?',
      a: 'No. The RSVP form enforces each guest’s exact allowance set by the organizer.',
    },
    {
      q: 'Can I assign door staff without giving them access to my finances?',
      a: 'Yes. Assign team members the Check-in Staff role so they can scan QR codes and register attendance only.',
    },
    {
      q: 'Can I download invitations as PNG or PDF?',
      a: 'Yes. Both the Invitation Designer and guest management screen allow high-resolution PNG and PDF exports.',
    },
  ];
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-6">
      <h1 className="type-section text-brand-navy">Frequently Asked Questions</h1>
      <div className="space-y-4">
        {items.map((it) => (
          <Card key={it.q}>
            <h2 className="type-card text-brand-navy">{it.q}</h2>
            <p className="mt-2 text-[14px] text-brand-muted leading-relaxed">{it.a}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-4 text-[15px] text-brand-text leading-relaxed">
      <h1 className="type-section text-brand-navy">Privacy Policy</h1>
      <p>UBUTUMIRE PLUS isolates every organizer’s guest lists, invitations, and event records within their dedicated organization workspace.</p>
      <p>Guest personal invitation links use cryptographic random tokens so no individual can browse or enumerate another guest’s invitation.</p>
      <p>We never store card credentials and never sell attendee contact data to third parties.</p>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-4 text-[15px] text-brand-text leading-relaxed">
      <h1 className="type-section text-brand-navy">Terms &amp; Conditions</h1>
      <p>Organizers are responsible for ensuring they have permission to invite and contact the guests uploaded to their events.</p>
      <p>Subscription limits apply per active billing cycle and are enforced on the server. Destructive actions require explicit confirmation.</p>
    </div>
  );
}
