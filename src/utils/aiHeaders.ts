/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { auth } from '../firebase';

let memoryGuestId: string | null = null;

function getOrCreateGuestSessionId(): string {
  const storageKey = 'paper_market_guest_session_id';
  try {
    const existing = localStorage.getItem(storageKey);
    if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) {
      return existing;
    }
    const generated = `pm_guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(storageKey, generated);
    return generated;
  } catch {
    if (!memoryGuestId) {
      memoryGuestId = `pm_guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    }
    return memoryGuestId;
  }
}

/**
 * Builds authenticated headers for backend AI routes:
 * - Attaches Firebase ID token (`Authorization: Bearer <token>`) when signed in.
 * - Attaches explicit guest session header when operating in Local Guest Mode.
 */
export async function getAiRequestHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  try {
    if (auth.currentUser) {
      const token = await auth.currentUser.getIdToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
        return headers;
      }
    }
  } catch (err) {
    console.warn('Could not obtain Firebase ID token; falling back to guest header if applicable.', err);
  }

  headers['X-Paper-Market-Guest'] = getOrCreateGuestSessionId();
  return headers;
}
