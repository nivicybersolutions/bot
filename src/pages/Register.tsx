import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { User, Mail, Phone, Lock, Shield, Upload, CheckCircle, Loader2 } from "lucide-react";
import logo from "@/assets/logo.png";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import { toast } from "sonner";

type Step = "info" | "upload" | "pending";

const Register = () => {
  const [step, setStep] = useState<Step>("info");
  const [isProcessing, setIsProcessing] = useState(false);
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    phone: "",
    role: "student" as UserRole,
    password: ""
  });
  
  const navigate = useNavigate();
  const { signUp } = useAuth();

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleInfoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);
    
    try {
      const { error, user } = await signUp(
        formData.email,
        formData.password,
        formData.fullName,
        formData.phone,
        formData.role
      );
      
      if (error) throw error;
      
      toast.success("IDENTITY RECORDED: Phase 1 Handshake Complete.");
      setStep("upload");
    } catch (error: any) {
      toast.error(error.message || "Protocol Failure: Could not register vector.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUpload = () => {
    setIsProcessing(true);
    // Simulate encryption and upload
    setTimeout(() => {
      setStep("pending");
      setIsProcessing(false);
      toast.success("BIOMETRIC & ID DATA SECURED.");
    }, 1500);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-4">
          <img src={logo} alt="Cyber Chitragupta" className="w-12 h-12 object-contain mb-2" />
          <h1 className="text-sm font-bold text-foreground">Create Account</h1>
          <p className="text-[11px] text-muted-foreground mt-0.5">Cyber Chitragupta Intelligence Platform</p>
        </div>

        {/* Step indicator */}
        <div className="flex items-center justify-center gap-2 mb-5">
          {["Info", "OTP", "ID Upload", "Review"].map((s, i) => {
            const steps: Step[] = ["info", "otp", "upload", "pending"];
            const isActive = steps.indexOf(step) >= i;
            return (
              <div key={s} className="flex items-center gap-2">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${isActive ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>
                  {i + 1}
                </div>
                <span className={`text-[10px] ${isActive ? "text-foreground" : "text-muted-foreground"}`}>{s}</span>
                {i < 3 && <div className={`w-6 h-px ${isActive ? "bg-primary" : "bg-border"}`} />}
              </div>
            );
          })}
        </div>

        <div className="bg-card rounded-xl p-6 border border-border">
          {step === "info" && (
            <form onSubmit={handleInfoSubmit} className="space-y-3">
              <div>
                <label htmlFor="full-name" className="text-[11px] font-medium text-foreground mb-1 block">Full Name</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <input id="full-name" name="full-name" placeholder="John Doe" className="w-full bg-secondary rounded-lg pl-9 pr-3 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none border border-border focus:border-primary transition-colors" required />
                </div>
              </div>
              <div>
                <label htmlFor="email" className="text-[11px] font-medium text-foreground mb-1 block">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <input id="email" name="email" type="email" placeholder="you@example.com" className="w-full bg-secondary rounded-lg pl-9 pr-3 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none border border-border focus:border-primary transition-colors" required />
                </div>
              </div>
              <div>
                <label htmlFor="phone" className="text-[11px] font-medium text-foreground mb-1 block">Phone Number</label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <input id="phone" name="phone" type="tel" placeholder="+91 98765 43210" className="w-full bg-secondary rounded-lg pl-9 pr-3 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none border border-border focus:border-primary transition-colors" required />
                </div>
              </div>
              <div>
                <label htmlFor="role" className="text-[11px] font-medium text-foreground mb-1 block">Role</label>
                <select id="role" name="role" className="w-full bg-secondary rounded-lg px-3 py-2.5 text-xs text-foreground outline-none border border-border focus:border-primary transition-colors">
                  <option>Student</option>
                  <option>Law Enforcement</option>
                  <option>Digital Forensic</option>
                </select>
              </div>
              <div>
                <label htmlFor="password" className="text-[11px] font-medium text-foreground mb-1 block">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <input id="password" name="password" type="password" placeholder="••••••••" className="w-full bg-secondary rounded-lg pl-9 pr-3 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none border border-border focus:border-primary transition-colors" required />
                </div>
              </div>
              <button type="submit" className="w-full bg-primary text-primary-foreground py-2.5 rounded-lg font-semibold text-xs hover:opacity-90 btn-active">
                Continue & Verify Phone
              </button>
            </form>
          )}

          {step === "otp" && (
            <form onSubmit={handleOtpSubmit} className="space-y-4">
              <div className="flex items-center gap-2 text-success text-[11px]">
                <Shield className="w-3.5 h-3.5" />
                <span>OTP sent to your registered phone</span>
              </div>
              <div>
                <label htmlFor="otp" className="text-[11px] font-medium text-foreground mb-1 block">Enter 6-digit OTP</label>
                <input id="otp" name="otp" type="text" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} placeholder="• • • • • •" className="w-full bg-secondary rounded-lg px-3 py-2.5 text-center text-sm tracking-[0.5em] font-mono text-foreground placeholder:text-muted-foreground outline-none border border-border focus:border-primary" required />
                <p className="text-[10px] text-muted-foreground mt-1 text-center">Expires in 5:00 minutes</p>
              </div>
              <button type="submit" className="w-full bg-primary text-primary-foreground py-2.5 rounded-lg font-semibold text-xs hover:opacity-90 btn-active">Verify OTP</button>
              <button type="button" className="w-full text-[11px] text-muted-foreground hover:text-foreground">Resend OTP</button>
            </form>
          )}

          {step === "upload" && (
            <div className="space-y-4">
              <p className="text-[11px] text-muted-foreground">Upload your ID proof for verification.</p>
              <div className="border-2 border-dashed border-border rounded-xl p-8 text-center hover:border-primary/50 transition-colors cursor-pointer" onClick={handleUpload}>
                <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                <p className="text-xs text-foreground font-medium">Click to upload or drag & drop</p>
                <p className="text-[10px] text-muted-foreground mt-1">Student ID / Officer ID / Org Document</p>
              </div>
              <button onClick={handleUpload} className="w-full bg-primary text-primary-foreground py-2.5 rounded-lg font-semibold text-xs hover:opacity-90 btn-active">Submit for Review</button>
            </div>
          )}

          {step === "pending" && (
            <div className="text-center py-6">
              <CheckCircle className="w-12 h-12 text-success mx-auto mb-3" />
              <h3 className="text-sm font-semibold text-foreground mb-1">Registration Submitted</h3>
              <p className="text-[11px] text-muted-foreground mb-4">Your account is pending admin approval. You'll receive an email and SMS once activated.</p>
              <Link to="/login" className="text-[11px] text-primary hover:underline">← Back to Login</Link>
            </div>
          )}
        </div>
        {step === "info" && (
          <p className="text-center text-[11px] text-muted-foreground mt-4">
            Already have an account? <Link to="/login" className="text-primary hover:underline">Login</Link>
          </p>
        )}
      </div>
    </div>
  );
};

export default Register;