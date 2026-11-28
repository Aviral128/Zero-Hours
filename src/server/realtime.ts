import type { Response } from 'express';

interface SseClient {
  id: string;
  res: Response;
  channel: 'ADMIN' | 'BATCH';
  batchId?: number;
  studentId?: number;
}

class RealtimeHub {
  private clients = new Map<string, SseClient>();
  private counter = 0;

  register(res: Response, channel: 'ADMIN' | 'BATCH', batchId?: number, studentId?: number): string {
    const id = `sse_${++this.counter}_${Date.now()}`;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    this.clients.set(id, { id, res, channel, batchId, studentId });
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

  broadcastBatchUpdate(batchId: number, payload: unknown) {
    for (const client of this.clients.values()) {
      if (client.channel === 'ADMIN' || (client.channel === 'BATCH' && client.batchId === batchId)) {
        this.sendToClient(client.res, 'batch:update', payload);
      }
    }
  }

  broadcastAdminEvent(event: string, payload: unknown) {
    for (const client of this.clients.values()) {
      if (client.channel === 'ADMIN') {
        this.sendToClient(client.res, event, payload);
      }
    }
  }

  getConnectedCounts() {
    let studentsConnected = 0;
    let adminsConnected = 0;
    for (const client of this.clients.values()) {
      if (client.channel === 'BATCH') studentsConnected++;
      if (client.channel === 'ADMIN') adminsConnected++;
    }
    return { studentsConnected, adminsConnected, total: this.clients.size };
  }
}

export const realtimeHub = new RealtimeHub();
