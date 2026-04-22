import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Target, 
  BookOpen, 
  Zap, 
  Sparkles,
  ChevronRight,
  ChevronLeft,
  CheckCircle,
  Brain
} from 'lucide-react';
import { db, auth } from '@/src/services/firebase';
import { doc, updateDoc, setDoc } from 'firebase/firestore';
import { cn } from '@/src/lib/utils';
import { withHealth } from '@/src/lib/health';
import { toast } from '@/src/components/ui/StatusToasts';

interface OnboardingProps {
  onComplete: () => void;
}

export const Onboarding: React.FC<OnboardingProps> = ({ onComplete }) => {
  const [step, setStep] = useState(0);
  const [data, setData] = useState({
    grade: "",
    goal: "",
    weakAreas: [] as string[],
    studyStyle: ""
  });
  const [loading, setLoading] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [baselineAnswers, setBaselineAnswers] = useState<Record<number, string>>({});

  const baselineQuiz = [
    { q: "What is the primary function of DNA?", options: ["Energy storage", "Genetic blueprint", "Muscle contraction"], correct: "Genetic blueprint", subject: "Biology" },
    { q: "Solve: 2x + 5 = 15. What is x?", options: ["5", "10", "20"], correct: "5", subject: "Mathematics" },
    { q: "Who wrote 'The Great Gatsby'?", options: ["F. Scott Fitzgerald", "Ernest Hemingway", "John Steinbeck"], correct: "F. Scott Fitzgerald", subject: "History" }
  ];

  const steps = [
    {
      title: "Initialize Neural Interface",
      subtitle: "Welcome to StudyHub. Let's calibrate your learning experience.",
      icon: <Sparkles className="text-blue-500" size={32} />,
      content: (
        <div className="space-y-6">
          <div className="bg-[#111116] p-8 rounded-3xl border border-[#26262B] text-center">
            <h3 className="text-2xl font-light italic font-serif text-white mb-4">You are the architect of your own knowledge.</h3>
            <p className="text-sm text-[#6B7280] leading-relaxed">Our AI core will adapt to your unique cognitive signature, optimizing every second of your study time.</p>
          </div>
          <div className="flex flex-col space-y-4">
             <button 
               onClick={() => {
                 setDemoMode(true);
                 setData({
                   grade: "Standard",
                   goal: "Exploration",
                   weakAreas: ["General Science"],
                   studyStyle: "Visual"
                 });
                 setStep(steps.length - 1);
               }}
               className="w-full p-4 bg-[#3b82f6]/10 border border-[#3b82f6]/20 rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] text-[#3b82f6] hover:bg-[#3b82f6]/20 transition-all"
             >
               Skip to Demo Mode (Quick Entry)
             </button>
             <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 bg-[#1A1A20] rounded-2xl border border-[#26262B] text-center">
                   <Zap size={16} className="mx-auto mb-2 text-blue-500" />
                   <p className="text-[10px] font-bold uppercase tracking-widest text-white">Focus</p>
                </div>
                <div className="p-4 bg-[#1A1A20] rounded-2xl border border-[#26262B] text-center">
                   <Brain size={16} className="mx-auto mb-2 text-green-500" />
                   <p className="text-[10px] font-bold uppercase tracking-widest text-white">Retention</p>
                </div>
                <div className="p-4 bg-[#1A1A20] rounded-2xl border border-[#26262B] text-center">
                   <Target size={16} className="mx-auto mb-2 text-red-500" />
                   <p className="text-[10px] font-bold uppercase tracking-widest text-white">Mastery</p>
                </div>
             </div>
          </div>
        </div>
      )
    },
    {
      title: "Level Selection",
      subtitle: "Specify your current academic coordinates.",
      icon: <Target className="text-blue-500" size={32} />,
      content: (
        <div className="grid grid-cols-2 gap-4">
          {["Primary", "High School", "University Graduate", "Professional Cert"].map(lvl => (
            <button 
              key={lvl}
              onClick={() => setData({...data, grade: lvl})}
              className={cn(
                "p-6 rounded-2xl border transition-all text-sm font-bold uppercase tracking-widest",
                data.grade === lvl ? "bg-[#3b82f6] text-white border-transparent shadow-lg shadow-blue-500/20" : "bg-[#111116] border-[#26262B] text-[#6B7280] hover:border-[#3b82f6]/30"
              )}
            >
              {lvl}
            </button>
          ))}
        </div>
      )
    },
    {
      title: "Diagnostic Focus",
      subtitle: "Identify nodes that require immediate reinforcement.",
      icon: <Brain className="text-blue-500" size={32} />,
      content: (
        <div className="grid grid-cols-2 gap-4">
          {["Mathematics", "Physics", "Computer Science", "Economics", "History", "Biology"].map(area => {
            const isSelected = data.weakAreas.includes(area);
            return (
              <button 
                key={area}
                onClick={() => {
                  if (isSelected) setData({...data, weakAreas: data.weakAreas.filter(a => a !== area)});
                  else setData({...data, weakAreas: [...data.weakAreas, area]});
                }}
                className={cn(
                  "p-4 rounded-2xl border transition-all flex items-center justify-between",
                  isSelected ? "bg-[#3b82f6]/10 border-[#3b82f6] text-white" : "bg-[#111116] border-[#26262B] text-[#6B7280]"
                )}
              >
                <span className="text-xs font-bold uppercase tracking-widest">{area}</span>
                {isSelected && <CheckCircle size={14} className="text-[#3b82f6]" />}
              </button>
            );
          })}
        </div>
      )
    },
    {
      title: "Diagnostic Baseline",
      subtitle: "Baseline assessment quiz for neural calibration.",
      icon: <Target className="text-orange-500" size={32} />,
      content: (
        <div className="space-y-6">
          {baselineQuiz.map((item, i) => (
            <div key={i} className="space-y-3">
              <p className="text-sm font-bold text-white">{i + 1}. {item.q}</p>
              <div className="grid grid-cols-3 gap-2">
                {item.options.map(opt => (
                  <button 
                    key={opt}
                    onClick={() => setBaselineAnswers({...baselineAnswers, [i]: opt})}
                    className={cn(
                      "p-3 rounded-xl border text-[10px] font-bold uppercase tracking-wider transition-all",
                      baselineAnswers[i] === opt ? "bg-[#3b82f6] text-white border-transparent" : "bg-[#111116] border-[#26262B] text-[#6B7280]"
                    )}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )
    },
    {
      title: "Synchronization Complete",
      subtitle: "Neural pathways are aligned. Ready for uplink.",
      icon: <CheckCircle className="text-green-500" size={32} />,
      content: (
        <div className="bg-[#111116] p-12 rounded-[40px] border border-[#10b981]/20 text-center space-y-8">
           <div className="w-20 h-20 bg-[#10b981] rounded-3xl mx-auto flex items-center justify-center text-white shadow-xl shadow-green-500/20">
              <Sparkles size={40} />
           </div>
           <div>
              <p className="text-2xl font-light italic font-serif text-white">System Calibration Successful.</p>
              <p className="text-xs text-[#6B7280] font-bold uppercase tracking-[0.3em] mt-4">Profile: {data.grade} / {data.weakAreas.length} Target Nodes</p>
           </div>
        </div>
      )
    }
  ];

  const validateStep = () => {
    if (step === 1 && !data.grade) {
      toast.error("Calibration Error", "Specify academic coordinates before continuation.");
      return false;
    }
    if (step === 2 && data.weakAreas.length === 0) {
      toast.error("Calibration Error", "Identify at least one node for diagnostic focus.");
      return false;
    }
    if (step === 3 && Object.keys(baselineAnswers).length < baselineQuiz.length) {
      toast.error("Calibration Error", "Complete the diagnostic baseline assessment.");
      return false;
    }
    return true;
  };

  const handleNext = async () => {
    if (!validateStep()) return;

    if (step < steps.length - 1) {
      setStep(step + 1);
    } else {
      setLoading(true);
      await withHealth("Onboarding:Complete", async () => {
        const user = auth.currentUser;
        if (!user) throw new Error("Entity unauthenticated during synchronization.");

        const userRef = doc(db, 'users', user.uid);
        await setDoc(userRef, { 
          onboarding_completed: true,
          grade_level: data.grade,
          focus_areas: data.weakAreas,
          total_xp: 100, 
          weekly_xp: 100,
          streak: 1,
          study_coins: 50 // Bonus coins
        }, { merge: true });
        
        // Harmonization: Trigger welcome notification
        await setDoc(doc(db, 'notifications', `${user.uid}_welcome`), {
          user_id: user.uid,
          title: 'Uplink Established',
          message: 'Welcome to the cognitive grid, Architect. Your starting credentials and 100 XP have been synchronized.',
          type: 'success',
          read: false,
          created_at: new Date().toISOString()
        });

        onComplete();
        toast.success("Welcome, Architect. Synchronized.");
      }, {
        onError: (err: any) => toast.error("Synchronization Failure", err.message)
      });
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-[#0A0A0C] z-[100] flex items-center justify-center p-6">
      <div className="absolute inset-0 opacity-10 pointer-events-none">
        <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(#3b82f6_1px,transparent_1px)] [background-size:40px_40px]"></div>
      </div>

      <motion.div 
        key={step}
        initial={{ opacity: 0, scale: 0.98, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 1.02, y: -10 }}
        className="w-full max-w-2xl bg-[#0F0F12] border border-[#26262B] rounded-[48px] p-12 shadow-2xl relative overflow-hidden"
      >
        <div className="flex items-center justify-between mb-12">
          <div className="flex items-center space-x-4">
            <div className="w-12 h-12 bg-[#1A1A20] rounded-2xl border border-[#26262B] flex items-center justify-center shadow-inner">
               {steps[step].icon}
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">{steps[step].title}</h1>
              <p className="text-[10px] font-black text-[#6B7280] uppercase tracking-widest">{steps[step].subtitle}</p>
            </div>
          </div>
          <div className="text-[10px] font-black text-[#3b82f6] uppercase tracking-[0.4em]">
             0{step + 1} / 0{steps.length}
          </div>
        </div>

        <div className="min-h-[300px]">
          {steps[step].content}
        </div>

        <div className="mt-12 flex items-center justify-between">
          <button 
            onClick={() => step > 0 && setStep(step - 1)}
            disabled={step === 0}
            className="flex items-center space-x-2 text-[10px] font-black text-[#6B7280] uppercase tracking-widest hover:text-white transition-colors disabled:opacity-0"
          >
            <ChevronLeft size={16} />
            <span>Go Back</span>
          </button>

          <button 
            onClick={handleNext}
            disabled={loading}
            className="px-8 py-4 bg-[#3b82f6] text-white rounded-2xl flex items-center space-x-3 hover:bg-blue-600 transition-all shadow-xl shadow-blue-500/20 font-bold text-xs uppercase tracking-widest active:scale-95 disabled:opacity-50"
          >
            <span>{step === steps.length - 1 ? "Initiate Core" : "Continue Sequential"}</span>
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex space-x-2">
           {steps.map((_, i) => (
             <div key={i} className={cn("w-1 h-1 rounded-full", step === i ? "bg-[#3b82f6]" : "bg-[#26262B]")} />
           ))}
        </div>
      </motion.div>
    </div>
  );
};
