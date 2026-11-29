'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import { Pencil, Plus, Star, Trash2, Users } from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { MOCK_USER } from '@/lib/mock-data';
import { clearMockSession, createUserFromAuth, getMockSession } from '@/lib/auth-storage';
import { getFirebaseAuth } from '@/lib/firebase';
import { apiClient, type ApiContact } from '@/lib/api-client';
import { clearPersistedSession, loadCachedStats, saveCachedStats } from '@/lib/session-db';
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
    name: c.name,
    relationship: c.relationship_type,
    phone: c.phone,
    initials,
    avatarTone: c.is_primary ? 'primary' : tones[idx % tones.length],
    isPrimary: c.is_primary,
  };
}

export default function ContactsPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile>(MOCK_USER);
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [phone, setPhone] = useState('');
  const [isPrimary, setIsPrimary] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    tone: 'success' | 'error';
  } | null>(null);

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
          // Ensure user record exists in PostgreSQL, then retry loading contacts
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
    setName('');
    setRelationship('');
    setPhone('');
    setIsPrimary(false);
  };

  const handleSaveContact = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim() || !relationship.trim() || !phone.trim()) {
      setStatusMessage({
        text: 'Please fill in name, relationship, and phone number.',
        tone: 'error',
      });
      return;
    }

    setIsSaving(true);
    setStatusMessage(null);
    try {
      if (editingId) {
        await apiClient.updateContact(editingId, {
          name: name.trim(),
          relationship_type: relationship.trim(),
          phone: phone.trim(),
          is_primary: isPrimary,
        });
        await loadContactsFromDb();
        setStatusMessage({ text: 'Emergency contact updated in database.', tone: 'success' });
        resetForm();
      } else {
        await apiClient.createContact({
          name: name.trim(),
          relationship_type: relationship.trim(),
          phone: phone.trim(),
          is_primary: isPrimary,
        });
        await loadContactsFromDb();
        setStatusMessage({ text: 'Emergency contact saved to database.', tone: 'success' });
        resetForm();
      }
    } catch (err) {
      setStatusMessage({
        text:
          err instanceof Error
            ? err.message
            : 'Failed to save contact. Make sure you are signed in and the backend is running.',
        tone: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleEdit = (contact: ContactItem) => {
    setEditingId(contact.id);
    setName(contact.name);
    setRelationship(contact.relationship);
    setPhone(contact.phone);
    setIsPrimary(Boolean(contact.isPrimary));
    setStatusMessage(null);
  };

  const handleDelete = async (contactId: string) => {
    try {
      await apiClient.deleteContact(contactId);
      await loadContactsFromDb();
      if (editingId === contactId) resetForm();
      setStatusMessage({ text: 'Emergency contact removed from database.', tone: 'success' });
    } catch (err) {
      setStatusMessage({
        text: err instanceof Error ? err.message : 'Unable to delete contact.',
        tone: 'error',
      });
    }
  };

  const handleLogout = async () => {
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
            Emergency Contacts
          </h1>
          <p className="font-body text-body-lg text-light-on-surface-variant">
            Add and manage the trusted people Himmat can notify during an active safety session.
          </p>
        </section>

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
                {editingId ? 'Edit Contact' : 'Add Contact'}
              </h2>
            </div>

            <form onSubmit={handleSaveContact} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Mom"
                  required
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface px-gutter-md py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/30 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Relationship</span>
                <input
                  type="text"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  placeholder="Mother / Best Friend"
                  required
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface px-gutter-md py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/30 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Phone number</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 234-8910"
                  required
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface px-gutter-md py-2.5 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/30 focus:outline-none"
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
                      : 'Add Contact'}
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
                  Trusted Contacts
                </h2>
                <StatusBadge variant="numeric">{contacts.length}</StatusBadge>
              </div>
            </header>

            {isLoading ? (
              <p className="font-body text-body-md text-light-on-surface-variant py-gutter-lg text-center">
                Loading your emergency contacts...
              </p>
            ) : contacts.length === 0 ? (
              <p className="font-body text-body-md text-light-on-surface-variant py-gutter-lg text-center">
                No emergency contacts added yet. Add your first trusted contact using the form.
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
                        <div className="flex items-center gap-1.5">
                          <span className="font-body text-title-md text-light-on-surface">
                            {contact.name}
                          </span>
                          {contact.isPrimary && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container text-label-sm">
                              <Star className="w-3 h-3" aria-hidden="true" />
                              Primary
                            </span>
                          )}
                        </div>
                        <span className="font-body text-body-md text-light-on-surface-variant">
                          {contact.relationship} ·{' '}
                          <span className="font-mono text-mono-sm tabular-nums">
                            {contact.phone}
                          </span>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-gutter-xs pl-14 sm:pl-0">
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
