import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Shield, Eye, EyeOff, Lock, Mail } from "lucide-react";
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
    <div className="min-h-screen bg-background flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background effects */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/5 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-accent/5 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-md">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <img src={logo} alt="Cyber Chitragupta" className="w-32 h-32 object-contain mb-4" />
          <h1 className="font-display text-xl font-bold tracking-wider gradient-text">
            CYBER CHITRAGUPTA
          </h1>
          <p className="text-sm text-muted-foreground mt-2">Intelligence Platform • Secure Access</p>
        </div>

        {/* Login card */}
        <div className="glass-card rounded-2xl p-8 glow-primary">
          <form onSubmit={handleLogin} className="space-y-5">
            {step === "credentials" ? (
              <>
                <div>
                  <label className="text-sm font-medium text-foreground mb-1.5 block">Email</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="agent@cybershastra.in"
                      className="w-full bg-secondary rounded-lg pl-10 pr-4 py-3 text-sm text-foreground placeholder:text-muted-foreground outline-none ring-1 ring-border focus:ring-primary transition-all"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="text-sm font-medium text-foreground mb-1.5 block">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-secondary rounded-lg pl-10 pr-12 py-3 text-sm text-foreground placeholder:text-muted-foreground outline-none ring-1 ring-border focus:ring-primary transition-all"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <label className="flex items-center gap-2 text-muted-foreground">
                    <input type="checkbox" className="rounded accent-primary" />
                    Remember device
                  </label>
                  <button type="button" className="text-primary hover:underline text-sm">
                    Forgot password?
                  </button>
                </div>
              </>
            ) : (
              <div>
                <div className="flex items-center gap-2 mb-4 text-success text-sm">
                  <Shield className="w-4 h-4" />
                  <span>MAC verified • OTP sent to registered phone</span>
                </div>
                <label className="text-sm font-medium text-foreground mb-1.5 block">
                  Enter 6-digit OTP
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="• • • • • •"
                  className="w-full bg-secondary rounded-lg px-4 py-3 text-center text-lg tracking-[0.5em] font-mono text-foreground placeholder:text-muted-foreground outline-none ring-1 ring-border focus:ring-primary transition-all"
                  required
                />
                <p className="text-xs text-muted-foreground mt-2 text-center">
                  Expires in 5:00 minutes
                </p>
              </div>
            )}

            <button
              type="submit"
              className="w-full bg-primary text-primary-foreground py-3 rounded-lg font-semibold text-sm hover:opacity-90 transition-opacity"
            >
              {step === "credentials" ? "Verify Device & Send OTP" : "Login"}
            </button>
          </form>

          {step === "credentials" && (
            <p className="text-center text-sm text-muted-foreground mt-5">
              New user?{" "}
              <button className="text-primary hover:underline">Register here</button>
            </p>
          )}
        </div>

        <p className="text-center text-xs text-muted-foreground mt-6">
          Protected by MAC binding • 5 min inactivity timeout
        </p>
      </div>
    </div>
  );
};

export default Login;
