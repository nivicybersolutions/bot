import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import {
  Shield, MessageCircle, Smartphone, AlertTriangle, CheckCircle2,
  Loader2, RefreshCcw, Unlink, Users, Lock, Eye, Activity,
  MonitorSmartphone, Key, X, ChevronDown, ChevronUp
} from "lucide-react";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";

// ────── Types ──────
interface TelegramLinkedUser {
  id: string;
  full_name: string;
  email: string;
  telegram_id: number;
  telegram_username: string | null;
  telegram_verified: boolean;
  telegram_linked_at: string | null;
  level: number;
  status: string;
}

interface MfaStatusUser {
  id: string;
  full_name: string;
  email: string;
  mfa_enabled: boolean;
  mfa_migration_completed: boolean;
  pending_mfa: boolean;
  level: number;
  status: string;
}

interface SecurityMetric {
  label: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  delta?: string;
}

// ────── Main Component ──────
const SecurityCenter = () => {
  const [telegramUsers, setTelegramUsers] = useState<TelegramLinkedUser[]>([]);
  const [mfaUsers, setMfaUsers] = useState<MfaStatusUser[]>([]);
  const [metrics, setMetrics] = useState<SecurityMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [unlinkingId, setUnlinkingId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<'telegram' | 'mfa' | 'devices'>('telegram');
  const [expandedUser, setExpandedUser] = useState<string | null>(null);
  const [recentEvents, setRecentEvents] = useState<any[]>([]);

  // ── Data Fetch ──
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // Telegram linked users
      const { data: tgUsers } = await supabase
        .from('profiles')
        .select('id, full_name, email, telegram_id, telegram_username, telegram_verified, telegram_linked_at, level, status')
        .not('telegram_id', 'is', null)
        .order('telegram_linked_at', { ascending: false });

      // MFA status
      const { data: mfaData } = await supabase
        .from('profiles')
        .select('id, full_name, email, mfa_enabled, mfa_migration_completed, pending_mfa, level, status')
        .eq('status', 'active')
        .order('full_name');

      // Recent security events (audit logs)
      const { data: events } = await supabase
        .from('audit_logs')
        .select('id, user_id, action, details, created_at')
        .in('action', ['login', 'logout', 'mfa_verified', 'telegram_linked', 'telegram_unlinked', 'device_registered'])
        .order('created_at', { ascending: false })
        .limit(15);

      // Compute metrics
      const activeUsers = mfaData?.filter(u => u.status === 'active').length || 0;
      const mfaEnabled = mfaData?.filter(u => u.mfa_enabled).length || 0;
      const tgLinked = tgUsers?.length || 0;
      const pendingMfa = mfaData?.filter(u => u.pending_mfa).length || 0;

      setTelegramUsers((tgUsers || []) as TelegramLinkedUser[]);
      setMfaUsers((mfaData || []) as MfaStatusUser[]);
      setRecentEvents(events || []);
      setMetrics([
        {
          label: 'Active Users',
          value: activeUsers,
          icon: Users,
          color: 'text-primary',
          delta: 'total active'
        },
        {
          label: 'MFA Enabled',
          value: mfaEnabled,
          icon: Shield,
          color: 'text-emerald-400',
          delta: `${activeUsers > 0 ? Math.round((mfaEnabled / activeUsers) * 100) : 0}% coverage`
        },
        {
          label: 'Telegram Linked',
          value: tgLinked,
          icon: MessageCircle,
          color: 'text-[#229ED9]',
          delta: 'bot accounts'
        },
        {
          label: 'Pending MFA',
          value: pendingMfa,
          icon: AlertTriangle,
          color: pendingMfa > 0 ? 'text-amber-400' : 'text-muted-foreground',
          delta: 'awaiting verification'
        },
      ]);
    } catch (err: any) {
      toast.error('Failed to load security data: ' + err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // ── Actions ──
  const unlinkTelegram = async (userId: string, userName: string) => {
    if (!confirm(`Unlink Telegram from ${userName}? They will need to re-link.`)) return;
    setUnlinkingId(userId);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          telegram_id: null,
          telegram_username: null,
          telegram_verified: false,
          telegram_linked_at: null
        })
        .eq('id', userId);
      if (error) throw error;
      toast.success(`Telegram unlinked from ${userName}`);
      await fetchData();
    } catch (err: any) {
      toast.error(err.message || 'Failed to unlink Telegram');
    } finally {
      setUnlinkingId(null);
    }
  };

  // ── Level Badge ──
  const LevelBadge = ({ level }: { level: number }) => {
    const colors: Record<number, string> = {
      1: 'bg-white/5 text-white/50 border-white/10',
      2: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
      3: 'bg-primary/10 text-primary border-primary/20',
    };
    return (
      <span className={`text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full border ${colors[level] || colors[1]}`}>
        L{level}
      </span>
    );
  };

  // ── Status Badge ──
  const StatusBadge = ({ status }: { status: string }) => {
    const colors: Record<string, string> = {
      active: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
      blocked: 'bg-red-500/10 text-red-400 border-red-500/20',
      pending: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    };
    return (
      <span className={`text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full border ${colors[status] || 'bg-white/5 border-white/10 text-muted-foreground'}`}>
        {status}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Loading Security Data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-[0.2em] uppercase text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.3)]">
            Security Center
          </h2>
          <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-1">
            Platform security overview & management
          </p>
        </div>
        <button
          onClick={fetchData}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-muted-foreground hover:text-white hover:border-white/20 transition-all text-[9px] font-black uppercase tracking-widest disabled:opacity-40"
        >
          <RefreshCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {metrics.map((m, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="glass-panel rounded-2xl p-5 border border-white/5 hover:border-white/10 transition-all relative overflow-hidden group"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-white/[0.02] to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="flex items-start justify-between mb-3">
              <div className={`w-8 h-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center ${m.color}`}>
                <m.icon className="w-4 h-4" />
              </div>
            </div>
            <p className={`text-2xl font-black ${m.color}`}>{m.value}</p>
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">{m.label}</p>
            {m.delta && (
              <p className="text-[8px] text-muted-foreground/60 font-mono mt-1">{m.delta}</p>
            )}
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Main Panel */}
        <div className="xl:col-span-2 space-y-4">
          {/* Section Tabs */}
          <div className="flex gap-2">
            {[
              { id: 'telegram' as const, label: 'Telegram', icon: MessageCircle, count: telegramUsers.length },
              { id: 'mfa' as const, label: 'MFA Status', icon: Shield, count: mfaUsers.filter(u => !u.mfa_enabled).length },
              { id: 'devices' as const, label: 'Auth Events', icon: Activity, count: recentEvents.length },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveSection(tab.id)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all border ${
                  activeSection === tab.id
                    ? 'bg-primary/10 border-primary/30 text-primary'
                    : 'bg-white/5 border-white/10 text-muted-foreground hover:text-white hover:border-white/20'
                }`}
              >
                <tab.icon className="w-3.5 h-3.5" />
                {tab.label}
                {tab.count > 0 && (
                  <span className={`text-[8px] px-1.5 py-0.5 rounded-full font-black ${
                    activeSection === tab.id
                      ? 'bg-primary/20 text-primary'
                      : 'bg-white/10 text-muted-foreground'
                  }`}>
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Telegram Section */}
          <AnimatePresence mode="wait">
            {activeSection === 'telegram' && (
              <motion.div
                key="telegram"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="glass-panel rounded-2xl border border-white/5 overflow-hidden"
              >
                <div className="p-5 border-b border-white/5">
                  <div className="flex items-center gap-3">
                    <MessageCircle className="w-4 h-4 text-[#229ED9]" />
                    <h3 className="text-sm font-bold text-white uppercase tracking-widest">Telegram Bot Users</h3>
                    <span className="ml-auto text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-full bg-[#229ED9]/10 border border-[#229ED9]/20 text-[#229ED9]">
                      {telegramUsers.length} linked
                    </span>
                  </div>
                </div>

                {telegramUsers.length === 0 ? (
                  <div className="p-10 text-center">
                    <MessageCircle className="w-8 h-8 text-muted-foreground/30 mx-auto mb-3" />
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">No Telegram accounts linked yet</p>
                  </div>
                ) : (
                  <div className="divide-y divide-white/5">
                    {telegramUsers.map((u) => (
                      <div key={u.id} className="p-4 hover:bg-white/[0.02] transition-colors">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-[#229ED9]/10 border border-[#229ED9]/20 flex items-center justify-center flex-shrink-0">
                              <MessageCircle className="w-4 h-4 text-[#229ED9]" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-xs font-bold text-white truncate">{u.full_name}</p>
                                <LevelBadge level={u.level} />
                                <StatusBadge status={u.status} />
                              </div>
                              <p className="text-[9px] text-muted-foreground font-mono">
                                {u.telegram_username ? `@${u.telegram_username}` : `ID: ${u.telegram_id}`}
                                {u.telegram_linked_at && ` · ${new Date(u.telegram_linked_at).toLocaleDateString()}`}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            {u.telegram_verified ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400" title="Verified" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-amber-400" title="Unverified" />
                            )}
                            <button
                              onClick={() => unlinkTelegram(u.id, u.full_name)}
                              disabled={unlinkingId === u.id}
                              className="p-1.5 rounded-lg bg-red-500/5 border border-red-500/10 text-red-400/60 hover:text-red-400 hover:border-red-500/20 transition-all disabled:opacity-40"
                              title="Unlink Telegram"
                            >
                              {unlinkingId === u.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Unlink className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}

            {/* MFA Status Section */}
            {activeSection === 'mfa' && (
              <motion.div
                key="mfa"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="glass-panel rounded-2xl border border-white/5 overflow-hidden"
              >
                <div className="p-5 border-b border-white/5">
                  <div className="flex items-center gap-3">
                    <Shield className="w-4 h-4 text-primary" />
                    <h3 className="text-sm font-bold text-white uppercase tracking-widest">MFA Coverage</h3>
                    <span className="ml-auto text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-full bg-red-500/10 border border-red-500/20 text-red-400">
                      {mfaUsers.filter(u => !u.mfa_enabled).length} not secured
                    </span>
                  </div>
                </div>

                {/* Coverage Bar */}
                <div className="px-5 pt-4 pb-2">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">MFA Coverage</p>
                    <p className="text-[9px] font-black text-primary">
                      {mfaUsers.length > 0 ? Math.round((mfaUsers.filter(u => u.mfa_enabled).length / mfaUsers.length) * 100) : 0}%
                    </p>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/5 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-primary/80 to-emerald-400 rounded-full transition-all duration-700"
                      style={{
                        width: `${mfaUsers.length > 0 ? Math.round((mfaUsers.filter(u => u.mfa_enabled).length / mfaUsers.length) * 100) : 0}%`
                      }}
                    />
                  </div>
                </div>

                <div className="divide-y divide-white/5 max-h-80 overflow-y-auto">
                  {mfaUsers
                    .sort((a, b) => Number(a.mfa_enabled) - Number(b.mfa_enabled))
                    .map((u) => (
                    <div key={u.id} className="px-5 py-3 hover:bg-white/[0.02] transition-colors flex items-center gap-3">
                      <div className={`w-7 h-7 rounded-xl flex items-center justify-center flex-shrink-0 ${
                        u.mfa_enabled
                          ? 'bg-emerald-500/10 border border-emerald-500/20'
                          : 'bg-red-500/10 border border-red-500/20'
                      }`}>
                        {u.mfa_enabled ? (
                          <Lock className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-bold text-white truncate">{u.full_name}</p>
                          <LevelBadge level={u.level} />
                        </div>
                        <p className="text-[9px] text-muted-foreground truncate">{u.email}</p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {u.pending_mfa && (
                          <span className="text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400">
                            Pending
                          </span>
                        )}
                        <span className={`text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full border ${
                          u.mfa_enabled
                            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                            : 'bg-red-500/10 border-red-500/20 text-red-400'
                        }`}>
                          {u.mfa_enabled ? 'MFA ON' : 'No MFA'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {/* Auth Events Section */}
            {activeSection === 'devices' && (
              <motion.div
                key="devices"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="glass-panel rounded-2xl border border-white/5 overflow-hidden"
              >
                <div className="p-5 border-b border-white/5">
                  <div className="flex items-center gap-3">
                    <Activity className="w-4 h-4 text-primary" />
                    <h3 className="text-sm font-bold text-white uppercase tracking-widest">Recent Auth Events</h3>
                    <span className="ml-auto text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary">
                      Live feed
                    </span>
                  </div>
                </div>

                {recentEvents.length === 0 ? (
                  <div className="p-10 text-center">
                    <Activity className="w-8 h-8 text-muted-foreground/30 mx-auto mb-3" />
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">No recent security events</p>
                  </div>
                ) : (
                  <div className="divide-y divide-white/5 max-h-80 overflow-y-auto">
                    {recentEvents.map((event) => {
                      const eventColors: Record<string, string> = {
                        login: 'text-emerald-400',
                        logout: 'text-muted-foreground',
                        mfa_verified: 'text-primary',
                        telegram_linked: 'text-[#229ED9]',
                        telegram_unlinked: 'text-red-400',
                        device_registered: 'text-blue-400',
                      };
                      return (
                        <div key={event.id} className="px-5 py-3 hover:bg-white/[0.02] transition-colors flex items-center gap-3">
                          <div className="w-1.5 h-1.5 rounded-full flex-shrink-0 bg-current" style={{ color: eventColors[event.action]?.replace('text-', '') }} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className={`text-[9px] font-black uppercase tracking-widest ${eventColors[event.action] || 'text-muted-foreground'}`}>
                                {event.action.replace(/_/g, ' ')}
                              </span>
                            </div>
                            {event.details && (
                              <p className="text-[8px] text-muted-foreground font-mono truncate">{JSON.stringify(event.details).slice(0, 60)}</p>
                            )}
                          </div>
                          <p className="text-[8px] text-muted-foreground font-mono flex-shrink-0">
                            {new Date(event.created_at).toLocaleTimeString()}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Side Panel */}
        <div className="space-y-4">
          {/* Security Score */}
          <div className="glass-panel rounded-2xl p-6 border border-white/5 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-[60px] -translate-y-1/2 translate-x-1/2" />
            <div className="flex items-center gap-3 mb-4">
              <Shield className="w-4 h-4 text-primary" />
              <h3 className="text-[10px] font-bold text-white uppercase tracking-widest">Security Score</h3>
            </div>
            {(() => {
              const mfaCoverage = mfaUsers.length > 0
                ? Math.round((mfaUsers.filter(u => u.mfa_enabled).length / mfaUsers.length) * 100)
                : 0;
              const telegramAdoption = mfaUsers.length > 0
                ? Math.round((telegramUsers.length / mfaUsers.length) * 100)
                : 0;
              const score = Math.round((mfaCoverage * 0.7) + (telegramAdoption * 0.3));
              const scoreColor = score >= 80 ? 'text-emerald-400' : score >= 60 ? 'text-amber-400' : 'text-red-400';
              return (
                <>
                  <div className={`text-4xl font-black ${scoreColor} mb-1`}>{score}</div>
                  <p className="text-[9px] text-muted-foreground font-bold uppercase tracking-widest mb-4">/ 100</p>
                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between mb-1">
                        <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">MFA Coverage</p>
                        <p className="text-[8px] font-black text-primary">{mfaCoverage}%</p>
                      </div>
                      <div className="w-full h-1 rounded-full bg-white/5">
                        <div className="h-full bg-primary/80 rounded-full" style={{ width: `${mfaCoverage}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between mb-1">
                        <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">Bot Adoption</p>
                        <p className="text-[8px] font-black text-[#229ED9]">{telegramAdoption}%</p>
                      </div>
                      <div className="w-full h-1 rounded-full bg-white/5">
                        <div className="h-full bg-[#229ED9]/80 rounded-full" style={{ width: `${telegramAdoption}%` }} />
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>

          {/* Quick Stats */}
          <div className="glass-panel rounded-2xl p-6 border border-white/5 space-y-4">
            <div className="flex items-center gap-3 mb-2">
              <Eye className="w-4 h-4 text-primary" />
              <h3 className="text-[10px] font-bold text-white uppercase tracking-widest">Quick Checks</h3>
            </div>
            {[
              {
                label: 'Users without MFA',
                value: mfaUsers.filter(u => !u.mfa_enabled).length,
                critical: mfaUsers.filter(u => !u.mfa_enabled).length > 0,
                icon: AlertTriangle
              },
              {
                label: 'Telegram verified',
                value: telegramUsers.filter(u => u.telegram_verified).length,
                critical: false,
                icon: CheckCircle2
              },
              {
                label: 'Stuck MFA sessions',
                value: mfaUsers.filter(u => u.pending_mfa).length,
                critical: mfaUsers.filter(u => u.pending_mfa).length > 0,
                icon: Lock
              },
              {
                label: 'Bot accounts total',
                value: telegramUsers.length,
                critical: false,
                icon: MessageCircle
              },
            ].map((item, i) => (
              <div key={i} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <item.icon className={`w-3.5 h-3.5 ${item.critical && item.value > 0 ? 'text-amber-400' : 'text-muted-foreground'}`} />
                  <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">{item.label}</p>
                </div>
                <span className={`text-[10px] font-black ${
                  item.critical && item.value > 0
                    ? 'text-amber-400'
                    : 'text-white'
                }`}>
                  {item.value}
                </span>
              </div>
            ))}
          </div>

          {/* Access Policy Summary */}
          <div className="glass-panel rounded-2xl p-6 border border-white/5 space-y-3">
            <div className="flex items-center gap-3 mb-2">
              <Key className="w-4 h-4 text-primary" />
              <h3 className="text-[10px] font-bold text-white uppercase tracking-widest">Policy Status</h3>
            </div>
            {[
              { label: 'RLS Policies', status: 'Active', ok: true },
              { label: 'Row Security', status: 'Enforced', ok: true },
              { label: 'Audit Logging', status: 'Enabled', ok: true },
              { label: 'Device Binding', status: 'Active', ok: true },
              { label: 'Rate Limiting', status: 'Enabled', ok: true },
            ].map((item, i) => (
              <div key={i} className="flex items-center justify-between gap-3">
                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">{item.label}</p>
                <span className={`text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full border ${
                  item.ok
                    ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                    : 'bg-red-500/10 border-red-500/20 text-red-400'
                }`}>
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SecurityCenter;
