import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ShieldAlert, X } from 'lucide-react';
import { toast } from '../ui/StatusToasts';

export const AdminAuthModal: React.FC<{ isOpen: boolean; onClose: () => void; onVerify: (token: string) => void }> = ({ isOpen, onClose, onVerify }) => {
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const response = await fetch('/api/admin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      if (response.ok) {
        const { token } = await response.json();
        onVerify(token);
        // Store just the token to use it in requests
        localStorage.setItem('admin_token', token);
        onClose();
        setPassword("");
      } else {
        toast.error("Access Denied", "Invalid administration credentials.");
      }
    } catch (e) {
      toast.error("Auth Failure", "Could not verify credentials.");
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[200] flex items-center justify-center p-6">
      <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="bg-[#111116] border border-[#26262B] rounded-[40px] p-10 max-w-sm w-full">
        <div className="flex items-center justify-between mb-8">
           <h3 className="text-xl font-bold text-white flex items-center"><ShieldAlert className="mr-2 text-red-500" /> Administrative Access</h3>
           <button onClick={onClose} className="p-2 hover:bg-[#1A1A20] rounded-full"><X size={18} /></button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
           <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter Admin Password" className="w-full bg-[#0A0A0C] border border-[#26262B] p-4 rounded-2xl text-white outline-none focus:border-red-500" />
           <button type="submit" disabled={loading} className="w-full py-4 bg-red-600 text-white rounded-2xl font-bold">Authenticate</button>
        </form>
      </motion.div>
    </div>
  );
};
