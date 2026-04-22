/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Health Engine for Soma Sana / StudyHub
 * Responsibilities: Central logging, error capture, and interaction monitoring.
 */

export type HealthSeverity = 'info' | 'warning' | 'error' | 'critical';

export interface HealthLog {
  id: string;
  timestamp: string;
  type: 'event' | 'error' | 'ui' | 'network' | 'bug_report';
  severity: HealthSeverity;
  source: string;
  message: string;
  payload?: any;
  context?: string;
  path?: string;
}

class HealthEngine {
  private logs: HealthLog[] = [];
  private maxLogs = 200;
  private listeners: ((logs: HealthLog[]) => void)[] = [];

  constructor() {
    // Load from localStorage if available
    try {
      const saved = localStorage.getItem('studyhub_health_logs');
      if (saved) {
        this.logs = JSON.parse(saved);
      }
    } catch (e) {
      console.error("Failed to load health logs", e);
    }
  }

  initGlobalListeners() {
    if (typeof window === 'undefined') return;
    
    window.addEventListener('error', (e) => {
      this.logError('Global:Error', e.error || e.message, `Line: ${e.lineno}`);
    });

    window.addEventListener('unhandledrejection', (e) => {
      // Benign websocket error from vite
      if (e.reason?.message?.includes('WebSocket closed without opened')) return;
      this.logError('Global:UnhandledRejection', e.reason);
    });
  }

  private persist() {
    try {
      localStorage.setItem('studyhub_health_logs', JSON.stringify(this.logs.slice(-50)));
    } catch (e) {
      // Ignore storage errors
    }
    this.notify();
  }

  private notify() {
    this.listeners.forEach(l => l([...this.logs]));
  }

  subscribe(listener: (logs: HealthLog[]) => void) {
    this.listeners.push(listener);
    listener([...this.logs]);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  log(log: Omit<HealthLog, 'id' | 'timestamp'>) {
    const newLog: HealthLog = {
      ...log,
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      path: window.location.pathname
    };

    this.logs.push(newLog);
    if (this.logs.length > this.maxLogs) {
      this.logs.shift();
    }

    // Console mirror for devs
    if (newLog.severity === 'error' || newLog.severity === 'critical') {
      console.error(`[HealthEngine] ${newLog.source}: ${newLog.message}`, newLog.payload);
    }

    this.persist();
    return newLog;
  }

  logEvent(type: string, payload: any) {
    return this.log({ type: 'event', severity: 'info', source: 'System', message: type, payload });
  }

  logError(source: string, error: any, context?: string) {
    return this.log({ 
      type: 'error', 
      severity: 'error', 
      source, 
      message: error?.message || String(error), 
      payload: error, 
      context 
    });
  }

  logWarning(source: string, message: string, payload?: any) {
    return this.log({
      type: 'event',
      severity: 'warning',
      source,
      message,
      payload
    });
  }

  logUIAction(action: string, status: 'success' | 'failure' | 'pending', details?: any) {
    return this.log({ 
      type: 'ui', 
      severity: status === 'failure' ? 'warning' : 'info', 
      source: 'UI', 
      message: `${action} [${status}]`, 
      payload: details 
    });
  }

  logNetwork(request: string, status: number, details?: any) {
    return this.log({ 
      type: 'network', 
      severity: status >= 400 ? 'error' : 'info', 
      source: 'Network', 
      message: `${request} - Status: ${status}`, 
      payload: details 
    });
  }

  getLogs() {
    return [...this.logs];
  }

  clearLogs() {
    this.logs = [];
    localStorage.removeItem('studyhub_health_logs');
    this.persist();
  }

  getStatus(): 'stable' | 'warning' | 'critical' {
    const recent = this.logs.slice(-20);
    const errors = recent.filter(l => l.severity === 'error').length;
    const criticals = recent.filter(l => l.severity === 'critical').length;

    if (criticals > 0) return 'critical';
    if (errors > 3) return 'warning';
    return 'stable';
  }
  async attemptRecovery(error: any, actionName: string): Promise<boolean> {
    this.logWarning('Recovery', `Attempting recovery for ${actionName}`, error);
    
    // Recovery Strategies
    const message = error?.message?.toLowerCase() || '';
    
    // Strategy 1: Firebase Permission Denied (Auth stale)
    if (message.includes('missing or insufficient permissions')) {
       this.log({ type: 'event', severity: 'warning', source: 'Recovery', message: 'Triggered auth refresh strategy.' });
       // We can't synchronously fix auth here, but we can notify the UI to show a re-auth modal.
       window.dispatchEvent(new CustomEvent('auth-refresh-required'));
       return false; // Can't auto-continue
    }
    
    // Strategy 2: Network partition (Client offline)
    if (message.includes('offline') || message.includes('failed to fetch')) {
       this.log({ type: 'event', severity: 'warning', source: 'Recovery', message: 'Triggered network backoff strategy.' });
       await new Promise(resolve => setTimeout(resolve, 2000));
       // Assume we wait a bit and hope the network is back
       return true; 
    }

    // Default: cannot recover autonomously
    return false;
  }
}

export const healthEngine = new HealthEngine();

/**
 * Higher-order helper to wrap async actions with health logging and recovery.
 */
export async function withHealth<T>(
  actionName: string, 
  fn: () => Promise<T>,
  options?: { 
    silent?: boolean,
    retries?: number,
    onSuccess?: (res: T) => void,
    onError?: (err: any) => void
  }
): Promise<{ success: true, data: T } | { success: false, error: any }> {
  let attempt = 0;
  const maxRetries = options?.retries !== undefined ? options.retries : 1;

  healthEngine.logUIAction(actionName, 'pending');

  while (attempt <= maxRetries) {
    try {
      const result = await fn();
      healthEngine.logUIAction(actionName, 'success');
      options?.onSuccess?.(result);
      return { success: true, data: result };
    } catch (error: any) {
      attempt++;
      healthEngine.logError(actionName, error, `Attempt ${attempt}`);
      
      if (attempt <= maxRetries) {
        const recovered = await healthEngine.attemptRecovery(error, actionName);
        if (recovered) {
           healthEngine.logWarning('Recovery', `Recovery successful, retrying ${actionName}...`);
           continue;
        }
      }

      options?.onError?.(error);
      if (!options?.silent) {
         window.dispatchEvent(new CustomEvent('health-error', { 
           detail: { action: actionName, error } 
         }));
      }
      return { success: false, error };
    }
  }

  return { success: false, error: new Error('Exhausted retries') };
}
