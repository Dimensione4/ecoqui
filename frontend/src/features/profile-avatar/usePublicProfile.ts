'use client';

import { useCallback, useEffect, useState } from 'react';
import { browserProfileApi, type PublicProfile } from '@/lib/api';

export type ProfileLoadStatus = 'loading' | 'ready' | 'error';
export type ProfileSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/** Carica il profilo pubblico (GET /v1/me/profile) e lo salva (PUT). `enabled` = utente collegato. */
export function usePublicProfile(enabled: boolean) {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [status, setStatus] = useState<ProfileLoadStatus>('loading');
  const [saveStatus, setSaveStatus] = useState<ProfileSaveStatus>('idle');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    browserProfileApi
      .get(controller.signal)
      .then((value) => {
        setProfile(value);
        setStatus('ready');
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus('error');
      });
    return () => controller.abort();
  }, [enabled, attempt]);

  const save = useCallback(async (next: PublicProfile) => {
    setSaveStatus('saving');
    try {
      const saved = await browserProfileApi.update(next);
      setProfile(saved);
      setSaveStatus('saved');
      return true;
    } catch {
      setSaveStatus('error');
      return false;
    }
  }, []);

  return {
    profile,
    status,
    saveStatus,
    save,
    reload: () => {
      setStatus('loading');
      setAttempt((n) => n + 1);
    },
  };
}
