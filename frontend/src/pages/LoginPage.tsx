import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Shield, Eye, EyeOff, CheckCircle2, Loader2, Lock, Mail } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import toast from 'react-hot-toast';

const loginSchema = z.object({
  email: z
    .string()
    .min(1, 'Email address is required')
    .email('Please enter a valid work email address'),
  password: z
    .string()
    .min(1, 'Password is required')
    .min(6, 'Password must be at least 6 characters'),
});

type LoginFormData = z.infer<typeof loginSchema>;

export const LoginPage: React.FC = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const from = (location.state as any)?.from?.pathname || '/dashboard';

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const fillDemoCredentials = () => {
    setValue('email', 'admin@safevision.ai');
    setValue('password', 'AdminPass123!');
  };

  const onInvalid = (fieldErrors: any) => {
    const errorKeys = Object.keys(fieldErrors);
    if (errorKeys.length > 0) {
      const firstMsg = fieldErrors[errorKeys[0]]?.message;
      if (firstMsg) {
        toast.error(firstMsg);
      }
    }
  };

  const onSubmit = async (data: LoginFormData) => {
    setServerError(null);
    try {
      await login(data);
      toast.success('Login successful! Redirecting to dashboard...');
      navigate(from, { replace: true });
    } catch (err: any) {
      const respData = err?.response?.data;
      const msg =
        respData?.error ||
        (typeof respData?.detail === 'string'
          ? respData.detail
          : respData?.detail?.error) ||
        respData?.message ||
        err?.message ||
        'Authentication failed. Please verify your credentials.';
      setServerError(msg);
      toast.error(msg);
    }
  };

  return (
    <div className="min-h-screen bg-bg-primary flex">
      {/* Left Column: Industrial Branding Hero */}
      <div className="hidden lg:flex lg:w-1/2 relative bg-gradient-to-br from-bg-sidebar via-bg-card to-bg-primary p-12 flex-col justify-between border-r border-border overflow-hidden">
        {/* Subtle grid pattern background */}
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, #00E5FF 1px, transparent 0)',
            backgroundSize: '24px 24px',
          }}
        />

        {/* Top Logo */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-cyan/15 text-accent-cyan border border-accent-cyan/30 shadow-lg shadow-accent-cyan/5">
            <Shield className="h-6 w-6" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-text-primary">
              SafetySight<span className="text-accent-cyan">AI</span>
            </span>
            <p className="text-xs tracking-wide text-text-secondary">
              Computer Vision for Industrial Safety
            </p>
          </div>
        </div>

        {/* Hero Content */}
        <div className="relative z-10 space-y-6 max-w-lg">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-cyan/10 border border-accent-cyan/20 text-accent-cyan text-xs font-semibold">
            Enterprise Workplace Safety
          </div>
          <h1 className="text-3xl xl:text-4xl font-extrabold text-text-primary tracking-tight leading-tight">
            Workplace Safety &amp; <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-accent-cyan to-accent-green">
              PPE Intelligence
            </span>
          </h1>
          <p className="text-text-secondary text-sm xl:text-base leading-relaxed">
            Automate PPE compliance audits, detect safety infractions from high-risk industrial
            workspaces, and safeguard workforce teams with real-time AI vision inference.
          </p>

          <div className="space-y-3.5 pt-2">
            <div className="flex items-center gap-3 text-sm text-text-primary">
              <CheckCircle2 className="w-5 h-5 text-accent-green shrink-0" />
              <span>Real-time PPE compliance detection (Hardhats, High-Vis Vests, Gloves, Masks)</span>
            </div>
            <div className="flex items-center gap-3 text-sm text-text-primary">
              <CheckCircle2 className="w-5 h-5 text-accent-green shrink-0" />
              <span>Automated OSHA safety violation logging, evidence capture &amp; trend analytics</span>
            </div>
            <div className="flex items-center gap-3 text-sm text-text-primary">
              <CheckCircle2 className="w-5 h-5 text-accent-green shrink-0" />
              <span>Multi-site audit reporting with exportable PDF &amp; CSV inspection records</span>
            </div>
          </div>
        </div>

        {/* Bottom Legal / System Status */}
        <div className="relative z-10 text-xs text-text-secondary flex items-center justify-between border-t border-border/80 pt-6">
          <span>SafetySight AI v1.0 • Industrial Safety</span>
          <span>Security &amp; Privacy Compliant</span>
        </div>
      </div>

      {/* Right Column: Login Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-8">
          {/* Mobile brand header */}
          <div className="flex lg:hidden items-center gap-3 mb-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-cyan/15 text-accent-cyan border border-accent-cyan/30">
              <Shield className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold text-text-primary">
              SafetySight<span className="text-accent-cyan">AI</span>
            </span>
          </div>

          <div>
            <h2 className="text-2xl font-bold tracking-tight text-text-primary">
              Sign in to your account
            </h2>
            <p className="mt-2 text-sm text-text-secondary">
              Enter your corporate credentials to access the safety monitoring portal
            </p>
          </div>

          {serverError && (
            <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-accent-red text-sm">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit, onInvalid)} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-text-secondary mb-1.5">
                Work Email Address
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-text-secondary">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="supervisor@safework.com"
                  className={`input pl-10 ${errors.email ? 'border-accent-red ring-accent-red/20' : ''}`}
                  {...register('email')}
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs text-accent-red">{errors.email.message}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-text-secondary">
                  Password
                </label>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-text-secondary">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  className={`input pl-10 pr-10 ${errors.password ? 'border-accent-red ring-accent-red/20' : ''}`}
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-text-secondary hover:text-text-primary"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-accent-red">{errors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-primary w-full py-2.5 mt-2 shadow-lg shadow-accent-cyan/10"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <span>Sign In to Safety Portal</span>
              )}
            </button>

            {/* Quick Demo Fill */}
            <div className="pt-1">
              <button
                type="button"
                onClick={fillDemoCredentials}
                className="w-full py-2 px-3 rounded-lg border border-dashed border-accent-cyan/40 bg-accent-cyan/5 hover:bg-accent-cyan/10 text-accent-cyan text-xs font-semibold transition-colors flex items-center justify-center gap-2"
              >
                <span>⚡ Auto-fill Demo Admin (admin@safevision.ai)</span>
              </button>
            </div>
          </form>

          <div className="text-center text-xs text-text-secondary">
            Don't have an enterprise account?{' '}
            <Link to="/signup" className="text-accent-cyan font-semibold hover:underline">
              Create an organization account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
