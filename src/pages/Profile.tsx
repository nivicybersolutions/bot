import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { User, Mail, Phone, Shield, MonitorSmartphone, Lock, Edit2, Check, X, RefreshCcw } from "lucide-react";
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
