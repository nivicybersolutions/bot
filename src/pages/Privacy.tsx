import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import GlobalBackground from '@/components/GlobalBackground';
import { ArrowLeft, Shield } from 'lucide-react';
import logo from '@/assets/logo.png';
import { supabase } from '@/lib/supabase';

const fallbackPrivacy = `1. Privacy Notice
We collect and process information to provide the Cyber Chitragupta platform (“Platform”) and to maintain security.

2. What We Collect
We may store profile data (name, email, phone), device binding information for security, and operational logs needed to run and protect the Platform.

3. How We Use Information
We use your data to authenticate access, enforce device/MFA security, support account administration, and generate internal audit trails.

4. Security Controls
We implement security controls intended to protect data from unauthorized access. While we strive for robust protection, no system is 100% secure.

5. Contact
For privacy questions, contact Nivi Cyber Solutions at support@nivicybersolutions.com.`;

const Privacy = () => {
  const lastRefreshed = useAppRefresh();

  const [content, setContent] = useState<string>('');
  const [updatedAt, setUpdatedAt] = useState<string>('May 4, 2026');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchPrivacy = async () => {
      try {
        const { data, error } = await supabase
          .from('policy_settings')
          .select('content, updated_at')
          .eq('key', 'privacy_policy')
          .single();

        if (error || !data?.content) {
          setContent(fallbackPrivacy);
        } else {
          setContent(data.content);
          if (data.updated_at) {
            setUpdatedAt(
              new Date(data.updated_at).toLocaleDateString('en-US', {
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })
            );
          }
        }
      } catch (err) {
        console.error('Failed to retrieve privacy policy settings:', err);
        setContent(fallbackPrivacy);
      } finally {
        setIsLoading(false);
      }
    };

    fetchPrivacy();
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
          <h1 className="text-[20px] font-black tracking-[0.4em] text-white uppercase drop-shadow-[0_0_15px_rgba(255,255,255,0.2)]">
            CYBER CHITRAGUPTA
          </h1>
          <p className="text-[9px] text-white/40 mt-2 font-black tracking-[0.3em] uppercase opacity-70">
            PRIVACY POLICY
          </p>
        </div>

        <div className="glass-panel rounded-[3rem] p-10 shadow-[0_40px_100px_rgba(0,0,0,0.9)] border border-white/5 bg-[#0a0a0a]/60 backdrop-blur-2xl relative overflow-hidden">
          <motion.div
            animate={{ y: [-300, 300] }}
            transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
            className="absolute inset-0 w-full h-[1px] bg-primary/10 z-0 pointer-events-none"
          />

          <div className="relative z-10 space-y-8 font-sans text-xs leading-relaxed text-white/80">
            <div className="flex items-center gap-3 border-b border-white/5 pb-4 mb-6">
              <Shield className="w-5 h-5 text-primary" />
              <span className="text-[10px] font-black tracking-[0.25em] text-white uppercase">
                Last Updated: {updatedAt}
              </span>
            </div>

            <div className="space-y-4 whitespace-pre-wrap text-white/60">
              {isLoading ? (
                <div className="h-40 flex items-center justify-center">
                  <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary/60">
                    Syncing database matrix...
                  </p>
                </div>
              ) : (
                <p className="text-white/70 leading-relaxed font-sans">{content}</p>
              )}
            </div>

            <div className="space-y-4 border-t border-white/5 pt-6 mt-8">
              <h3 className="text-sm font-black text-white uppercase tracking-wider">Contact Information</h3>
              <p className="text-white/40 text-[10px] uppercase font-mono tracking-widest">
                Nivi Cyber Solutions
                <br />
                Email: support@nivicybersolutions.com
                <br />
                Website: https://www.cyberchitragupta.com
              </p>
            </div>

            <div className="pt-6">
              <Link
                to="/login"
                className="w-full h-14 bg-white/5 border border-white/10 hover:bg-white/10 rounded-2xl text-[10px] font-black uppercase tracking-[0.25em] text-white flex items-center justify-center gap-3 transition-all hover:border-primary/20 hover:text-primary"
              >
                <ArrowLeft className="w-4 h-4" /> Return to Mainframe
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default Privacy;

