import { useAuth } from "@/contexts/AuthContext";
import { User, Mail, Phone, Shield, MonitorSmartphone, Lock } from "lucide-react";
import avatar from "@/assets/avatar.png";

const Profile = () => {
  const { user } = useAuth();

  const fields = [
    { icon: User, label: "Full Name", value: user?.name, locked: false },
    { icon: Mail, label: "Email", value: user?.email, locked: true },
    { icon: Phone, label: "Phone", value: user?.phone, locked: true },
    { icon: Shield, label: "Role", value: user?.role?.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()), locked: true },
    { icon: Shield, label: "Level", value: `Level ${user?.level}`, locked: true },
    { icon: MonitorSmartphone, label: "MAC Address", value: user?.macAddress, locked: true },
  ];

  return (
    <div className="space-y-4 w-full h-full">
      <div className="max-w-lg animate-slide-in">
        <div className="bg-card rounded-xl p-6 border border-border space-y-4">
          <div className="flex items-center gap-3 pb-4 border-b border-border">
            <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-primary/20 shadow-[0_0_15px_rgba(182,230,206,0.3)] bg-primary/10 flex items-center justify-center">
              {avatar ? (
                <img src={avatar} alt={user?.name || "User"} className="w-full h-full object-cover" />
              ) : (
                <User className="w-6 h-6 text-primary" />
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">{user?.name}</p>
              <p className="text-[10px] text-muted-foreground">Member since {user?.createdAt}</p>
            </div>
          </div>
          {fields.map((f) => (
            <div key={f.label} className="flex items-center justify-between py-2">
              <div className="flex items-center gap-2">
                <f.icon className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">{f.label}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-foreground">{f.value}</span>
                {f.locked && <Lock className="w-3 h-3 text-muted-foreground" />}
              </div>
            </div>
          ))}
        </div>

        <div className="bg-card rounded-xl p-6 border border-border mt-4">
          <h3 className="text-sm font-semibold text-foreground mb-3">Change Password</h3>
          <form className="space-y-3">
            <input type="password" placeholder="Current password" className="w-full bg-secondary rounded-lg px-3 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none border border-border focus:border-primary" />
            <input type="password" placeholder="New password" className="w-full bg-secondary rounded-lg px-3 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none border border-border focus:border-primary" />
            <input type="password" placeholder="Confirm new password" className="w-full bg-secondary rounded-lg px-3 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none border border-border focus:border-primary" />
            <button type="submit" className="bg-primary text-primary-foreground px-4 py-2 rounded-lg font-semibold text-xs hover:opacity-90 btn-active">Update Password</button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Profile;
