import { db, auth } from './firebase';
import { 
  doc, 
  getDoc, 
  updateDoc, 
  increment, 
  serverTimestamp, 
  Timestamp,
  setDoc,
  collection,
  addDoc
} from 'firebase/firestore';
import { withHealth } from '../lib/health';

export interface UserStats {
  total_xp: number;
  weekly_xp: number;
  study_coins: number;
  streak: number;
  last_activity_at: any;
  streak_protected_until?: any;
  xp_boost_until?: any;
}

class UserProfileService {
  async recordActivity() {
    const user = auth.currentUser;
    if (!user) return;

    await withHealth("Profile:RecordActivity", async () => {
      const userRef = doc(db, 'users', user.uid);
      const snap = await getDoc(userRef);
      
      if (!snap.exists()) return;
      const data = snap.data();
      const now = new Date();
      const lastActivity = data.last_activity_at?.toDate() || new Date(0);
      
      const diffTime = Math.abs(now.getTime() - lastActivity.getTime());
      const diffDays = diffTime / (1000 * 60 * 60 * 24);

      let newStreak = data.streak || 0;
      
      if (diffDays < 1) {
        // Same day, no streak change
      } else if (diffDays < 2) {
        // Consecutive day
        newStreak += 1;
      } else {
        // Gap detected
        const isProtected = data.streak_protected_until?.toDate() > now;
        if (!isProtected) {
          newStreak = 1;
        }
      }

      await updateDoc(userRef, {
        last_activity_at: serverTimestamp(),
        streak: newStreak
      });

      // Log in activity feed
      await addDoc(collection(db, 'activity_feed'), {
        user_id: user.uid,
        activity_type: 'neural_engagement',
        created_at: serverTimestamp(),
        profiles: {
          display_name: data.display_name,
          avatar_url: data.avatar_url
        }
      });
    }, { silent: true });
  }

  async applyXP(amount: number) {
    const user = auth.currentUser;
    if (!user) return;

    await withHealth("Profile:ApplyXP", async () => {
      const userRef = doc(db, 'users', user.uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) return;
      const data = snap.data();

      let multiplier = 1;
      if (data.xp_boost_until?.toDate() > new Date()) {
        multiplier = 2;
      }

      const finalXP = amount * multiplier;
      const coinsEarned = Math.floor(finalXP / 10);

      await updateDoc(userRef, {
        total_xp: increment(finalXP),
        weekly_xp: increment(finalXP),
        study_coins: increment(coinsEarned)
      });
      
      return { finalXP, coinsEarned };
    }, { silent: true });
  }
}

export const profileService = new UserProfileService();
