import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import GlobalBackground from "@/components/GlobalBackground";
import { ArrowLeft, Shield } from "lucide-react";
import logo from "@/assets/logo.png";
import { supabase } from "@/lib/supabase";

const fallbackTerms = `1. Acceptance of Terms
By accessing or using the Cyber Chitragupta platform (the "Platform"), owned and operated by Nivi Cyber Solutions ("Company", "we", "us", or "our"), you agree to be bound by these Terms & Conditions ("Terms"). If you do not agree to all of these Terms, you are prohibited from using the Platform and must discontinue use immediately.

2. Service Eligibility and Registration
2.1. Registration: To access the Platform, you must register for an account. You agree to provide accurate, current, and complete information during registration.
2.2. Access Levels: Access to intelligence modules on the Platform is tiered. Access levels are assigned based on eligibility, verification, and payment tiers.
2.3. MAC Address & Device Binding: To ensure security, your account is bound to the MAC address of the device used upon first login. Any unfamiliar device attempts will be blocked until explicitly approved by an Administrator.

3. Acceptable Use & Restrictions
3.1. Lawful Use: You agree to use the Platform solely for lawful purposes, such as Open Source Intelligence (OSINT) research, training, and legitimate investigative activities.
3.2. Prohibited Activities: You agree NOT to use the Platform for illegal surveillance, cyberstalking, harassment, or unauthorized data gathering; bypass, disable, or tamper with security features; or attempt to extract or scrape bulk data from Platform databases or APIs.
3.3. Screenshot Restrictions: Certain access levels are restricted from using screenshot functionalities and downloading data via built-in system constraints. Circumventing these controls is grounds for immediate termination.

4. Intellectual Property
The Platform, including its software, architecture, UI, design, text, animations, and proprietary databases, is the exclusive property of Nivi Cyber Solutions. You are granted a limited, revocable license to use the Platform in accordance with your verified tier.`;

const Terms = () => {
  const lastRefreshed = useAppRefresh();

  const [content, setContent] = useState<string>("");
  const [updatedAt, setUpdatedAt] = useState<string>("May 4, 2026");
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchTerms = async () => {
      try {
        const { data, error } = await supabase
          .from("policy_settings")
          .select("content, updated_at")
          .eq("key", "terms_and_conditions")
          .single();

        if (error) {
          console.error("Error fetching terms and conditions policy:", error);
          setContent(fallbackTerms);
        } else if (!data?.content) {
          setContent(fallbackTerms);
        } else {
          setContent(data.content);
          if (data.updated_at) {
            setUpdatedAt(new Date(data.updated_at).toLocaleDateString("en-US", {
              month: "long",
              day: "numeric",
              year: "numeric"
            }));
          }
        }
      } catch (err) {
        console.error("Failed to retrieve terms policy settings:", err);
        setContent(fallbackTerms);
      } finally {
        setIsLoading(false);
      }
    };

    fetchTerms();
  }, [lastRefreshed]);

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden bg-transparent selection:bg-primary/30">
      <GlobalBackground />
      <div className="absolute inset-0 bg-gradient-to-b from-[#0e0e0e]/50 via-transparent to-[#050505]/50 pointer-events-none" />

      <motion.div 
        initial={{ opacity: 0, y: 30 }} 
        animate={{ opacity: 1, y: 0 }} 
        transition={{ duration: 0.8 }} 
        className="w-full max-w-[700px] relative z-10 my-12"
      >
        <div className="flex flex-col items-center mb-10 text-center">
          <div className="bg-black/40 border border-white/5 p-4 rounded-[2.5rem] mb-4 shadow-2xl backdrop-blur-3xl transition-all hover:border-primary/20">
            <img src={logo} alt="Cyber Chitragupta" className="w-16 h-16 object-contain" />
          </div>
          <h1 className="text-[20px] font-black tracking-[0.4em] text-white uppercase drop-shadow-[0_0_15px_rgba(255,255,255,0.2)]">CYBER CHITRAGUPTA</h1>
          <p className="text-[9px] text-white/40 mt-2 font-black tracking-[0.3em] uppercase opacity-70">
            TERMS & CONDITIONS
          </p>
        </div>

        <div className="glass-panel rounded-[3rem] p-10 shadow-[0_40px_100px_rgba(0,0,0,0.9)] border border-white/5 bg-[#0a0a0a]/60 backdrop-blur-2xl relative overflow-hidden">
          {/* Tactical Scanning Effect */}
          <motion.div 
            animate={{ y: [-300, 300] }}
            transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
            className="absolute inset-0 w-full h-[1px] bg-primary/10 z-0 pointer-events-none"
          />

          <div className="relative z-10 space-y-8 font-sans text-xs leading-relaxed text-white/80">
            <div className="flex items-center gap-3 border-b border-white/5 pb-4 mb-6">
              <Shield className="w-5 h-5 text-primary" />
              <span className="text-[10px] font-black tracking-[0.25em] text-white uppercase">Last Updated: {updatedAt}</span>
            </div>

            <div className="space-y-4 whitespace-pre-wrap text-white/60">
              {isLoading ? (
                <div className="h-40 flex items-center justify-center">
                  <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary/60">Syncing database matrix...</p>
                </div>
              ) : (
                <p className="text-white/70 leading-relaxed font-sans">{content}</p>
              )}
            </div>

            <div className="space-y-4 border-t border-white/5 pt-6 mt-8">
              <h3 className="text-sm font-black text-white uppercase tracking-wider">Contact Information</h3>
              <p className="text-white/40 text-[10px] uppercase font-mono tracking-widest">
                Nivi Cyber Solutions<br />
                Email: support@nivicybersolutions.com<br />
                Website: https://www.cyberchitragupta.com
              </p>
            </div>

            <div className="pt-6">
              <Link to="/login" className="w-full h-14 bg-white/5 border border-white/10 hover:bg-white/10 rounded-2xl text-[10px] font-black uppercase tracking-[0.25em] text-white flex items-center justify-center gap-3 transition-all hover:border-primary/20 hover:text-primary">
                <ArrowLeft className="w-4 h-4" /> Return to Mainframe
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default Terms;
