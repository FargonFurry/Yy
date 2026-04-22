import { db, auth } from './firebase';
import { collection, addDoc, query, where, orderBy, getDocs, updateDoc, doc, serverTimestamp, limit } from 'firebase/firestore';

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error' | 'social' | 'study' | 'ai' | 'planner' | 'report';
  read: boolean;
  created_at: string;
  link?: string;
}

export const notificationService = {
  async getNotifications() {
    const user = auth.currentUser;
    if (!user) return [];

    const q = query(
      collection(db, 'notifications'), 
      where('user_id', '==', user.uid),
      orderBy('created_at', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as AppNotification));
  },

  async createNotification(userId: string, data: Omit<AppNotification, 'id' | 'user_id' | 'read' | 'created_at'>) {
    return addDoc(collection(db, 'notifications'), {
      ...data,
      user_id: userId,
      read: false,
      created_at: new Date().toISOString()
    });
  },

  async markAsRead(notificationId: string) {
    const ref = doc(db, 'notifications', notificationId);
    return updateDoc(ref, { 
      read: true,
      updated_at: serverTimestamp()
    });
  },

  async deleteNotification(notificationId: string) {
    const ref = doc(db, 'notifications', notificationId);
    // Use deleteDoc instead of updateDoc
    const { deleteDoc: firestoreDelete } = await import('firebase/firestore');
    return firestoreDelete(ref);
  },

  async clearAll() {
    const user = auth.currentUser;
    if (!user) return;
    
    // In production, we'd use a write batch
    const notifs = await this.getNotifications();
    const unread = notifs.filter(n => !n.read);
    const promises = unread.map(n => this.markAsRead(n.id));
    await Promise.all(promises);
  },

  async dismissAll() {
    const user = auth.currentUser;
    if (!user) return;
    const notifs = await this.getNotifications();
    const { deleteDoc: firestoreDelete } = await import('firebase/firestore');
    const promises = notifs.map(n => firestoreDelete(doc(db, 'notifications', n.id)));
    await Promise.all(promises);
  },

  // Helper for specific events
  async notifyXP(xp: number) {
    const user = auth.currentUser;
    if (!user) return;
    await this.createNotification(user.uid, {
      title: 'Neural Growth Detected',
      message: `You have successfully synchronized ${xp} XP into your cognitive profile.`,
      type: 'success'
    });
  }
};
