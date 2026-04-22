import React from 'react';
import { motion } from 'motion/react';
import { 
  Sparkles, 
  Brain, 
  Zap, 
  Shield, 
  Users, 
  BookOpen,
  ChevronRight,
  Target
} from 'lucide-react';
import { cn } from '@/src/lib/utils';

interface SplashProps {
  onEnter: () => void;
}

export const Splash: React.FC<SplashProps> = ({ onEnter }) => {
  return (
    <div className="min-h-screen bg-[#0A0A0C] text-[#E0E0E6] font-sans selection:bg-[#3b82f6]/30 overflow-x-hidden">
      {/* Hero Section */}
      <div className="relative h-screen flex flex-col items-center justify-center p-6 overflow-hidden">
        {/* Animated Background Gradients */}
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
          <motion.div 
            animate={{ 
              scale: [1, 1.2, 1],
              opacity: [0.03, 0.05, 0.03],
              x: [0, 50, 0]
            }}
            transition={{ duration: 10, repeat: Infinity }}
            className="absolute top-[-10%] right-[-10%] w-[800px] h-[800px] bg-[#3b82f6] rounded-full blur-[120px]"
          />
          <motion.div 
            animate={{ 
              scale: [1.2, 1, 1.2],
              opacity: [0.02, 0.04, 0.02],
              x: [0, -50, 0]
            }}
            transition={{ duration: 12, repeat: Infinity }}
            className="absolute bottom-[-10%] left-[-10%] w-[600px] h-[600px] bg-[#10b981] rounded-full blur-[100px]"
          />
          <div className="absolute inset-0 bg-[radial-gradient(#ffffff05_1px,transparent_1px)] [background-size:32px_32px]"></div>
        </div>

        <div className="max-w-4xl w-full text-center relative z-10">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center space-x-2 px-4 py-2 bg-[#111116] border border-[#26262B] rounded-full mb-10 shadow-xl"
          >
            <div className="w-2 h-2 bg-[#10b981] rounded-full animate-pulse"></div>
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[#E0E0E6]">System Version 2.4.1 Active</span>
          </motion.div>

          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-6xl md:text-8xl font-black italic font-serif tracking-tighter text-white leading-none mb-8"
          >
            Study<span className="text-[#3b82f6]">Hub</span>.
          </motion.h1>

          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="text-xl md:text-2xl text-[#6B7280] font-light max-w-2xl mx-auto leading-relaxed"
          >
            A high-performance neural architecture designed for the competitive acquisition of human knowledge.
          </motion.p>

          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="mt-12 flex flex-col md:flex-row items-center justify-center space-y-4 md:space-y-0 md:space-x-6"
          >
            <button 
              onClick={onEnter}
              className="px-10 py-5 bg-[#3b82f6] text-white rounded-2xl font-black text-sm uppercase tracking-[0.3em] hover:bg-blue-600 transition-all shadow-2xl shadow-blue-500/20 active:scale-95 group flex items-center"
            >
              Initialize Node
              <ChevronRight size={18} className="ml-2 group-hover:translate-x-1 transition-transform" />
            </button>
            <button 
               onClick={onEnter}
               className="px-10 py-5 bg-[#111116] border border-[#26262B] text-white rounded-2xl font-black text-sm uppercase tracking-[0.3em] hover:bg-[#1A1A20] transition-all hover:border-[#3b82f6]/40 shadow-xl"
            >
              Demo Protocol
            </button>
          </motion.div>
        </div>
      </div>

      {/* Feature Grid */}
      <section className="max-w-7xl mx-auto px-6 py-32 grid grid-cols-1 md:grid-cols-3 gap-12">
        <FeatureCard 
          icon={<Brain className="text-[#3b82f6]" />}
          title="Cognitive Analysis"
          description="Vector-based analysis of your study material using proprietary LLM logic units."
        />
        <FeatureCard 
          icon={<Zap className="text-orange-500" />}
          title="Focus Synchronization"
          description="High-fidelity focus timers with synchronized retention metrics."
        />
        <FeatureCard 
          icon={<Users className="text-[#10b981]" />}
          title="Neural Social Grid"
          description="Connect with peers on an encrypted frequency for hint-only knowledge sharing."
        />
      </section>

      {/* Social Proof / Stats */}
      <section className="bg-[#111116] border-y border-[#26262B] py-20 px-6">
        <div className="max-w-5xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8">
          <StatItem label="Active Nodes" value="4.2k+" />
          <StatItem label="Knowledge Bits" value="1.5M+" />
          <StatItem label="Precision" value="99.4%" />
          <StatItem label="Uptime" value="100%" />
        </div>
      </section>

      <footer className="py-20 px-6 text-center border-t border-[#26262B]">
        <div className="flex items-center justify-center space-x-2 text-[#3b82f6] mb-6">
          <Shield size={20} />
          <span className="text-[10px] font-black uppercase tracking-[0.4em]">Zero Knowledge Encryption</span>
        </div>
        <p className="text-[10px] text-[#6B7280] font-bold uppercase tracking-widest leading-loose">
          StudyHub Cognitive Systems © 2026<br/>
          All proprietary neural patterns protected under international protocol.
        </p>
      </footer>
    </div>
  );
};

const FeatureCard = ({ icon, title, description }: { icon: React.ReactNode, title: string, description: string }) => (
  <div className="p-10 bg-[#111116] border border-[#26262B] rounded-[48px] hover:border-[#3b82f6]/30 transition-all group relative overflow-hidden">
    <div className="w-16 h-16 bg-[#1A1A20] border border-[#26262B] rounded-3xl flex items-center justify-center mb-8 group-hover:scale-110 transition-transform shadow-inner">
      {icon}
    </div>
    <h3 className="text-xl font-bold text-white mb-4 italic font-serif leading-tight">{title}</h3>
    <p className="text-sm text-[#6B7280] leading-relaxed font-medium">{description}</p>
    <div className="absolute bottom-0 right-0 p-8 opacity-[0.02] text-[#3b82f6]">
       <Target size={120} />
    </div>
  </div>
);

const StatItem = ({ label, value }: { label: string, value: string }) => (
  <div className="text-center">
    <div className="text-4xl font-black italic tracking-tighter text-white mb-2">{value}</div>
    <div className="text-[10px] font-black uppercase tracking-[0.25em] text-[#3b82f6]">{label}</div>
  </div>
);
