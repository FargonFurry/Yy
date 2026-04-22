import { db, auth } from './firebase';
import { collection, addDoc, getDoc, doc, updateDoc, query, where, getDocs, setDoc, increment } from 'firebase/firestore';
import { aiService } from './ai';
import { notificationService } from './notifications';
import { profileService } from './userProfile';

export const studyService = {
  async addToFeed(type: string, metadata: any = {}) {
    const user = auth.currentUser;
    if (!user) return;
    try {
      const profileSnap = await getDoc(doc(db, 'users', user.uid));
      await addDoc(collection(db, 'activity_feed'), {
        user_id: user.uid,
        activity_type: type,
        metadata: metadata,
        created_at: new Date().toISOString(),
        profiles: profileSnap.exists() ? profileSnap.data() : { display_name: 'Unknown Entity' }
      });
    } catch (e) {
      console.error("[Study:Feed] Uplink failure:", e);
    }
  },

  async generatePaper(topic: string, difficulty: string, count: number) {
    const user = auth.currentUser;
    if (!user) throw new Error('Not logged in');

    const profileRef = doc(db, 'users', user.uid);
    const profileSnap = await getDoc(profileRef);
    const grade = profileSnap.data()?.grade_level || "General";
    
    const paperData = await aiService.generatePaper("General", topic, grade, difficulty, count);
    
    const paper = {
      user_id: user.uid,
      topic,
      difficulty,
      content: JSON.stringify(paperData.questions),
      created_at: new Date().toISOString()
    };

    await addDoc(collection(db, 'papers'), paper);
    await profileService.applyXP(20);
    await this.addToFeed("paper_generation", { topic });
    
    await notificationService.createNotification(user.uid, {
      title: 'Neural Matrix Generated',
      message: `Cognitive framework for "${topic}" has been de-crypted.`,
      type: 'ai'
    });
    
    return { ...paper, questions: paperData.questions };
  },

  async submitAnswers(paperId: string, questions: any[], answers: string[]) {
    const user = auth.currentUser;
    if (!user) throw new Error('Not logged in');

    const prompt = `Grade these answers for a study paper.
      Questions: ${JSON.stringify(questions)}
      User Answers: ${JSON.stringify(answers)}
      
      Return as JSON:
      {
        "analysis": "...",
        "overall_score": 85,
        "errors": [
          { "questionIndex": 0, "errorType": "...", "correction": "..." }
        ]
      }`;

    const results = await aiService.call({ prompt, jsonMode: true });

    await addDoc(collection(db, 'performance'), {
      user_id: user.uid,
      paper_id: paperId,
      results,
      created_at: new Date().toISOString()
    });

    const score = results.overall_score || 0;
    const bonusXp = Math.floor(score / 2);
    await profileService.applyXP(50 + bonusXp);
    await this.addToFeed("paper_submission", { score });

    // Update topic progress
    const paperSnap = await getDoc(doc(db, 'papers', paperId));
    if (paperSnap.exists()) {
       const paperData = paperSnap.data();
       if (paperData.topic) {
          const topicsQuery = query(collection(db, 'topics'), where('title', '==', paperData.topic));
          const topicsSnap = await getDocs(topicsQuery);
          if (!topicsSnap.empty) {
             const topicId = topicsSnap.docs[0].id;
             const progressQuery = query(collection(db, 'topic_progress'), where('user_id', '==', user.uid), where('topic_id', '==', topicId));
             const progressSnap = await getDocs(progressQuery);
             if (!progressSnap.empty) {
                const progressDoc = progressSnap.docs[0];
                const currentMastery = progressDoc.data().mastery_percentage || 0;
                // increase mastery based on score. If score > 80, +10. If score > 50, +5.
                const masteryGain = score > 80 ? 10 : (score > 50 ? 5 : 0);
                await updateDoc(progressDoc.ref, {
                   mastery_percentage: Math.min(100, currentMastery + masteryGain)
                });
             } else {
                const masteryGain = score > 80 ? 10 : (score > 50 ? 5 : 0);
                await addDoc(collection(db, 'topic_progress'), {
                   user_id: user.uid,
                   topic_id: topicId,
                   mastery_percentage: masteryGain
                });
             }
          }
       }
    }

    await notificationService.createNotification(user.uid, {
      title: 'Performance Registry Updated',
      message: `Diagnostic score of ${score}% has been archived in your profile.`,
      type: 'report'
    });

    return results;
  },

  async summarizeYouTube(videoUrl: string) {
    const user = auth.currentUser;
    if (!user) throw new Error('Not logged in');

    const prompt = `Summarize this YouTube video into conceptual flashcards.
      URL: ${videoUrl}
      
      Return as JSON { "topic": "...", "flashcards": [{ "front": "...", "back": "..." }] }`;

    const res = await aiService.call({ prompt, jsonMode: true });
    
    const cards = res.flashcards.map((c: any) => ({
      user_id: user.uid,
      front: c.front,
      back: c.back,
      next_review: new Date().toISOString()
    }));

    for (const card of cards) {
      await addDoc(collection(db, 'flashcards'), card);
    }
    await profileService.applyXP(30);
    await this.addToFeed("youtube_summary", { topic: res.topic });

    await notificationService.createNotification(user.uid, {
      title: 'Transmission Summarized',
      message: `Visual data from YouTube has been distilled into ${cards.length} cards.`,
      type: 'ai'
    });

    return res;
  },

  async generateFromDocument(content: string) {
    const user = auth.currentUser;
    if (!user) throw new Error('Not logged in');

    const prompt = `Convert this document content into a set of study questions.
      Content: ${content}
      
      Return JSON: { "topic": "...", "questions": [...] }`;

    const res = await aiService.call({ prompt, jsonMode: true });
    
    const paper = {
      user_id: user.uid,
      topic: res.topic || "Document Analysis",
      difficulty: "medium",
      content: JSON.stringify(res.questions),
      created_at: new Date().toISOString()
    };

    await addDoc(collection(db, 'papers'), paper);
    await profileService.applyXP(50);
    await this.addToFeed("document_analysis", { topic: paper.topic });

    await notificationService.createNotification(user.uid, {
      title: 'Cortex Extraction Complete',
      message: `Static document data has been re-parsed into active study sessions.`,
      type: 'ai'
    });

    return { ...paper, questions: res.questions };
  }
};
