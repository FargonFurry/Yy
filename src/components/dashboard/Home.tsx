import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { 
  Zap, 
  Trophy, 
  Clock, 
  ChevronRight, 
  BookOpen,
  Youtube,
  FileText,
  ExternalLink,
  MessageCircle,
  Paperclip
} from 'lucide-react';
import { studyService } from '@/src/services/study';
import { profileService } from '@/src/services/userProfile';
import { db, auth } from '@/src/services/firebase';
import { collection, query, orderBy, limit, onSnapshot, doc, getDoc, getDocs, where } from 'firebase/firestore';
import { cn } from '@/src/lib/utils';
import { withHealth } from '@/src/lib/health';
import { toast } from '@/src/components/ui/StatusToasts';

interface HomeProps {
  onStartSession: (mode?: "generate" | "upload") => void;
  onToggleAI: () => void;
  isAIOpen: boolean;
  onTabChange: (tab: string) => void;
}

export const Home: React.FC<HomeProps> = ({ onStartSession, onToggleAI, isAIOpen, onTabChange }) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState("overview");
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [studyTime, setStudyTime] = useState(0);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [feed, setFeed] = useState<any[]>([]);
  const [weakTopics, setWeakTopics] = useState<string[]>([]);
  const [retention, setRetention] = useState(0);
  const [dailyFocusHours, setDailyFocusHours] = useState(0);
  const [heatmap, setHeatmap] = useState<number[]>([]);
  const [chartData, setChartData] = useState<number[]>([]);
  const [masteries, setMasteries] = useState<any[]>([]);
  const [connections, setConnections] = useState<any[]>([]);

  useEffect(() => {
    let unsubscribeStats: any;
    let unsubscribeFeed: any;
    let unsubscribePerf: any;
    let unsubscribeFriends: any;
    let active = true;

    const init = async () => {
      const user = auth.currentUser;
      if (!user || !active) return;
      setLoading(true);

      // Stats
      unsubscribeStats = onSnapshot(doc(db, 'users', user.uid), (snap) => {
        if (active) setStats(snap.data());
      });

      // Feed & Heatmap
      const feedQuery = query(collection(db, 'activity_feed'), orderBy('created_at', 'desc'), limit(50));
      unsubscribeFeed = onSnapshot(feedQuery, (snap) => {
        if (!active) return;
        const docs = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setFeed(docs);

        // Heatmap calculation (last 49 "slots")
        const counts = new Array(49).fill(0);
        const now = new Date();
        docs.forEach((item: any) => {
           const d = new Date(item.created_at);
           const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
           if (diffDays >= 0 && diffDays < 49) {
             counts[48 - diffDays]++;
           }
        });
        setHeatmap(counts);

        // Daily focus hours
        const today = new Date().toDateString();
        const todaySeconds = docs
          .filter((item: any) => item.activity_type === 'focus_session' && new Date(item.created_at).toDateString() === today)
          .reduce((acc, curr: any) => acc + (curr.metadata?.duration_minutes || 0) * 60, 0);
        setDailyFocusHours(Number((todaySeconds / 3600).toFixed(1)));
      });

      // Performance (Retention & Mastery)
      const perfQuery = query(collection(db, 'performance'), where('user_id', '==', user.uid), orderBy('created_at', 'desc'), limit(20));
      unsubscribePerf = onSnapshot(perfQuery, (snap) => {
        if (!active) return;
        const perfs = snap.docs.map(d => d.data());
        
        // Retention (Average score)
        const totalScore = perfs.reduce((acc, curr) => acc + (curr.results?.overall_score || 0), 0);
        setRetention(perfs.length > 0 ? Math.round(totalScore / perfs.length) : 0);

        // Mastery derivation
        const topicMap: any = {};
        perfs.forEach(p => {
           const topic = p.results?.topic || 'General';
           if (!topicMap[topic]) topicMap[topic] = [];
           topicMap[topic].push(p.results?.overall_score || 0);
        });
        const m = Object.keys(topicMap).map(name => ({
           name,
           val: Math.round(topicMap[name].reduce((a:any, b:any) => a + b, 0) / topicMap[name].length)
        })).slice(0, 4);
        setMasteries(m.length > 0 ? m : [
          { name: 'Mathematics', val: 0 },
          { name: 'Physics', val: 0 },
          { name: 'History', val: 0 },
          { name: 'Literature', val: 0 }
        ]);

        // Chart Data (last 7 scores)
        setChartData(perfs.reverse().map(p => p.results?.overall_score || 0).slice(-7));

        // Weak topics
        const weak: string[] = [];
        perfs.forEach(p => {
          if (p.results?.errors) {
            p.results.errors.forEach((e: any) => {
              if (e.errorType && !weak.includes(e.errorType)) weak.push(e.errorType);
            });
          }
        });
        setWeakTopics(weak.slice(0, 3));
      });

      // Connections
      const friendsQuery = query(collection(db, 'friends'), 
        where('status', '==', 'accepted'),
        where('user_id', '==', user.uid)
      );
      unsubscribeFriends = onSnapshot(friendsQuery, (snap) => {
        if (active) setConnections(snap.docs.map(d => d.data()));
      });
      
      setLoading(false);
      return () => {
        unsubscribeStats?.();
        unsubscribeFeed?.();
        unsubscribePerf?.();
        unsubscribeFriends?.();
      };
    };

    const cleanup = init();
    return () => { active = false; cleanup.then(c => c?.()); };
  }, []);

  useEffect(() => {
    let interval: any;
    if (isFocusMode) {
      interval = setInterval(() => {
        setStudyTime(prev => prev + 1);
      }, 60000);
    } else if (studyTime > 0) {
      // Logic for persisting focus session when it stops
      const user = auth.currentUser;
      if (user) {
        (async () => {
          await studyService.addToFeed("focus_session", { duration_minutes: studyTime });
          const reward = Math.min(studyTime, 60); // Cap XP at 60 for focus sessions
          await profileService.applyXP(reward);
          toast.success(`Focus Session Archived: +${reward} XP`);
          setStudyTime(0);
        })();
      }
    }
    return () => clearInterval(interval);
  }, [isFocusMode]);

  const handleYouTubeAction = async (val: string, target: HTMLInputElement) => {
    if (!val) return;
    target.disabled = true;
    await withHealth("Home:SummarizeYT", async () => {
      try {
        if (val.includes('youtube.com') || val.includes('youtu.be')) {
          await studyService.summarizeYouTube(val);
          toast.success("Neural patterns extracted from video signal.");
        } else {
          toast.success(`Searching network for "${val}"...`);
          await studyService.summarizeYouTube(`https://www.youtube.com/results?search_query=${encodeURIComponent(val)}`);
        }
        onTabChange("study");
        target.value = "";
      } finally {
        target.disabled = false;
      }
    }, {
      onError: (err: any) => toast.error("Transmission Error", err.message)
    });
  };

  if (loading) {
    return (
      <div className="grid grid-cols-12 gap-8 animate-pulse">
        <div className="col-span-12 grid grid-cols-4 gap-6">
           {[1,2,3,4].map(i => <div key={i} className="h-24 bg-[#111116] rounded-3xl border border-[#26262B]" />)}
        </div>
        <div className="col-span-8 space-y-8">
           <div className="h-64 bg-[#111116] rounded-3xl border border-[#26262B]" />
           <div className="grid grid-cols-2 gap-8">
              <div className="h-40 bg-[#111116] rounded-3xl border border-[#26262B]" />
              <div className="h-40 bg-[#111116] rounded-3xl border border-[#26262B]" />
           </div>
        </div>
        <div className="col-span-4 space-y-8">
           <div className="h-96 bg-[#111116] rounded-3xl border border-[#26262B]" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Recovery: Global Study Tools Row */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <a 
          href="https://notebooklm.google.com/" 
          target="_blank" 
          rel="noopener noreferrer"
          className="bg-[#111116] border border-[#26262B] p-5 rounded-3xl flex items-center space-x-4 hover:border-[#3b82f6]/40 transition-all group shadow-sm"
        >
          <div className="w-12 h-12 rounded-2xl bg-orange-500/10 flex items-center justify-center text-orange-500 border border-orange-500/20 group-hover:scale-105 transition-transform">
            <BookOpen size={20} />
          </div>
          <div className="flex-1">
            <p className="text-xs font-bold text-white uppercase tracking-widest">NotebookLM</p>
            <p className="text-[10px] text-[#6B7280] font-bold uppercase mt-1 flex items-center">External Link <ExternalLink size={8} className="ml-1" /></p>
          </div>
        </a>

        <div className="bg-[#111116] border border-[#26262B] p-5 rounded-3xl flex items-center space-x-4 group shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-red-500/10 flex items-center justify-center text-red-500 border border-red-500/20">
            <Youtube size={20} />
          </div>
          <div className="flex-1 flex items-center space-x-2">
            <input 
              type="text" 
              placeholder="Topic or URL..." 
              className="flex-1 bg-transparent border-none text-xs font-bold focus:outline-none text-[#E0E0E6] placeholder-[#4B5563]"
              onKeyPress={(e: any) => e.key === 'Enter' && handleYouTubeAction(e.target.value, e.target)}
            />
          </div>
        </div>

        <div className="bg-[#111116] border border-[#26262B] p-5 rounded-3xl flex items-center space-x-4 group shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-green-500/10 flex items-center justify-center text-green-500 border border-green-500/20">
            <Paperclip size={20} className="group-hover:rotate-12 transition-transform" />
          </div>
          <div className="flex-1">
             <button 
               onClick={() => onStartSession("upload")}
               className="text-xs font-bold text-white uppercase tracking-widest hover:text-[#10b981] transition-colors"
             >
               Paperclip Upload
             </button>
             <p className="text-[10px] text-[#6B7280] font-bold uppercase mt-1">Direct Breakdown</p>
          </div>
        </div>

        <div 
          onClick={onToggleAI}
          className={cn(
            "bg-[#111116] border p-5 rounded-3xl flex items-center space-x-4 group shadow-sm cursor-pointer transition-all",
            isAIOpen ? "border-[#3b82f6] bg-[#3b82f6]/5" : "border-[#26262B] border-r"
          )}
        >
          <div className={cn(
            "w-12 h-12 rounded-2xl flex items-center justify-center border transition-all",
            isAIOpen ? "bg-[#3b82f6] text-white border-transparent" : "bg-[#3b82f6]/10 text-[#3b82f6] border-[#3b82f6]/20"
          )}>
            <MessageCircle size={20} />
          </div>
          <div className="flex-1">
            <p className="text-xs font-bold text-white uppercase tracking-widest">Neural Chat</p>
            <p className="text-[10px] text-[#6B7280] font-bold uppercase mt-1">
              {isAIOpen ? "Interface Active" : "Active context sync"}
            </p>
          </div>
        </div>
      </div>

      {/* Hub Navigation */}
      <div className="flex space-x-8 border-b border-[#26262B] pb-1">
        {['overview', 'analytics', 'activity'].map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              "pb-4 text-[10px] font-black uppercase tracking-[0.3em] transition-all relative",
              activeTab === tab ? "text-[#3b82f6]" : "text-[#6B7280] hover:text-[#E0E0E6]"
            )}
          >
            {tab}
            {activeTab === tab && (
              <motion.div layoutId="homeTab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#3b82f6]" />
            )}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'overview' && (
          <motion.div 
            key="overview"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="grid grid-cols-12 gap-8"
          >
            {/* Active Focus Session Module */}
            <div className="col-span-12 lg:col-span-8 space-y-8">
              <div className="bg-[#111116] border border-[#26262B] rounded-3xl p-8 relative overflow-hidden group">
                <div className="relative z-10">
                  <div className="text-[10px] font-bold text-[#3b82f6] uppercase tracking-[0.2em] mb-2 flex items-center space-x-2">
                    <div className="w-1.5 h-1.5 bg-[#3b82f6] rounded-full animate-pulse shadow-sm shadow-[#3b82f6]"></div>
                    <span>Active Focus Session</span>
                  </div>
                  <h2 className="text-3xl font-light italic font-serif mb-6 text-white">Neural Synchrony Required</h2>
                  
                  <div className="flex space-x-6 mb-8">
                    <div className="px-6 py-3 bg-[#1A1A20] rounded-2xl border border-[#26262B] min-w-[120px]">
                      <div className="text-[10px] text-[#6B7280] font-bold uppercase tracking-widest mb-1 text-center">Session Time</div>
                      <div className="text-2xl font-mono tracking-tighter text-white text-center">
                        {Math.floor(studyTime / 60)}:{String(studyTime % 60).padStart(2, '0')}
                      </div>
                    </div>
                    <div className="px-6 py-3 bg-[#1A1A20] rounded-2xl border border-[#26262B] min-w-[120px]">
                      <div className="text-[10px] text-[#6B7280] font-bold uppercase tracking-widest mb-1 text-center">Retention</div>
                      <div className="text-2xl font-mono tracking-tighter text-white text-center">{retention}%</div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-4">
                    <button 
                      onClick={onStartSession}
                      className="bg-[#3b82f6] text-white px-10 py-4 rounded-full font-bold text-sm uppercase tracking-widest hover:bg-blue-600 transition-all shadow-lg shadow-blue-500/20 active:scale-95"
                    >
                      Continue Study
                    </button>
                    <button 
                      onClick={() => setIsFocusMode(!isFocusMode)}
                      className={cn(
                        "px-8 py-4 rounded-full font-bold text-sm uppercase tracking-widest transition-all border border-[#26262B]",
                        isFocusMode 
                          ? "bg-red-500/10 text-red-500 border-red-500/20 hover:bg-red-500/20" 
                          : "bg-[#1A1A20] text-[#6B7280] hover:text-white hover:bg-[#1D1D23]"
                      )}
                    >
                      {isFocusMode ? "Stop Clock" : "Focus Mode"}
                    </button>
                  </div>
                </div>
                <div className="absolute right-[-40px] top-[-40px] w-64 h-64 bg-[#3b82f6] opacity-[0.03] rounded-full blur-[80px]"></div>
                <div className="absolute left-0 bottom-0 p-8 opacity-5">
                  <BookOpen size={100} />
                </div>
              </div>

              {/* Skill Grid Row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="bg-[#111116] border border-[#26262B] rounded-3xl p-6">
                  <h3 className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em] mb-6">Activity Heatmap</h3>
                  <div className="flex flex-wrap gap-1">
                    {(heatmap.length > 0 ? heatmap : Array.from({ length: 49 }).fill(0)).map((v, i) => {
                      const activity = v > 0 ? (v > 2 ? 'bg-blue-500' : 'bg-blue-400/50') : 'bg-[#1A1A20]';
                      return (
                        <div 
                          key={i} 
                          className={cn(
                            "w-4 h-4 rounded-sm border border-white/5 transition-colors",
                            activity
                          )}
                          title={`${v} activities detected.`}
                        />
                      );
                    })}
                  </div>
                </div>
                
                <div className="bg-[#111116] border border-[#26262B] rounded-3xl p-6">
                  <h3 className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em] mb-6">Productivity Goal</h3>
                  <div className="flex items-end justify-between">
                    <div>
                      <div className="text-4xl font-light italic font-serif text-white">{dailyFocusHours}<span className="text-lg text-[#6B7280] not-italic ml-1">/8h</span></div>
                      <div className="text-[10px] uppercase font-bold tracking-widest text-[#6B7280] mt-2">Focused study today</div>
                    </div>
                    <div className="w-16 h-16 flex items-center justify-center border-2 border-[#26262B] border-t-[#3b82f6] rounded-full text-[10px] font-bold text-[#3b82f6] shadow-sm">
                      {Math.min(100, Math.round((dailyFocusHours / 8) * 100))}%
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Sidebar Modules */}
            <div className="col-span-12 lg:col-span-4 space-y-8">
              {/* Progress Stats */}
              <div className="bg-[#111116] border border-[#26262B] rounded-3xl p-6">
                <h3 className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em] mb-6">System Statistics</h3>
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 rounded-xl bg-orange-500/10 flex items-center justify-center text-orange-500 border border-orange-500/20">
                        <Zap size={20} fill="currentColor" />
                      </div>
                      <div>
                        <p className="text-xl font-bold text-white leading-none">{stats?.streak || 0}</p>
                        <p className="text-[10px] font-bold text-[#6B7280] uppercase mt-1">Days Streak</p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-3 text-right">
                      <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500 border border-blue-500/20">
                        <Trophy size={20} fill="currentColor" />
                      </div>
                      <div>
                        <p className="text-xl font-bold text-white leading-none">{stats?.total_xp || 0}</p>
                        <p className="text-[10px] font-bold text-[#6B7280] uppercase mt-1">Total XP</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Weak Topics Enhancement */}
              <div className="bg-[#111116] border border-[#26262B] rounded-3xl p-6">
                <h3 className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em] mb-6">Neural Leakage (Weak Topics)</h3>
                <div className="space-y-4">
                  {weakTopics.length > 0 ? weakTopics.map((topic, i) => (
                    <div key={i} className="flex items-center justify-between p-3 bg-[#1A1A20] rounded-xl border border-[#26262B]">
                       <span className="text-xs font-bold text-white">{topic}</span>
                       <span className="text-[8px] font-black uppercase text-orange-500 bg-orange-500/10 px-2 py-0.5 rounded">Reinforce</span>
                    </div>
                  )) : (
                    <p className="text-xs text-[#6B7280] italic">No significant leakage detected. Core integrity stable.</p>
                  )}
                </div>
              </div>

              {/* Quick Actions/Activity Summary */}
              <div className="bg-[#111116] border border-[#3b82f6]/10 rounded-3xl p-6">
                <h3 className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em] mb-4">Uplink Status</h3>
                <div className="flex items-center space-x-2 text-[10px] font-bold text-[#10b981] uppercase tracking-widest">
                   <div className="w-1.5 h-1.5 bg-[#10b981] rounded-full animate-pulse" />
                   <span>All systems operational</span>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'analytics' && (
          <motion.div 
            key="analytics"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="grid grid-cols-1 md:grid-cols-2 gap-8"
          >
             <div className="bg-[#111116] border border-[#26262B] rounded-[40px] p-8">
                <h3 className="text-xl font-light italic font-serif text-white mb-6">Cognitive Growth Velocity</h3>
                <div className="h-64 flex items-end justify-between px-4">
                   {(chartData.length > 0 ? chartData : [20, 30, 25, 40, 35, 50, 45]).map((h, i) => (
                     <div key={i} className="w-8 bg-blue-500/20 border border-blue-500/30 rounded-t-lg relative group">
                        <motion.div 
                          initial={{ height: 0 }}
                          animate={{ height: `${Math.max(5, h)}%` }}
                          className="absolute bottom-0 left-0 right-0 bg-blue-600 rounded-t-lg shadow-lg shadow-blue-500/20"
                        />
                        <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[8px] font-black text-[#6B7280]">
                           Attempt {i + 1}
                        </div>
                     </div>
                   ))}
                </div>
             </div>
             <div className="bg-[#111116] border border-[#26262B] rounded-[40px] p-8">
                <h3 className="text-xl font-light italic font-serif text-white mb-6">Subject Masteries</h3>
                <div className="space-y-6">
                   {masteries.map((s, i) => (
                     <div key={i} className="space-y-2">
                        <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest text-[#6B7280]">
                          <span>{s.name}</span>
                          <span>{s.val}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-[#1A1A20] rounded-full overflow-hidden">
                           <div className="h-full bg-blue-500" style={{ width: `${s.val}%` }} />
                        </div>
                     </div>
                   ))}
                </div>
             </div>
          </motion.div>
        )}

        {activeTab === 'activity' && (
          <motion.div 
            key="activity"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="grid grid-cols-12 gap-8"
          >
            <div className="col-span-12 lg:col-span-8 bg-[#111116] border border-[#26262B] rounded-[40px] p-8">
               <h3 className="text-xl font-light italic font-serif text-white mb-8">Social Synapse Feed</h3>
               <div className="space-y-6">
                  {feed.length > 0 ? feed.map((item, idx) => (
                    <div key={idx} className="flex items-start space-x-4 p-4 border border-[#26262B] rounded-3xl bg-[#0A0A0C]">
                      <div className="w-12 h-12 rounded-2xl bg-[#1A1A20] border border-[#26262B] flex items-center justify-center text-[#3b82f6] font-bold text-xl overflow-hidden">
                         {item.profiles?.avatar_url ? (
                            <img src={item.profiles.avatar_url} className="w-full h-full object-cover" />
                         ) : item.profiles?.display_name?.[0]?.toUpperCase() || 'U'}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                           <span className="text-sm font-bold text-white">{item.profiles?.display_name}</span>
                           <span className="text-[10px] text-[#4B5563] font-bold uppercase tracking-widest">{new Date(item.created_at).toLocaleDateString()}</span>
                        </div>
                        <p className="text-xs text-[#6B7280] mt-1">{item.activity_type?.replace('_', ' ')} detected in neural grid.</p>
                      </div>
                    </div>
                  )) : (
                    <p className="text-sm text-[#6B7280] italic">Neural grid silent for now.</p>
                  )}
               </div>
            </div>
            
            <div className="col-span-12 lg:col-span-4 space-y-8">
               <div className="bg-[#111116] border border-[#3b82f6]/20 p-6 rounded-3xl">
                  <h4 className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest mb-4">Neural Connections</h4>
                  {/* Friend summary logic  */}
                  <div className="flex -space-x-2">
                     {connections.length > 0 ? connections.map((conn, i) => (
                       <div key={i} className="w-10 h-10 rounded-full border-2 border-[#111116] bg-[#3b82f6]/20 flex items-center justify-center text-[10px] font-bold text-[#3b82f6] overflow-hidden">
                          {conn.friend_id?.[0].toUpperCase()}
                       </div>
                     )) : (
                       <div className="text-[10px] text-[#4B5563] italic">No active synapses.</div>
                     )}
                  </div>
               </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
