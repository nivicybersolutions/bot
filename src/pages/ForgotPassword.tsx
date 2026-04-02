import { useState } from "react";
import { Link } from "react-router-dom";
import { Mail, Shield, CheckCircle } from "lucide-react";
import logo from "@/assets/logo.png";

const ForgotPassword = () => {
  const [step, setStep] = useState<"email" | "otp" | "reset" | "done">("email");

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-6">
          <img src={logo} alt="Cyber Chitragupta" className="w-12 h-12 object-contain mb-2" />
          <h1 className="text-sm font-bold text-foreground">Reset Password</h1>
          <p className="text-[11px] text-muted-foreground mt-0.5">Double verification required</p>
        </div>

        <div className="bg-card rounded-xl p-6 border border-border">
          {step === "email" && (
            <form onSubmit={(e) => { e.preventDefault(); setStep("otp"); }} className="space-y-4">
              <div>
                <label htmlFor="email" className="text-[11px] font-medium text-foreground mb-1 block">Registered Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <input id="email" name="email" type="email" placeholder="agent@chitragupta.in" className="w-full bg-secondary rounded-lg pl-9 pr-3 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none border border-border focus:border-primary" required />
                </div>
              </div>
              <button type="submit" className="w-full bg-primary text-primary-foreground py-2.5 rounded-lg font-semibold text-xs btn-active">Send OTP</button>
            </form>
          )}
          {step === "otp" && (
            <form onSubmit={(e) => { e.preventDefault(); setStep("reset"); }} className="space-y-4">
              <div className="flex items-center gap-2 text-success text-[11px]"><Shield className="w-3.5 h-3.5" /><span>OTP sent to registered phone</span></div>
              <label htmlFor="otp" className="sr-only">Enter 6-digit OTP</label>
              <input id="otp" name="otp" type="text" maxLength={6} placeholder="• • • • • •" className="w-full bg-secondary rounded-lg px-3 py-2.5 text-center text-sm tracking-[0.5em] font-mono text-foreground placeholder:text-muted-foreground outline-none border border-border focus:border-primary" required />
              <button type="submit" className="w-full bg-primary text-primary-foreground py-2.5 rounded-lg font-semibold text-xs btn-active">Verify</button>
            </form>
          )}
          {step === "reset" && (
            <form onSubmit={(e) => { e.preventDefault(); setStep("done"); }} className="space-y-4">
              <div><label htmlFor="new-password" className="text-[11px] font-medium text-foreground mb-1 block">New Password</label><input id="new-password" name="new-password" type="password" placeholder="••••••••" className="w-full bg-secondary rounded-lg px-3 py-2.5 text-xs text-foreground outline-none border border-border focus:border-primary" required /></div>
              <div><label htmlFor="confirm-password" className="text-[11px] font-medium text-foreground mb-1 block">Confirm Password</label><input id="confirm-password" name="confirm-password" type="password" placeholder="••••••••" className="w-full bg-secondary rounded-lg px-3 py-2.5 text-xs text-foreground outline-none border border-border focus:border-primary" required /></div>
              <button type="submit" className="w-full bg-primary text-primary-foreground py-2.5 rounded-lg font-semibold text-xs btn-active">Reset Password</button>
            </form>
          )}
          {step === "done" && (
            <div className="text-center py-4">
              <CheckCircle className="w-10 h-10 text-success mx-auto mb-2" />
              <p className="text-sm font-semibold text-foreground mb-1">Password Reset</p>
              <Link to="/login" className="text-[11px] text-primary hover:underline">Back to Login</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;