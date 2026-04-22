import React, { useEffect, useState } from 'react';
import { 
  Bell, 
  LogOut, 
  ShieldAlert,
  Zap,
  Bug,
  Activity,
  Menu
} from 'lucide-react';
import { db } from '@/src/services/firebase';
import { doc, getDoc, collection, query, where, onSnapshot } from 'firebase/firestore';
import { healthEngine } from '../../lib/health';
import { cn } from '@/src/lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { NotificationsPanel } from './NotificationsPanel';

interface HeaderProps {
  user: any;
  onLogout: () => void;
  onTabChange: (tab: string) => void;
  onOpenMobileMenu?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ user, onLogout, onTabChange, onOpenMobileMenu }) => {
  const [userStats, setUserStats] = useState<any>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [systemStatus, setSystemStatus] = useState(healthEngine.getStatus());
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (user) {
      const unsubscribeUser = onSnapshot(doc(db, 'users', user.uid), (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setUserStats(data);
          setIsAdmin(data.role === 'admin');
        }
      });

      // Real-time unread count
      const q = query(collection(db, 'notifications'), where('user_id', '==', user.uid), where('read', '==', false));
      const unsubscribeNotifs = onSnapshot(q, (snap) => {
        setUnreadCount(snap.size);
      }, (err) => console.error("[Header:Notifs] Listen failure:", err));
      
      return () => {
        unsubscribeUser();
        unsubscribeNotifs();
      };
    }
  }, [user]);

  useEffect(() => {
    const unsubscribe = healthEngine.subscribe(() => {
      setSystemStatus(healthEngine.getStatus());
    });
    return unsubscribe;
  }, []);

  const [isBugModalOpen, setIsBugModalOpen] = useState(false);
  const [bugCategory, setBugCategory] = useState("Bug");
  const [bugMessage, setBugMessage] = useState("");
  const [bugSubmitting, setBugSubmitting] = useState(false);

  const handleSubmitBug = async () => {
    if (!bugMessage.trim()) return;
    setBugSubmitting(true);
    
    const payload = {
      category: bugCategory,
      message: bugMessage,
      timestamp: new Date().toISOString(),
      user_id: user?.uid || 'anonymous',
      app_version: 'v2.4',
      browser: navigator.userAgent
    };

    try {
      const { collection, addDoc, serverTimestamp } = await import('firebase/firestore');
      await addDoc(collection(db, 'system_logs'), {
        ...payload,
        type: 'bug_report',
        created_at: serverTimestamp(),
      });
      alert("Anomaly data transmitted. Thank you for your oversight.");
      setIsBugModalOpen(false);
      setBugMessage("");
      setBugCategory("Bug");
    } catch (e: any) {
      // Local fallback
      healthEngine.log({
        type: 'bug_report',
        severity: 'warning',
        source: 'User',
        message: `Local Bug Fallback: ${bugMessage}`,
        payload
      });
      alert("Network failed. Stored locally. Retrying upon reconnection.");
      setIsBugModalOpen(false);
      setBugMessage("");
    } finally {
      setBugSubmitting(false);
    }
  };

  return (
    <>
      <header className="h-16 border-b border-[#26262B] flex items-center justify-between px-4 md:px-8 bg-[#0F0F12] z-40 shadow-sm shadow-black/20">
      <div className="flex items-center space-x-4 md:space-x-12">
        {onOpenMobileMenu && (
          <button onClick={onOpenMobileMenu} className="md:hidden p-2 text-[#4B5563] hover:text-white transition-colors">
            <Menu size={20} />
          </button>
        )}
        <div 
          onClick={() => onTabChange('home')}
          className="text-xl font-light italic font-serif text-white cursor-pointer group hidden sm:block"
        >
          Soma <span className="not-italic font-bold text-[#3b82f6] group-hover:animate-pulse">Sana</span>
        </div>
        
        <div className="flex items-center space-x-2 px-3 py-1 bg-[#111116] border border-[#26262B] rounded-full">
           <AnimatePresence mode="wait">
             <motion.div 
               key={systemStatus}
               initial={{ scale: 0 }}
               animate={{ scale: 1 }}
               className={cn(
                 "w-1.5 h-1.5 rounded-full shadow-sm",
                 systemStatus === 'stable' ? "bg-green-500 shadow-green-500/50" :
                 systemStatus === 'warning' ? "bg-orange-500 shadow-orange-500/50" :
                 "bg-red-500 shadow-red-500/50 animate-pulse"
               )}
             />
           </AnimatePresence>
           <span className="text-[8px] font-black uppercase tracking-widest text-[#6B7280] hidden lg:inline">
             System {systemStatus}
           </span>
        </div>
      </div>

      <div className="flex items-center space-x-2 md:space-x-6">
        <button 
          onClick={() => setIsBugModalOpen(true)}
          className="p-2 text-[#4B5563] hover:text-[#3b82f6] transition-colors relative group"
        >
          <Bug size={18} />
          <span className="absolute -top-1 -right-1 w-1.5 h-1.5 bg-[#3b82f6] rounded-full scale-0 group-hover:scale-100 transition-transform" />
        </button>

        <button 
          onClick={() => onTabChange('admin')}
          className="flex items-center space-x-1 md:space-x-2 px-3 md:px-4 py-2 bg-[#1A1A20] border border-[#26262B] rounded-xl text-[10px] font-bold text-[#3b82f6] uppercase tracking-widest hover:bg-[#3b82f6] hover:text-white transition-all shadow-sm group"
        >
          <ShieldAlert size={14} className="group-hover:rotate-12 transition-transform" />
          <span className="hidden sm:inline">Terminal</span>
        </button>

        <div className="flex space-x-1 md:space-x-3 items-center text-[10px] uppercase tracking-widest font-black">
          <span className="text-[#4B5563] hidden md:inline">Streak</span>
          <div className="flex items-center space-x-1 text-[#3b82f6] italic px-2 py-1 bg-blue-500/5 border border-blue-500/10 rounded-lg">
            <Zap size={10} fill="currentColor" />
            <span>{userStats?.streak || 0}D</span>
          </div>
        </div>
        
        <div className="flex items-center space-x-2 md:space-x-4 pl-2 md:pl-6 border-l border-[#26262B]">
          <button 
            onClick={() => setIsNotifOpen(true)}
            className="relative p-2 text-[#4B5563] hover:text-white transition-colors"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute top-2 right-2 w-3.5 h-3.5 bg-[#3b82f6] text-[8px] flex items-center justify-center font-black rounded-full border border-[#0F0F12] text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          <div 
            onClick={() => onTabChange('config')}
            className={cn(
              "w-8 h-8 rounded-xl border border-[#26262B] bg-[#1D1D23] flex items-center justify-center shadow-lg cursor-pointer hover:border-[#3b82f6]/40 transition-all group relative",
              userStats?.cosmetics?.auras?.gold_glow && "shadow-[0_0_15px_rgba(234,179,8,0.3)] border-yellow-500/50"
            )}
          >
            {userStats?.avatar_url ? (
               <img src={userStats.avatar_url} className="w-full h-full object-cover rounded-xl" referrerPolicy="no-referrer" />
            ) : (
               <span className="text-[10px] font-bold text-[#6B7280] group-hover:text-white">
                 {user?.email?.[0].toUpperCase()}
               </span>
            )}
            {userStats?.cosmetics?.auras?.gold_glow && (
              <div className="absolute inset-x-0 -bottom-1 flex justify-center">
                <div className="w-1 h-1 bg-yellow-500 rounded-full animate-ping" />
              </div>
            )}
          </div>
          
          <button
            onClick={onLogout}
            className="p-2 text-[#4B5563] hover:text-red-500 transition-colors"
            title="Logout"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </header>
    
    <AnimatePresence>
        {isBugModalOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#0A0A0C]/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-[#111116] border border-[#26262B] rounded-[40px] p-10 max-w-lg w-full shadow-2xl"
            >
              <div className="mb-8">
                <h3 className="text-2xl font-light italic font-serif text-white flex items-center"><Bug className="mr-3 text-[#3b82f6]" /> System Anomaly</h3>
                <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest mt-1">Report unexpected structural shifts.</p>
              </div>
              
              <div className="space-y-6">
                 <div>
                    <label className="block text-[10px] font-bold text-[#6B7280] uppercase tracking-widest mb-2">Category Vector</label>
                    <select 
                       value={bugCategory}
                       onChange={(e) => setBugCategory(e.target.value)}
                       className="w-full bg-[#1A1A20] border border-[#26262B] rounded-2xl p-4 text-sm focus:border-[#3b82f6] outline-none text-white appearance-none cursor-pointer"
                    >
                       <option value="Bug">Logical Bug</option>
                       <option value="UI">Visual/UI Failure</option>
                       <option value="Performance">Performance Decay</option>
                       <option value="AI">AI Neural Error</option>
                       <option value="Social">Social Matrix Desync</option>
                       <option value="Other">Uncategorized Anomaly</option>
                    </select>
                 </div>
                 
                 <div>
                    <label className="block text-[10px] font-bold text-[#6B7280] uppercase tracking-widest mb-2">Diagnostics Log</label>
                    <textarea 
                       value={bugMessage}
                       onChange={(e) => setBugMessage(e.target.value)}
                       placeholder="Detail the anomaly sequence..."
                       className="w-full bg-[#1A1A20] border border-[#26262B] rounded-2xl p-4 text-sm focus:border-[#3b82f6] outline-none text-white h-32 italic"
                    />
                 </div>
              </div>

              <div className="mt-8 flex space-x-4">
                <button 
                  onClick={() => setIsBugModalOpen(false)}
                  className="flex-1 px-8 py-4 bg-[#1A1A20] text-[#6B7280] rounded-2xl font-bold text-[10px] uppercase tracking-widest hover:text-white transition-all"
                >
                  Abort
                </button>
                <button 
                  onClick={handleSubmitBug}
                  disabled={bugSubmitting || !bugMessage.trim()}
                  className="flex-1 px-8 py-4 bg-[#3b82f6] text-white rounded-2xl font-bold text-[10px] uppercase tracking-widest hover:bg-blue-600 transition-all shadow-lg shadow-blue-500/20 disabled:opacity-50"
                >
                  {bugSubmitting ? 'Transmitting...' : 'Transmit Report'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      
      <NotificationsPanel 
        isOpen={isNotifOpen} 
        onClose={() => setIsNotifOpen(false)} 
      />
    </>
  );
};
