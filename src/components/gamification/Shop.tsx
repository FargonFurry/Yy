import React, { useState } from 'react';
import { ShoppingBag, Zap, Shield, Star, Hexagon } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { auth, db } from '@/src/services/firebase';
import { doc, getDoc, updateDoc, increment } from 'firebase/firestore';
import { withHealth } from '@/src/lib/health';
import { toast } from '@/src/components/ui/StatusToasts';

export const Shop: React.FC = () => {
  const [buying, setBuying] = useState<string | null>(null);

  const items = [
    { name: "Neural Boost", price: 50, desc: "Double XP for 2 hours", icon: Zap, color: "text-orange-500", bg: "bg-orange-500/10" },
    { name: "Synaptic Shield", price: 120, desc: "One-day streak protection", icon: Shield, color: "text-blue-500", bg: "bg-blue-500/10" },
    { name: "Aura of Excellence", price: 300, desc: "Golden profile avatar glow", icon: Star, color: "text-yellow-500", bg: "bg-yellow-500/10" },
    { name: "Deep Analysis", price: 1000, desc: "Unlimited AI paper insights", icon: Hexagon, color: "text-purple-500", bg: "bg-purple-500/10" }
  ];

  const handlePurchase = async (item: any) => {
    setBuying(item.name);
    try {
      await withHealth("Shop:Purchase", async () => {
         const user = auth.currentUser;
         if (!user) throw new Error("Anonymous entities cannot acquire enhancements.");
  
         const userStatsRef = doc(db, 'users', user.uid);
         const statsSnap = await getDoc(userStatsRef);
         if (!statsSnap.exists()) throw new Error("User data not found.");
         
         const stats = statsSnap.data();
         if ((stats.study_coins || 0) < item.price) {
           throw new Error(`Insufficient StudyCoins. Requirement: ${item.price} SC. Available: ${stats.study_coins || 0} SC.`);
         }
  
         const update: any = { study_coins: increment(-item.price) };
         
         const now = new Date();
         if (item.name === "Neural Boost") {
            const boostEnd = new Date(now.getTime() + 2 * 60 * 60 * 1000); 
            update.xp_boost_until = boostEnd;
         } else if (item.name === "Synaptic Shield") {
            const shieldEnd = new Date(now.getTime() + 24 * 60 * 60 * 1000); 
            update.streak_protected_until = shieldEnd;
         } else if (item.name === "Aura of Excellence") {
            update.profile_aura = "golden";
         } else if (item.name === "Deep Analysis") {
            update.unlimited_ai = true;
         }

         await updateDoc(userStatsRef, update);
  
         // Apply effects based on item
         const updates: any = {};
         const nowInstance = new Date();

         if (item.name === "Neural Boost") {
           updates['active_boosts.neural_boost'] = {
             acquired_at: nowInstance.toISOString(),
             expires_at: new Date(nowInstance.getTime() + 2 * 60 * 60 * 1000).toISOString()
           };
         } else if (item.name === "Synaptic Shield") {
           updates['active_boosts.streak_protection'] = {
             acquired_at: nowInstance.toISOString(),
             expires_at: new Date(nowInstance.getTime() + 24 * 60 * 60 * 1000).toISOString()
           };
         } else if (item.name === "Aura of Excellence") {
           updates['cosmetics.auras.gold_glow'] = true;
         } else if (item.name === "Deep Analysis") {
           updates['entitlements.deep_analysis'] = true;
         }

         if (Object.keys(updates).length > 0) {
           await updateDoc(userStatsRef, updates);
         }

         toast.success(`${item.name} acquired. Synaptic pathways updated.`);
      }, {
        onError: (err: any) => toast.error("Bazaar Transaction Failed", err.message)
      });
    } finally {
      setBuying(null);
    }
  };

  return (
    <div className="bg-[#111116] border border-[#26262B] rounded-[40px] p-10 shadow-2xl relative overflow-hidden">
      <div className="flex items-center justify-between mb-10">
        <div>
          <h2 className="text-3xl font-light italic font-serif text-white">Bazaar</h2>
          <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em] mt-1">Acquire synaptic enhancements.</p>
        </div>
        <div className="w-12 h-12 rounded-2xl bg-[#1A1A20] border border-[#26262B] flex items-center justify-center text-[#3b82f6] shadow-inner">
           <ShoppingBag size={24} />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {items.map((item, i) => (
          <div key={i} className="bg-[#1A1A20] border border-[#26262B] rounded-3xl p-6 hover:border-[#3b82f6]/30 transition-all group relative overflow-hidden">
             <div className={cn("w-14 h-14 rounded-2xl mb-6 flex items-center justify-center border border-[#26262B] shadow-inner group-hover:scale-110 transition-transform", item.bg, item.color)}>
                <item.icon size={28} />
             </div>
             <h3 className="font-bold text-[#E0E0E6] mb-2">{item.name}</h3>
             <p className="text-xs text-[#6B7280] mb-6 leading-relaxed italic">{item.desc}</p>
             <button 
               onClick={() => handlePurchase(item)}
               disabled={buying === item.name}
               className="w-full py-3 bg-[#111116] border border-[#26262B] rounded-xl text-[10px] font-bold text-[#3b82f6] uppercase tracking-widest hover:bg-[#3b82f6] hover:text-white transition-all shadow-sm disabled:opacity-50"
             >
                {buying === item.name ? "Processing..." : `Exchange ${item.price} SC`}
             </button>
             <div className="absolute right-[-10px] top-[-10px] w-16 h-16 bg-[#3b82f6] opacity-[0.015] rounded-full blur-xl group-hover:opacity-10 transition-opacity"></div>
          </div>
        ))}
      </div>
    </div>
  );
};
