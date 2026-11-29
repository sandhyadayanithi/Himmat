'use client';

import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';

export function PwaRegister() {
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      process.env.NODE_ENV !== 'production' ||
      Capacitor.isNativePlatform() ||
      !('serviceWorker' in navigator)
    ) {
      return;
    }

    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration is best-effort
    });
  }, []);

  return null;
}
