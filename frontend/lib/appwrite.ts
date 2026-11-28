/**
 * Appwrite Web Client configuration for HERShield PWA.
 * Safe for client-side execution; uses public environment variables only.
 */

import { Client, Account, Messaging } from 'appwrite';

const APPWRITE_ENDPOINT =
  process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || 'https://cloud.appwrite.io/v1';
const APPWRITE_PROJECT_ID =
  process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID || 'hershield-safety-app';

let clientInstance: Client | null = null;
let accountInstance: Account | null = null;
let messagingInstance: Messaging | null = null;

export function isAppwriteConfigured(): boolean {
  return (
    Boolean(APPWRITE_PROJECT_ID) &&
    APPWRITE_PROJECT_ID !== 'YOUR_APPWRITE_PROJECT_ID_HERE' &&
    !APPWRITE_PROJECT_ID.includes('PLACEHOLDER')
  );
}

export function getAppwriteClient(): Client {
  if (!clientInstance) {
    clientInstance = new Client();
    clientInstance
      .setEndpoint(APPWRITE_ENDPOINT)
      .setProject(APPWRITE_PROJECT_ID);
  }
  return clientInstance;
}

export function getAppwriteAccount(): Account {
  if (!accountInstance) {
    accountInstance = new Account(getAppwriteClient());
  }
  return accountInstance;
}

export function getAppwriteMessaging(): Messaging {
  if (!messagingInstance) {
    messagingInstance = new Messaging(getAppwriteClient());
  }
  return messagingInstance;
}

export const appwriteConfig = {
  endpoint: APPWRITE_ENDPOINT,
  projectId: APPWRITE_PROJECT_ID,
  pushProviderId: process.env.NEXT_PUBLIC_APPWRITE_PUSH_PROVIDER_ID || 'hershield-push-provider',
};
