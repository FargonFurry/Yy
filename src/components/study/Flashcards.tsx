import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  RotateCw, 
  Trash2,
  CheckCircle,
  XCircle,
  BookOpen
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { auth, db } from '@/src/services/firebase';
import { collection, getDocs, query, orderBy, limit, addDoc, doc, updateDoc, deleteDoc, where } from 'firebase/firestore';
import { withHealth } from '@/src/lib/health';
import { cn } from '@/src/lib/utils';
import { toast } from '@/src/components/ui/StatusToasts';

export const Flashcards: React.FC = () => {
  const [cards, setCards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"list" | "review" | "quiz">("list");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [newCard, setNewCard] = useState({ front: "", back: "" });
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [quizInfo, setQuizInfo] = useState<{ question: string; options: string[]; correctAnswer: string; selectedAnswer: string | null; result: 'correct' | 'incorrect' | null } | null>(null);

  const [filteredCards, setFilteredCards] = useState<any[]>([]);

  useEffect(() => {
    setFilteredCards(cards.filter(card => 
      card.front.toLowerCase().includes(searchTerm.toLowerCase()) ||
      card.back.toLowerCase().includes(searchTerm.toLowerCase())
    ));
  }, [cards, searchTerm]);

  const generateQuiz = () => {
    if ((cards || []).length < 3) {
      toast.error("Not enough nodes for a quiz. Compile more.");
      return;
    }
    const safeCards = cards || [];
    const currentCard = safeCards[Math.floor(Math.random() * safeCards.length)];
    const options = [currentCard.back];
    
    // Distractors
    while (options.length < 3) {
      const distractor = safeCards[Math.floor(Math.random() * safeCards.length)].back;
      if (!options.includes(distractor)) options.push(distractor);
    }
    
    setQuizInfo({
      question: currentCard.front,
      options: options.sort(() => Math.random() - 0.5),
      correctAnswer: currentCard.back,
      selectedAnswer: null,
      result: null
    });
    setMode("quiz");
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await withHealth("Flashcards:Fetch", async () => {
          const user = auth.currentUser;
          if (!user || !active) return;
          const q = query(collection(db, 'flashcards'), where('user_id', '==', user.uid), orderBy('next_review', 'asc'), limit(100));
          const snap = await getDocs(q);
          if (active) setCards(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        }, { silent: true });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const handleAddCard = async () => {
    if (!newCard.front || !newCard.back) return;
    setSaving(true);
    try {
      await withHealth("Flashcards:Add", async () => {
        const user = auth.currentUser;
        if (!user) throw new Error("Unauthorized.");

        const docRef = await addDoc(collection(db, 'flashcards'), {
          user_id: user.uid,
          front: newCard.front,
          back: newCard.back,
          next_review: new Date().toISOString()
        });
        setCards([...cards, { id: docRef.id, ...newCard, next_review: new Date().toISOString() }]);
        setNewCard({ front: "", back: "" });
        toast.success("Card synchronized.");
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReview = async (score: number) => {
    const safeCards = cards || [];
    const card = safeCards[currentIndex];
    
    await withHealth("Flashcards:Review", async () => {
      // SM-2 Algorithm
      let { n = 0, ef = 2.5, interval = 0 } = card;
      
      if (score >= 3) {
        if (n === 0) {
          interval = 1;
        } else if (n === 1) {
          interval = 6;
        } else {
          interval = Math.round(interval * ef);
        }
        n++;
        ef = Math.max(1.3, ef + (0.1 - (5 - score) * (0.08 + (5 - score) * 0.02)));
      } else {
        n = 0;
        interval = 1;
      }

      const nextDate = new Date();
      nextDate.setDate(nextDate.getDate() + interval);

      await updateDoc(doc(db, 'flashcards', card.id), { 
        next_review: nextDate.toISOString(),
        n,
        ef,
        interval
      });
      
      setIsFlipped(false);
      if (currentIndex < cards.length - 1) {
        setCurrentIndex(currentIndex + 1);
      } else {
        setMode("list");
        toast.success("Neural sync complete. Synaptic pathways reinforced.");
      }
    });
  };

  const handleRemoveCard = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await withHealth("Flashcards:Delete", async () => {
      await deleteDoc(doc(db, 'flashcards', id));
      setCards(cards.filter(c => c.id !== id));
      toast.success("Node purged.");
    });
  };

  if (loading) {
    return <div className="p-8 animate-pulse space-y-6">
      <div className="h-10 bg-[#111116] rounded-xl w-1/4 border border-[#26262B]" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[1,2,3].map(i => <div key={i} className="h-48 bg-[#111116] rounded-2xl border border-[#26262B]" />)}
      </div>
    </div>;
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-light italic font-serif text-white">Flashcard Engine</h2>
          <p className="text-[#6B7280] text-sm">Spaced repetition system for long-term retention.</p>
        </div>
        <div className="flex bg-[#1A1A20] p-1 rounded-xl border border-[#26262B]">
          <button 
            onClick={() => setMode("list")}
            className={cn(
              "px-6 py-2 rounded-lg text-xs font-bold transition-all uppercase tracking-widest", 
              mode === "list" ? "bg-[#3b82f6] text-white shadow-lg shadow-blue-500/10" : "text-[#6B7280] hover:text-white"
            )}
          >
            Resolution
          </button>
          <button 
            onClick={() => { setMode("review"); setCurrentIndex(0); setIsFlipped(false); }}
            disabled={(cards || []).length === 0}
            className={cn(
              "px-6 py-2 rounded-lg text-xs font-bold transition-all uppercase tracking-widest disabled:opacity-30", 
              mode === "review" ? "bg-[#3b82f6] text-white shadow-lg shadow-blue-500/10" : "text-[#6B7280] hover:text-white"
            )}
          >
            Active Review
          </button>
          <button 
            onClick={() => generateQuiz()}
            disabled={(cards || []).length < 3}
            className={cn(
              "px-6 py-2 rounded-lg text-xs font-bold transition-all uppercase tracking-widest disabled:opacity-30", 
              mode === "quiz" ? "bg-[#3b82f6] text-white shadow-lg shadow-blue-500/10" : "text-[#6B7280] hover:text-white"
            )}
          >
            Active Quiz
          </button>
        </div>
      </div>

      {mode === "list" ? (
        <div className="space-y-8">
          <div className="bg-[#111116] p-8 rounded-3xl border border-[#26262B] shadow-sm space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end">
              <div className="md:col-span-1 space-y-2">
                <label className="block text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em]">Front Side</label>
                <input 
                  value={newCard.front}
                  onChange={(e) => setNewCard({...newCard, front: e.target.value})}
                  className="w-full bg-[#1A1A20] border border-[#26262B] rounded-xl p-3 focus:border-[#3b82f6] outline-none text-white font-medium" 
                  placeholder="Question..."
                />
              </div>
              <div className="md:col-span-1 space-y-2">
                <label className="block text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em]">Back Side</label>
                <input 
                  value={newCard.back}
                  onChange={(e) => setNewCard({...newCard, back: e.target.value})}
                  className="w-full bg-[#1A1A20] border border-[#26262B] rounded-xl p-3 focus:border-[#3b82f6] outline-none text-white font-medium" 
                  placeholder="Answer..."
                />
              </div>
              <button 
                onClick={handleAddCard}
                disabled={saving}
                className="bg-[#3b82f6] text-white p-3 rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-blue-600 transition-all shadow-lg shadow-blue-500/10 flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                <Plus size={16} />
                <span>{saving ? "Compiling..." : "Compile Card"}</span>
              </button>
            </div>
            <input 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-[#0A0A0C] border border-[#26262B] rounded-xl p-3 focus:border-[#3b82f6] outline-none text-white font-medium" 
              placeholder="Search nodes by keyword..."
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredCards.map(card => (
              <div key={card.id} className="bg-[#111116] p-6 rounded-2xl border border-[#26262B] shadow-sm hover:border-[#3b82f6]/30 transition-all group relative overflow-hidden">
                <div className="h-28 flex items-center justify-center text-center mb-4 leading-relaxed">
                  <p className="font-medium text-[#E0E0E6] italic">{card.front}</p>
                </div>
                <div className="flex items-center justify-between pt-4 border-t border-[#26262B]">
                  <div className="flex items-center space-x-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-[#3b82f6]"></div>
                    <span className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest leading-none">
                      Review: {new Date(card.next_review).toLocaleDateString()}
                    </span>
                  </div>
                  <button 
                    onClick={(e) => handleRemoveCard(card.id, e)}
                    className="text-[#4B5563] hover:text-red-500 transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="absolute right-[-10px] top-[-10px] w-16 h-16 bg-[#3b82f6] opacity-[0.02] rounded-full blur-xl"></div>
              </div>
            ))}
            {(cards || []).length === 0 && (
              <div className="col-span-full py-20 text-center border-2 border-dashed border-[#26262B] rounded-3xl opacity-20">
                <BookOpen size={48} className="mx-auto mb-4" />
                <p className="text-[10px] font-bold uppercase tracking-[0.3em]">No synaptic nodes found</p>
              </div>
            )}
          </div>
        </div>
      ) : mode === "quiz" && quizInfo ? (
        <div className="max-w-xl mx-auto py-12 space-y-8">
          <div className="bg-[#111116] p-8 rounded-3xl border border-[#26262B] text-center space-y-6">
            <h3 className="text-xl font-light italic font-serif text-white">{quizInfo.question}</h3>
            <div className="grid grid-cols-1 gap-4">
              {quizInfo.options.map((option, i) => (
                <button 
                  key={i}
                  onClick={() => {
                    setQuizInfo({...quizInfo, selectedAnswer: option, result: option === quizInfo.correctAnswer ? 'correct' : 'incorrect'});
                  }}
                  disabled={quizInfo.selectedAnswer !== null}
                  className={cn(
                    "p-4 rounded-xl text-sm font-medium transition-all border",
                    quizInfo.selectedAnswer === option
                      ? quizInfo.result === 'correct' ? "bg-green-500/20 border-green-500/50 text-green-200" : "bg-red-500/20 border-red-500/50 text-red-200"
                      : "bg-[#1A1A20] border-[#26262B] text-[#E0E0E6] hover:bg-[#26262B]"
                  )}
                >
                  {option}
                </button>
              ))}
            </div>
            {quizInfo.selectedAnswer && (
              <button onClick={generateQuiz} className="bg-[#3b82f6] text-white px-6 py-2 rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-blue-600 transition-all">Next Node</button>
            )}
          </div>
        </div>
      ) : (
        <div className="max-w-xl mx-auto py-12">
          <div className="relative h-80 w-full [perspective:1000px]">
            <motion.div 
              onClick={() => setIsFlipped(!isFlipped)}
              animate={{ rotateY: isFlipped ? 180 : 0 }}
              transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}
              className="relative w-full h-full [transform-style:preserve-3d] cursor-pointer"
            >
              {/* Front */}
              <div className="absolute inset-0 [backface-visibility:hidden] bg-[#111116] rounded-[40px] border border-[#26262B] shadow-2xl shadow-black/40 flex flex-col items-center justify-center p-12 text-center overflow-hidden">
                <span className="text-[10px] font-bold text-[#3b82f6] uppercase tracking-[0.3em] mb-6">Instruction Module</span>
                <p className="text-2xl font-light italic font-serif text-white leading-relaxed">{cards[currentIndex]?.front}</p>
                <div className="mt-12 text-[#6B7280] text-[10px] font-bold uppercase tracking-widest flex items-center space-x-2">
                   <RotateCw size={10} className="animate-spin-slow" />
                   <span>Access Data</span>
                </div>
                <div className="absolute top-0 right-0 w-32 h-32 bg-[#3b82f6] opacity-[0.03] rounded-full blur-3xl"></div>
              </div>

              {/* Back */}
              <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)] bg-[#1D1D23] rounded-[40px] border border-[#3b82f6]/30 shadow-2xl shadow-blue-500/5 flex flex-col items-center justify-center p-12 text-center">
                <span className="text-[10px] font-bold text-[#3b82f6] uppercase tracking-[0.3em] mb-6">Neural Response</span>
                <p className="text-2xl font-bold text-[#E0E0E6] tracking-tight leading-relaxed">{cards[currentIndex]?.back}</p>
                <div className="absolute bottom-0 left-0 w-32 h-32 bg-[#3b82f6] opacity-[0.03] rounded-full blur-3xl"></div>
              </div>
            </motion.div>
          </div>

          <div className="mt-12 flex justify-center space-x-8">
            {isFlipped ? (
              <>
                <button 
                  onClick={() => handleReview(1)}
                  className="flex flex-col items-center space-y-3 group"
                >
                  <div className="w-16 h-16 rounded-full bg-red-500/5 border border-red-500/20 flex items-center justify-center text-red-500 group-hover:bg-red-500/10 transition-all shadow-lg shadow-red-500/5">
                    <XCircle size={32} />
                  </div>
                  <span className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest">Forgot</span>
                </button>
                <button 
                  onClick={() => handleReview(5)}
                  className="flex flex-col items-center space-y-3 group"
                >
                  <div className="w-16 h-16 rounded-full bg-green-500/5 border border-green-500/20 flex items-center justify-center text-green-500 group-hover:bg-green-500/10 transition-all shadow-lg shadow-green-500/5">
                    <CheckCircle size={32} />
                  </div>
                  <span className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest">Resolved</span>
                </button>
              </>
            ) : (
              <button 
                onClick={() => setIsFlipped(true)}
                className="bg-[#3b82f6] text-white px-12 py-4 rounded-full font-bold text-xs uppercase tracking-[0.2em] hover:bg-blue-600 transition-all shadow-xl shadow-blue-500/20 flex items-center space-x-3 active:scale-95"
              >
                <RotateCw size={16} />
                <span>Show Data</span>
              </button>
            )}
          </div>
          
          <div className="mt-16 w-full max-w-xs mx-auto space-y-3">
             <div className="w-full bg-[#1A1A20] h-1.5 rounded-full overflow-hidden border border-[#26262B]">
               <div 
                 className="bg-[#3b82f6] h-full rounded-full transition-all duration-300 shadow-sm shadow-[#3b82f6]" 
                 style={{ width: `${(cards || []).length > 0 ? ((currentIndex + 1) / (cards || []).length) * 100 : 0}%` }}
               />
             </div>
             <p className="text-center text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em]">Matrix Index: {currentIndex + 1} / {(cards || []).length}</p>
          </div>
        </div>
      )}
    </div>
  );
};
