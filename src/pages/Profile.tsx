import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { User, Mail, Phone, Shield, MonitorSmartphone, Lock, Edit2, Check, X, RefreshCcw, Gift, Copy, Users, Share2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import avatar from "@/assets/avatar.png";

const Profile = () => {

  const { user, profile, updateProfile } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [updateModal, setUpdateModal] = useState<{isOpen: boolean; field: string}>({ isOpen: false, field: 'phone' });
  const [updateRequest, setUpdateRequest] = useState({ newValue: "", reason: "" });
  const [passwords, setPasswords] = useState({ new: "", confirm: "" });
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // --- REFERRAL PROGRAM STATE ---
  const [referralData, setReferralData] = useState<{
    referral_code: string | null;
    total_referrals: number;
    total_credits_earned: number;
    referral_history: { id: string; referred_name: string; reward: number; date: string }[];
  } | null>(null);
  const [isLoadingReferral, setIsLoadingReferral] = useState(true);
  const [codeCopied, setCodeCopied] = useState(false);

  // Local state for editable fields
  const [formData, setFormData] = useState({
    full_name: profile?.full_name || "",
    phone: profile?.phone || "",
  });

  // Sync local state when profile loads
  useEffect(() => {
    if (profile) {
      setFormData({
        full_name: profile.full_name || "",
        phone: profile.phone || "",
      });
    }
  }, [profile]);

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

  const handleUpdate = async () => {
    setIsSubmitting(true);
    try {
      const { error } = await updateProfile(formData);
      if (error) throw error;
      toast.success("Profile updated successfully");
      setIsEditing(false);
    } catch (error: any) {
      toast.error(error.message || "Failed to update profile");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwords.new) return toast.error("Please enter a new password.");
    if (passwords.new !== passwords.confirm) return toast.error("Passwords do not match.");
    if (passwords.new.length < 6) return toast.error("Password must be at least 6 characters.");
    
    setIsChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: passwords.new });
      if (error) throw error;
      toast.success("Password updated successfully.");
      setPasswords({ new: "", confirm: "" });
    } catch (err: any) {
      toast.error(err.message || "Failed to update password.");
    } finally {
      setIsChangingPassword(false);
    }
  };

  const submitUpdateRequest = async () => {
    if (!updateRequest.newValue || !updateRequest.reason) {
      return toast.error("Please provide both the new value and a reason.");
    }

    try {
      const { error } = await supabase.from('admin_notifications').insert({
         type: 'profile_update',
         node_name: profile?.full_name || 'User',
         reason: `Update Request (${updateModal.field}): ${updateRequest.newValue}`,
         message: `Reason: ${updateRequest.reason}`
      });
      if (error) throw error;
      toast.success("Update request sent to administrators.");
      setUpdateModal({ isOpen: false, field: 'phone' });
      setUpdateRequest({ newValue: "", reason: "" });
    } catch (err: any) {
      toast.error("Failed to submit request.");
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
      value: profile?.role?.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()), 
      editable: false 
    },
    { 
      icon: Shield, 
      label: "Level", 
      value: `Level ${profile?.level || 1}`, 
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
        {!isEditing ? (
          <button 
            onClick={() => setIsEditing(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all text-[10px] font-bold uppercase tracking-widest"
          >
            <Edit2 className="w-3 h-3" /> Edit Profile
          </button>
        ) : (
          <div className="flex gap-2">
            <button 
              onClick={() => {
                setIsEditing(false);
                setFormData({
                  full_name: profile?.full_name || "",
                  phone: profile?.phone || "",
                });
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-destructive/10 border border-destructive/20 hover:bg-destructive/20 transition-all text-[10px] font-bold uppercase tracking-widest text-destructive"
            >
              <X className="w-3 h-3" /> Cancel
            </button>
            <button 
              onClick={handleUpdate}
              disabled={isSubmitting}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary/20 border border-primary/30 hover:bg-primary/30 transition-all text-[10px] font-bold uppercase tracking-widest text-primary shadow-[0_0_15px_rgba(182,230,206,0.2)]"
            >
              {isSubmitting ? <RefreshCcw className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} 
              Save Changes
            </button>
          </div>
        )}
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
                Agent ID: <span className="text-primary/70">{profile?.id?.slice(0, 8)}</span> • Access Level {profile?.level}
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
                
                {isEditing && f.editable ? (
                  <input
                    type="text"
                    value={formData[f.key as keyof typeof formData]}
                    onChange={(e) => setFormData({ ...formData, [f.key!]: e.target.value })}
                    placeholder={f.placeholder}
                    className="w-full bg-black/40 rounded-2xl px-4 py-3 text-xs text-white border border-white/10 focus:border-primary/50 outline-none transition-all shadow-inner"
                  />
                ) : (
                  <div className="flex items-center justify-between bg-white/5 rounded-2xl px-4 py-3 border border-white/5 group-hover:border-white/10 transition-all">
                    <span className={`text-xs ${(!f.value && f.key === 'phone') ? 'text-white/90' : !f.value ? 'text-destructive/70 font-bold' : 'text-white/90'}`}>
                      {f.value || (f.key === 'phone' ? user?.phone : null) || "REQUIRED FIELD MISSING"}
                    </span>
                    {!f.editable && <Lock className="w-3 h-3 text-white/10" />}
                    {f.key === 'phone' && !isEditing && (
                      <button 
                        onClick={() => setUpdateModal({ isOpen: true, field: 'phone' })}
                        className="text-[9px] font-bold uppercase tracking-widest text-primary border border-primary/20 bg-primary/5 px-3 py-1.5 rounded-lg hover:bg-primary hover:text-black transition-colors"
                      >
                        Ask for Update
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="glass-panel rounded-[2.5rem] p-8 md:p-10 border border-white/5 relative overflow-hidden">
          <div className="flex items-center gap-3 mb-6">
            <Lock className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-bold text-white uppercase tracking-widest">Password Settings</h3>
          </div>
          
          <form className="grid grid-cols-1 md:grid-cols-2 gap-6" onSubmit={handlePasswordChange}>
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest ml-1">New Password</label>
              <input 
                type="password" 
                value={passwords.new}
                onChange={(e) => setPasswords({ ...passwords, new: e.target.value })}
                placeholder="••••••••" 
                className="w-full bg-black/40 rounded-2xl px-4 py-3.5 text-xs text-white placeholder:text-muted-foreground/20 border border-white/10 outline-none focus:border-primary/50 transition-all" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest ml-1">Confirm Password</label>
              <input 
                type="password" 
                value={passwords.confirm}
                onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
                placeholder="••••••••" 
                className="w-full bg-black/40 rounded-2xl px-4 py-3.5 text-xs text-white placeholder:text-muted-foreground/20 border border-white/10 outline-none focus:border-primary/50 transition-all" 
              />
            </div>
            <div className="md:col-span-2 flex justify-end">
              <button 
                type="submit" 
                disabled={isChangingPassword}
                className="bg-[#B0E4CC]/10 text-[#B0E4CC] border border-[#B0E4CC]/30 px-6 py-3 rounded-2xl font-bold text-[10px] uppercase tracking-widest hover:bg-[#B0E4CC]/20 transition-all disabled:opacity-50"
              >
                {isChangingPassword ? <RefreshCcw className="w-3 h-3 animate-spin inline mr-2" /> : null}
                Change Password
              </button>
            </div>
          </form>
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

      {/* UPDATE REQUEST MODAL */}
      {updateModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#0a0a0a] border border-white/10 rounded-3xl p-6 md:p-8 w-full max-w-md shadow-2xl relative">
            <button onClick={() => setUpdateModal({ isOpen: false, field: 'phone' })} className="absolute top-4 right-4 text-white/40 hover:text-white transition-colors">
              <X className="w-5 h-5" />
            </button>
            
            <div className="mb-6">
              <h3 className="text-sm font-bold text-white uppercase tracking-widest flex items-center gap-2">
                <Shield className="w-4 h-4 text-primary" /> Request Credential Update
              </h3>
              <p className="text-[10px] text-muted-foreground mt-2 uppercase tracking-widest">Submit a formal request to the Admin desk to update your {updateModal.field}.</p>
            </div>
            
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest ml-1">New Requested {updateModal.field}</label>
                <input 
                  type="text" 
                  value={updateRequest.newValue} 
                  onChange={(e) => setUpdateRequest({ ...updateRequest, newValue: e.target.value })} 
                  placeholder={`Enter new ${updateModal.field}`} 
                  className="w-full bg-black/40 rounded-2xl px-4 py-3.5 text-xs text-white border border-white/10 outline-none focus:border-primary/50 transition-all" 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest ml-1">Reason / Justification</label>
                <textarea 
                  value={updateRequest.reason} 
                  onChange={(e) => setUpdateRequest({ ...updateRequest, reason: e.target.value })} 
                  placeholder="Why are you requesting this change?" 
                  className="w-full bg-black/40 rounded-2xl px-4 py-3.5 text-xs text-white border border-white/10 outline-none focus:border-primary/50 transition-all min-h-[100px] resize-none" 
                />
              </div>
              
              <button 
                onClick={submitUpdateRequest}
                className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.2em] relative overflow-hidden group shadow-[0_0_15px_rgba(182,230,206,0.2)] mt-2"
              >
                Submit Request To Admin
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Profile;
