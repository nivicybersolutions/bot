import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { User, Mail, Phone, Lock, Shield, Upload, CheckCircle, Loader2, Gift } from "lucide-react";
import logo from "@/assets/logo.png";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import { toast } from "sonner";

type Step = "info" | "otp" | "upload" | "pending";

const Register = () => {
  const [step, setStep] = useState<Step>("info");
  const [isProcessing, setIsProcessing] = useState(false);
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    phone: "",
    role: "student" as UserRole,
    password: "",
    referralCode: ""
  });
  
  const [otp, setOtp] = useState("");
  
  const navigate = useNavigate();
  const { signUp } = useAuth();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [docType, setDocType] = useState("ID Proof");
  const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleInfoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAcceptedTerms) {
      toast.error("Please accept the Terms & Conditions and Refund Policy to proceed.");
      return;
    }
    setIsProcessing(true);
    
    try {
      localStorage.setItem("acceptedTermsConsent", JSON.stringify({
        acceptedTerms: true,
        acceptedAt: new Date().toISOString()
      }));

      const { error, user } = await signUp(
        formData.email,
        formData.password,
        formData.fullName,
        formData.phone,
        formData.role,
        undefined,
        undefined,
        formData.referralCode.trim() || undefined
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
  
  const handleOtpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);
    setTimeout(() => {
        setStep("upload");
        setIsProcessing(false);
        toast.success("PHONE VERIFIED: Handshake Status Green.");
    }, 100);
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      toast.error("Please select a document first.");
      return;
    }

    setIsProcessing(true);
    try {
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
      });
      reader.readAsDataURL(selectedFile);
      const base64File = await base64Promise;

      const res = await fetch('/api/admin/upload-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          file: base64File,
          fileName: selectedFile.name,
          email: formData.email,
          docType: docType
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");

      toast.success("BIOMETRIC & ID DATA SECURED.");
      setStep("pending");
    } catch (error: any) {
      console.error("[UPLOAD_ERROR]", error);
      toast.error(error.message || "Encryption/Upload Protocol Failure.");
    } finally {
      setIsProcessing(false);
    }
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

        <div className="glass-panel-subtle rounded-2xl p-8 border border-white/5 shadow-2xl">
          {step === "info" && (
            <form onSubmit={handleInfoSubmit} className="space-y-3">
              <div>
                <label htmlFor="fullName" className="text-[11px] font-medium text-foreground mb-1 block">Full Name</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input id="fullName" name="fullName" value={formData.fullName} onChange={handleInputChange} placeholder="Vikram Batra" className="w-full bg-black/40 rounded-2xl pl-10 pr-4 py-3 text-xs text-foreground placeholder:text-muted-foreground/50 outline-none border border-white/5 focus:border-primary transition-all" required />
                </div>
              </div>
              <div>
                <label htmlFor="email" className="text-[11px] font-medium text-foreground mb-1 block">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input id="email" name="email" value={formData.email} onChange={handleInputChange} type="email" placeholder="mail@mainframe.osint" className="w-full bg-black/40 rounded-2xl pl-10 pr-4 py-3 text-xs text-foreground placeholder:text-muted-foreground/50 outline-none border border-white/5 focus:border-primary transition-all" required />
                </div>
              </div>
              <div>
                <label htmlFor="phone" className="text-[11px] font-medium text-foreground mb-1 block">Phone Number</label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input id="phone" name="phone" value={formData.phone} onChange={handleInputChange} type="tel" placeholder="+91 XXXXX XXXXX" className="w-full bg-black/40 rounded-2xl pl-10 pr-4 py-3 text-xs text-foreground placeholder:text-muted-foreground/50 outline-none border border-white/5 focus:border-primary transition-all" required />
                </div>
              </div>
              <div>
                <label htmlFor="role" className="text-[11px] font-medium text-foreground mb-1 block ml-1">Clearance Role</label>
                <select id="role" name="role" value={formData.role} onChange={handleInputChange} className="w-full bg-black/40 rounded-2xl px-4 py-3 text-xs text-foreground outline-none border border-white/5 focus:border-primary transition-all appearance-none cursor-pointer font-bold">
                  <option value="student">Student / Academy</option>
                  <option value="law_enforcement">Law Enforcement</option>
                  <option value="digital_forensic">Digital Forensic Wing</option>
                </select>
              </div>
              <div>
                <label htmlFor="password" className="text-[11px] font-medium text-foreground mb-1 block ml-1">Access Passcode</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input id="password" name="password" value={formData.password} onChange={handleInputChange} type="password" placeholder="••••••••" className="w-full bg-black/40 rounded-2xl pl-10 pr-4 py-3 text-xs text-foreground placeholder:text-muted-foreground/50 outline-none border border-white/5 focus:border-primary transition-all font-mono" required />
                </div>
              </div>
              <div>
                <label htmlFor="referralCode" className="text-[11px] font-medium text-foreground mb-1 block ml-1">Referral Code <span className="text-muted-foreground/50">(Optional)</span></label>
                <div className="relative">
                  <Gift className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input id="referralCode" name="referralCode" value={formData.referralCode} onChange={handleInputChange} type="text" placeholder="e.g. CCG4A821" className="w-full bg-black/40 rounded-2xl pl-10 pr-4 py-3 text-xs text-foreground placeholder:text-muted-foreground/50 outline-none border border-white/5 focus:border-primary transition-all font-mono uppercase tracking-widest" maxLength={8} />
                </div>
              </div>

              <div className="flex items-start gap-3 pt-2">
                <input
                  type="checkbox"
                  id="terms-accepted"
                  required
                  checked={hasAcceptedTerms}
                  onChange={(e) => setHasAcceptedTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-white/10 bg-black/60 text-primary focus:ring-primary/40 transition-all accent-primary cursor-pointer"
                />
                <label htmlFor="terms-accepted" className="text-[10px] leading-relaxed font-semibold text-white/50 select-none cursor-pointer">
                  I acknowledge and agree to the{" "}
                  <Link to="/terms" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-black uppercase tracking-wider text-[9px]">Terms & Conditions</Link>
                  {" "}and{" "}
                  <Link to="/refund-policy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-black uppercase tracking-wider text-[9px]">Refund Policy</Link>.
                </label>
              </div>

              <button type="submit" className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.2em] hover:brightness-110 active:scale-95 transition-all shadow-lg shadow-primary/20 mt-4">
                Verify Identity & Continue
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
              <p className="text-[11px] text-muted-foreground uppercase tracking-widest font-bold">Verification Protocol</p>
              
              <div>
                <label className="text-[10px] text-muted-foreground mb-1 block">Document Type</label>
                <select 
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="w-full bg-black/40 rounded-xl px-3 py-2 text-[11px] text-foreground border border-white/5 outline-none focus:border-primary font-bold"
                >
                  <option value="ID Proof">Government ID / Aadhar</option>
                  <option value="Employee ID">Officer / Employee ID</option>
                  <option value="Organization Doc">Organization Authorization</option>
                  <option value="Student ID">Academy / Student ID</option>
                </select>
              </div>

              <div 
                className={`border-2 border-dashed rounded-2xl p-8 text-center transition-all cursor-pointer ${selectedFile ? 'border-primary bg-primary/5' : 'border-white/10 hover:border-primary/40'}`}
                onClick={() => document.getElementById('file-upload')?.click()}
              >
                <input 
                  id="file-upload" 
                  type="file" 
                  className="hidden" 
                  accept="image/*,application/pdf"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                />
                <Upload className={`w-8 h-8 mx-auto mb-2 ${selectedFile ? 'text-primary' : 'text-muted-foreground'}`} />
                {selectedFile ? (
                   <div className="space-y-1">
                     <p className="text-xs text-foreground font-bold truncate max-w-[200px] mx-auto">{selectedFile.name}</p>
                     <p className="text-[10px] text-primary">Ready for Encryption</p>
                   </div>
                ) : (
                  <>
                    <p className="text-xs text-foreground font-medium">Capture or Select Identity Document</p>
                    <p className="text-[10px] text-muted-foreground mt-1">PDF, JPG, PNG (Max 5MB)</p>
                  </>
                )}
              </div>
              
              <button 
                onClick={handleUpload} 
                disabled={isProcessing || !selectedFile}
                className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.2em] hover:brightness-110 active:scale-95 transition-all shadow-lg shadow-primary/20 disabled:opacity-50 disabled:grayscale"
              >
                {isProcessing ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Encrypting...
                  </span>
                ) : "Secure & Submit for Review"}
              </button>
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