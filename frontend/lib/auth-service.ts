/**
 * Platform-Aware Authentication Service for Himmat.
 *
 * Provides:
 * 1. Native Google Sign-In for Android APK via @capacitor-firebase/authentication
 *    (using Google Play Services / Credential Manager, no Chrome redirects or popup hangs).
 * 2. Browser-based Google Sign-In for Web using Firebase Web SDK
 *    (popup preferred, fallback redirect with safe redirect result handling).
 * 3. Unified session persistence, backend PostgreSQL profile sync, and push token registration.
 */

import { Capacitor } from '@capacitor/core';
import {
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  setPersistence,
  browserLocalPersistence,
  indexedDBLocalPersistence,
  type UserCredential,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  getFirebaseAuth,
  getGoogleAuthProvider,
  isFirebaseConfigured,
} from '@/lib/firebase';
import { apiClient } from '@/lib/api-client';
import { createUserFromAuth, saveMockSession, clearMockSession } from '@/lib/auth-storage';
import { MOCK_CREDENTIALS } from '@/lib/mock-data';
import { pushNotificationService } from '@/lib/push-notification-service';

export interface GoogleAuthResult {
  success: boolean;
  user?: {
    email: string;
    displayName: string;
    uid: string;
  };
  error?: string;
  cancelled?: boolean;
  redirecting?: boolean;
}

/** Check if currently running inside a native Capacitor shell (Android / iOS) */
export const isNativePlatform = (): boolean => {
  return typeof window !== 'undefined' && Capacitor.isNativePlatform();
};

/**
 * Configure Firebase persistence appropriate for the environment.
 */
export async function configureAuthPersistence(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  try {
    // Prefer indexedDB if available, fallback to localStorage
    await setPersistence(auth, indexedDBLocalPersistence).catch(async () => {
      await setPersistence(auth, browserLocalPersistence);
    });
  } catch {
    // Ignore persistence configuration errors in restricted environments
  }
}

/**
 * Check and complete any pending Web redirect authentication on page mount.
 * NEVER executed on native Android APK to avoid missing initial state errors.
 */
export async function checkWebRedirectResult(): Promise<GoogleAuthResult | null> {
  if (isNativePlatform()) {
    return null;
  }

  const auth = getFirebaseAuth();
  if (!auth || !isFirebaseConfigured()) return null;

  try {
    const result = await getRedirectResult(auth);
    if (!result?.user) return null;

    const email = result.user.email || MOCK_CREDENTIALS.email;
    const displayName = result.user.displayName || email.split('@')[0];
    const uid = result.user.uid;

    try {
      await apiClient.registerUser({
        full_name: displayName,
        email,
      });
    } catch {
      // Backend offline or user already registered
    }

    saveMockSession(createUserFromAuth(email, displayName, uid));

    return {
      success: true,
      user: { email, displayName, uid },
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    // Benign redirect errors when no redirect was pending or state expired
    if (code === 'auth/missing-initial-state' || code === 'auth/null-user') {
      return null;
    }
    const message = err instanceof Error ? err.message.replace(/^Firebase:\s*/i, '') : String(err);
    return { success: false, error: message };
  }
}

/**
 * Execute platform-specific Google Sign-In.
 */
export async function signInWithGooglePlatform(): Promise<GoogleAuthResult> {
  const auth = getFirebaseAuth();
  if (!auth || !isFirebaseConfigured()) {
    return {
      success: false,
      error: 'Firebase is not configured. Please check your Firebase environment variables.',
    };
  }

  // Ensure local session persistence is enabled
  await configureAuthPersistence();

  // -------------------------------------------------------------
  // Scenario 1: Native Android Capacitor APK
  // -------------------------------------------------------------
  if (isNativePlatform()) {
    try {
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');

      // Native Google account chooser (Play Services / Credential Manager)
      const res = await FirebaseAuthentication.signInWithGoogle();

      if (!res.user && !res.credential) {
        return { success: false, cancelled: true, error: 'Google sign-in was cancelled.' };
      }

      let finalUser: FirebaseUser | null = auth.currentUser;
      const googleIdToken = res.credential?.idToken;

      // Synchronize the native Google credential into the Web Firebase SDK instance
      if (googleIdToken) {
        try {
          const credential = GoogleAuthProvider.credential(
            googleIdToken,
            res.credential?.accessToken
          );
          const cred = await signInWithCredential(auth, credential);
          finalUser = cred.user;
        } catch (syncErr) {
          console.warn('Native to Web Firebase credential sync error:', syncErr);
        }
      }

      const email = finalUser?.email || res.user?.email || MOCK_CREDENTIALS.email;
      const displayName = finalUser?.displayName || res.user?.displayName || email.split('@')[0];
      const uid = finalUser?.uid || res.user?.uid || 'usr_native_session';

      // Synchronize profile with FastAPI / PostgreSQL backend
      try {
        await apiClient.registerUser({
          full_name: displayName,
          email,
        });
      } catch {
        // Standalone preview or offline
      }

      saveMockSession(createUserFromAuth(email, displayName, uid));

      // Trigger automatic push notification device registration
      void pushNotificationService.autoRegisterOnLogin(uid);

      return {
        success: true,
        user: { email, displayName, uid },
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Native Google Sign-In error:', err);

      // Handle user cancellation
      if (
        message.includes('16') ||
        message.includes('12501') ||
        message.toLowerCase().includes('cancel') ||
        message.toLowerCase().includes('closed') ||
        message.toLowerCase().includes('dismissed')
      ) {
        return { success: false, cancelled: true, error: 'Google sign-in was cancelled.' };
      }

      // Handle Developer Error 10 (Missing SHA-1 / configuration mismatch)
      if (message.includes('10:') || message.includes('DEVELOPER_ERROR')) {
        return {
          success: false,
          error:
            'Google Sign-In configuration error (Code 10). Please ensure your Android SHA-1 fingerprint is registered in the Firebase Console for com.himmat.safety.',
        };
      }

      return {
        success: false,
        error: message.replace(/^Firebase:\s*/i, '') || 'Native Google Sign-In failed. Please try again.',
      };
    }
  }

  // -------------------------------------------------------------
  // Scenario 2: Web Application (Firebase Web SDK)
  // -------------------------------------------------------------
  try {
    const provider = getGoogleAuthProvider();
    let result: UserCredential;

    try {
      result = await signInWithPopup(auth, provider);
    } catch (popupErr: unknown) {
      const code = (popupErr as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        return { success: false, cancelled: true, error: 'Google sign-in was cancelled.' };
      }

      // If popup is blocked by the browser, fallback gracefully to redirect
      if (code === 'auth/popup-blocked') {
        await signInWithRedirect(auth, provider);
        return { success: true, redirecting: true };
      }

      throw popupErr;
    }

    const email = result.user.email || MOCK_CREDENTIALS.email;
    const displayName = result.user.displayName || email.split('@')[0];
    const uid = result.user.uid;

    try {
      await apiClient.registerUser({
        full_name: displayName,
        email,
      });
    } catch {
      // Offline fallback
    }

    saveMockSession(createUserFromAuth(email, displayName, uid));

    return {
      success: true,
      user: { email, displayName, uid },
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message.replace(/^Firebase:\s*/i, '')
        : 'Google sign-in failed. Please try again.';
    return { success: false, error: message };
  }
}

/**
 * Universal logout clearing native auth, web auth, push subscriptions, and local state.
 */
export async function logoutUser(): Promise<void> {
  if (isNativePlatform()) {
    try {
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
      await FirebaseAuthentication.signOut();
    } catch (e) {
      console.warn('Native signOut error:', e);
    }
  }

  const auth = getFirebaseAuth();
  if (auth) {
    try {
      await signOut(auth);
    } catch (e) {
      console.warn('Web signOut error:', e);
    }
  }

  try {
    await pushNotificationService.unsubscribe();
  } catch (e) {
    console.warn('Push unsubscribe error:', e);
  }

  clearMockSession();
}
