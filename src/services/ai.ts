import { db, auth } from './firebase';
import { doc, getDoc } from 'firebase/firestore';
import { withTimeout } from '@/src/lib/async';

export type AIProvider = 'gemini' | 'deepseek' | 'openai';

export interface AIRequest {
  prompt: string;
  systemPrompt?: string;
  jsonMode?: boolean;
}

export const aiService = {
  async getProvider(): Promise<AIProvider> {
    const user = auth.currentUser;
    if (!user) return 'gemini'; // Default to gemini in AI Studio

    const profileRef = doc(db, 'users', user.uid);
    const profileSnap = await getDoc(profileRef);
    
    return (profileSnap.data()?.preferred_ai_provider as AIProvider) || 'gemini';
  },

  async call(req: AIRequest) {
    const provider = await this.getProvider();
    
    const response = await withTimeout(fetch('/api/ai', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ...req,
        provider
      })
    }), 15000);

    if (!response || !response.ok) {
      const errorText = await response?.text().catch(() => 'AI request failed');
      let errorMessage = 'AI request failed';
      try {
        if (errorText?.trim().startsWith('<!doctype') || errorText?.trim().startsWith('<html')) {
           errorMessage = "Neural gateway returned an HTML error page. The AI service may be down at the infrastructure level.";
        } else {
           const errorJson = JSON.parse(errorText || '{}');
           errorMessage = errorJson.error || errorJson.message || errorMessage;
        }
      } catch (e) {
        errorMessage = errorText?.substring(0, 100) || errorMessage;
      }
      throw new Error(errorMessage);
    }

    try {
      const jsonResponse = await response.json();
      if (!jsonResponse.success) {
        throw new Error(jsonResponse.error || "AI task failed without specific error");
      }
      return jsonResponse.data;
    } catch (e: any) {
      throw new Error(e.message || "Malformed AI response received");
    }
  },

  // High-level task helpers
  async generatePaper(subject: string, topic: string, grade: string, difficulty: string, count: number) {
    const prompt = `Generate a study paper.
      Subject: ${subject}
      Topic: ${topic}
      Grade: ${grade}
      Difficulty: ${difficulty}
      Question Count: ${count}
      
      Return as JSON:
      {
        "title": "...",
        "subject": "...",
        "grade": "...",
        "questions": [
          { "id": "1", "text": "...", "type": "MCQ", "options": ["A", "B", "C", "D"], "answer": "A", "explanation": "..." },
          { "id": "2", "text": "...", "type": "TEXT", "answer": "...", "explanation": "..." }
        ]
      }`;

    return this.call({ prompt, jsonMode: true });
  },

  async getChatResponse(messages: any[]) {
    const prompt = JSON.stringify(messages);
    return this.call({ 
      prompt, 
      systemPrompt: "You are a helpful study assistant. Provide concise, grounded answers."
    });
  }
};
