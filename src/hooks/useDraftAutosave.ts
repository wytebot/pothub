import { useEffect, useRef, useState } from 'react';
import { delMeta, getMeta, setMeta } from '../storage/db';

/** Durable non-secret drafts in IndexedDB. Never use this hook for passwords, tokens, or signing material. */
export function useDraftAutosave<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);
  const dirty = useRef(false);
  const [cleared, setCleared] = useState(false);
  const initialRef = useRef(initial);
  useEffect(() => { initialRef.current = initial; }, [initial]);
  useEffect(() => {
    let live = true;
    setLoaded(false);
    dirty.current = false;
    setCleared(false);
    getMeta<Partial<T>>(key).then(async saved => {
      if (!live) return;
      if (saved && !dirty.current) setValue({ ...initialRef.current, ...saved } as T);
      else if (!saved && !dirty.current) {
        // One-time migration of older non-secret drafts from localStorage into IndexedDB.
        try { const raw = localStorage.getItem(key); if (raw) { const legacy = JSON.parse(raw) as Partial<T>; if (live) setValue({ ...initialRef.current, ...legacy } as T); await setMeta(key, legacy); localStorage.removeItem(key); } } catch { /* preserve the form if old storage is malformed or unavailable */ }
      }
      if (live) setLoaded(true);
    }).catch(() => { if (live) setLoaded(true); });
    return () => { live = false; };
  }, [key]);
  useEffect(() => {
    if (!loaded || cleared) return;
    setMeta(key, value).catch(() => { /* form remains usable if local persistence is unavailable */ });
  }, [key, value, loaded, cleared]);
  const update = (next: T | ((current: T) => T)) => {
    dirty.current = true;
    setCleared(false);
    setValue(current => typeof next === 'function' ? (next as (current: T) => T)(current) : next);
  };
  const clearDraft = () => {
    dirty.current = true;
    setCleared(true);
    void delMeta(key).catch(() => {});
    setValue(initialRef.current);
  };
  return [value, update, clearDraft, loaded] as const;
}
