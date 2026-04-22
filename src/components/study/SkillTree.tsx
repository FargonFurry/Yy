import React, { useState, useEffect, useRef } from 'react';
import { 
  ZoomIn, 
  ZoomOut,
  Lock,
  Zap,
  Target
} from 'lucide-react';
import { auth, db } from '@/src/services/firebase';
import { collection, getDocs, query, where, setDoc, doc } from 'firebase/firestore';
import { withHealth } from '@/src/lib/health';
import { cn } from '@/src/lib/utils';
import { motion, AnimatePresence } from 'motion/react';

interface Node {
  id: string;
  x: number;
  y: number;
  title: string;
  description: string;
  mastery: number;
  prerequisites: string[];
  style?: string;
}

interface SkillTreeProps {
  onNavigateToStudy: (context: any) => void;
}

export const SkillTree: React.FC<SkillTreeProps> = ({ onNavigateToStudy }) => {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [loading, setLoading] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await withHealth("SkillTree:Fetch", async () => {
          const user = auth.currentUser;
          if (!user || !active) return;
          
          let topicsSnap = await getDocs(collection(db, 'topics'));
          
          if (topicsSnap.empty) {
             const defaultTopics = [
                 { id: 't1', title: 'Calculus I', description: 'Limits, derivatives, and integrals.', prerequisites: [] },
                 { id: 't2', title: 'Calculus II', description: 'Advanced integration and series.', prerequisites: ['t1'] },
                 { id: 't3', title: 'Physics: Mechanics', description: 'Kinematics, forces, and energy.', prerequisites: ['t1'] },
                 { id: 't4', title: 'Linear Algebra', description: 'Vectors, matrices, and transformations.', prerequisites: [] },
                 { id: 't5', title: 'Physics: Electromagnetism', description: 'Electric fields, magnetic fields, and circuits.', prerequisites: ['t2', 't3'] },
                 { id: 't6', title: 'Computer Science 101', description: 'Intro to algorithmic thinking and code structure.', prerequisites: [] },
                 { id: 't7', title: 'Data Structures', description: 'Arrays, Lists, Trees, and Graphs.', prerequisites: ['t6'] }
             ];
             for (const t of defaultTopics) {
                 await setDoc(doc(db, 'topics', t.id), {
                    title: t.title,
                    description: t.description,
                    prerequisites: t.prerequisites
                 });
             }
             topicsSnap = await getDocs(collection(db, 'topics'));
          }

          const progressQuery = query(collection(db, 'topic_progress'), where('user_id', '==', user.uid));
          const progressSnap = await getDocs(progressQuery);
          
          if (!active) return;
          
          const topics = topicsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
          const progress = progressSnap.docs.map(doc => doc.data());
          
          const mappedNodes: Node[] = (topics as any[]).map((t, i) => ({
            id: t.id,
            x: (i % 3) * 300 + 100,
            y: Math.floor(i / 3) * 200 + 100,
            title: t.title,
            description: t.description,
            mastery: progress.find(p => p.topic_id === t.id)?.mastery_percentage || 0,
            prerequisites: t.prerequisites || []
          }));
          
          setNodes(mappedNodes);
        }, { silent: true });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.target !== containerRef.current) return;
    const startX = e.clientX - offset.x;
    const startY = e.clientY - offset.y;
    
    const onMouseMove = (moveEvent: MouseEvent) => {
      setOffset({
        x: moveEvent.clientX - startX,
        y: moveEvent.clientY - startY
      });
    };
    
    const onMouseUp = () => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };
    
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  };

  if (loading) {
    return (
      <div className="h-full w-full flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-[#3b82f6] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100vh-200px)] border border-[#26262B] bg-[#0A0A0C] rounded-[40px] overflow-hidden group select-none">
      {/* Background Grid */}
      <div 
        className="absolute inset-0 opacity-[0.05]" 
        style={{ 
          backgroundImage: 'radial-gradient(#3b82f6 1px, transparent 1px)', 
          backgroundSize: '30px 30px',
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
          transformOrigin: '0 0'
        }} 
      />

      {/* Control UI */}
      <div className="absolute top-6 left-6 z-20 space-y-4">
        <div>
          <h2 className="text-xl font-bold text-white italic font-serif">Neural Nodes</h2>
          <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest">Global Taxonomy View</p>
        </div>
        <div className="flex bg-[#111116] border border-[#26262B] rounded-xl p-1 shadow-2xl">
           <button onClick={() => setZoom(z => Math.min(z + 0.1, 2))} className="p-2 text-[#6B7280] hover:text-[#3b82f6] transition-colors"><ZoomIn size={18} /></button>
           <button onClick={() => setZoom(z => Math.max(z - 0.1, 0.5))} className="p-2 text-[#6B7280] hover:text-[#3b82f6] transition-colors"><ZoomOut size={18} /></button>
        </div>
      </div>

      {/* The Graph Canvas */}
      <div 
        ref={containerRef}
        onMouseDown={handleMouseDown}
        className="w-full h-full cursor-grab active:cursor-grabbing relative"
      >
        <div 
          style={{ 
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
            transformOrigin: '0 0'
          }}
          className="transition-transform duration-75"
        >
          {/* Edges (Lines) */}
          <svg className="absolute inset-0 pointer-events-none" style={{ width: 3000, height: 3000 }}>
            {nodes.map(node => node.prerequisites.map(preId => {
              const prev = nodes.find(n => n.id === preId);
              if (!prev) return null;
              return (
                <line 
                  key={`${node.id}-${preId}`}
                  x1={prev.x + 100} y1={prev.y + 50}
                  x2={node.x + 100} y2={node.y + 50}
                  stroke={node.mastery > 0 ? "#3b82f6" : "#26262B"}
                  strokeWidth="1"
                  strokeDasharray={node.mastery > 0 ? "none" : "4 4"}
                  opacity={node.mastery > 0 ? 0.3 : 0.1}
                />
              );
            }))}
          </svg>

          {/* Nodes */}
          {nodes.map(node => {
            const isLocked = node.prerequisites.some(pid => 
              (nodes.find(n => n.id === pid)?.mastery || 0) < 70
            );

            return (
              <motion.div
                key={node.id}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                onClick={() => setSelectedNode(node)}
                style={{ left: node.x, top: node.y }}
                className={cn(
                  "absolute w-48 p-4 rounded-2xl border transition-all cursor-pointer group/node",
                  selectedNode?.id === node.id 
                    ? "bg-[#1D1D23] border-[#3b82f6] shadow-lg shadow-blue-500/20" 
                    : isLocked 
                      ? "bg-[#0A0A0C]/50 border-[#26262B] opacity-40 grayscale"
                      : "bg-[#111116] border-[#26262B] hover:border-[#3b82f6]/40"
                )}
              >
                <div className="flex justify-between items-start mb-3">
                  <div className={cn(
                    "w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold text-xs shadow-inner",
                    node.style === 'blue' ? "bg-blue-500" : isLocked ? "bg-[#26262B]" : "bg-[#3b82f6]/20 text-[#3b82f6]"
                  )}>
                    {isLocked ? <Lock size={12} /> : <Zap size={12} fill="currentColor" />}
                  </div>
                  <span className="text-[10px] font-black text-[#6B7280]">{node.mastery}%</span>
                </div>
                <h4 className="text-white text-xs font-bold truncate leading-tight">{node.title}</h4>
                <div className="mt-3 w-full bg-[#1A1A20] h-1 rounded-full overflow-hidden">
                   <div 
                     className="bg-[#3b82f6] h-full transition-all duration-1000" 
                     style={{ width: `${node.mastery}%` }} 
                   />
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Node Details Overlay */}
      <AnimatePresence>
        {selectedNode && (
          <motion.div 
            initial={{ x: 300 }}
            animate={{ x: 0 }}
            exit={{ x: 300 }}
            className="absolute top-0 right-0 w-80 h-full bg-[#0F0F12] border-l border-[#26262B] z-30 p-8 flex flex-col"
          >
            <button onClick={() => setSelectedNode(null)} className="absolute top-6 right-6 text-[#6B7280] hover:text-white transition-colors">
              <Zap size={18} />
            </button>
            <div className="flex-1 space-y-8">
              <div>
                <span className="text-[10px] font-black text-[#3b82f6] uppercase tracking-[0.3em]">Node Metadata</span>
                <h3 className="text-2xl font-bold text-white mt-2 leading-tight">{selectedNode.title}</h3>
              </div>
              <p className="text-sm text-[#6B7280] leading-relaxed">{selectedNode.description || "Experimental knowledge node detected. Synchronize to unlock further insights."}</p>
              
              <div className="space-y-3">
                 <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-[#6B7280]">
                    <span>Mastery Level</span>
                    <span>Rank: {selectedNode.mastery >= 90 ? "Omega" : selectedNode.mastery >= 70 ? "Beta" : "Delta"}</span>
                 </div>
                 <div className="h-2 w-full bg-[#1A1A20] rounded-full overflow-hidden border border-[#26262B]">
                    <div className="bg-[#3b82f6] h-full shadow-lg shadow-blue-500/50" style={{ width: `${selectedNode.mastery}%` }} />
                 </div>
              </div>

              <div className="p-4 bg-[#111116] rounded-2xl border border-[#26262B] border-dashed">
                 <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest mb-3">Linked Dependencies</p>
                 <div className="flex flex-wrap gap-2">
                    {selectedNode.prerequisites.map(pid => (
                      <span key={pid} className="px-2 py-1 bg-[#1A1A20] rounded text-[8px] font-bold text-white uppercase border border-[#26262B]">
                        {nodes.find(n => n.id === pid)?.title || pid}
                      </span>
                    ))}
                    {selectedNode.prerequisites.length === 0 && <span className="text-[8px] font-bold text-[#4B5563] uppercase italic">Root Entry Point</span>}
                 </div>
              </div>
            </div>
            <button 
              onClick={() => onNavigateToStudy({ topic: selectedNode.title })}
              className="w-full bg-[#3b82f6] text-white py-4 rounded-2xl font-bold text-xs uppercase tracking-[0.2em] shadow-xl shadow-blue-500/10 hover:bg-blue-600 transition-all flex items-center justify-center space-x-2"
            >
               <Target size={16} />
               <span>Initiate Uplink</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
