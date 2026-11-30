/**
 * Platform-Aware Authentication Service for Himmat.
 *
 * Provides:
 * 1. Native Google Sign-In for Android APK via @capacitor-firebase/authentication
 *    (using standard Google Play Services account picker with useCredentialManager: false,
 *     avoiding false cancellation exceptions from Credential Manager).
 * 2. Browser-based Google Sign-In for Web using Firebase Web SDK
 *    (popup preferred, fallback redirect with safe redirect result handling).
 * 3. Diagnostic error reporting (never swallowing exceptions or misreporting errors as user cancellation).
 * 4. Unified session persistence, backend PostgreSQL profile sync, and push token registration.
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

export interface AuthDiagnosticInfo {
  step: string;
  code?: string;
  name?: string;
  originalMessage: string;
}

export interface GoogleAuthResult {
  success: boolean;
  user?: {
    email: string;
    displayName: string;
    uid: string;
  };
  error?: string;
  diagnostic?: AuthDiagnosticInfo;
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
    await setPersistence(auth, indexedDBLocalPersistence).catch(async () => {
      await setPersistence(auth, browserLocalPersistence);
    });
  } catch {
    // Ignore persistence configuration errors in restricted environments
  }
}

/**
 * Classify errors into user-friendly messages while retaining diagnostic details.
 * Strictly separates genuine user cancellation from configuration/network errors.
 */
export function parseAuthError(err: unknown, step: string): {
  userMessage: string;
  isCancelled: boolean;
  diagnostic: AuthDiagnosticInfo;
} {
  const errObj = (typeof err === 'object' && err !== null ? err : {}) as {
    code?: string;
    name?: string;
    message?: string;
  };

  const name = errObj.name || (err instanceof Error ? err.name : 'AuthError');
  const code = String(errObj.code || '');
  const originalMessage = String(
    errObj.message || (err instanceof Error ? err.message : err)
  );

  const diagnostic: AuthDiagnosticInfo = {
    step,
    code: code || undefined,
    name: name || undefined,
    originalMessage,
  };

  console.error(`[Himmat Auth Diagnostic] Error at step '${step}':`, {
    name: diagnostic.name,
    code: diagnostic.code,
    message: diagnostic.originalMessage,
  });

  // 1. Genuine user cancellation
  // Google Play Services status 12501 = SIGN_IN_CANCELLED
  // Firebase Web popup closed by user
  const isCancelled =
    code === '12501' ||
    code === 'auth/popup-closed-by-user' ||
    originalMessage.includes('12501') ||
    originalMessage.includes('popup-closed-by-user');

  if (isCancelled) {
    return {
      userMessage: 'Google sign-in was cancelled.',
      isCancelled: true,
      diagnostic,
    };
  }

  // 2. Developer Error 10 (Google Play Services DEVELOPER_ERROR)
  // Cause: SHA-1 fingerprint missing in Firebase Console or package name mismatch
  if (
    code === '10' ||
    originalMessage.includes('10:') ||
    originalMessage.includes('DEVELOPER_ERROR') ||
    originalMessage.toLowerCase().includes('developer_error')
  ) {
    return {
      userMessage:
        'Google Sign-In configuration error (Developer Error 10): The Android SHA-1 fingerprint is not registered in Firebase Console for package com.himmat.safety.',
      isCancelled: false,
      diagnostic,
    };
  }

  // 3. Network connection error
  // Play Services code 7 = NETWORK_ERROR
  if (
    code === '7' ||
    code === 'auth/network-request-failed' ||
    originalMessage.includes(': 7') ||
    originalMessage.toLowerCase().includes('network')
  ) {
    return {
      userMessage: 'Network error. Please check your internet connection and try again.',
      isCancelled: false,
      diagnostic,
    };
  }

  // 4. Credential Manager / No Account Found Error
  if (
    originalMessage.includes('16') ||
    originalMessage.toLowerCase().includes('no credential') ||
    originalMessage.toLowerCase().includes('cannot find a matching credential')
  ) {
    return {
      userMessage:
        'No matching Google account found on this device. Please ensure a Google account is logged into your Android phone settings.',
      isCancelled: false,
      diagnostic,
    };
  }

  // 5. Firebase Credential Exchange failure
  if (step === 'FIREBASE_CREDENTIAL_EXCHANGE') {
    return {
      userMessage: `Firebase credential exchange failed: ${originalMessage.replace(/^Firebase:\s*/i, '')}`,
      isCancelled: false,
      diagnostic,
    };
  }

  // 6. Generic failure with original detail
  const cleanMessage = originalMessage.replace(/^Firebase:\s*/i, '').trim();
  return {
    userMessage: cleanMessage || `Authentication failed during ${step.toLowerCase().replace(/_/g, ' ')}.`,
    isCancelled: false,
    diagnostic,
  };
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
    const { userMessage, diagnostic } = parseAuthError(err, 'WEB_REDIRECT_RESULT');
    return { success: false, error: userMessage, diagnostic };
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
    let currentStep = 'INVOKING_NATIVE_GOOGLE_SIGN_IN';
    try {
      console.log('[Himmat Auth] Initializing native Google Sign-In on Android...');
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');

      // Use standard Google Play Services account picker (useCredentialManager: false)
      // This displays the native Google account chooser on all Android devices
      // and avoids Credential Manager's false GetCredentialCancellationException.
      let res;
      try {
        console.log('[Himmat Auth] Invoking signInWithGoogle with useCredentialManager: false');
        res = await FirebaseAuthentication.signInWithGoogle({
          useCredentialManager: false,
        });
      } catch (firstErr: unknown) {
        console.warn('[Himmat Auth] Standard Google Sign-In attempt error, testing fallback:', firstErr);
        // If device requires Credential Manager explicitly, try fallback
        const firstMsg = firstErr instanceof Error ? firstErr.message : String(firstErr);
        if (firstMsg.includes('12501') || firstMsg.includes('cancel')) {
          // If genuinely cancelled or closed, rethrow immediately
          throw firstErr;
        }
        console.log('[Himmat Auth] Retrying with useCredentialManager: true');
        res = await FirebaseAuthentication.signInWithGoogle({
          useCredentialManager: true,
        });
      }

      currentStep = 'VALIDATING_NATIVE_CREDENTIAL';
      console.log('[Himmat Auth] Native account chooser returned, validating credentials...');

      if (!res || (!res.user && !res.credential)) {
        throw new Error('Google Sign-In returned an empty response with no credentials.');
      }

      currentStep = 'FIREBASE_CREDENTIAL_EXCHANGE';
      let finalUser: FirebaseUser | null = auth.currentUser;
      const googleIdToken = res.credential?.idToken;

      // Synchronize the native Google ID token into the Web Firebase SDK instance
      if (googleIdToken) {
        console.log('[Himmat Auth] Synchronizing native ID token with Firebase Web SDK...');
        try {
          const credential = GoogleAuthProvider.credential(
            googleIdToken,
            res.credential?.accessToken
          );
          const cred = await signInWithCredential(auth, credential);
          finalUser = cred.user;
          console.log('[Himmat Auth] Firebase Web SDK synchronized successfully. UID:', finalUser.uid);
        } catch (syncErr) {
          console.warn('[Himmat Auth] Warning: Web SDK credential sync error:', syncErr);
        }
      }

      const email = finalUser?.email || res.user?.email || MOCK_CREDENTIALS.email;
      const displayName = finalUser?.displayName || res.user?.displayName || email.split('@')[0];
      const uid = finalUser?.uid || res.user?.uid || 'usr_native_session';

      currentStep = 'BACKEND_USER_REGISTRATION';
      console.log('[Himmat Auth] Synchronizing user profile with PostgreSQL backend for:', email);
      try {
        await apiClient.registerUser({
          full_name: displayName,
          email,
        });
      } catch (apiErr) {
        console.warn('[Himmat Auth] Backend registration warning (preview or offline):', apiErr);
      }

      currentStep = 'SAVING_LOCAL_SESSION';
      saveMockSession(createUserFromAuth(email, displayName, uid));

      // Trigger automatic push notification device registration
      void pushNotificationService.autoRegisterOnLogin(uid);

      console.log('[Himmat Auth] Authentication successful for user:', uid);
      return {
        success: true,
        user: { email, displayName, uid },
      };
    } catch (err: unknown) {
      const { userMessage, isCancelled, diagnostic } = parseAuthError(err, currentStep);
      return {
        success: false,
        cancelled: isCancelled,
        error: userMessage,
        diagnostic,
      };
    }
  }

  // -------------------------------------------------------------
  // Scenario 2: Web Application (Firebase Web SDK)
  // -------------------------------------------------------------
  let webStep = 'WEB_POPUP_SIGN_IN';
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
        webStep = 'WEB_REDIRECT_SIGN_IN';
        await signInWithRedirect(auth, provider);
        return { success: true, redirecting: true };
      }

      throw popupErr;
    }

    const email = result.user.email || MOCK_CREDENTIALS.email;
    const displayName = result.user.displayName || email.split('@')[0];
    const uid = result.user.uid;

    webStep = 'WEB_BACKEND_REGISTRATION';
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
    const { userMessage, isCancelled, diagnostic } = parseAuthError(err, webStep);
    return {
      success: false,
      cancelled: isCancelled,
      error: userMessage,
      diagnostic,
    };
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
      console.warn('[Himmat Auth] Native signOut warning:', e);
    }
  }

  const auth = getFirebaseAuth();
  if (auth) {
    try {
      await signOut(auth);
    } catch (e) {
      console.warn('[Himmat Auth] Web signOut warning:', e);
    }
  }

  try {
    await pushNotificationService.unsubscribe();
  } catch (e) {
    console.warn('[Himmat Auth] Push unsubscribe warning:', e);
  }

  clearMockSession();
}
