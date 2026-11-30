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
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    // Single shared heartbeat timer scales cleanly to 600+ concurrent SSE clients (instead of 600 separate timers)
    this.heartbeatTimer = setInterval(() => {
      if (this.clients.size === 0) return;
      const frame = `: ping ${Date.now()}\n\n`;
      for (const [id, client] of this.clients) {
        if (client.res.writableEnded || client.res.destroyed) {
          this.clients.delete(id);
          continue;
        }
        try {
          client.res.write(frame);
        } catch {
          this.clients.delete(id);
        }
      }
    }, 20_000);
    this.heartbeatTimer.unref?.();
  }

  register(res: Response, channel: 'ADMIN' | 'BATCH', batchId?: number, studentId?: number): string {
    const id = `sse_${++this.counter}_${Date.now()}`;
    res.req?.socket?.setTimeout(0);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    this.clients.set(id, {
      id,
      res,
      channel,
      batchId,
      studentId,
      connectedAt: new Date().toISOString(),
    });
    this.writeFrame(id, res, this.formatFrame('connected', { id, serverNow: new Date().toISOString() }));

    res.on('close', () => {
      this.remove(id);
    });

    return id;
  }

  remove(id: string) {
    this.clients.delete(id);
  }

  private formatFrame(event: string, data: unknown): string {
    return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  }

  private writeFrame(id: string, res: Response, frame: string): boolean {
    if (res.writableEnded || res.destroyed) {
      this.clients.delete(id);
      return false;
    }
    try {
      res.write(frame);
      return true;
    } catch {
      this.clients.delete(id);
      return false;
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
    const frame = this.formatFrame('batch:update', payload);
    for (const [id, client] of this.clients) {
      if (client.channel === 'ADMIN' || (client.channel === 'BATCH' && client.batchId === batchId)) {
        this.writeFrame(id, client.res, frame);
      }
    }
  }

  broadcastAdminEvent(event: string, payload: unknown) {
    const entry = this.recordWiretap(event, payload);
    const eventFrame = this.formatFrame(event, payload);
    const wiretapFrame = this.formatFrame('wiretap:event', entry);
    for (const [id, client] of this.clients) {
      if (client.channel === 'ADMIN') {
        this.writeFrame(id, client.res, eventFrame);
        this.writeFrame(id, client.res, wiretapFrame);
      }
    }
  }

  broadcastToStudents(
    payload: AdminBroadcastPayload,
    target?: { batchId?: number | null; studentId?: number | null }
  ): number {
    let delivered = 0;
    const frame = this.formatFrame('admin:broadcast', payload);
    for (const [id, client] of this.clients) {
      if (client.channel !== 'BATCH') continue;
      if (target?.studentId && client.studentId !== target.studentId) continue;
      if (target?.batchId && client.batchId !== target.batchId) continue;
      if (this.writeFrame(id, client.res, frame)) {
        delivered++;
      }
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
    const frame = this.formatFrame('session:command', {
      ...payload,
      ts: new Date().toISOString(),
    });
    for (const [id, client] of this.clients) {
      if (client.channel === 'BATCH' && client.studentId === studentId) {
        if (this.writeFrame(id, client.res, frame)) {
          delivered++;
        }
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
    for (const [id, client] of this.clients) {
      if (client.res.writableEnded || client.res.destroyed) {
        this.clients.delete(id);
        continue;
      }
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
