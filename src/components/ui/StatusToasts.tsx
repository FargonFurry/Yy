/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertCircle, CheckCircle, Info, X } from 'lucide-react';
import { cn } from '@/src/lib/utils';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}

export const StatusToasts: React.FC = () => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const handleError = (e: any) => {
      const { action, error } = e.detail;
      const message = typeof error === 'string' ? error : error?.message || "Operation drifted from baseline integrity.";
      addToast({
         type: 'error',
         title: `Neural Exception: ${action}`,
         message
      });
    };

    const handleSuccess = (e: any) => {
      const { title, message } = e.detail;
      addToast({ type: 'success', title: title || 'Confirmed', message });
    };

    window.addEventListener('health-error' as any, handleError);
    window.addEventListener('health-success' as any, handleSuccess);
    
    return () => {
      window.removeEventListener('health-error' as any, handleError);
      window.removeEventListener('health-success' as any, handleSuccess);
    };
  }, []);

  const addToast = (toast: Omit<ToastMessage, 'id'>) => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts(prev => [...prev, { ...toast, id }]);
    setTimeout(() => {
      removeToast(id);
    }, 5000);
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  return (
    <div className="fixed bottom-12 right-8 z-[100] flex flex-col items-end space-y-4 pointer-events-none">
      <AnimatePresence>
        {toasts.map(toast => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, x: 20, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 20, scale: 0.9 }}
            className={cn(
              "pointer-events-auto p-4 rounded-2xl border shadow-2xl min-w-[280px] max-w-sm flex items-start space-x-4",
              toast.type === 'error' ? "bg-red-500/10 border-red-500/20 text-red-500 shadow-red-500/10" :
              toast.type === 'success' ? "bg-green-500/10 border-green-500/20 text-green-500 shadow-green-500/10" :
              "bg-[#111116] border-[#26262B] text-[#E0E0E6]"
            )}
          >
            <div className="mt-0.5">
              {toast.type === 'error' ? <AlertCircle size={18} /> :
               toast.type === 'success' ? <CheckCircle size={18} /> :
               <Info size={18} />}
            </div>
            <div className="flex-1">
              <h4 className="text-xs font-bold uppercase tracking-widest leading-tight">{toast.title}</h4>
              {toast.message && <p className="text-[10px] opacity-70 mt-1 font-medium">{toast.message}</p>}
            </div>
            <button 
              onClick={() => removeToast(toast.id)}
              className="p-1 hover:bg-white/5 rounded-lg transition-colors opacity-40 hover:opacity-100"
            >
              <X size={14} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};

export const toast = {
  success: (title: string, message?: string) => window.dispatchEvent(new CustomEvent('health-success', { detail: { title, message } })),
  error: (action: string, error: any) => window.dispatchEvent(new CustomEvent('health-error', { detail: { action, error } }))
};
