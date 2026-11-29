import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './account';
import { hasLocalData, initialState, restoreState } from './model';

// Serialize writes so that an older request cannot finish after a newer save.
let writes = Promise.resolve();

function fingerprint(data) {
  return JSON.stringify(data, (_, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]])) : value);
}

export function useDataSync(userId, state, update) {
  const shared = useMemo(() => state ? restoreState(state) : null, [
    state?.inventory, state?.favorites, state?.meals, state?.checked, state?.prices, state?.activity,
    state?.profile, state?.purchases,
  ]);
  const savedCopy = useRef(null);
  const generation = useRef(0);
  const [status, setStatus] = useState(null);
  const current = userId && status?.id === userId ? status : null;
  const mode = current?.mode;

  function resetLocal() {
    generation.current += 1;
    savedCopy.current = null;
    setStatus(userId ? { id: userId, mode: 'reset' } : null);
    update(initialState);
  }

  function useAccountCopy() {
    if (mode === 'reset') {
      setStatus(null);
      return;
    }
    const { remote, savedAt } = current;
    savedCopy.current = { id: userId, fingerprint: fingerprint(remote) };
    update((local) => ({ ...remote, device: local.device }));
    setStatus({ id: userId, mode: 'ready', savedAt });
  }

  function usePhoneCopy() {
    savedCopy.current = null;
    setStatus({ id: userId, mode: 'ready' });
  }

  useEffect(() => {
    if (!userId) {
      savedCopy.current = null;
      setStatus(null);
      return;
    }
    if (!shared || mode === 'ready' || mode === 'conflict' || (mode === 'reset' && !hasLocalData(shared))) return;
    let active = true;
    const token = generation.current;
    const isCurrent = () => active && generation.current === token;

    async function load() {
      try {
        await writes;
        if (!isCurrent()) return;
        const { data, error } = await supabase.from('user_data')
          .select('data,updated_at').eq('id', userId).maybeSingle();
        if (!isCurrent()) return;
        if (error) throw error;
        if (data) {
          const remote = restoreState(data.data);
          const remoteFingerprint = fingerprint(remote);
          if (hasLocalData(shared) && fingerprint(shared) !== remoteFingerprint) {
            setStatus({ id: userId, mode: 'conflict', remote, savedAt: data.updated_at });
            return;
          }
          savedCopy.current = { id: userId, fingerprint: remoteFingerprint };
          if (!hasLocalData(shared)) update((local) => ({ ...remote, device: local.device }));
        }
        setStatus({ id: userId, mode: 'ready', savedAt: data?.updated_at });
      } catch {
        if (isCurrent()) setStatus({ id: userId, mode, error: true });
      }
    }

    load();
    return () => { active = false; };
  }, [userId, shared, mode, update]);

  useEffect(() => {
    if (!userId || !shared || mode !== 'ready') return;
    let active = true;
    const token = generation.current;
    const isCurrent = () => active && generation.current === token;
    const timer = setTimeout(() => {
      writes = writes.then(async () => {
        if (!isCurrent()) return;
        const copy = fingerprint(shared);
        if (savedCopy.current?.id === userId && savedCopy.current.fingerprint === copy) return;
        const savedAt = new Date().toISOString();
        try {
          const { error } = await supabase.from('user_data')
            .upsert({ id: userId, data: shared, updated_at: savedAt });
          if (error) throw error;
          if (generation.current === token) savedCopy.current = { id: userId, fingerprint: copy };
          if (isCurrent()) setStatus({ id: userId, mode: 'ready', savedAt });
        } catch {
          if (isCurrent()) setStatus({ id: userId, mode: 'ready', error: true });
        }
      });
    }, 2000);

    return () => { active = false; clearTimeout(timer); };
  }, [userId, shared, mode]);

  return { ...current, resetLocal, useAccountCopy, usePhoneCopy };
}
