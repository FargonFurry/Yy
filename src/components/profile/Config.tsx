import React, { useState, useEffect } from 'react';
import { 
  Settings, 
  Moon, 
  Globe, 
  Cpu, 
  Trash2, 
  Save,
  Check,
  User,
  Type,
  UserCircle,
  Key
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { auth, db } from '@/src/services/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { sendPasswordResetEmail } from 'firebase/auth';
import { withHealth } from '@/src/lib/health';
import { toast } from '@/src/components/ui/StatusToasts';
import i18n from '@/src/lib/i18n';

export const Config: React.FC = () => {
  const [provider, setProvider] = useState("deepseek");
  const [theme, setTheme] = useState("dark");
  const [language, setLanguage] = useState("en");
  const [dyslexiaMode, setDyslexiaMode] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
     let active = true;
     (async () => {
        try {
           await withHealth("Config:Load", async () => {
              const user = auth.currentUser;
              if (!user || !active) return;
              const docSnap = await getDoc(doc(db, 'users', user.uid));
              const data = docSnap.exists() ? docSnap.data() : null;
              
              if (data && active) {
                 setProvider(data.preferred_ai_provider || "gemini");
                 setTheme(data.theme || "dark");
                 setLanguage(data.language || "en");
                 setDyslexiaMode(data.dyslexia_mode || false);
                 setDisplayName(data.display_name || "");
                 setAvatarUrl(data.avatar_url || "");
              }
           }, { silent: true });
        } finally {
           if (active) setLoading(false);
        }
     })();
     return () => { active = false; };
  }, []);

  const handleSave = async () => {
    await withHealth("Config:Save", async () => {
       const user = auth.currentUser;
       if (!user) throw new Error("Anonymous entities cannot save calibration.");
       
       await setDoc(doc(db, 'users', user.uid), {
          preferred_ai_provider: provider,
          theme,
          language,
          dyslexia_mode: dyslexiaMode,
          display_name: displayName,
          avatar_url: avatarUrl
       }, { merge: true });
       
       i18n.changeLanguage(language);
       
       // Apply settings to document body
       document.documentElement.setAttribute('data-theme', theme);
       if (dyslexiaMode) {
         document.body.classList.add('font-dyslexic');
       } else {
         document.body.classList.remove('font-dyslexic');
       }
       
       setSaved(true);
       setTimeout(() => setSaved(false), 3000);
       toast.success("Interface parameters synchronized.");
    }, {
       onError: (err: any) => toast.error("Sync Failure", err.message)
    });
  };

  const handlePasswordReset = async () => {
    const user = auth.currentUser;
    if (!user || !user.email) return;
    try {
      await sendPasswordResetEmail(auth, user.email);
      toast.success("Recovery Link Dispatched", "Check your primary email node.");
      await auth.signOut();
      window.location.reload();
    } catch (e: any) {
      toast.error("Bridge Error", e.message);
    }
  };

  const handleWipe = async () => {
     if (!window.confirm("CRITICAL: This will terminate all local neural cache and temporary session data. Proceed?")) return;
     
     await withHealth("Config:Wipe", async () => {
        localStorage.clear();
        sessionStorage.clear();
        toast.success("Neural cache purged. System reset required.");
        setTimeout(() => window.location.reload(), 2000);
     });
  };

  if (loading) {
     return <div className="animate-pulse h-96 bg-[#111116] rounded-[40px] border border-[#26262B]" />;
  }

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div className="bg-[#111116] border border-[#26262B] rounded-[40px] p-10 shadow-2xl relative overflow-hidden">
        <div className="flex items-center justify-between mb-10">
          <div>
            <h2 className="text-3xl font-light italic font-serif text-white">Interface Configuration</h2>
            <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em] mt-1">Calibrate neural sensory inputs.</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#1A1A20] border border-[#26262B] flex items-center justify-center text-[#3b82f6] shadow-inner">
             <Settings size={24} />
          </div>
        </div>

        <div className="space-y-10">
          {/* Identity Section */}
          <section className="space-y-6 pb-10 border-b border-[#26262B]">
             <div className="flex items-center space-x-2 text-[#3b82f6]">
                <User size={14} />
                <h3 className="text-[10px] font-bold uppercase tracking-[0.2em]">Entity Identity</h3>
             </div>
             <div className="flex items-center space-x-6">
                <div className="relative group">
                   <div className="w-24 h-24 rounded-3xl bg-[#1A1A20] border border-[#26262B] flex items-center justify-center overflow-hidden shadow-inner">
                      {avatarUrl ? (
                         <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      ) : (
                         <UserCircle size={48} className="text-[#26262B]" />
                      )}
                   </div>
                   <button 
                    onClick={() => {
                      const url = window.prompt("Enter image URL for neural representation:");
                      if (url) setAvatarUrl(url);
                    }}
                    className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-[10px] uppercase font-bold text-white rounded-3xl"
                   >
                     Update
                   </button>
                </div>
                <div className="flex-1 space-y-4">
                   <div className="space-y-1">
                      <label className="text-[8px] font-bold uppercase text-[#6B7280] tracking-widest ml-1">Universal Designation</label>
                      <input 
                        type="text" 
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Human-readable ID"
                        className="w-full bg-[#0A0A0C] border border-[#26262B] rounded-2xl p-4 text-xs font-bold text-white outline-none focus:border-[#3b82f6] transition-all shadow-inner"
                      />
                   </div>
                   <button 
                    onClick={handlePasswordReset}
                    className="flex items-center space-x-2 text-[8px] font-bold text-[#6B7280] hover:text-[#3b82f6] transition-colors uppercase tracking-widest ml-1"
                   >
                      <Key size={10} />
                      <span>Re-issue Security Certificate</span>
                   </button>
                </div>
             </div>
          </section>

          {/* AI Provider Section */}
          <section className="space-y-4">
             <div className="flex items-center space-x-2 text-[#3b82f6]">
                <Cpu size={14} />
                <h3 className="text-[10px] font-bold uppercase tracking-[0.2em]">Cortex Engine</h3>
             </div>
             <div className="grid grid-cols-3 gap-4">
                {['gemini', 'deepseek', 'openai'].map(p => (
                   <button 
                    key={p}
                    onClick={() => setProvider(p)}
                    className={cn(
                      "py-4 rounded-2xl border text-xs font-bold uppercase tracking-widest transition-all",
                      provider === p ? "bg-[#3b82f6] border-[#3b82f6] text-white shadow-lg shadow-blue-500/20" : "bg-[#1A1A20] border-[#26262B] text-[#6B7280] hover:border-[#3b82f6]/20"
                    )}
                   >
                    {p}
                   </button>
                ))}
             </div>
          </section>

          {/* Sensory Preferences */}
          <div className="grid grid-cols-2 gap-10">
             <section className="space-y-4">
                <div className="flex items-center space-x-2 text-[#3b82f6]">
                   <Moon size={14} />
                   <h3 className="text-[10px] font-bold uppercase tracking-[0.2em]">Visual Mode</h3>
                </div>
                 <select 
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                  className="w-full bg-[#1A1A20] border border-[#26262B] rounded-2xl p-4 text-xs font-bold text-white uppercase tracking-widest outline-none focus:border-[#3b82f6] transition-all appearance-none"
                >
                   <option value="dark">Sophisticated Dark</option>
                   <option value="high-contrast">High Contrast</option>
                   <option value="brutalist">Cyber Brutalist</option>
                   <option value="zen">Minimalist Zen</option>
                </select>
             </section>
             <section className="space-y-4">
                <div className="flex items-center space-x-2 text-[#3b82f6]">
                   <Globe size={14} />
                   <h3 className="text-[10px] font-bold uppercase tracking-[0.2em]">Linguistics</h3>
                </div>
                <select 
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full bg-[#1A1A20] border border-[#26262B] rounded-2xl p-4 text-xs font-bold text-white uppercase tracking-widest outline-none focus:border-[#3b82f6] transition-all appearance-none"
                >
                   <option value="en">English (US)</option>
                   <option value="sw">Kiswahili</option>
                   <option value="es">Español</option>
                   <option value="de">Deutsch</option>
                </select>
             </section>
          </div>

          {/* Accessibility Enhancements */}
          <section className="space-y-4 pt-6">
             <div className="flex items-center space-x-2 text-[#3b82f6]">
                <Type size={14} />
                <h3 className="text-[10px] font-bold uppercase tracking-[0.2em]">Neural Accessibility</h3>
             </div>
             <div className="flex items-center justify-between p-6 bg-[#1A1A20] rounded-3xl border border-[#26262B]">
                <div>
                   <p className="text-xs font-bold text-white uppercase tracking-widest">Dyslexia Optimized Typeface</p>
                   <p className="text-[10px] text-[#6B7280] font-bold uppercase mt-1 tracking-wider">Enhances legibility via neural-specific spacing.</p>
                </div>
                <button 
                  onClick={() => setDyslexiaMode(!dyslexiaMode)}
                  className={cn(
                    "w-12 h-6 rounded-full transition-all relative overflow-hidden",
                    dyslexiaMode ? "bg-[#3b82f6]" : "bg-[#26262B]"
                  )}
                >
                   <div className={cn("absolute top-1 w-4 h-4 rounded-full bg-white transition-all shadow-md", dyslexiaMode ? "left-7" : "left-1")} />
                </button>
             </div>
          </section>

          <div className="pt-10 border-t border-[#26262B] flex items-center justify-between">
             <button 
              onClick={handleWipe}
              className="flex items-center space-x-2 text-[10px] font-bold text-[#6B7280] hover:text-red-500 transition-colors uppercase tracking-[0.2em]"
             >
                <Trash2 size={12} />
                <span>Wipe Neural Cache</span>
             </button>
             <button 
              onClick={handleSave}
              className="px-10 py-4 bg-[#3b82f6] text-white rounded-2xl font-bold text-[10px] uppercase tracking-widest hover:bg-blue-600 transition-all shadow-xl shadow-blue-500/20 flex items-center space-x-2"
             >
                {saved ? <Check size={14} /> : <Save size={14} />}
                <span>{saved ? "Synchronized" : "Commit Changes"}</span>
             </button>
          </div>
        </div>
        <div className="absolute left-[-40px] top-[-40px] w-64 h-64 bg-[#3b82f6] opacity-[0.015] rounded-full blur-[100px]"></div>
      </div>
    </div>
  );
};
