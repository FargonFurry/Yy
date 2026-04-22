import React, { useState, useEffect } from 'react';
import { Trophy, Medal, Star } from 'lucide-react';
import { db } from '@/src/services/firebase';
import { collection, query, orderBy, limit, getDocs, doc, getDoc } from 'firebase/firestore';
import { cn } from '@/src/lib/utils';
import { withHealth } from '@/src/lib/health';

export const Leaderboard: React.FC = () => {
  const [leaders, setLeaders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await withHealth("Leaderboard:Fetch", async () => {
          const q = query(collection(db, 'users'), orderBy('total_xp', 'desc'), limit(10));
          const snap = await getDocs(q);
          const leadersData = snap.docs.map((doc) => {
             const data = doc.data();
             return { ...data, id: doc.id, profiles: data };
          });
          if (active) setLeaders(leadersData);
        }, {
          onError: (err: any) => active && setError(err.message),
          silent: true
        });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);
  if (loading) return <div className="animate-pulse h-64 bg-[#111116] rounded-3xl border border-[#26262B]" />;

  if (error) {
    return (
      <div className="bg-[#111116] border border-red-500/20 rounded-[40px] p-10 text-center space-y-4">
        <p className="text-red-500 font-bold uppercase tracking-widest text-xs">Uplink Failure</p>
        <p className="text-[#6B7280] text-sm italic">{error}</p>
        <button onClick={() => window.location.reload()} className="text-[10px] font-black text-[#3b82f6] uppercase tracking-widest hover:underline">Retry Synchronization</button>
      </div>
    );
  }

  return (
    <div className="bg-[#111116] border border-[#26262B] rounded-[40px] p-10 shadow-2xl relative overflow-hidden">
      <div className="flex items-center justify-between mb-10">
        <div>
          <h2 className="text-3xl font-light italic font-serif text-white">Universal Ranks</h2>
          <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em] mt-1">Measuring the intellectual peak.</p>
        </div>
        <div className="w-12 h-12 rounded-2xl bg-[#1A1A20] border border-[#26262B] flex items-center justify-center text-yellow-500 shadow-inner">
           <Trophy size={24} />
        </div>
      </div>

      <div className="space-y-4">
        {leaders.map((leader, idx) => (
          <div 
            key={leader.id || idx} 
            className={cn(
              "flex items-center p-5 rounded-2xl border transition-all group",
              idx === 0 ? "bg-[#3b82f6]/5 border-[#3b82f6]/30 shadow-lg shadow-blue-500/5 scale-[1.02]" : "bg-[#1A1A20] border-[#26262B] hover:border-[#3b82f6]/20"
            )}
          >
            <div className="w-10 text-center font-serif italic text-xl text-[#4B5563] group-hover:text-[#3b82f6] transition-colors">#{idx + 1}</div>
            <div className="w-12 h-12 rounded-xl bg-[#0A0A0C] border border-[#26262B] flex items-center justify-center text-[#3b82f6] font-bold text-lg mr-6 shadow-inner">
               {leader.profiles?.display_name?.[0]?.toUpperCase() || 'U'}
            </div>
            <div className="flex-1">
               <h3 className="font-bold text-[#E0E0E6] group-hover:text-white transition-colors">{leader.profiles?.display_name}</h3>
               <p className="text-[10px] text-[#4B5563] font-bold uppercase tracking-widest">Candidate ID: {leader.id.slice(0, 8)}</p>
            </div>
            <div className="text-right">
               <div className="text-xl font-mono tracking-tight text-[#E0E0E6] font-bold">{leader.total_xp} <span className="text-[10px] font-sans uppercase text-[#6B7280]">XP</span></div>
               <div className="flex items-center justify-end text-yellow-500 mt-1">
                  {idx < 3 && <Medal size={12} className="mr-1" />}
                  <span className="text-[10px] font-bold uppercase tracking-widest">{idx === 0 ? "Grandmaster" : idx === 1 ? "Scholar" : idx === 2 ? "Adept" : "Neophyte"}</span>
               </div>
            </div>
          </div>
        ))}
        {leaders.length === 0 && (
          <div className="text-center py-20 opacity-20">
            <Star size={40} className="mx-auto mb-4" />
            <p className="text-[10px] font-bold uppercase tracking-[0.3em]">No intellectual peaks detected</p>
          </div>
        )}
      </div>
      <div className="absolute right-0 bottom-0 w-64 h-64 bg-[#3b82f6] opacity-[0.015] rounded-full blur-[100px]"></div>
    </div>
  );
};
