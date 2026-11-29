import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './account';
import { hasLocalData, restoreState } from './model';

// Serialize writes so that an older request cannot finish after a newer save.
let writes = Promise.resolve();

export function useDataSync(userId, state, update) {
  const shared = useMemo(() => state ? restoreState(state) : null, [
    state?.inventory, state?.favorites, state?.meals, state?.checked, state?.prices, state?.activity,
    state?.profile, state?.purchases,
  ]);
  const restored = useRef(null);
  const [status, setStatus] = useState(null);
  const current = status?.id === userId ? status : null;
  const ready = current?.ready === true;

  useEffect(() => {
    if (!userId) {
      restored.current = null;
      setStatus(null);
      return;
    }
    if (!state || ready) return;
    let active = true;

    async function load() {
      try {
        await writes;
        if (!active) return;
        const { data, error } = await supabase.from('user_data')
          .select('data,updated_at').eq('id', userId).maybeSingle();
        if (!active) return;
        if (error) throw error;
        if (data && !hasLocalData(state)) {
          const snapshot = { ...restoreState(data.data), device: state.device };
          restored.current = snapshot;
          update((local) => hasLocalData(local) ? local
            : local.device === snapshot.device ? snapshot : { ...snapshot, device: local.device });
        }
        setStatus({ id: userId, ready: true, savedAt: data?.updated_at });
      } catch {
        if (active) setStatus({ id: userId, error: true });
      }
    }

    load();
    return () => { active = false; };
  }, [userId, state, ready, update]);

  useEffect(() => {
    if (!userId || !shared || !ready || state === restored.current) return;
    let active = true;
    const timer = setTimeout(() => {
      writes = writes.then(async () => {
        if (!active) return;
        const savedAt = new Date().toISOString();
        try {
          const { error } = await supabase.from('user_data')
            .upsert({ id: userId, data: shared, updated_at: savedAt });
          if (error) throw error;
          if (active) setStatus({ id: userId, ready: true, savedAt });
        } catch {
          if (active) setStatus({ id: userId, ready: true, error: true });
        }
      });
    }, 2000);

    return () => { active = false; clearTimeout(timer); };
  }, [userId, shared, ready]);

  return current;
}
