import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail, Shield } from "lucide-react";
import logo from "@/assets/logo.png";

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState<"credentials" | "otp">("credentials");
  const [otp, setOtp] = useState("");
  const navigate = useNavigate();

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === "credentials") {
      setStep("otp");
    } else {
      navigate("/dashboard");
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <img src={logo} alt="Cyber Chitragupta" className="w-16 h-16 object-contain mb-3" />
          <h1 className="text-base font-bold tracking-wider text-foreground">CYBER CHITRAGUPTA</h1>
          <p className="text-[11px] text-muted-foreground mt-1">Intelligence Platform • Secure Access</p>
        </div>

        <div className="bg-card rounded-xl p-6 border border-border">
          <form onSubmit={handleLogin} className="space-y-4">
            {step === "credentials" ? (
              <>
                <div>
                  <label className="text-[11px] font-medium text-foreground mb-1.5 block">Email</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="agent@chitragupta.in"
                      className="w-full bg-secondary rounded-lg pl-9 pr-3 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none border border-border focus:border-primary transition-colors"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-foreground mb-1.5 block">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-secondary rounded-lg pl-9 pr-10 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none border border-border focus:border-primary transition-colors"
                      required
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <label className="flex items-center gap-1.5 text-muted-foreground cursor-pointer">
                    <input type="checkbox" className="rounded accent-primary w-3 h-3" />
                    Remember device
                  </label>
                  <Link to="/forgot-password" className="text-primary hover:underline">Forgot password?</Link>
                </div>
              </>
            ) : (
              <div>
                <div className="flex items-center gap-2 mb-3 text-success text-[11px]">
                  <Shield className="w-3.5 h-3.5" />
                  <span>MAC verified • OTP sent to registered phone</span>
                </div>
                <label className="text-[11px] font-medium text-foreground mb-1.5 block">Enter 6-digit OTP</label>
                <input
                  type="text"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="• • • • • •"
                  className="w-full bg-secondary rounded-lg px-3 py-2.5 text-center text-sm tracking-[0.5em] font-mono text-foreground placeholder:text-muted-foreground outline-none border border-border focus:border-primary transition-colors"
                  required
                />
                <p className="text-[10px] text-muted-foreground mt-1.5 text-center">Expires in 5:00 minutes</p>
              </div>
            )}
            <button type="submit" className="w-full bg-primary text-primary-foreground py-2.5 rounded-lg font-semibold text-xs hover:opacity-90 transition-opacity btn-active">
              {step === "credentials" ? "Verify Device & Send OTP" : "Login"}
            </button>
          </form>
          {step === "credentials" && (
            <p className="text-center text-[11px] text-muted-foreground mt-4">
              New user? <Link to="/register" className="text-primary hover:underline">Register here</Link>
            </p>
          )}
        </div>
        <p className="text-center text-[10px] text-muted-foreground mt-4">Protected by MAC binding • 5 min inactivity timeout</p>
      </div>
    </div>
  );
};

export default Login;