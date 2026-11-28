import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
/** Runs fn(value) when ?key=value is in the URL, then removes it (used by the header "+ New" menu and dashboard links). */
export function useUrlParam(key: string, fn: (v: string) => void) {
  const [sp, setSp] = useSearchParams(); const v = sp.get(key);
  useEffect(() => { if (v) { fn(v); const n = new URLSearchParams(sp); n.delete(key); setSp(n, { replace: true }); } }, [v]);
}
