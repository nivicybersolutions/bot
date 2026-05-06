// TODO(FOCUS-FIX): Re-enable once the root cause of the window-focus UI hang is fully resolved in the Supabase/React-Query layer.
export function useAppRefresh() {
  // Returns a constant 0 to disable periodic/focus-based re-fetching globally.
  return 0; 
}
