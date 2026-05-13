import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { User, Mail, Phone, Shield, MonitorSmartphone, Lock, Edit2, Check, X, RefreshCcw, Gift, Copy, Users, Share2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { getRoleFromLevel } from "@/lib/utils";
import avatar from "@/assets/avatar.png";
import { motion, AnimatePresence } from "framer-motion";

const Profile = () => {

  const { user, profile, refreshProfile } = useAuth();
  const [phoneDialogOpen, setPhoneDialogOpen] = useState(false);
  const [newPhoneDigits, setNewPhoneDigits] = useState("");
  const [phoneReason, setPhoneReason] = useState("");
  const [phoneSubmitting, setPhoneSubmitting] = useState(false);

  useEffect(() => {
    if (!phoneDialogOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !phoneSubmitting) setPhoneDialogOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phoneDialogOpen, phoneSubmitting]);

  // --- REFERRAL PROGRAM STATE ---
  const [referralData, setReferralData] = useState<{
    referral_code: string | null;
    total_referrals: number;
    total_credits_earned: number;
    referral_history: { id: string; referred_name: string; reward: number; date: string }[];
  } | null>(null);
  const [isLoadingReferral, setIsLoadingReferral] = useState(true);
  const [codeCopied, setCodeCopied] = useState(false);



  // Fetch referral data directly from Supabase (works locally + production)
  useEffect(() => {
    const fetchReferralData = async () => {
      if (!profile?.id) return;
      setIsLoadingReferral(true);
      try {
        // 1. Get referral code from profile (already fetched by AuthContext, but re-check for freshness)
        let referralCode = profile?.referral_code || null;

        // If no code exists, try to generate one via RPC
        if (!referralCode) {
          const { data: newCode, error: rpcErr } = await supabase.rpc('generate_referral_code', { p_user_id: profile.id });
          if (!rpcErr && newCode) {
            referralCode = newCode;
          }
        }

        // 2. Get referral history (as referrer)
        const { data: referrals } = await supabase
          .from('referrals')
          .select('id, referred_user_id, reward_given_to_referrer, created_at')
          .eq('referrer_user_id', profile.id)
          .order('created_at', { ascending: false });

        const totalReferrals = referrals?.length || 0;
        const totalCreditsEarned = referrals?.reduce((acc, r) => acc + (r.reward_given_to_referrer || 0), 0) || 0;

        // 3. Get referred users' names
        const referredIds = referrals?.map(r => r.referred_user_id).filter(Boolean) || [];
        let referralHistory: { id: string; referred_name: string; reward: number; date: string }[] = [];

        if (referredIds.length > 0) {
          const { data: users } = await supabase
            .from('profiles')
            .select('id, full_name')
            .in('id', referredIds);

          referralHistory = (referrals || []).map(r => {
            const user = users?.find(u => u.id === r.referred_user_id);
            return {
              id: r.id,
              referred_name: user?.full_name || 'Unknown Agent',
              reward: r.reward_given_to_referrer,
              date: r.created_at
            };
          });
        }

        setReferralData({
          referral_code: referralCode,
          total_referrals: totalReferrals,
          total_credits_earned: totalCreditsEarned,
          referral_history: referralHistory
        });
      } catch (err) {
        console.error('[Profile] Failed to fetch referral data:', err);
        // Fallback: at least show the code from profile if available
        setReferralData({
          referral_code: profile?.referral_code || null,
          total_referrals: 0,
          total_credits_earned: 0,
          referral_history: []
        });
      } finally {
        setIsLoadingReferral(false);
      }
    };
    fetchReferralData();
  }, [profile?.id, profile?.referral_code]);

  const activeReferralCode = referralData?.referral_code || profile?.referral_code || null;

  // Build full referral signup link
  const referralLink = activeReferralCode
    ? `${window.location.origin}/login?ref=${activeReferralCode}`
    : null;

  // Formatted invite message (same for both copy & share)
  const buildInviteMessage = () =>
    `Friends Don't Let Friends Miss This! 🎉\n\nJoin using my referral and we both get bonus credits.\n\n🔗 Sign Up Link:\n${referralLink}\n\n🎁 Referral Code:\n${activeReferralCode}`;

  // Clipboard helper with execCommand fallback for older browsers
  const copyToClipboard = async (text: string): Promise<boolean> => {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch { /* fall through */ }
    }
    // Fallback: execCommand
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const copyReferralCode = async () => {
    if (!activeReferralCode || !referralLink) return;
    const ok = await copyToClipboard(buildInviteMessage());
    if (ok) {
      setCodeCopied(true);
      toast.success('Invite copied successfully! 🎉');
      setTimeout(() => setCodeCopied(false), 2500);
    } else {
      toast.error('Failed to copy invite. Please try manually.');
    }
  };

  const shareReferralCode = async () => {
    if (!activeReferralCode || !referralLink) return;
    const message = buildInviteMessage();
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Join Cyber Chitragupta Intelligence Platform',
          text: message,
          url: referralLink,
        });
        toast.success('Invite shared successfully! 🚀');
        return;
      } catch (err: any) {
        // User cancelled — silently ignore DOMException AbortError
        if (err?.name === 'AbortError') return;
        // Other errors: fall through to clipboard
      }
    }
    // Fallback: copy to clipboard
    const ok = await copyToClipboard(message);
    toast.success(ok ? 'Invite copied successfully! 🎉' : 'Share not available on this device.');
  };


  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
  };

  const submitPhoneChangeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.id) return;
    const digits = newPhoneDigits.replace(/\D/g, "");
    const core = digits.slice(-10);
    if (core.length !== 10) {
      toast.error("Enter a valid 10-digit mobile number.");
      return;
    }
    const reason = phoneReason.trim();
    if (reason.length < 8) {
      toast.error("Please enter a clear reason for this change (at least 8 characters).");
      return;
    }
    setPhoneSubmitting(true);
    try {
      const { data: existing } = await supabase
        .from("phone_change_requests")
        .select("id")
        .eq("user_id", profile.id)
        .eq("status", "pending")
        .maybeSingle();
      if (existing) {
        toast.error("A phone change request is already pending review.");
        return;
      }
      const requested_phone = `91${core}`;
      const { error } = await supabase.from("phone_change_requests").insert({
        user_id: profile.id,
        current_phone: profile.phone || user?.phone || null,
        requested_phone,
        reason,
      });
      if (error) throw error;
      toast.success("Request sent. Admin will review it in Subject Approval Queue.");
      setPhoneDialogOpen(false);
      setNewPhoneDigits("");
      setPhoneReason("");
      await refreshProfile();
    } catch (err: any) {
      toast.error(err.message || "Could not submit request.");
    } finally {
      setPhoneSubmitting(false);
    }
  };


  const fields = [
    { 
      icon: User, 
      label: "Full Name", 
      value: profile?.full_name, 
      key: "full_name",
      editable: true 
    },
    { 
      icon: Mail, 
      label: "Email", 
      value: user?.email, 
      key: "email",
      editable: false 
    },
    { 
      icon: Phone, 
      label: "Phone", 
      value: profile?.phone, 
      key: "phone",
      editable: true,
      placeholder: "Add phone for OTP (e.g. 9876543210)"
    },
    { 
      icon: Shield, 
      label: "Role", 
      value: getRoleFromLevel(profile?.level), 
      editable: false 
    },
    { 
      icon: Shield, 
      label: "Level", 
      value: getRoleFromLevel(profile?.level), 
      editable: false 
    },
    { 
      icon: MonitorSmartphone, 
      label: "Status", 
      value: profile?.status?.toUpperCase(), 
      editable: false 
    },
  ];

  return (
    <div className="space-y-6 w-full h-full max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-xl font-bold tracking-[0.2em] uppercase text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.3)]">User Profile</h2>
      </div>

      <div className="animate-slide-in space-y-6">
        <div className="glass-panel rounded-[2rem] p-8 md:p-10 border border-white/5 space-y-8 relative overflow-hidden">
          <div className="flex items-center gap-6 pb-8 border-b border-white/5">
            <div className="w-20 h-20 rounded-full overflow-hidden border border-white/10 shadow-[0_0_30px_rgba(182,230,206,0.2)] bg-black/40 flex items-center justify-center relative group">
              <img src={avatar} alt={profile?.full_name || "Agent"} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
              <div className="absolute inset-0 bg-primary/10 mix-blend-overlay" />
            </div>
            <div>
              <p className="text-xl font-black text-white tracking-widest uppercase">{profile?.full_name || "Unidentified Agent"}</p>
              <p className="text-[10px] text-muted-foreground font-bold tracking-[0.3em] uppercase mt-1">
                Agent ID: <span className="text-primary/70">{profile?.id?.slice(0, 8)}</span> • {getRoleFromLevel(profile?.level)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-6">
            {fields.map((f, idx) => (
              <div key={idx} className="space-y-2 group">
                <div className="flex items-center gap-2">
                  <f.icon className="w-3 h-3 text-primary/50 group-hover:text-primary transition-colors" />
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{f.label}</span>
                </div>

                {f.key === "phone" ? (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between bg-white/5 rounded-2xl px-4 py-3 border border-white/5 group-hover:border-white/10 transition-all gap-3">
                      <span className={`text-xs ${(!f.value && f.key === "phone") ? "text-white/90" : !f.value ? "text-destructive/70 font-bold" : "text-white/90"}`}>
                        {f.value || user?.phone || "REQUIRED FIELD MISSING"}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setNewPhoneDigits("");
                          setPhoneReason("");
                          setPhoneDialogOpen(true);
                        }}
                        className="text-[9px] font-black uppercase tracking-widest text-primary hover:text-primary/80 border border-primary/30 rounded-xl px-3 py-1.5 flex-shrink-0 transition-colors"
                      >
                        Request update
                      </button>
                    </div>
                    <p className="text-[8px] text-muted-foreground uppercase tracking-widest px-1">
                      Updates require admin approval (Subject Approval Queue).
                    </p>
                  </div>
                ) : (
                  <div className="flex items-center justify-between bg-white/5 rounded-2xl px-4 py-3 border border-white/5 group-hover:border-white/10 transition-all">
                    <span className={`text-xs ${!f.value ? "text-destructive/70 font-bold" : "text-white/90"}`}>
                      {f.value || "REQUIRED FIELD MISSING"}
                    </span>
                    {!f.editable && <Lock className="w-3 h-3 text-white/10" />}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>



        {/* ─── REFERRAL PROGRAM SECTION ──────────────────────────── */}
        <div className="glass-panel rounded-[2.5rem] p-8 md:p-10 border border-white/5 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2" />
          <div className="flex items-center gap-3 mb-6">
            <Gift className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-bold text-white uppercase tracking-widest">Referral Program</h3>
          </div>

          {isLoadingReferral ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
            </div>
          ) : (
            <div className="space-y-6">
              {/* Referral Code Display */}
              <div className="bg-black/40 rounded-2xl p-5 border border-white/5">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-3">Your Referral Code</p>
                <div className="flex items-center gap-3">
                  <div className="flex-1 bg-black/60 rounded-xl px-5 py-3.5 border border-primary/20 shadow-[0_0_15px_rgba(182,230,206,0.05)]">
                    <span className="text-xl font-black text-primary font-mono tracking-[0.3em]">
                      {activeReferralCode || '---'}
                    </span>
                  </div>
                  <button
                    onClick={copyReferralCode}
                    disabled={!activeReferralCode}
                    className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl border transition-all active:scale-95 text-[9px] font-black uppercase tracking-widest ${
                      codeCopied
                        ? 'bg-primary/20 border-primary/40 text-primary'
                        : 'bg-white/5 border-white/10 text-muted-foreground hover:text-primary hover:border-primary/30 disabled:opacity-40'
                    }`}
                    title="Copy full invite message"
                  >
                    {codeCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {codeCopied ? 'Copied!' : 'Copy Invite'}
                  </button>
                  <button
                    onClick={shareReferralCode}
                    disabled={!activeReferralCode}
                    className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-muted-foreground hover:text-primary hover:border-primary/30 transition-all active:scale-95 text-[9px] font-black uppercase tracking-widest disabled:opacity-40"
                    title="Share invite"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Share Invite
                  </button>
                </div>
                {/* Referral Link Preview */}
                {referralLink && (
                  <div className="mt-3 flex items-center gap-2 bg-black/30 rounded-xl px-3 py-2 border border-white/5">
                    <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest flex-shrink-0">Your Link:</span>
                    <span className="text-[9px] font-mono text-primary/70 truncate">{referralLink}</span>
                  </div>
                )}
                <p className="text-[9px] text-muted-foreground mt-3 uppercase tracking-widest">
                  Share your invite link or code. You earn <span className="text-primary font-bold">+50 credits</span> per successful referral.
                </p>
              </div>

              {/* Stats Cards */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white/5 rounded-2xl p-5 border border-white/5 group hover:border-primary/20 transition-all">
                  <div className="flex items-center gap-2 mb-2">
                    <Users className="w-3 h-3 text-primary/50 group-hover:text-primary transition-colors" />
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Total Referrals</span>
                  </div>
                  <p className="text-2xl font-black text-white">{referralData?.total_referrals || 0}</p>
                </div>
                <div className="bg-white/5 rounded-2xl p-5 border border-white/5 group hover:border-primary/20 transition-all">
                  <div className="flex items-center gap-2 mb-2">
                    <Gift className="w-3 h-3 text-primary/50 group-hover:text-primary transition-colors" />
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Credits Earned</span>
                  </div>
                  <p className="text-2xl font-black text-primary">+{referralData?.total_credits_earned || 0}</p>
                </div>
              </div>

              {/* Referral History */}
              {referralData?.referral_history && referralData.referral_history.length > 0 && (
                <div>
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-3 ml-1">Referral History</p>
                  <div className="space-y-2">
                    {referralData.referral_history.map((ref) => (
                      <div key={ref.id} className="flex items-center justify-between p-3.5 bg-white/[0.03] rounded-xl border border-white/5 hover:border-white/10 transition-all group">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
                            <User className="w-3.5 h-3.5 text-primary" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-white group-hover:text-primary transition-colors">{ref.referred_name}</p>
                            <p className="text-[9px] text-muted-foreground">{new Date(ref.date).toLocaleDateString()}</p>
                          </div>
                        </div>
                        <span className="text-xs font-black text-primary">+{ref.reward} CC</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {phoneDialogOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.button
              type="button"
              aria-label="Close"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-md border-0 cursor-pointer"
              onClick={() => !phoneSubmitting && setPhoneDialogOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative z-10 w-full max-w-md rounded-[2rem] border border-white/10 bg-[#0a0a0a] p-8 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-sm font-black uppercase tracking-widest text-white flex items-center gap-2">
                  <Phone className="w-4 h-4 text-primary" /> Phone update request
                </h3>
                <button
                  type="button"
                  disabled={phoneSubmitting}
                  onClick={() => setPhoneDialogOpen(false)}
                  className="p-2 rounded-xl hover:bg-white/5 text-muted-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={submitPhoneChangeRequest} className="space-y-4">
                <p className="text-[10px] text-muted-foreground leading-relaxed">
                  Enter the new 10-digit mobile number. An administrator must approve the change before it replaces your registered phone.
                </p>
                <label htmlFor="profile-phone-change-input" className="text-[9px] font-black uppercase tracking-widest text-muted-foreground block">
                  Phone number
                </label>
                <input
                  id="profile-phone-change-input"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  aria-label="New phone number"
                  value={newPhoneDigits}
                  onChange={(e) => setNewPhoneDigits(e.target.value)}
                  placeholder="9876543210"
                  className="w-full bg-black/50 border border-white/10 rounded-2xl px-4 py-3 text-sm font-mono text-white outline-none focus:border-primary/40"
                />
                <label htmlFor="profile-phone-change-reason" className="text-[9px] font-black uppercase tracking-widest text-muted-foreground block">
                  Reason for update
                </label>
                <textarea
                  id="profile-phone-change-reason"
                  value={phoneReason}
                  onChange={(e) => setPhoneReason(e.target.value)}
                  placeholder="e.g. Old SIM lost / new work number / typo at registration…"
                  rows={3}
                  className="w-full bg-black/50 border border-white/10 rounded-2xl px-4 py-3 text-xs text-white placeholder:text-muted-foreground/40 outline-none focus:border-primary/40 resize-y min-h-[80px]"
                />
                <button
                  type="submit"
                  disabled={phoneSubmitting}
                  className="w-full py-4 rounded-2xl bg-primary text-black text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {phoneSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  Submit for approval
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};

export default Profile;
