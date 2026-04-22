import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut,
  User
} from 'firebase/auth';
import { auth } from './firebase';

export const authService = {
  async signInWithGoogle(): Promise<{ user: User | null; error: string | null }> {
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      return { user: result.user, error: null };
    } catch (e: any) {
      return { user: null, error: e.message };
    }
  },

  async signInWithEmail(email: string, password: string): Promise<{ user: User | null; error: string | null }> {
    try {
      const result = await signInWithEmailAndPassword(auth, email, password);
      return { user: result.user, error: null };
    } catch (e: any) {
      return { user: null, error: e.message };
    }
  },

  async createUserWithEmail(email: string, password: string): Promise<{ user: User | null; error: string | null }> {
    try {
      const result = await createUserWithEmailAndPassword(auth, email, password);
      return { user: result.user, error: null };
    } catch (e: any) {
      return { user: null, error: e.message };
    }
  },

  async signOut(): Promise<void> {
    await signOut(auth);
  }
};
