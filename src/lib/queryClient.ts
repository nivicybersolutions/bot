import { QueryClient } from '@tanstack/react-query';
import { ensureFreshSession } from './supabase';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: true, // Re-enabled with fresh session protection
      retry: (failureCount, error: any) => {
        // Don't retry auth errors - they need a fresh session, not retries
        if (error?.status === 401 || error?.status === 403) return false;
        return failureCount < 1;
      },
      staleTime: 60000, // 60s stale time to ensure stability across navigation
    },
  },
});

/** 
 * Wrapper for query functions to ensure a valid session exists before execution.
 * Prevents the "loading forever" bug on tab switch / window focus.
 */
export async function withFreshSession<T>(queryFn: () => Promise<T>): Promise<T> {
  const session = await ensureFreshSession();
  if (!session) {
    throw Object.assign(new Error('NO_SESSION'), { status: 401 });
  }
  return queryFn();
}
