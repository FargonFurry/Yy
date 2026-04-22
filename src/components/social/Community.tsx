import React, { useState, useEffect } from 'react';
import { 
  MessageSquare, 
  Users, 
  Send,
  UserPlus,
  Heart,
  Trash2,
  ArrowLeft
} from 'lucide-react';
import { db, auth } from '@/src/services/firebase';
import { collection, query, where, orderBy, limit, onSnapshot, addDoc, doc, getDoc, getDocs, setDoc, serverTimestamp } from 'firebase/firestore';
import { socialService } from '@/src/services/social';
import { Alpha } from '@/src/lib/alpha';
import { withHealth } from '@/src/lib/health';
import { cn } from '@/src/lib/utils';
import { motion, AnimatePresence } from 'motion/react';

export const Community: React.FC = () => {
  const [activeTab, setActiveTab] = useState<"friends" | "forums" | "messages">("friends");
  const [friends, setFriends] = useState<any[]>([]);
  const [pendingReqs, setPendingReqs] = useState<any[]>([]);
  const [sentReqs, setSentReqs] = useState<any[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<any[]>([]);
  const [activeChat, setActiveChat] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [messageInput, setMessageInput] = useState("");
  const [forums, setForums] = useState<any[]>([]);
  const [activeForum, setActiveForum] = useState<string | null>(null);
  const [forumPosts, setForumPosts] = useState<any[]>([]);
  const [activePost, setActivePost] = useState<any | null>(null);
  const [postReplies, setPostReplies] = useState<any[]>([]);
  const [replyInput, setReplyInput] = useState("");
  const [isAddingFriend, setIsAddingFriend] = useState(false);
  const [friendEmail, setFriendEmail] = useState("");
  const [searchResult, setSearchResult] = useState<any>(null);

  useEffect(() => {
    let active = true;
    const user = auth.currentUser;
    if (!user) return;

    // Real-time Friends
    const friendsQuery = query(collection(db, 'friends'), where('user_id', '==', user.uid), where('status', '==', 'accepted'));
    const unsubFriends = onSnapshot(friendsQuery, async (snap) => {
       const friendsData = await Promise.all(snap.docs.map(async d => {
          const data = d.data();
          const pSnap = await getDoc(doc(db, 'users', data.friend_id));
          return { ...data, id: d.id, friend_id: data.friend_id, profiles: pSnap.exists() ? pSnap.data() : null } as any;
       }));
       
       const uniqueFriends = Array.from(new Map(friendsData.map((f: any) => [f.friend_id, f])).values());
       if (active) setFriends(uniqueFriends);
    });

    // Real-time Pending Requests (inbound)
    const pendingQuery = query(collection(db, 'friends'), where('friend_id', '==', user.uid), where('status', '==', 'pending'));
    const unsubPending = onSnapshot(pendingQuery, async (snap) => {
       const pendingData = await Promise.all(snap.docs.map(async d => {
          const data = d.data();
          const pSnap = await getDoc(doc(db, 'users', data.user_id));
          return { ...data, id: d.id, profiles: pSnap.exists() ? pSnap.data() : null };
       }));
       if (active) setPendingReqs(pendingData);
    });

    // Real-time Sent Requests (outbound)
    const sentQuery = query(collection(db, 'friends'), where('user_id', '==', user.uid), where('status', '==', 'pending'));
    const unsubSent = onSnapshot(sentQuery, async (snap) => {
       const sentData = await Promise.all(snap.docs.map(async d => {
          const data = d.data();
          const pSnap = await getDoc(doc(db, 'users', data.friend_id));
          return { ...data, id: d.id, profiles: pSnap.exists() ? pSnap.data() : null };
       }));
       if (active) setSentReqs(sentData);
    });

    // Real-time Online Users
    const onlineQuery = query(collection(db, 'online_users'), limit(50));
    const unsubOnline = onSnapshot(onlineQuery, (snap) => {
       if (active) setOnlineUsers(snap.docs.map(d => d.data()));
    });

    // Online Status Heartbeat
    const updateStatus = async () => {
      if (user) {
        await withHealth("Social:Heartbeat", async () => {
          await setDoc(doc(db, 'online_users', user.uid), {
            user_id: user.uid,
            last_seen: serverTimestamp(),
            email: user.email,
            display_name: user.displayName || user.email?.split('@')[0]
          });
        }, { silent: true });
      }
    };

    updateStatus();
    const heartbeatInterval = setInterval(updateStatus, 60000);

    socialService.getForums().then(f => { if(active) setForums(f); });

    return () => { 
      active = false; 
      unsubFriends(); 
      unsubPending(); 
      unsubSent(); 
      unsubOnline();
      clearInterval(heartbeatInterval);
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (activeForum) {
      const postsQuery = query(collection(db, 'forums', activeForum, 'posts'), orderBy('created_at', 'desc'), limit(50));
      const unsub = onSnapshot(postsQuery, async (snap) => {
        const postsData = await Promise.all(snap.docs.map(async d => {
          const data = d.data();
          const pSnap = await getDoc(doc(db, 'users', data.user_id));
          
          let liked_by_me = false;
          let likes_count = 0;
          let replies_count = 0;
          try {
            const likesSnap = await getDocs(collection(db, 'forums', activeForum, 'posts', d.id, 'likes'));
            likes_count = likesSnap.size;
            liked_by_me = !!auth.currentUser && likesSnap.docs.some(ld => ld.id === auth.currentUser!.uid);

            const replisSnap = await getDocs(collection(db, 'forums', activeForum, 'posts', d.id, 'replies'));
            replies_count = replisSnap.size;
          } catch(e) {}

          return { 
            ...data, 
            id: d.id, 
            profiles: pSnap.exists() ? pSnap.data() : null,
            liked_by_me,
            likes_count,
            replies_count
          };
        }));
        if (active) setForumPosts(postsData);
      });
      return () => { active = false; unsub(); };
    }
  }, [activeForum]);

  useEffect(() => {
    let active = true;
    if (activeChat) {
      withHealth("Social:FetchMessages", async () => {
        const msgs = await socialService.getMessages(activeChat);
        if (active) setMessages(msgs);
      }, { silent: true });
      
      // Realtime listener using Firestore
      const convId = [auth.currentUser?.uid, activeChat].sort().join('_');
      const messagesQuery = query(collection(db, 'conversations', convId, 'messages'), orderBy('created_at', 'asc'));
      const unsub = onSnapshot(messagesQuery, (snap) => {
        if(active) {
          const decoded = snap.docs.map(d => {
             const data = d.data();
             return {
                id: d.id, 
                ...data,
                content: d.data().content_encoded ? Alpha.decode(d.data().content_encoded) : data.content
             };
          });
          setMessages(decoded);
        }
      });

      return () => {
        active = false;
        unsub();
      };
    }
  }, [activeChat]);

  useEffect(() => {
    let active = true;
    if (activePost && activeForum) {
      const repliesQuery = query(collection(db, 'forums', activeForum, 'posts', activePost.id, 'replies'), orderBy('created_at', 'asc'));
      const unsub = onSnapshot(repliesQuery, async (snap) => {
        const repliesData = await Promise.all(snap.docs.map(async d => {
          const data = d.data();
          const pSnap = await getDoc(doc(db, 'users', data.user_id));
          return { ...data, id: d.id, profiles: pSnap.exists() ? pSnap.data() : null };
        }));
        if (active) setPostReplies(repliesData);
      });
      return () => { active = false; unsub(); };
    }
  }, [activePost, activeForum]);

  const [isLoading, setIsLoading] = useState(false);

  const handleToggleLike = async (post: any) => {
    if (!activeForum || !auth.currentUser) return;
    const isLiked = post.liked_by_me;
    setForumPosts(posts => posts.map(p => {
       if (p.id === post.id) {
           return { ...p, liked_by_me: !isLiked, likes_count: (p.likes_count || 0) + (isLiked ? -1 : 1) };
       }
       return p;
    }));
    await withHealth("Social:ToggleLike", async () => {
        await socialService.toggleLikePost(activeForum, post.id, isLiked);
    });
  };

  const handleReplyPost = async () => {
    if (!activeForum || !activePost || !replyInput.trim()) return;
    setIsLoading(true);
    try {
        await withHealth("Social:CreateReply", async () => {
            await socialService.createForumReply(activeForum, activePost.id, replyInput);
            setReplyInput("");
        });
    } catch (e: any) {
        console.error("Failed to reply:", e);
        alert("Failed to post reply: " + (e.message || "Unknown error"));
    } finally {
        setIsLoading(false);
    }
  };

  const handleDeletePost = async (post: any) => {
    if (!activeForum) return;
    if (confirm("Delete this post?")) {
        await socialService.deleteForumPost(activeForum, post.id);
        setActivePost(null);
    }
  };

  const handleSearchUser = async () => {
    await withHealth("Social:SearchUser", async () => {
      const user = await socialService.findUser(friendEmail);
      setSearchResult(user);
    });
  };

  const handleAddFriend = async () => {
    if (searchResult) {
      await withHealth("Social:AddFriend", async () => {
        await socialService.sendFriendRequest(searchResult.id);
        setIsAddingFriend(false);
        const friendsData = await socialService.getFriends();
        setFriends(friendsData);
      });
    }
  };

  const handleSendMessage = async () => {
    if (!activeChat || !messageInput.trim()) return;
    await withHealth("Social:SendMessage", async () => {
      await socialService.sendMessage(activeChat, messageInput);
      setMessageInput("");
      const msgs = await socialService.getMessages(activeChat);
      setMessages(msgs);
    });
  };

  const [isAddingPost, setIsAddingPost] = useState(false);
  const [newPost, setNewPost] = useState({ title: "", content: "", isHintOnly: false });

  const handleCreatePost = async () => {
    if (!activeForum || !newPost.title || !newPost.content) return;
    setIsLoading(true);
    try {
        await withHealth("Social:CreatePost", async () => {
          await socialService.createForumPost(activeForum, newPost.title, newPost.content, newPost.isHintOnly);
          setIsAddingPost(false);
          setNewPost({ title: "", content: "", isHintOnly: false });
          const posts = await socialService.getForumPosts(activeForum);
          setForumPosts(posts);
        });
    } catch (e: any) {
        console.error("Failed to create post:", e);
        alert("Failed to create post: " + (e.message || "Unknown error"));
    } finally {
        setIsLoading(false);
    }
  };

  const isUserOnline = (userId: string) => onlineUsers.some((u: any) => u.user_id === userId || u.id === userId);

  return (
    <div className="space-y-8 h-full flex flex-col">
      <div className="flex items-center justify-between">
        <div>
           <h2 className="text-2xl font-light italic font-serif text-white">Community Matrix</h2>
           <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em] mt-1">Cross-pollinate knowledge nodes.</p>
        </div>
        <div className="flex bg-[#1A1A20] p-1 rounded-xl border border-[#26262B]">
          <div className="flex items-center space-x-2 px-3 border-r border-[#26262B] mr-2">
            <div className="w-1.5 h-1.5 bg-[#10b981] rounded-full animate-pulse shadow-sm shadow-[#10b981]"></div>
            <span className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest">{onlineUsers.length} Online</span>
          </div>
          {["friends", "forums", "messages"].map((tab: any) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                "px-6 py-2 rounded-lg text-[10px] font-bold transition-all uppercase tracking-widest",
                activeTab === tab ? "bg-[#3b82f6] text-white shadow-lg shadow-blue-500/10" : "text-[#6B7280] hover:text-white"
              )}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-hidden min-h-[500px]">
        {activeTab === "friends" && (
          <div className="space-y-8 overflow-y-auto h-full pr-2">
            {pendingReqs.length > 0 && (
              <div>
                <h3 className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest mb-4">Pending Requests</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {pendingReqs.map(req => (
                    <div key={req.id} className="bg-[#111116] p-6 rounded-3xl border border-[#26262B] flex flex-col space-y-4 shadow-sm">
                      <div className="flex items-center space-x-4">
                        <div className="w-10 h-10 rounded-2xl bg-[#1A1A20] border border-[#26262B] flex items-center justify-center text-[#3b82f6] font-bold shadow-inner">
                          {req.profiles?.display_name?.[0]?.toUpperCase()}
                        </div>
                        <div>
                          <h3 className="font-bold text-[#E0E0E6] text-sm">{req.profiles?.display_name}</h3>
                          <p className="text-[10px] text-[#4B5563] uppercase font-bold tracking-widest">{req.profiles?.email}</p>
                        </div>
                      </div>
                      <div className="flex space-x-3">
                        <button 
                          onClick={async () => {
                            await socialService.acceptRequest(req.id, req.sender_id);
                            const [f, pd] = await Promise.all([socialService.getFriends(), socialService.getPendingRequests()]);
                            setFriends(f); setPendingReqs(pd);
                          }}
                          className="flex-1 py-2 bg-[#3b82f6] text-white rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-blue-600 transition-colors"
                        >Accept</button>
                        <button 
                          onClick={async () => {
                            await socialService.updateRequestStatus(req.id, 'rejected');
                            const pd = await socialService.getPendingRequests();
                            setPendingReqs(pd);
                          }}
                          className="flex-1 py-2 bg-[#1A1A20] text-[#6B7280] border border-[#26262B] rounded-xl text-[10px] font-bold uppercase tracking-widest hover:text-white transition-colors"
                        >Reject</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {sentReqs.length > 0 && (
              <div>
                <h3 className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest mb-4">Sent Requests</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {sentReqs.map(req => (
                    <div key={req.id} className="bg-[#0A0A0C] p-4 rounded-2xl border border-[#26262B] flex items-center justify-between opacity-70">
                       <span className="text-xs text-[#E0E0E6] font-bold">{req.profiles?.display_name || req.receiver_id}</span>
                       <button onClick={async () => {
                          await socialService.updateRequestStatus(req.id, 'cancelled');
                          setSentReqs(await socialService.getSentRequests());
                       }} className="text-[10px] uppercase font-bold text-red-500 hover:text-red-400">Cancel</button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h3 className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest mb-4">Connections</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {friends.map(friend => (
                  <div key={friend.friend_id} className="bg-[#111116] p-6 rounded-3xl border border-[#26262B] flex items-center space-x-4 group hover:border-[#3b82f6]/30 transition-all shadow-sm">
                    <div className="w-14 h-14 rounded-2xl bg-[#1A1A20] border border-[#26262B] flex items-center justify-center text-[#3b82f6] font-bold text-xl shadow-inner group-hover:scale-105 transition-transform">
                      {friend.profiles?.display_name?.[0].toUpperCase()}
                    </div>
                    <div className="flex-1 overflow-hidden">
                      <h3 className="font-bold text-[#E0E0E6] group-hover:text-[#3b82f6] transition-colors truncate">{friend.profiles?.display_name}</h3>
                      <p className="text-[10px] text-[#4B5563] font-bold uppercase tracking-widest truncate">{friend.profiles?.email}</p>
                    </div>
                    <button 
                      onClick={() => { setActiveTab("messages"); setActiveChat(friend.friend_id); }}
                      className="p-3 text-[#4B5563] hover:text-[#3b82f6] transition-colors bg-[#1A1A20] rounded-xl border border-[#26262B] shadow-sm flex-shrink-0"
                    >
                      <MessageSquare size={18} />
                    </button>
                  </div>
                ))}
                <button 
                  onClick={() => setIsAddingFriend(true)}
                  className="bg-[#111116]/50 border-2 border-dashed border-[#26262B] rounded-3xl p-6 flex flex-col items-center justify-center text-[#4B5563] hover:border-[#3b82f6]/30 hover:text-[#3b82f6] transition-all group min-h-[104px]"
                >
                  <UserPlus size={28} className="mb-3 group-hover:scale-110 transition-transform" />
                  <span className="text-[10px] font-bold uppercase tracking-widest">Add Connection</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Add Friend Modal */}
        <AnimatePresence>
          {isAddingFriend && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#0A0A0C]/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6"
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                className="bg-[#111116] border border-[#26262B] rounded-[40px] p-10 max-w-md w-full shadow-2xl"
              >
                <div className="mb-8">
                  <h3 className="text-2xl font-light italic font-serif text-white">Find Peer</h3>
                  <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest mt-1">Initialize link via email identifier.</p>
                </div>
                
                <div className="space-y-6">
                  <div className="flex space-x-2">
                    <input 
                      type="email" 
                      value={friendEmail}
                      onChange={(e) => setFriendEmail(e.target.value)}
                      placeholder="user@example.com"
                      className="flex-1 bg-[#1A1A20] border border-[#26262B] rounded-2xl px-6 py-4 text-sm focus:border-[#3b82f6] outline-none text-white transition-all"
                    />
                    <button 
                      onClick={handleSearchUser}
                      className="bg-[#3b82f6] text-white px-6 rounded-2xl font-bold text-[10px] uppercase"
                    >
                      Search
                    </button>
                  </div>

                  {searchResult && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-4 bg-[#0A0A0C] border border-[#26262B] rounded-2xl flex items-center justify-between"
                    >
                      <div className="flex items-center space-x-3">
                         <div className="w-10 h-10 rounded-xl bg-[#1A1A20] flex items-center justify-center text-[#3b82f6] font-extrabold border border-[#26262B]">
                            {searchResult.display_name?.[0].toUpperCase()}
                         </div>
                         <div>
                            <p className="text-xs font-bold text-white tracking-tight">{searchResult.display_name}</p>
                            <p className="text-[10px] text-[#6B7280] uppercase font-bold">{searchResult.email}</p>
                         </div>
                      </div>
                      <button 
                        onClick={handleAddFriend}
                        className="text-[#3b82f6] hover:text-white hover:bg-[#3b82f6] p-2 rounded-lg transition-all"
                      >
                         <UserPlus size={18} />
                      </button>
                    </motion.div>
                  )}
                </div>

                <div className="mt-10 flex space-x-4">
                  <button 
                    onClick={() => { setIsAddingFriend(false); setSearchResult(null); }}
                    className="flex-1 px-8 py-4 bg-[#1A1A20] text-[#6B7280] rounded-2xl font-bold text-[10px] uppercase tracking-widest hover:text-white transition-all"
                  >
                    Abort
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {activeTab === "forums" && (
          <div className="flex h-full border border-[#26262B] rounded-[40px] bg-[#111116] overflow-hidden shadow-2xl">
            <div className="w-72 border-r border-[#26262B] overflow-y-auto bg-[#0A0A0C]/50">
              <div className="p-6 border-b border-[#26262B]">
                 <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em]">Neural Nodes</p>
              </div>
              {forums.map(forum => (
                <button 
                  key={forum.id}
                  onClick={() => setActiveForum(forum.id)}
                  className={cn(
                    "w-full p-6 flex items-center space-x-4 hover:bg-[#1A1A20] transition-all border-b border-[#26262B] text-left group",
                    activeForum === forum.id && "bg-[#1A1A20] border-r-2 border-r-[#3b82f6]"
                  )}
                >
                  <div className="w-10 h-10 rounded-xl bg-[#1A1A20] border border-[#26262B] flex items-center justify-center text-[#3b82f6] font-bold shadow-inner">
                    {forum.name?.[0].toUpperCase()}
                  </div>
                  <div>
                    <span className="font-bold text-[#E0E0E6] text-sm block group-hover:text-[#3b82f6] transition-colors">{forum.name}</span>
                    <span className="text-[10px] text-[#4B5563] font-bold uppercase tracking-widest truncate block w-40">{forum.description}</span>
                  </div>
                </button>
              ))}
            </div>
            <div className="flex-1 flex flex-col bg-[#0A0A0C]/30 relative">
              {activeForum ? (
                <div className="flex-1 overflow-y-auto p-8 space-y-8">
                  {activePost ? (
                    <div className="space-y-6">
                      <button 
                        onClick={() => setActivePost(null)}
                        className="flex items-center space-x-2 text-[#6B7280] hover:text-white transition-colors text-[10px] uppercase font-bold tracking-widest mb-4"
                      >
                         <ArrowLeft size={16} />
                         <span>Back to {forums.find(f => f.id === activeForum)?.name}</span>
                      </button>

                      <div className="bg-[#111116] p-8 rounded-[32px] border border-[#26262B] shadow-sm">
                        <div className="flex items-center justify-between mb-6">
                          <div className="flex items-center space-x-4">
                            <div className="w-10 h-10 rounded-xl bg-[#1A1A20] border border-[#26262B] flex items-center justify-center text-sm font-bold text-[#3b82f6]">
                              {activePost.profiles?.display_name?.[0].toUpperCase()}
                            </div>
                            <div>
                               <span className="text-sm font-bold text-[#E0E0E6] block">{activePost.profiles?.display_name}</span>
                               <span className="text-[10px] text-[#4B5563] font-bold uppercase tracking-widest">{new Date(activePost.created_at).toLocaleDateString()}</span>
                            </div>
                          </div>
                          <div className="flex items-center space-x-3">
                            {activePost.is_hint_only && (
                               <span className="px-3 py-1 bg-orange-500/10 text-orange-500 border border-orange-500/20 rounded-lg text-[10px] font-black uppercase tracking-widest">Hint Only</span>
                            )}
                            {activePost.tag && (
                              <span className="px-3 py-1 bg-[#26262B] text-[#E0E0E6] rounded-lg text-[10px] font-bold uppercase tracking-widest">{activePost.tag}</span>
                            )}
                            {auth.currentUser?.uid === activePost.user_id && (
                              <button onClick={() => handleDeletePost(activePost)} className="p-2 text-red-500/50 hover:text-red-500 hover:bg-red-500/10 rounded-xl transition-all">
                                <Trash2 size={16} />
                              </button>
                            )}
                          </div>
                        </div>
                        <h4 className="text-2xl font-bold text-white mb-4 leading-tight">{activePost.title}</h4>
                        <p className={cn(
                          "text-[#E0E0E6] leading-relaxed whitespace-pre-wrap",
                          activePost.is_hint_only ? "blur-[4px] hover:blur-none transition-all duration-300 cursor-pointer" : ""
                        )}>
                          {activePost.content}
                        </p>

                        <div className="flex items-center space-x-6 mt-8 pt-6 border-t border-[#26262B]">
                          <button 
                            onClick={() => handleToggleLike(activePost)} 
                            className={cn(
                              "flex items-center space-x-2 text-[10px] font-bold uppercase tracking-widest transition-colors",
                              activePost.liked_by_me ? "text-red-500" : "text-[#6B7280] hover:text-white"
                            )}
                          >
                            <Heart size={16} className={activePost.liked_by_me ? "fill-red-500" : ""} />
                            <span>{activePost.likes_count || 0} Likes</span>
                          </button>
                          <div className="flex items-center space-x-2 text-[10px] font-bold uppercase tracking-widest text-[#6B7280]">
                            <MessageSquare size={16} />
                            <span>{postReplies.length} Replies</span>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-4 pt-4">
                         <h4 className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest pl-2">Neural Responses</h4>
                         {postReplies.map(reply => (
                            <div key={reply.id} className="bg-[#111116] p-5 rounded-2xl border border-[#26262B] ml-8">
                               <div className="flex items-center space-x-3 mb-3">
                                 <div className="w-6 h-6 rounded-md bg-[#1A1A20] border border-[#26262B] flex items-center justify-center text-[10px] font-bold text-[#3b82f6]">
                                   {reply.profiles?.display_name?.[0].toUpperCase()}
                                 </div>
                                 <span className="text-xs font-bold text-[#E0E0E6]">{reply.profiles?.display_name}</span>
                                 <span className="text-[8px] text-[#4B5563] font-bold uppercase tracking-widest">• {new Date(reply.created_at).toLocaleDateString()}</span>
                               </div>
                               <p className="text-sm text-[#E0E0E6] whitespace-pre-wrap pl-9">{reply.content}</p>
                            </div>
                         ))}
                      </div>

                      <div className="mt-6 flex space-x-4 ml-8">
                         <input 
                           type="text" 
                           value={replyInput}
                           onChange={(e) => setReplyInput(e.target.value)}
                           onKeyPress={(e) => e.key === 'Enter' && handleReplyPost()}
                           placeholder="Synthesize reply..." 
                           className="flex-1 bg-[#1A1A20] border border-[#26262B] rounded-2xl px-6 py-4 text-sm focus:border-[#3b82f6] outline-none text-white italic" 
                         />
                         <button 
                           onClick={handleReplyPost}
                           className="bg-[#3b82f6] text-white p-4 rounded-2xl hover:bg-blue-600 shadow-xl shadow-blue-500/10 transition-all active:scale-95"
                         >
                           <Send size={20} />
                         </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between items-center mb-4">
                        <h3 className="text-3xl font-light italic font-serif text-white">{forums.find(f => f.id === activeForum)?.name}</h3>
                        <button 
                          onClick={() => setIsAddingPost(true)}
                          className="bg-[#3b82f6] text-white px-8 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-500 shadow-xl shadow-blue-500/20 ring-2 ring-blue-500/30 transition-all active:scale-95"
                        >
                          + Create New Post
                        </button>
                      </div>
                      <div className="grid gap-6">
                        {forumPosts.map((post, idx) => (
                          <div 
                            key={idx} 
                            onClick={() => setActivePost(post)}
                            className="bg-[#111116] p-6 rounded-[24px] border border-[#26262B] shadow-sm hover:border-[#3b82f6]/50 transition-all cursor-pointer group"
                          >
                            <div className="flex items-center justify-between mb-4">
                              <div className="flex items-center space-x-3">
                                <div className="w-8 h-8 rounded-lg bg-[#1A1A20] border border-[#26262B] flex items-center justify-center text-[10px] font-bold text-[#3b82f6]">
                                  {post.profiles?.display_name?.[0].toUpperCase()}
                                </div>
                                <div className="flex-1">
                                  <span className="text-xs font-bold text-[#E0E0E6] group-hover:text-blue-400 transition-colors">{post.profiles?.display_name}</span>
                                  <span className="text-[10px] text-[#4B5563] font-bold uppercase tracking-widest ml-3">• {new Date(post.created_at).toLocaleDateString()}</span>
                                </div>
                              </div>
                              <div className="flex space-x-2">
                                {post.is_hint_only && (
                                  <span className="px-2 py-1 bg-orange-500/10 text-orange-500 border border-orange-500/20 rounded text-[8px] font-black uppercase tracking-widest">Hint Only</span>
                                )}
                                {post.category && (
                                  <span className="px-2 py-1 bg-[#1A1A20] text-[#6B7280] border border-[#26262B] rounded text-[8px] font-black uppercase tracking-widest">{post.category}</span>
                                )}
                              </div>
                            </div>
                            <h4 className="font-bold text-[#E0E0E6] mb-2 leading-tight">{post.title}</h4>
                            <p className={cn(
                              "text-sm leading-relaxed line-clamp-3 italic",
                              post.is_hint_only ? "blur-[3px] text-[#4B5563]" : "text-[#6B7280]"
                            )}>
                              {post.content}
                            </p>
                            <div className="flex items-center space-x-4 mt-4 pt-4 border-t border-[#26262B]">
                              <div className="flex items-center space-x-1.5 text-[#6B7280]">
                                <Heart size={14} className={post.liked_by_me ? "fill-red-500 text-red-500" : ""} />
                                <span className="text-[10px] font-bold uppercase">{post.likes_count || 0}</span>
                              </div>
                              <div className="flex items-center space-x-1.5 text-[#6B7280]">
                                <MessageSquare size={14} />
                                <span className="text-[10px] font-bold uppercase">{post.replies_count || 0}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-[#4B5563]">
                  <Users size={64} className="mb-6 opacity-20" />
                  <p className="text-[10px] font-bold uppercase tracking-widest">Select a knowledge node to engage</p>
                </div>
              )}
              <div className="absolute right-0 bottom-0 w-64 h-64 bg-[#3b82f6] opacity-[0.015] rounded-full blur-[100px] pointer-events-none"></div>
            </div>
          </div>
        )}

        {activeTab === "messages" && (
          <div className="flex h-full border border-[#26262B] rounded-[40px] bg-[#111116] overflow-hidden shadow-2xl">
            <div className="w-72 border-r border-[#26262B] overflow-y-auto bg-[#0A0A0C]/50">
              <div className="p-6 border-b border-[#26262B]">
                 <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-[0.2em]">Active Channels</p>
              </div>
              {friends.map(friend => (
                <button 
                  key={friend.friend_id}
                  onClick={() => setActiveChat(friend.friend_id)}
                  className={cn(
                    "w-full p-6 flex items-center space-x-4 hover:bg-[#1A1A20] transition-all border-b border-[#26262B] group relative",
                    activeChat === friend.friend_id && "bg-[#1A1A20] border-r-2 border-r-[#3b82f6]"
                  )}
                >
                  <div className="relative">
                    <div className="w-12 h-12 rounded-xl bg-[#1A1A20] border border-[#26262B] flex items-center justify-center text-[#3b82f6] font-bold shadow-inner group-hover:scale-105 transition-transform">
                      {friend.profiles?.display_name?.[0].toUpperCase()}
                    </div>
                    {isUserOnline(friend.friend_id) && (
                      <div className="absolute -right-1 -bottom-1 w-3.5 h-3.5 bg-green-500 border-2 border-[#111116] rounded-full shadow-lg shadow-green-500/20"></div>
                    )}
                  </div>
                  <span className="font-bold text-[#E0E0E6] group-hover:text-[#3b82f6] transition-colors">{friend.profiles?.display_name}</span>
                </button>
              ))}
            </div>
            <div className="flex-1 flex flex-col bg-[#0A0A0C]/30 relative">
              {activeChat ? (
                <>
                  <div className="flex-1 overflow-y-auto p-8 space-y-6">
                    {messages.map((msg, idx) => {
                      const isMe = msg.from_user !== activeChat;
                      return (
                        <div key={idx} className={cn("flex", isMe ? "justify-end" : "justify-start")}>
                          <div className={cn(
                            "max-w-[70%] p-4 rounded-[24px] text-sm shadow-lg",
                            isMe 
                              ? "bg-[#3b82f6] text-white rounded-tr-none shadow-blue-500/10" 
                              : "bg-[#1A1A20] text-[#E0E0E6] rounded-tl-none border border-[#26262B]"
                          )}>
                            {msg.content}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="p-6 bg-[#111116] border-t border-[#26262B] flex space-x-4">
                    <input 
                      type="text" 
                      value={messageInput}
                      onChange={(e) => setMessageInput(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                      placeholder="Transmit message..." 
                      className="flex-1 bg-[#1A1A20] border border-[#26262B] rounded-2xl px-6 py-4 text-sm focus:border-[#3b82f6] outline-none text-white italic" 
                    />
                    <button 
                      onClick={handleSendMessage}
                      className="bg-[#3b82f6] text-white p-4 rounded-2xl hover:bg-blue-600 shadow-xl shadow-blue-500/10 transition-all active:scale-95"
                    >
                      <Send size={20} />
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-[#4B5563]">
                  <MessageSquare size={64} className="mb-6 opacity-20" />
                  <p className="text-[10px] font-bold uppercase tracking-widest">Select a channel to begin data stream</p>
                </div>
              )}
              <div className="absolute left-0 top-0 w-64 h-64 bg-blue-500 opacity-[0.01] rounded-full blur-[100px] pointer-events-none"></div>
            </div>
          </div>
        )}
        {/* Forum Post Modal */}
        <AnimatePresence>
          {isAddingPost && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#0A0A0C]/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6"
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                className="bg-[#111116] border border-[#26262B] rounded-[40px] p-10 max-w-xl w-full shadow-2xl"
              >
                <div className="mb-8">
                  <h3 className="text-2xl font-light italic font-serif text-white">Neural Broadcast</h3>
                  <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest mt-1">Transmit knowledge node to cluster.</p>
                </div>
                
                <div className="space-y-6">
                  <input 
                    type="text" 
                    value={newPost.title}
                    onChange={(e) => setNewPost({...newPost, title: e.target.value})}
                    placeholder="Broadcast Subject..."
                    className="w-full bg-[#1A1A20] border border-[#26262B] rounded-2xl px-6 py-4 text-sm focus:border-[#3b82f6] outline-none text-white font-bold"
                  />
                  <textarea 
                    value={newPost.content}
                    onChange={(e) => setNewPost({...newPost, content: e.target.value})}
                    placeholder="Describe knowledge findings..."
                    className="w-full bg-[#1A1A20] border border-[#26262B] rounded-2xl px-6 py-4 text-sm focus:border-[#3b82f6] outline-none text-white h-48 italic"
                  />
                  <div className="flex items-center space-x-3 bg-[#1A1A20] p-4 rounded-2xl border border-[#26262B]">
                     <input 
                        type="checkbox" 
                        id="hintOnly"
                        checked={newPost.isHintOnly}
                        onChange={(e) => setNewPost({...newPost, isHintOnly: e.target.checked})}
                        className="w-4 h-4 bg-transparent border-[#26262B] rounded cursor-pointer"
                     />
                     <label htmlFor="hintOnly" className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest cursor-pointer group hover:text-white transition-colors">
                        Enable Hint-Only Obfuscation
                     </label>
                  </div>
                </div>

                <div className="mt-10 flex space-x-4">
                  <button 
                    onClick={() => setIsAddingPost(false)}
                    className="flex-1 px-8 py-4 bg-[#1A1A20] text-[#6B7280] rounded-2xl font-bold text-[10px] uppercase tracking-widest hover:text-white transition-all"
                  >
                    Abort
                  </button>
                  <button 
                    onClick={handleCreatePost}
                    disabled={isLoading}
                    className="flex-1 px-8 py-4 bg-[#3b82f6] text-white rounded-2xl font-bold text-[10px] uppercase tracking-widest hover:bg-blue-600 transition-all shadow-lg shadow-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isLoading ? "Transmitting..." : "Transmit"}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
