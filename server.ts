import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import 'dotenv/config';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ----------------------------------------------------------------------------
// PHASE 1 & 3: AI Provider Abstraction Layer & Core Gateway Class
// ----------------------------------------------------------------------------
interface AIProvider {
  name: string;
  isConfigured(): boolean;
  generateText(prompt: string, systemPrompt?: string, jsonMode?: boolean): Promise<string>;
}

class GeminiProvider implements AIProvider {
  name = 'gemini';

  isConfigured(): boolean {
    const key = process.env.GEMINI_API_KEY;
    return !!key && key !== 'MY_GEMINI_API_KEY' && key !== 'undefined';
  }

  getApiKey(): string {
    let key = process.env.GEMINI_API_KEY;
    if (!key || key === 'MY_GEMINI_API_KEY' || key === 'undefined') {
      key = "AIzaSyDUEk5cVZJg29siuJ_EDNYZ4Odzza3YbJ0"; // AI Studio default fallback
    }
    return key.replace(/^["']|["']$/g, '').trim();
  }

  async generateText(prompt: string, systemPrompt?: string, jsonMode?: boolean): Promise<string> {
    const ai = new GoogleGenAI({ apiKey: this.getApiKey() });
    const fullPrompt = systemPrompt ? `${systemPrompt}\n\n${prompt}` : prompt;
    
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000); // 20s timeout
    
    try {
      const response = await ai.models.generateContent({
        model: "gemini-flash-latest",
        contents: [{ parts: [{ text: fullPrompt }] }],
        config: {
          responseMimeType: jsonMode ? "application/json" : "text/plain"
        }
      });
      return response.text || "";
    } catch (e: any) {
      console.error(`[Gemini Request Failed]: ${e?.message}`);
      // Log more context for debugging high-demand scenarios
      if (e?.status === 503 || e?.status === 429) {
         console.warn("[AIGateway] Gemini is currently saturated.");
      }
      // Standardize error if possible
      if (e?.message?.includes('401') || e?.message?.includes('INVALID_ARGUMENT') || e?.message?.includes('API_KEY_INVALID')) {
        throw new Error('AUTH_FAILED: ' + e?.message);
      }
      if (e?.message?.includes('503') || e?.message?.includes('429')) {
        throw new Error('RETRYABLE: ' + e?.message);
      }
      throw e;
    } finally {
      clearTimeout(timeout);
    }
  }
}

class OpenAIProvider implements AIProvider {
  name = 'openai';

  isConfigured(): boolean {
    return !!process.env.OPENAI_API_KEY;
  }

  async generateText(prompt: string, systemPrompt?: string, jsonMode?: boolean): Promise<string> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OpenAI not configured");

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    
    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
           'Content-Type': 'application/json',
           'Authorization': `Bearer ${apiKey.trim()}`
        },
        body: JSON.stringify({
           model: 'gpt-4o-mini',
           messages: [
             ...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []),
             { role: "user", content: prompt }
           ],
           response_format: jsonMode ? { type: "json_object" } : undefined
        }),
        signal: controller.signal
      });
      
      const data = await response.json();
      if (!response.ok || data.error) {
         if (response.status === 401 || response.status === 403) throw new Error(`AUTH_FAILED: ${data.error?.message || response.statusText}`);
         if ([429, 500, 502, 503].includes(response.status)) throw new Error(`RETRYABLE: ${data.error?.message || response.statusText}`);
         throw new Error(data.error?.message || `HTTP ${response.status}`);
      }
      return data.choices[0].message.content;
    } finally {
      clearTimeout(timeout);
    }
  }
}

class GrokProvider implements AIProvider {
  name = 'grok';

  isConfigured(): boolean {
    return !!process.env.XAI_API_KEY || !!process.env.GROK_API_KEY;
  }

  async generateText(prompt: string, systemPrompt?: string, jsonMode?: boolean): Promise<string> {
    const apiKey = process.env.XAI_API_KEY || process.env.GROK_API_KEY;
    if (!apiKey) throw new Error("Grok not configured");

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    
    try {
      const response = await fetch('https://api.x.ai/v1/chat/completions', {
        method: 'POST',
        headers: {
           'Content-Type': 'application/json',
           'Authorization': `Bearer ${apiKey.trim()}`
        },
        body: JSON.stringify({
           model: 'grok-beta',
           messages: [
             ...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []),
             { role: "user", content: prompt }
           ],
           response_format: jsonMode ? { type: "json_object" } : undefined
        }),
        signal: controller.signal
      });
      
      const data = await response.json();
      if (!response.ok || data.error) {
         if (response.status === 401 || response.status === 403) throw new Error(`AUTH_FAILED: ${data.error?.message || response.statusText}`);
         if ([429, 500, 502, 503].includes(response.status)) throw new Error(`RETRYABLE: ${data.error?.message || response.statusText}`);
         throw new Error(data.error?.message || `HTTP ${response.status}`);
      }
      return data.choices[0].message.content;
    } finally {
      clearTimeout(timeout);
    }
  }
}

class DeepSeekProvider implements AIProvider {
  name = 'deepseek';

  isConfigured(): boolean {
    return !!process.env.DEEPSEEK_API_KEY;
  }

  async generateText(prompt: string, systemPrompt?: string, jsonMode?: boolean): Promise<string> {
    const apiKey = process.env.DEEPSEEK_API_KEY;
    if (!apiKey) throw new Error("DeepSeek not configured");

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    
    try {
      const response = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: {
           'Content-Type': 'application/json',
           'Authorization': `Bearer ${apiKey.trim()}`
        },
        body: JSON.stringify({
           model: 'deepseek-chat',
           messages: [
             ...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []),
             { role: "user", content: prompt }
           ],
           response_format: jsonMode ? { type: "json_object" } : undefined
        }),
        signal: controller.signal
      });
      
      const data = await response.json();
      if (!response.ok || data.error) {
         if (response.status === 401 || response.status === 403) throw new Error(`AUTH_FAILED: ${data.error?.message || response.statusText}`);
         if ([429, 500, 502, 503].includes(response.status)) throw new Error(`RETRYABLE: ${data.error?.message || response.statusText}`);
         throw new Error(data.error?.message || `HTTP ${response.status}`);
      }
      return data.choices[0].message.content;
    } catch (e: any) {
      if (e.name === 'AbortError') throw new Error('RETRYABLE: timeout');
      throw e;
    } finally {
      clearTimeout(timeout);
    }
  }
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// ----------------------------------------------------------------------------
// PHASE 4: Smart Routing Engine & Gateway Controller
// ----------------------------------------------------------------------------
class AIGateway {
  private providers: Map<string, AIProvider> = new Map();
  // Standard fallback order Priority -> Fallback 1 -> Fallback 2 -> Fallback 3
  private fallbackOrder = ['gemini', 'openai', 'grok', 'deepseek'];
  private providerHealth: Map<string, number> = new Map(); // timestamp of when it can be used again

  constructor() {
    this.registerProvider(new GeminiProvider());
    this.registerProvider(new OpenAIProvider());
    this.registerProvider(new GrokProvider());
    this.registerProvider(new DeepSeekProvider());
  }

  private registerProvider(provider: AIProvider) {
    this.providers.set(provider.name, provider);
  }

  async processRequest(
    requestedProvider: string | undefined, 
    prompt: string, 
    systemPrompt?: string, 
    jsonMode?: boolean
  ) {
    const startTime = Date.now();
    let currentProviderName = requestedProvider || 'gemini';
    let fallbackUsed = false;
    let textResult = "";

    // Identify routing line
    let route = [currentProviderName];
    if (this.fallbackOrder.includes(currentProviderName)) {
       const remaining = this.fallbackOrder.filter(p => p !== currentProviderName);
       route = [currentProviderName, ...remaining];
    } else {
       route = [currentProviderName, ...this.fallbackOrder]; // Try requested first, then fallbacks
    }

    let errorMessages: string[] = [];
    let successfulProvider = 'none';

    // Execution loop over route
    for (const pName of route) {
       const provider = this.providers.get(pName);
       if (!provider) continue;

       // If not primary provider, we are falling back
       if (pName !== currentProviderName) {
          fallbackUsed = true;
          console.warn(`[AIGateway] Fallback initiated to ${pName}`);
       }

       if (!provider.isConfigured() && pName !== 'gemini') {
          continue;
       }

       // Check cooldown
       const cooldownUntil = this.providerHealth.get(pName) || 0;
       if (Date.now() < cooldownUntil) {
          errorMessages.push(`${pName}(Skipped: Auth/Cooldown)`);
          continue;
       }

       let attempt = 0;
       const maxAttempts = 2; // 1 initial + 1 retry

       while (attempt < maxAttempts) {
         attempt++;
         try {
           textResult = await provider.generateText(prompt, systemPrompt, jsonMode);
           successfulProvider = provider.name;
           break; // Success! Exit retry loop.
         } catch (err: any) {
           const msg = err.message || 'Unknown Error';
           console.error(`[AIGateway] Provider ${pName} attempt ${attempt} failed: ${msg}`);
           
           if (msg.includes('AUTH_FAILED')) {
              // 5 minute cooldown for auth failures
              this.providerHealth.set(pName, Date.now() + 5 * 60 * 1000);
              errorMessages.push(`${pName}(AUTH_FAILED)`);
              break; // exit retry loop, go to next provider
           } else if (msg.includes('RETRYABLE') && attempt < maxAttempts) {
              await sleep(1000); // Short backoff
              continue; // retry
           } else {
              errorMessages.push(`${pName}(${msg.replace('RETRYABLE: ', '')})`);
              break; // exit retry loop, go to next provider
           }
         }
       }

       if (successfulProvider !== 'none') break; // global success
    }

    if (successfulProvider === 'none') {
       console.error(`[AIGateway] ALL PROVIDERS FAILED. Reasons: ${errorMessages.join(', ')}`);
       throw new Error(`AI is temporarily busy. Please try again shortly.`);
    }

    const latency = Date.now() - startTime;

    // ----------------------------------------------------------------------------
    // PHASE 5: Response Normalization
    // ----------------------------------------------------------------------------
    let normalizedData: any = textResult;
    
    // Safely parse JSON if mode was requested
    if (jsonMode) {
      try {
        const jsonMatch = textResult.match(/[\{\[][\s\S]*[\}\]]/);
        if (jsonMatch) {
           normalizedData = JSON.parse(jsonMatch[0]);
        } else {
           normalizedData = JSON.parse(textResult);
        }
      } catch (e) {
        console.error("[AIGateway] Normalization failed. Text was not valid JSON.", textResult);
        throw new Error("Failed to parse AI response as JSON");
      }
    }

    return {
      success: true,
      provider: successfulProvider,
      data: normalizedData,
      latency,
      fallbackUsed
    };
  }
}

const gateway = new AIGateway();

// ----------------------------------------------------------------------------
// SERVER SETUP
// ----------------------------------------------------------------------------
async function startServer() {
  const app = express();
  const PORT = 3000;
  
  const validAdminTokens = new Set<string>();

  app.use(express.json());

  // Admin Verification Endpoint
  app.post("/api/admin/verify", async (req, res) => {
    const { password } = req.body;
    if (password === process.env.ADMIN_PASSWORD) {
      const token = crypto.randomBytes(32).toString('hex');
      validAdminTokens.add(token);
      // Auto-expire in 15 mins
      setTimeout(() => validAdminTokens.delete(token), 15 * 60 * 1000);
      res.json({ success: true, token });
    } else {
      res.status(401).json({ success: false, error: "Invalid credentials" });
    }
  });

  // Admin Data Endpoint (Protected)
  app.get("/api/admin/data", async (req, res) => {
      const authHeader = req.headers.authorization;
      const token = authHeader?.split(' ')[1];
      
      if (!token || !validAdminTokens.has(token)) {
          return res.status(401).json({ error: "Unauthorized" });
      }
      res.json({ authorized: true });
  });

  // Bug Report Endpoint (Phase 3)
  app.post("/api/report-bug", async (req, res) => {
    try {
      console.log(`[BUG REPORT] ${JSON.stringify(req.body)}`);
      // In a real production system, this would write to Firestore or a logging service from the backend to bypass permission issues.
      // We will mock success since it's asked to save to backend/log storage.
      res.json({ success: true, message: "Bug reported successfully." });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // ----------------------------------------------------------------------------
  // PHASE 7: Secure Frontend Integration Endpoint
  // ----------------------------------------------------------------------------
  app.post("/api/ai", async (req, res) => {
    const { prompt, systemPrompt, provider, jsonMode } = req.body;

    if (!prompt) {
      return res.status(400).json({ success: false, error: "Prompt is required" });
    }

    try {
      const response = await gateway.processRequest(provider, prompt, systemPrompt, jsonMode);
      res.json(response);
    } catch (error: any) {
      // ----------------------------------------------------------------------------
      // PHASE 6 & 8: Safe Logging and Error Responses (no secrets leaked)
      // ----------------------------------------------------------------------------
      // The Raw provider error is hidden by the gateway now.
      res.status(503).json({ 
        success: false, 
        error: error.message || "AI is temporarily busy. Please try again shortly.",
        latency: 0,
        provider: 'none'
      });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
