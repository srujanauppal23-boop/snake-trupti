import { joinRoom, selfId, type Room } from 'trystero/mqtt';
import type { Direction, GameState } from './types';

export interface NetworkCallbacks {
  onPeerHello: (peerId: string, name: string) => void;
  onPeerDirection: (peerId: string, dir: Direction) => void;
  onPeerRespawn: (peerId: string, name: string) => void;
  onPeerLeave: (peerId: string) => void;
  onStateSync: (state: GameState, hostId: string) => void;
  onHostChanged: (isHost: boolean, hostId: string) => void;
}

export class P2PRoomClient {
  private room: Room | null = null;
  private sendDirFn: ((data: { d: Direction }, target?: string | null) => Promise<void[]>) | null = null;
  private sendRespawnFn: ((data: { name: string }, target?: string | null) => Promise<void[]>) | null = null;
  private sendStateFn: ((data: { s: string; h: string }, target?: string | null) => Promise<void[]>) | null = null;

  public hostId: string = selfId;
  public isHost = true;
  private knownPeers = new Set<string>([selfId]);

  constructor(private callbacks: NetworkCallbacks) {}

  public get myId(): string {
    return selfId;
  }

  public get peerCount(): number {
    return this.knownPeers.size;
  }

  public connect(roomId: string, playerName: string, createdByMe: boolean): void {
    this.disconnect();
    this.knownPeers = new Set([selfId]);
    this.isHost = createdByMe;
    this.hostId = createdByMe ? selfId : '';

    const room = joinRoom({ appId: 'snake-trupti-arena-v1' }, roomId.toUpperCase());
    this.room = room;

    const [sendHello, onHello] = room.makeAction<{ name: string }>('hello');
    const [sendDir, onDir] = room.makeAction<{ d: Direction }>('dir');
    const [sendRespawn, onRespawn] = room.makeAction<{ name: string }>('respawn');
    const [sendState, onState] = room.makeAction<{ s: string; h: string }>('state');

    this.sendDirFn = sendDir;
    this.sendRespawnFn = sendRespawn;
    this.sendStateFn = sendState;

    room.onPeerJoin((peerId) => {
      this.knownPeers.add(peerId);
      void sendHello({ name: playerName }, peerId);
    });

    room.onPeerLeave((peerId) => {
      this.knownPeers.delete(peerId);
      this.callbacks.onPeerLeave(peerId);
      if (this.hostId === peerId) {
        // Deterministically elect the lowest peerId as new host
        const sorted = Array.from(this.knownPeers).sort();
        this.hostId = sorted[0] ?? selfId;
        this.isHost = this.hostId === selfId;
        this.callbacks.onHostChanged(this.isHost, this.hostId);
      }
    });

    onHello((data, peerId) => {
      this.knownPeers.add(peerId);
      this.callbacks.onPeerHello(peerId, data.name);
    });

    onDir((data, peerId) => {
      if (this.isHost) {
        this.callbacks.onPeerDirection(peerId, data.d);
      }
    });

    onRespawn((data, peerId) => {
      if (this.isHost) {
        this.callbacks.onPeerRespawn(peerId, data.name);
      }
    });

    onState((data, peerId) => {
      if (!this.hostId || this.hostId !== data.h) {
        this.hostId = data.h || peerId;
        this.isHost = this.hostId === selfId;
        this.callbacks.onHostChanged(this.isHost, this.hostId);
      }
      if (!this.isHost) {
        try {
          const parsed = JSON.parse(data.s) as GameState;
          this.callbacks.onStateSync(parsed, this.hostId);
        } catch {
          // Ignore malformed packet
        }
      }
    });

    // Broadcast initial hello to any peers already in the room
    void sendHello({ name: playerName });
  }

  public broadcastState(state: GameState): void {
    if (!this.isHost || !this.sendStateFn) return;
    void this.sendStateFn({ s: JSON.stringify(state), h: selfId });
  }

  public sendDirection(dir: Direction): void {
    if (!this.sendDirFn) return;
    if (this.hostId && this.hostId !== selfId) {
      void this.sendDirFn({ d: dir }, this.hostId);
    } else {
      void this.sendDirFn({ d: dir });
    }
  }

  public sendRespawn(name: string): void {
    if (!this.sendRespawnFn) return;
    if (this.hostId && this.hostId !== selfId) {
      void this.sendRespawnFn({ name }, this.hostId);
    } else {
      void this.sendRespawnFn({ name });
    }
  }

  public disconnect(): void {
    if (this.room) {
      void this.room.leave();
      this.room = null;
    }
    this.sendDirFn = null;
    this.sendRespawnFn = null;
    this.sendStateFn = null;
    this.knownPeers.clear();
  }
}
