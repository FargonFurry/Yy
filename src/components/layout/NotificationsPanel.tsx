import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  X, 
  Check, 
  Trash2, 
  Info, 
  Zap, 
  UserPlus, 
  MessageSquare,
  AlertCircle,
  Brain,
  Calendar,
  BarChart3
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { notificationService, AppNotification } from '@/src/services/notifications';
import { cn } from '@/src/lib/utils';
import { withHealth } from '@/src/lib/health';

interface NotificationsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({ isOpen, onClose }) => {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      await withHealth("Notifications:Fetch", async () => {
        const data = await notificationService.getNotifications();
        setNotifications(data);
      }, { silent: true });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) fetchNotifications();
  }, [isOpen]);

  const handleMarkAsRead = async (id: string) => {
    await notificationService.markAsRead(id);
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const handleDelete = async (id: string) => {
    await notificationService.deleteNotification(id);
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const handleClearAll = async () => {
    await notificationService.clearAll();
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const handleDismissAll = async () => {
    if (!window.confirm("Purge all notification signals?")) return;
    await notificationService.dismissAll();
    setNotifications([]);
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'success': return <Zap className="text-green-500" size={16} />;
      case 'warning': return <AlertCircle className="text-yellow-500" size={16} />;
      case 'error': return <AlertCircle className="text-red-500" size={16} />;
      case 'social': return <UserPlus className="text-blue-500" size={16} />;
      case 'study': return <Zap className="text-[#3b82f6]" size={16} />;
      case 'ai': return <Brain className="text-purple-500" size={16} />;
      case 'planner': return <Calendar className="text-orange-500" size={16} />;
      case 'report': return <BarChart3 className="text-pink-500" size={16} />;
      default: return <Info className="text-gray-400" size={16} />;
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
          />
          <motion.div 
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-[#0A0A0C] border-l border-[#26262B] z-[101] shadow-2xl flex flex-col pt-safe"
          >
            <div className="p-8 border-b border-[#26262B] flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <Bell className="text-[#3b82f6]" size={20} />
                <h2 className="text-xl font-light italic font-serif text-white tracking-tight">Neural Alerts</h2>
              </div>
              <div className="flex items-center space-x-2">
                <button 
                  onClick={handleClearAll}
                  className="p-2 text-[#6B7280] hover:text-white transition-colors"
                  title="Mark all as read"
                >
                  <Check size={18} />
                </button>
                <button 
                  onClick={handleDismissAll}
                  className="p-2 text-[#6B7280] hover:text-red-500 transition-colors"
                  title="Purge all notifications"
                >
                  <Trash2 size={18} />
                </button>
                <button 
                  onClick={onClose}
                  className="p-2 text-[#6B7280] hover:text-white transition-colors"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {loading ? (
                 <div className="space-y-4 animate-pulse">
                    {[1,2,3].map(i => (
                      <div key={i} className="h-24 bg-[#111116] rounded-2xl border border-[#26262B]"></div>
                    ))}
                 </div>
              ) : notifications.length > 0 ? (
                notifications.map((n) => (
                  <motion.div 
                    key={n.id}
                    layoutId={n.id}
                    className={cn(
                      "p-4 rounded-2xl border transition-all relative group",
                      n.read ? "bg-[#111116]/50 border-[#26262B]" : "bg-[#111116] border-[#3b82f6]/30 shadow-lg shadow-blue-500/5"
                    )}
                  >
                    {!n.read && (
                      <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-[#3b82f6] rounded-full shadow-sm shadow-[#3b82f6]"></div>
                    )}
                    <div className="flex items-start space-x-4">
                      <div className="mt-1">{getIcon(n.type)}</div>
                      <div className="flex-1">
                        <h4 className={cn("text-sm font-bold mb-1", n.read ? "text-[#E0E0E6]" : "text-white")}>{n.title}</h4>
                        <p className="text-xs text-[#6B7280] leading-relaxed italic">{n.message}</p>
                        <div className="mt-3 flex items-center justify-between">
                          <span className="text-[10px] font-mono text-[#4B5563]">{new Date(n.created_at).toLocaleTimeString()}</span>
                          {!n.read && (
                            <button 
                              onClick={() => handleMarkAsRead(n.id)}
                              className="text-[10px] font-black uppercase tracking-widest text-[#3b82f6] hover:underline"
                            >
                              Acknowledge
                            </button>
                          )}
                          {n.read && (
                            <button 
                              onClick={() => handleDelete(n.id)}
                              className="p-1 text-[#4B5563] hover:text-red-500 transition-colors"
                              title="Dismiss"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center opacity-20 space-y-4">
                   <Bell size={64} />
                   <p className="text-[10px] font-bold uppercase tracking-[0.3em]">No active signals in stream</p>
                </div>
              )}
            </div>

            <div className="p-8 border-t border-[#26262B] bg-[#111116]/30">
               <p className="text-[10px] text-[#4B5563] text-center font-bold uppercase tracking-widest leading-loose">
                 Synchronizing neural alerts from cross-grid activities. <br/>
                 Latency: Nominal • Protocol: Active
               </p>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
