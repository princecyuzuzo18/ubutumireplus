import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import type { AuthUser } from '../../types';

export function AdminSetupPage() {
  const { setSession } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    firstName: 'Platform',
    lastName: 'Administrator',
    email: 'admin@ubutumire.rw',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-setup-status'],
    queryFn: () => apiRequest<{ needsAdminSetup: boolean }>('/api/auth/admin-setup-status'),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/admin-setup', {
        method: 'POST',
        body: JSON.stringify({
          firstName: form.firstName,
          lastName: form.lastName,
          email: form.email,
          password: form.password,
        }),
      });
      setSession(res.token, res.user);
      showToast('Super Admin account initialized and locked.', 'success');
      navigate('/admin');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F2] flex flex-col justify-center px-4 py-10">
      <div className="max-w-md w-full mx-auto">
        <div className="mb-6">
          <Link to="/">
            <BrandLogo />
          </Link>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5E7EB] border-t-4 border-t-[#D4AF37] p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-2.5 text-[#172554]">
            <ShieldCheck className="w-6 h-6 text-[#D4AF37]" />
            <h1 className="type-page text-[#172554]">Initial Super Admin Setup</h1>
          </div>

          {isLoading ? (
            <p className="mt-4 text-[14px] text-[#6B7280]">Checking setup status...</p>
          ) : !data?.needsAdminSetup ? (
            <div className="mt-4 space-y-4">
              <p className="text-[14px] text-[#6B7280]">
                The platform Super Admin account has already been claimed or configured via server environment variables.
              </p>
              <Link
                to="/login"
                className="inline-flex items-center min-h-[40px] px-4 py-2 rounded-lg bg-[#172554] text-white text-[14px] font-semibold"
              >
                Go to Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <p className="text-[13px] text-[#6B7280]">
                Create the primary Platform Super Admin account. Once submitted, this setup route permanently locks.
              </p>
              {error && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-[13px] font-medium text-red-700">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="First Name"
                  required
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                />
                <Input
                  label="Last Name"
                  required
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                />
              </div>
              <Input
                label="Admin Email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
              <Input
                label="Strong Password (8+ chars, uppercase & number)"
                type="password"
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <Input
                label="Confirm Password"
                type="password"
                required
                value={form.confirmPassword}
                onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              />
              <Button type="submit" loading={loading} className="w-full">
                Initialize Super Admin
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
