import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield,
  Lock,
  Server,
  Database,
  Cloud,
  Activity,
  Boxes,
  Monitor,
  Fingerprint,
  KeyRound,
  UserCheck,
  AlertTriangle,
  Zap,
  Globe,
  ChevronRight,
  Menu,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ROLES,
  LAYER_STACK,
  AUTH_FLOW_STANDARD,
  AUTH_FLOW_ADMIN,
  REGISTRATION_SELF,
  REGISTRATION_ADMIN,
  DEVICE_FIRST_LOGIN,
  DEVICE_RETURNING,
  DEVICE_NEW,
  MFA_SETUP,
  REBIND_ADMIN,
  BACKEND_SERVICES,
  DB_TABLES,
  RATE_LIMITS,
  AUDIT_EVENTS,
  NAV_SECTIONS,
} from "./architecture-data";
import {
  SectionHeader,
  GlassCard,
  FlowChain,
  LayerStackVisual,
  AnimatedMetric,
} from "./architecture-ui";

const layerIcons: Record<string, React.ElementType> = {
  Monitor,
  Shield,
  Server,
  Database,
  Cloud,
  Activity,
  Lock,
  Boxes,
};

export function PlatformArchitecturePage() {
  const [activeNav, setActiveNav] = useState("hero");
  const [mobileNav, setMobileNav] = useState(false);

  useEffect(() => {
    const observers: IntersectionObserver[] = [];
    NAV_SECTIONS.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (!el) return;
      const obs = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) setActiveNav(id);
        },
        { rootMargin: "-20% 0px -60% 0px", threshold: 0 }
      );
      obs.observe(el);
      observers.push(obs);
    });
    return () => observers.forEach((o) => o.disconnect());
  }, []);

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
    setMobileNav(false);
  };

  return (
    <div className="arch-page min-h-screen bg-[#030308] text-white relative overflow-x-hidden">
      {/* Ambient background */}
      <div className="arch-bg-grid fixed inset-0 pointer-events-none" />
      <div className="arch-bg-glow fixed top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-cyan-500/10 blur-[120px] pointer-events-none" />
      <div className="arch-bg-glow-purple fixed bottom-0 right-0 w-[600px] h-[300px] bg-purple-600/10 blur-[100px] pointer-events-none" />

      {/* Sidebar nav */}
      <aside className="hidden lg:flex fixed left-0 top-0 bottom-0 w-56 z-50 flex-col border-r border-white/5 bg-black/40 backdrop-blur-xl">
        <div className="p-5 border-b border-white/5">
          <p className="text-[10px] font-black uppercase tracking-[0.35em] text-cyan-400/80">
            Chitragupta
          </p>
          <p className="text-xs font-bold text-white/60 mt-1">Zero Trust Architecture</p>
        </div>
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-0.5">
          {NAV_SECTIONS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => scrollTo(id)}
              className={cn(
                "w-full text-left px-3 py-2 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all",
                activeNav === id
                  ? "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
                  : "text-white/40 hover:text-white/70 hover:bg-white/5"
              )}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="p-4 border-t border-white/5">
          <p className="text-[8px] text-white/25 uppercase tracking-widest font-mono">
            Supabase · RBAC · MFA
          </p>
        </div>
      </aside>

      {/* Mobile nav toggle */}
      <button
        type="button"
        className="lg:hidden fixed top-4 right-4 z-50 p-2 rounded-xl bg-white/10 border border-white/20"
        onClick={() => setMobileNav(!mobileNav)}
        aria-label="Toggle navigation"
      >
        {mobileNav ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>

      <AnimatePresence>
        {mobileNav && (
          <motion.div
            initial={{ opacity: 0, x: "100%" }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: "100%" }}
            className="lg:hidden fixed inset-0 z-40 bg-black/95 backdrop-blur-xl pt-16 px-6"
          >
            <nav className="space-y-2">
              {NAV_SECTIONS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => scrollTo(id)}
                  className="block w-full text-left py-3 text-sm font-bold uppercase tracking-wider text-white/70 border-b border-white/10"
                >
                  {label}
                </button>
              ))}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="lg:ml-56 relative z-10">
        {/* Hero */}
        <section id="hero" className="scroll-mt-0 px-6 md:px-12 pt-16 pb-20 min-h-[85vh] flex flex-col justify-center">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <div className="flex flex-wrap gap-2 mb-6">
              {["Zero Trust", "Supabase", "RBAC", "MFA", "Device Trust", "Audit"].map((tag) => (
                <span key={tag} className="arch-neon-badge text-[9px]">
                  {tag}
                </span>
              ))}
            </div>
            <h1 className="text-4xl md:text-6xl lg:text-7xl font-black uppercase tracking-tight leading-[0.95] mb-6">
              <span className="arch-gradient-text">Enterprise</span>
              <br />
              Security Architecture
            </h1>
            <p className="text-base md:text-lg text-white/50 max-w-2xl leading-relaxed mb-10">
              Premium zero-trust intelligence platform — layered architecture, device-bound
              authentication, approval workflows, and Supabase-backed infrastructure with
              enterprise-grade monitoring.
            </p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-3xl">
              {[
                { label: "Protection Tiers", value: "4", icon: Shield },
                { label: "Auth Factors", value: "5+", icon: KeyRound },
                { label: "Backend Services", value: "11", icon: Server },
                { label: "Architecture Layers", value: "8", icon: LayersIcon },
              ].map(({ label, value, icon: Icon }) => (
                <GlassCard key={label} className="!p-4">
                  <Icon className="w-5 h-5 text-cyan-400 mb-2" />
                  <p className="text-2xl font-black text-cyan-300">{value}</p>
                  <p className="text-[9px] uppercase tracking-widest text-white/40 mt-1">{label}</p>
                </GlassCard>
              ))}
            </div>
          </motion.div>

          {/* Role cards */}
          <div className="mt-16 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {ROLES.map((role, i) => (
              <motion.div
                key={role.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + i * 0.1 }}
                className={cn(
                  "arch-glass rounded-2xl p-5 border bg-gradient-to-br",
                  role.color,
                  role.border
                )}
              >
                <p className="text-2xl font-black text-white mb-1">{role.id}</p>
                <p className="text-[10px] uppercase font-bold tracking-wider text-white/60">
                  {role.name}
                </p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* System layers */}
        <section id="layers" className="px-6 md:px-12 py-16 border-t border-white/5">
          <SectionHeader
            badge="Layer 01"
            title="System Architecture Stack"
            description="Eight-tier enterprise architecture from client presentation through cloud infrastructure — mirroring Netflix, Azure, and security SaaS platform patterns."
          />
          <div className="grid lg:grid-cols-2 gap-10 items-start">
            <LayerStackVisual layers={LAYER_STACK} />
            <div className="arch-diagram-box rounded-3xl p-6 min-h-[400px] relative">
              <p className="text-[10px] uppercase font-black tracking-[0.3em] text-cyan-400/70 mb-6">
                Data Flow Topology
              </p>
              <div className="space-y-4">
                {LAYER_STACK.slice(0, 5).map((l, i) => {
                  const Icon = layerIcons[l.icon] ?? Server;
                  return (
                    <motion.div
                      key={l.id}
                      className="flex items-center gap-4"
                      animate={{ opacity: [0.6, 1, 0.6] }}
                      transition={{ duration: 2, delay: i * 0.3, repeat: Infinity }}
                    >
                      <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5 text-cyan-400" />
                      </div>
                      <div className="flex-1 h-px bg-gradient-to-r from-cyan-500/50 to-transparent" />
                      <span className="text-[10px] font-bold uppercase text-white/50">{l.title}</span>
                    </motion.div>
                  );
                })}
              </div>
              <div className="absolute bottom-6 left-6 right-6 flex justify-between text-[8px] font-mono text-white/25">
                <span>INGRESS</span>
                <span className="arch-flow-pulse text-cyan-400/60">→ SUPABASE</span>
                <span>EGRESS</span>
              </div>
            </div>
          </div>
        </section>

        {/* Authentication */}
        <section id="auth" className="px-6 md:px-12 py-16 border-t border-white/5">
          <SectionHeader
            badge="Layer 02"
            title="Authentication Architecture"
            description="Role-tiered login flows with CAPTCHA, MFA, and device trust. Admins bypass device binding for operational flexibility while enforcing stricter session and audit policies."
          />
          <div className="grid lg:grid-cols-2 gap-8">
            <GlassCard glow>
              <div className="flex items-center gap-2 mb-4">
                <UserCheck className="w-4 h-4 text-cyan-400" />
                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-white">
                  L1 / L2 / L3 Login Flow
                </h3>
              </div>
              <FlowChain steps={AUTH_FLOW_STANDARD} />
            </GlassCard>
            <GlassCard glow>
              <div className="flex items-center gap-2 mb-4">
                <Shield className="w-4 h-4 text-purple-400" />
                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-white">
                  L3 + Admin Login Flow
                </h3>
              </div>
              <FlowChain steps={AUTH_FLOW_ADMIN} />
              <div className="mt-4 p-3 rounded-xl bg-purple-500/10 border border-purple-500/25 text-[11px] text-purple-200/80">
                <strong className="text-purple-300">Admin exception:</strong> No device binding —
                strict MFA, short sessions, geo/IP anomaly monitoring, detailed audit logs.
              </div>
            </GlassCard>
          </div>
        </section>

        {/* Registration */}
        <section id="registration" className="px-6 md:px-12 py-16 border-t border-white/5">
          <SectionHeader
            badge="Workflow"
            title="Registration Architecture"
            description="Approval-based self-registration and admin-provisioned accounts with enforced first-login security hardening."
          />
          <div className="grid lg:grid-cols-2 gap-8">
            <GlassCard>
              <h3 className="text-xs font-black uppercase tracking-[0.2em] text-cyan-400 mb-4">
                Self Registration
              </h3>
              <FlowChain steps={REGISTRATION_SELF} direction="vertical" />
            </GlassCard>
            <GlassCard>
              <h3 className="text-xs font-black uppercase tracking-[0.2em] text-violet-400 mb-4">
                Admin Created Account
              </h3>
              <FlowChain steps={REGISTRATION_ADMIN} direction="vertical" />
            </GlassCard>
          </div>
        </section>

        {/* Device trust */}
        <section id="device" className="px-6 md:px-12 py-16 border-t border-white/5">
          <SectionHeader
            badge="Device Trust"
            title="Device Trust Architecture"
            description="FingerprintJS-style entropy, secure HttpOnly device tokens, and trusted device registry with admin-mediated rebind workflows."
          />
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
            {["Device Fingerprinting", "Browser Entropy", "Secure Device Tokens", "Trusted Registry"].map(
              (t) => (
                <div
                  key={t}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-[10px] font-bold uppercase tracking-wider text-cyan-300/90"
                >
                  <Fingerprint className="w-3.5 h-3.5 shrink-0" />
                  {t}
                </div>
              )
            )}
          </div>
          <div className="grid lg:grid-cols-3 gap-6">
            <GlassCard>
              <h3 className="text-[10px] font-black uppercase text-emerald-400 mb-3">First Login</h3>
              <FlowChain steps={DEVICE_FIRST_LOGIN} direction="vertical" compact />
            </GlassCard>
            <GlassCard>
              <h3 className="text-[10px] font-black uppercase text-cyan-400 mb-3">Trusted Device</h3>
              <FlowChain steps={DEVICE_RETURNING} direction="vertical" compact />
            </GlassCard>
            <GlassCard>
              <h3 className="text-[10px] font-black uppercase text-amber-400 mb-3">New Device</h3>
              <FlowChain steps={DEVICE_NEW} direction="vertical" compact />
            </GlassCard>
          </div>
        </section>

        {/* MFA */}
        <section id="mfa" className="px-6 md:px-12 py-16 border-t border-white/5">
          <SectionHeader
            badge="MFA"
            title="Multi-Factor Authentication"
            description="TOTP via Microsoft Authenticator, Google Authenticator, Authy, or 1Password — secrets encrypted with AES-256 at rest."
          />
          <div className="grid lg:grid-cols-2 gap-8 items-center">
            <GlassCard glow className="lg:col-span-1">
              <FlowChain steps={MFA_SETUP} direction="vertical" />
            </GlassCard>
            <div className="space-y-4">
              <GlassCard>
                <h3 className="text-xs font-black uppercase tracking-widest text-white/50 mb-3">
                  Compatible Authenticators
                </h3>
                <ul className="space-y-2 text-sm text-white/70">
                  {["Microsoft Authenticator", "Google Authenticator", "Authy", "1Password"].map(
                    (a) => (
                      <li key={a} className="flex items-center gap-2">
                        <ChevronRight className="w-4 h-4 text-violet-400" />
                        {a}
                      </li>
                    )
                  )}
                </ul>
              </GlassCard>
              <GlassCard className="border-amber-500/20">
                <Lock className="w-5 h-5 text-amber-400 mb-2" />
                <p className="text-xs text-white/60 leading-relaxed">
                  TOTP secrets never stored in plaintext. AES-256 server-side encryption with
                  isolated key management. Recovery codes issued at enrollment.
                </p>
              </GlassCard>
            </div>
          </div>
        </section>

        {/* Device rebind */}
        <section id="rebind" className="px-6 md:px-12 py-16 border-t border-white/5">
          <SectionHeader
            badge="Moderation"
            title="Device Rebind Workflow"
            description="Admin moderation pipeline for high-risk device changes with fingerprint comparison and risk scoring."
          />
          <div className="grid lg:grid-cols-2 gap-8">
            <GlassCard>
              <h3 className="text-xs font-black uppercase text-white/50 mb-4">User Request</h3>
              <p className="text-sm text-white/60 mb-4">
                User initiates rebind when login blocked on unrecognized device fingerprint.
              </p>
              <ul className="text-[11px] space-y-2 text-white/50 uppercase tracking-wider font-bold">
                <li>• Request Device Rebind</li>
                <li>• Await Admin Review</li>
              </ul>
            </GlassCard>
            <GlassCard glow>
              <h3 className="text-xs font-black uppercase text-violet-400 mb-4">Admin Review Pipeline</h3>
              <FlowChain steps={REBIND_ADMIN} direction="vertical" compact />
            </GlassCard>
          </div>
        </section>

        {/* API orchestration */}
        <section id="backend" className="px-6 md:px-12 py-16 border-t border-white/5">
          <SectionHeader
            badge="Orchestration"
            title="API & Backend Services"
            description="Microservice-style orchestration behind API gateway with dedicated security, credit, and moderation services."
          />
          <div className="arch-orchestration-grid relative rounded-3xl p-8 md:p-12 border border-white/10 overflow-hidden">
            <div className="absolute inset-0 arch-bg-grid opacity-50" />
            <div className="relative text-center mb-10">
              <motion.div
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-500/20 to-purple-500/20 border border-cyan-500/40"
                animate={{ boxShadow: ["0 0 20px rgba(34,211,238,0.2)", "0 0 40px rgba(139,92,246,0.3)", "0 0 20px rgba(34,211,238,0.2)"] }}
                transition={{ duration: 3, repeat: Infinity }}
              >
                <Globe className="w-5 h-5 text-cyan-400" />
                <span className="text-sm font-black uppercase tracking-[0.25em]">API Gateway</span>
              </motion.div>
            </div>
            <div className="relative grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {BACKEND_SERVICES.map((svc, i) => (
                <motion.div
                  key={svc}
                  initial={{ opacity: 0, scale: 0.95 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.04 }}
                  className="arch-service-node rounded-xl px-3 py-2.5 text-center text-[10px] font-bold uppercase tracking-wider text-white/80 border border-white/10 bg-black/40"
                >
                  {svc}
                </motion.div>
              ))}
            </div>
            <div className="relative flex justify-center mt-8 gap-8 text-[9px] font-mono text-cyan-400/50">
              <span>← Redis Cache</span>
              <span>Supabase PostgreSQL →</span>
            </div>
          </div>
        </section>

        {/* Database */}
        <section id="database" className="px-6 md:px-12 py-16 border-t border-white/5">
          <SectionHeader
            badge="Supabase"
            title="Database & Storage Layer"
            description="PostgreSQL schema extensions for MFA, device trust, sessions, and moderation workflows."
          />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {DB_TABLES.map((table) => (
              <GlassCard key={table.name}>
                <div className="flex items-center gap-2 mb-3">
                  <Database className="w-4 h-4 text-purple-400" />
                  <code className="text-sm font-bold text-cyan-300">{table.name}</code>
                </div>
                <ul className="space-y-1">
                  {table.fields.map((f) => (
                    <li key={f} className="text-[10px] font-mono text-white/45">
                      {f}
                    </li>
                  ))}
                </ul>
              </GlassCard>
            ))}
          </div>
          <div className="mt-8 grid md:grid-cols-2 gap-6">
            <GlassCard>
              <h3 className="text-xs font-black uppercase text-white/50 mb-4">Rate Limiting</h3>
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="text-left text-white/30 uppercase tracking-wider">
                    <th className="pb-2">Endpoint</th>
                    <th className="pb-2">Limit</th>
                  </tr>
                </thead>
                <tbody>
                  {RATE_LIMITS.map((r) => (
                    <tr key={r.endpoint} className="border-t border-white/5">
                      <td className="py-2 text-white/70">{r.endpoint}</td>
                      <td className="py-2 text-cyan-400 font-mono">{r.limit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </GlassCard>
            <GlassCard>
              <h3 className="text-xs font-black uppercase text-white/50 mb-4">Audit Events</h3>
              <div className="flex flex-wrap gap-2">
                {AUDIT_EVENTS.map((e) => (
                  <span
                    key={e}
                    className="text-[9px] px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-white/50 uppercase font-bold tracking-wider"
                  >
                    {e}
                  </span>
                ))}
              </div>
            </GlassCard>
          </div>
        </section>

        {/* Security */}
        <section id="security" className="px-6 md:px-12 py-16 border-t border-white/5">
          <SectionHeader
            badge="Zero Trust"
            title="Security Layer"
            description="Defense-in-depth with encryption, JWT sessions, role isolation, and continuous verification — never trust, always verify."
          />
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { title: "HTTPS / TLS", desc: "Transport encryption", icon: Lock },
              { title: "AES-256", desc: "Secret encryption at rest", icon: Shield },
              { title: "JWT Auth", desc: "Signed session tokens", icon: KeyRound },
              { title: "Zero Trust", desc: "Per-request verification", icon: Zap },
            ].map(({ title, desc, icon: Icon }) => (
              <motion.div
                key={title}
                whileHover={{ y: -4 }}
                className="arch-security-shield rounded-2xl p-6 text-center border border-cyan-500/20 bg-gradient-to-b from-cyan-500/5 to-transparent"
              >
                <Icon className="w-8 h-8 text-cyan-400 mx-auto mb-3" />
                <p className="text-sm font-black uppercase tracking-wider text-white">{title}</p>
                <p className="text-[10px] text-white/40 mt-1">{desc}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Infrastructure */}
        <section id="infrastructure" className="px-6 md:px-12 py-16 border-t border-white/5">
          <SectionHeader
            badge="Cloud"
            title="Infrastructure Topology"
            description="Containerized deployment on Kubernetes with CDN edge, load balancing, and disaster recovery."
          />
          <div className="arch-infra-map rounded-3xl border border-white/10 p-8 md:p-12 relative overflow-hidden">
            <div className="grid md:grid-cols-3 gap-8 relative z-10">
              <div className="text-center space-y-3">
                <p className="text-[9px] uppercase tracking-[0.3em] text-cyan-400/60">Edge</p>
                {["CDN", "Reverse Proxy", "Load Balancer"].map((n) => (
                  <div key={n} className="arch-infra-node mx-auto max-w-[180px]">
                    {n}
                  </div>
                ))}
              </div>
              <div className="text-center space-y-3">
                <p className="text-[9px] uppercase tracking-[0.3em] text-purple-400/60">Compute</p>
                {["Kubernetes", "Docker", "Auto Scaling"].map((n) => (
                  <div key={n} className="arch-infra-node mx-auto max-w-[180px] border-purple-500/30">
                    {n}
                  </div>
                ))}
              </div>
              <div className="text-center space-y-3">
                <p className="text-[9px] uppercase tracking-[0.3em] text-blue-400/60">Data</p>
                {["Supabase", "Redis", "Backup & DR"].map((n) => (
                  <div key={n} className="arch-infra-node mx-auto max-w-[180px] border-blue-500/30">
                    {n}
                  </div>
                ))}
              </div>
            </div>
            <svg className="absolute inset-0 w-full h-full opacity-20 pointer-events-none" aria-hidden>
              <line x1="33%" y1="50%" x2="50%" y2="50%" stroke="#22d3ee" strokeWidth="1" strokeDasharray="4 4" />
              <line x1="50%" y1="50%" x2="67%" y2="50%" stroke="#8b5cf6" strokeWidth="1" strokeDasharray="4 4" />
            </svg>
          </div>
        </section>

        {/* Monitoring */}
        <section id="monitoring" className="px-6 md:px-12 py-16 border-t border-white/5">
          <SectionHeader
            badge="Observability"
            title="Enterprise Monitoring Dashboard"
            description="Real-time security operations view — login anomalies, device events, API health, and admin alerting."
          />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <AnimatedMetric label="Active Sessions" value="1,247" trend="stable" />
            <AnimatedMetric label="MFA Success Rate" value="99.2" unit="%" trend="up" />
            <AnimatedMetric label="Device Mismatches" value="3" trend="down" />
            <AnimatedMetric label="API Latency P95" value="42" unit="ms" trend="stable" />
          </div>
          <GlassCard className="!p-0 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-white/10 bg-white/5">
              <span className="text-[10px] font-black uppercase tracking-[0.3em] text-cyan-400">
                Security Event Stream
              </span>
              <span className="flex items-center gap-1.5 text-[9px] text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 arch-pulse-dot" />
                Live
              </span>
            </div>
            <div className="divide-y divide-white/5 max-h-[280px] overflow-y-auto">
              {[
                { time: "14:32:01", event: "Login Success", user: "L2 Analyst", ip: "10.0.4.22", status: "ok" },
                { time: "14:31:58", event: "Device Verified", user: "L3 Operator", ip: "10.0.4.18", status: "ok" },
                { time: "14:31:44", event: "MFA Challenge", user: "L1 User", ip: "203.0.113.8", status: "ok" },
                { time: "14:31:12", event: "Device Mismatch", user: "L2 Analyst", ip: "198.51.100.4", status: "warn" },
                { time: "14:30:55", event: "Rebind Approved", user: "Admin", ip: "10.0.1.1", status: "ok" },
                { time: "14:30:22", event: "Login Failure", user: "Unknown", ip: "185.220.101.5", status: "alert" },
              ].map((row) => (
                <div
                  key={row.time + row.event}
                  className="flex flex-wrap items-center gap-3 px-5 py-3 text-[11px] hover:bg-white/5 transition-colors"
                >
                  <span className="font-mono text-white/30 w-16">{row.time}</span>
                  <span className="font-bold text-white/80 flex-1 min-w-[120px]">{row.event}</span>
                  <span className="text-white/40">{row.user}</span>
                  <span className="font-mono text-white/25">{row.ip}</span>
                  {row.status === "ok" && (
                    <span className="text-emerald-400 text-[9px] uppercase font-black">OK</span>
                  )}
                  {row.status === "warn" && (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  {row.status === "alert" && (
                    <span className="text-red-400 text-[9px] uppercase font-black">Alert</span>
                  )}
                </div>
              ))}
            </div>
          </GlassCard>
        </section>

        {/* Future */}
        <section id="future" className="px-6 md:px-12 py-20 border-t border-white/5">
          <SectionHeader
            badge="Roadmap"
            title="Future Enterprise Improvements"
            description="Phishing-resistant authentication upgrade path for hardware-backed identity."
          />
          <div className="flex flex-wrap gap-3">
            {["WebAuthn", "Passkeys", "Hardware-Backed Auth", "Device-Bound Cryptography", "Phishing-Resistant MFA"].map(
              (item) => (
                <span
                  key={item}
                  className="px-4 py-2 rounded-full border border-dashed border-violet-500/40 bg-violet-500/10 text-[11px] font-bold uppercase tracking-wider text-violet-300"
                >
                  {item}
                </span>
              )
            )}
          </div>
          <p className="mt-12 text-center text-[10px] text-white/20 uppercase tracking-[0.4em] font-mono">
            Chitragupta · Zero Trust Intelligence Platform · Architecture v1.0
          </p>
        </section>
      </main>
    </div>
  );
}

function LayersIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
    </svg>
  );
}
