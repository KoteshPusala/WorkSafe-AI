import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { Shield, Eye, EyeOff, Loader2, Building, User, Mail, Lock } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import toast from 'react-hot-toast';

const signupSchema = z
  .object({
    full_name: z
      .string()
      .min(1, 'Full name is required')
      .min(2, 'Full name must be at least 2 characters'),
    email: z
      .string()
      .min(1, 'Email address is required')
      .email('Please enter a valid work email address'),
    organization_name: z
      .string()
      .min(1, 'Organization name is required')
      .min(2, 'Organization name must be at least 2 characters'),
    password: z
      .string()
      .min(1, 'Password is required')
      .min(6, 'Password must be at least 6 characters'),
    confirm_password: z
      .string()
      .min(1, 'Please confirm your password')
      .min(6, 'Confirm password must be at least 6 characters'),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match",
    path: ['confirm_password'],
  });

type SignupFormData = z.infer<typeof signupSchema>;

export const SignupPage: React.FC = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const { signup } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormData>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      full_name: '',
      email: '',
      organization_name: '',
      password: '',
      confirm_password: '',
    },
  });

  const onInvalid = (fieldErrors: any) => {
    const errorKeys = Object.keys(fieldErrors);
    if (errorKeys.length > 0) {
      const firstMsg = fieldErrors[errorKeys[0]]?.message;
      if (firstMsg) {
        toast.error(firstMsg);
      }
    }
  };

  const onSubmit = async (data: SignupFormData) => {
    setServerError(null);
    try {
      await signup({
        full_name: data.full_name,
        email: data.email,
        password: data.password,
        organization_name: data.organization_name,
      });
      toast.success('Account created successfully! Welcome to SafetySight AI.');
      navigate('/dashboard', { replace: true });
    } catch (err: any) {
      const respData = err?.response?.data;
      const msg =
        respData?.error ||
        (typeof respData?.detail === 'string'
          ? respData.detail
          : respData?.detail?.error) ||
        respData?.message ||
        err?.message ||
        'Registration failed. Please check your information and try again.';
      setServerError(msg);
      toast.error(msg);
    }
  };

  return (
    <div className="min-h-screen bg-bg-primary flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-md space-y-6 card-elevated p-6 sm:p-8 border border-border shadow-2xl shadow-cyan-950/20 backdrop-blur-sm">
        <div className="flex items-center gap-3 mb-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-cyan/15 text-accent-cyan border border-accent-cyan/30">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-text-primary">
              SafetySight<span className="text-accent-cyan">AI</span>
            </span>
            <p className="text-[10px] tracking-wide text-text-secondary">
              Computer Vision for Industrial Safety
            </p>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-bold tracking-tight text-text-primary">
            Create an organization account
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            Set up safety intelligence monitoring for your facilities and teams
          </p>
        </div>

        {serverError && (
          <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-accent-red text-sm">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit, onInvalid)} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-text-secondary mb-1">
              Full Name
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-text-secondary">
                <User className="w-4 h-4" />
              </div>
              <input
                type="text"
                placeholder="Sarah Connor"
                className={`input pl-10 ${errors.full_name ? 'border-accent-red ring-accent-red/20' : ''}`}
                {...register('full_name')}
              />
            </div>
            {errors.full_name && (
              <p className="mt-1 text-xs text-accent-red">{errors.full_name.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-text-secondary mb-1">
              Work Email Address
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-text-secondary">
                <Mail className="w-4 h-4" />
              </div>
              <input
                type="email"
                placeholder="sarah@safework.com"
                className={`input pl-10 ${errors.email ? 'border-accent-red ring-accent-red/20' : ''}`}
                {...register('email')}
              />
            </div>
            {errors.email && (
              <p className="mt-1 text-xs text-accent-red">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-text-secondary mb-1">
              Organization / Facility Name
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-text-secondary">
                <Building className="w-4 h-4" />
              </div>
              <input
                type="text"
                placeholder="Apex Manufacturing Plant 3"
                className={`input pl-10 ${errors.organization_name ? 'border-accent-red ring-accent-red/20' : ''}`}
                {...register('organization_name')}
              />
            </div>
            {errors.organization_name && (
              <p className="mt-1 text-xs text-accent-red">{errors.organization_name.message}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-text-secondary mb-1">
                Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-text-secondary">
                  <Lock className="w-3.5 h-3.5" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••"
                  className={`input pl-9 ${errors.password ? 'border-accent-red ring-accent-red/20' : ''}`}
                  {...register('password')}
                />
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-accent-red">{errors.password.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-text-secondary mb-1">
                Confirm
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-text-secondary">
                  <Lock className="w-3.5 h-3.5" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••"
                  className={`input pl-9 ${errors.confirm_password ? 'border-accent-red ring-accent-red/20' : ''}`}
                  {...register('confirm_password')}
                />
              </div>
              {errors.confirm_password && (
                <p className="mt-1 text-xs text-accent-red">{errors.confirm_password.message}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="show-pw"
              checked={showPassword}
              onChange={() => setShowPassword(!showPassword)}
              className="rounded border-border text-accent-cyan bg-bg-elevated focus:ring-accent-cyan"
            />
            <label htmlFor="show-pw" className="text-xs text-text-secondary cursor-pointer select-none">
              Show password characters
            </label>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-primary w-full py-2.5 mt-2 shadow-lg shadow-accent-cyan/10"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Creating Account...</span>
              </>
            ) : (
              <span>Create SafetySight Account</span>
            )}
          </button>
        </form>

        <div className="text-center text-xs text-text-secondary">
          Already registered?{' '}
          <Link to="/login" className="text-accent-cyan font-semibold hover:underline">
            Sign in to existing account
          </Link>
        </div>
      </div>
    </div>
  );
};
