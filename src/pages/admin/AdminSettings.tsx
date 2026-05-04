import { useState, useEffect } from "react";
import { Shield, Save, History, CheckCircle, RefreshCcw, Loader2, Eye, Edit3 } from "lucide-react";
import { motion } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";

interface PolicyLog {
  id: string;
  policy_key: string;
  old_content: string;
  new_content: string;
  admin_id: string;
  admin_name: string;
  changed_at: string;
}

const AdminSettings = () => {
  const [terms, setTerms] = useState<string>("");
  const [refundPolicy, setRefundPolicy] = useState<string>("");
  const [originalTerms, setOriginalTerms] = useState<string>("");
  const [originalRefundPolicy, setOriginalRefundPolicy] = useState<string>("");
  const [isSavingTerms, setIsSavingTerms] = useState<boolean>(false);
  const [isSavingRefund, setIsSavingRefund] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [logs, setLogs] = useState<PolicyLog[]>([]);
  const { profile } = useAuth();

  const [termsTab, setTermsTab] = useState<"edit" | "preview">("edit");
  const [refundTab, setRefundTab] = useState<"edit" | "preview">("edit");

  const fetchPoliciesAndLogs = async () => {
    try {
      setIsLoading(true);

      const [policiesRes, logsRes] = await Promise.all([
        supabase.from("policy_settings").select("*"),
        supabase.from("policy_logs").select("*").order("changed_at", { ascending: false })
      ]);

      if (policiesRes.error) throw policiesRes.error;
      if (logsRes.error) throw logsRes.error;

      const policies = policiesRes.data || [];
      const termsObj = policies.find(p => p.key === "terms_and_conditions");
      const refundObj = policies.find(p => p.key === "refund_policy");

      if (termsObj) {
        setTerms(termsObj.content);
        setOriginalTerms(termsObj.content);
      }
      if (refundObj) {
        setRefundPolicy(refundObj.content);
        setOriginalRefundPolicy(refundObj.content);
      }

      setLogs(logsRes.data || []);
    } catch (err: any) {
      toast.error(err.message || "Failed to sync platform policies.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPoliciesAndLogs();
  }, []);

  const handleUpdatePolicy = async (key: string) => {
    const isTerms = key === "terms_and_conditions";
    const currentContent = isTerms ? terms : refundPolicy;
    const originalContent = isTerms ? originalTerms : originalRefundPolicy;

    if (!currentContent.trim()) {
      return toast.error("Content cannot be completely blank.");
    }

    if (currentContent === originalContent) {
      return toast.info("No modifications detected in identity matrix.");
    }

    const setLoader = isTerms ? setIsSavingTerms : setIsSavingRefund;
    setLoader(true);

    try {
      // 1. Update existing policy
      const { error: updateError } = await supabase
        .from("policy_settings")
        .update({
          content: currentContent,
          updated_by_admin: profile?.full_name || "Admin",
          updated_at: new Date().toISOString()
        })
        .eq("key", key);

      if (updateError) throw updateError;

      // 2. Insert trace audit log
      const { error: logError } = await supabase
        .from("policy_logs")
        .insert({
          policy_key: key,
          old_content: originalContent,
          new_content: currentContent,
          admin_id: profile?.id,
          admin_name: profile?.full_name || "Central Command",
          changed_at: new Date().toISOString()
        });

      if (logError) throw logError;

      // Reset originals
      if (isTerms) setOriginalTerms(currentContent);
      else setOriginalRefundPolicy(currentContent);

      toast.success(`${isTerms ? "Terms & Conditions" : "Refund & Cancellation Policy"} successfully updated & audited.`);
      fetchPoliciesAndLogs();
    } catch (err: any) {
      toast.error(err.message || "Protocol Failure in identity policy propagation.");
    } finally {
      setLoader(false);
    }
  };

  if (isLoading) {
    return (
      <div className="h-full flex items-center justify-center p-8 flex-col gap-3">
        <Loader2 className="w-10 h-10 animate-spin text-primary opacity-30" />
        <p className="text-[10px] uppercase font-black text-muted-foreground tracking-[0.3em] animate-pulse">Synchronizing Policies...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full max-w-5xl mx-auto pb-12">
      {/* Page header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-white/5 pb-6">
        <div>
          <h1 className="text-lg md:text-xl font-black text-foreground uppercase tracking-[0.2em] flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary" /> Settings Management
          </h1>
          <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest mt-1 opacity-60">
            Customize Legal Documents and Track Administrative Audit History
          </p>
        </div>
        <button
          onClick={fetchPoliciesAndLogs}
          className="p-3 bg-secondary/40 border border-border text-muted-foreground hover:text-foreground rounded-2xl transition-all flex items-center gap-2 active:scale-95"
        >
          <RefreshCcw className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* TERMS & CONDITIONS FORM */}
        <motion.div
          initial={{ opacity: 0, x: -15 }}
          animate={{ opacity: 1, x: 0 }}
          className="glass-panel-subtle p-6 bg-black/40 border border-white/5 rounded-[2rem] flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-black text-foreground uppercase tracking-[0.2em]">Terms & Conditions</h3>
              <div className="flex gap-2">
                <button 
                  onClick={() => setTermsTab("edit")} 
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black text-[9px] uppercase tracking-widest transition-all ${termsTab === "edit" ? "bg-primary text-black" : "bg-white/5 text-muted-foreground hover:bg-white/10 border border-white/5"}`}
                >
                  <Edit3 className="w-3 h-3" /> Edit
                </button>
                <button 
                  onClick={() => setTermsTab("preview")} 
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black text-[9px] uppercase tracking-widest transition-all ${termsTab === "preview" ? "bg-primary text-black" : "bg-white/5 text-muted-foreground hover:bg-white/10 border border-white/5"}`}
                >
                  <Eye className="w-3 h-3" /> Preview
                </button>
              </div>
            </div>

            {termsTab === "edit" ? (
              <textarea
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                className="w-full h-[320px] bg-black/40 text-foreground text-xs leading-relaxed font-sans border border-white/5 rounded-2xl p-4 outline-none focus:border-primary/40 transition-all focus:ring-0 resize-none no-scrollbar select-all"
                placeholder="Input explicit Terms and Conditions document..."
              />
            ) : (
              <div className="w-full h-[320px] bg-black/50 text-white/70 text-xs leading-relaxed font-sans border border-white/5 rounded-2xl p-5 overflow-y-auto cyber-scroll whitespace-pre-wrap select-all">
                {terms ? (
                  <p className="font-sans leading-relaxed text-white/80">{terms}</p>
                ) : (
                  <p className="text-muted-foreground text-[10px] font-black uppercase tracking-widest text-center py-12 opacity-30">No active draft content</p>
                )}
              </div>
            )}
          </div>
          <button
            onClick={() => handleUpdatePolicy("terms_and_conditions")}
            disabled={isSavingTerms}
            className="w-full mt-4 bg-primary text-black py-3 rounded-xl text-[10px] font-black uppercase tracking-[0.25em] flex items-center justify-center gap-2 hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50"
          >
            {isSavingTerms ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            Update Terms & Conditions
          </button>
        </motion.div>

        {/* REFUND POLICY FORM */}
        <motion.div
          initial={{ opacity: 0, x: 15 }}
          animate={{ opacity: 1, x: 0 }}
          className="glass-panel-subtle p-6 bg-black/40 border border-white/5 rounded-[2rem] flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-black text-foreground uppercase tracking-[0.2em]">Refund Policy</h3>
              <div className="flex gap-2">
                <button 
                  onClick={() => setRefundTab("edit")} 
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black text-[9px] uppercase tracking-widest transition-all ${refundTab === "edit" ? "bg-primary text-black" : "bg-white/5 text-muted-foreground hover:bg-white/10 border border-white/5"}`}
                >
                  <Edit3 className="w-3 h-3" /> Edit
                </button>
                <button 
                  onClick={() => setRefundTab("preview")} 
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black text-[9px] uppercase tracking-widest transition-all ${refundTab === "preview" ? "bg-primary text-black" : "bg-white/5 text-muted-foreground hover:bg-white/10 border border-white/5"}`}
                >
                  <Eye className="w-3 h-3" /> Preview
                </button>
              </div>
            </div>

            {refundTab === "edit" ? (
              <textarea
                value={refundPolicy}
                onChange={(e) => setRefundPolicy(e.target.value)}
                className="w-full h-[320px] bg-black/40 text-foreground text-xs leading-relaxed font-sans border border-white/5 rounded-2xl p-4 outline-none focus:border-primary/40 transition-all focus:ring-0 resize-none no-scrollbar select-all"
                placeholder="Input complete Refund & Cancellation policy..."
              />
            ) : (
              <div className="w-full h-[320px] bg-black/50 text-white/70 text-xs leading-relaxed font-sans border border-white/5 rounded-2xl p-5 overflow-y-auto cyber-scroll whitespace-pre-wrap select-all">
                {refundPolicy ? (
                  <p className="font-sans leading-relaxed text-white/80">{refundPolicy}</p>
                ) : (
                  <p className="text-muted-foreground text-[10px] font-black uppercase tracking-widest text-center py-12 opacity-30">No active draft content</p>
                )}
              </div>
            )}
          </div>
          <button
            onClick={() => handleUpdatePolicy("refund_policy")}
            disabled={isSavingRefund}
            className="w-full mt-4 bg-primary text-black py-3 rounded-xl text-[10px] font-black uppercase tracking-[0.25em] flex items-center justify-center gap-2 hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50"
          >
            {isSavingRefund ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            Update Refund Policy
          </button>
        </motion.div>
      </div>

      {/* POLICY UPDATE AUDIT HISTORY */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel-subtle p-6 md:p-8 bg-black/40 border border-white/5 rounded-[2rem]"
      >
        <div className="flex items-center gap-3 mb-6">
          <History className="w-5 h-5 text-primary" />
          <div>
            <h3 className="text-xs font-black text-foreground uppercase tracking-[0.2em]">Policy Change Logs</h3>
            <p className="text-[9px] text-muted-foreground uppercase font-black tracking-widest mt-0.5 opacity-60">
              Immutable Trace History of Administrative Adjustments
            </p>
          </div>
        </div>

        <div className="border border-white/5 bg-black/20 rounded-2xl overflow-hidden overflow-x-auto cyber-scroll">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="bg-black/30 text-[9px] font-black tracking-[0.2em] uppercase text-muted-foreground border-b border-white/5">
                <th className="px-6 py-4">Policy Entity</th>
                <th className="px-6 py-4">Author</th>
                <th className="px-6 py-4">Snippet Preview</th>
                <th className="px-6 py-4">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.03] text-[10px] tracking-wide font-sans text-white/80">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-10 text-center text-muted-foreground uppercase font-black tracking-[0.3em] opacity-40">
                    No Platform Modification Logs Found
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-white/[0.01] transition-all">
                    <td className="px-6 py-4">
                      <span className={`text-[8px] font-black px-2 py-0.5 rounded border uppercase tracking-widest ${
                        log.policy_key === "terms_and_conditions"
                          ? "bg-amber-500/10 text-amber-500 border-amber-500/20"
                          : "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                      }`}>
                        {log.policy_key === "terms_and_conditions" ? "Terms & Conditions" : "Refund Policy"}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-black uppercase font-mono tracking-tight text-white/90">
                      {log.admin_name}
                    </td>
                    <td className="px-6 py-4 max-w-[280px]">
                      <p className="truncate text-white/60 font-sans" title={log.new_content}>
                        {log.new_content}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-[9px] font-mono font-black tracking-widest text-muted-foreground">
                      {new Date(log.changed_at).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </motion.div>
    </div>
  );
};

export default AdminSettings;
