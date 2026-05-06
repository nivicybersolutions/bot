import { Clock, CheckCircle, XCircle, Search, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { formatDistanceToNow } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

interface SearchRecord {
  id: string;
  query: string;
  module: string;
  action: string;
  status: string;
  created_at: string;
}

const maskTarget = (query: string) => {
  if (!query) return '***';
  if (query.includes('@') && query.includes('.')) {
    const [u, domain] = query.split('@');
    return u.length > 2 ? `${u.substring(0, 2)}***@${domain}` : `***@${domain}`;
  }
  if (query.includes('@')) {
    const [handle, provider] = query.split('@');
    return handle.length > 2 ? `${handle.substring(0, 2)}***@${provider}` : `***@${provider}`;
  }
  const cleanPhone = query.replace(/\D/g, '');
  if (cleanPhone.length >= 10) {
    return `${cleanPhone.substring(0, 2)}XXXXXX${cleanPhone.substring(cleanPhone.length - 2)}`;
  }
  if (/^[A-Z]{2}\s?\d{1,2}\s?[A-Z]{1,2}\s?\d{4}$/i.test(query)) {
    const clean = query.replace(/\s/g, '');
    return `${clean.substring(0, 4)}***${clean.substring(clean.length - 2)}`;
  }
  if (query.length <= 2) return '*'.repeat(query.length);
  if (query.length > 6) return query.substring(0, 3) + '****' + query.substring(query.length - 2);
  return query.substring(0, 2) + '***';
}

export function RecentSearches() {
  const { user } = useAuth();

  const { data: searches, isLoading: loading, refetch } = useQuery({
    queryKey: ['recent-searches', user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('search_history')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(5);

      if (error) throw error;
      return data || [];
    },
    enabled: !!user,
    staleTime: 15000,
  });

  useEffect(() => {
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refetch();
      }
    }, 30000);
    return () => clearInterval(intervalId);
  }, [refetch]);

  const searchList = searches || [];

  return (
    <div className="mt-2">
      <h3 className="text-[11px] font-black text-muted-foreground uppercase tracking-[0.2em] mb-3 ml-2 opacity-50">Log: Historical Intelligence</h3>
      <div className="glass-panel-subtle rounded-[2rem] overflow-hidden border border-white/5 min-h-[100px]">
        {loading && searchList.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 gap-3">
             <Loader2 className="w-6 h-6 text-primary animate-spin opacity-20" />
             <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">Syncing Matrix...</p>
          </div>
        ) : searchList.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 gap-2">
             <Search className="w-6 h-6 text-muted-foreground opacity-20" />
             <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">No records detected</p>
          </div>
        ) : searchList.map((s: SearchRecord) => (
          <div key={s.id} className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.03] last:border-0 hover:bg-white/[0.02] transition-all group cursor-default">
            <div className="flex items-center gap-4">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${s.status === "success" ? 'bg-success/10' : s.status === 'no_data' ? 'bg-amber-500/10' : 'bg-destructive/10'}`}>
                {s.status === "success" ? <CheckCircle className="w-3.5 h-3.5 text-success" /> : s.status === 'no_data' ? <Search className="w-3.5 h-3.5 text-amber-500" /> : <XCircle className="w-3.5 h-3.5 text-destructive" />}
              </div>
              <div>
                <p className="text-[11px] font-mono font-bold text-foreground tracking-tighter group-hover:text-primary transition-colors">{maskTarget(s.query)}</p>
                <p className="text-[9px] text-muted-foreground uppercase font-black tracking-widest opacity-60">{s.module} <span className="text-[7px] opacity-40 px-1">/</span> {s.action}</p>
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
               <div className="flex items-center gap-1.5 text-[9px] text-muted-foreground font-bold uppercase tracking-tighter">
                 <Clock className="w-2.5 h-2.5" />
                 {formatDistanceToNow(new Date(s.created_at), { addSuffix: true }).toUpperCase()}
               </div>
               <div className={`text-[7px] font-black uppercase tracking-[0.2em] ${s.status === 'success' ? 'text-success/60' : s.status === 'no_data' ? 'text-amber-500/60' : 'text-destructive/60'}`}>
                 {s.status === 'success' ? 'COMPLETED' : s.status === 'no_data' ? 'NO DATA' : 'FAILED'}
               </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}