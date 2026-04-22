import { db, auth } from './firebase';
import { collection, addDoc, getDoc, doc, updateDoc, query, where, getDocs, setDoc, orderBy, limit, deleteDoc } from 'firebase/firestore';
import { Alpha } from '../lib/alpha';
import { notificationService } from './notifications';
import { withHealth } from '../lib/health';

export const socialService = {
  async getFriends() {
    const user = auth.currentUser;
    if (!user) return [];
    
    // Firestore does not support relational JOINs across collections like Supabase
    // We will need to query friends list then fetch profiles
    const friendsQuery = query(collection(db, 'friends'), where("user_id", "==", user.uid), where("status", "==", "accepted"));
    const friendsSnap = await getDocs(friendsQuery);
    
    const friendsMap = new Map();
    for (const friendDoc of friendsSnap.docs) {
       const friendData = friendDoc.data();
       if (!friendsMap.has(friendData.friend_id)) {
         const profileSnap = await getDoc(doc(db, 'users', friendData.friend_id));
         friendsMap.set(friendData.friend_id, {
             friend_id: friendData.friend_id,
             profiles: profileSnap.exists() ? profileSnap.data() : null
         });
       }
    }
    return Array.from(friendsMap.values());
  },

  async getMessages(friendId: string) {
    const user = auth.currentUser;
    if (!user) return [];
    
    // Filter specifically for the conversation between current user and friendId
    // In NoSQL, use a generated conversation ID
    const convId = [user.uid, friendId].sort().join('_');
    console.log("[DEBUG] convId:", convId, "user.uid:", user.uid, "friendId:", friendId);
    const messagesQuery = query(collection(db, 'conversations', convId, 'messages'), orderBy('created_at', 'asc'), limit(200));
    
    const messagesSnap = await getDocs(messagesQuery);
    
    return messagesSnap.docs.map(msg => ({
      id: msg.id,
      ...msg.data(),
      content: Alpha.decode(msg.data().content_encoded)
    }));
  },

  async sendMessage(toUserId: string, content: string) {
    await withHealth("Social:SendMessage", async () => {
      const user = auth.currentUser;
      if (!user) throw new Error("Synchronization unauthorized.");
      const encoded = Alpha.encode(content);
      
      const convId = [user.uid, toUserId].sort().join('_');
      console.log("[DEBUG] sendMessage convId:", convId, "user.uid:", user.uid, "toUserId:", toUserId);
      await addDoc(collection(db, 'conversations', convId, 'messages'), {
        from_user: user.uid,
        to_user: toUserId,
        content_encoded: encoded,
        created_at: new Date().toISOString()
      });

      // Notify the recipient
      await notificationService.createNotification(toUserId, {
        title: 'Structural Transmission',
        message: `${user.email} has sent data through your cognitive channel.`,
        type: 'social'
      });
    }, {
      onError: (err: any) => {
        console.error("[Social:SendMessage] Grant failure:", err.message);
        throw err;
      }
    });
  },

  async getForums() {
    try {
      const forumsSnap = await getDocs(collection(db, 'forums'));
      console.log("[DEBUG] getForums found", forumsSnap.size, "documents");
      if (forumsSnap.empty) {
        console.log("[DEBUG] No forums found, seeding default");
        await setDoc(doc(db, 'forums', 'general'), {
          name: 'General Discussion',
          description: 'General knowledge sharing'
        });
        return [{ id: 'general', name: 'General Discussion', description: 'General knowledge sharing' }];
      }
      return forumsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (e) {
      console.error("[DEBUG] getForums error:", e);
      return [];
    }
  },
  
  async getForumPosts(forumId: string) {
    const postsQuery = query(collection(db, 'forums', forumId, 'posts'), orderBy('created_at', 'desc'));
    const postsSnap = await getDocs(postsQuery);
    return Promise.all(postsSnap.docs.map(async (postDoc) => {
      const data = postDoc.data();
      const profileSnap = await getDoc(doc(db, 'users', data.user_id));
      return { id: postDoc.id, ...data, profiles: profileSnap.exists() ? profileSnap.data() : null };
    }));
  },

  async findUser(email: string) {
     const usersQuery = query(collection(db, 'users'), where("email", "==", email));
     const snap = await getDocs(usersQuery);
     return snap.docs.length > 0 ? { ...snap.docs[0].data(), id: snap.docs[0].id } : null;
  },

  async sendFriendRequest(friendId: string) {
    const user = auth.currentUser;
    if (!user) return;
    await addDoc(collection(db, 'friends'), {
      user_id: user.uid,
      friend_id: friendId,
      status: 'pending',
      created_at: new Date().toISOString()
    });

    // Notify target
    await notificationService.createNotification(friendId, {
      title: 'Neural Link Request',
      message: `${user.email} seeks to synchronize with your cognitive grid.`,
      type: 'social'
    });
  },

  async getPendingRequests() {
    const user = auth.currentUser;
    if (!user) return [];
    
    // Requests sent to me
    const reqsQuery = query(collection(db, 'friends'), where("friend_id", "==", user.uid), where("status", "==", "pending"));
    const snap = await getDocs(reqsQuery);
    
    const reqs = [];
    for (const reqDoc of snap.docs) {
       const reqData = reqDoc.data();
       const profileSnap = await getDoc(doc(db, 'users', reqData.user_id));
       reqs.push({
           sender_id: reqData.user_id,
           profiles: profileSnap.exists() ? profileSnap.data() : null,
           ...reqData,
           id: reqDoc.id
       });
    }
    return reqs;
  },

  async getSentRequests() {
    const user = auth.currentUser;
    if (!user) return [];
    
    const reqsQuery = query(collection(db, 'friends'), where("user_id", "==", user.uid), where("status", "==", "pending"));
    const snap = await getDocs(reqsQuery);
    
    const reqs = [];
    for (const reqDoc of snap.docs) {
       const reqData = reqDoc.data();
       const profileSnap = await getDoc(doc(db, 'users', reqData.friend_id));
       reqs.push({
           receiver_id: reqData.friend_id,
           profiles: profileSnap.exists() ? profileSnap.data() : null,
           ...reqData,
           id: reqDoc.id
       });
    }
    return reqs;
  },

  async acceptRequest(requestId: string, senderId: string) {
    const user = auth.currentUser;
    if (!user) return;
    
    // Update existing
    await updateDoc(doc(db, 'friends', requestId), { status: 'accepted' });
    
    // Reciprocal
    await addDoc(collection(db, 'friends'), {
      user_id: user.uid,
      friend_id: senderId,
      status: 'accepted',
      created_at: new Date().toISOString()
    });

    // Notify sender that it was accepted
    await notificationService.createNotification(senderId, {
      title: 'Link Established',
      message: `${user.email} has accepted your synchronization request.`,
      type: 'success'
    });
  },

  async updateRequestStatus(requestId: string, status: 'rejected' | 'cancelled') {
    await updateDoc(doc(db, 'friends', requestId), { status });
  },

  async createForumPost(forumId: string, title: string, content: string, isHintOnly: boolean, category?: string) {
    return await withHealth("Social:CreatePost", async () => {
      const user = auth.currentUser;
      if (!user) throw new Error("User unauthorized to post.");
      return await addDoc(collection(db, 'forums', forumId, 'posts'), {
          user_id: user.uid,
          title,
          content,
          is_hint_only: isHintOnly,
          category: category || 'general',
          created_at: new Date().toISOString()
      });
    }, {
      onError: (err: any) => {
        const errorInfo = {
          error: err.message,
          operationType: 'create',
          path: `forums/${forumId}/posts`,
          authInfo: {
            userId: auth.currentUser?.uid || 'anonymous',
            email: auth.currentUser?.email || 'none',
            emailVerified: auth.currentUser?.emailVerified || false,
            isAnonymous: auth.currentUser?.isAnonymous || false,
            providerInfo: auth.currentUser?.providerData.map(p => ({ providerId: p.providerId, displayName: p.displayName || '', email: p.email || '' })) || []
          }
        };
        throw new Error(JSON.stringify(errorInfo));
      }
    });
  },

  async deleteForumPost(forumId: string, postId: string) {
    const user = auth.currentUser;
    if (!user) throw new Error("User unauthorized to delete.");
    return await withHealth("Social:DeletePost", async () => {
      await deleteDoc(doc(db, 'forums', forumId, 'posts', postId));
    });
  },

  async toggleLikePost(forumId: string, postId: string, currentlyLiked: boolean) {
    return await withHealth("Social:ToggleLike", async () => {
      const user = auth.currentUser;
      if (!user) throw new Error("User unauthorized to like.");
      if (currentlyLiked) {
        await deleteDoc(doc(db, 'forums', forumId, 'posts', postId, 'likes', user.uid));
      } else {
        await setDoc(doc(db, 'forums', forumId, 'posts', postId, 'likes', user.uid), {
          created_at: new Date().toISOString()
        });
      }
    }, {
      onError: (err: any) => {
        const errorInfo = {
          error: err.message,
          operationType: 'update',
          path: `forums/${forumId}/posts/${postId}/likes`,
          authInfo: {
            userId: auth.currentUser?.uid || 'anonymous',
            email: auth.currentUser?.email || 'none',
            emailVerified: auth.currentUser?.emailVerified || false,
            isAnonymous: auth.currentUser?.isAnonymous || false,
            providerInfo: auth.currentUser?.providerData.map(p => ({ providerId: p.providerId, displayName: p.displayName || '', email: p.email || '' })) || []
          }
        };
        throw new Error(JSON.stringify(errorInfo));
      }
    });
  },

  async createForumReply(forumId: string, postId: string, content: string) {
    return await withHealth("Social:CreateReply", async () => {
      const user = auth.currentUser;
      if (!user) throw new Error("User unauthorized to reply.");
      await addDoc(collection(db, 'forums', forumId, 'posts', postId, 'replies'), {
        user_id: user.uid,
        content,
        created_at: new Date().toISOString()
      });
    }, {
      onError: (err: any) => {
        const errorInfo = {
          error: err.message,
          operationType: 'create',
          path: `forums/${forumId}/posts/${postId}/replies`,
          authInfo: {
            userId: auth.currentUser?.uid || 'anonymous',
            email: auth.currentUser?.email || 'none',
            emailVerified: auth.currentUser?.emailVerified || false,
            isAnonymous: auth.currentUser?.isAnonymous || false,
            providerInfo: auth.currentUser?.providerData.map(p => ({ providerId: p.providerId, displayName: p.displayName || '', email: p.email || '' })) || []
          }
        };
        throw new Error(JSON.stringify(errorInfo));
      }
    });
  }
};
