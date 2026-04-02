import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail, Shield } from "lucide-react";
import { motion, useMotionValue, useTransform, useSpring } from "framer-motion";
import logo from "@/assets/logo.png";

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState<"credentials" | "otp">("credentials");
  const [otp, setOtp] = useState("");
  const navigate = useNavigate();

  // Parallax values
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const mouseXSpring = useSpring(x);
  const mouseYSpring = useSpring(y);

  const rotateX = useTransform(mouseYSpring, [-0.5, 0.5], ["10deg", "-10deg"]);
  const rotateY = useTransform(mouseXSpring, [-0.5, 0.5], ["-10deg", "10deg"]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const xPct = mouseX / width - 0.5;
    const yPct = mouseY / height - 0.5;
    x.set(xPct);
    y.set(yPct);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === "credentials") {
      setStep("otp");
    } else {
      navigate("/dashboard");
    }
  };

  return (
    <div 
      className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden perspective-1000"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <motion.div 
        style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        className="w-full max-w-sm relative z-10"
      >
        <motion.div 
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.6 }}
          className="flex flex-col items-center mb-8 drop-shadow-2xl"
          style={{ transform: "translateZ(50px)" }}
        >
          <motion.div 
            animate={{ y: [0, -10, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            className="glass-panel p-6 rounded-[2rem] mb-4 flex items-center justify-center shadow-[0_0_30px_rgba(182,230,206,0.15)]"
          >
            <img src={logo} alt="Cyber Chitragupta" className="w-32 h-32 md:w-40 md:h-40 object-contain drop-shadow-2xl" />
          </motion.div>
          <h1 className="text-lg font-bold tracking-wider text-white drop-shadow-md">CYBER CHITRAGUPTA</h1>
          <p className="text-xs text-white/80 mt-1 font-medium">Intelligence Platform • Secure Access</p>
        </motion.div>

        <motion.div 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.4, duration: 0.6 }}
          className="glass-panel rounded-3xl p-6 md:p-8 shadow-[0_20px_50px_rgba(0,0,0,0.5)] border border-white/5"
          style={{ transform: "translateZ(30px)" }}
        >
          <form onSubmit={handleLogin} className="space-y-4">
            {step === "credentials" ? (
              <>
                <motion.div
                  initial={{ x: -10, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ delay: 0.5 }}
                >
                  <label htmlFor="email" className="text-[11px] font-medium text-foreground mb-1.5 block">Email</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                    <input
                      id="email"
                      name="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="agent@chitragupta.in"
                      className="w-full bg-secondary/50 rounded-lg pl-9 pr-3 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none border border-white/10 focus:border-primary focus:ring-1 focus:ring-primary/50 focus:shadow-[0_0_15px_rgba(182,230,206,0.2)] transition-all duration-300"
                      required
                    />
                  </div>
                </motion.div>
                <motion.div
                  initial={{ x: -10, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ delay: 0.6 }}
                >
                  <label htmlFor="password" className="text-[11px] font-medium text-foreground mb-1.5 block">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-secondary/50 rounded-lg pl-9 pr-10 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none border border-white/10 focus:border-primary focus:ring-1 focus:ring-primary/50 focus:shadow-[0_0_15px_rgba(182,230,206,0.2)] transition-all duration-300"
                      required
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} title={showPassword ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </motion.div>
                <div className="flex items-center justify-between text-[11px]">
                  <label className="flex items-center gap-1.5 text-muted-foreground cursor-pointer">
                    <input type="checkbox" className="rounded accent-primary w-3 h-3" />
                    Remember device
                  </label>
                  <Link to="/forgot-password" className="text-primary hover:underline">Forgot password?</Link>
                </div>
              </>
            ) : (
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
              >
                <div className="flex items-center gap-2 mb-3 text-success text-[11px]">
                  <Shield className="w-3.5 h-3.5" />
                  <span>MAC verified • OTP sent to registered phone</span>
                </div>
                <label htmlFor="otp" className="text-[11px] font-medium text-foreground mb-1.5 block">Enter 6-digit OTP</label>
                <input
                  id="otp"
                  name="otp"
                  type="text"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="• • • • • •"
                  className="w-full bg-secondary rounded-lg px-3 py-2.5 text-center text-sm tracking-[0.5em] font-mono text-foreground placeholder:text-muted-foreground outline-none border border-border focus:border-primary transition-colors"
                  required
                />
                <p className="text-[10px] text-muted-foreground mt-1.5 text-center">Expires in 5:00 minutes</p>
              </motion.div>
            )}
            <motion.button 
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="submit" 
              className="w-full bg-primary text-primary-foreground py-2.5 rounded-lg font-semibold text-xs hover:opacity-90 transition-opacity btn-active shadow-[0_5px_15px_rgba(182,230,206,0.2)]"
            >
              {step === "credentials" ? "Verify Device & Send OTP" : "Login"}
            </motion.button>
          </form>
          {step === "credentials" && (
            <p className="text-center text-[11px] text-muted-foreground mt-4">
              New user? <Link to="/register" className="text-primary hover:underline">Register here</Link>
            </p>
          )}
        </motion.div>
        <motion.p 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1 }}
          className="text-center text-[10px] text-muted-foreground mt-4"
        >
          Protected by MAC binding • 5 min inactivity timeout
        </motion.p>
      </motion.div>
    </div>
  );
};

export default Login;