import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { 
  User, Mail, Phone, Shield, Clock, Database, 
  FileText, Download, ArrowLeft, Loader2, 
  Activity, Zap, CreditCard, Calendar, 
  ExternalLink, ShieldCheck, ShieldAlert
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { getRoleFromLevel } from "@/lib/utils";
import { toast } from "sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: string;
  level: number;
  status: string;
  created_at?: string | null;
  id_proof_url?: string;
  id_proof_drive_id?: string;
  last_login?: string;
  credits?: number;
}

interface SearchHistory {
  id: string;
  query: string;
  module: string;
  created_at: string;
  latency: number;
  ip_address: string;
}

interface Transaction {
  id: string;
  amount: number;
  type: 'credit' | 'debit' | 'admin_grant' | 'manual_debit';
  description: string;
  created_at: string;
}

const SafeIdentityProofImage = ({ url }: { url: string }) => {
  const [hasError, setHasError] = useState(false);
  
  if (hasError) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 w-full">
        <p className="text-[10px] font-black text-white/40 uppercase tracking-widest">Image Load Failed</p>
        <a href={url} target="_blank" rel="noreferrer" className="px-6 py-2 bg-primary text-black text-[9px] font-black uppercase tracking-widest rounded-xl">Open Original</a>
      </div>
    );
  }

  return (
    <img 
      src={url} 
      alt="Verification document" 
      className="w-full max-h-[500px] object-contain p-4 transition-all hover:scale-105"
      onError={() => setHasError(true)}
    />
  );
};

const UserDossier = () => {
  const lastRefreshed = useAppRefresh();


  const { userId } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [searches, setSearches] = useState<SearchHistory[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [stats, setStats] = useState({
    totalSearches: 0,
    totalSpent: 0,
    remainingCredits: 0,
    lastActive: "Never"
  });

  const fetchData = async () => {
    if (!userId) return;
    try {
      setLoading(true);
      
      // Parallelize queries for faster loading
      const [
        { data: adminData, error: aError },
        { data: profileData, error: pError },
        { data: history, error: hError },
        { data: txs, error: tError }
      ] = await Promise.all([
        supabase.from('admins').select('*').eq('id', userId).maybeSingle(),
        supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
        supabase.from('search_history').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
        supabase.from('credit_transactions').select('*').eq('user_id', userId).order('created_at', { ascending: false })
      ]);

      if (aError) {
        console.error("Admin Fetch Error:", aError);
        throw aError;
      }
      if (pError) {
        console.error("Profile Fetch Error:", pError);
        throw pError;
      }

      let finalProfile: UserProfile | null = null;
      if (adminData) {
         finalProfile = {
            id: adminData.id,
            full_name: adminData.full_name || profileData?.full_name || 'System Admin',
            email: adminData.email || profileData?.email || '',
            phone: profileData?.phone || '',
            role: profileData?.role || 'digital_forensic',
            level: profileData?.level || 3,
            status: profileData?.status || 'active',
            credits: profileData?.credits ?? 0
         };
      } else if (profileData) {
         finalProfile = profileData as UserProfile;
      }

      if (!finalProfile) throw new Error("User Profile Matrix Not Found.");

      // 🔐 REAL-TIME VERIFICATION SYNC: Always verify against Drive to ensure if a file is deleted there, it disappears here.
      if (finalProfile.email && finalProfile.id) {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          const syncRes = await fetch('/api/admin/resolve-verification-doc', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${session?.access_token || ''}`
            },
            body: JSON.stringify({ email: finalProfile.email, userId: finalProfile.id })
          });
          const syncData = await syncRes.json().catch(() => ({}));
          
          if (syncRes.ok && syncData?.link) {
            finalProfile = {
              ...finalProfile,
              id_proof_url: syncData.link,
              id_proof_drive_id: syncData.fileId || finalProfile.id_proof_drive_id
            };
          } else if (syncData?.cleared) {
            // Document was deleted from Drive and purged from DB
            finalProfile = {
              ...finalProfile,
              id_proof_url: undefined,
              id_proof_drive_id: undefined
            };
          }
        } catch (syncErr) {
          console.warn('[UserDossier] real-time verification sync warning:', syncErr);
        }
      }

      setUser(finalProfile);

      if (hError) console.error(hError);
      setSearches(history || []);

      if (tError) console.error(tError);
      setTransactions(txs || []);

      // 4. Calculate Stats
      const spent = (txs || [])
        .filter(t => t.type === 'debit')
        .reduce((acc, t) => acc + Number(t.amount), 0);
      
      const totalSearches = history?.length || 0;
      const lastActive = history?.[0]?.created_at 
        ? new Date(history[0].created_at).toLocaleDateString() 
        : "N/A";

      setStats({
        totalSearches,
        totalSpent: spent,
        remainingCredits: finalProfile.credits || 0,
        lastActive
      });

    } catch (err: any) {
      toast.error(err.message || "Failed to load dossier");
      navigate('/admin/users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [userId, lastRefreshed]);

  const generatePDF = () => {
    if (!user) return;
    
    const doc = new jsPDF();
    const timestamp = new Date().toLocaleString();
    
    // Header
    doc.setFillColor(10, 10, 10);
    doc.rect(0, 0, 210, 40, 'F');
    
    doc.setTextColor(182, 230, 206); // Primary Color
    doc.setFontSize(22);
    doc.setFont("helvetica", "bold");
    doc.text("CYBER CHITRAGUPTA", 15, 20);
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(10);
    doc.text("INTELLIGENCE DOSSIER • CONFIDENTIAL", 15, 30);
    doc.text(`GENERATED: ${timestamp}`, 140, 30);

    // Subject Info
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(14);
    doc.text("SUBJECT IDENTIFICATION", 15, 55);
    
    autoTable(doc, {
      startY: 60,
      head: [['Field', 'Value']],
      body: [
        ['Full Name', user.full_name],
        ['Email', user.email],
        ['Phone', user.phone],
        ['Clearance Tier', getRoleFromLevel(user.level)],
        ['Current Status', user.status.toUpperCase()],
        ['Account Created', new Date(user.created_at).toLocaleDateString()],
        ['Total Intelligence Queries', stats.totalSearches.toString()],
        ['Total Credit Consumption', `₹${stats.totalSpent}`],
      ],
      theme: 'striped',
      headStyles: { fillColor: [30, 30, 30] }
    });

    // Search History
    doc.text("RECENT OPERATIONAL HISTORY", 15, (doc as any).lastAutoTable.finalY + 15);
    
    autoTable(doc, {
      startY: (doc as any).lastAutoTable.finalY + 20,
      head: [['Timestamp', 'Module', 'Query Vector', 'Latency']],
      body: searches.slice(0, 20).map(s => [
        new Date(s.created_at).toLocaleString(),
        s.module.toUpperCase(),
        s.query,
        `${s.latency}ms`
      ]),
      theme: 'grid',
      headStyles: { fillColor: [30, 30, 30] }
    });

    // Transaction History
    if (transactions.length > 0) {
      doc.addPage();
      doc.text("FINANCIAL HANDSHAKE LOGS", 15, 20);
      autoTable(doc, {
        startY: 25,
        head: [['Timestamp', 'Type', 'Amount', 'Description']],
        body: transactions.map(t => [
          new Date(t.created_at).toLocaleString(),
          t.type.toUpperCase(),
          `₹${t.amount}`,
          t.description
        ]),
        theme: 'striped',
        headStyles: { fillColor: [30, 30, 30] }
      });
    }

    // Footer on all pages
    const pageCount = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(150, 150, 150);
      doc.text("Authorized Personnel Only • Digital Fingerprint Logged", 105, 285, { align: "center" });
    }

    doc.save(`DOSSIER_${user.full_name.replace(/\s+/g, '_')}_${new Date().getTime()}.pdf`);
    toast.success("Intelligence Dossier Exported Successfully.");
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-[80vh] gap-4">
        <Loader2 className="w-12 h-12 animate-spin text-primary opacity-20" />
        <p className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground animate-pulse">Retrieving Subject Metadata...</p>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="space-y-6 pb-20 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate(-1)}
            className="p-3 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 text-muted-foreground transition-all active:scale-95"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-black text-white uppercase tracking-tight">{user.full_name}</h1>
              <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase border ${
                user.status === 'active' ? 'bg-success/10 text-success border-success/20' : 'bg-destructive/10 text-destructive border-destructive/20'
              }`}>
                {user.status}
              </span>
            </div>
            <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest mt-1 opacity-60">
              Unique Signature: {user.id}
            </p>
          </div>
        </div>
        <button 
          onClick={generatePDF}
          className="w-full md:w-auto px-8 py-4 bg-primary text-black rounded-[2rem] text-[11px] font-black uppercase tracking-[0.2em] flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(var(--primary),0.15)] hover:scale-105 active:scale-95 transition-all"
        >
          <Download className="w-4 h-4" /> Download Full Dossier (PDF)
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* PROFILE OVERVIEW CARD */}
        <div className="lg:col-span-1 glass-panel p-8 space-y-8 border-white/5 relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-6 opacity-5 group-hover:opacity-10 transition-opacity">
            <Shield className="w-32 h-32 text-primary" />
          </div>
          
          <div className="flex flex-col items-center text-center">
            <div className="w-24 h-24 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center mb-6 relative">
              <User className="w-10 h-10 text-primary" />
              <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-black border border-white/10 flex items-center justify-center text-[10px] font-black text-primary">
                L{user.level}
              </div>
            </div>
            <h3 className="text-lg font-black text-white uppercase">{user.full_name}</h3>
            <p className="text-[10px] text-primary uppercase font-black tracking-[0.2em] mt-1">{getRoleFromLevel(user.level)}</p>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-white/[0.02] rounded-2xl border border-white/5">
              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-muted-foreground" />
                <span className="text-[10px] font-black uppercase text-muted-foreground">Email Matrix</span>
              </div>
              <span className="text-[11px] text-white font-mono">{user.email}</span>
            </div>
            <div className="flex items-center justify-between p-4 bg-white/[0.02] rounded-2xl border border-white/5">
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-muted-foreground" />
                <span className="text-[10px] font-black uppercase text-muted-foreground">Contact Vector</span>
              </div>
              <span className="text-[11px] text-white font-mono">{user.phone}</span>
            </div>
            <div className="flex items-center justify-between p-4 bg-white/[0.02] rounded-2xl border border-white/5">
              <div className="flex items-center gap-3">
                <Calendar className="w-4 h-4 text-muted-foreground" />
                <span className="text-[10px] font-black uppercase text-muted-foreground">Registered</span>
              </div>
              <span className="text-[11px] text-white font-mono">{new Date(user.created_at).toLocaleDateString()}</span>
            </div>
          </div>

          <div className="pt-4">
             <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest block mb-4 flex items-center gap-2">
                <ShieldCheck className="w-3 h-3 text-primary/60" /> Identity Verification Matrix
             </label>
             {(() => {
                const proofUrl = user.id_proof_url || '';
                const isUrlValid = !!proofUrl && (proofUrl.startsWith('http://') || proofUrl.startsWith('https://'));
                const isBypass = !!proofUrl && !isUrlValid && !proofUrl.startsWith('MANUAL_REVIEW_REQUIRED:');
                const hasVerificationMetadata = !!(proofUrl || user.id_proof_drive_id);
                const hasOpenableUrl = isUrlValid && !proofUrl.startsWith('MANUAL_REVIEW_REQUIRED:');
                const isGoogleDrive = hasOpenableUrl && proofUrl.includes('drive.google.com');
                const isImage = hasOpenableUrl && !isGoogleDrive && /\.(jpg|jpeg|png|gif|webp|bmp|svg)($|\?)/i.test(proofUrl);
                
                // For Google Drive, we want the "preview" link format for the iframe
                const previewUrl = isGoogleDrive 
                  ? proofUrl.replace(/\/view.*$/, '/preview')
                  : hasOpenableUrl 
                    ? `https://docs.google.com/gview?url=${encodeURIComponent(proofUrl)}&embedded=true`
                    : '';

                if (isBypass) {
                  return (
                    <div className="flex flex-col items-center justify-center gap-4 p-8 bg-yellow-500/5 rounded-[2rem] border border-dashed border-yellow-500/20">
                      <ShieldAlert className="w-10 h-10 text-yellow-500 animate-pulse" />
                      <div className="text-center">
                         <p className="text-[10px] font-black text-yellow-500 uppercase tracking-widest">Bypass Signature Detected</p>
                         <p className="text-[8px] text-yellow-500/60 uppercase font-bold mt-1">No remote document is hosted</p>
                         <div className="mt-4 px-3 py-1.5 bg-yellow-500/10 border border-yellow-500/20 rounded-xl text-[9px] font-mono text-yellow-400 select-all max-w-[200px] truncate" title={proofUrl}>
                           {proofUrl}
                         </div>
                      </div>
                    </div>
                  );
                }

                if (!hasVerificationMetadata) {
                  return (
                    <div className="flex flex-col items-center justify-center gap-4 p-8 bg-destructive/5 rounded-[2rem] border border-dashed border-destructive/20 opacity-60 group-hover:opacity-100 transition-all">
                      <ShieldAlert className="w-10 h-10 text-destructive/40" />
                      <div className="text-center">
                         <p className="text-[10px] font-black text-destructive uppercase tracking-widest">No Verification Metadata</p>
                         <p className="text-[8px] text-destructive/60 uppercase font-bold mt-1">Manual Document Probe Required</p>
                      </div>
                    </div>
                  );
                }

                if (!hasOpenableUrl) {
                  return (
                    <div className="flex flex-col items-center justify-center gap-4 p-8 bg-primary/5 rounded-[2rem] border border-dashed border-primary/20">
                      <ShieldCheck className="w-10 h-10 text-primary/40" />
                      <div className="text-center">
                         <p className="text-[10px] font-black text-primary uppercase tracking-widest">Proof Metadata Logged</p>
                         <p className="text-[8px] text-primary/60 uppercase font-bold mt-1">Manual review of secure repository required</p>
                      </div>
                    </div>
                  );
                }

                return (
                 <div className="space-y-4">
                   <div className="rounded-[2rem] overflow-hidden border border-white/5 bg-black/40 shadow-2xl transition-all hover:border-primary/20">
                     <div className="p-4 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
                       <div className="flex flex-col">
                         <span className="text-[8px] text-muted-foreground uppercase font-black tracking-widest opacity-40">Intelligence Source</span>
                         <span className="text-[10px] font-black text-primary uppercase">Verification Document</span>
                       </div>
                       <a
                         href={proofUrl}
                         target="_blank"
                         rel="noreferrer"
                         className="px-4 py-2 bg-primary/10 hover:bg-primary text-primary hover:text-black rounded-xl text-[9px] font-black uppercase tracking-widest transition-all flex items-center gap-2 border border-primary/20"
                       >
                         Full View <ExternalLink className="w-3 h-3" />
                       </a>
                     </div>
                     <div className="relative min-h-[350px] bg-black/60 flex items-center justify-center overflow-hidden">
                       {isImage ? (
                         <SafeIdentityProofImage url={proofUrl} />
                       ) : (
                         <iframe
                           key={proofUrl}
                           src={previewUrl}
                           title="Verification Document Preview"
                           className="w-full h-[450px] border-0 bg-white rounded-b-[1.5rem]"
                           onLoad={(e) => {
                             (e.target as HTMLIFrameElement).style.backgroundColor = 'white';
                           }}
                         />
                       )}
                       <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 to-transparent pointer-events-none" />
                     </div>
                   </div>
                 </div>
               );
             })()}
          </div>
        </div>

        {/* ANALYTICS & HISTORY SECTION */}
        <div className="lg:col-span-2 space-y-6">
          {/* STATS STRIP */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "Intel Queries", value: stats.totalSearches, icon: Zap, color: "text-primary" },
              { label: "Remaining Balance", value: `₹${stats.remainingCredits}`, icon: CreditCard, color: "text-success" },
              { label: "Total Consumption", value: `₹${stats.totalSpent}`, icon: Database, color: "text-warning" },
              { label: "Last Active", value: stats.lastActive, icon: Clock, color: "text-indigo-400" },
            ].map((s, i) => (
              <div key={i} className="glass-panel p-5 border-white/5">
                <div className="flex items-center gap-3 mb-2">
                  <s.icon className={`w-3.5 h-3.5 ${s.color}`} />
                  <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest">{s.label}</span>
                </div>
                <p className="text-xl font-black text-white">{s.value}</p>
              </div>
            ))}
          </div>

          {/* SEARCH HISTORY TABLE */}
          <div className="glass-panel border-white/5 overflow-hidden flex flex-col h-[500px]">
            <div className="p-6 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
              <div className="flex items-center gap-3">
                <Activity className="w-5 h-5 text-primary" />
                <h3 className="text-sm font-black text-white uppercase tracking-widest">Operational Search History</h3>
              </div>
              <span className="text-[9px] font-black text-muted-foreground uppercase opacity-40">Target Logs: {searches.length}</span>
            </div>
            <div className="flex-1 overflow-y-auto no-scrollbar p-6 space-y-3">
              {searches.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center opacity-20 gap-3">
                  <FileText className="w-12 h-12" />
                  <p className="text-[10px] font-black uppercase tracking-[0.3em]">No Activity Logged</p>
                </div>
              ) : (
                searches.map((s, i) => (
                  <div key={i} className="flex items-center justify-between p-4 bg-white/[0.03] rounded-2xl border border-white/5 group hover:border-primary/20 transition-all">
                    <div className="flex items-center gap-4">
                       <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center border border-white/10">
                          <span className="text-[10px] font-black text-primary">{s.module.substring(0, 2).toUpperCase()}</span>
                       </div>
                       <div>
                          <p className="text-xs font-black text-white uppercase tracking-tight">{s.query}</p>
                          <p className="text-[9px] text-muted-foreground uppercase font-black mt-0.5 opacity-60">{s.module} • {s.ip_address}</p>
                       </div>
                    </div>
                    <div className="text-right">
                       <p className="text-[10px] font-black text-white/40 font-mono">{new Date(s.created_at).toLocaleTimeString()}</p>
                       <p className="text-[8px] text-primary/40 uppercase font-black mt-1">{new Date(s.created_at).toLocaleDateString()}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* FINANCIAL LOGS */}
      <div className="glass-panel border-white/5 p-8">
         <div className="flex items-center gap-3 mb-8">
            <CreditCard className="w-6 h-6 text-success" />
            <h3 className="text-base font-black text-white uppercase tracking-widest">Financial Transactions & Credit Logs</h3>
         </div>
         <div className="overflow-x-auto">
            <table className="w-full text-left">
               <thead>
                  <tr className="border-b border-white/5 text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em]">
                     <th className="pb-6">Timestamp</th>
                     <th className="pb-6">Type</th>
                     <th className="pb-6">Description</th>
                     <th className="pb-6 text-right">Magnitude</th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-white/[0.02]">
                  {transactions.length === 0 ? (
                     <tr><td colSpan={4} className="py-20 text-center opacity-20 font-black uppercase text-[10px] tracking-widest">Financial Matrix Empty</td></tr>
                  ) : transactions.map((t, i) => (
                     <tr key={i} className="group hover:bg-white/[0.02] transition-all">
                        <td className="py-5 text-[11px] font-mono text-white/60">{new Date(t.created_at).toLocaleString()}</td>
                        <td className="py-5">
                          {(() => {
                            const isCredit = t.type === 'credit' || t.type === 'admin_grant';
                            return (
                              <span
                                className={`px-2 py-1 rounded-lg text-[8px] font-black uppercase border ${
                                  isCredit
                                    ? 'bg-success/10 text-success border-success/20'
                                    : 'bg-destructive/10 text-destructive border-destructive/20'
                                }`}
                              >
                                {t.type}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-5 text-xs text-white/80">{t.description}</td>
                        <td className={`py-5 text-right font-black text-sm ${t.type === 'credit' || t.type === 'admin_grant' ? 'text-success' : 'text-destructive'}`}>
                          {t.type === 'credit' || t.type === 'admin_grant' ? '+' : '-'} ₹{t.amount}
                        </td>
                     </tr>
                  ))}
               </tbody>
            </table>
         </div>
      </div>
    </div>
  );
};

export default UserDossier;
