'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { MOCK_CREDENTIALS } from '@/lib/mock-data';
import { createUserFromAuth, saveMockSession } from '@/lib/auth-storage';
import {
  getFirebaseAuth,
  getGoogleAuthProvider,
  isFirebaseConfigured,
} from '@/lib/firebase';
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

  const handleGoogleSignIn = async () => {
    setFeedback(null);
    const auth = getFirebaseAuth();
    if (!auth || !isFirebaseConfigured()) {
      setFeedback({
        message: 'Configure your Firebase keys in frontend/.env to enable Google Sign-In.',
        tone: 'error',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await signInWithPopup(auth, getGoogleAuthProvider());
      const userEmail = result.user.email || MOCK_CREDENTIALS.email;
      const displayName = result.user.displayName || userEmail.split('@')[0];

      try {
        await apiClient.registerUser({
          full_name: displayName,
          email: userEmail,
        });
      } catch {
        // Backend may be offline in standalone frontend preview
      }

      saveMockSession(createUserFromAuth(userEmail, displayName));
      router.push('/dashboard');
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        setFeedback({ message: 'Google sign-in was cancelled.', tone: 'error' });
      } else {
        const message =
          err instanceof Error
            ? err.message.replace(/^Firebase:\s*/i, '')
            : 'Google sign-in failed. Please try again.';
        setFeedback({ message, tone: 'error' });
      }
    } finally {
      setIsSubmitting(false);
    }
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

      {/* Divider */}
      <div className="relative flex items-center py-0.5">
        <div className="flex-grow border-t border-light-outline-variant" />
        <span className="shrink-0 mx-3 font-body text-label-sm text-light-on-surface-variant">
          or
        </span>
        <div className="flex-grow border-t border-light-outline-variant" />
      </div>

      {/* Google Sign-In */}
      <Button
        type="button"
        variant="secondary"
        fullWidth
        disabled={isSubmitting}
        onClick={handleGoogleSignIn}
      >
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
        <span>Continue with Google</span>
      </Button>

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
