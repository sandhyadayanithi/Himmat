'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import { Bell, Pencil, Plus, Send, Star, Trash2, Users, X } from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { MOCK_USER } from '@/lib/mock-data';
import { clearMockSession, createUserFromAuth, getMockSession } from '@/lib/auth-storage';
import { getFirebaseAuth } from '@/lib/firebase';
import { apiClient, type ApiContact } from '@/lib/api-client';
import { clearPersistedSession, loadCachedStats, saveCachedStats } from '@/lib/session-db';
import { pushNotificationService } from '@/lib/push-notification-service';
import type { EmergencyContact, UserProfile } from '@/types/hershield';

interface ContactItem extends EmergencyContact {
  isPrimary?: boolean;
}

function toContactItem(c: ApiContact, idx: number): ContactItem {
  const parts = c.name.trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : c.name.slice(0, 2).toUpperCase();
  const tones: EmergencyContact['avatarTone'][] = ['primary', 'secondary', 'neutral'];
  return {
    id: c.id,
    contact_user_id: c.contact_user_id,
    name: c.name,
    email: c.email,
    relationship: c.relationship_type,
    phone: c.phone,
    initials,
    avatarTone: c.is_primary ? 'primary' : tones[idx % tones.length],
    isPrimary: c.is_primary,
  };
}

function ContactsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const emailInputRef = useRef<HTMLInputElement>(null);
  const [guidanceBanner, setGuidanceBanner] = useState<string | null>(null);

  const [user, setUser] = useState<UserProfile>(MOCK_USER);
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [relationship, setRelationship] = useState('');
  const [isPrimary, setIsPrimary] = useState(false);
  const [testingContactId, setTestingContactId] = useState<string | null>(null);
  const [testPushFeedback, setTestPushFeedback] = useState<
    Record<string, { tone: 'success' | 'warning' | 'error'; text: string }>
  >({});
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    tone: 'success' | 'error';
  } | null>(null);

  // Handle redirect from SOS when zero trusted contacts exist
  useEffect(() => {
    const reason = searchParams.get('reason');
    let bannerText: string | null = null;

    if (reason === 'no_contacts') {
      bannerText =
        "You haven't added any trusted contacts yet. Add someone you trust so Himmat can notify them during an emergency.";
    } else if (typeof window !== 'undefined') {
      bannerText = sessionStorage.getItem('himmat_contacts_banner');
    }

    if (bannerText) {
      setGuidanceBanner(bannerText);
      try {
        sessionStorage.removeItem('himmat_contacts_banner');
      } catch {
        // Ignore storage errors
      }

      // Make the add-contact functionality immediately accessible
      setTimeout(() => {
        emailInputRef.current?.focus();
        emailInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 250);
    }
  }, [searchParams]);

  const loadContactsFromDb = async () => {
    const list = await apiClient.listContacts();
    setContacts(list.map(toContactItem));
    setStatusMessage(null);
    const cached = loadCachedStats();
    if (cached) {
      saveCachedStats({
        ...cached,
        contacts_count: list.length,
      });
    }
  };

  useEffect(() => {
    setUser(getMockSession());
    const auth = getFirebaseAuth();
    if (!auth) {
      setIsLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (fbUser: FirebaseUser | null) => {
      try {
        if (!fbUser) {
          setContacts([]);
          setIsLoading(false);
          return;
        }
        const displayName = fbUser.displayName || fbUser.email?.split('@')[0] || MOCK_USER.name;
        setUser(createUserFromAuth(fbUser.email || MOCK_USER.email, displayName));

        try {
          await loadContactsFromDb();
        } catch {
          await apiClient.registerUser({
            full_name: displayName,
            email: fbUser.email || undefined,
          });
          await loadContactsFromDb();
        }
      } catch (err) {
        setStatusMessage({
          text:
            err instanceof Error
              ? err.message
              : 'Unable to load emergency contacts from database.',
          tone: 'error',
        });
      } finally {
        setIsLoading(false);
      }
    });
    return () => unsub();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setEmail('');
    setRelationship('');
    setIsPrimary(false);
  };

  const handleSaveContact = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if ((!editingId && !email.trim()) || !relationship.trim()) {
      setStatusMessage({
        text: 'Please enter a registered Himmat email address and relationship.',
        tone: 'error',
      });
      return;
    }

    setIsSaving(true);
    setStatusMessage(null);
    try {
      if (editingId) {
        await apiClient.updateContact(editingId, {
          relationship_type: relationship.trim(),
          is_primary: isPrimary,
        });
        await loadContactsFromDb();
        setStatusMessage({ text: 'Trusted contact updated.', tone: 'success' });
        resetForm();
      } else {
        await apiClient.createContact({
          email: email.trim().toLowerCase(),
          relationship_type: relationship.trim(),
          is_primary: isPrimary,
        });
        await loadContactsFromDb();
        setStatusMessage({
          text: 'Trusted Himmat user linked and saved to your contacts.',
          tone: 'success',
        });
        resetForm();
      }
    } catch (err) {
      setStatusMessage({
        text:
          err instanceof Error
            ? err.message
            : 'Failed to link contact. Ensure the email belongs to a registered Himmat user.',
        tone: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleEdit = (contact: ContactItem) => {
    setEditingId(contact.id);
    setEmail(contact.email || '');
    setRelationship(contact.relationship);
    setIsPrimary(Boolean(contact.isPrimary));
    setStatusMessage(null);
  };

  const handleDelete = async (contactId: string) => {
    try {
      await apiClient.deleteContact(contactId);
      await loadContactsFromDb();
      if (editingId === contactId) resetForm();
      setStatusMessage({ text: 'Trusted contact removed.', tone: 'success' });
    } catch (err) {
      setStatusMessage({
        text: err instanceof Error ? err.message : 'Unable to delete contact.',
        tone: 'error',
      });
    }
  };

  const handleTestPush = async (contact: ContactItem) => {
    setTestingContactId(contact.id);
    setTestPushFeedback((prev) => ({
      ...prev,
      [contact.id]: { tone: 'warning', text: 'Sending test push notification...' },
    }));

    try {
      const res = await apiClient.sendTestPush(contact.id);
      if (!res.success || res.status === 'FAILED' || res.status === 'NO_DEVICES') {
        setTestPushFeedback((prev) => ({
          ...prev,
          [contact.id]: {
            tone: res.status === 'NO_DEVICES' ? 'warning' : 'error',
            text: res.error_message || 'Test push could not be sent.',
          },
        }));
        return;
      }

      if (res.status === 'QUEUED') {
        setTestPushFeedback((prev) => ({
          ...prev,
          [contact.id]: {
            tone: 'warning',
            text: `Push notification queued by Appwrite (${res.devices_targeted || 1} device).`,
          },
        }));
      } else {
        setTestPushFeedback((prev) => ({
          ...prev,
          [contact.id]: {
            tone: 'success',
            text: `Test push sent to ${contact.name} (${res.devices_targeted || 1} device).`,
          },
        }));
      }
    } catch (err) {
      setTestPushFeedback((prev) => ({
        ...prev,
        [contact.id]: {
          tone: 'error',
          text: err instanceof Error ? err.message : 'Unable to send test push.',
        },
      }));
    } finally {
      setTestingContactId(null);
    }
  };

  const handleLogout = async () => {
    await pushNotificationService.unsubscribe();
    const auth = getFirebaseAuth();
    if (auth) await signOut(auth).catch(() => undefined);
    clearMockSession();
    await clearPersistedSession();
    router.push('/auth');
  };

  return (
    <div className="min-h-screen flex flex-col bg-paper-grid">
      <Header user={user} onLogout={handleLogout} />

      <main className="flex-1 w-full max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg py-gutter-lg sm:py-gutter-xl flex flex-col gap-gutter-xl">
        <section className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-display-lg-mobile sm:text-display-lg text-light-on-surface">
            Trusted Contacts
          </h1>
          <p className="font-body text-body-lg text-light-on-surface-variant">
            Link registered Himmat users by email so they receive instant push & in-app SOS alerts.
          </p>
        </section>

        {/* SOS Zero Contacts Guidance Banner */}
        {guidanceBanner && (
          <div
            role="alert"
            className="rounded-xl border-2 border-[#1E1E1E] bg-pastel-butter p-4 shadow-editorial flex items-start justify-between gap-3 text-[#1E1E1E] animate-in fade-in"
          >
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-lg bg-pineapple-yellow border-2 border-[#1E1E1E] flex items-center justify-center shrink-0">
                <Users className="w-5 h-5 text-[#1E1E1E]" aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="font-serif font-bold text-base sm:text-lg text-[#1E1E1E]">
                  Add Trusted Contacts to Enable SOS
                </h3>
                <p className="font-body text-sm text-[#1E1E1E] leading-relaxed">
                  {guidanceBanner}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setGuidanceBanner(null)}
              className="text-[#1E1E1E] hover:opacity-70 p-1 rounded cursor-pointer shrink-0"
              aria-label="Dismiss message"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {statusMessage && (
          <div
            role="status"
            className={`rounded-md border px-gutter-md py-3 font-body text-body-md ${
              statusMessage.tone === 'error'
                ? 'bg-danger-tint border-danger text-on-danger'
                : 'bg-success-tint border-light-secondary text-on-success-tint'
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-start">
          {/* Contact Form */}
          <Card variant="outlined" className="p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <span className="w-8 h-8 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center">
                <Plus className="w-4 h-4" aria-hidden="true" />
              </span>
              <h2 className="font-body text-title-lg text-light-on-surface">
                {editingId ? 'Edit Trusted Contact' : 'Add Trusted Contact'}
              </h2>
            </div>

            <form onSubmit={handleSaveContact} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">
                  Registered Himmat Email
                </span>
                <input
                  ref={emailInputRef}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="trusted.friend@example.com"
                  required
                  disabled={Boolean(editingId)}
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface px-gutter-md py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/30 focus:outline-none disabled:opacity-60"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Relationship</span>
                <input
                  type="text"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  placeholder="Sister / Best Friend / Parent"
                  required
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface px-gutter-md py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/30 focus:outline-none"
                />
              </label>

              <label className="flex items-center gap-gutter-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrimary}
                  onChange={(e) => setIsPrimary(e.target.checked)}
                  className="rounded border-light-outline text-light-primary focus:ring-light-primary"
                />
                <span className="font-body text-body-md text-light-on-surface">
                  Mark as primary contact
                </span>
              </label>

              <div className="flex items-center gap-gutter-sm">
                <Button type="submit" variant="primary" fullWidth disabled={isSaving}>
                  {isSaving
                    ? 'Saving...'
                    : editingId
                      ? 'Save Changes'
                      : 'Add Trusted User'}
                </Button>
                {editingId && (
                  <Button type="button" variant="secondary" onClick={resetForm}>
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          </Card>

          {/* Contacts List */}
          <Card variant="outlined" className="lg:col-span-2 p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <Users className="w-5 h-5 text-light-on-surface-variant" aria-hidden="true" />
                <h2 className="font-body text-title-lg text-light-on-surface">
                  Trusted Connections
                </h2>
                <StatusBadge variant="numeric">{contacts.length}</StatusBadge>
              </div>
            </header>

            {isLoading ? (
              <p className="font-body text-body-md text-light-on-surface-variant py-gutter-lg text-center">
                Loading your trusted contacts...
              </p>
            ) : contacts.length === 0 ? (
              <p className="font-body text-body-md text-light-on-surface-variant py-gutter-lg text-center">
                No trusted contacts linked yet. Enter a registered Himmat user&apos;s email to connect.
              </p>
            ) : (
              <div className="divide-y divide-light-outline-variant">
                {contacts.map((contact) => (
                  <div
                    key={contact.id}
                    className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm"
                  >
                    <div className="flex items-center gap-gutter-md">
                      <div className="w-10 h-10 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center font-body text-label-lg shrink-0">
                        {contact.initials}
                      </div>
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-body text-title-md text-light-on-surface font-semibold">
                            {contact.name}
                          </span>
                          {contact.isPrimary && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container text-label-sm">
                              <Star className="w-3 h-3" aria-hidden="true" />
                              Primary
                            </span>
                          )}
                          {!contact.contact_user_id && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-semibold">
                              <Bell className="w-3 h-3" aria-hidden="true" />
                              Unlinked legacy contact
                            </span>
                          )}
                        </div>
                        <span className="font-body text-body-md text-light-on-surface-variant">
                          {contact.relationship}
                          {contact.email ? ` · ${contact.email}` : ''}
                        </span>
                        {testPushFeedback[contact.id] && (
                          <span
                            className={`mt-1 text-xs font-body font-semibold ${
                              testPushFeedback[contact.id].tone === 'success'
                                ? 'text-on-success-tint'
                                : testPushFeedback[contact.id].tone === 'warning'
                                ? 'text-amber-800'
                                : 'text-danger'
                            }`}
                          >
                            {testPushFeedback[contact.id].text}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-gutter-xs pl-14 sm:pl-0">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={testingContactId === contact.id || !contact.contact_user_id}
                        onClick={() => void handleTestPush(contact)}
                        aria-label={`Send Test Push to ${contact.name}`}
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {testingContactId === contact.id ? 'Sending...' : 'Test Push'}
                        </span>
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleEdit(contact)}
                        aria-label={`Edit ${contact.name}`}
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(contact.id)}
                        aria-label={`Delete ${contact.name}`}
                        className="text-danger hover:bg-danger-tint"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </main>
    </div>
  );
}

export default function ContactsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-paper-grid" />}>
      <ContactsContent />
    </Suspense>
  );
}
