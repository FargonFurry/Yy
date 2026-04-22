import React, { useState, useEffect, useRef } from 'react';
import { 
  Send,
  BookOpen,
  ChevronRight,
  ChevronLeft,
  Sparkles
} from 'lucide-react';
import { aiService } from '@/src/services/ai';
import { cn } from '@/src/lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { withHealth } from '@/src/lib/health';

interface AIAssistantProps {
  isOpen: boolean;
  onToggle: () => void;
}

export const AIAssistant: React.FC<AIAssistantProps> = ({ isOpen, onToggle }) => {
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    
    const userMsg = { role: "user", content: input };
    const newMessages = [...messages, userMsg];
    
    setMessages(newMessages);
    setInput("");
    setLoading(true);

    try {
      await withHealth("AI:ChatResponse", async () => {
        const response = await aiService.getChatResponse(newMessages);
        setMessages(prev => [...prev, { 
          role: "assistant", 
          content: response.text || response || "No response generated."
        }]);
      }, {
        onError: (error) => {
          setMessages(prev => [...prev, { 
            role: "assistant", 
            content: "Neural Uplink Interrupted: " + error.message 
          }]);
        },
        silent: true // Don't show toast for every chat error, we show it in the UI
      });
    } finally {
      setLoading(false);
    }
  };

  const handleFlush = () => {
    if (window.confirm("Terminate all active neural context?")) {
      setMessages([]);
    }
  };

  return (
    <div className={cn("flex flex-col h-full bg-[#0F0F12] relative", !isOpen && "w-12 transition-all duration-300")}>
      <button 
        onClick={onToggle}
        className={cn(
          "absolute left-[-24px] top-1/2 -translate-y-1/2 w-8 h-16 bg-[#26262B] border border-[#3b82f6]/20 rounded-l-2xl flex items-center justify-center text-[#3b82f6] z-[60] hover:bg-[#3b82f6] hover:text-white transition-all shadow-xl shadow-black/50 group/btn",
          isOpen ? "opacity-100" : "opacity-100 hover:w-10"
        )}
      >
        {isOpen ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        <div className="absolute inset-0 bg-[#3b82f6] opacity-0 group-hover/btn:opacity-10 blur-xl rounded-full transition-opacity"></div>
      </button>

      {/* Main Drawer Content - Only visible when isOpen */}
      <div className={cn(
        "flex flex-col h-full bg-[#0F0F12] transition-all duration-300",
        isOpen ? "opacity-100 visible" : "opacity-0 invisible pointer-events-none"
      )}>
        <div className="px-6 py-4 border-b border-[#26262B] flex items-center justify-between bg-[#111116]/50">
          <div className="flex items-center space-x-3">
              <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center text-[#3b82f6] border border-blue-500/20">
                <Sparkles size={16} />
              </div>
              <div>
                <span className="text-[10px] font-black text-white uppercase tracking-widest block">Neural Brain</span>
                <span className="text-[8px] text-[#10b981] uppercase font-bold tracking-widest flex items-center">
                  <span className="w-1 h-1 bg-[#10b981] rounded-full mr-1 animate-pulse"></span>
                  Active
                </span>
              </div>
            </div>
            <button 
              onClick={handleFlush}
              className="text-[10px] font-black text-[#6B7280] hover:text-white uppercase tracking-widest transition-colors"
            >
              Flush
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-6 scroll-smooth scrollbar-thin scrollbar-thumb-[#26262B]">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-center space-y-4 opacity-10">
                <BookOpen size={48} className="text-[#3b82f6]" />
                <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-white">Initialize Dialogue</p>
              </div>
            )}
            {messages.map((msg, idx) => (
              <motion.div 
                key={idx} 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn("flex", msg.role === "user" ? "justify-end" : "justify-start")}
              >
                <div className={cn(
                  "max-w-[90%] p-4 rounded-2xl text-xs font-medium border relative",
                  msg.role === "user" 
                    ? "bg-[#3b82f6] text-white border-transparent rounded-tr-none shadow-lg shadow-blue-500/10" 
                    : "bg-[#1A1A20] text-[#E0E0E6] border-[#26262B] rounded-tl-none italic"
                )}>
                  {msg.content}
                </div>
              </motion.div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-[#1A1A20] p-4 rounded-2xl rounded-tl-none border border-[#26262B] flex space-x-1 uppercase text-[8px] font-bold tracking-widest text-[#3b82f6]">
                  <span className="animate-bounce">.</span>
                  <span className="animate-bounce [animation-delay:0.2s]">.</span>
                  <span className="animate-bounce [animation-delay:0.4s]">.</span>
                </div>
              </div>
            )}
          </div>

          <div className="p-4 bg-[#0A0A0C] border-t border-[#26262B]">
            <div className="relative flex items-center">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSend()}
                placeholder="Transmit query..."
                className="w-full bg-[#1A1A20] border border-[#26262B] rounded-2xl pl-6 pr-14 py-4 text-xs font-bold focus:bg-[#1D1D23] focus:border-[#3b82f6] outline-none transition-all text-white placeholder-[#4B5563]"
              />
              <button 
                onClick={handleSend}
                disabled={loading}
                className="absolute right-2 p-2 bg-[#3b82f6] text-white rounded-xl hover:bg-blue-600 transition-all shadow-lg shadow-blue-500/20 disabled:opacity-50"
              >
                <Send size={18} />
              </button>
            </div>
          </div>
      </div>
    </div>
  );
};
