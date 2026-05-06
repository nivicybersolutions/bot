import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import GlobalBackground from "@/components/GlobalBackground";
import { ArrowLeft, Shield } from "lucide-react";
import logo from "@/assets/logo.png";
import { supabase } from "@/lib/supabase";

const fallbackRefundPolicy = `1. Cancellation Policy
1.1. Subscription Cancellation: Users may cancel their verified access or recurring subscriptions (if applicable) at any time through their account dashboard or by contacting support at Nivi Cyber Solutions.
1.2. Effect of Cancellation: Upon cancellation, access will continue until the end of the current billing cycle or prepaid period. No further subscription charges will be incurred.

2. Refund Policy
2.1. Nature of Services: Due to the high-security architecture, real-time credit allocations, and instantaneous access to digital OSINT intelligence tools, all sales, credit purchases, and tier registrations are final.
2.2. General Rule: We do not offer refunds, credits, or prorated adjustments for partially used subscription periods, unused wallet balances, or account terminations resulting from security/Terms violations.
2.3. Exceptions: Refunds may only be granted in exceptional cases such as duplicate transactions caused by payment gateway errors, or non-delivery of services due to system failure within 7 business days.
2.4. Requesting a Refund: To request a refund under limited exceptions, contact us within 48 hours. Approved refunds will be processed via original payment method within 7-10 business days.

3. Disputes
If you believe you have been incorrectly billed, you must contact Nivi Cyber Solutions support before initiating any chargebacks or payment disputes with your banking institution.`;

const RefundPolicy = () => {
  const lastRefreshed = useAppRefresh();

  const [content, setContent] = useState<string>("");
  const [updatedAt, setUpdatedAt] = useState<string>("May 4, 2026");
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchPolicy = async () => {
      try {
        const { data, error } = await supabase
          .from("policy_settings")
          .select("content, updated_at")
          .eq("key", "refund_policy")
          .single();

        if (error) {
          console.error("Error fetching refund policy:", error);
          setContent(fallbackRefundPolicy);
        } else if (!data?.content) {
          setContent(fallbackRefundPolicy);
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
        console.error("Failed to retrieve refund policy settings:", err);
        setContent(fallbackRefundPolicy);
      } finally {
        setIsLoading(false);
      }
    };

    fetchPolicy();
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
            REFUND & CANCELLATION POLICY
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

export default RefundPolicy;
