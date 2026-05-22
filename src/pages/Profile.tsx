import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { User, Mail, Phone, Shield, MonitorSmartphone, Lock, Edit2, Check, X, RefreshCcw, Gift, Copy, Users, Share2, Loader2, Send, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { getRoleFromLevel } from "@/lib/utils";
import avatar from "@/assets/avatar.png";
import { motion, AnimatePresence } from "framer-motion";
import { generateTelegramTokenApi } from "@/lib/auth-api";

const Profile = () => {

  const { user, profile, refreshProfile } = useAuth();
  const [phoneDialogOpen, setPhoneDialogOpen] = useState(false);
  const [newPhoneDigits, setNewPhoneDigits] = useState("");
  const [phoneReason, setPhoneReason] = useState("");
  const [phoneSubmitting, setPhoneSubmitting] = useState(false);

  // --- TELEGRAM PAIRING STATE & METHODS ---
  const [pairingToken, setPairingToken] = useState<string | null>(null);
  const [tokenExpiry, setTokenExpiry] = useState<number | null>(null);
  const [pairingDialogOpen, setPairingDialogOpen] = useState(false);
  const [countdown, setCountdown] = useState(90);
  const [isGeneratingToken, setIsGeneratingToken] = useState(false);

  useEffect(() => {
    if (!pairingDialogOpen || !tokenExpiry) return;

    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((tokenExpiry - Date.now()) / 1000));
      setCountdown(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
      }
    }, 200);

    return () => clearInterval(interval);
  }, [pairingDialogOpen, tokenExpiry]);

  useEffect(() => {
    if (!pairingDialogOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPairingDialogOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pairingDialogOpen]);

  // Poll for Telegram pairing verification while dialog is open
  useEffect(() => {
    if (!pairingDialogOpen) return;

    const interval = setInterval(async () => {
      await refreshProfile();
    }, 3000);

    return () => clearInterval(interval);
  }, [pairingDialogOpen]);

  // Handle successful Telegram pairing closure
  useEffect(() => {
    if (pairingDialogOpen && profile?.telegram_verified) {
      setPairingDialogOpen(false);
      setPairingToken(null);
    }
  }, [profile?.telegram_verified, pairingDialogOpen]);

  const handleLinkTelegram = async () => {
    setIsGeneratingToken(true);
    try {
      const data = await generateTelegramTokenApi();
      if (data.token) {
        setPairingToken(data.token);
        const expiryTime = data.expiresAt ? new Date(data.expiresAt).getTime() : (Date.now() + 90000);
        setTokenExpiry(expiryTime);
        setCountdown(Math.max(0, Math.ceil((expiryTime - Date.now()) / 1000)));
        setPairingDialogOpen(true);
        toast.success("Security pairing token generated!");
      } else {
        throw new Error("Missing token in server response");
      }
    } catch (err: any) {
      console.error("[Telegram Pairing] Error:", err);
      toast.error(err.message || "Failed to generate pairing token.");
    } finally {
      setIsGeneratingToken(false);
    }
  };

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

        {/* ─── LINKED ACCOUNTS SECTION ──────────────────────────── */}
        <div className="glass-panel rounded-[2.5rem] p-8 md:p-10 border border-white/5 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-48 h-48 bg-[#0088cc]/10 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2" />
          <div className="flex items-center gap-3 mb-6">
            <Send className="w-4 h-4 text-[#0088cc] rotate-[320deg] relative -top-0.5" />
            <h3 className="text-sm font-bold text-white uppercase tracking-widest">Linked Accounts</h3>
          </div>

          <div className="space-y-6">
            <div className="bg-black/40 rounded-2xl p-5 border border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#0088cc]/10 border border-[#0088cc]/30 flex items-center justify-center shadow-[0_0_15px_rgba(0,136,204,0.15)] flex-shrink-0">
                  <Send className="w-5 h-5 text-[#0088cc] rotate-[320deg]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-black text-white uppercase tracking-wider">Telegram Bot Integrator</h4>
                    {profile?.telegram_verified ? (
                      <span className="bg-[#10b981]/10 border border-[#10b981]/30 text-[#10b981] text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full shadow-[0_0_10px_rgba(16,185,129,0.1)]">
                        ACTIVE & SECURED
                      </span>
                    ) : (
                      <span className="bg-amber-500/10 border border-amber-500/30 text-amber-500 text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full">
                        DISCONNECTED
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1 uppercase tracking-widest leading-relaxed">
                    {profile?.telegram_verified
                      ? `Successfully paired with active Telegram handle. Secure pulse operational.`
                      : `Pair your Telegram account to receive instant login alerts, security reports, and control the Cyber Chitragupta bot.`}
                  </p>
                  
                  {profile?.telegram_verified && (
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[9px] font-mono uppercase tracking-widest text-muted-foreground bg-black/20 rounded-xl px-3.5 py-2 border border-white/5 w-fit">
                      <span className="flex items-center gap-1.5">
                        <span className="text-white/40">Handle:</span> 
                        <span className="text-[#0088cc] font-bold">@{profile.telegram_username || "Unknown"}</span>
                      </span>
                      <span className="text-white/10 hidden sm:inline">•</span>
                      <span className="flex items-center gap-1.5">
                        <span className="text-white/40">Linked At:</span> 
                        <span className="text-primary/70">{profile.telegram_linked_at ? new Date(profile.telegram_linked_at).toLocaleDateString() : 'N/A'}</span>
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex-shrink-0 w-full md:w-auto">
                <button
                  onClick={handleLinkTelegram}
                  disabled={isGeneratingToken}
                  className={`w-full md:w-auto flex items-center justify-center gap-2 px-5 py-3 rounded-xl border transition-all active:scale-95 text-[10px] font-black uppercase tracking-widest ${
                    profile?.telegram_verified
                      ? 'bg-white/5 border-white/10 text-muted-foreground hover:text-white hover:border-white/20'
                      : 'bg-primary border-primary/20 text-black hover:shadow-[0_0_15px_rgba(182,230,206,0.3)]'
                  } disabled:opacity-50`}
                >
                  {isGeneratingToken ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5 rotate-[320deg]" />
                  )}
                  {profile?.telegram_verified ? 'Request Re-link' : 'Link Telegram'}
                </button>
              </div>
            </div>
          </div>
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

        {pairingDialogOpen && pairingToken && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.button
              type="button"
              aria-label="Close"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-md border-0 cursor-pointer"
              onClick={() => setPairingDialogOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative z-10 w-full max-w-md rounded-[2rem] border border-white/10 bg-[#0a0a0a] p-8 shadow-2xl overflow-hidden"
            >
              {/* Background gradient effect */}
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-48 bg-[#0088cc]/10 rounded-full blur-[80px]" />

              <div className="flex items-center justify-between mb-6 relative z-10">
                <h3 className="text-sm font-black uppercase tracking-widest text-white flex items-center gap-2">
                  <Send className="w-4 h-4 text-[#0088cc] rotate-[320deg]" /> Secure pairing dispatch
                </h3>
                <button
                  type="button"
                  onClick={() => setPairingDialogOpen(false)}
                  className="p-2 rounded-xl hover:bg-white/5 text-muted-foreground transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-6 relative z-10">
                <div className="bg-black/60 rounded-2xl p-5 border border-white/5 text-center">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest mb-4">
                    Your One-Time Pairing Token
                  </p>
                  
                  {/* Monospace character boxes */}
                  <div className="flex justify-center gap-2 font-mono mb-4">
                    {pairingToken.split("").map((char, index) => (
                      <span
                        key={index}
                        className="w-10 h-12 bg-black border border-white/10 rounded-xl flex items-center justify-center text-lg font-black text-white shadow-[0_0_10px_rgba(255,255,255,0.03)]"
                      >
                        {char}
                      </span>
                    ))}
                  </div>

                  {/* Countdown line */}
                  <div className="w-full bg-white/5 rounded-full h-1 overflow-hidden mb-2">
                    <div 
                      className={`h-full transition-all duration-300 ${
                        countdown > 30 ? 'bg-[#0088cc]' : countdown > 10 ? 'bg-amber-500' : 'bg-destructive'
                      }`}
                      style={{ width: `${(countdown / 90) * 100}%` }}
                    />
                  </div>
                  
                  <div className="flex items-center justify-between text-[8px] font-bold text-muted-foreground uppercase tracking-widest px-1">
                    <span>Valid For One-Time Use</span>
                    <span>Expires in <span className="text-white font-black">{countdown}s</span></span>
                  </div>
                </div>

                <div className="bg-[#0088cc]/5 border border-[#0088cc]/10 rounded-2xl p-4 space-y-2">
                  <p className="text-[9px] text-[#0088cc] font-black uppercase tracking-wider flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5" /> Security Protocol Instructions:
                  </p>
                  <ol className="text-[9px] text-muted-foreground list-decimal pl-4 space-y-1 uppercase tracking-widest leading-relaxed">
                    <li>Copy your 6-digit token to clipboard.</li>
                    <li>Launch the Telegram Bot using the dispatcher below.</li>
                    <li>Send the token or click start to pair your profile securely.</li>
                  </ol>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    onClick={async () => {
                      const ok = await copyToClipboard(pairingToken);
                      if (ok) toast.success("Token copied to clipboard!");
                    }}
                    className="flex-1 py-3 rounded-xl bg-white/5 border border-white/10 hover:border-white/20 text-[9px] font-black uppercase tracking-widest text-white transition-colors active:scale-95"
                  >
                    Copy Token
                  </button>
                  <a
                    href={`https://t.me/CyberChitraguptaBot?start=${pairingToken}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-3 rounded-xl bg-[#0088cc] hover:bg-[#0088cc]/95 text-white text-[9px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 transition-all hover:shadow-[0_0_15px_rgba(0,136,204,0.3)] active:scale-95"
                  >
                    Open Bot <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};

export default Profile;
