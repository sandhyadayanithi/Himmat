'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { MOCK_CREDENTIALS } from '@/lib/mock-data';
import { createUserFromAuth, saveMockSession } from '@/lib/auth-storage';
import { getFirebaseAuth, isFirebaseConfigured } from '@/lib/firebase';
import { apiClient } from '@/lib/api-client';
import type { AuthMode } from '@/types/hershield';

interface FeedbackState {
  message: string;
  tone: 'error' | 'success';
}

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(MOCK_CREDENTIALS.email);
  const [password, setPassword] = useState(MOCK_CREDENTIALS.password);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const isSignUp = mode === 'signup';

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);

    if (isSignUp && !name.trim()) {
      setFeedback({
        message: 'Please enter your full name to create an account.',
        tone: 'error',
      });
      return;
    }

    if (!email.trim() || !email.includes('@')) {
      setFeedback({
        message: 'Please enter a valid email address.',
        tone: 'error',
      });
      return;
    }

    if (password.trim().length < 6) {
      setFeedback({
        message: 'Please enter a password with at least 6 characters.',
        tone: 'error',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const auth = getFirebaseAuth();
      if (auth && isFirebaseConfigured()) {
        if (isSignUp) {
          const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
          await updateProfile(cred.user, { displayName: name.trim() });
        } else {
          await signInWithEmailAndPassword(auth, email.trim(), password);
        }

        const displayName =
          auth.currentUser?.displayName ||
          (isSignUp ? name.trim() : email.split('@')[0]);

        // Sync user profile to FastAPI/PostgreSQL when backend is reachable
        try {
          await apiClient.registerUser({
            full_name: displayName,
            email: email.trim(),
          });
        } catch {
          // Backend may be offline in standalone frontend preview
        }

        saveMockSession(createUserFromAuth(email, displayName));
        router.push('/dashboard');
        return;
      }

      // Fallback when Firebase Web env vars are not configured
      saveMockSession(createUserFromAuth(email, isSignUp ? name : undefined));
      router.push('/dashboard');
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message.replace(/^Firebase:\s*/i, '')
          : 'Authentication failed. Please check your credentials.';
      setFeedback({ message, tone: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    const auth = getFirebaseAuth();
    if (auth && isFirebaseConfigured() && email.trim().includes('@')) {
      try {
        await sendPasswordResetEmail(auth, email.trim());
        setFeedback({
          message: `Password reset email sent to ${email.trim()}.`,
          tone: 'success',
        });
        return;
      } catch {
        // Fall through to helpful message
      }
    }
    setFeedback({
      message: 'Enter your account email above to receive a Firebase password reset link.',
      tone: 'success',
    });
  };

  return (
    <Card variant="elevated" className="p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg">
      {/* Mode Toggle (Login / Sign Up) */}
      <div
        className="grid grid-cols-2 p-1 rounded-md bg-light-surface-container border border-light-outline-variant"
        role="tablist"
        aria-label="Authentication mode"
      >
        <button
          type="button"
          role="tab"
          aria-selected={!isSignUp}
          onClick={() => switchMode('login')}
          className={`py-2 px-gutter-md rounded-sm font-body text-label-lg transition-colors duration-state-change ease-state-change cursor-pointer ${
            !isSignUp
              ? 'bg-light-surface text-light-on-surface shadow-sm'
              : 'text-light-on-surface-variant hover:text-light-on-surface'
          }`}
        >
          Log In
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={isSignUp}
          onClick={() => switchMode('signup')}
          className={`py-2 px-gutter-md rounded-sm font-body text-label-lg transition-colors duration-state-change ease-state-change cursor-pointer ${
            isSignUp
              ? 'bg-light-surface text-light-on-surface shadow-sm'
              : 'text-light-on-surface-variant hover:text-light-on-surface'
          }`}
        >
          Sign Up
        </button>
      </div>

      {/* Form Heading */}
      <div className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-md text-light-on-surface">
          {isSignUp ? 'Create your shield' : 'Welcome back'}
        </h1>
        <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
          {isSignUp
            ? 'Set up your HERShield account to stay protected.'
            : 'Sign in to access your Safety Mode dashboard.'}
        </p>
      </div>

      {/* Inline Status Banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-md px-gutter-md py-3 border text-body-md font-body ${
            feedback.tone === 'error'
              ? 'bg-danger-tint border-danger text-on-danger'
              : 'bg-success-tint border-light-secondary text-on-success-tint'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Auth Form */}
      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
        {isSignUp && (
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-body text-label-md text-light-on-surface">Full name</span>
            <div className="relative flex items-center">
              <span
                aria-hidden="true"
                className="absolute left-3.5 text-light-on-surface-variant pointer-events-none flex items-center"
              >
                <User className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Maya Lin"
                autoComplete="name"
                className="w-full rounded-md border border-light-outline-variant bg-light-surface pl-10 pr-gutter-md py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/30 focus:outline-none transition-colors duration-state-change ease-state-change"
              />
            </div>
          </label>
        )}

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-body text-label-md text-light-on-surface">Email address</span>
          <div className="relative flex items-center">
            <span
              aria-hidden="true"
              className="absolute left-3.5 text-light-on-surface-variant pointer-events-none flex items-center"
            >
              <Mail className="w-4 h-4" />
            </span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              inputMode="email"
              autoComplete="email"
              required
              className="w-full rounded-md border border-light-outline-variant bg-light-surface pl-10 pr-gutter-md py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/30 focus:outline-none transition-colors duration-state-change ease-state-change"
            />
          </div>
        </label>

        <div className="flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between gap-gutter-sm">
            <label
              htmlFor="input-password"
              className="font-body text-label-md text-light-on-surface"
            >
              Password
            </label>
            {!isSignUp && (
              <button
                type="button"
                onClick={handleForgotPassword}
                className="font-body text-label-sm text-light-on-surface-variant hover:text-light-on-surface underline underline-offset-2 cursor-pointer"
              >
                Forgot password?
              </button>
            )}
          </div>
          <div className="relative flex items-center">
            <span
              aria-hidden="true"
              className="absolute left-3.5 text-light-on-surface-variant pointer-events-none flex items-center"
            >
              <Lock className="w-4 h-4" />
            </span>
            <input
              id="input-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              required
              className="w-full rounded-md border border-light-outline-variant bg-light-surface pl-10 pr-11 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/30 focus:outline-none transition-colors duration-state-change ease-state-change"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 text-light-on-surface-variant hover:text-light-on-surface p-1 rounded-sm cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <Button
          type="submit"
          variant="primary"
          fullWidth
          disabled={isSubmitting}
          className="mt-gutter-xs"
        >
          <span>
            {isSubmitting
              ? 'Connecting...'
              : isSignUp
                ? 'Create Account'
                : 'Log In'}
          </span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Button>
      </form>

      {/* Privacy Reassurance */}
      <div className="flex items-start gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
        <ShieldCheck className="w-4 h-4 text-success shrink-0 mt-0.5" aria-hidden="true" />
        <p className="font-body text-label-sm text-light-on-surface-variant text-pretty">
          Private by design. Voice intelligence only activates when you turn on Safety Mode.
        </p>
      </div>

      {/* Bottom Switch Link */}
      <p className="text-center font-body text-body-md text-light-on-surface-variant">
        <span>{isSignUp ? 'Already have an account?' : "Don't have an account?"}</span>
        <button
          type="button"
          onClick={() => switchMode(isSignUp ? 'login' : 'signup')}
          className="font-body text-label-lg text-light-on-surface underline decoration-light-primary decoration-2 underline-offset-4 hover:opacity-80 ml-1 cursor-pointer"
        >
          {isSignUp ? 'Log in' : 'Create account'}
        </button>
      </p>
    </Card>
  );
}
