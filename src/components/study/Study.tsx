import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';
import React, { useState } from 'react';
import { 
  Zap, 
  Send, 
  Plus, 
  RotateCw,
  Trash2,
  History,
  FileText,
  Upload,
  Clock,
  BookOpen,
  ArrowRight,
  Youtube,
  Paperclip,
  Search,
  ExternalLink
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { studyService } from '@/src/services/study';
import { aiService } from '@/src/services/ai';
import { auth, db, storage } from '@/src/services/firebase';
import { profileService } from '@/src/services/userProfile';
import { collection, query, orderBy, limit, getDocs, where } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { cn } from '@/src/lib/utils';
import { withHealth } from '@/src/lib/health';
import { toast } from '@/src/components/ui/StatusToasts';

interface StudyProps {
  initialContext?: { topic?: string; mode?: "generate" | "upload" };
  onClearContext?: () => void;
}

export const Study: React.FC<StudyProps> = ({ initialContext, onClearContext }) => {
  const [topic, setTopic] = useState(initialContext?.topic || "");
  const [difficulty, setDifficulty] = useState("medium");
  const [questionCount, setQuestionCount] = useState(5);
  const [currentPaper, setCurrentPaper] = useState<any>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [showYoutubeDialog, setShowYoutubeDialog] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState("");

  React.useEffect(() => {
    let active = true;
    (async () => {
      const user = auth.currentUser;
      if (!user || !active) return;
      
      const q = query(
        collection(db, 'papers'),
        where('user_id', '==', user.uid),
        orderBy('created_at', 'desc'),
        limit(10)
      );
      
      const snap = await getDocs(q);
      const data = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        
      if (active) setHistory(data);
    })();
    return () => { active = false; };
  }, []);

  const handleGenerate = async () => {
    setLoading(true);
    try {
      await withHealth("Study:GeneratePaper", async () => {
        const paper = await studyService.generatePaper(topic, difficulty, questionCount);
        setCurrentPaper(paper);
        setAnswers(new Array(paper.questions.length).fill(""));
        if (onClearContext) onClearContext();
      }, {
        onError: (err) => toast.error("Generation Failed", err.message),
        onSuccess: () => console.log("Paper generated successfully")
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      await withHealth("Study:SubmitAnswers", async () => {
        const res = await studyService.submitAnswers(currentPaper.id, currentPaper.questions, answers);
        setAnalysis(res);
        await profileService.recordActivity();
      }, {
        onError: (err) => toast.error("Submission Failed", err.message)
      });
    } finally {
      setLoading(false);
    }
  };

  const handleYoutubeSummary = async () => {
    if (!youtubeUrl) return;
    setLoading(true);
    try {
      await withHealth("Study:YoutubeSummary", async () => {
        const res = await studyService.summarizeYouTube(youtubeUrl);
        toast.success("Intelligence Extracted", `${res.flashcards.length} neural cards created.`);
        setShowYoutubeDialog(false);
        setYoutubeUrl("");
      }, {
        onError: (err) => toast.error("Transmission Interrupted", err.message)
      });
    } finally {
      setLoading(false);
    }
  };

  const renderQuestion = (q: any, idx: number) => {
    const isMCQ = q.type === 'MCQ';
    
    return (
      <div key={idx} className="space-y-4">
        <div className="flex items-start space-x-4">
          <span className="w-8 h-8 rounded-lg bg-[#3b82f6] flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-lg shadow-blue-500/20">
            {idx + 1}
          </span>
          <p className="text-xl font-bold text-[#E0E0E6] pt-1 leading-tight">{typeof q === 'string' ? q : q.text}</p>
        </div>
        <div className="pl-12">
          {isMCQ ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {q.options.map((opt: string, i: number) => (
                <button
                  key={i}
                  onClick={() => {
                    const newAnswers = [...answers];
                    newAnswers[idx] = opt;
                    setAnswers(newAnswers);
                  }}
                  className={cn(
                    "p-4 rounded-xl border text-left font-medium transition-all",
                    answers[idx] === opt 
                      ? "bg-blue-500/10 border-blue-500 text-white shadow-lg shadow-blue-500/5" 
                      : "bg-[#111116] border-[#26262B] text-[#6B7280] hover:border-[#3b82f6]/30"
                  )}
                >
                  <span className="mr-3 text-[10px] font-black text-blue-500 uppercase">{String.fromCharCode(65 + i)}</span>
                  {opt}
                </button>
              ))}
            </div>
          ) : (
            <textarea
              value={answers[idx]}
              onChange={(e) => {
                const newAnswers = [...answers];
                newAnswers[idx] = e.target.value;
                setAnswers(newAnswers);
              }}
              className="w-full bg-[#111116] border border-[#26262B] rounded-2xl p-6 h-40 focus:border-[#3b82f6] focus:ring-4 focus:ring-blue-500/10 outline-none transition-all text-lg font-medium placeholder-[#4B5563] text-white shadow-inner"
              placeholder="Type your answer and show your working steps..."
            />
          )}
        </div>
      </div>
    );
  };

  const [analysisMode, setAnalysisMode] = useState<"generate" | "upload">(initialContext?.mode || "generate");
  const [docContent, setDocContent] = useState("");

// Need to set workerSrc for pdf.js
pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const user = auth.currentUser;
    if (!file || !user) return;
    
    setLoading(true);
    try {
      // Storage Strategy: Upload file to Firebase Storage
      const fileRef = ref(storage, `users/${user.uid}/uploads/${Date.now()}_${file.name}`);
      await uploadBytes(fileRef, file);
      const fileUrl = await getDownloadURL(fileRef);
      console.log("File uploaded to:", fileUrl);

      // File Parsing Strategy: Extract text on client for immediate AI processing
      if (file.type === "text/plain") {
        const reader = new FileReader();
        reader.onload = (ev) => {
          setDocContent(ev.target?.result as string);
          toast.success("Artifact Cached", "Text data successfully ingested.");
        };
        reader.readAsText(file);
      } else if (file.type === "application/pdf") {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
        let text = "";
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          text += content.items.map((item: any) => item.str).join(" ") + "\n";
        }
        setDocContent(text);
        toast.success("PDF Cached", "Document successfully parsed.");
      } else if (file.name.endsWith('.docx') || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        setDocContent(result.value);
        toast.success("DOCX Cached", "Document successfully parsed.");
      } else {
         toast.error("Format Error", "We only support TXT, PDF, and DOCX formats.");
      }
    } catch (err: any) {
      toast.error("Parse Error", "Failed to extract text: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDocumentAnalysis = async () => {
    setLoading(true);
    try {
      await withHealth("Study:AnalyzeDoc", async () => {
        const paper = await studyService.generateFromDocument(docContent);
        setCurrentPaper(paper);
        setAnswers(new Array(paper.questions.length).fill(""));
        if (onClearContext) onClearContext();
      }, {
        onError: (err) => toast.error("Neural Breakdown Failed", err.message)
      });
    } finally {
      setLoading(false);
    }
  };

  if (currentPaper) {
    return (
      <div className="space-y-8 max-w-4xl mx-auto pb-20">
        <div className="flex items-center justify-between sticky top-0 bg-[#0A0A0C]/90 backdrop-blur-md py-4 z-10 border-b border-[#26262B] -mx-6 px-6 shadow-sm">
          <div>
            <h2 className="text-2xl font-light italic font-serif text-white">{currentPaper.topic}</h2>
            <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em] mt-1">
              {currentPaper.difficulty} Difficulty • {currentPaper.questions.length} Questions
            </p>
          </div>
          <div className="flex items-center space-x-4">
            <button 
              onClick={() => window.print()}
              className="text-[10px] font-bold text-[#3b82f6] hover:underline uppercase tracking-widest"
            >
              Export PDF
            </button>
            <button 
              onClick={() => setCurrentPaper(null)}
              className="text-xs font-bold text-[#6B7280] hover:text-red-500 transition-colors uppercase tracking-widest"
            >
              Cancel Session
            </button>
          </div>
        </div>

        <div className="space-y-12">
          {currentPaper.questions.map((q: any, idx: number) => renderQuestion(q, idx))}
        </div>

        <div className="pl-12 pt-8">
          <button
            onClick={handleSubmit}
            disabled={loading}
            className="w-full bg-[#3b82f6] text-white py-5 rounded-2xl font-bold text-sm uppercase tracking-[0.2em] hover:bg-blue-600 disabled:opacity-50 shadow-xl shadow-blue-500/20 transition-all active:scale-[0.98]"
          >
            {loading ? "Analyzing via Neural Engine..." : "Submit for Marking"}
          </button>
        </div>

        {analysis && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="pl-12 mt-12 space-y-6"
          >
            <div className="bg-[#111116] p-8 rounded-3xl border border-[#3b82f6]/20 shadow-lg shadow-blue-500/5">
              <div className="flex items-center space-x-2 text-[#3b82f6] mb-6">
                <Zap size={20} fill="currentColor" />
                <h3 className="font-bold uppercase tracking-[0.2em] text-[10px]">AI Analytical Feedback</h3>
              </div>
              <p className="text-xl font-medium text-[#E0E0E6] mb-8 leading-relaxed italic">{analysis.analysis}</p>
              
              {analysis.errors?.length > 0 && (
                <div className="space-y-4">
                  <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em]">Detailed Resolution</p>
                  {analysis.errors.map((err: any, k: number) => (
                    <div key={k} className="bg-[#1A1A20] p-6 rounded-2xl border border-[#26262B]">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center space-x-2">
                          <span className="px-2 py-0.5 bg-red-500/10 text-red-500 text-[10px] font-bold uppercase rounded border border-red-500/20">Question {err.questionIndex + 1}</span>
                          <span className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest ml-2">{err.errorType.replace('_', ' ')}</span>
                        </div>
                      </div>
                      <p className="text-[#E0E0E6] font-medium leading-relaxed">{err.correction}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto py-12 space-y-8">
      <div className="flex items-center justify-between mb-2">
         <div>
            <h2 className="text-4xl font-light italic font-serif text-white tracking-tight">Neural Workspace</h2>
            <p className="text-[#6B7280] font-medium tracking-wide">Establish a new study session via generation or breakdown.</p>
         </div>
         <button 
           onClick={() => setShowHistory(!showHistory)}
           className={cn(
             "flex items-center space-x-2 px-6 py-3 rounded-2xl border text-[10px] font-black uppercase tracking-widest transition-all",
             showHistory ? "bg-[#3b82f6] text-white border-transparent" : "bg-[#111116] border-[#26262B] text-[#6B7280] hover:border-[#3b82f6]/40"
           )}
         >
           <History size={14} />
           <span>Recent Artifacts</span>
         </button>
      </div>

      {/* Study Tools Row */}
      <div className="flex items-center space-x-3 overflow-x-auto pb-4 scrollbar-none">
        <a 
          href="https://notebooklm.google.com/" 
          target="_blank" 
          rel="noopener noreferrer"
          className="flex-shrink-0 flex items-center space-x-3 px-5 py-3 bg-[#111116] border border-[#26262B] rounded-2xl group hover:border-[#3b82f6]/40 transition-all shadow-sm"
        >
          <div className="w-8 h-8 rounded-lg bg-[#1A1A20] flex items-center justify-center text-[#6B7280] group-hover:text-[#3b82f6] transition-colors">
            <BookOpen size={16} />
          </div>
          <div>
            <p className="text-[10px] font-black uppercase text-[#E0E0E6] flex items-center">
              NotebookLM <ExternalLink size={10} className="ml-1 opacity-50" />
            </p>
            <p className="text-[8px] font-bold text-[#4B5563] uppercase tracking-tighter">External Node</p>
          </div>
        </a>
        
        <button 
          onClick={() => setShowYoutubeDialog(true)}
          className="flex-shrink-0 flex items-center space-x-3 px-5 py-3 bg-[#111116] border border-[#26262B] rounded-2xl group hover:border-red-500/40 transition-all shadow-sm"
        >
          <div className="w-8 h-8 rounded-lg bg-[#1A1A20] flex items-center justify-center text-[#6B7280] group-hover:text-red-500 transition-colors">
            <Youtube size={16} />
          </div>
          <div>
            <p className="text-[10px] font-black uppercase text-[#E0E0E6]">YT Summarizer</p>
            <p className="text-[8px] font-bold text-[#4B5563] uppercase tracking-tighter">Video Ingest</p>
          </div>
        </button>

        <button 
          onClick={() => setAnalysisMode("upload")}
          className="flex-shrink-0 flex items-center space-x-3 px-5 py-3 bg-[#111116] border border-[#26262B] rounded-2xl group hover:border-[#3b82f6]/40 transition-all shadow-sm"
        >
          <div className="w-8 h-8 rounded-lg bg-[#1A1A20] flex items-center justify-center text-[#6B7280] group-hover:text-[#3b82f6] transition-colors">
            <Paperclip size={16} />
          </div>
          <div>
            <p className="text-[10px] font-black uppercase text-[#E0E0E6]">Doc Agent</p>
            <p className="text-[8px] font-bold text-[#4B5563] uppercase tracking-tighter">Deconstruct Artifact</p>
          </div>
        </button>
      </div>

        <AnimatePresence>
          {showYoutubeDialog && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#0A0A0C]/80 backdrop-blur-md z-[100] flex items-center justify-center p-6"
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                className="bg-[#111116] border border-[#26262B] rounded-[40px] p-10 max-w-xl w-full shadow-2xl"
              >
                <div className="mb-8">
                  <h3 className="text-2xl font-light italic font-serif text-white">Neural Video Ingest</h3>
                  <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest mt-1">Extract conceptual flashcards from YouTube transmissions.</p>
                </div>
                
                <div className="space-y-6">
                  <div className="relative">
                    <input 
                      type="url" 
                      value={youtubeUrl}
                      onChange={(e) => setYoutubeUrl(e.target.value)}
                      placeholder="https://youtube.com/watch?v=..."
                      className="w-full bg-[#1A1A20] border border-[#26262B] rounded-2xl px-6 py-4 text-sm focus:border-red-500 outline-none text-white font-bold"
                    />
                    <Youtube size={18} className="absolute right-6 top-1/2 -translate-y-1/2 text-[#4B5563]" />
                  </div>
                  
                  <div className="p-6 bg-[#0A0A0C] border border-[#26262B] rounded-2xl">
                    <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em] mb-2">Process Parameters</p>
                    <ul className="space-y-2">
                      <li className="text-[10px] text-[#4B5563] flex items-center uppercase font-black tracking-tighter">
                        <Zap size={10} className="mr-2 text-red-500" /> Auto-extract core concepts
                      </li>
                      <li className="text-[10px] text-[#4B5563] flex items-center uppercase font-black tracking-tighter">
                        <Zap size={10} className="mr-2 text-red-500" /> Generate Q&A flashcards
                      </li>
                    </ul>
                  </div>
                </div>

                <div className="mt-10 flex space-x-4">
                  <button 
                    onClick={() => setShowYoutubeDialog(false)}
                    className="flex-1 px-8 py-4 bg-[#1A1A20] text-[#6B7280] rounded-2xl font-bold text-[10px] uppercase tracking-widest hover:text-white transition-all outline-none"
                  >
                    Abort
                  </button>
                  <button 
                    onClick={handleYoutubeSummary}
                    disabled={loading || !youtubeUrl}
                    className="flex-1 px-8 py-4 bg-red-600 text-white rounded-2xl font-bold text-[10px] uppercase tracking-widest hover:bg-red-500 disabled:opacity-50 transition-all shadow-lg shadow-red-600/20 outline-none"
                  >
                    {loading ? "Decrypting..." : "Synthesize Cards"}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showHistory && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="bg-[#111116] border border-[#26262B] rounded-[32px] p-8 grid grid-cols-1 md:grid-cols-2 gap-4">
               {history.length > 0 ? history.map((h, i) => (
                 <button 
                  key={i}
                  onClick={() => {
                    setCurrentPaper(h);
                    setAnswers(new Array(h.questions.length).fill(""));
                    setShowHistory(false);
                  }}
                  className="flex items-center p-4 bg-[#0A0A0C] border border-[#26262B] rounded-2xl text-left hover:border-[#3b82f6]/40 group transition-all"
                 >
                    <div className="w-10 h-10 rounded-xl bg-[#1A1A20] border border-[#26262B] flex items-center justify-center text-[#6B7280] group-hover:text-[#3b82f6] mr-4">
                       <FileText size={18} />
                    </div>
                    <div className="flex-1 min-w-0">
                       <p className="text-xs font-bold text-white truncate">{h.topic}</p>
                       <p className="text-[10px] text-[#4B5563] font-bold uppercase tracking-widest mt-0.5">{new Date(h.created_at).toLocaleDateString()}</p>
                    </div>
                    <ArrowRight size={14} className="text-[#26262B] group-hover:text-[#3b82f6] ml-2" />
                 </button>
               )) : (
                 <p className="col-span-2 text-center text-xs text-[#6B7280] py-4">No previous artifacts reconstructed.</p>
               )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="bg-[#111116] p-10 rounded-[40px] shadow-2xl border border-[#26262B]">
        <div className="mb-10 text-center">
          <div className="flex bg-[#0A0A0C] p-1 rounded-xl border border-[#26262B] w-fit mx-auto">
             <button 
               onClick={() => setAnalysisMode("generate")} 
               className={cn("px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all", analysisMode === 'generate' ? "bg-blue-600 text-white" : "text-[#6B7280]")}
             >
               Topic Query
             </button>
             <button 
               onClick={() => setAnalysisMode("upload")} 
               className={cn("px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all", analysisMode === 'upload' ? "bg-blue-600 text-white" : "text-[#6B7280]")}
             >
               Document Breakdown
             </button>
          </div>
        </div>

        {analysisMode === 'generate' ? (
          <div className="space-y-8">
            <div className="space-y-3">
              <label className="block text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em]">Target Topic</label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Backpropagation Fundamentals"
                className="w-full bg-[#1A1A20] border border-[#26262B] rounded-2xl p-4 focus:bg-[#1D1D23] focus:border-[#3b82f6] outline-none transition-all font-medium text-lg text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-3">
                <label className="block text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em]">Complexity</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full bg-[#1A1A20] border border-[#26262B] rounded-2xl p-4 focus:bg-[#1D1D23] focus:border-[#3b82f6] outline-none transition-all font-bold text-white appearance-none"
                >
                  <option value="easy">Elementary</option>
                  <option value="medium">Standard</option>
                  <option value="hard">Advanced</option>
                </select>
              </div>
              <div className="space-y-3">
                <label className="block text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em]">Matrix Size</label>
                <input
                  type="number"
                  value={questionCount || ''}
                  onChange={(e) => setQuestionCount(e.target.value === '' ? 0 : parseInt(e.target.value))}
                  className="w-full bg-[#1A1A20] border border-[#26262B] rounded-2xl p-4 focus:bg-[#1D1D23] focus:border-[#3b82f6] outline-none transition-all font-bold text-white"
                />
              </div>
            </div>

            <button
              onClick={handleGenerate}
              disabled={loading || !topic}
              className="w-full bg-[#3b82f6] text-white py-5 rounded-2xl font-bold text-sm uppercase tracking-[0.2em] hover:bg-blue-600 transition-all shadow-xl shadow-blue-500/20 disabled:opacity-50 mt-4 active:scale-[0.98]"
            >
              {loading ? "Initializing..." : "Generate Neural Paper"}
            </button>
          </div>
        ) : (
          <div className="space-y-8">
             <div className="space-y-4">
                <div className="flex items-center justify-between">
                   <label className="block text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em]">Neural Ingest</label>
                   <div className="flex items-center space-x-4">
                      <label className="cursor-pointer flex items-center space-x-2 text-[10px] font-black uppercase text-[#3b82f6] hover:text-blue-400 transition-colors">
                         <Upload size={14} />
                         <span>Upload (PDF, DOCX, TXT)</span>
                         <input 
                           type="file" 
                           accept=".txt,.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" 
                           onChange={handleFileUpload} 
                           className="hidden" 
                         />
                      </label>
                   </div>
                </div>
                <textarea
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                  placeholder="Paste your notes or document text here for AI breakdown..."
                  className="w-full bg-[#1A1A20] border border-[#26262B] rounded-2xl p-6 h-64 focus:bg-[#1D1D23] focus:border-[#3b82f6] outline-none transition-all font-medium text-white shadow-inner"
                />
                <p className="text-[10px] text-[#4B5563] font-bold uppercase tracking-widest italic text-center">AI Core will autonomously decompose text into structured questions.</p>
             </div>
             <button
                onClick={handleDocumentAnalysis}
                disabled={loading || !docContent}
                className="w-full bg-[#3b82f6] text-white py-5 rounded-2xl font-bold text-sm uppercase tracking-[0.2em] hover:bg-blue-600 transition-all shadow-xl shadow-blue-500/20 disabled:opacity-50 mt-4 active:scale-[0.98]"
              >
                {loading ? "Analyzing..." : "Deconstruct Artifact"}
              </button>
          </div>
        )}
      </div>
    </div>
  );
};
