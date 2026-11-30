import { useEffect, useState } from 'react';
/** Durable, non-secret form draft. Secrets/passwords/tokens must never be passed to this hook. */
export function useDraftAutosave<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try { const raw = localStorage.getItem(key); return raw ? { ...initial, ...JSON.parse(raw) } : initial; } catch { return initial; }
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable/quota; form still works */ } }, [key, value]);
  const clearDraft = () => { try { localStorage.removeItem(key); } catch {} setValue(initial); };
  return [value, setValue, clearDraft] as const;
}
