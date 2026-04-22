/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Home as HomeIcon,
  BookOpen,
  Layers,
  GitBranch,
  Calendar,
  Users,
  Trophy,
  ShoppingBag,
  Settings,
  Terminal,
  ShieldAlert
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { healthEngine, withHealth } from './lib/health';
import { withTimeout } from './lib/async';
import { auth, db } from './services/firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { Header } from './components/layout/Header';
import { NavItem } from './components/layout/NavItem';
import { cn } from './lib/utils';
import { Home } from './components/dashboard/Home';
import { Study } from './components/study/Study';
import { Flashcards } from './components/study/Flashcards';
import { SkillTree } from './components/study/SkillTree';
import { Planner } from './components/productivity/Planner';
import { Community } from './components/social/Community';
import { Leaderboard } from './components/gamification/Leaderboard';
import { Shop } from './components/gamification/Shop';
import { Config } from './components/profile/Config';
import { AdminAuthModal } from './components/admin/AdminAuthModal';
import { AdminPanel } from './components/admin/AdminPanel';
import { AIAssistant } from './components/dashboard/AIAssistant';
import { Auth } from './components/auth/Auth';
import { Onboarding } from './components/onboarding/Onboarding';
import { Splash } from './components/onboarding/Splash';
import { StatusToasts } from './components/ui/StatusToasts';

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState("home");
  const [onboardingNeeded, setOnboardingNeeded] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [loading, setLoading] = useState(true);
  const [aiOpen, setAiOpen] = useState(false); // Default false on mobile
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [studyContext, setStudyContext] = useState<any>(null);
  const [tempAdminToken, setTempAdminToken] = useState<string | null>(null);

  const startStudy = (context?: any) => {
    setStudyContext(context);
    setActiveTab("study");
  };

  useEffect(() => {
    let active = true;
    
    // Guardian timeout
    const timeout = setTimeout(() => {
      if (loading && active) {
        healthEngine.logWarning("Auth:Timeout", "Neural Uplink slow. Overriding lock for interaction.");
        setLoading(false);
      }
    }, 8000); // 8s is more robust for global init

    const syncProfile = async (userObj: any) => {
      if (!userObj || !active) return;
      await withHealth("Auth:MetadataSync", async () => {
        const userRef = doc(db, 'users', userObj.uid);
        const docSnap = await getDoc(userRef);
        const data = docSnap.exists() ? docSnap.data() : null;

        if (active) {
          if (data) {
            setUser({ ...userObj, ...data }); // Merge profile into user state
            setOnboardingNeeded(!data.onboarding_completed);
            
            // Apply interface calibrations
            if (data.theme) document.documentElement.setAttribute('data-theme', data.theme);
            if (data.dyslexia_mode) {
              document.body.classList.add('font-dyslexic');
            } else {
              document.body.classList.remove('font-dyslexic');
            }
          } else {
            setOnboardingNeeded(true);
          }
        }
      }, { silent: true });
    };

    const init = () => {
      // Initialize Global Error Monitoring
      healthEngine.initGlobalListeners();
      
      // Identity Sync (Fast)
      const unsubscribe = onAuthStateChanged(auth, async (userObj) => {
        setUser(userObj);
        
        // Metadata Alignment
        if (userObj) {
          await syncProfile(userObj);
        } else {
             setOnboardingNeeded(false);
        }
        
        setLoading(false);
        clearTimeout(timeout);
      });
      return unsubscribe;
    };

    const unsubscribe = init();
    return () => { active = false; clearTimeout(timeout); unsubscribe(); };
  }, []);

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-[#0A0A0C]">
        <div className="w-16 h-16 border-4 border-[#3b82f6] border-t-transparent rounded-2xl animate-spin shadow-2xl shadow-blue-500/20" />
      </div>
    );
  }

  if (!user && showSplash) {
    return <Splash onEnter={() => setShowSplash(false)} />;
  }

  if (!user) {
    return <Auth />;
  }

  if (onboardingNeeded) {
    return <Onboarding onComplete={() => setOnboardingNeeded(false)} />;
  }

  const renderContent = () => {
    switch (activeTab) {
      case 'home': return <Home onStartSession={(mode) => startStudy({ mode })} onToggleAI={() => setAiOpen(!aiOpen)} isAIOpen={aiOpen} onTabChange={setActiveTab} />;
      case 'study': return <Study initialContext={studyContext} onClearContext={() => setStudyContext(null)} />;
      case 'flashcards': return <Flashcards />;
      case 'skill-tree': return <SkillTree onNavigateToStudy={startStudy} />;
      case 'planner': return <Planner />;
      case 'community': return <Community />;
      case 'leaderboard': return <Leaderboard />;
      case 'shop': return <Shop />;
      case 'config': return <Config />;
      case 'admin': {
        if (!tempAdminToken) {
          return <AdminAuthModal isOpen={true} onClose={() => setActiveTab('home')} onVerify={(token) => setTempAdminToken(token)} />;
        }
        return <AdminPanel />;
      }
      default: return <Home onStartSession={(mode) => startStudy({ mode })} />;
    }
  };

  return (
    <div className="h-screen flex flex-col bg-[#0A0A0C] overflow-hidden font-sans text-[#E0E0E6]">
      <Header user={user} onLogout={() => signOut(auth)} onTabChange={setActiveTab} onOpenMobileMenu={() => setMobileMenuOpen(true)} />
      
      <div className="flex flex-1 overflow-hidden relative">
        {/* Mobile Navigation Overlay */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileMenuOpen(false)}
                className="fixed inset-0 bg-black/60 z-50 md:hidden backdrop-blur-sm"
              />
              <motion.aside
                initial={{ x: -300 }}
                animate={{ x: 0 }}
                exit={{ x: -300 }}
                className="fixed inset-y-0 left-0 w-64 bg-[#0F0F12] border-r border-[#26262B] z-50 flex flex-col md:hidden shadow-2xl"
              >
                <div className="p-6 border-b border-[#26262B] flex justify-between items-center">
                  <div className="flex items-center space-x-3 text-[#3b82f6]">
                    <div className="w-8 h-8 bg-[#3b82f6] rounded-lg flex items-center justify-center font-bold text-white shadow-lg shadow-blue-500/20">S</div>
                    <h1 className="text-xl font-bold tracking-tight italic text-[#E0E0E6]">StudyHub</h1>
                  </div>
                  <button onClick={() => setMobileMenuOpen(false)} className="p-2 text-[#4B5563] hover:text-white">✕</button>
                </div>
                <nav className="flex-1 px-2 py-6 space-y-1 overflow-y-auto">
                  <NavItem icon={HomeIcon} label="Dashboard" active={activeTab === 'home'} onClick={() => { setActiveTab('home'); setMobileMenuOpen(false); }} />
                  <NavItem icon={BookOpen} label="Study Workspace" active={activeTab === 'study'} onClick={() => { setActiveTab('study'); setMobileMenuOpen(false); }} />
                  <NavItem icon={Layers} label="Flashcard Engine" active={activeTab === 'flashcards'} onClick={() => { setActiveTab('flashcards'); setMobileMenuOpen(false); }} />
                  <NavItem icon={GitBranch} label="Skill Trees" active={activeTab === 'skill-tree'} onClick={() => { setActiveTab('skill-tree'); setMobileMenuOpen(false); }} />
                  <NavItem icon={Calendar} label="Planning & Time" active={activeTab === 'planner'} onClick={() => { setActiveTab('planner'); setMobileMenuOpen(false); }} />
                  <NavItem icon={Users} label="Social Feed" active={activeTab === 'community'} onClick={() => { setActiveTab('community'); setMobileMenuOpen(false); }} />
                  <NavItem icon={Trophy} label="Leaderboard" active={activeTab === 'leaderboard'} onClick={() => { setActiveTab('leaderboard'); setMobileMenuOpen(false); }} />
                  <NavItem icon={ShoppingBag} label="Shop" active={activeTab === 'shop'} onClick={() => { setActiveTab('shop'); setMobileMenuOpen(false); }} />
                  <NavItem icon={Terminal} label="Admin Terminal" active={activeTab === 'admin'} onClick={() => { setActiveTab('admin'); setMobileMenuOpen(false); }} />
                  <div className="px-4 py-4 mt-4 border-t border-[#26262B]">
                     <NavItem icon={Settings} label="Configuration" active={activeTab === 'config'} onClick={() => { setActiveTab('config'); setMobileMenuOpen(false); }} />
                  </div>
                </nav>
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* Desktop Sidebar Nav */}
        <aside className="w-60 border-r border-[#26262B] bg-[#0F0F12] flex flex-col z-40 hidden md:flex">
          <div className="p-6 border-b border-[#26262B]">
            <div className="flex items-center space-x-3 text-[#3b82f6]">
              <div className="w-8 h-8 bg-[#3b82f6] rounded-lg flex items-center justify-center font-bold text-white shadow-lg shadow-blue-500/20">S</div>
              <h1 className="text-xl font-bold tracking-tight italic text-[#E0E0E6]">StudyHub</h1>
            </div>
            <div className="mt-1 text-[10px] uppercase tracking-widest text-[#6B7280] font-bold">AI System V2.4</div>
          </div>

          <nav className="flex-1 px-2 py-6 space-y-1 overflow-y-auto">
            <NavItem icon={HomeIcon} label="Dashboard" active={activeTab === 'home'} onClick={() => setActiveTab('home')} />
            <NavItem icon={BookOpen} label="Study Workspace" active={activeTab === 'study'} onClick={() => setActiveTab('study')} />
            <NavItem icon={Layers} label="Flashcard Engine" active={activeTab === 'flashcards'} onClick={() => setActiveTab('flashcards')} />
            <NavItem icon={GitBranch} label="Skill Trees" active={activeTab === 'skill-tree'} onClick={() => setActiveTab('skill-tree')} />
            <NavItem icon={Calendar} label="Planning & Time" active={activeTab === 'planner'} onClick={() => setActiveTab('planner')} />
            <NavItem icon={Users} label="Social Feed" active={activeTab === 'community'} onClick={() => setActiveTab('community')} />
            <NavItem icon={Trophy} label="Leaderboard" active={activeTab === 'leaderboard'} onClick={() => setActiveTab('leaderboard')} />
            <NavItem icon={ShoppingBag} label="Shop" active={activeTab === 'shop'} onClick={() => setActiveTab('shop')} />
            <div className="px-4 py-4 mt-4 border-t border-[#26262B]">
               <NavItem icon={Settings} label="Configuration" active={activeTab === 'config'} onClick={() => setActiveTab('config')} />
            </div>
          </nav>

          <div className="p-4 border-t border-[#26262B] bg-[#0A0A0C]">
            <div className="p-3 bg-[#1A1A20] rounded-xl border border-[#26262B]">
              <div className="flex justify-between items-center text-[10px] font-bold text-[#6B7280] mb-2 uppercase tracking-widest">
                <span>Daily Rank</span>
                <span>Top 4%</span>
              </div>
              <div className="w-full bg-[#26262B] h-1.5 rounded-full overflow-hidden">
                <div className="bg-gradient-to-r from-[#3b82f6] to-[#60a5fa] h-full w-4/5 shadow-sm shadow-blue-500/50"></div>
              </div>
              <div className="mt-2 text-[10px] font-bold uppercase tracking-wider text-white">Gold Tier Mastery</div>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 flex flex-col overflow-hidden relative">
          <div className="flex-1 overflow-y-auto p-8 scroll-smooth bg-[#0A0A0C]">
            <div className="max-w-6xl mx-auto">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                >
                  {renderContent()}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </main>

        <aside className={cn(
          "bg-[#0F0F12] transition-all duration-300 z-40 h-full fixed right-0 md:relative",
          aiOpen ? "w-full md:w-80 border-l border-[#26262B]" : "w-0 border-l-0 overflow-hidden"
        )}>
          <AIAssistant isOpen={aiOpen} onToggle={() => setAiOpen(!aiOpen)} />
        </aside>
      </div>

      {/* Footer / Status Bar */}
      <footer className="h-10 bg-[#0A0A0C] border-t border-[#26262B] px-8 flex items-center justify-between text-[10px] tracking-widest uppercase font-bold text-[#6B7280] z-50">
        <div className="flex items-center space-x-6">
          <div className="flex items-center space-x-2">
            <div className="w-1.5 h-1.5 bg-[#10b981] rounded-full animate-pulse shadow-sm shadow-[#10b981]"></div>
            <span>Database Connected</span>
          </div>
          <span>Latency: 14ms</span>
        </div>
        <div className="flex items-center space-x-4">
          <span>v2.4.1-Stable</span>
          <button onClick={() => setActiveTab('admin')} className="text-[#3b82f6] hover:underline cursor-pointer">Admin Panel</button>
        </div>
      </footer>

      <StatusToasts />
    </div>
  );
}
