import type { Response } from 'express';

interface SseClient {
  id: string;
  res: Response;
  channel: 'ADMIN' | 'BATCH';
  batchId?: number;
  studentId?: number;
  connectedAt: string;
}

export interface WiretapEvent {
  id: string;
  ts: string;
  event: string;
  payload: unknown;
}

export interface AdminBroadcastPayload {
  id: string;
  message: string;
  severity: 'INFO' | 'ALERT' | 'OVERRIDE' | 'ECHO_GLITCH';
  sender: string;
  scopeLabel: string;
  ts: string;
}

class RealtimeHub {
  private clients = new Map<string, SseClient>();
  private counter = 0;
  private eventCounter = 0;
  private recentEvents: WiretapEvent[] = [];

  register(res: Response, channel: 'ADMIN' | 'BATCH', batchId?: number, studentId?: number): string {
    const id = `sse_${++this.counter}_${Date.now()}`;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    this.clients.set(id, {
      id,
      res,
      channel,
      batchId,
      studentId,
      connectedAt: new Date().toISOString(),
    });
    this.sendToClient(res, 'connected', { id, serverNow: new Date().toISOString() });

    const pingTimer = setInterval(() => {
      if (!this.clients.has(id)) {
        clearInterval(pingTimer);
        return;
      }
      try {
        res.write(`: ping ${Date.now()}\n\n`);
      } catch {
        this.remove(id);
        clearInterval(pingTimer);
      }
    }, 20_000);

    res.on('close', () => {
      clearInterval(pingTimer);
      this.remove(id);
    });

    return id;
  }

  remove(id: string) {
    this.clients.delete(id);
  }

  private sendToClient(res: Response, event: string, data: unknown) {
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      // Closed socket cleaned up by close listener
    }
  }

  private recordWiretap(event: string, payload: unknown): WiretapEvent {
    const entry: WiretapEvent = {
      id: `evt_${++this.eventCounter}_${Date.now()}`,
      ts: new Date().toISOString(),
      event,
      payload,
    };
    this.recentEvents.unshift(entry);
    if (this.recentEvents.length > 80) {
      this.recentEvents.length = 80;
    }
    return entry;
  }

  broadcastBatchUpdate(batchId: number, payload: unknown) {
    for (const client of this.clients.values()) {
      if (client.channel === 'ADMIN' || (client.channel === 'BATCH' && client.batchId === batchId)) {
        this.sendToClient(client.res, 'batch:update', payload);
      }
    }
  }

  broadcastAdminEvent(event: string, payload: unknown) {
    const entry = this.recordWiretap(event, payload);
    for (const client of this.clients.values()) {
      if (client.channel === 'ADMIN') {
        this.sendToClient(client.res, event, payload);
        this.sendToClient(client.res, 'wiretap:event', entry);
      }
    }
  }

  broadcastToStudents(
    payload: AdminBroadcastPayload,
    target?: { batchId?: number | null; studentId?: number | null }
  ): number {
    let delivered = 0;
    for (const client of this.clients.values()) {
      if (client.channel !== 'BATCH') continue;
      if (target?.studentId && client.studentId !== target.studentId) continue;
      if (target?.batchId && client.batchId !== target.batchId) continue;
      this.sendToClient(client.res, 'admin:broadcast', payload);
      delivered++;
    }
    this.broadcastAdminEvent('admin:broadcast', {
      ...payload,
      deliveredSockets: delivered,
      targetBatchId: target?.batchId ?? null,
      targetStudentId: target?.studentId ?? null,
    });
    return delivered;
  }

  sendSessionCommand(
    studentId: number,
    payload: { action: 'SYNC' | 'KICK'; reason?: string }
  ): number {
    let delivered = 0;
    for (const client of this.clients.values()) {
      if (client.channel === 'BATCH' && client.studentId === studentId) {
        this.sendToClient(client.res, 'session:command', {
          ...payload,
          ts: new Date().toISOString(),
        });
        delivered++;
      }
    }
    return delivered;
  }

  getRecentEvents(limit = 50): WiretapEvent[] {
    return this.recentEvents.slice(0, limit);
  }

  getConnectedCounts() {
    let studentsConnected = 0;
    let adminsConnected = 0;
    const onlineStudentIds = new Set<number>();
    for (const client of this.clients.values()) {
      if (client.channel === 'BATCH') {
        studentsConnected++;
        if (client.studentId) onlineStudentIds.add(client.studentId);
      }
      if (client.channel === 'ADMIN') adminsConnected++;
    }
    return {
      studentsConnected,
      uniqueStudentsConnected: onlineStudentIds.size,
      adminsConnected,
      total: this.clients.size,
    };
  }
}

export const realtimeHub = new RealtimeHub();
