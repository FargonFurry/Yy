import React, { useState, useEffect } from 'react';
import { 
  Users, 
  Activity, 
  Trash2,
  ShieldAlert,
  Search,
  HardDrive,
  Clock,
  AlertCircle,
  CheckCircle,
  Bug,
  LayoutDashboard
} from 'lucide-react';
import { db } from '@/src/services/firebase';
import { collection, query, orderBy, limit, getDocs, updateDoc, doc, deleteDoc, where } from 'firebase/firestore';
import { healthEngine, HealthLog } from '../../lib/health';
import { cn } from '@/src/lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from '../ui/StatusToasts';
import { withHealth } from '@/src/lib/health';

type AdminTab = 'overview' | 'users' | 'health' | 'logs';

export const AdminPanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<any[]>([]);
  const [systemLogs, setSystemLogs] = useState<any[]>([]);
  const [healthLogs, setHealthLogs] = useState<HealthLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [stats, setStats] = useState({
    activeUsers: 0,
    errorCount: 0,
    aiCalls: 0,
    socialActions: 0
  });

  const fetchData = async () => {
    setLoading(true);
    await withHealth("Admin:FetchData", async () => {
      const token = localStorage.getItem('admin_token');
      // Verify token with backend
      const response = await fetch('/api/admin/data', {
          headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!response.ok) throw new Error("Unauthorized Admin Request");

      const usersSnap = await getDocs(query(collection(db, 'users'), limit(100)));
      const logsQuery = query(collection(db, 'system_logs'), orderBy('created_at', 'desc'), limit(50));
      const logsSnap = await getDocs(logsQuery);
      const socialSnap = await getDocs(collection(db, 'activity_feed'));
      
      setUsers(usersSnap.docs.map(doc => ({ ...doc.data(), id: doc.id })));
      setSystemLogs(logsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      
      setStats({
        activeUsers: usersSnap.size,
        errorCount: healthEngine.getLogs().filter(l => l.severity === 'error').length,
        aiCalls: logsSnap.size, 
        socialActions: socialSnap.size
      });
    }, { onError: (e) => toast.error("Data fetch failed.", e.message) });
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    fetchData();
    const unsubscribe = healthEngine.subscribe(setHealthLogs);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const filteredUsers = users.filter(u => 
    u.display_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const renderOverview = () => (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          { label: "Active Nodes", val: stats.activeUsers, icon: Users, color: "text-blue-500", bg: "bg-blue-500/10" },
          { label: "Neural Flux", val: stats.aiCalls, icon: Activity, color: "text-purple-500", bg: "bg-purple-500/10" },
          { label: "Social Synapse", val: stats.socialActions, icon: Clock, color: "text-orange-500", bg: "bg-orange-500/10" },
          { label: "System Alerts", val: stats.errorCount, icon: AlertCircle, color: "text-red-500", bg: "bg-red-500/10" }
        ].map((s, i) => (
          <div key={i} className="bg-[#111116] border border-[#26262B] p-6 rounded-3xl shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className={cn("p-2 rounded-xl border border-white/5", s.bg, s.color)}>
                <s.icon size={18} />
              </div>
              <span className="text-[10px] font-black text-[#6B7280] uppercase tracking-widest">{s.label}</span>
            </div>
            <div className="text-3xl font-light italic font-serif text-white">{s.val}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <section className="bg-[#111116] rounded-[40px] border border-[#26262B] shadow-2xl overflow-hidden p-8">
          <div className="flex items-center space-x-3 mb-8">
             <Activity size={20} className="text-[#3b82f6]" />
             <h3 className="text-xl font-light italic font-serif text-white">System Integrity</h3>
          </div>
          <div className="space-y-6">
            <div className="flex items-center justify-between p-4 bg-[#0A0A0C] border border-[#26262B] rounded-2xl">
               <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-500">
                     <CheckCircle size={20} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-widest">Base Layer</h4>
                    <p className="text-[10px] text-[#6B7280] font-medium mt-1">Supabase Cluster V2.4 Connected</p>
                  </div>
               </div>
               <span className="text-[10px] font-bold text-green-500 uppercase tracking-widest">Nominal</span>
            </div>
            
            <div className="flex items-center justify-between p-4 bg-[#0A0A0C] border border-[#26262B] rounded-2xl">
               <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-[#3b82f6]">
                     <HardDrive size={20} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-widest">Cache State</h4>
                    <p className="text-[10px] text-[#6B7280] font-medium mt-1">LocalSync: {healthLogs.length} Records</p>
                  </div>
               </div>
               <span className="text-[10px] font-bold text-[#3b82f6] uppercase tracking-widest">Active</span>
            </div>
          </div>
        </section>

        <section className="bg-[#111116] rounded-[40px] border border-[#26262B] shadow-2xl overflow-hidden">
           <div className="p-8 border-b border-[#26262B] bg-[#0A0A0C]/30 flex items-center space-x-3">
              <Bug size={18} className="text-red-500" />
              <h3 className="text-xl font-light italic font-serif text-white">Critical Exceptions</h3>
           </div>
           <div className="p-6 divide-y divide-[#26262B] max-h-[300px] overflow-y-auto">
              {healthLogs.filter(l => l.severity === 'error' || l.severity === 'critical').slice(-10).reverse().map((log, idx) => (
                <div key={idx} className="py-4 space-y-2">
                  <div className="flex items-center justify-between">
                     <span className="text-[10px] font-bold text-red-500 uppercase tracking-widest">{log.source}</span>
                     <span className="text-[9px] font-mono text-[#4B5563]">{new Date(log.timestamp).toLocaleTimeString()}</span>
                  </div>
                  <p className="text-xs text-[#E0E0E6] italic">"{log.message}"</p>
                </div>
              ))}
              {healthLogs.filter(l => l.severity === 'error').length === 0 && (
                <div className="py-12 flex flex-col items-center justify-center text-[#4B5563]">
                   <CheckCircle size={32} className="mb-4 opacity-10" />
                   <p className="text-[10px] font-bold uppercase tracking-widest">No critical failures detected.</p>
                </div>
              )}
           </div>
        </section>
      </div>
    </div>
  );

  const [modUser, setModUser] = useState<any>(null);

  const handleModerate = (u: any) => {
    setModUser(u);
  };

  const handleDeleteUser = async (uid: string) => {
    if (!window.confirm("TERMINATE NEURAL NODE? This action is irreversible and will purge all associated cognitive data.")) return;
    
    await withHealth("Admin:DeleteUser", async () => {
      await deleteDoc(doc(db, 'users', uid));
      toast.success("Neural node decoupled from matrix.");
      fetchData();
    });
  };

  const promoteUser = async () => {
    if (!modUser) return;
    const newRole = modUser.role === 'admin' ? 'student' : 'admin';
    await withHealth("Admin:PromoteUser", async () => {
      await updateDoc(doc(db, 'users', modUser.id), { role: newRole });
      toast.success(`Node role re-initialized to: ${newRole}`);
      setModUser(null);
      fetchData();
    });
  };

  const renderUsers = () => (
    <section className="bg-[#111116] rounded-[40px] border border-[#26262B] shadow-2xl overflow-hidden">
      <div className="p-8 border-b border-[#26262B] bg-[#0A0A0C]/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-3 font-bold text-white text-[10px] uppercase tracking-widest">
          <Users size={16} className="text-[#3b82f6]" />
          <span>User Registry</span>
        </div>
        <div className="relative">
          <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#4B5563]" />
          <input 
            type="text" 
            placeholder="Search Identifier..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full md:w-64 bg-[#0A0A0C] border border-[#26262B] rounded-2xl py-2 pl-10 pr-4 text-xs focus:border-[#3b82f6] outline-none text-white font-medium"
          />
        </div>
      </div>
      <div className="divide-y divide-[#26262B] max-h-[600px] overflow-y-auto">
        {filteredUsers.map(u => (
          <div key={u.id} className="p-6 flex items-center justify-between hover:bg-[#1A1A20] transition-colors group">
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 rounded-2xl bg-[#1A1A20] border border-[#26262B] flex items-center justify-center text-[#3b82f6] font-bold shadow-inner group-hover:scale-105 transition-transform">
                {u.display_name?.[0].toUpperCase() || '?'}
              </div>
              <div>
                <p className="font-bold text-sm text-[#E0E0E6] group-hover:text-[#3b82f6] transition-colors">{u.display_name || 'Incognito Entity'}</p>
                <div className="flex items-center space-x-3 mt-1">
                   <p className="text-[10px] text-[#4B5563] font-bold uppercase tracking-widest">{u.email}</p>
                   <span className={cn(
                     "px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest",
                     u.role === 'admin' ? "bg-blue-500/10 text-blue-500 border border-blue-500/20" : "bg-[#26262B] text-[#6B7280]"
                   )}>
                      {u.role || 'student'}
                   </span>
                </div>
              </div>
            </div>
            <div className="flex items-center space-x-2">
               <button 
                 onClick={() => handleModerate(u)}
                 className="px-4 py-2 bg-[#1A1A20] text-[#6B7280] hover:text-[#3b82f6] border border-[#26262B] rounded-xl text-[10px] font-bold uppercase transition-all"
               >
                  Moderate
               </button>
               <button 
                 onClick={() => handleDeleteUser(u.id)}
                 className="p-3 text-[#4B5563] hover:text-red-500 transition-colors bg-[#1A1A20] rounded-xl border border-[#26262B]"
               >
                 <Trash2 size={16} />
               </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );

  const renderHealth = () => (
    <div className="grid grid-cols-12 gap-8">
      <div className="col-span-12 lg:col-span-8">
        <section className="bg-[#111116] rounded-[40px] border border-[#26262B] shadow-2xl overflow-hidden">
          <div className="p-8 border-b border-[#26262B] bg-[#0A0A0C]/30 flex items-center justify-between">
            <div className="flex items-center space-x-3 font-bold text-white text-[10px] uppercase tracking-widest">
              <ShieldAlert size={16} className="text-[#3b82f6]" />
              <span>Real-time Health Logs</span>
            </div>
            <button 
              onClick={() => healthEngine.clearLogs()}
              className="text-[10px] font-black text-[#6B7280] hover:text-red-500 uppercase tracking-widest transition-colors"
            >
              Purge Sync
            </button>
          </div>
          <div className="p-6 space-y-4 max-h-[600px] overflow-y-auto font-mono">
            {healthLogs.slice().reverse().map((log, idx) => (
              <div key={idx} className={cn(
                "p-4 rounded-2xl border transition-all shadow-inner relative overflow-hidden",
                log.severity === 'error' ? "bg-red-500/5 border-red-500/10 text-red-500" :
                log.severity === 'warning' ? "bg-orange-500/5 border-orange-500/10 text-orange-500" :
                "bg-[#0A0A0C] border-[#26262B] text-[#E0E0E6]"
              )}>
                 <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.2em]">{log.type}</span>
                    <span className="text-[9px] opacity-40">{new Date(log.timestamp).toISOString()}</span>
                 </div>
                 <p className="text-xs font-bold whitespace-pre-wrap">{log.message}</p>
                 <div className="mt-2 flex items-center justify-between border-t border-white/5 pt-2">
                    <span className="text-[8px] opacity-40 uppercase">SOURCE: {log.source}</span>
                    <span className="text-[8px] opacity-40 uppercase">PATH: {log.path}</span>
                 </div>
              </div>
            ))}
          </div>
        </section>
      </div>
      
      <div className="col-span-12 lg:col-span-4 space-y-8">
        <div className="bg-[#111116] rounded-[32px] border border-[#26262B] p-8 flex flex-col items-center text-center">
           <div className={cn(
             "w-20 h-20 rounded-[30px] flex items-center justify-center mb-6 border-4",
             healthEngine.getStatus() === 'stable' ? "bg-green-500/10 border-green-500/20 text-green-500" :
             healthEngine.getStatus() === 'warning' ? "bg-orange-500/10 border-orange-500/20 text-orange-500" :
             "bg-red-500/10 border-red-500/20 text-red-500"
           )}>
              <ShieldAlert size={32} />
           </div>
           <h4 className="text-xl font-bold text-white uppercase tracking-widest mb-2">System Confidence</h4>
           <p className="text-sm font-bold text-[#6B7280] uppercase tracking-widest italic leading-relaxed">
             {healthEngine.getStatus() === 'stable' ? "Collective synapase firing correctly. Integrity confirmed." :
              healthEngine.getStatus() === 'warning' ? "Minor neural drifts detected. Monitoring requested." :
              "Critical system misalignment. Immediate mark-up required."}
           </p>
        </div>

        <div className="bg-[#111116] rounded-[32px] border border-[#26262B] p-6">
           <h4 className="text-[10px] font-black text-[#6B7280] uppercase tracking-widest mb-6">Error Distribution</h4>
           <div className="space-y-4">
              {[
                { label: "AI Matrix", count: healthLogs.filter(l => l.source === 'AI').length, color: "bg-purple-500" },
                { label: "Social Hub", count: healthLogs.filter(l => l.source === 'Social').length, color: "bg-blue-500" },
                { label: "Core Sync", count: healthLogs.filter(l => l.source === 'System').length, color: "bg-green-500" }
              ].map((item, i) => (
                <div key={i} className="space-y-2">
                   <div className="flex justify-between text-[10px] font-bold text-[#E0E0E6] uppercase tracking-widest">
                      <span>{item.label}</span>
                      <span>{item.count}</span>
                   </div>
                   <div className="w-full bg-[#0A0A0C] h-1.5 rounded-full overflow-hidden border border-[#26262B]">
                      <div 
                        className={cn("h-full transition-all duration-1000", item.color)} 
                        style={{ width: `${Math.min(100, item.count * 10)}%` }} 
                      />
                   </div>
                </div>
              ))}
           </div>
        </div>
      </div>
    </div>
  );

  if (loading) {
    return <div className="p-8 animate-pulse space-y-8">
      <div className="grid grid-cols-4 gap-6">
        {[1,2,3,4].map(i => <div key={i} className="h-40 bg-[#111116] rounded-3xl border border-[#26262B]" />)}
      </div>
      <div className="h-96 bg-[#111116] rounded-[40px] border border-[#26262B]" />
    </div>;
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h2 className="text-3xl font-light italic font-serif text-white">Neural Oversight</h2>
          <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em] mt-1">Administrative Metacognition Terminal</p>
        </div>
        
        <div className="flex bg-[#111116] p-1 rounded-2xl border border-[#26262B] shadow-inner">
          <button onClick={() => setActiveTab('admin')} className="px-4 py-2 bg-red-900/20 text-red-500 rounded-xl text-xs font-bold">DEBUG ADMIN</button>
          {[
            { id: 'overview', label: 'Summary', icon: LayoutDashboard },
            { id: 'users', label: 'Cluster', icon: Users },
            { id: 'health', label: 'Monitor', icon: ShieldAlert },
            { id: 'logs', label: 'Archive', icon: Activity }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as AdminTab)}
              className={cn(
                "flex items-center space-x-2 px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all",
                activeTab === tab.id 
                  ? "bg-[#3b82f6] text-white shadow-lg shadow-blue-500/20" 
                  : "text-[#6B7280] hover:text-[#3b82f6]"
              )}
            >
              <tab.icon size={14} />
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
           key={activeTab}
           initial={{ opacity: 0, y: 10 }}
           animate={{ opacity: 1, y: 0 }}
           exit={{ opacity: 0, y: -10 }}
           transition={{ duration: 0.2 }}
        >
          {activeTab === 'overview' && renderOverview()}
          {activeTab === 'users' && renderUsers()}
          {activeTab === 'health' && renderHealth()}
          {activeTab === 'logs' && (
            <section className="bg-[#111116] rounded-[40px] border border-[#26262B] shadow-2xl overflow-hidden">
               <div className="p-8 border-b border-[#26262B] bg-[#0A0A0C]/30 flex items-center space-x-3 font-bold text-white text-[10px] uppercase tracking-widest">
                  <Activity size={16} className="text-orange-500" />
                  <span>Entropy Stream</span>
               </div>
               <div className="p-8 space-y-4 max-h-[600px] overflow-y-auto">
                  {systemLogs.length > 0 ? systemLogs.map((log, idx) => (
                    <div key={idx} className="text-[10px] font-mono p-4 bg-[#0A0A0C] text-[#E0E0E6] rounded-2xl border border-[#26262B] shadow-inner">
                      <span className="text-[#3b82f6] font-bold">[{new Date(log.created_at).toLocaleTimeString()}]</span> {log.message}
                    </div>
                  )) : (
                    <div className="flex flex-col items-center justify-center py-12 text-[#4B5563]">
                      <Activity size={40} className="mb-4 opacity-10" />
                      <p className="text-[10px] font-bold uppercase tracking-widest">No terminal output found</p>
                    </div>
                  )}
               </div>
            </section>
          )}
        </motion.div>
      </AnimatePresence>

      <AnimatePresence>
        {modUser && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-6"
          >
            <motion.div 
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-[#111116] border border-[#26262B] rounded-[40px] p-10 max-w-md w-full shadow-2xl"
            >
               <div className="mb-8">
                 <h3 className="text-2xl font-light italic font-serif text-white">Moderate Neural Node</h3>
                 <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest mt-2">Adjust clearance for: {modUser.display_name}</p>
               </div>

               <div className="space-y-6">
                 <div className="p-6 bg-[#0A0A0C] border border-[#26262B] rounded-2xl">
                    <p className="text-xs text-[#E0E0E6] font-bold mb-4 uppercase tracking-widest">Current Role: {modUser.role || 'student'}</p>
                    <button 
                      onClick={promoteUser}
                      className="w-full py-4 bg-[#3b82f6] text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-600 transition-all shadow-lg shadow-blue-500/20"
                    >
                      {modUser.role === 'admin' ? 'Demote to Student' : 'Promote to Admin'}
                    </button>
                 </div>
               </div>

               <div className="mt-10 flex space-x-4">
                  <button 
                    onClick={() => setModUser(null)}
                    className="flex-1 py-4 bg-[#1A1A20] text-[#6B7280] border border-[#26262B] rounded-xl text-[10px] font-black uppercase tracking-widest hover:text-white transition-all"
                  >
                    Abort
                  </button>
               </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
