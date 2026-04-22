import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { auth, db } from '@/src/services/firebase';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { setDoc, doc, getDoc } from 'firebase/firestore';
import { withHealth } from '@/src/lib/health';
import { toast } from '@/src/components/ui/StatusToasts';
import { Shield, Eye, EyeOff } from 'lucide-react';
import { cn } from '@/src/lib/utils';

export const Auth: React.FC = () => {
  const [mode, setMode] = useState<"login" | "register" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [adminSecret, setAdminSecret] = useState("");

  const getPasswordStrength = (p: string) => {
    if (!p) return 0;
    let s = 0;
    if (p.length > 8) s += 25;
    if (/[A-Z]/.test(p)) s += 25;
    if (/[0-9]/.test(p)) s += 25;
    if (/[^A-Za-z0-9]/.test(p)) s += 25;
    return s;
  };

  const strength = getPasswordStrength(password);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const userRef = doc(db, 'users', result.user.uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          email: result.user.email,
          display_name: result.user.displayName,
          role: 'student'
        });
      }
      toast.success("Identity Established", "Logging in...");
    } catch (err: any) {
      toast.error("Google Authentication Error", err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (mode === "register" && password !== confirmPassword) {
      toast.error("Validation Error", "Passwords do not match.");
      return;
    }

    if (mode === "register" && strength < 50) {
      toast.error("Security Warning", "Password is too weak. Aim for 50%+ strength.");
      return;
    }

    setLoading(true);
    try {
      await withHealth(`Auth:${mode}`, async () => {
        if (mode === "login") {
          await signInWithEmailAndPassword(auth, email, password);
        } else if (mode === "register") {
          const userCredential = await createUserWithEmailAndPassword(auth, email, password);
          await setDoc(doc(db, 'users', userCredential.user.uid), {
            email,
            display_name: displayName,
            role: adminSecret === 'Coolkids@2026' ? 'admin' : 'student'
          });
          toast.success("Identity Established", "Logging in...");
        } else if (mode === "reset") {
          await sendPasswordResetEmail(auth, email);
          toast.success("Recovery Signal Sent", "Check your email for reset instructions.");
          setMode("login");
        }
      }, {
        onError: (err: any) => {
          let msg = err.message;
          if (msg.includes('auth/operation-not-allowed')) {
            msg = "Email/Password sign-in is not enabled. Please enable 'Email/Password' in the Firebase Console (Authentication > Sign-in method), or use Google Sign-In.";
          } else if (msg.includes('auth/invalid-credential')) {
            msg = "Invalid email or master password. Please verify your identity credentials.";
          }
          toast.error("Authentication Error", msg);
        }
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0A0A0C] p-4 font-sans text-[#E0E0E6]">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-[#111116] p-10 rounded-[40px] shadow-2xl border border-[#26262B] w-full max-w-md relative overflow-hidden"
      >
        <div className="text-center mb-10 relative z-10">
          <div className="w-16 h-16 bg-[#3b82f6] rounded-2xl mx-auto mb-6 flex items-center justify-center font-bold text-2xl text-white shadow-xl shadow-blue-500/20">S</div>
          <h1 className="text-4xl font-black tracking-tighter italic text-white flex items-center justify-center space-x-2">
             <span>StudyHub</span>
             <span className="text-xs not-italic bg-blue-500/10 px-2 py-0.5 rounded text-[#3b82f6] tracking-widest uppercase">v2.4</span>
          </h1>
          <p className="text-[#6B7280] font-bold mt-2 uppercase tracking-widest text-[10px]">AI Neural Learning Interface</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 relative z-10">
          {mode === "login" && (
            <button 
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full bg-[#1A1A20] border border-[#26262B] text-white py-5 rounded-2xl font-black text-sm uppercase tracking-[0.2em] hover:bg-[#26262B] transition disabled:opacity-50 active:scale-[0.98] flex items-center justify-center space-x-3"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24"><path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
              <span>Continue with Google</span>
            </button>
          )}

          {mode === "register" && (
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="space-y-2">
                <label className="block text-[10px] font-black text-[#6B7280] uppercase tracking-widest">Display Name</label>
                <input 
                  type="text" 
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full border border-[#26262B] bg-[#0A0A0C] rounded-2xl p-4 focus:bg-[#111116] focus:border-[#3b82f6] outline-none transition-all font-bold text-white shadow-inner" 
                />
              </div>
              <div className="space-y-2">
                <label className="block text-[10px] font-black text-[#6B7280] uppercase tracking-widest">Admin Secret (Optional)</label>
                <input 
                  type="password" 
                  value={adminSecret}
                  onChange={(e) => setAdminSecret(e.target.value)}
                  placeholder="Only for staff"
                  className="w-full border border-[#26262B] bg-[#0A0A0C] rounded-2xl p-4 focus:bg-[#111116] focus:border-[#3b82f6] outline-none transition-all font-bold text-white placeholder-[#26262B] shadow-inner" 
                />
              </div>
            </motion.div>
          )}

          <div className="space-y-2">
            <label className="block text-[10px] font-black text-[#6B7280] uppercase tracking-widest">Email Address</label>
            <input 
              type="email" 
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border border-[#26262B] bg-[#0A0A0C] rounded-2xl p-4 focus:bg-[#111116] focus:border-[#3b82f6] outline-none transition-all font-bold text-white shadow-inner" 
            />
          </div>

          {mode !== "reset" && (
            <div className="space-y-4">
              <div className="space-y-2 relative">
                <label className="block text-[10px] font-black text-[#6B7280] uppercase tracking-widest">Master Password</label>
                <div className="relative">
                  <input 
                    type={showPassword ? "text" : "password"} 
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full border border-[#26262B] bg-[#0A0A0C] rounded-2xl p-4 pr-12 focus:bg-[#111116] focus:border-[#3b82f6] outline-none transition-all font-bold text-white shadow-inner" 
                  />
                  <button 
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-white transition-colors"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                
                {mode === "register" && password && (
                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-[8px] font-black uppercase tracking-widest text-[#6B7280]">
                      <span>Strength</span>
                      <span className={cn(strength >= 75 ? "text-green-500" : strength >= 50 ? "text-[#3b82f6]" : "text-orange-500")}>
                        {strength >= 75 ? "Optimal" : strength >= 50 ? "Stable" : "Weak"}
                      </span>
                    </div>
                    <div className="h-1 w-full bg-[#1A1A20] rounded-full overflow-hidden">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${strength}%` }}
                        className={cn("h-full transition-colors", strength >= 75 ? "bg-green-500" : strength >= 50 ? "bg-[#3b82f6]" : "bg-orange-500")}
                      />
                    </div>
                  </div>
                )}
              </div>

              {mode === "register" && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="space-y-2">
                  <label className="block text-[10px] font-black text-[#6B7280] uppercase tracking-widest">Confirm Password</label>
                  <input 
                    type="password" 
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={cn(
                      "w-full border bg-[#0A0A0C] rounded-2xl p-4 focus:bg-[#111116] outline-none transition-all font-bold text-white shadow-inner",
                      confirmPassword && password !== confirmPassword ? "border-red-500/50" : "border-[#26262B] focus:border-[#3b82f6]"
                    )} 
                  />
                </motion.div>
              )}
            </div>
          )}

          <button 
            type="submit" 
            disabled={loading}
            className="w-full bg-[#3b82f6] text-white py-5 rounded-2xl font-black text-sm uppercase tracking-[0.2em] hover:bg-blue-600 transition shadow-xl shadow-blue-500/10 disabled:opacity-50 active:scale-[0.98] flex items-center justify-center space-x-2"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <Shield size={16} />
                <span>{mode === "login" ? "Initialize Logic" : mode === "register" ? "Create Entity" : "Reset Frequency"}</span>
              </>
            )}
          </button>
        </form>

        <div className="mt-8 flex flex-col items-center space-y-4 relative z-10">
          <button 
            onClick={() => setMode(mode === "login" ? "register" : "login")}
            className="text-[#6B7280] text-[10px] font-black uppercase tracking-widest hover:text-[#3b82f6] transition-colors"
          >
            {mode === "login" ? "Established identity missing? Register Access" : "Identity confirmed? Confirm access"}
          </button>
          
          {mode === "login" && (
            <button 
              onClick={() => setMode("reset")}
              className="text-[#6B7280] text-[10px] font-black uppercase tracking-widest hover:text-[#3b82f6] transition-colors"
            >
              Lost master key? Reset neural bridge
            </button>
          )}

          {mode === "reset" && (
            <button 
              onClick={() => setMode("login")}
              className="text-[#6B7280] text-[10px] font-black uppercase tracking-widest hover:text-[#3b82f6] transition-colors"
            >
              Return to primary uplink
            </button>
          )}
        </div>

        <div className="absolute right-[-40px] top-[-40px] w-64 h-64 bg-[#3b82f6] opacity-[0.03] rounded-full blur-[100px]"></div>
      </motion.div>
    </div>
  );
};
