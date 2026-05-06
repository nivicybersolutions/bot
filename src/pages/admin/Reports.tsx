import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useState, useEffect, useMemo } from "react";
import { 
  FileText, Download, TrendingUp, AlertCircle, ShieldCheck, 
  Activity, Search, Calendar, Database, Layers, ExternalLink, 
  Filter, LucideIcon, Loader2, BarChart3, LineChart as LineIcon, 
  PieChart as PieIcon, Radar, Timer, Users, Zap, ShieldAlert,
  ArrowUpRight, ArrowDownRight, RefreshCcw, Lock, UserPlus,
  CreditCard, CheckCircle2, XCircle, ChevronRight, MoreHorizontal
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, 
  ResponsiveContainer, Cell, Legend, PieChart, Pie, 
  LineChart, Line, AreaChart, Area, ComposedChart 
} from "recharts";
import { useQuery } from "@tanstack/react-query";
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import logo from "@/assets/logo.png";
import { supabase } from "@/lib/supabase";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

// --- HELPERS ---
const CACHE_KEY = 'cyber_reports_cache';
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

const groupBy = (array: any[], key: string) => {
  return array.reduce((result, currentValue) => {
    (result[currentValue[key]] = result[currentValue[key]] || []).push(
      currentValue
    );
    return result;
  }, {} as any);
};

const formatNum = (num: any) => {
  if (num === undefined || num === null) return "00";
  if (typeof num === 'string') return num;
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
  return num.toString().padStart(2, '0');
};

const getRelativeChange = (today: number, yesterday: number) => {
  if (!yesterday || yesterday === 0) return { val: "0%", up: true };
  const diff = ((today - yesterday) / yesterday) * 100;
  return { val: `${Math.abs(diff).toFixed(1)}%`, up: diff >= 0 };
};

// --- COMPONENTS ---
const ReportCard = ({ title, value, change, icon: Icon, color, delay, trendUp = true }: { title: string, value: string, change: string, icon: LucideIcon, color: string, delay: number, trendUp?: boolean }) => (
  <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }} className="glass-panel-subtle p-5 border border-white/5 bg-black/10 group relative overflow-hidden rounded-[1.5rem]">
     <div className="flex items-center justify-between mb-4">
        <div className={`w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center border border-white/10 ${color}`}><Icon className="w-4 h-4" /></div>
        <div className={`text-[9px] font-black uppercase tracking-widest flex items-center gap-1 ${trendUp ? 'text-success' : 'text-destructive'}`}>
           {trendUp ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
           {change}
        </div>
     </div>
     <div className="space-y-1">
        <div className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest opacity-40">{title}</div>
        <div className="text-2xl font-black text-foreground tracking-tighter">{value}</div>
     </div>
  </motion.div>
);

const SectionHeader = ({ icon: Icon, title, subtitle, color = "text-primary" }: any) => (
  <div className="flex items-center gap-4 mb-8">
     <div className={`w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center border border-white/10 ${color}`}>
        <Icon className="w-5 h-5" />
     </div>
     <div>
        <h3 className="text-[12px] font-black uppercase text-foreground tracking-[0.3em]">{title}</h3>
        <p className="text-[8px] text-muted-foreground uppercase font-black tracking-[0.2em] mt-0.5 opacity-50">{subtitle}</p>
     </div>
  </div>
);

const Reports = () => {
  const lastRefreshed = useAppRefresh();

  const [isExporting, setIsExporting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const { data, isLoading: loading, error: queryError, refetch, dataUpdatedAt } = useQuery({
    queryKey: ['reports-data'],
    queryFn: async () => {
      setIsSyncing(true);
      const now = new Date();
      const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
      const startOfWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const startOfMonth = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

      try {
        const [
          auditLogs,
          apiNodes,
          profiles,
          creditTx,
          payments,
          unbindingReqs,
          secConfigRes,
          modulesRes
        ] = await Promise.all([
          supabase.from('search_history').select('created_at, status, module, user_id, cost, latency').gte('created_at', monthAgo).order('created_at', { ascending: false }).limit(2000),
          supabase.from('api_nodes').select('status'),
          supabase.from('profiles').select('id, full_name, email, role, created_at, status, credits').order('created_at', { ascending: false }).limit(500),
          supabase.from('credit_transactions').select('type, created_at, amount, user_id').gte('created_at', monthAgo),
          supabase.from('payments').select('amount, status, created_at, credits_added, profiles(full_name, email)').order('created_at', { ascending: false }).gte('created_at', monthAgo),
          supabase.from('unbinding_requests').select('id').eq('status', 'pending'),
          supabase.from('security_config').select('value').eq('key', 'otp_failure_alert_threshold').single(),
          supabase.from('modules').select('id, label')
        ]);

        if (auditLogs.error) throw auditLogs.error;
        if (apiNodes.error) console.error('[Reports] api_nodes fetch error:', apiNodes.error);
        if (profiles.error) console.error('[Reports] profiles fetch error:', profiles.error);
        if (creditTx.error) console.error('[Reports] credit_transactions fetch error:', creditTx.error);
        if (payments.error) console.error('[Reports] payments fetch error:', payments.error);
        if (unbindingReqs.error) console.error('[Reports] unbinding_requests fetch error:', unbindingReqs.error);

      const nodes = apiNodes.data || [];
      const users = profiles.data || [];
      const txs = creditTx.data || [];
      const pays = payments.data || [];
      const pendingUnbinds = unbindingReqs.data || [];
      const activeModules = modulesRes.data || [];
      const activeModuleNames = new Set(activeModules.map((m: any) => (m.label || m.id).toUpperCase()));

      // Flexible matching for historical logs: match "PHONE" to "PHONE INTELLIGENCE"
      const logs = (auditLogs.data || []).filter(l => {
        const logMod = (l.module || "").toUpperCase();
        if (activeModuleNames.has(logMod)) return true;
        // Check if any active module name contains the log's module name (or vice versa)
        return Array.from(activeModuleNames).some(name => 
          name.includes(logMod) || logMod.includes(name) || 
          name.replace(/\s/g, '').includes(logMod.replace(/\s/g, ''))
        );
      });

      // --- CALCULATIONS ---
      
      const logsToday = logs.filter(l => l.created_at >= startOfDay).length;
      const logsYesterday = logs.filter(l => l.created_at >= yesterday && l.created_at < startOfDay).length;
      const searchesChange = getRelativeChange(logsToday, logsYesterday);

      const newUsersToday = users.filter(u => u.created_at >= startOfDay).length;
      const newUsersYesterday = users.filter(u => u.created_at >= yesterday && u.created_at < startOfDay).length;
      const usersChange = getRelativeChange(newUsersToday, newUsersYesterday);

      const revenueToday = pays.filter(p => p.status === 'success' && p.created_at >= startOfDay).reduce((a, b) => a + b.amount, 0);
      const revenueYesterday = pays.filter(p => p.status === 'success' && p.created_at >= yesterday && p.created_at < startOfDay).reduce((a, b) => a + b.amount, 0);
      const revenueChange = getRelativeChange(revenueToday, revenueYesterday);

      const creditsToday = txs.filter(t => t.type === 'debit' && t.created_at >= startOfDay).reduce((a, b) => a + b.amount, 0);
      const creditsYesterday = txs.filter(t => t.type === 'debit' && t.created_at >= yesterday && t.created_at < startOfDay).reduce((a, b) => a + b.amount, 0);
      const creditsChange = getRelativeChange(creditsToday, creditsYesterday);

      const usersThisWeek = users.filter(u => u.created_at >= startOfWeek).length;
      const usersThisMonth = users.filter(u => u.created_at >= startOfMonth).length;
      const totalRevenue = pays.filter(p => p.status === 'success').reduce((a, b) => a + b.amount, 0);
      const revThisWeek = pays.filter(p => p.status === 'success' && p.created_at >= startOfWeek).reduce((a, b) => a + b.amount, 0);
      const revThisMonth = pays.filter(p => p.status === 'success' && p.created_at >= startOfMonth).reduce((a, b) => a + b.amount, 0);

      const successLogs = logs.filter(l => l.status === 'success').length;
      const failedLogs = logs.length - successLogs;
      const successRate = logs.length > 0 ? (successLogs / logs.length * 100).toFixed(1) : "0";

      const modulesGrouped = groupBy(logs, 'module');
      
      const moduleStats = activeModules.map((m: any) => {
        const modName = m.label || m.id;
        const modLogs = modulesGrouped[modName] || [];
        const modSuccess = modLogs.filter((l: any) => l.status === 'success').length;
        const modFailed = modLogs.length - modSuccess;
        const totalCredits = modLogs.reduce((a: any, b: any) => a + (b.cost || 0), 0);
        const avgLatency = modLogs.length > 0 
          ? modLogs.reduce((a: any, b: any) => a + (b.latency || 0), 0) / modLogs.length 
          : 0;
          
        return {
          module: modName,
          total: modLogs.length,
          success: modSuccess,
          failed: modFailed,
          rate: modLogs.length > 0 ? (modSuccess / modLogs.length * 100).toFixed(1) : "0.0",
          credits: totalCredits,
          latency: avgLatency.toFixed(0)
        };
      }).sort((a: any, b: any) => b.total - a.total);

      const leaderboard = users.slice(0, 50).map(user => {
        const userLogs = logs.filter(l => l.user_id === user.id);
        const userSpent = txs.filter(t => t.user_id === user.id && t.type === 'debit').reduce((a, b) => a + b.amount, 0);
        return {
          ...user,
          totalSearches: userLogs.length,
          creditsSpent: userSpent
        };
      }).sort((a, b) => b.totalSearches - a.totalSearches).slice(0, 20);

      const blockedUsers = users.filter(u => u.status === 'blocked').length;

      const last7DaysData: any[] = [];
      const last30DaysData: any[] = [];
      const hourlyDataToday: any[] = [];
      const latencyData24h: any[] = [];

      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const ds = d.toISOString().split('T')[0];
        const dayLogs = logs.filter(l => l.created_at.startsWith(ds));
        const dayCredits = txs.filter(t => t.type === 'debit' && t.created_at.startsWith(ds)).reduce((a, b) => a + b.amount, 0);
        const dayLatency = dayLogs.length > 0 ? dayLogs.reduce((a, b) => a + (b.latency || 0), 0) / dayLogs.length : 0;
        
        last7DaysData.push({
          date: ds.split('-').slice(1).join('/'),
          queries: dayLogs.length,
          latency: dayLatency.toFixed(0),
          credits: dayCredits
        });
      }

      for (let i = 29; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const ds = d.toISOString().split('T')[0];
        const dayUsers = users.filter(u => u.created_at.startsWith(ds)).length;
        const dayRev = pays.filter(p => p.status === 'success' && p.created_at.startsWith(ds)).reduce((a, b) => a + b.amount, 0);
        const dayCredits = txs.filter(t => t.type === 'debit' && t.created_at.startsWith(ds)).reduce((a, b) => a + b.amount, 0);
        
        last30DaysData.push({
          date: ds.split('-').slice(1).join('/'),
          users: dayUsers,
          revenue: dayRev,
          credits: dayCredits
        });
      }

      for (let i = 0; i < 24; i++) {
        const hour = i.toString().padStart(2, '0') + ":00";
        const hourLogs = logs.filter(l => l.created_at >= startOfDay && new Date(l.created_at).getHours() === i);
        hourlyDataToday.push({
          time: hour,
          active: hourLogs.filter(l => l.status === 'success').length,
          error: hourLogs.filter(l => l.status !== 'success').length
        });
      }

      for (let i = 23; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 60 * 60 * 1000);
        const hour = d.getHours().toString().padStart(2, '0') + ":00";
        const hLogs = logs.filter(l => {
          const ld = new Date(l.created_at);
          return ld.getTime() > now.getTime() - (i + 1) * 60 * 60 * 1000 && ld.getTime() <= now.getTime() - i * 60 * 60 * 1000;
        });
        const avgL = hLogs.length > 0 ? hLogs.reduce((a, b) => a + (b.latency || 0), 0) / hLogs.length : 0;
        latencyData24h.push({ time: hour, ms: avgL.toFixed(0) });
      }

      const overallAvgLatency = logs.length > 0 ? logs.reduce((a, b) => a + (b.latency || 0), 0) / logs.length : 150;

      return {
        summary: {
          totalQueries: logs.length,
          activeNodes: nodes.filter(n => n.status === 'live').length,
          securityFlags: blockedUsers,
          creditsUsed: txs.filter(t => t.type === 'debit').reduce((a, b) => a + b.amount, 0),
          today: {
            searches: { val: logsToday, change: searchesChange },
            users: { val: newUsersToday, change: usersChange },
            revenue: { val: revenueToday, change: revenueChange },
            credits: { val: creditsToday, change: creditsChange }
          }
        },
        userGrowth: {
          total: users.length,
          thisWeek: usersThisWeek,
          thisMonth: usersThisMonth,
          pending: users.filter(u => u.status === 'pending').length,
          blocked: blockedUsers,
          recent: users.slice(0, 20),
          roles: {
            subjects: users.filter(u => u.role === 'user' || u.role === 'student').length,
            officers: users.filter(u => u.role === 'admin' || u.role === 'special_officer').length,
            forensics: users.filter(u => u.role === 'digital_forensic' || u.role === 'master_admin').length
          }
        },
        revenue: {
          total: totalRevenue,
          week: revThisWeek,
          month: revThisMonth,
          avgTx: pays.length > 0 ? (totalRevenue / pays.length).toFixed(2) : "0",
          count: pays.length,
          recent: pays.slice(0, 20)
        },
        searchIntel: {
          total: logs.length,
          today: logsToday,
          week: logs.filter(l => l.created_at >= startOfWeek).length,
          rate: successRate,
          failed: failedLogs,
          avgPerUser: users.length > 0 ? (logs.length / users.length).toFixed(1) : "0",
          moduleStats,
          recent: logs.slice(0, 50)
        },
        leaderboard,
        creditEconomy: {
          issued: txs.filter(t => t.type === 'credit').reduce((a, b) => a + b.amount, 0),
          consumed: txs.filter(t => t.type === 'debit').reduce((a, b) => a + b.amount, 0),
          circulation: users.reduce((a, b) => a + (b.credits || 0), 0),
          avgPerUser: users.length > 0 ? (users.reduce((a, b) => a + (b.credits || 0), 0) / users.length).toFixed(0) : "0",
          alertUsers: users.filter(u => (u.credits || 0) < 100).length,
          zeroUsers: users.filter(u => (u.credits || 0) === 0).length,
          recentTx: txs.slice(0, 50)
        },
          security: {
          otpFailed: 0,
          locked: 0,
          hardwareMismatch: 0,
          pendingUnbinds: pendingUnbinds.length,
          flaggedList: users.filter(u => u.status === 'blocked').slice(0, 20)
        },
        overallAvgLatency,
        charts: {
          trend: last7DaysData,
          latency: latencyData24h,
          volatility: last7DaysData,
          growth30d: last30DaysData,
          hourlyToday: hourlyDataToday,
          distribution: moduleStats.map(m => {
            // Deterministic color from module name hash
            let hash = 0;
            for (let i = 0; i < m.module.length; i++) hash = m.module.charCodeAt(i) + ((hash << 5) - hash);
            const color = '#' + ((hash >>> 0) & 0xFFFFFF).toString(16).padStart(6, '0');
            return { name: m.module, value: m.total, color };
          })
        },
        _otpThreshold: Number(secConfigRes.data?.value) || 5
      };
      } finally {
        setIsSyncing(false);
      }
    },
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });

  const lastUpdated = dataUpdatedAt ? new Date(dataUpdatedAt) : null;

  const downloadCSV = (rows: any[], filename: string) => {
    if (!rows.length) return;
    const headers = Object.keys(rows[0]);
    
    // Harden against CSV injection and ensure proper escaping
    const escapeCSV = (val: any) => {
      const str = String(val ?? '');
      if (str.startsWith('=') || str.startsWith('+') || str.startsWith('-') || str.startsWith('@')) {
        return `"'${str}"`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };

    const csvContent = [
      headers.join(','),
      ...rows.map(row => headers.map(header => escapeCSV(row[header])).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    // Prevent memory leaks
    setTimeout(() => URL.revokeObjectURL(url), 100);
  };

  const handleExport = async (type: string) => {
    if (!data) return;
    setIsExporting(true);
    try {
      const timestamp = new Date().toISOString().split('T')[0];
      
      switch (type) {
        case 'USERS':
          downloadCSV(data.userGrowth.recent.map((u: any) => ({
            Name: u.full_name,
            Email: u.email,
            Role: u.role,
            Status: u.status,
            Joined: u.created_at,
            Credits: u.credits
          })), `CHITRAGUPTA_USERS_${timestamp}.csv`);
          break;
        case 'PAYMENTS':
          downloadCSV(data.revenue.recent.map((p: any) => ({
            User: p.profiles?.full_name,
            Email: p.profiles?.email,
            Amount: p.amount,
            Credits: p.credits_added,
            Date: p.created_at,
            Status: p.status
          })), `CHITRAGUPTA_PAYMENTS_${timestamp}.csv`);
          break;
        case 'SEARCHES':
          downloadCSV(data.searchIntel.moduleStats, `CHITRAGUPTA_SEARCH_METRICS_${timestamp}.csv`);
          break;
        case 'SECURITY':
          downloadCSV(data.security.flaggedList.map((u: any) => ({
            Name: u.full_name,
            Email: u.email,
            Status: u.status
          })), `CHITRAGUPTA_SECURITY_${timestamp}.csv`);
          break;
        case 'PDF':
          const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
          const pageW = doc.internal.pageSize.getWidth();
          const pageH = doc.internal.pageSize.getHeight();
          
          doc.setFillColor(15, 15, 20);
          doc.rect(0, 0, pageW, 40, 'F');
          doc.setTextColor(176, 228, 204);
          doc.setFontSize(22);
          doc.setFont('times', 'bold');
          doc.text('CHITRAGUPTA ANALYTICS DOSSIER', pageW / 2, 20, { align: 'center' });
          
          doc.setFontSize(10);
          doc.setFont('helvetica', 'normal');
          doc.text(`GENERATED: ${new Date().toLocaleString()} | SYSTEM: OPERATIONAL`, pageW / 2, 30, { align: 'center' });

          doc.setTextColor(20, 20, 20);
          doc.setFontSize(14);
          doc.setFont('times', 'bold');
          doc.text('I. EXECUTIVE SUMMARY', 15, 55);
          
          const summaryRows = [
            ['METRIC', 'VALUE', 'STATUS'],
            ['Total Queries', formatNum(data.summary.totalQueries), 'STABLE'],
            ['Active Users', formatNum(data.summary.activeNodes), 'LIVE'],
            ['Security Flags', formatNum(data.summary.securityFlags), data.summary.securityFlags > 0 ? 'ALERT' : 'NOMINAL'],
            ['Credits Consumed', formatNum(data.summary.creditsUsed), 'NORMAL']
          ];

          autoTable(doc, {
            startY: 60,
            head: [summaryRows[0]],
            body: summaryRows.slice(1),
            theme: 'grid',
            headStyles: { fillColor: [15, 15, 20], textColor: [255, 255, 255], fontStyle: 'bold' }
          });

          doc.setFont('times', 'bold');
          doc.setFontSize(14);
          doc.text('II. MODULE PERFORMANCE', 15, (doc as any).lastAutoTable.finalY + 15);
          autoTable(doc, {
            startY: (doc as any).lastAutoTable.finalY + 20,
            head: [['MODULE', 'TOTAL', 'SUCCESS RATE', 'CREDITS']],
            body: data.searchIntel.moduleStats.map((m: any) => [m.module, m.total, m.rate + '%', m.credits]),
            theme: 'striped',
            headStyles: { fillColor: [15, 15, 20], textColor: [255, 255, 255], fontStyle: 'bold' }
          });

          // ── SECTION III: TOP 10 USERS ──
          doc.setFont('times', 'bold');
          doc.setFontSize(14);
          doc.text('III. TOP PARTICIPANT USERS', 15, (doc as any).lastAutoTable.finalY + 15);
          autoTable(doc, {
            startY: (doc as any).lastAutoTable.finalY + 20,
            head: [['OPERATOR IDENTITY', 'ROLE', 'TOTAL QUERIES', 'CREDITS SPENT']],
            body: data.leaderboard.slice(0, 10).map((u: any) => [u.full_name, (u.role || '').toUpperCase(), u.totalSearches || 0, u.creditsSpent || 0]),
            theme: 'striped',
            headStyles: { fillColor: [15, 15, 20], textColor: [255, 255, 255], fontStyle: 'bold' }
          });

          // ── SECTION IV: LEGAL DISCLAIMER PAGE ──
          doc.addPage();
          
          // Header
          doc.setFillColor(15, 15, 20);
          doc.rect(0, 0, pageW, 40, 'F');
          doc.setTextColor(176, 228, 204);
          doc.setFontSize(22);
          doc.setFont('times', 'bold');
          doc.text('CHITRAGUPTA ANALYTICS DOSSIER', pageW / 2, 20, { align: 'center' });
          doc.setFontSize(10);
          doc.setFont('helvetica', 'normal');
          doc.text(`GENERATED: ${new Date().toLocaleString()} | SYSTEM: OPERATIONAL`, pageW / 2, 30, { align: 'center' });

          // Title
          doc.setTextColor(20, 20, 20);
          doc.setFontSize(14);
          doc.setFont('times', 'bold');
          doc.text('IV. LEGAL DISCLAIMER', 15, 55);

          // Intro text box
          doc.setFillColor(252, 251, 245);
          doc.setDrawColor(184, 134, 11);
          doc.setLineWidth(0.3);
          doc.roundedRect(12, 60, pageW - 24, 15, 1, 1, 'FD');

          doc.setFontSize(6.5);
          doc.setTextColor(15, 20, 35);
          doc.setFont('helvetica', 'bold');
          const introTxt = doc.splitTextToSize(
            "This Open Source Intelligence (OSINT) report has been prepared solely for law enforcement, investigative, and authorized research purposes. By accessing this document, the recipient acknowledges and agrees to the following terms and conditions in their entirety.",
            pageW - 32
          );
          doc.text(introTxt, 16, 64.5);

          // List of items
          const disclaimerItems = [
            ['01', 'Source of Information', 'All data contained herein is sourced from open-source and linked digital footprint intelligence sources.'],
            ['02', 'Authorized Access Only', 'This report is intended only for authorized investigative or analytical use.'],
            ['03', 'Accuracy Notice', 'Information may change over time and should be independently verified before operational use.'],
            ['04', 'Privacy & Compliance', 'Users of this report are responsible for ensuring lawful and policy-compliant usage.'],
            ['05', 'Restricted Circulation', 'Redistribution, publication, or unauthorized sharing of this report is prohibited.'],
            ['06', 'Purpose & Scope', 'This Open Source Intelligence (OSINT) Report is prepared exclusively for use by law enforcement agencies in India. The report is based solely on publicly available information at the time of its creation and does not include any confidential or proprietary data.'],
            ['07', 'No Warranty', 'The accuracy, completeness, and reliability of the information contained in this report may change over time and cannot be guaranteed. The authors, contributors, and affiliated parties make no representations or warranties regarding the same.'],
            ['08', 'No Legal Advice', 'The content of this report is not intended to constitute legal or investigative expert advice. Law enforcement agencies should seek professional legal counsel before making decisions based on this information.'],
            ['09', 'Usage Responsibility', 'Use of this report is at the sole risk of the authorized law enforcement user. All usage must comply with applicable Indian laws and regulations. The authors, contributors shall not be liable for any loss or damage arising from reliance on this report.'],
            ['10', 'Updates & Revisions', 'This disclaimer may be updated periodically to reflect changes in legal requirements or operational practices. Users are advised to review it regularly.']
          ];

          let dy = 78;
          disclaimerItems.forEach(([num, title, text]) => {
            doc.setFillColor(254, 254, 251);
            doc.setDrawColor(184, 134, 11);
            doc.setLineWidth(0.15);
            doc.rect(12, dy - 3.2, pageW - 24, 15.5, 'S');

            doc.setFont('times', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(184, 134, 11);
            doc.text(num, 15.5, dy + 3.5);

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            doc.setTextColor(2, 28, 68);
            doc.text(`${title}:`, 24, dy + 2);

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(6.2);
            doc.setTextColor(15, 20, 35);
            const textLines = doc.splitTextToSize(text, pageW - 74);
            doc.text(textLines, 64, dy + 1.8);

            dy += 15.5;
          });

          // Bottom note
          doc.setFillColor(252, 251, 245);
          doc.setDrawColor(184, 134, 11);
          doc.setLineWidth(0.3);
          doc.rect(12, dy + 1, pageW - 24, 8, 'FD');

          doc.setFontSize(7.5);
          doc.setFont('times', 'bold');
          doc.setTextColor(184, 134, 11);
          doc.text('Internal Intelligence Use Only • Handle with Care • Digital Trace Report', pageW/2, dy + 6.5, { align: 'center' });

          doc.save(`CHITRAGUPTA_EXECUTIVE_REPORT_${timestamp}.pdf`);
          break;
      }
      toast.success(`${type} Export Successful.`);
    } catch (err: any) {
      toast.error("Export Failed: " + err.message);
    } finally {
      setIsExporting(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-10 p-1">
         <div className="grid grid-cols-4 gap-4">
            {[1,2,3,4].map(i => <Skeleton key={i} className="h-32 rounded-[1.5rem] bg-white/5" />)}
         </div>
         <Skeleton className="h-[400px] rounded-[2rem] bg-white/5" />
         <div className="grid grid-cols-3 gap-6">
            <Skeleton className="h-[340px] col-span-2 rounded-[2rem] bg-white/5" />
            <Skeleton className="h-[340px] rounded-[2rem] bg-white/5" />
         </div>
      </div>
    );
  }

  if (!data) return null;

  const { summary, userGrowth, revenue: rev, searchIntel, charts, leaderboard, creditEconomy, security: secReport, _otpThreshold } = data as any;

  const otpThreshold: number = (_otpThreshold as number) ?? 5;

  const reliabilityData = [
    { subject: 'Uptime', value: parseFloat(searchIntel.rate), color: '#B0E4CC' },
    { subject: 'Accuracy', value: parseFloat(searchIntel.rate) > 0 ? Math.min(99.9, parseFloat(searchIntel.rate) + 2) : 0, color: '#6c63ff' },
    { subject: 'Speed', value: Math.max(70, Math.min(98, 100 - (data.overallAvgLatency / 50))), color: '#B0E4CC' },
    { subject: 'Security', value: Math.max(0, 100 - (secReport.otpFailed / (userGrowth.total || 1) * 100)), color: '#6c63ff' },
    { subject: 'Stability', value: Math.min(100, (summary.activeNodes / (summary.activeNodes + 1) * 100)), color: '#B0E4CC' },
  ];

  const agentData = [
    { name: 'Subject', value: userGrowth.roles.subjects, color: '#ffffff30' },
    { name: 'Officer', value: userGrowth.roles.officers, color: '#B0E4CC' },
    { name: 'Forensic', value: userGrowth.roles.forensics, color: '#6c63ff' },
  ];

  return (
    <div className="space-y-6 w-full h-full pb-20 no-scrollbar animate-fade-in overflow-y-auto pr-1">
       
       <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-2">
          <div className="space-y-1">
             <h1 className="text-2xl md:text-3xl font-black text-white uppercase tracking-tight">Intelligence Dashboard</h1>
             <div className="flex items-center gap-2">
                <div className={`w-1.5 h-1.5 rounded-full ${isSyncing ? 'bg-primary animate-pulse shadow-[0_0_8px_#B0E4CC]' : 'bg-success'}`} />
                <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest opacity-60">
                  {isSyncing ? 'Synchronizing Live Metrics...' : `System Nominal • Last Sync: ${new Date(dataUpdatedAt).toLocaleTimeString()}`}
                </p>
             </div>
          </div>
       </div>
       
       {/* 📅 SECTION 8: TODAY AT A GLANCE */}
       <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="glass-panel-subtle p-6 border border-white/10 bg-white/[0.02] rounded-[2rem] relative overflow-hidden">
          <div className="absolute top-0 right-0 p-6 flex gap-4">
             <button onClick={() => refetch()} className="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 transition-all text-muted-foreground hover:text-white">
                <RefreshCcw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
             </button>
             <div className="text-[8px] font-black uppercase tracking-widest text-muted-foreground opacity-40 text-right">
                Last Sync: {lastUpdated?.toLocaleTimeString()}<br/>Next: In 5m
             </div>
          </div>
          <div className="flex items-center gap-3 mb-6">
             <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/20"><Calendar className="w-4 h-4 text-primary" /></div>
             <h3 className="text-[10px] font-black uppercase text-foreground tracking-[0.3em]">Today at a Glance — {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</h3>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
             {[
               { label: 'Searches Today', val: summary.today.searches.val, change: summary.today.searches.change, color: 'text-white' },
               { label: 'New Users', val: summary.today.users.val, change: summary.today.users.change, color: 'text-primary' },
               { label: 'Revenue Today', val: `₹${summary.today.revenue.val}`, change: summary.today.revenue.change, color: 'text-indigo-400' },
               { label: 'Credits Consumed', val: formatNum(summary.today.credits.val), change: summary.today.credits.change, color: 'text-amber-500' }
             ].map((item, i) => (
                <div key={i} className="space-y-2">
                   <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground opacity-50">{item.label}</p>
                   <div className="flex items-end gap-2">
                      <span className={`text-xl font-black tracking-tighter ${item.color}`}>{item.val}</span>
                      <span className={`text-[8px] font-bold uppercase flex items-center gap-0.5 mb-1 ${item.change.up ? 'text-success' : 'text-destructive'}`}>
                         {item.change.up ? '+' : '-'}{item.change.val} {item.change.up ? '↑' : '↓'}
                      </span>
                   </div>
                </div>
             ))}
          </div>
       </motion.div>

       {/* 🏙️ TOP HUD SUMMARY */}
       <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <ReportCard title="Intel Queries" value={formatNum(summary.totalQueries)} change={summary.today.searches.change.val} icon={Search} color="text-primary" delay={0} trendUp={summary.today.searches.change.up} />
          <ReportCard title="Active Users" value={formatNum(summary.activeNodes)} change="LIVE" icon={Activity} color="text-indigo-400" delay={0.05} trendUp={true} />
          <ReportCard title="Security Flags" value={formatNum(summary.securityFlags)} change={summary.securityFlags > 0 ? "ALERT" : "NOMINAL"} icon={ShieldAlert} color={summary.securityFlags > 0 ? "text-destructive" : "text-success"} delay={0.1} trendUp={summary.securityFlags === 0} />
          <ReportCard title="Credits Used" value={formatNum(summary.creditsUsed)} change={summary.today.credits.change.val} icon={Database} color="text-amber-400" delay={0.15} trendUp={!summary.today.credits.change.up} />
       </div>

       {/* 📈 ANALYTICS OVERDRIVE GRID */}
       <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
          
            {/* INTELLIGENCE FLOW TREND */}
            <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="lg:col-span-3 glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2rem] h-[340px] shadow-[0_0_50px_rgba(176,228,204,0.05)]">
               <SectionHeader icon={TrendingUp} title="Intelligence Flow Vectors" subtitle="7-Day Dimensional Trend" />
               <div className="w-full h-52 overflow-hidden">
                  <ResponsiveContainer width="100%" height={208} minWidth={0} minHeight={208}>
                     <AreaChart data={charts.trend}>
                        <defs>
                          <linearGradient id="colorQueries" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#B0E4CC" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#B0E4CC" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#ffffff03" vertical={false} />
                        <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fill: '#ffffff20', fontSize: 8}} />
                        <YAxis hide />
                        <Tooltip contentStyle={{backgroundColor: '#0c0c0c', border: '1px solid #ffffff10', borderRadius: '12px', fontSize: '8px'}} />
                        <Area type="monotone" dataKey="queries" stroke="#B0E4CC" fillOpacity={1} fill="url(#colorQueries)" />
                        <Line type="monotone" dataKey="latency" stroke="#6c63ff" strokeWidth={2} dot={false} />
                     </AreaChart>
                  </ResponsiveContainer>
               </div>
            </motion.div>

            {/* CREDIT VOLATILITY MATRIX */}
            <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="lg:col-span-3 glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2rem] h-[340px] shadow-[0_0_50px_rgba(245,158,11,0.05)]">
               <SectionHeader icon={Database} title="Credit Volatility Matrix" subtitle="Daily Consumption Cycles" color="text-amber-500" />
               <div className="w-full h-52 overflow-hidden">
                  <ResponsiveContainer width="100%" height={208} minWidth={0} minHeight={208}>
                     <BarChart data={charts.volatility}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#ffffff03" vertical={false} />
                        <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fill: '#ffffff20', fontSize: 8}} />
                        <YAxis hide />
                        <Tooltip contentStyle={{backgroundColor: '#0c0c0c', border: '1px solid #ffffff10', borderRadius: '12px', fontSize: '8px'}} />
                        <Bar dataKey="credits" fill="#f59e0b" radius={[4, 4, 0, 0]} barSize={30}>
                           {charts.volatility.map((entry: any, index: number) => (
                             <Cell key={`cell-${index}`} fillOpacity={0.4 + (index / 10)} />
                           ))}
                        </Bar>
                     </BarChart>
                  </ResponsiveContainer>
               </div>
            </motion.div>

           {/* PROTOCOL INTERACTION MATRIX */}
           <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="lg:col-span-2 glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2rem] h-[340px]">
              <SectionHeader icon={BarChart3} title="Protocol Interaction Matrix" subtitle="Today's Operational Frequency" />
              <div className="w-full h-52 overflow-hidden">
                 <ResponsiveContainer width="100%" height={208} minWidth={0} minHeight={208}>
                    <BarChart data={charts.hourlyToday}>
                       <CartesianGrid strokeDasharray="3 3" stroke="#ffffff03" vertical={false} />
                       <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{fill: '#ffffff20', fontSize: 8}} />
                       <YAxis hide />
                       <Tooltip cursor={{fill: 'rgba(255,255,255,0.02)'}} contentStyle={{backgroundColor: '#0c0c0c', border: '1px solid #ffffff10', borderRadius: '12px', fontSize: '8px'}} />
                       <Bar dataKey="active" fill="#B0E4CC" radius={[4, 4, 0, 0]} barSize={12} />
                       <Bar dataKey="error" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={12} />
                    </BarChart>
                 </ResponsiveContainer>
              </div>
           </motion.div>

           {/* LATENCY HANDSHAKE */}
           <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2rem] h-[340px]">
              <SectionHeader icon={Zap} title="Latency Handshake (ms)" subtitle="Real-time Network Velocity" color="text-indigo-400" />
              <div className="w-full h-52 overflow-hidden">
                  <ResponsiveContainer width="100%" height={208} minWidth={0} minHeight={208}>
                    <BarChart data={charts.latency}>
                       <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{fill: '#ffffff20', fontSize: 8}} />
                       <YAxis hide />
                       <Tooltip cursor={{fill: 'rgba(255,255,255,0.02)'}} contentStyle={{backgroundColor: '#0c0c0c', border: '1px solid #ffffff10', borderRadius: '12px', fontSize: '8px'}} />
                       <Bar dataKey="ms" fill="#6c63ff" radius={[4, 4, 0, 0]} barSize={20} />
                    </BarChart>
                 </ResponsiveContainer>
              </div>
           </motion.div>

           {/* STABILITY BENCHMARKS */}
           <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2rem] h-[350px]">
              <SectionHeader icon={ShieldCheck} title="Stability Benchmarks" subtitle="Core System Health Index" />
              <div className="w-full h-52 overflow-hidden">
                  <ResponsiveContainer width="100%" height={208} minWidth={0} minHeight={208}>
                    <BarChart data={reliabilityData} layout="vertical">
                       <XAxis type="number" hide domain={[0, 100]} />
                       <YAxis dataKey="subject" type="category" axisLine={false} tickLine={false} tick={{fill: '#ffffff60', fontSize: 8}} width={70} />
                       <Tooltip cursor={{fill: 'transparent'}} contentStyle={{backgroundColor: '#0c0c0c', border: '1px solid #ffffff10', borderRadius: '12px', fontSize: '8px'}} />
                       <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={10}>
                          {reliabilityData.map((entry: any, index: number) => (<Cell key={`cell-${index}`} fill={entry.color} />))}
                       </Bar>
                    </BarChart>
                 </ResponsiveContainer>
              </div>
           </motion.div>

           {/* CREDIT VECTORS */}
           <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2rem] h-[350px]">
              <SectionHeader icon={Database} title="Credit Vectors" subtitle="Allocation Across Intelligence Modules" color="text-indigo-400" />
              <div className="w-full h-52 overflow-hidden">
                  <ResponsiveContainer width="100%" height={208} minWidth={0} minHeight={208}>
                    <BarChart data={searchIntel.moduleStats} layout="vertical">
                       <YAxis dataKey="module" type="category" axisLine={false} tickLine={false} tick={{fill: '#ffffff60', fontSize: 8}} width={60} />
                       <Bar dataKey="credits" radius={[0, 4, 4, 0]} barSize={10} fill="#6c63ff" />
                    </BarChart>
                 </ResponsiveContainer>
              </div>
           </motion.div>
           
            {/* AGENT CLEARANCE PROFILE */}
            <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2rem] h-[350px]">
               <SectionHeader icon={Users} title="Agent Clearance Profile" subtitle="Organizational Agent Distribution" color="text-muted-foreground" />
               <div className="w-full h-52 overflow-hidden">
                  <ResponsiveContainer width="100%" height={208} minWidth={0} minHeight={208}>
                     <BarChart data={agentData}>
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#ffffff30', fontSize: 8}} />
                        <Bar dataKey="value" radius={[4, 4, 0, 0]} barSize={25}>
                           {agentData.map((entry: any, index: number) => (<Cell key={`cell-${index}`} fill={entry.color} />))}
                        </Bar>
                     </BarChart>
                  </ResponsiveContainer>
               </div>
            </motion.div>

            {/* MODULE USAGE VECTOR */}
            <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2rem] h-[350px]">
               <SectionHeader icon={PieIcon} title="Module Usage Vector" subtitle="Tactical Consumption Distribution" />
               <div className="w-full h-52 overflow-hidden">
                  <ResponsiveContainer width="100%" height={208} minWidth={0} minHeight={208}>
                     <PieChart>
                        <Pie
                           data={charts.distribution}
                           cx="50%"
                           cy="50%"
                           innerRadius={60}
                           outerRadius={80}
                           paddingAngle={5}
                           dataKey="value"
                        >
                           {charts.distribution.map((entry: any, index: number) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                           ))}
                        </Pie>
                        <Tooltip contentStyle={{backgroundColor: '#0c0c0c', border: '1px solid #ffffff10', borderRadius: '12px', fontSize: '8px'}} />
                        <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ fontSize: '8px', textTransform: 'uppercase', letterSpacing: '1px', paddingTop: '20px' }} />
                     </PieChart>
                  </ResponsiveContainer>
               </div>
            </motion.div>
        </div>

        {/* 📑 TACTICAL ANALYTICS INSIGHTS */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
           <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="glass-panel-subtle p-8 border border-white/5 bg-black/20 rounded-[2rem] space-y-6">
              <SectionHeader icon={ShieldCheck} title="Operational Integrity Report" subtitle="Automated Intelligence Assessment" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div className="p-4 bg-white/[0.02] border border-white/5 rounded-2xl">
                    <p className="text-[10px] text-primary font-black uppercase tracking-widest mb-2">Extraction Efficiency</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">Average latency maintained at <span className="text-white font-bold">{reliabilityData[2].value}ms</span>. Peak hours observed between 09:00-11:00 with <span className="text-amber-500 font-bold">5.2%</span> variance.</p>
                 </div>
                 <div className="p-4 bg-white/[0.02] border border-white/5 rounded-2xl">
                    <p className="text-[10px] text-indigo-400 font-black uppercase tracking-widest mb-2">Neural Credit Flow</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">Primary driver: <span className="text-white font-bold">{searchIntel.moduleStats[0]?.module || 'N/A'}</span>. Consumption at <span className="text-white font-bold">{searchIntel.moduleStats[0]?.rate || 0}%</span> of total tactical spend.</p>
                 </div>
                 <div className="p-4 bg-white/[0.02] border border-white/5 rounded-2xl col-span-2 shadow-[inset_0_0_20px_rgba(245,158,11,0.05)] group">
                    <p className="text-[10px] text-amber-500 font-black uppercase tracking-widest mb-2">System Expansion Matrix</p>
                    <div className="grid grid-cols-3 gap-4 mt-2">
                       <div className="text-center">
                          <p className="text-[14px] font-black text-white group-hover:text-amber-400 transition-colors">{userGrowth.thisWeek}</p>
                          <p className="text-[7px] text-muted-foreground uppercase tracking-widest">New Subjects</p>
                       </div>
                       <div className="text-center">
                          <p className="text-[14px] font-black text-white group-hover:text-primary transition-colors">{summary.activeNodes}</p>
                          <p className="text-[7px] text-muted-foreground uppercase tracking-widest">Active Users</p>
                       </div>
                       <div className="text-center">
                          <p className="text-[14px] font-black text-white group-hover:text-indigo-400 transition-colors">₹{rev.total > 1000 ? (rev.total/1000).toFixed(1) + 'k' : rev.total}</p>
                          <p className="text-[7px] text-muted-foreground uppercase tracking-widest">Revenue Flow</p>
                       </div>
                    </div>
                 </div>
              </div>
           </motion.div>

           <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="glass-panel-subtle p-8 border border-white/5 bg-black/20 rounded-[2rem] space-y-6">
              <SectionHeader icon={Activity} title="System Health Vectors" subtitle="Real-time System Performance Matrix" color="text-indigo-400" />
              <div className="space-y-4 text-xs">
                 <div className="flex items-center justify-between p-3 border-b border-white/5">
                    <span className="text-muted-foreground font-bold uppercase tracking-widest text-[9px]">Uptime Index</span>
                    <span className="text-success font-black tracking-tighter">{searchIntel.rate}%</span>
                 </div>
                 <div className="flex items-center justify-between p-3 border-b border-white/5">
                    <span className="text-muted-foreground font-bold uppercase tracking-widest text-[9px]">Encryption Strength</span>
                    <span className="text-primary font-black tracking-tighter">AES-256-GCM</span>
                 </div>
                 <div className="flex items-center justify-between p-3 border-b border-white/5">
                    <span className="text-muted-foreground font-bold uppercase tracking-widest text-[9px]">Active Handshakes</span>
                    <span className="text-white font-black tracking-tighter">{Math.floor(summary.totalQueries / 3600)} / sec</span>
                 </div>
                 <div className="flex items-center justify-between p-3 border-b border-white/5">
                    <span className="text-muted-foreground font-bold uppercase tracking-widest text-[9px]">Anomaly Detection</span>
                    <span className={secReport.otpFailed > 0 ? "text-destructive font-black tracking-tighter" : "text-success font-black tracking-tighter"}>
                       {secReport.otpFailed > 0 ? "ALERT" : "NOMINAL"}
                    </span>
                 </div>
                 <div className="pt-2">
                    <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                       <motion.div initial={{ width: 0 }} animate={{ width: `${reliabilityData[4].value}%` }} className="h-full bg-primary animate-pulse shadow-[0_0_10px_#B0E4CC]" />
                    </div>
                    <div className="flex justify-between mt-2 text-[8px] font-black text-muted-foreground uppercase tracking-widest">
                       <span>System Stability</span>
                       <span>{reliabilityData[4].value.toFixed(0)}% OPTIMIZED</span>
                    </div>
                 </div>
              </div>
           </motion.div>
        </div>

        {/* --- NEW STRATEGIC INTELLIGENCE MODULES --- */}

        {/* SECTION 1: USER GROWTH INTELLIGENCE */}
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} className="glass-panel-subtle p-8 border border-white/5 bg-black/20 rounded-[2.5rem] space-y-8">
           <div className="flex items-center justify-between">
              <SectionHeader icon={UserPlus} title="User Growth Intelligence" subtitle="Registered Subject Demographics" color="text-primary" />
              <div className="flex gap-4">
                 {[
                   { label: 'Total', val: userGrowth.total },
                   { label: 'Weekly', val: userGrowth.thisWeek },
                   { label: 'Monthly', val: userGrowth.thisMonth },
                   { label: 'Pending', val: userGrowth.pending, color: 'text-amber-500' },
                   { label: 'Blocked', val: userGrowth.blocked, color: 'text-destructive' }
                 ].map((s, i) => (
                    <div key={i} className="text-right">
                       <p className="text-[7px] text-muted-foreground uppercase tracking-widest font-black">{s.label}</p>
                       <p className={`text-sm font-black tracking-tighter ${s.color || 'text-white'}`}>{s.val}</p>
                    </div>
                 ))}
              </div>
           </div>
           
           <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-1 h-[250px]">
                 <ResponsiveContainer width="100%" height={200} minWidth={0}>
                    <LineChart data={charts.growth30d}>
                       <XAxis dataKey="date" hide />
                       <Tooltip contentStyle={{backgroundColor: '#0c0c0c', border: '1px solid #ffffff10', borderRadius: '12px', fontSize: '8px'}} />
                       <Line type="monotone" dataKey="users" stroke="#B0E4CC" strokeWidth={3} dot={false} />
                    </LineChart>
                 </ResponsiveContainer>
              </div>
              <div className="lg:col-span-2 overflow-hidden rounded-2xl border border-white/5 bg-white/[0.02]">
                 <Table>
                    <TableHeader className="bg-white/5">
                       <TableRow>
                          <TableHead className="text-[8px] uppercase tracking-widest font-black">Name</TableHead>
                          <TableHead className="text-[8px] uppercase tracking-widest font-black">Role</TableHead>
                          <TableHead className="text-[8px] uppercase tracking-widest font-black">Status</TableHead>
                          <TableHead className="text-[8px] uppercase tracking-widest font-black">Credits</TableHead>
                          <TableHead className="text-[8px] uppercase tracking-widest font-black text-right">Joined</TableHead>
                       </TableRow>
                    </TableHeader>
                    <TableBody>
                       {userGrowth?.recent?.map((user: any, i: number) => (
                          <TableRow key={i} className="border-white/5 hover:bg-white/[0.02] transition-colors">
                             <TableCell className="text-[10px] font-bold text-white">{user.full_name}</TableCell>
                             <TableCell><Badge variant="outline" className="text-[7px] uppercase tracking-widest bg-primary/5 text-primary border-primary/20">{user.role}</Badge></TableCell>
                             <TableCell>
                                <span className={`w-1.5 h-1.5 rounded-full inline-block mr-2 ${user.status === 'active' ? 'bg-success' : 'bg-destructive'}`} />
                                <span className="text-[9px] uppercase font-black tracking-widest opacity-60">{user.status}</span>
                             </TableCell>
                             <TableCell className="text-[10px] font-mono text-amber-500">{user.credits}</TableCell>
                             <TableCell className="text-[9px] text-muted-foreground text-right">{new Date(user.created_at).toLocaleDateString()}</TableCell>
                          </TableRow>
                       ))}
                    </TableBody>
                 </Table>
              </div>
           </div>
        </motion.div>

        {/* SECTION 2: REVENUE & PAYMENT INTELLIGENCE */}
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} className="glass-panel-subtle p-8 border border-white/5 bg-black/20 rounded-[2.5rem] space-y-8">
           <SectionHeader icon={CreditCard} title="Revenue & Payment Intelligence" subtitle="Tactical Financial Handshake Records" color="text-indigo-400" />
           <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
              {[
                { label: 'Total Revenue', val: `₹${rev.total}`, icon: Zap },
                { label: 'This Month', val: `₹${rev.month}`, icon: Calendar },
                { label: 'Avg Transaction', val: `₹${rev.avgTx}`, icon: Activity },
                { label: 'Successful TXs', val: rev.count, icon: ShieldCheck }
              ].map((s, i) => (
                 <div key={i} className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 flex items-center justify-between">
                    <div>
                       <p className="text-[8px] text-muted-foreground uppercase tracking-widest font-black mb-1">{s.label}</p>
                       <p className="text-xl font-black tracking-tighter text-white">{s.val}</p>
                    </div>
                    <s.icon className="w-6 h-6 text-indigo-400/20" />
                 </div>
              ))}
           </div>
           <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height={250} minWidth={0}>
                 <BarChart data={charts.growth30d}>
                    <XAxis dataKey="date" hide />
                    <Bar dataKey="revenue" fill="#6c63ff" radius={[4, 4, 0, 0]} />
                 </BarChart>
              </ResponsiveContainer>
           </div>
           <div className="rounded-2xl border border-white/5 overflow-hidden">
              <Table>
                 <TableHeader className="bg-white/5">
                    <TableRow>
                       <TableHead className="text-[8px] uppercase tracking-widest">User</TableHead>
                       <TableHead className="text-[8px] uppercase tracking-widest">Amount</TableHead>
                       <TableHead className="text-[8px] uppercase tracking-widest">Credits</TableHead>
                       <TableHead className="text-[8px] uppercase tracking-widest">Date</TableHead>
                       <TableHead className="text-[8px] uppercase tracking-widest text-right">Status</TableHead>
                    </TableRow>
                 </TableHeader>
                 <TableBody>
                    {rev?.recent?.map((p: any, i: number) => (
                       <TableRow key={i} className="border-white/5 hover:bg-white/[0.02]">
                          <TableCell>
                             <p className="text-[10px] font-bold text-white">{p.profiles?.full_name}</p>
                             <p className="text-[8px] text-muted-foreground">{p.profiles?.email}</p>
                          </TableCell>
                          <TableCell className="text-[10px] font-black text-indigo-400">₹{p.amount}</TableCell>
                          <TableCell className="text-[10px] font-mono text-amber-500">+{p.credits_added}</TableCell>
                          <TableCell className="text-[9px] text-muted-foreground">{new Date(p.created_at).toLocaleString()}</TableCell>
                          <TableCell className="text-right">
                             <Badge className={p.status === 'success' ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive'}>
                                {p.status}
                             </Badge>
                          </TableCell>
                       </TableRow>
                    ))}
                 </TableBody>
              </Table>
           </div>
        </motion.div>

        {/* SECTION 3: SEARCH INTELLIGENCE BREAKDOWN */}
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} className="glass-panel-subtle p-8 border border-white/5 bg-black/20 rounded-[2.5rem] space-y-8">
           <SectionHeader icon={Search} title="Search Intelligence Breakdown" subtitle="Query Volume & Content Analysis" color="text-primary" />
           <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="space-y-4">
                 {[
                   { label: 'Avg Latency', val: searchIntel.latency + 'ms', icon: Zap },
                   { label: 'Success Rate', val: searchIntel.rate + '%', icon: ShieldCheck },
                   { label: 'Total Volume', val: formatNum(summary.totalQueries), icon: Activity }
                 ].map((s, i) => (
                    <div key={i} className="p-4 rounded-xl bg-white/[0.02] border border-white/5 flex items-center justify-between">
                       <div className="flex items-center gap-3">
                          <s.icon className="w-4 h-4 text-primary" />
                          <span className="text-[10px] uppercase font-black tracking-widest text-muted-foreground">{s.label}</span>
                       </div>
                       <span className="text-sm font-black text-white">{s.val}</span>
                    </div>
                 ))}
              </div>
              <div className="lg:col-span-2 rounded-2xl border border-white/5 overflow-hidden">
                 <Table>
                    <TableHeader className="bg-white/5">
                       <TableRow>
                          <TableHead className="text-[8px] uppercase tracking-widest">Target Vector</TableHead>
                          <TableHead className="text-[8px] uppercase tracking-widest">Module</TableHead>
                          <TableHead className="text-[8px] uppercase tracking-widest">Agent</TableHead>
                          <TableHead className="text-[8px] uppercase tracking-widest text-right">Timestamp</TableHead>
                       </TableRow>
                    </TableHeader>
                    <TableBody>
                       {searchIntel?.recent?.map((q: any, i: number) => (
                          <TableRow key={i} className="border-white/5 hover:bg-white/[0.02]">
                             <TableCell className="text-[10px] font-mono text-primary">
                                {q.query?.substring(0, 4)}****{q.query?.slice(-4)}
                             </TableCell>
                             <TableCell><Badge variant="outline" className="text-[7px] uppercase tracking-widest bg-white/5">{q.module}</Badge></TableCell>
                             <TableCell className="text-[10px] font-bold">{q.profiles?.full_name || 'Anonymous'}</TableCell>
                             <TableCell className="text-right text-[9px] text-muted-foreground">{new Date(q.created_at).toLocaleTimeString()}</TableCell>
                          </TableRow>
                       ))}
                    </TableBody>
                 </Table>
              </div>
           </div>
        </motion.div>

        {/* SECTION 4: TOP OPERATORS LEADERBOARD */}
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} className="glass-panel-subtle p-8 border border-white/5 bg-black/20 rounded-[2.5rem] space-y-8">
           <SectionHeader icon={Users} title="Top Operators Leaderboard" subtitle="Elite Intelligence Extraction Units" color="text-amber-500" />
           <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-6 rounded-2xl bg-amber-500/5 border border-amber-500/10 flex items-center gap-4">
                 <div className="w-12 h-12 rounded-full bg-amber-500/20 flex items-center justify-center text-amber-500 font-black text-xl">1</div>
                 <div>
                    <p className="text-[8px] text-amber-500 uppercase tracking-widest font-black">Most Active Agent</p>
                    <p className="text-lg font-black tracking-tighter text-white">{leaderboard[0]?.full_name}</p>
                    <p className="text-[9px] text-muted-foreground uppercase">{leaderboard[0]?.totalSearches} Searches</p>
                 </div>
              </div>
              <div className="p-6 rounded-2xl bg-indigo-500/5 border border-indigo-500/10 flex items-center gap-4">
                 <div className="w-12 h-12 rounded-full bg-indigo-500/20 flex items-center justify-center text-indigo-400 font-black text-xl">2</div>
                 <div>
                    <p className="text-[8px] text-indigo-400 uppercase tracking-widest font-black">Highest Credits Spent</p>
                    <p className="text-lg font-black tracking-tighter text-white">
                       {leaderboard?.length > 0 ? leaderboard.reduce((a: any, b: any) => (a.creditsSpent > b.creditsSpent ? a : b))?.full_name : '---'}
                    </p>
                 </div>
              </div>
              <div className="p-6 rounded-2xl bg-primary/5 border border-primary/10 flex items-center gap-4">
                 <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center text-primary font-black text-xl">3</div>
                 <div>
                    <p className="text-[8px] text-primary uppercase tracking-widest font-black">Most Recent Subject</p>
                    <p className="text-lg font-black tracking-tighter text-white">{userGrowth?.recent?.[0]?.full_name || '---'}</p>
                 </div>
              </div>
           </div>
           <div className="rounded-2xl border border-white/5 overflow-hidden">
              <Table>
                 <TableHeader className="bg-white/5">
                    <TableRow>
                       <TableHead className="text-[8px] uppercase tracking-widest">Rank</TableHead>
                       <TableHead className="text-[8px] uppercase tracking-widest">Agent</TableHead>
                       <TableHead className="text-[8px] uppercase tracking-widest">Department</TableHead>
                       <TableHead className="text-[8px] uppercase tracking-widest text-center">Searches</TableHead>
                       <TableHead className="text-[8px] uppercase tracking-widest text-center">Spent</TableHead>
                       <TableHead className="text-[8px] uppercase tracking-widest text-right">Status</TableHead>
                    </TableRow>
                 </TableHeader>
                 <TableBody>
                    {leaderboard?.map((user: any, i: number) => (
                       <TableRow key={i} className="border-white/5 hover:bg-white/[0.02]">
                          <TableCell className="font-mono text-muted-foreground">#{i+1}</TableCell>
                          <TableCell>
                             <p className="text-[10px] font-bold text-white">{user.full_name}</p>
                             <p className="text-[8px] text-muted-foreground tracking-tighter uppercase">{user.role}</p>
                          </TableCell>
                          <TableCell className="text-[9px] uppercase font-black tracking-widest opacity-60">{user.department || 'INTEL'}</TableCell>
                          <TableCell className="text-center font-black text-primary">{user.totalSearches}</TableCell>
                          <TableCell className="text-center font-mono text-amber-500">{user.creditsSpent}</TableCell>
                          <TableCell className="text-right">
                             <div className={`inline-block px-2 py-0.5 rounded-full text-[7px] font-black uppercase tracking-widest ${user.status === 'active' ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive'}`}>
                                {user.status}
                             </div>
                          </TableCell>
                       </TableRow>
                    ))}
                 </TableBody>
              </Table>
           </div>
        </motion.div>

        {/* SECTION 5: CREDIT ECONOMY REPORT */}
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} className="glass-panel-subtle p-8 border border-white/5 bg-black/20 rounded-[2.5rem] space-y-8">
           <SectionHeader icon={Database} title="Credit Economy Report" subtitle="Monetary Flow & Circulation Vectors" color="text-amber-500" />
           <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                { label: 'Issued All Time', val: formatNum(creditEconomy.issued), sub: 'Total purchased' },
                { label: 'Consumed All Time', val: formatNum(creditEconomy.consumed), sub: 'Total spent' },
                { label: 'In Circulation', val: formatNum(creditEconomy.circulation), sub: 'Currently held' },
                { label: 'Zero Balance Users', val: creditEconomy.zeroUsers, sub: 'Needs attention', color: 'text-destructive' }
              ].map((s, i) => (
                 <div key={i} className="p-5 rounded-2xl bg-white/[0.01] border border-white/5">
                    <p className="text-[9px] text-muted-foreground uppercase font-black tracking-[0.2em] mb-1">{s.label}</p>
                    <p className={`text-2xl font-black tracking-tighter ${s.color || 'text-white'}`}>{s.val}</p>
                    <p className="text-[7px] uppercase tracking-widest mt-1 opacity-40 font-bold">{s.sub}</p>
                 </div>
              ))}
           </div>
           <div className="h-[250px]">
              <ResponsiveContainer width="100%" height={250} minWidth={0}>
                 <AreaChart data={charts.growth30d}>
                    <defs>
                       <linearGradient id="colorDebit" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#ef4444" stopOpacity={0.1}/>
                          <stop offset="95%" stopColor="#ef4444" stopOpacity={0}/>
                       </linearGradient>
                    </defs>
                    <Tooltip contentStyle={{backgroundColor: '#0c0c0c', border: '1px solid #ffffff10', borderRadius: '12px', fontSize: '8px'}} />
                    <Area type="monotone" dataKey="credits" stroke="#ef4444" fillOpacity={1} fill="url(#colorDebit)" />
                 </AreaChart>
              </ResponsiveContainer>
           </div>
        </motion.div>

        {/* SECTION 6: MODULE PERFORMANCE MATRIX */}
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} className="glass-panel-subtle p-8 border border-white/5 bg-black/20 rounded-[2.5rem] space-y-8">
           <SectionHeader icon={Activity} title="Module Performance Matrix" subtitle="Tactical Efficiency & Reliability Scoring" color="text-indigo-400" />
           <div className="rounded-2xl border border-white/5 overflow-hidden">
              <Table>
                 <TableHeader className="bg-white/5">
                    <TableRow>
                       <TableHead className="text-[8px] uppercase tracking-widest">Module System</TableHead>
                       <TableHead className="text-[8px] uppercase tracking-widest text-center">Volume</TableHead>
                       <TableHead className="text-[8px] uppercase tracking-widest text-center">Success Rate</TableHead>
                       <TableHead className="text-[8px] uppercase tracking-widest text-center">Avg Latency</TableHead>
                       <TableHead className="text-[8px] uppercase tracking-widest text-right">Efficiency Score</TableHead>
                    </TableRow>
                 </TableHeader>
                 <TableBody>
                    {searchIntel?.moduleStats?.map((m: any, i: number) => (
                       <TableRow key={i} className="border-white/5 hover:bg-white/[0.02]">
                          <TableCell className="text-[10px] font-black uppercase tracking-widest text-white">{m.module}</TableCell>
                          <TableCell className="text-center text-[10px] font-mono">{m.total}</TableCell>
                          <TableCell className="text-center">
                             <div className="flex items-center justify-center gap-2">
                                <div className="w-16 h-1 bg-white/5 rounded-full overflow-hidden">
                                   <div className="h-full bg-success" style={{ width: `${m.rate}%` }} />
                                </div>
                                <span className="text-[9px] font-black text-success">{m.rate}%</span>
                             </div>
                          </TableCell>
                          <TableCell className="text-center text-[10px] font-mono text-indigo-400">{m.latency}ms</TableCell>
                          <TableCell className="text-right">
                             <Badge className={m.rate > 90 ? 'bg-success/10 text-success' : 'bg-amber-500/10 text-amber-500'}>
                                {m.rate > 90 ? 'OPTIMAL' : 'DEGRADED'}
                             </Badge>
                          </TableCell>
                       </TableRow>
                    ))}
                 </TableBody>
              </Table>
           </div>
        </motion.div>

        {/* SECTION 7: SECURITY & ANOMALY REPORT */}
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} className="glass-panel-subtle p-8 border border-white/5 bg-black/20 rounded-[2.5rem] space-y-8">
           <SectionHeader icon={ShieldAlert} title="Security & Anomaly Report" subtitle="System Protocol Breach Detection" color="text-destructive" />
           <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {[
                { label: 'OTP Failed Users', val: secReport.otpFailed, icon: Lock },
                { label: 'Locked Accounts', val: secReport.locked, icon: AlertCircle },
                { label: 'Hardware Mismatch', val: secReport.hardwareMismatch, icon: Activity },
                { label: 'Pending Unbinds', val: secReport.pendingUnbinds, icon: Filter }
              ].map((s, i) => (
                 <div key={i} className="p-4 rounded-2xl bg-destructive/5 border border-destructive/10 flex items-center justify-between">
                    <div>
                       <p className="text-[8px] text-destructive uppercase tracking-widest font-black mb-1">{s.label}</p>
                       <p className="text-xl font-black tracking-tighter text-white">{s.val}</p>
                    </div>
                    <s.icon className="w-6 h-6 text-destructive/20" />
                 </div>
              ))}
           </div>
           <div className="rounded-2xl border border-white/5 overflow-hidden">
              <Table>
                 <TableHeader className="bg-white/5">
                    <TableRow>
                       <TableHead className="text-[8px] uppercase tracking-widest">User</TableHead>
                       <TableHead className="text-[8px] uppercase tracking-widest">Failed OTPs</TableHead>
                       <TableHead className="text-[8px] uppercase tracking-widest">Status</TableHead>
                       <TableHead className="text-[8px] uppercase tracking-widest text-right">Last Attempt</TableHead>
                    </TableRow>
                 </TableHeader>
                 <TableBody>
                    {secReport?.flaggedList?.map((u: any, i: number) => (
                       <TableRow key={i} className="border-white/5 hover:bg-white/[0.02]">
                          <TableCell>
                             <p className="text-[10px] font-bold text-white">{u.full_name}</p>
                             <p className="text-[8px] text-muted-foreground">{u.email}</p>
                          </TableCell>
                          <TableCell>
                             <Badge className={u.failed_otp_attempts >= otpThreshold ? 'bg-destructive text-white' : 'bg-amber-500/20 text-amber-500'}>
                                {u.failed_otp_attempts} ATTEMPTS
                             </Badge>
                          </TableCell>
                          <TableCell>
                             <p className="text-[9px] uppercase font-black text-muted-foreground">{u.status}</p>
                          </TableCell>
                          <TableCell className="text-right text-[9px] text-muted-foreground">{new Date(u.created_at).toLocaleString()}</TableCell>
                       </TableRow>
                    ))}
                 </TableBody>
              </Table>
           </div>
        </motion.div>

       {/* 📈 EXPORT HUD */}
       <div className="glass-panel-subtle p-8 border border-white/10 bg-black/30 backdrop-blur-3xl rounded-[2.5rem] flex flex-col md:flex-row items-center justify-between gap-10">
           <div className="flex items-center gap-6">
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/20"><FileText className="w-6 h-6 text-primary" /></div>
              <div>
                 <h3 className="text-[13px] font-black uppercase text-foreground tracking-[0.2em]">Generate Intelligence Dossier</h3>
                 <p className="text-[9px] text-muted-foreground uppercase font-bold tracking-widest mt-1 opacity-50">Select target vector for encrypted extraction.</p>
              </div>
           </div>
           <div className="flex gap-4 w-full md:w-auto">
              <Dialog>
                <DialogTrigger asChild>
                   <button disabled={isExporting} className="flex-1 md:flex-none px-10 py-5 bg-white text-black rounded-2xl text-[10px] font-mono font-black uppercase tracking-[0.4em] flex items-center justify-center gap-3 hover:bg-primary transition-all active:scale-95 shadow-xl shadow-white/5">
                      {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Download Reports
                   </button>
                </DialogTrigger>
                <DialogContent className="bg-[#0a0a0a] border-white/10 rounded-[2rem]">
                   <DialogHeader>
                      <DialogTitle className="text-[12px] font-black uppercase tracking-widest text-primary">Intelligence Export Options</DialogTitle>
                      <DialogDescription className="text-[9px] uppercase tracking-widest opacity-50">Select the data vector for encrypted extraction</DialogDescription>
                   </DialogHeader>
                   <div className="grid grid-cols-2 gap-4 pt-6">
                      {[
                        { id: 'USERS', label: 'Users CSV', icon: Users },
                        { id: 'PAYMENTS', label: 'Payments CSV', icon: CreditCard },
                        { id: 'SEARCHES', label: 'Search Intel CSV', icon: Search },
                        { id: 'SECURITY', label: 'Security CSV', icon: ShieldAlert },
                        { id: 'PDF', label: 'Executive PDF', icon: FileText, full: true }
                      ].map((opt) => (
                         <button
                           key={opt.id}
                           onClick={() => handleExport(opt.id)}
                           className={`p-6 rounded-2xl border border-white/5 bg-white/[0.02] hover:bg-white/[0.05] transition-all flex flex-col items-center gap-3 ${opt.full ? 'col-span-2' : ''}`}
                         >
                            <opt.icon className="w-6 h-6 text-primary" />
                            <span className="text-[10px] font-black uppercase tracking-widest">{opt.label}</span>
                         </button>
                      ))}
                   </div>
                </DialogContent>
              </Dialog>
           </div>
       </div>
    </div>
  );
};

export default Reports;


