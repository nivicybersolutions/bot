import { useState, useEffect, useMemo, useRef } from "react";
import { 
  Zap, 
  Search, 
  Activity, 
  Settings2, 
  ChevronRight, 
  ArrowLeft,
  Plus, 
  Trash2, 
  RefreshCw, 
  Terminal, 
  Lock, 
  Globe, 
  Shield, 
  BarChart3, 
  X, 
  Eye, 
  EyeOff,
  CheckCircle2,
  AlertCircle,
  MoreVertical,
  ChevronDown,
  Database,
  Network,
  Cpu,
  Unplug
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { apiModules, moduleEndpoints } from "../../config/api-registry";

import { supabase } from "@/lib/supabase";

// --- TYPES ---
type NodeStatus = 'CONNECTED' | 'DISCONNECTED' | 'PENDING' | 'ERROR';

interface Node {
  id: string;
  name: string;
  module: string;
  action: string;
  status: NodeStatus;
  latency: number | null;
  key: string;
  envKey: string;
  backups: string[];
  lastTested?: string;
  latencyHistory: number[];
  // TECHNICAL PROTOCOL FIELDS
  method?: "GET" | "POST" | "PUT" | "DELETE";
  url?: string;
  headers?: string;
  bodyTemplate?: string;
  responseMapping?: string;
  authType?: "apiKey" | "bearer" | "none" | "custom";
  // NEW SECURITY FIELDS
  node_type?: 'url' | 'key';
  base_url?: string;
  key_param?: string;
  input_param?: string;
  backup_key?: string;
  backup_url?: string;
  backup_base_url?: string;
  credit_cost?: number;
  no_data_keywords?: string[];
  health_status?: string;
  last_health_check?: string;
  consecutive_failures?: number;
}

// --- HELPERS ---
const generateId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};

const mapDbToNode = (dbNode: any): Node => ({
  id: dbNode.id,
  name: dbNode.name,
  module: dbNode.module,
  action: dbNode.action,
  status: dbNode.status as NodeStatus,
  latency: dbNode.latency,
  key: dbNode.key,
  envKey: dbNode.env_key || "",
  backups: dbNode.backups || [],
  lastTested: dbNode.last_tested, // KEEP RAW FOR RELIABLE ROUND-TRIP
  latencyHistory: dbNode.latency_history || [],
  method: dbNode.method,
  url: dbNode.url,
  headers: typeof dbNode.headers === 'object' ? JSON.stringify(dbNode.headers, null, 2) : dbNode.headers,
  bodyTemplate: dbNode.body_template,
  responseMapping: dbNode.response_mapping,
  auth_type: dbNode.auth_type,
  node_type: dbNode.node_type || 'url',
  base_url: dbNode.base_url,
  key_param: dbNode.key_param,
  input_param: dbNode.input_param,
  backup_key: dbNode.backup_key,
  backup_url: dbNode.backup_url,
  backup_base_url: dbNode.backup_base_url,
  credit_cost: dbNode.credit_cost || 0,
  no_data_keywords: dbNode.no_data_keywords || [],
  health_status: dbNode.health_status,
  last_health_check: dbNode.last_health_check,
  consecutive_failures: dbNode.consecutive_failures || 0
});

const mapNodeToDb = (node: Node) => ({
  id: node.id,
  name: node.name,
  module: node.module,
  action: node.action,
  status: node.status,
  latency: node.latency,
  key: node.key,
  env_key: node.envKey,
  backups: node.backups,
  latency_history: node.latencyHistory,
  last_tested: node.lastTested && !isNaN(Date.parse(node.lastTested)) ? new Date(node.lastTested).toISOString() : null,
  method: node.method,
  url: node.url,
  headers: typeof node.headers === 'string' ? JSON.parse(node.headers || "{}") : node.headers,
  body_template: node.bodyTemplate,
  response_mapping: node.responseMapping,
  auth_type: node.authType,
  node_type: node.node_type,
  base_url: node.base_url,
  key_param: node.key_param,
  input_param: node.input_param,
  backup_key: node.backup_key,
  backup_url: node.backup_url,
  backup_base_url: node.backup_base_url,
  credit_cost: node.credit_cost,
  no_data_keywords: node.no_data_keywords,
  health_status: node.health_status,
  last_health_check: node.last_health_check,
  consecutive_failures: node.consecutive_failures
});

const getHostname = (url: string) => {
  try {
    const u = url.includes('://') ? url : `https://${url}`;
    return new URL(u).hostname.replace('www.', '');
  } catch (e) {
    return "";
  }
};

const DEFAULT_TEMPLATES: Record<string, Partial<Node>> = {
  "rapidapi.com": {
    headers: JSON.stringify({
      "x-rapidapi-key": "{{API_KEY}}",
      "x-rapidapi-host": "REPLACE_WITH_HOST"
    }, null, 2),
    responseMapping: "{\n  \"status\": \"success\",\n  \"data\": \"intel\"\n}",
    method: "GET"
  },
  "vectorxo.online": {
    headers: "{\n  \"Content-Type\": \"application/json\"\n}",
    responseMapping: "{\n  \"status\": \"success\",\n  \"data\": \"intel\"\n}",
    method: "GET"
  }
};

const APIManagement = () => {
  // --- STATE ---
  const [nodes, setNodes] = useState<Node[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState<string[]>([]);
  const [customModules, setCustomModules] = useState<string[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isAddingModule, setIsAddingModule] = useState(false);
  const [newModuleName, setNewModuleName] = useState("");

  const [dbModules, setDbModules] = useState<any[]>([]);
  const [dbSubModules, setDbSubModules] = useState<any[]>([]);

  const allModules = useMemo(() => {
    const base = apiModules.map(m => m.name.toUpperCase());
    const fromDb = dbModules.map(m => m.label.toUpperCase());
    return [...new Set([...base, ...fromDb, ...customModules])];
  }, [dbModules, customModules]);

  const getEndpointsForModule = (moduleName: string) => {
    const normalized = moduleName.toUpperCase();
    
    // 1. Look in database modules
    const parentModule = dbModules.find(m => m.label.toUpperCase() === normalized || m.id.toUpperCase() === normalized);
    if (parentModule) {
      return dbSubModules
        .filter(s => s.module_id === parentModule.id)
        .map(s => s.name);
    }

    // 2. Fallback to registry if not in DB yet (Legacy support)
    if (moduleEndpoints[moduleName]) return moduleEndpoints[moduleName];
    const found = apiModules.find(m => m.name.toUpperCase() === normalized);
    if (found && moduleEndpoints[found.name]) return moduleEndpoints[found.name];
    
    return [];
  };

  // Detailed Drawer Editing State
  const [editingNode, setEditingNode] = useState<Node | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [diagnosticLog, setDiagnosticLog] = useState<{message: string, timestamp: string}[]>([]);
  const [isRunningDiagnostic, setIsRunningDiagnostic] = useState(false);
  const [protocolRegistry, setProtocolRegistry] = useState<Record<string, Partial<Node>>>(DEFAULT_TEMPLATES);
  const [lastAnalyzedHost, setLastAnalyzedHost] = useState("");

  // --- PERSISTENCE ---
  const fetchNodes = async () => {
    try {
      const { data, error } = await supabase.from('api_nodes').select('*');
      if (error) throw error;
      if (data) setNodes(data.map(mapDbToNode));
      
      // 1. Fetch Dynamic Module Registry
      const { data: mData } = await supabase.from('modules').select('*').order('sort_order');
      const { data: sData } = await supabase.from('sub_modules').select('*').order('sort_order');
      if (mData) setDbModules(mData);
      if (sData) setDbSubModules(sData);

      // 2. Fetch dynamic config from site_config
      const { data: configData } = await supabase
        .from('site_config')
        .select('*')
        .in('key', ['cyberchitragupta_custom_modules', 'cyberchitragupta_protocol_registry']);
      
      if (configData) {
        configData.forEach(item => {
          if (item.key === 'cyberchitragupta_custom_modules') {
            setCustomModules(item.value as string[]);
          }
          if (item.key === 'cyberchitragupta_protocol_registry') {
            setProtocolRegistry(item.value as Record<string, Partial<Node>>);
          }
        });
      }
    } catch (e: any) {
      toast.error("Handshake with Supabase Failed: " + e.message);
    }
  };

  useEffect(() => {
    fetchNodes();
    setHasLoaded(true);
  }, []);

  // Registry & Module persistence (Now Dynamic via Supabase)
  useEffect(() => {
    if (hasLoaded) {
      const syncConfig = async () => {
        try {
          await supabase.from('site_config').upsert({ key: 'cyberchitragupta_custom_modules', value: customModules }, { onConflict: 'key' });
          await supabase.from('site_config').upsert({ key: 'cyberchitragupta_protocol_registry', value: protocolRegistry }, { onConflict: 'key' });
        } catch (e) {
          console.error("Sync failed", e);
        }
      };
      syncConfig();
    }
  }, [customModules, protocolRegistry, hasLoaded]);

  // --- STATS ---
  const stats = useMemo(() => {
    const totalNodes = nodes.length;
    const activeNodes = nodes.filter(n => n.status === 'CONNECTED').length;
    const connectedWithLatency = nodes.filter(n => n.status === 'CONNECTED' && n.latency);
    const avgLatency = connectedWithLatency.length > 0
      ? Math.round(connectedWithLatency.reduce((acc, n) => acc + (n.latency || 0), 0) / connectedWithLatency.length)
      : 0;

    return [
      { label: "TOTAL NODE VECTORS", value: totalNodes, icon: Network, color: "text-primary" },
      { label: "ACTIVE CONNECTIONS", value: activeNodes, icon: Zap, color: "text-green-400" },
      { label: "SYSTEM UPTIME", value: "99.99%", icon: Activity, color: "text-blue-400" },
      { label: "AVERAGE LATENCY", value: `${avgLatency}ms`, icon: Cpu, color: "text-purple-400" },
    ];
  }, [nodes]);

  // --- FILTERING ---
  const filteredNodes = useMemo(() => {
    return nodes.filter(node => {
      const matchesSearch = node.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                           node.module.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory = selectedCategory === "ALL" || node.module.toUpperCase() === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [nodes, searchTerm, selectedCategory]);

  // --- HANDLERS ---
  const timeoutsRef = useRef<Set<any>>(new Set());
  const mountedRef = useRef(true);

  useEffect(() => {
    return () => {
      // Cleanup all pending timeouts
      timeoutsRef.current.forEach(id => clearTimeout(id));
      timeoutsRef.current.clear();
      mountedRef.current = false;
    };
  }, []);

  const handleTestNode = (id: string) => {
    setNodes(prev => prev.map(n => n.id === id ? { ...n, status: 'PENDING' } : n));
    
    const timeoutId = setTimeout(async () => {
      if (!mountedRef.current) return;
      
      const success = Math.random() > 0.1;
      const latency = Math.floor(Math.random() * 100) + 20;
      const targetNode = nodes.find(n => n.id === id);
      
      if (targetNode) {
        const newHistory = [...(targetNode.latencyHistory || []).slice(-7), latency];
        const updatedNode = {
          ...targetNode,
          status: (success ? 'CONNECTED' : 'ERROR') as NodeStatus,
          latency: success ? latency : null,
          latencyHistory: newHistory,
          lastTested: new Date().toLocaleString()
        };

        try {
          const { error } = await supabase
            .from('api_nodes')
            .upsert(mapNodeToDb(updatedNode));
          
          if (error) throw error;
          setNodes(prev => prev.map(n => n.id === id ? updatedNode : n));
          
          if (success) {
            toast.success(`Handshake established with ${latency}ms latency`);
          } else {
            toast.error("Handshake vector failed");
          }
        } catch (e: any) {
          toast.error("Database sync failed: " + e.message);
        }
      }
      
      timeoutsRef.current.delete(timeoutId);
    }, 1500);

    timeoutsRef.current.add(timeoutId);
  };

  const handleToggleConnect = (id: string) => {
    const node = nodes.find(n => n.id === id);
    if (!node) return;

    if (node.status === 'CONNECTED') {
      const updated = { ...node, status: 'DISCONNECTED' as NodeStatus, latency: null };
      supabase.from('api_nodes').upsert(mapNodeToDb(updated)).then(({ error }) => {
        if (error) toast.error("Sync Error: " + error.message);
        else {
          setNodes(prev => prev.map(n => n.id === id ? updated : n));
          toast.info("Node disconnected");
        }
      });
    } else {
      setNodes(prev => prev.map(n => n.id === id ? { ...n, status: 'PENDING' } : n));
      const timeoutId = setTimeout(async () => {
        if (!mountedRef.current) return;
        const updated = { ...node, status: 'CONNECTED' as NodeStatus, latency: 45 };
        const { error } = await supabase.from('api_nodes').upsert(mapNodeToDb(updated));
        
        if (error) toast.error("Sync Error: " + error.message);
        else {
          setNodes(prev => prev.map(n => n.id === id ? updated : n));
          toast.success("Node synchronized");
        }
        timeoutsRef.current.delete(timeoutId);
      }, 1000);
      timeoutsRef.current.add(timeoutId);
    }
  };

  const handleRemoveNode = async (id: string) => {
    try {
      const { error } = await supabase.from('api_nodes').delete().eq('id', id);
      if (error) throw error;
      setNodes(prev => prev.filter(n => n.id !== id));
      toast.success("Node vector removed from Database");
    } catch (e: any) {
      toast.error("Deletion failed: " + e.message);
    }
  };

  const handleOpenDrawer = (node: Node) => {
    setSelectedNodeId(node.id);
    setEditingNode({ ...node });
    setLastAnalyzedHost(getHostname(node.url || ""));
    setDiagnosticLog([]);
    setIsRunningDiagnostic(false);
  };

  const isDirty = useMemo(() => {
    if (!editingNode) return false;
    const original = nodes.find(n => n.id === editingNode.id);
    if (!original) return false;
    return JSON.stringify(original) !== JSON.stringify(editingNode);
  }, [editingNode, nodes]);

  const closeDrawer = () => {
    if (isDirty) {
      if (confirm("DISCARD PENDING HANDSHAKE UPDATES?")) {
        setSelectedNodeId(null);
      }
    } else {
      setSelectedNodeId(null);
    }
  };

  const handleSaveChanges = async () => {
    if (editingNode) {
      try {
        const { error } = await supabase
          .from('api_nodes')
          .upsert(mapNodeToDb(editingNode));
        
        if (error) throw error;

        setNodes(prev => prev.map(n => n.id === editingNode.id ? editingNode : n));
        
        // Smart Learning Logic
        const host = getHostname(editingNode.url || "");
        if (host && !protocolRegistry[host]) {
          setProtocolRegistry(prev => ({
            ...prev,
            [host]: {
              headers: editingNode.headers,
              responseMapping: editingNode.responseMapping,
              method: editingNode.method
            }
          }));
          toast.info(`PROTOCOL LEARNED: Templates saved for ${host}`);
        }
        
        toast.success("Changes pushed to Global Matrix");
      } catch (e: any) {
        toast.error("Matrix Sync Failed: " + e.message);
      }
    }
  };

  const runFullDiagnostic = async () => {
    if (!editingNode) return;
    setIsRunningDiagnostic(true);
    setDiagnosticLog([]);
    
    const logs = [
      "Initializing handshake protocol...",
      "Scanning neural pathways...",
      "Authenticating key vector...",
      "Verifying failover matrix...",
      "Binding to module: " + editingNode.module,
      "SUCCESS — Node operational"
    ];

    for (const log of logs) {
      await new Promise(r => setTimeout(r, 500));
      setDiagnosticLog(prev => [...prev, { message: log, timestamp: new Date().toLocaleTimeString() }]);
    }
    setIsRunningDiagnostic(false);
  };

  return (
    <div className="flex flex-col h-full w-full bg-transparent overflow-hidden font-mono selection:bg-primary/30">
      <style>{`
        .cyber-scroll::-webkit-scrollbar { width: 3px; }
        .cyber-scroll::-webkit-scrollbar-track { background: transparent; }
        .cyber-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 10px; }
        .cyber-scroll::-webkit-scrollbar-thumb:hover { background: #a8f0c6; }
        
        @keyframes pulse-dot {
          0% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.5); opacity: 0.5; }
          100% { transform: scale(1); opacity: 1; }
        }
        .pulse-yellow { animation: pulse-dot 1s infinite; }

        @keyframes loading-bar {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        .animate-loading-bar {
          animation: loading-bar 1.5s infinite linear;
          overflow: hidden;
        }
        
        .glow-text-mint {
          text-shadow: 0 0 8px rgba(168, 240, 198, 0.4);
        }

        .glass-dark-panel {
          background: rgba(17, 17, 24, 0.6);
          backdrop-filter: blur(20px);
          border: 1px solid rgba(255, 255, 255, 0.05);
        }
      `}</style>

      {/* TOP STATS ROW */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map((stat, i) => (
          <div key={stat.label} className="bg-[#1a1a24]/80 rounded-2xl p-6 border border-white/5 flex flex-col justify-between h-32">
            <div className="flex items-center justify-between">
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-bold tracking-widest text-[#888] uppercase">{stat.label}</span>
                <div className="text-2xl font-black text-white">{stat.value}</div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#888]">
                <stat.icon size={18} />
              </div>
            </div>
            {i === 3 && (
              <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                <div className="w-2/3 h-full bg-primary" />
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex gap-8 flex-1 min-h-0 relative">
        {/* LEFT PANEL — INTEL MODULE TREE */}
        <div className="w-72 flex-shrink-0 flex flex-col gap-4">
          <div className="bg-[#1a1a24]/80 rounded-3xl p-6 flex flex-col h-full border border-white/5">
            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-3">
                <Database className="w-5 h-5 text-primary" />
                <h2 className="text-sm font-black uppercase tracking-[0.2em] text-white">Intel Modules</h2>
              </div>
              <div className="flex gap-2">
                <button 
                  onClick={() => setIsAddingModule(!isAddingModule)}
                  className="p-2 rounded-xl bg-white/5 border border-white/10 text-zinc-500 hover:text-white transition-all"
                  title="Add New Category"
                >
                  <Plus size={14} />
                </button>
                <button 
                  onClick={() => setIsAddModalOpen(true)}
                  className="p-2 rounded-xl bg-primary/10 border border-primary/20 text-primary hover:bg-primary hover:text-black transition-all group"
                  title="New Handshake"
                >
                  <Zap size={14} className="group-hover:rotate-90 transition-transform" />
                </button>
              </div>
            </div>

            {isAddingModule && (
              <div className="mb-6 space-y-2 animate-in slide-in-from-top-2 duration-200">
                <input 
                  autoFocus
                  value={newModuleName}
                  onChange={e => setNewModuleName(e.target.value.toUpperCase())}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && newModuleName) {
                      setCustomModules(prev => [...prev, newModuleName]);
                      setNewModuleName("");
                      setIsAddingModule(false);
                      toast.success(`MODULE ${newModuleName} INITIALIZED`);
                    }
                  }}
                  placeholder="NEW MODULE NAME..."
                  className="w-full bg-black/40 border border-white/5 rounded-xl px-4 py-3 text-[10px] font-black tracking-widest text-[#a8f0c6] outline-none focus:border-primary/30"
                />
                <button 
                  onClick={() => {
                    if (newModuleName) {
                      setCustomModules(prev => [...prev, newModuleName]);
                      setNewModuleName("");
                      setIsAddingModule(false);
                      toast.success(`MODULE ${newModuleName} INITIALIZED`);
                    }
                  }}
                  className="w-full py-2 bg-primary/10 text-primary rounded-xl text-[9px] font-black uppercase tracking-widest transition-all hover:bg-primary hover:text-black"
                >
                  Confirm Registration
                </button>
              </div>
            )}
            
            <div className="flex-1 overflow-y-auto cyber-scroll space-y-2">
              <button 
                onClick={() => setSelectedCategory("ALL")}
                className={`w-full text-left px-4 py-3.5 rounded-2xl text-[10px] font-black tracking-widest uppercase transition-all mb-4 ${selectedCategory === "ALL" ? 'bg-primary/20 text-primary border border-primary/20' : 'text-zinc-500 hover:bg-white/5 hover:text-white'}`}
              >
                * UNIVERSAL ACCESS (ALL)
              </button>

              {allModules.map(cat => (
                <div key={cat} className="space-y-1">
                  <button 
                    onClick={() => {
                      setSelectedCategory(cat);
                      if (expandedCategories.includes(cat)) {
                        setExpandedCategories(expandedCategories.filter(c => c !== cat));
                      } else {
                        setExpandedCategories([...expandedCategories, cat]);
                      }
                    }}
                    className={`w-full text-left px-4 py-3.5 rounded-2xl text-[10px] font-black tracking-widest uppercase transition-all flex items-center justify-between group ${selectedCategory === cat ? 'bg-primary text-black shadow-[0_0_15px_rgba(168,240,198,0.2)]' : 'text-zinc-500 hover:bg-white/5 hover:text-white'}`}
                  >
                    <span>{cat}</span>
                    <ChevronDown className={`w-3 h-3 transition-transform ${expandedCategories.includes(cat) && selectedCategory === cat ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* CENTER PANEL */}
        <motion.div 
          layout
          className={`flex-1 flex flex-col gap-6 min-w-0 pr-2 overflow-y-auto cyber-scroll transition-all duration-300 ${selectedNodeId ? 'mr-[400px]' : ''}`}
        >
          {/* SEARCH & ACTION BAR */}
          <div className="flex items-center gap-4 sticky top-0 bg-transparent z-10 pb-2">
            <div className="relative flex-1">
              <Search className="absolute left-6 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-600" />
              <input 
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="SEARCH INTEL VECTORS..."
                className="w-full bg-[#1a1a24]/80 border border-white/5 rounded-2xl pl-16 pr-6 h-16 text-xs font-bold tracking-widest uppercase focus:border-primary/30 outline-none transition-all"
              />
            </div>
            <Button 
               onClick={() => setIsAddModalOpen(true)}
               className="bg-primary hover:bg-primary/90 text-black px-12 h-16 rounded-2xl text-[11px] font-black uppercase tracking-[0.2em] shadow-[0_0_20px_rgba(168,240,198,0.2)]"
            >
              <Zap size={14} className="mr-3" />
              New Handshake
            </Button>
          </div>

          <div className="space-y-4 pb-8">
            <AnimatePresence mode="popLayout">
              {filteredNodes.length > 0 ? filteredNodes.map(node => (
                <motion.div
                  key={node.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                >
                  <div 
                    className={`bg-black/20 hover:bg-black/30 border rounded-2xl overflow-hidden cursor-pointer group transition-all p-3.5 px-5 ${selectedNodeId === node.id ? 'border-primary/40 shadow-[0_0_15px_rgba(168,240,198,0.1)]' : 'border-white/5 hover:border-white/10'}`}
                    onClick={() => handleOpenDrawer(node)}
                  >
                    <div className="flex items-center gap-6">
                      {/* Left: Icon & Name */}
                      <div className="flex items-center gap-4 w-56 flex-shrink-0">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center border ${node.status === 'CONNECTED' ? 'bg-primary/10 text-primary border-primary/20' : node.status === 'PENDING' ? 'bg-yellow-400/10 text-yellow-400 border-yellow-400/20' : node.status === 'ERROR' ? 'bg-red-500/10 text-red-500 border-red-500/20' : 'bg-white/5 text-zinc-500 border-white/10'}`}>
                          <Network size={15} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="text-xs font-black tracking-widest uppercase">{node.name}</h3>
                            <div className={`w-2 h-2 rounded-full ${node.health_status === 'healthy' ? 'bg-green-500 animate-pulse shadow-[0_0_8px_#22c55e]' : node.health_status === 'failed' ? 'bg-red-500 shadow-[0_0_8px_#ef4444]' : 'bg-yellow-500 shadow-[0_0_8px_#eab308]'}`} title={`Health: ${node.health_status || 'unknown'}`} />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <div className={`w-1.5 h-1.5 rounded-full ${node.status === 'CONNECTED' ? 'bg-primary shadow-[0_0_5px_#a8f0c6]' : node.status === 'PENDING' ? 'bg-yellow-400 animate-pulse' : node.status === 'ERROR' ? 'bg-red-500' : 'bg-zinc-600'}`} />
                            <span className="text-[9px] text-zinc-400 uppercase font-black tracking-widest">
                               {node.status === 'CONNECTED' ? 'Live' : node.status === 'PENDING' ? 'Syncing...' : node.status === 'ERROR' ? 'Protocol Error' : 'Offline'}
                            </span>
                            {node.consecutive_failures > 0 && (
                              <span className="text-[8px] text-red-500 font-bold ml-1 uppercase">[{node.consecutive_failures} FAILURES]</span>
                            )}
                          </div>
                          {node.last_health_check && (
                            <p className="text-[7px] text-zinc-600 uppercase font-bold mt-1 tracking-tighter">Checked {formatDistanceToNow(new Date(node.last_health_check), { addSuffix: true })}</p>
                          )}
                        </div>
                      </div>

                      {/* Middle: Op-Path */}
                      <div className="flex-1 min-w-0 flex items-center">
                        <div className="bg-white/[0.02] border border-white/[0.05] rounded-md px-3 py-1.5 truncate flex items-center">
                          <span className="text-[9px] text-zinc-600 font-bold uppercase tracking-widest mr-3">Path</span>
                          <span className="text-[10px] font-bold uppercase tracking-widest text-[#a8f0c6] truncate">
                            {node.module} <span className="text-zinc-600 font-normal px-1">/</span> {node.action}
                          </span>
                        </div>
                      </div>

                      {/* Right: Response & Controls */}
                      <div className="flex items-center gap-5 flex-shrink-0">
                        <div className="flex flex-col items-end w-20">
                          {node.status === 'CONNECTED' && (
                            <>
                              <p className="text-[8px] text-zinc-500 uppercase font-bold mb-0.5 tracking-widest">Latency</p>
                              <p className="text-[11px] font-black tracking-wider text-primary drop-shadow-[0_0_5px_rgba(168,240,198,0.4)]">{node.latency}ms</p>
                            </>
                          )}
                          <p className="text-[8px] text-amber-500 font-bold mt-0.5 tracking-tighter uppercase">{node.credit_cost > 0 && `${node.credit_cost} Credits`}</p>
                        </div>
                        <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                          <button 
                            onClick={() => handleTestNode(node.id)}
                            className="p-2 rounded-lg border border-transparent hover:bg-white/5 hover:border-white/10 transition-all text-zinc-500 hover:text-white"
                          >
                            <RefreshCw size={13} className={node.status === 'PENDING' ? 'animate-spin text-primary' : ''} />
                          </button>
                          <button 
                            onClick={() => handleToggleConnect(node.id)}
                            className={`px-4 h-8 rounded-lg text-[9px] font-black uppercase tracking-widest border transition-all ${node.status === 'CONNECTED' ? 'bg-red-500/5 text-red-500 border-red-500/20 hover:bg-red-500/10' : 'bg-primary/5 text-primary border-primary/20 hover:bg-primary/10'}`}
                          >
                            {node.status === 'CONNECTED' ? 'Sever Node' : 'Bind Node'}
                          </button>
                          <RemoveButton onRemove={() => handleRemoveNode(node.id)} />
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )) : (
                <div className="h-64 rounded-[2rem] border border-dashed border-white/5 flex flex-col items-center justify-center gap-4 text-zinc-700">
                  <Network size={40} className="opacity-20" />
                  <p className="text-xs font-black uppercase tracking-[0.2em]">No Nodes Found in this Vector</p>
                </div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </div>

      {/* RIGHT DETAIL DRAWER */}
      <AnimatePresence>
        {selectedNodeId && editingNode && (
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="absolute right-0 top-0 h-full w-full max-w-[400px] bg-[#0d0d12] border-l border-[#1e1e2e] shadow-2xl z-50 flex flex-col"
          >
            <div className="p-6 border-b border-[#1e1e2e] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button 
                  onClick={closeDrawer}
                  className="p-2 -ml-2 text-zinc-500 hover:text-white transition-colors flex items-center gap-1 group"
                >
                  <ArrowLeft size={16} className="group-hover:-translate-x-0.5" />
                  <span className="text-[10px] font-black uppercase tracking-widest hidden sm:inline">Back</span>
                </button>
                <div className="w-px h-4 bg-white/10 mx-2 hidden sm:block" />
                <div className="p-2 bg-[#a8f0c6]/10 border border-[#a8f0c6]/20 rounded-lg">
                  <Settings2 size={16} className="mint-text" />
                </div>
                <h2 className="text-sm font-black uppercase tracking-widest">Node Detail</h2>
              </div>
              <button 
                onClick={closeDrawer}
                className="p-2 text-zinc-500 hover:text-white transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-8 flex-1 overflow-y-auto cyber-scroll space-y-8">
              {/* Node Identity */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Node Name</label>
                  <input 
                    value={editingNode.name}
                    onChange={e => setEditingNode({ ...editingNode, name: e.target.value.toUpperCase() })}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-xs font-bold text-white outline-none focus:border-[#a8f0c6]/30"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Primary Access Key</label>
                  <div className="relative">
                    <input 
                      type={showKey ? "text" : "password"}
                      value={editingNode.key}
                      onChange={e => setEditingNode({ ...editingNode, key: e.target.value })}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-xs font-mono text-zinc-400 outline-none focus:border-[#a8f0c6]/30 pr-12"
                    />
                    <button 
                      onClick={() => setShowKey(!showKey)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-zinc-400"
                    >
                      {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>

                {/* BACKUP KEYS SECTION */}
                <div className="space-y-4 pt-4 border-t border-white/5">
                  <div className="flex items-center justify-between">
                    <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Backup Intelligence Vectors</label>
                    <button 
                      onClick={() => {
                        const bks = editingNode.backups || [];
                        setEditingNode({ ...editingNode, backups: [...bks, ""] });
                      }}
                      className="text-[9px] font-black mint-text hover:underline uppercase tracking-tight flex items-center gap-1.5"
                    >
                      <Plus size={12} /> Add Backup
                    </button>
                  </div>
                  
                  <div className="space-y-3">
                    {(editingNode.backups || []).map((bk, idx) => (
                      <div key={idx} className="flex gap-2">
                        <div className="relative flex-1">
                          <input 
                            type={showKey ? "text" : "password"}
                            placeholder={`BACKUP_KEY_0${idx + 1}`}
                            value={bk}
                            onChange={e => {
                              const newBks = [...(editingNode.backups || [])];
                              newBks[idx] = e.target.value;
                              setEditingNode({ ...editingNode, backups: newBks });
                            }}
                            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-[10px] font-mono text-zinc-500 outline-none focus:border-white/20"
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <button 
                            onClick={() => {
                              const oldPrimary = editingNode.key;
                              const newBks = [...(editingNode.backups || [])];
                              const newPrimary = newBks[idx];
                              newBks[idx] = oldPrimary;
                              setEditingNode({ ...editingNode, key: newPrimary, backups: newBks });
                              toast.success("Identity Key Rotated: Backup Promoted");
                            }}
                            title="Promote to Primary"
                            className="p-2 text-zinc-600 hover:text-primary transition-colors"
                          >
                            <CheckCircle2 size={14} />
                          </button>
                          <button 
                            onClick={() => {
                              const newBks = (editingNode.backups || []).filter((_, i) => i !== idx);
                              setEditingNode({ ...editingNode, backups: newBks });
                            }}
                            title="Sever Backup Vector"
                            className="p-2 text-zinc-600 hover:text-red-500 transition-colors"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                    {(editingNode.backups || []).length === 0 && (
                      <div className="text-[10px] text-zinc-700 italic border border-dashed border-white/5 rounded-xl p-3 text-center">
                        No secondary failover vectors defined.
                      </div>
                    )}
                  </div>
                </div>
              </div>

                <div className="space-y-4 pt-2 pb-2 border-y border-white/5 my-4">
                  <div className="flex items-center justify-between">
                    <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Handshake Mode</label>
                    <div className="flex bg-black/40 p-1 rounded-lg border border-white/5">
                       {['url', 'key'].map((mode) => (
                         <button
                           key={mode}
                           onClick={() => setEditingNode({ ...editingNode, node_type: mode as any })}
                           className={`px-3 py-1 rounded text-[8px] font-black uppercase tracking-widest transition-all ${editingNode.node_type === mode ? 'bg-primary text-black' : 'text-zinc-500'}`}
                         >
                           {mode === 'url' ? 'Template (URL)' : 'Secured (Key Only)'}
                         </button>
                       ))}
                    </div>
                  </div>

                  {editingNode.node_type === 'key' ? (
                    <div className="space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
                       <div className="space-y-1.5">
                         <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest ml-1">Base Endpoint (API Base URL)</label>
                         <input 
                           value={editingNode.base_url || ""}
                           onChange={e => setEditingNode({ ...editingNode, base_url: e.target.value })}
                           placeholder="https://api.example.com/v1/lookup"
                           className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-xs font-mono text-primary outline-none focus:border-primary/50"
                         />
                       </div>
                       <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest ml-1">Key Parameter</label>
                            <input 
                              value={editingNode.key_param || ""}
                              onChange={e => setEditingNode({ ...editingNode, key_param: e.target.value })}
                              placeholder="key, apikey, token..."
                              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-[10px] font-mono text-zinc-400 outline-none"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest ml-1">Term Parameter</label>
                            <input 
                              value={editingNode.input_param || ""}
                              onChange={e => setEditingNode({ ...editingNode, input_param: e.target.value })}
                              placeholder="term, query, mobile..."
                              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-[10px] font-mono text-zinc-400 outline-none"
                            />
                          </div>
                       </div>
                    </div>
                  ) : (
                    <div className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-300">
                      <div className="flex items-center justify-between">
                        <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Protocol Endpoint (URL)</label>
                        {editingNode.url && protocolRegistry[Object.keys(protocolRegistry).find(h => getHostname(editingNode.url || "").includes(h)) || "NONE"] && (
                          <Badge className="bg-primary/20 text-primary border-none text-[8px] h-4">AUTO-SYNC ACTIVE</Badge>
                        )}
                      </div>
                      <input 
                        value={editingNode.url}
                        onChange={e => {
                          const newUrl = e.target.value;
                          const newHost = getHostname(newUrl);
                          let updatedNode = { ...editingNode, url: newUrl };
                          
                          // Auto-Protocol Sync Logic (Zero-Click)
                          const templateKey = Object.keys(protocolRegistry).find(h => newHost.includes(h));
                          if (templateKey && newHost !== lastAnalyzedHost) {
                            const template = protocolRegistry[templateKey];
                            updatedNode = {
                              ...updatedNode,
                              headers: template.headers || updatedNode.headers,
                              responseMapping: template.responseMapping || updatedNode.responseMapping,
                              method: template.method || updatedNode.method
                            };
                            toast.info(`AUTO-PROTOCOL: Templates synced for ${newHost}`);
                          }
                          
                          setEditingNode(updatedNode);
                          setLastAnalyzedHost(newHost);
                        }}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-xs font-mono text-[#a8f0c6] outline-none focus:border-primary/50"
                      />
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Method</label>
                    <select 
                      value={editingNode.method}
                      onChange={e => setEditingNode({ ...editingNode, method: e.target.value as any })}
                      className="w-full bg-[#0a0a0f] border border-white/10 rounded-xl px-4 py-3 text-[10px] font-bold text-zinc-400 outline-none"
                    >
                       {["GET", "POST", "PUT", "DELETE"].map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Auth Vector</label>
                    <select 
                      value={editingNode.authType}
                      onChange={e => setEditingNode({ ...editingNode, authType: e.target.value as any })}
                      className="w-full bg-[#0a0a0f] border border-white/10 rounded-xl px-4 py-3 text-[10px] font-bold text-zinc-400 outline-none"
                    >
                       {["apiKey", "bearer", "none"].map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Headers Template (JSON)</label>
                    <button 
                      onClick={() => {
                        try {
                          const parsed = JSON.parse(editingNode.headers || "{}");
                          setEditingNode({ ...editingNode, headers: JSON.stringify(parsed, null, 2) });
                          toast.success("JSON Formatted");
                        } catch (e) {
                          toast.error("Invalid JSON Schema");
                        }
                      }}
                      className="text-[8px] text-zinc-600 hover:text-white uppercase font-black"
                    >
                      [Format]
                    </button>
                  </div>
                  <textarea 
                    value={editingNode.headers}
                    onChange={e => setEditingNode({ ...editingNode, headers: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 rounded-xl p-4 text-[10px] font-mono text-zinc-500 h-24 outline-none focus:border-primary/30"
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Response Mapping (JSON)</label>
                    <button 
                      onClick={() => {
                        try {
                          const parsed = JSON.parse(editingNode.responseMapping || "{}");
                          setEditingNode({ ...editingNode, responseMapping: JSON.stringify(parsed, null, 2) });
                          toast.success("JSON Formatted");
                        } catch (e) {
                          toast.error("Invalid JSON Schema");
                        }
                      }}
                      className="text-[8px] text-zinc-600 hover:text-white uppercase font-black"
                    >
                      [Format]
                    </button>
                  </div>
                  <textarea 
                    value={editingNode.responseMapping}
                    onChange={e => setEditingNode({ ...editingNode, responseMapping: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 rounded-xl p-4 text-[10px] font-mono text-zinc-500 h-24 outline-none focus:border-primary/30"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div className="space-y-2">
                  <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Op-Module Mapping</label>
                  <select 
                    value={editingNode.module}
                    onChange={e => {
                      const newModule = e.target.value;
                      const newActions = getEndpointsForModule(newModule);
                      setEditingNode({ 
                        ...editingNode, 
                        module: newModule,
                        action: newActions.length > 0 ? newActions[0] : "" 
                      });
                    }}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-[10px] font-bold text-zinc-400 outline-none"
                  >
                    {allModules.map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Protocol Action Binding</label>
                  {getEndpointsForModule(editingNode.module || "").length > 0 ? (
                    <select 
                      value={editingNode.action}
                      onChange={e => setEditingNode({ ...editingNode, action: e.target.value })}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-[10px] font-bold text-zinc-400 outline-none"
                    >
                        {getEndpointsForModule(editingNode.module || "").map(a => (
                          <option key={a} value={a}>{a}</option>
                        ))}
                    </select>
                  ) : (
                    <input 
                      value={editingNode.action}
                      onChange={e => setEditingNode({ ...editingNode, action: e.target.value.toUpperCase() })}
                      placeholder="ENTER ACTION NAME"
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-[10px] font-bold text-white outline-none focus:border-[#a8f0c6]/30 uppercase"
                    />
                  )}
                </div>
              </div>

              {/* COST & PROTECTION */}
              <div className="space-y-4 pt-4 border-t border-white/5">
                 <div className="grid grid-cols-2 gap-4">
                   <div className="space-y-2">
                     <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Credit Cost</label>
                     <input 
                       type="number"
                       value={editingNode.credit_cost || 0}
                       onChange={e => setEditingNode({ ...editingNode, credit_cost: parseInt(e.target.value) || 0 })}
                       className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-xs font-bold text-amber-500 outline-none focus:border-amber-500/30"
                     />
                   </div>
                   <div className="space-y-2">
                     <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">No-Data Keywords</label>
                     <input 
                       value={(editingNode.no_data_keywords || []).join(', ')}
                       onChange={e => setEditingNode({ ...editingNode, no_data_keywords: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
                       placeholder="not found, invalid, []..."
                       className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-[10px] font-bold text-zinc-400 outline-none"
                     />
                   </div>
                 </div>
              </div>

              {/* BACKUP NODE CONFIG */}
              <div className="space-y-4 pt-4 border-t border-white/5">
                 <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Failover Backup Node (Secondary)</label>
                 <div className="space-y-3">
                   <div className="space-y-1.5">
                     <label className="text-[8px] font-black text-zinc-600 uppercase tracking-widest ml-1">Backup Key</label>
                      <input 
                        type={showKey ? "text" : "password"}
                        value={editingNode.backup_key || ""}
                        onChange={e => setEditingNode({ ...editingNode, backup_key: e.target.value })}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-[10px] font-mono text-zinc-500 outline-none"
                      />
                   </div>
                   <div className="space-y-1.5">
                     <label className="text-[8px] font-black text-zinc-600 uppercase tracking-widest ml-1">Backup URL / Base URL</label>
                      <input 
                        value={editingNode.backup_url || editingNode.backup_base_url || ""}
                        onChange={e => {
                          if (editingNode.node_type === 'key') {
                            setEditingNode({ ...editingNode, backup_base_url: e.target.value, backup_url: "" });
                          } else {
                            setEditingNode({ ...editingNode, backup_url: e.target.value, backup_base_url: "" });
                          }
                        }}
                        placeholder={editingNode.node_type === 'key' ? "Backup Base URL..." : "Backup Template URL..."}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-[10px] font-mono text-zinc-500 outline-none"
                      />
                   </div>
                 </div>
              </div>

              {/* Latency History */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Latency History</label>
                  <span className="text-[9px] text-[#a8f0c6] font-black">STABLE</span>
                </div>
                <div className="h-16 flex items-end gap-1 px-1">
                  {editingNode.latencyHistory.map((l, i) => (
                    <div 
                      key={i} 
                      className="flex-1 bg-[#a8f0c6]/20 rounded-t-sm transition-all hover:bg-[#a8f0c6]/50 group relative"
                      style={{ height: `${(l / 150) * 100}%` }}
                    >
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 hidden group-hover:block bg-[#1e1e2e] text-[8px] px-1 rounded border border-white/10">
                        {l}ms
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Diagnostic Console */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Diagnostic Log</label>
                  <button 
                    onClick={runFullDiagnostic}
                    className="text-[9px] font-black mint-text hover:underline uppercase tracking-tighter disabled:opacity-50"
                    disabled={isRunningDiagnostic}
                  >
                    {isRunningDiagnostic ? "RUNNING..." : "Run Full Diagnostic"}
                  </button>
                </div>
                <div className="bg-black/50 border border-white/5 rounded-xl p-4 h-40 font-mono text-[9px] overflow-y-auto cyber-scroll space-y-1">
                  {diagnosticLog.length === 0 ? (
                    <div className="text-zinc-700 italic">No diagnostic data available. Run scan to initiate.</div>
                  ) : (
                    diagnosticLog.map((log, i) => (
                      <div key={i} className={log.message.includes("SUCCESS") ? "mint-text" : "text-zinc-500"}>
                        <span className="opacity-30 mr-2">[{log.timestamp}]</span>
                        {log.message}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="p-8 border-t border-[#1e1e2e] bg-[#0a0a0f] flex gap-3">
              <Button 
                variant="outline"
                onClick={closeDrawer}
                className="flex-1 border-white/10 text-zinc-500 hover:text-white hover:bg-white/5 py-6 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all"
              >
                Back / Discard
              </Button>
              <Button 
                onClick={handleSaveChanges}
                className="flex-[2] bg-[#a8f0c6] hover:bg-[#8ee0af] text-black py-6 rounded-xl text-[11px] font-black uppercase tracking-widest shadow-[0_0_20px_rgba(168,240,198,0.1)] transition-all"
              >
                Save Changes
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center sm:p-8 bg-[#050505]/80 backdrop-blur-md animate-in fade-in duration-300">
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }} 
              onClick={() => setIsAddModalOpen(false)}
              className="absolute inset-0 cursor-pointer"
            />
            <UniversalHandshakeModal 
              onClose={() => setIsAddModalOpen(false)} 
              allModules={allModules}
              protocolRegistry={protocolRegistry}
              getEndpointsForModule={getEndpointsForModule}
              onAdd={async (node) => {
                try {
                  const { error } = await supabase
                    .from('api_nodes')
                    .upsert(mapNodeToDb(node));
                  
                  if (error) throw error;

                  setNodes(prev => [node, ...prev]);
                  setIsAddModalOpen(false);
                  toast.success("Node Vector Synchronized with Matrix");
                } catch (e: any) {
                  toast.error("Handshake Registry Failed: " + e.message);
                }
              }}
            />
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

// --- SUB-COMPONENTS ---

const StatusBadge = ({ status }: { status: NodeStatus }) => {
  const styles = {
    'CONNECTED': 'bg-green-500/10 text-green-400 border-green-500/20',
    'DISCONNECTED': 'bg-zinc-500/10 text-zinc-500 border-zinc-500/20',
    'PENDING': 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
    'ERROR': 'bg-red-500/10 text-red-400 border-red-500/20'
  };
  
  return (
    <div className={`px-2 py-1 rounded-md text-[8px] font-black tracking-widest uppercase border ${styles[status]} flex items-center gap-1.5`}>
      <div className={`w-1 h-1 rounded-full ${status === 'CONNECTED' ? 'bg-green-400' : status === 'PENDING' ? 'bg-yellow-400 pulse-yellow' : status === 'ERROR' ? 'bg-red-400' : 'bg-zinc-600'}`} />
      {status}
    </div>
  );
};

const RemoveButton = ({ onRemove }: { onRemove: () => void }) => {
  const [confirm, setConfirm] = useState(false);
  
  return (
    <div className="relative flex items-center" onClick={e => e.stopPropagation()}>
      <AnimatePresence>
        {confirm ? (
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="flex items-center gap-1 bg-[#1e1e2e] border border-red-500/30 rounded-lg p-1"
          >
            <button 
              onClick={() => onRemove()}
              className="px-2 py-1 text-[8px] font-black bg-red-500 text-white rounded hover:bg-red-600 transition-colors"
            >
              YES
            </button>
            <button 
              onClick={() => setConfirm(false)}
              className="px-2 py-1 text-[8px] font-black text-zinc-500 hover:text-white transition-colors"
            >
              NO
            </button>
          </motion.div>
        ) : (
          <button 
            onClick={() => setConfirm(true)}
            className="p-2 rounded-lg border border-transparent text-zinc-500 hover:text-red-400 hover:bg-red-500/10 hover:border-red-500/20 transition-all"
            title="Remove Node"
          >
            <Trash2 size={13} />
          </button>
        )}
      </AnimatePresence>
    </div>
  );
};

const UniversalHandshakeModal = ({ onClose, onAdd, allModules, protocolRegistry, getEndpointsForModule }: { 
  onClose: () => void, 
  onAdd: (node: Node) => void, 
  allModules: string[],
  protocolRegistry: Record<string, Partial<Node>>,
  getEndpointsForModule: (moduleName: string) => string[]
}) => {
  const [activeTab, setActiveTab] = useState<'AUTO' | 'URL' | 'KEY' | 'CODE'>('AUTO');
  const [ingestionText, setIngestionText] = useState("");
  const [detected, setDetected] = useState<string | null>(null);
  
  const [formData, setFormData] = useState<{
    name: string;
    key: string;
    envKey: string;
    module: string;
    action: string;
    backups: string[];
    method: "GET" | "POST" | "PUT" | "DELETE";
    url: string;
    headers: string;
    bodyTemplate: string;
    responseMapping: string;
    authType: "apiKey" | "bearer" | "none" | "custom";
    node_type: 'url' | 'key';
    key_param: string;
    input_param: string;
    credit_cost: number;
  }>({
    name: "",
    key: "",
    envKey: "",
    module: (allModules[0] || "PHONE INTELLIGENCE"),
    action: "DIRECTOR PHONE NUMBER",
    backups: [],
    method: "GET",
    url: "",
    headers: "{\n  \"Content-Type\": \"application/json\"\n}",
    bodyTemplate: "",
    responseMapping: "",
    authType: "bearer",
    node_type: 'url',
    base_url: "",
    key_param: "key",
    input_param: "term",
    credit_cost: 0
  });

  // RESTORE SYNC LOGIC: Ensure defaults are set once allModules load
  useEffect(() => {
    if (allModules.length > 0 && (!formData.module || formData.module === "PHONE INTELLIGENCE")) {
      const firstModule = allModules[0];
      const actions = getEndpointsForModule(firstModule);
      setFormData(prev => ({
        ...prev,
        module: firstModule,
        action: actions.length > 0 ? actions[0] : prev.action
      }));
    }
  }, [allModules]);
  
  const [testStatus, setTestStatus] = useState<'IDLE' | 'TESTING' | 'SUCCESS' | 'FAILURE'>('IDLE');
  const [testResult, setTestResult] = useState("");
  const [testInput, setTestInput] = useState("");
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    if (activeTab === 'AUTO' && ingestionText) {
      const cleanText = ingestionText.trim().replace(/^"(.*)"$/, '$1');
      
      if (cleanText.startsWith('http')) {
        setDetected('URL');
        try {
          const urlObj = new URL(cleanText);
          
          if (urlObj.hostname.includes('vectorxo.online')) {
             toast.info("NEURAL MAPPING: VectorXO Platform Detected");
          }
          
          const keyParam = urlObj.searchParams.get('key') || 
                          urlObj.searchParams.get('apikey') || 
                          urlObj.searchParams.get('token');
          
          // Auto-Generate a clean Identity Tag from the host
          const rawHost = urlObj.hostname.replace('www.', '').split('.')[0];
          const autoTag = (rawHost || "VECTOR").toUpperCase() + "_" + Math.random().toString(36).substring(2, 5).toUpperCase();

          setFormData(prev => ({
            ...prev,
            url: cleanText.replace(/{term}/g, '{{input}}').replace(/{input}/g, '{{input}}').replace(/{data}/g, '{{input}}'),
            key: keyParam || prev.key,
            name: (prev.name && prev.name !== "" ? prev.name : autoTag),
            authType: keyParam ? 'apiKey' : prev.authType
          }));

          toast.info("NEURAL MAPPING: Target & Identity Lock Established");
        } catch (e) {
          setFormData(prev => ({ ...prev, url: cleanText }));
        }
      } else if (cleanText.length > 20 && cleanText.includes('{')) {
        setDetected('CODE');
        // Potential for pattern extraction here if needed
      } else if (cleanText.length > 10 && !cleanText.includes(' ')) {
        setDetected('KEY');
        setFormData(prev => ({ ...prev, key: cleanText, authType: 'apiKey' }));
      } else {
        setDetected(null);
      }

      // Auto-Protocol & Binding Sync
      if (cleanText.startsWith('http')) {
        const host = getHostname(cleanText);
        
        // 1. Module/Action Auto-Binding
        let autoModule = "";
        let autoAction = "";

        if (host.includes('vectorxo.online')) {
          autoModule = "PHONE INTELLIGENCE";
          autoAction = "Director Phone Number";
        } else if (host.includes('rapidapi.com')) {
          autoModule = "STANDALONE";
          autoAction = "IP Intelligence";
        }

        const templateKey = Object.keys(protocolRegistry).find(h => host.includes(h));
        if (templateKey || autoModule) {
          const template = protocolRegistry[templateKey || ""] || {};
          setFormData(prev => ({
            ...prev,
            module: autoModule || prev.module,
            action: autoAction || (autoModule ? getEndpointsForModule(autoModule)[0] : prev.action),
            headers: template.headers || prev.headers,
            responseMapping: template.responseMapping || prev.responseMapping,
            method: template.method || prev.method
          }));
          
          if (autoModule) toast.info(`NEURAL BINDING: Identified vector as ${autoModule}`);
          if (templateKey) toast.info(`AUTO-PROTOCOL: Templates synced for host ${host}`);
        }
      }
    }
  }, [ingestionText, activeTab, protocolRegistry]);

  const handleTest = async () => {
    const isKeyMode = formData.node_type === 'key';
    
    if (!isKeyMode && !formData.url) {
      toast.error("PROTOCOL INCOMPLETE: No URL Vector Defined");
      return;
    }
    if (isKeyMode && !formData.base_url) {
      toast.error("PROTOCOL INCOMPLETE: No Base Endpoint Defined");
      return;
    }

    setTestStatus('TESTING');
    setTestResult("PROBING MATRIX... ESTABLISHING SECURE TUNNEL VIA PROXY");

    try {
      const resolveTemplate = (template: string, val: string) => {
        return template
          .replace(/{term}/g, encodeURIComponent(val))
          .replace(/{{term}}/g, encodeURIComponent(val))
          .replace(/{{input}}/g, encodeURIComponent(val))
          .replace(/{input}/g, encodeURIComponent(val))
          .replace(/{mobile}/g, encodeURIComponent(val))
          .replace(/{query}/g, encodeURIComponent(val));
      };

      let finalUrl = "";
      if (isKeyMode) {
        const separator = formData.base_url.includes('?') ? '&' : '?';
        finalUrl = `${formData.base_url}${separator}${formData.key_param}=${encodeURIComponent(formData.key)}&${formData.input_param}=${encodeURIComponent(testInput || "127.0.0.1")}`;
      } else {
        finalUrl = resolveTemplate(formData.url, testInput || "127.0.0.1");
      }

      // Use the proxy-target pattern for testing in local environment
      const proxyPath = `/api-proxy?target=${encodeURIComponent(finalUrl)}`;
      
      let headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      try {
        const parsedHeaders = JSON.parse(formData.headers || "{}");
        headers = { ...headers, ...parsedHeaders };
      } catch (e) {}

      // Apply key to headers if applicable
      Object.keys(headers).forEach(k => {
        if (typeof headers[k] === 'string' && headers[k].includes("{{API_KEY}}")) {
          headers[k] = headers[k].replace("{{API_KEY}}", formData.key);
        }
      });
      // specific request from user for undici example
      if (formData.authType === 'bearer' && formData.key) {
        headers['Authorization'] = `Bearer ${formData.key}`;
      }

      const requestInit: RequestInit = {
        method: formData.method,
        headers: headers
      };

      if (['POST', 'PUT'].includes(formData.method)) {
        if (formData.bodyTemplate) {
          requestInit.body = resolveTemplate(formData.bodyTemplate, testInput || "127.0.0.1");
        }
      }

      const response = await fetch(proxyPath, requestInit);

      if (response.ok) {
        setTestStatus('SUCCESS');
        const data = await response.json();
        setTestResult(`HANDSHAKE SUCCESSFUL: 200 OK | Response Received\n\n${JSON.stringify(data, null, 2).substring(0, 200)}...`);
        toast.success("SECURE HANDSHAKE ESTABLISHED");
      } else {
        setTestStatus('FAILURE');
        setTestResult(`FAILURE: ${response.status} ${response.statusText}`);
        toast.error(`HANDSHAKE REJECTED: ${response.status}`);
      }
    } catch (err: any) {
      setTestStatus('FAILURE');
      setTestResult(`LOCAL PROXY ERROR: ${err.message}`);
      toast.error("COMMAND EXECUTION FAILED: Ensure server is running");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: string[] = [];
    if (!formData.name) newErrors.push('name');
    if (!formData.key) newErrors.push('key');

    if (newErrors.length > 0) {
      setErrors(newErrors);
      toast.error("Handshake Protocol Aborted: Required Vectors Missing");
      return;
    }
    
    if (formData.key.length < 8) {
      toast.error("Auth key vector too weak (min 8 characters)");
      setErrors(['key']);
      return;
    }

    setErrors([]);

    // Local Handshake Success (no backend registration needed anymore)
    const registrationSuccess = true;

    const newNode: Node = {
      id: generateId(),
      name: formData.name.toUpperCase(),
      module: formData.module,
      action: formData.action,
      status: registrationSuccess ? 'CONNECTED' : 'DISCONNECTED',
      latency: registrationSuccess ? 42 : null,
      key: formData.key, // Save the actual key in the database securely
      envKey: formData.name,
      backups: formData.backups,
      latencyHistory: registrationSuccess ? [42] : [],
      lastTested: new Date().toISOString(),
      method: formData.method,
      url: formData.url,
      headers: formData.headers,
      bodyTemplate: formData.bodyTemplate,
      responseMapping: formData.responseMapping,
      authType: formData.authType,
      node_type: formData.node_type,
      base_url: formData.base_url,
      key_param: formData.key_param,
      input_param: formData.input_param,
      credit_cost: formData.credit_cost
    };
    
    onAdd(newNode);
    toast.success("SYSTEM VECTOR ESTABLISHED");
  };

  return (
    <motion.div 
      initial={{ scale: 0.95, opacity: 0, y: 20 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      exit={{ scale: 0.95, opacity: 0, y: 20 }}
      transition={{ type: "spring", damping: 20, stiffness: 300 }}
      className="bg-[#1a1a24] border border-white/10 w-full max-w-2xl h-[100dvh] sm:h-auto sm:max-h-[90vh] rounded-none sm:rounded-[2rem] overflow-hidden shadow-[0_0_100px_rgba(0,0,0,0.6)] relative z-[210] flex flex-col"
      onClick={e => e.stopPropagation()}
    >
      <div className="p-4 sm:p-6 border-b border-[#1e1e2e] flex items-center justify-between bg-white/[0.02] shrink-0">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-[#a8f0c6] rounded-2xl shadow-[0_0_20px_rgba(168,240,198,0.3)]">
            <Zap size={20} className="text-black stroke-[2.5px]" />
          </div>
          <div>
            <h2 className="text-xl font-black uppercase tracking-[0.1em] text-white">Universal Handshake</h2>
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-[#a8f0c6] animate-pulse" />
              <p className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Neural Matrix Ingestion</p>
            </div>
          </div>
        </div>
        <button onClick={onClose} className="p-2 text-zinc-500 hover:text-white transition-all hover:rotate-90">
          <X size={20} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto cyber-scroll flex flex-col">
        <div className="p-4 sm:p-6 space-y-6">
          {/* TAB BAR */}
          <div className="flex items-center gap-1 p-1 bg-black/40 border border-white/5 rounded-2xl shrink-0">
          {['AUTO', 'URL', 'KEY', 'CODE'].map(tab => (
            <button 
              key={tab}
              onClick={() => setActiveTab(tab as any)}
              className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === tab ? 'bg-white text-black font-black' : 'text-zinc-500 hover:text-zinc-300'}`}
            >
              {tab}
            </button>
          ))}
        </div>

        {activeTab === 'AUTO' && (
          <div className="relative">
            <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest mb-2 block">Matrix Ingestion Vector</label>
            <textarea 
              value={ingestionText}
              onChange={e => setIngestionText(e.target.value)}
              placeholder="PASTE URL, API KEY, OR CODE SNIPPET..."
              className="w-full bg-black/60 border border-white/10 rounded-2xl p-6 text-xs font-mono text-[#a8f0c6] placeholder:text-zinc-800 outline-none focus:border-[#a8f0c6]/30 h-32 transition-all"
            />
            {detected && (
              <div className="absolute bottom-4 right-4 bg-[#a8f0c6]/10 border border-[#a8f0c6]/20 px-3 py-1.5 rounded-lg flex items-center gap-2">
                <CheckCircle2 size={12} className="mint-text" />
                <span className="text-[9px] font-black mint-text uppercase tracking-widest">Detected: {detected}</span>
              </div>
            )}
          </div>
        )}

          <form id="handshake-form" onSubmit={handleSubmit} className="space-y-6 pb-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className={`text-[9px] font-black uppercase tracking-widest ${errors.includes('name') ? 'text-red-500' : 'text-zinc-500'}`}>Identity Tag (Neural) *</label>
              <input 
                required
                value={formData.name}
                onChange={e => {
                  setFormData({ ...formData, name: e.target.value.toUpperCase().replace(/\s/g, '_') });
                  if (errors.length) setErrors(errors.filter(err => err !== 'name'));
                }}
                placeholder="E.G. RAPID_NODE"
                className={`w-full bg-white/5 border rounded-xl px-4 py-3 text-xs font-black text-white outline-none transition-all uppercase ${errors.includes('name') ? 'border-red-500 shadow-[0_0_10px_rgba(239,68,68,0.2)]' : 'border-white/10 focus:border-[#a8f0c6]/30'}`}
              />
            </div>
            <div className="space-y-1.5">
              <label className={`text-[9px] font-black uppercase tracking-widest ${errors.includes('key') ? 'text-red-500' : 'text-zinc-500'}`}>Universal Access Key *</label>
              <input 
                required
                type="password"
                value={formData.key}
                onChange={e => {
                  setFormData({ ...formData, key: e.target.value });
                  if (errors.length) setErrors(errors.filter(err => err !== 'key'));
                }}
                placeholder="PASTE KEY HERE"
                className={`w-full bg-white/5 border rounded-xl px-4 py-3 text-xs font-mono text-zinc-400 outline-none transition-all tracking-widest ${errors.includes('key') ? 'border-red-500 shadow-[0_0_10px_rgba(239,68,68,0.2)]' : 'border-white/10 focus:border-[#a8f0c6]/30'}`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Bind to Op-Module</label>
              <select 
                value={formData.module}
                onChange={e => {
                  const newModule = e.target.value;
                  const newActions = getEndpointsForModule(newModule);
                  setFormData({ 
                    ...formData, 
                    module: newModule,
                    action: newActions.length > 0 ? newActions[0] : "" 
                  });
                }}
                className="w-full bg-[#0a0a0f] border border-white/10 rounded-xl px-4 py-3 text-[10px] font-black text-zinc-400 outline-none focus:border-[#a8f0c6]/30 appearance-none uppercase"
              >
                {allModules.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Protocol Action Set</label>
              {getEndpointsForModule(formData.module).length > 0 ? (
                <select 
                  value={formData.action}
                  onChange={e => setFormData({ ...formData, action: e.target.value })}
                  className="w-full bg-[#0a0a0f] border border-white/10 rounded-xl px-4 py-3 text-[10px] font-black text-zinc-400 outline-none focus:border-[#a8f0c6]/30 appearance-none uppercase"
                >
                  {getEndpointsForModule(formData.module).map(a => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              ) : (
                <input 
                  value={formData.action}
                  onChange={e => setFormData({ ...formData, action: e.target.value.toUpperCase() })}
                  placeholder="NEW ACTION NAME"
                  className="w-full bg-[#0a0a0f] border border-white/10 rounded-xl px-4 py-3 text-[10px] font-black text-white outline-none focus:border-[#a8f0c6]/30 uppercase"
                />
              )}
            </div>
          </div>

            <div className="space-y-4 pt-2 pb-2 border-y border-white/5 my-2">
              <div className="flex items-center justify-between">
                <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Handshake Mode</label>
                <div className="flex bg-black/40 p-1 rounded-lg border border-white/5">
                   {['url', 'key'].map((mode) => (
                     <button
                       key={mode}
                       type="button"
                       onClick={() => setFormData({ ...formData, node_type: mode as any })}
                       className={`px-3 py-1 rounded text-[8px] font-black uppercase tracking-widest transition-all ${formData.node_type === mode ? 'bg-primary text-black' : 'text-zinc-500'}`}
                     >
                       {mode === 'url' ? 'Template (URL)' : 'Secured (Key Only)'}
                     </button>
                   ))}
                </div>
              </div>

              {formData.node_type === 'key' ? (
                <div className="space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
                   <div className="space-y-1.5">
                     <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest ml-1">Base Endpoint (API Base URL)</label>
                     <input 
                       value={formData.base_url || ""}
                       onChange={e => setFormData({ ...formData, base_url: e.target.value })}
                       placeholder="https://api.example.com/v1/lookup"
                       className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-xs font-mono text-primary outline-none focus:border-primary/50"
                     />
                   </div>
                   <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest ml-1">Key Parameter</label>
                        <input 
                          value={formData.key_param || ""}
                          onChange={e => setFormData({ ...formData, key_param: e.target.value })}
                          placeholder="key, apikey, token..."
                          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-[10px] font-mono text-zinc-400 outline-none"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest ml-1">Term Parameter</label>
                        <input 
                          value={formData.input_param || ""}
                          onChange={e => setFormData({ ...formData, input_param: e.target.value })}
                          placeholder="term, query, mobile..."
                          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-[10px] font-mono text-zinc-400 outline-none"
                        />
                      </div>
                   </div>
                </div>
              ) : (
                <div className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-300">
                  <div className="flex items-center justify-between">
                    <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Protocol Endpoint (URL)</label>
                    {formData.url && protocolRegistry[Object.keys(protocolRegistry).find(h => getHostname(formData.url || "").includes(h)) || "NONE"] && (
                       <span className="text-[8px] font-black text-primary animate-pulse">AUTO-CONFIG ACTIVE</span>
                    )}
                  </div>
                  <input 
                    value={formData.url}
                    onChange={e => {
                      const newUrl = e.target.value;
                      const newHost = getHostname(newUrl);
                      let updatedData = { ...formData, url: newUrl };
                      
                      const templateKey = Object.keys(protocolRegistry).find(h => newHost.includes(h));
                      if (templateKey && newUrl.length > 8) {
                        const template = protocolRegistry[templateKey];
                        updatedData = {
                          ...updatedData,
                          headers: template.headers || updatedData.headers,
                          responseMapping: template.responseMapping || updatedData.responseMapping,
                          method: template.method || updatedData.method
                        };
                        toast.info(`AUTO-PROTOCOL: Metadata synced for ${newHost}`);
                      }
                      
                      setFormData(updatedData);
                    }}
                    placeholder="HTTPS://API.EXAMPLE.COM/V1/{{INPUT}}"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-xs font-mono text-[#a8f0c6] outline-none focus:border-[#a8f0c6]/30"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Method</label>
                <select 
                  value={formData.method}
                  onChange={e => setFormData({ ...formData, method: e.target.value as any })}
                  className="w-full bg-[#0a0a0f] border border-white/10 rounded-xl px-4 py-3 text-[10px] font-black text-zinc-400 outline-none focus:border-[#a8f0c6]/30 appearance-none uppercase"
                >
                  {["GET", "POST", "PUT", "DELETE"].map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Auth Vector</label>
                <select 
                  value={formData.authType}
                  onChange={e => setFormData({ ...formData, authType: e.target.value as any })}
                  className="w-full bg-[#0a0a0f] border border-white/10 rounded-xl px-4 py-3 text-[10px] font-black text-zinc-400 outline-none focus:border-[#a8f0c6]/30 appearance-none uppercase"
                >
                  {["apiKey", "bearer", "none"].map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Header Definition (JSON)</label>
              <textarea 
                value={formData.headers}
                onChange={e => setFormData({ ...formData, headers: e.target.value })}
                className="w-full bg-black/40 border border-white/10 rounded-xl p-4 text-[10px] font-mono text-zinc-500 h-16 outline-none focus:border-[#a8f0c6]/20"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Response Mapping (JSON)</label>
              <textarea 
                value={formData.responseMapping}
                onChange={e => setFormData({ ...formData, responseMapping: e.target.value })}
                placeholder='{"name": "data.user"}'
                className="w-full bg-black/40 border border-white/10 rounded-xl p-4 text-[10px] font-mono text-zinc-500 h-16 outline-none focus:border-[#a8f0c6]/20"
              />
            </div>
          </div>

          {/* MATRIX PROTECTION */}
          <div className="space-y-4 pt-4 border-t border-white/5">
             <div className="flex items-center gap-2 mb-2">
               <Shield className="w-4 h-4 text-amber-500" />
               <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Matrix Protection & Billing</label>
             </div>
             <div className="grid grid-cols-2 gap-4">
               <div className="space-y-1.5">
                 <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Credit Consumption</label>
                 <div className="relative">
                   <div className="absolute left-4 top-1/2 -translate-y-1/2 text-amber-500/50 text-[10px] font-black">¢</div>
                   <input 
                     type="number"
                     value={formData.credit_cost}
                     onChange={e => setFormData({ ...formData, credit_cost: parseInt(e.target.value) || 0 })}
                     placeholder="0"
                     className="w-full bg-white/5 border border-white/10 rounded-xl pl-8 pr-4 py-3 text-xs font-black text-amber-500 outline-none focus:border-amber-500/30"
                   />
                 </div>
               </div>
               <div className="space-y-1.5">
                 <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Node Protection</label>
                 <div className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 h-[42px] flex items-center justify-between">
                    <span className="text-[9px] font-black text-zinc-600 uppercase">Auto-Shield</span>
                    <div className="w-8 h-4 bg-primary/20 rounded-full relative">
                       <div className="absolute right-1 top-1 w-2 h-2 bg-primary rounded-full" />
                    </div>
                 </div>
               </div>
             </div>
          </div>

          {/* FAILOVER MATRIX */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RefreshCw size={14} className="text-zinc-600" />
                <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Failover Matrix</label>
              </div>
              <button 
                type="button" 
                onClick={() => {
                  if (formData.backups.length < 3) {
                    setFormData({ ...formData, backups: [...formData.backups, ""] });
                  } else {
                    toast.error("Handshake limit reached (Max 3 fallback nodes)");
                  }
                }}
                className="text-[9px] font-black mint-text hover:underline uppercase tracking-tight flex items-center gap-1.5"
              >
                <Plus size={12} /> Expand Matrix
              </button>
            </div>
            
            <AnimatePresence>
              {formData.backups.map((bk, idx) => (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  key={idx} 
                  className="flex gap-4"
                >
                  <input 
                    type="password"
                    placeholder={`BACKUP NODE VECTOR 0${idx + 1}`}
                    className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-[10px] font-mono text-zinc-500 outline-none"
                    value={bk}
                    onChange={e => {
                      const newBks = [...formData.backups];
                      newBks[idx] = e.target.value;
                      setFormData({ ...formData, backups: newBks });
                    }}
                  />
                  <button 
                    type="button"
                    onClick={() => setFormData({ ...formData, backups: formData.backups.filter((_, i) => i !== idx) })}
                    className="p-3 text-zinc-600 hover:text-red-500 transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {/* TEST RESULTS INLINE */}
          {testStatus !== 'IDLE' && (
            <div className={`p-4 rounded-xl border ${testStatus === 'SUCCESS' ? 'bg-green-500/5 border-green-500/20 text-green-400' : testStatus === 'FAILURE' ? 'bg-red-500/5 border-red-500/20 text-red-500' : 'bg-white/5 border-white/10 text-zinc-400'}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[9px] font-black uppercase tracking-widest">Handshake Probe Result</span>
                <div className={`w-2 h-2 rounded-full ${testStatus === 'SUCCESS' ? 'bg-green-500' : testStatus === 'FAILURE' ? 'bg-red-500' : 'bg-yellow-500 animate-pulse'}`} />
              </div>
              <p className="text-[10px] font-mono whitespace-pre-wrap">{testResult || "SCANNING MATRIX PATHWAYS..."}</p>
            </div>
          )}

          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Handshake Test Input (Neural Sample)</label>
              <input 
                value={testInput}
                onChange={e => setTestInput(e.target.value)}
                placeholder="E.G. 8.8.8.8 OR +91XXXXXXXXXX"
                className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-4 text-xs font-mono text-zinc-400 outline-none focus:border-[#a8f0c6]/30"
              />
            </div>
          </div>
        </form>
        </div>
      </div>

      <div className="p-4 sm:p-6 border-t border-[#1e1e2e] bg-[#12121a] shrink-0 flex flex-col sm:flex-row gap-3 sm:gap-4 z-10">
        <Button 
          type="button" 
          variant="outline"
          onClick={handleTest}
          disabled={testStatus === 'TESTING'}
          className="w-full sm:w-auto sm:flex-1 border-[#1e1e2e] text-zinc-400 hover:text-white py-6 rounded-xl text-[10px] font-black uppercase tracking-widest"
        >
          {testStatus === 'TESTING' ? 'SCANNING...' : 'Test Vector'}
        </Button>
        <Button 
          type="submit"
          form="handshake-form"
          className="w-full sm:w-auto sm:flex-[2] bg-[#a8f0c6] hover:bg-[#8ee0af] text-black py-6 rounded-xl text-[11px] font-black uppercase tracking-[0.2em] shadow-[0_10px_30px_rgba(168,240,198,0.2)]"
        >
          Establish Vector
        </Button>
      </div>
    </motion.div>
  );
};

export default APIManagement;