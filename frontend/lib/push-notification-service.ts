/**
 * Push Notification Service Abstraction for HERShield / Himmat.
 *
 * Supports:
 * 1. Native Capacitor Push Notifications on Android / iOS (@capacitor/push-notifications)
 * 2. Web Push fallback in browser environments
 *
 * Registers device tokens through the authenticated backend (/api/v1/devices/register)
 * which manages Appwrite Messaging Push targets without exposing server API keys.
 */

import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { apiClient } from '@/lib/api-client';

export type NotificationPermissionState = 'not_requested' | 'granted' | 'denied';

export const HIMMAT_INCOMING_PUSH_EVENT = 'himmat:incoming-push';
const DEVICE_TOKEN_STORAGE_KEY = 'hershield_push_device_token';

export interface PushSubscriptionResult {
  success: boolean;
  targetId?: string;
  provider: string;
  error?: string;
  disclaimer?: string;
}

export interface INotificationProvider {
  name: string;
  isSupported(): boolean;
  getPermissionState(): Promise<NotificationPermissionState>;
  requestPermission(): Promise<NotificationPermissionState>;
  registerSubscription(userId?: string): Promise<PushSubscriptionResult>;
  unsubscribe(): Promise<boolean>;
}

let nativeListenersAttached = false;
let pendingRegistrationResolver: ((res: PushSubscriptionResult) => void) | null = null;

export class AppwritePushProvider implements INotificationProvider {
  name = 'AppwritePush';

  constructor() {
    if (typeof window !== 'undefined') {
      this.initNativeListeners();
    }
  }

  private isNative(): boolean {
    return typeof window !== 'undefined' && Capacitor.isNativePlatform();
  }

  /**
   * Attach native push notification listeners early on native mobile platforms
   * so cold-boot / terminated app taps on push notifications are never missed.
   */
  initNativeListeners(): void {
    if (!this.isNative() || nativeListenersAttached) return;
    nativeListenersAttached = true;

    try {
      // Ensure Android high-importance notification channel is registered
      if (Capacitor.getPlatform() === 'android') {
        PushNotifications.createChannel({
          id: 'himmat_emergency_alerts',
          name: 'Himmat Emergency Alerts',
          description: 'High-priority emergency alerts and SOS notifications',
          importance: 5,
          visibility: 1,
          sound: 'default',
          vibration: true,
        }).catch((e) => console.warn('createChannel error:', e));
      }

      void PushNotifications.addListener('registration', async (token) => {
        const platform = Capacitor.getPlatform() === 'ios' ? 'ios' : 'android';
        const disclaimer =
          'Emergency alerts are dispatched via Appwrite Push Notifications and also saved in-app so trusted contacts can always view and respond.';

        try {
          window.localStorage.setItem(DEVICE_TOKEN_STORAGE_KEY, token.value);
          const registered = await apiClient.registerDevice({
            device_token: token.value,
            platform,
            device_label: `${platform}-app`,
          });

          if (pendingRegistrationResolver) {
            pendingRegistrationResolver({
              success: true,
              targetId: registered.appwrite_target_id,
              provider: this.name,
              disclaimer,
            });
            pendingRegistrationResolver = null;
          }
        } catch (err) {
          if (pendingRegistrationResolver) {
            pendingRegistrationResolver({
              success: false,
              provider: this.name,
              error: err instanceof Error ? err.message : 'Backend device registration failed.',
              disclaimer,
            });
            pendingRegistrationResolver = null;
          }
        }
      });

      void PushNotifications.addListener('registrationError', (err) => {
        if (pendingRegistrationResolver) {
          pendingRegistrationResolver({
            success: false,
            provider: this.name,
            error: err?.error || 'Native push registration error.',
            disclaimer:
              'Emergency alerts are dispatched via Appwrite Push Notifications and also saved in-app.',
          });
          pendingRegistrationResolver = null;
        }
      });

      void PushNotifications.addListener('pushNotificationReceived', (notification) => {
        window.dispatchEvent(
          new CustomEvent(HIMMAT_INCOMING_PUSH_EVENT, { detail: notification })
        );
      });

      void PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
        const data = (action?.notification?.data || {}) as Record<string, string>;
        const route =
          data.route || (data.alert_id ? `/alerts?id=${data.alert_id}` : '/dashboard');
        if (typeof window !== 'undefined' && route) {
          window.location.assign(route);
        }
      });
    } catch (err) {
      console.warn('Failed to attach Capacitor push notification listeners:', err);
    }
  }

  isSupported(): boolean {
    if (typeof window === 'undefined') return false;
    if (this.isNative()) return true;
    return 'Notification' in window && 'serviceWorker' in navigator;
  }

  async getPermissionState(): Promise<NotificationPermissionState> {
    if (!this.isSupported()) return 'denied';
    if (this.isNative()) {
      try {
        const perm = await PushNotifications.checkPermissions();
        if (perm.receive === 'granted') return 'granted';
        if (perm.receive === 'denied') return 'denied';
        return 'not_requested';
      } catch {
        return 'not_requested';
      }
    }
    const permission = Notification.permission;
    if (permission === 'granted') return 'granted';
    if (permission === 'denied') return 'denied';
    return 'not_requested';
  }

  async requestPermission(): Promise<NotificationPermissionState> {
    if (!this.isSupported()) {
      return 'denied';
    }

    if (this.isNative()) {
      try {
        const perm = await PushNotifications.requestPermissions();
        if (perm.receive === 'granted') return 'granted';
        if (perm.receive === 'denied') return 'denied';
        return 'not_requested';
      } catch (err) {
        console.warn('Capacitor push permission request error:', err);
        return 'denied';
      }
    }

    try {
      const result = await Notification.requestPermission();
      if (result === 'granted') return 'granted';
      if (result === 'denied') return 'denied';
      return 'not_requested';
    } catch (err) {
      console.warn('Notification permission request error:', err);
      return 'denied';
    }
  }

  /**
   * Automatic device registration workflow for authenticated users.
   * On mobile, requests permission if not yet requested, then registers device with backend & Appwrite.
   */
  async autoRegisterOnLogin(userId?: string): Promise<PushSubscriptionResult | null> {
    if (!this.isSupported()) return null;

    let permission = await this.getPermissionState();
    if (permission === 'not_requested' && this.isNative()) {
      permission = await this.requestPermission();
    }

    if (permission === 'granted') {
      return await this.registerSubscription(userId);
    }
    return null;
  }

  async registerSubscription(userId?: string): Promise<PushSubscriptionResult> {
    const disclaimer =
      'Emergency alerts are dispatched via Appwrite Push Notifications and also saved in-app so trusted contacts can always view and respond.';

    if (!this.isSupported()) {
      return {
        success: false,
        provider: this.name,
        error: 'Push notifications are not supported on this device/browser.',
        disclaimer,
      };
    }

    const permission = await this.getPermissionState();
    if (permission !== 'granted') {
      return {
        success: false,
        provider: this.name,
        error: `Permission is ${permission}. Cannot register push subscription.`,
        disclaimer,
      };
    }

    // 1. Native Capacitor Push Registration (Android / iOS)
    if (this.isNative()) {
      this.initNativeListeners();

      return new Promise<PushSubscriptionResult>((resolve) => {
        let settled = false;

        const finish = (res: PushSubscriptionResult) => {
          if (!settled) {
            settled = true;
            pendingRegistrationResolver = null;
            resolve(res);
          }
        };

        pendingRegistrationResolver = finish;

        const timeout = setTimeout(async () => {
          // If register listener timed out, attempt with stored token if present
          const existingToken = window.localStorage.getItem(DEVICE_TOKEN_STORAGE_KEY);
          if (existingToken) {
            try {
              const platform = Capacitor.getPlatform() === 'ios' ? 'ios' : 'android';
              const registered = await apiClient.registerDevice({
                device_token: existingToken,
                platform,
                device_label: `${platform}-app`,
              });
              finish({
                success: true,
                targetId: registered.appwrite_target_id,
                provider: this.name,
                disclaimer,
              });
              return;
            } catch {
              // fall through to timeout failure
            }
          }
          finish({
            success: false,
            provider: this.name,
            error: 'Timed out waiting for native push token registration.',
            disclaimer,
          });
        }, 8000);

        void PushNotifications.register().catch((err) => {
          clearTimeout(timeout);
          finish({
            success: false,
            provider: this.name,
            error: err instanceof Error ? err.message : 'PushNotifications.register() failed.',
            disclaimer,
          });
        });
      });
    }

    // 2. Web Push Registration
    try {
      let registration: ServiceWorkerRegistration | null = null;
      if ('serviceWorker' in navigator) {
        try {
          registration = await Promise.race([
            navigator.serviceWorker.ready,
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
          ]);
        } catch {
          registration = null;
        }
      }

      const existingSub = registration
        ? await registration.pushManager.getSubscription().catch(() => null)
        : null;
      const webToken = existingSub?.endpoint || `web_push_${userId || 'device'}`;

      window.localStorage.setItem(DEVICE_TOKEN_STORAGE_KEY, webToken);
      const registered = await apiClient.registerDevice({
        device_token: webToken,
        platform: 'web',
        device_label: 'web-browser',
      });

      return {
        success: true,
        targetId: registered.appwrite_target_id,
        provider: this.name,
        disclaimer,
      };
    } catch (err: unknown) {
      return {
        success: false,
        provider: this.name,
        error: err instanceof Error ? err.message : 'Unknown push subscription error',
        disclaimer,
      };
    }
  }

  async sendTestPush() {
    return await apiClient.sendDeviceTestPush();
  }

  async unsubscribe(): Promise<boolean> {
    if (typeof window === 'undefined') return true;
    try {
      const token = window.localStorage.getItem(DEVICE_TOKEN_STORAGE_KEY);
      if (token) {
        await apiClient.unregisterDevice(token).catch(() => undefined);
        window.localStorage.removeItem(DEVICE_TOKEN_STORAGE_KEY);
      }
      return true;
    } catch {
      return false;
    }
  }
}

export const pushNotificationService = new AppwritePushProvider();
