import { useState, useEffect } from 'react';

export function useAppRefresh() {
  const [lastRefreshed, setLastRefreshed] = useState(Date.now());
  useEffect(() => {
    const handler = () => setLastRefreshed(Date.now());
    window.addEventListener('app-focus-refresh', handler);
    return () => window.removeEventListener('app-focus-refresh', handler);
  }, []);
  return lastRefreshed;
}
