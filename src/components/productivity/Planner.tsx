import React, { useState, useEffect } from 'react';
import { 
  Calendar, 
  Target, 
  Clock, 
  Plus, 
  Trash2,
  Zap
} from 'lucide-react';
import { auth, db } from '@/src/services/firebase';
import { collection, query, where, getDocs, addDoc, deleteDoc, doc, updateDoc, getDoc } from 'firebase/firestore';
import { cn } from '@/src/lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { withHealth } from '@/src/lib/health';
import { toast } from '@/src/components/ui/StatusToasts';
import { notificationService } from '@/src/services/notifications';

export const Planner: React.FC = () => {
  const [schedule, setSchedule] = useState<any>(null);
  const [goals, setGoals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [optimizing, setOptimizing] = useState(false);
  const [isAddingGoal, setIsAddingGoal] = useState(false);
  const [newGoal, setNewGoal] = useState({ target: "", type: "Study" });

  const handleAddGoal = async () => {
    if (!newGoal.target) return;
    
    await withHealth("Planner:AddGoal", async () => {
      const user = auth.currentUser;
      if (!user) throw new Error("Entity unauthorized.");

      const docRef = await addDoc(collection(db, 'goals'), {
        user_id: user.uid,
        target: newGoal.target,
        type: newGoal.type,
        progress: 0
      });

      setGoals([...goals, { id: docRef.id, user_id: user.uid, ...newGoal, progress: 0 }]);
      setIsAddingGoal(false);
      setNewGoal({ target: "", type: "Study" });
      
      await notificationService.createNotification(user.uid, {
        title: 'Objective Materialized',
        message: `New "${newGoal.type}" objective added to your temporal grid.`,
        type: 'planner'
      });
      
      toast.success("Objective materialized.");
    }, {
      onError: (err: any) => toast.error("Objective Integration Failed", err.message)
    });
  };

  const handleDeleteGoal = async (id: string) => {
    await withHealth("Planner:DeleteGoal", async () => {
      await deleteDoc(doc(db, 'goals', id));
      setGoals(goals.filter(g => g.id !== id));
      toast.success("Objective terminated.");
    });
  };

  const handleOptimize = async () => {
    setOptimizing(true);
    try {
      await withHealth("Planner:Optimize", async () => {
        const prompt = `Based on these goals: ${JSON.stringify(goals)}, optimize this weekly schedule for maximum learning retention and focus. 
          Current Schedule: ${JSON.stringify(schedule)}
          Return the optimized schedule as a JSON object where keys are days (Monday-Sunday) and values are arrays of {subject: string, start: string}.`;
        
        const { aiService } = await import('@/src/services/ai');
        const res = await aiService.call({ prompt, jsonMode: true });
        if (!res || typeof res !== 'object') throw new Error("Neural response malformed.");
        
        setSchedule(res);
        const user = auth.currentUser;
        if (user) {
          const q = query(collection(db, 'timetable'), where('user_id', '==', user.uid));
          const snap = await getDocs(q);
          if (!snap.empty) {
            await updateDoc(doc(db, 'timetable', snap.docs[0].id), { schedule: res });
          } else {
            await addDoc(collection(db, 'timetable'), { user_id: user.uid, schedule: res });
          }
        }
        
        await notificationService.createNotification(user.uid, {
          title: 'Matrix Re-alignment',
          message: 'AI has successfully optimized your temporal study matrix.',
          type: 'planner'
        });
        
        toast.success("Temporal matrix optimized.");
      }, {
        onError: (err: any) => toast.error("Optimization Failed", err.message)
      });
    } finally {
      setOptimizing(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await withHealth("Planner:FetchData", async () => {
          const user = auth.currentUser;
          if (!user || !active) return;

          const timetableQuery = query(collection(db, 'timetable'), where('user_id', '==', user.uid));
          const goalsQuery = query(collection(db, 'goals'), where('user_id', '==', user.uid));

          const [timetableSnap, goalsSnap] = await Promise.all([
            getDocs(timetableQuery),
            getDocs(goalsQuery)
          ]);

          if (active) {
            setSchedule(timetableSnap.empty ? {} : timetableSnap.docs[0].data().schedule);
            setGoals(goalsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
          }
        }, { silent: true });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  if (loading) {
    return <div className="p-8 animate-pulse grid grid-cols-1 md:grid-cols-2 gap-6">
      {[1,2,3,4].map(i => <div key={i} className="h-64 bg-[#111116] rounded-2xl border border-[#26262B]" />)}
    </div>;
  }

  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

  return (
    <div className="grid grid-cols-12 gap-8">
      <div className="col-span-12 lg:col-span-8 space-y-8">
        {/* Chronicle / Weekly Schedule */}
        <div className="bg-[#111116] border border-[#26262B] rounded-[40px] p-8 overflow-hidden relative">
          <div className="flex items-center justify-between mb-10">
            <div>
              <h2 className="text-3xl font-light italic font-serif text-white">Chronicle</h2>
              <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em] mt-1">Temporal Optimization Matrix</p>
            </div>
            <div className="flex items-center space-x-4">
              <button 
                onClick={handleOptimize}
                disabled={optimizing}
                className="px-4 py-2 bg-[#3b82f6]/10 border border-[#3b82f6]/20 rounded-full text-[10px] font-bold text-[#3b82f6] uppercase tracking-widest flex items-center space-x-2 hover:bg-[#3b82f6] hover:text-white transition-all disabled:opacity-50"
              >
                <Zap size={10} fill="currentColor" className={cn(optimizing && "animate-pulse")} />
                <span>{optimizing ? "Optimizing..." : "AI Sync"}</span>
              </button>
              <div className="px-4 py-2 bg-[#1A1A20] border border-[#26262B] rounded-full text-[10px] font-bold text-white uppercase tracking-widest flex items-center space-x-2">
                 <div className="w-1 h-1 bg-[#3b82f6] rounded-full animate-pulse shadow-sm shadow-[#3b82f6]"></div>
                 <span>Sync Active</span>
              </div>
            </div>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-4">
            {days.map(day => (
              <div key={day} className="text-center group">
                <p className="text-[10px] font-bold text-[#4B5563] uppercase tracking-widest mb-4 group-hover:text-[#3b82f6] transition-colors">{day.slice(0, 3)}</p>
                <div className="min-h-[160px] bg-[#1A1A20] border border-[#26262B] rounded-2xl p-2 space-y-2 group-hover:border-[#3b82f6]/30 transition-all cursor-crosshair shadow-inner">
                  {((schedule || {})[day] || []).map((item: any, idx: number) => (
                    <div key={idx} className="bg-[#111116] p-2.5 rounded-xl border border-[#26262B] shadow-sm text-[10px] text-left group/item hover:border-[#3b82f6]/20 transition-all transform hover:scale-[1.02]">
                      <p className="font-bold text-[#E0E0E6] truncate mb-0.5">{item.subject}</p>
                      <div className="flex items-center text-[#4B5563] font-bold uppercase tracking-tighter">
                         <Clock size={8} className="mr-1" />
                         <span>{item.start}</span>
                      </div>
                    </div>
                  ))}
                  {(!(schedule || {})[day] || (schedule || {})[day].length === 0) && (
                     <div className="h-full w-full flex items-center justify-center opacity-[0.03]">
                        <Zap size={24} className="text-blue-500" />
                     </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="absolute right-[-40px] top-[-40px] w-64 h-64 bg-[#3b82f6] opacity-[0.02] rounded-full blur-[100px]"></div>
        </div>
      </div>

      <div className="col-span-12 lg:col-span-4 space-y-8">
        {/* Active Goals Module */}
        <div className="bg-[#111116] border border-[#26262B] rounded-[40px] p-8">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em]">Active Objectives</h3>
            <div className="w-8 h-8 rounded-full bg-[#1A1A20] border border-[#26262B] flex items-center justify-center text-[#3b82f6] shadow-inner">
                <Target size={16} />
            </div>
          </div>
          
          <div className="space-y-6">
            {goals.map(goal => (
              <div key={goal.id} className="p-5 bg-[#1A1A20] rounded-[24px] border border-[#26262B] space-y-4 group hover:border-[#3b82f6]/30 transition-all relative overflow-hidden">
                <div className="flex justify-between items-start relative z-10">
                  <div>
                    <p className="font-bold text-[#E0E0E6] leading-tight group-hover:text-[#3b82f6] transition-colors italic">{goal.target}</p>
                    <p className="text-[10px] text-[#4B5563] font-bold uppercase tracking-widest mt-1">{goal.type}</p>
                  </div>
                  <button 
                    onClick={() => handleDeleteGoal(goal.id)}
                    className="text-[#4B5563] hover:text-red-500 transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                
                <div className="space-y-2 relative z-10">
                  <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest">
                    <span className="text-[#6B7280]">Progression</span>
                    <span className="text-[#3b82f6]">{goal.progress}%</span>
                  </div>
                  <div className="w-full bg-[#111116] border border-[#26262B] rounded-full h-1.5 overflow-hidden">
                    <div 
                      className="bg-[#3b82f6] h-full rounded-full transition-all duration-1000 shadow-sm shadow-[#3b82f6]" 
                      style={{ width: `${goal.progress}%` }} 
                    />
                  </div>
                </div>

                {goal.deadline && (
                  <div className="flex items-center space-x-2 text-[10px] text-[#4B5563] font-bold uppercase tracking-widest relative z-10 pt-2 border-t border-[#26262B]">
                    <Clock size={10} className="text-[#3b82f6]" />
                    <span>Cutoff: {new Date(goal.deadline).toLocaleDateString()}</span>
                  </div>
                )}
                <div className="absolute left-0 bottom-0 w-16 h-16 bg-blue-500 opacity-[0.015] rounded-full blur-xl group-hover:opacity-[0.03] transition-opacity"></div>
              </div>
            ))}
            
            {goals.length === 0 && (
              <div className="text-center py-12 border-2 border-dashed border-[#26262B] rounded-3xl">
                <p className="text-xs text-[#4B5563] italic lowercase font-mono">no_active_objectives_found</p>
              </div>
            )}
          </div>

          <button 
            onClick={() => setIsAddingGoal(true)}
            className="w-full mt-8 bg-[#1A1A20] border border-[#26262B] text-[#6B7280] py-4 rounded-2xl font-bold text-[10px] uppercase tracking-[0.2em] hover:bg-[#3b82f6] hover:text-white hover:border-[#3b82f6] transition-all flex items-center justify-center space-x-2 group"
          >
            <Plus size={14} className="group-hover:scale-125 transition-transform" />
            <span>Initialize Objective</span>
          </button>
        </div>

        {/* Add Goal Modal */}
        <AnimatePresence>
          {isAddingGoal && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#0A0A0C]/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6"
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                className="bg-[#111116] border border-[#26262B] rounded-[40px] p-10 max-w-md w-full shadow-2xl"
              >
                <div className="mb-8">
                  <h3 className="text-2xl font-light italic font-serif text-white">New Objective</h3>
                  <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest mt-1">Calibration of session goals.</p>
                </div>
                
                <div className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-[#4B5563] uppercase tracking-widest">Target Definition</label>
                    <input 
                      type="text" 
                      value={newGoal.target}
                      onChange={(e) => setNewGoal({...newGoal, target: e.target.value})}
                      placeholder="e.g. Master React Hooks"
                      className="w-full bg-[#1A1A20] border border-[#26262B] rounded-2xl px-6 py-4 text-sm focus:border-[#3b82f6] outline-none text-white transition-all"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-[#4B5563] uppercase tracking-widest">Objective Type</label>
                    <select 
                      value={newGoal.type}
                      onChange={(e) => setNewGoal({...newGoal, type: e.target.value})}
                      className="w-full bg-[#1A1A20] border border-[#26262B] rounded-2xl px-6 py-4 text-sm focus:border-[#3b82f6] outline-none text-white appearance-none"
                    >
                      <option>Study</option>
                      <option>Exam Prep</option>
                      <option>Review</option>
                      <option>Skill Acquisition</option>
                    </select>
                  </div>
                </div>

                <div className="mt-10 flex space-x-4">
                  <button 
                    onClick={() => setIsAddingGoal(false)}
                    className="flex-1 px-8 py-4 bg-[#1A1A20] text-[#6B7280] rounded-2xl font-bold text-[10px] uppercase tracking-widest hover:text-white transition-all"
                  >
                    Abort
                  </button>
                  <button 
                    onClick={handleAddGoal}
                    className="flex-1 px-8 py-4 bg-[#3b82f6] text-white rounded-2xl font-bold text-[10px] uppercase tracking-widest hover:bg-blue-600 transition-all shadow-lg shadow-blue-500/20"
                  >
                    Commit
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Focus Rating Sub-module */}
        <div className="bg-[#111116] border border-[#26262B] rounded-[32px] p-6 flex items-center justify-between group">
           <div>
              <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em] mb-1">Consistency Index</p>
              <p className="text-2xl font-light italic font-serif text-white">82.4%</p>
           </div>
           <div className="w-12 h-12 rounded-xl bg-green-500/5 border border-green-500/10 flex items-center justify-center text-green-500 group-hover:scale-110 transition-transform">
              <Zap size={20} fill="currentColor" />
           </div>
        </div>
      </div>
    </div>
  );
};
