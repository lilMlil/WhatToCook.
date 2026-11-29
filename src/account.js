import 'react-native-url-polyfill/auto';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, processLock } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const validUrl = url && !url.includes('YOUR-PROJECT')
  && /^(https:\/\/[^\s/]+|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)\/?$/.test(url);

export const supabase = validUrl && key?.startsWith('sb_publishable_') && key !== 'sb_publishable_...'
  ? createClient(url, key, {
    auth: {
      storage: AsyncStorage,
      storageKey: 'whattocook.auth.v1',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: Platform.OS === 'web',
      lock: processLock,
    },
  })
  : null;

export async function isOnWaitlist(userId) {
  const { data, error } = await supabase.from('waitlist')
    .select('user_id').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return !!data;
}

export const avatarPath = (id) => `${id}/avatar.jpg`;

async function photoUrl(path) {
  if (!path) return null;
  const { data, error } = await supabase.storage.from('avatars').createSignedUrl(path, 900);
  if (error) throw error;
  return data.signedUrl;
}

export function useAccount() {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(!supabase);
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const user = session?.user;
  const id = user?.id;
  const [subscription, setSubscription] = useState(null);
  const entitlement = subscription?.id === id ? subscription?.data : null;

  useEffect(() => {
    setSubscription(null);
    if (!id) return;
    let active = true;
    async function loadSubscription() {
      try {
        const { data, error } = await supabase.from('subscriptions')
          .select('plan,expires_at').eq('user_id', id).maybeSingle();
        if (active) setSubscription({ id, data: error ? null : data });
      } catch {
        if (active) setSubscription(null);
      }
    }
    loadSubscription();
    const foreground = AppState.addEventListener('change', (status) => {
      if (status === 'active') loadSubscription();
    });
    return () => { active = false; foreground.remove(); };
  }, [id]);

  useEffect(() => {
    if (!entitlement?.expires_at) return;
    const remaining = Date.parse(entitlement.expires_at) - Date.now();
    if (!(remaining > 0)) return;
    let timer;
    function expire() {
      const delay = Date.parse(entitlement.expires_at) - Date.now();
      if (delay <= 0) setSubscription(null);
      else timer = setTimeout(expire, Math.min(delay, 2147483647));
    }
    expire();
    return () => clearTimeout(timer);
  }, [entitlement]);

  const current = profile?.id === id ? profile : null;
  const avatar = current?.avatar_url;

  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setReady(true);
    });
    if (Platform.OS === 'web') return () => subscription.unsubscribe();
    const foreground = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        supabase.auth.startAutoRefresh();
        setRevision((value) => value + 1);
      } else supabase.auth.stopAutoRefresh();
    });
    if (AppState.currentState === 'active') supabase.auth.startAutoRefresh();
    return () => {
      foreground.remove();
      subscription.unsubscribe();
      supabase.auth.stopAutoRefresh();
    };
  }, []);

  useEffect(() => {
    if (!id) {
      setProfile(null);
      setError('');
      return;
    }
    let active = true;
    setError('');
    supabase.from('profiles').select('id,name,avatar_url').eq('id', id).maybeSingle()
      .then(({ data, error: failure }) => {
        if (!active) return;
        if (failure) setError('profileError');
        else setProfile(data ?? { id, name: '', avatar_url: null, missing: true });
      }).catch(() => { if (active) setError('profileError'); });
    return () => { active = false; };
  }, [id]);

  const [photo, setPhoto] = useState(null);
  useEffect(() => {
    if (!id || avatar !== avatarPath(id)) {
      setPhoto(null);
      return;
    }
    let active = true;
    async function refresh() {
      try {
        const url = await photoUrl(avatar);
        if (active) setPhoto({ id, url });
      } catch {
        if (active) setPhoto(null);
      }
    }
    refresh();
    const timer = setInterval(refresh, 10 * 60 * 1000);
    return () => { active = false; clearInterval(timer); };
  }, [id, avatar, revision]);

  async function saveProfile(fields) {
    const { data, error } = await supabase.from('profiles').upsert({ id, ...fields })
      .select('id,name,avatar_url').single();
    if (error) throw error;
    setProfile(data);
  }

  async function updateAvatar(path) {
    const { data, error } = await supabase.from('profiles').update({ avatar_url: path }).eq('id', id)
      .select('id,name,avatar_url').single();
    if (error) throw error;
    setProfile(data);
  }

  async function savePhoto(bytes) {
    if (current.missing) {
      const { error } = await supabase.from('profiles').upsert({
        id, name: user.user_metadata?.name ?? '',
      }, { ignoreDuplicates: true });
      if (error) throw error;
    }
    const path = avatarPath(id);
    const { error } = await supabase.storage.from('avatars').upload(path, bytes, {
      upsert: true, contentType: 'image/jpeg', cacheControl: '0',
    });
    if (error) throw error;
    await updateAvatar(path);
    setRevision((value) => value + 1);
  }

  async function removePhoto() {
    const bucket = supabase.storage.from('avatars');
    const { data, error } = await bucket.remove([avatarPath(id)]);
    if (error) throw error;
    if (!data?.length) {
      const { data: files, error: listError } = await bucket.list(id, { search: 'avatar.jpg' });
      if (listError || files?.some((file) => file.name === 'avatar.jpg')) {
        throw listError ?? new Error('Avatar was not deleted');
      }
    }
    await updateAvatar(null);
  }

  async function joinWaitlist() {
    if (!id) throw new Error('Not signed in');
    const { error } = await supabase.from('waitlist').insert({ user_id: id, feature: 'general' });
    if (error && error.code !== '23505') throw error;
  }

  async function deleteAccount() {
    if (!current) throw new Error('Profile not loaded');
    if (current.avatar_url) await removePhoto();
    const { error } = await supabase.rpc('delete_my_account');
    if (error) throw error;
    const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
    if (signOutError) throw signOutError;
  }

  return {
    ready, user, subscription: entitlement, profile: current, error, saveProfile, savePhoto, removePhoto, deleteAccount, joinWaitlist,
    photo: avatar && photo?.id === id ? photo?.url : null,
  };
}
