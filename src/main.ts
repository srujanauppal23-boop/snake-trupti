import './styles.css';
import { chooseBotDirection } from './bots';
import { createInitialState, queueDirection, removeSnake, spawnSnake, stepGame } from './engine';
import { P2PRoomClient } from './network';
import { ArenaRenderer } from './renderer';
import type { Direction, GameState } from './types';

type PlayMode = 'online' | 'solo' | 'local2p';

const GRID_W = 56;
const GRID_H = 36;
const TICK_MS = 95;

const app = document.getElementById('app')!;
app.innerHTML = `
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <h1>🐍 Snake Trupti</h1>
        <span id="status-badge" class="badge">Lobby</span>
      </div>
      <div id="room-bar" class="room-bar" style="display: none;">
        <span id="room-code-pill" class="room-code-pill">ROOM: ------</span>
        <button id="copy-link-btn" class="secondary">Copy Invite Link</button>
        <button id="leave-btn" class="danger">Leave Match</button>
      </div>
    </header>

    <div class="main-grid">
      <div class="arena-card">
        <canvas id="arena"></canvas>

        <div class="touch-dpad" aria-label="Touch Controls">
          <div></div>
          <button data-dir="up">▲</button>
          <div></div>
          <button data-dir="left">◀</button>
          <button data-dir="down">▼</button>
          <button data-dir="right">▶</button>
        </div>

        <div id="lobby-overlay" class="overlay">
          <div class="panel-box">
            <h2>Multiplayer Snake Arena</h2>
            <p>Each snake spawns in a unique color. Crash into another snake's body and you die — dropping glowing food orbs along your entire body!</p>

            <div class="field">
              <label for="player-name">Your Nickname</label>
              <input id="player-name" type="text" maxlength="16" placeholder="e.g. Trupti" value="Player" />
            </div>

            <div class="field">
              <label for="bot-count">AI Bot Snakes (for instant action)</label>
              <select id="bot-count">
                <option value="0">0 Bots (Humans Only)</option>
                <option value="3">3 AI Bots</option>
                <option value="5" selected>5 AI Bots</option>
                <option value="8">8 AI Bots</option>
              </select>
            </div>

            <div class="row">
              <button id="create-room-btn" class="primary">Create Online Room</button>
              <button id="solo-bots-btn" class="secondary">Play vs AI Bots</button>
            </div>

            <button id="local-2p-btn" class="secondary">Local 2-Player (WASD + Arrows)</button>

            <div class="field">
              <label for="join-code">Or Join Existing Online Room Code</label>
              <div class="row">
                <input id="join-code" type="text" maxlength="10" placeholder="Enter 6-char code" />
                <button id="join-room-btn" class="primary" style="flex: 0 0 110px;">Join Room</button>
              </div>
            </div>
          </div>
        </div>

        <div id="death-overlay" class="overlay hidden">
          <div class="panel-box">
            <h2 id="death-title">You Crashed!</h2>
            <p id="death-desc">Your snake dropped food along its body.</p>
            <div class="row">
              <button id="respawn-btn" class="primary">Respawn Now (Space)</button>
              <button id="back-lobby-btn" class="secondary">Back to Lobby</button>
            </div>
          </div>
        </div>
      </div>

      <aside class="sidebar">
        <div class="side-card">
          <h3>Leaderboard</h3>
          <ul id="leaderboard" class="leaderboard-list"></ul>
        </div>

        <div class="side-card">
          <h3>Kill Feed</h3>
          <ul id="kill-feed" class="kill-list">
            <li class="kill-item">Waiting for match start...</li>
          </ul>
        </div>

        <div class="side-card">
          <h3>Controls &amp; Rules</h3>
          <ul class="rules-list">
            <li><strong>Move:</strong> Arrow keys or W / A / S / D</li>
            <li><strong>Local 2P:</strong> P1 uses WASD, P2 uses Arrows</li>
            <li><strong>Body Rule:</strong> Hit another snake's body = instant death + food dropped along your body!</li>
            <li><strong>Color:</strong> Every snake gets a distinct color.</li>
          </ul>
        </div>
      </aside>
    </div>
  </div>
`;

const canvas = document.getElementById('arena') as HTMLCanvasElement;
const renderer = new ArenaRenderer(canvas);
renderer.resize(GRID_W, GRID_H);
window.addEventListener('resize', () => renderer.resize(GRID_W, GRID_H));

const statusBadge = document.getElementById('status-badge')!;
const roomBar = document.getElementById('room-bar')!;
const roomCodePill = document.getElementById('room-code-pill')!;
const copyLinkBtn = document.getElementById('copy-link-btn')!;
const leaveBtn = document.getElementById('leave-btn')!;
const lobbyOverlay = document.getElementById('lobby-overlay')!;
const deathOverlay = document.getElementById('death-overlay')!;
const deathTitle = document.getElementById('death-title')!;
const deathDesc = document.getElementById('death-desc')!;
const leaderboardEl = document.getElementById('leaderboard')!;
const killFeedEl = document.getElementById('kill-feed')!;

const playerNameInput = document.getElementById('player-name') as HTMLInputElement;
const botCountSelect = document.getElementById('bot-count') as HTMLSelectElement;
const joinCodeInput = document.getElementById('join-code') as HTMLInputElement;

let mode: PlayMode = 'solo';
let inMatch = false;
let currentRoomCode = '';
let gameState: GameState = createInitialState(GRID_W, GRID_H, 26);
let tickTimer: number | null = null;
let rafId: number | null = null;
let botIds: string[] = [];
const pendingPeerNames = new Map<string, string>();

const p1Id = () => (mode === 'online' ? p2p.myId : 'local_p1');
const p2Id = 'local_p2';

const p2p = new P2PRoomClient({
  onPeerHello: (peerId, name) => {
    pendingPeerNames.set(peerId, name);
    if (p2p.isHost && inMatch && mode === 'online') {
      if (!gameState.snakes[peerId]) {
        spawnSnake(gameState, peerId, name, false);
      }
      p2p.broadcastState(gameState);
    }
    updateBadge();
  },
  onPeerDirection: (peerId, dir) => {
    const snake = gameState.snakes[peerId];
    if (snake) queueDirection(snake, dir);
  },
  onPeerRespawn: (peerId, name) => {
    spawnSnake(gameState, peerId, name || pendingPeerNames.get(peerId) || 'Player', false);
  },
  onPeerLeave: (peerId) => {
    pendingPeerNames.delete(peerId);
    if (p2p.isHost && gameState.snakes[peerId]) {
      removeSnake(gameState, peerId);
    }
    updateBadge();
  },
  onStateSync: (state) => {
    gameState = state;
    renderSidebar();
    checkLocalDeathOverlay();
  },
  onHostChanged: (isHost) => {
    if (isHost && inMatch && mode === 'online') {
      // Ensure all known peers exist
      if (!gameState.snakes[p2p.myId]) {
        spawnSnake(gameState, p2p.myId, getPlayerName(), false);
      }
      startAuthoritativeLoop();
    }
    updateBadge();
  },
});

function getPlayerName(): string {
  return playerNameInput.value.trim() || 'Player';
}

function randomRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function updateBadge(): void {
  if (!inMatch) {
    statusBadge.textContent = 'Lobby';
    return;
  }
  if (mode === 'solo') {
    statusBadge.textContent = `Solo vs ${botIds.length} Bots`;
  } else if (mode === 'local2p') {
    statusBadge.textContent = 'Local 2-Player';
  } else {
    const role = p2p.isHost ? 'Host' : 'Peer';
    statusBadge.textContent = `Online (${role} · ${p2p.peerCount} connected)`;
  }
}

function spawnBots(count: number): void {
  botIds = [];
  const botNames = ['Nova', 'Byte', 'Pixel', 'Vortex', 'Echo', 'Glitch', 'Spark', 'Apex'];
  for (let i = 0; i < count; i++) {
    const id = `bot_${i + 1}`;
    botIds.push(id);
    spawnSnake(gameState, id, `${botNames[i % botNames.length]} (Bot)`, true);
  }
}

function startAuthoritativeLoop(): void {
  if (tickTimer !== null) window.clearInterval(tickTimer);
  tickTimer = window.setInterval(() => {
    if (!inMatch) return;
    if (mode === 'online' && !p2p.isHost) return;

    // Respawn dead bots automatically after a short delay
    for (const bid of botIds) {
      const b = gameState.snakes[bid];
      if (b && !b.alive && gameState.tick % 24 === 0) {
        spawnSnake(gameState, bid, b.name, true);
      } else if (b && b.alive) {
        chooseBotDirection(b, gameState);
      }
    }

    stepGame(gameState);

    if (mode === 'online' && p2p.isHost) {
      p2p.broadcastState(gameState);
    }
    renderSidebar();
    checkLocalDeathOverlay();
  }, TICK_MS);
}

function startRenderLoop(): void {
  if (rafId !== null) cancelAnimationFrame(rafId);
  const frame = (now: number) => {
    const locals = new Set<string>([p1Id()]);
    if (mode === 'local2p') locals.add(p2Id);
    renderer.render(gameState, locals, now);
    rafId = requestAnimationFrame(frame);
  };
  rafId = requestAnimationFrame(frame);
}

function startMatch(selectedMode: PlayMode, roomCode = '', createdByMe = true): void {
  mode = selectedMode;
  inMatch = true;
  currentRoomCode = roomCode;
  lobbyOverlay.classList.add('hidden');
  deathOverlay.classList.add('hidden');
  roomBar.style.display = 'flex';

  const botCount = Number(botCountSelect.value) || 0;
  gameState = createInitialState(GRID_W, GRID_H, 26);
  botIds = [];

  if (mode === 'solo') {
    roomCodePill.textContent = 'MODE: SOLO';
    copyLinkBtn.style.display = 'none';
    spawnSnake(gameState, p1Id(), getPlayerName(), false);
    spawnBots(Math.max(1, botCount));
    startAuthoritativeLoop();
  } else if (mode === 'local2p') {
    roomCodePill.textContent = 'MODE: LOCAL 2P';
    copyLinkBtn.style.display = 'none';
    spawnSnake(gameState, p1Id(), `${getPlayerName()} (P1)`, false);
    spawnSnake(gameState, p2Id, 'Player 2', false);
    spawnBots(botCount);
    startAuthoritativeLoop();
  } else {
    const cleanCode = (roomCode || randomRoomCode()).toUpperCase();
    currentRoomCode = cleanCode;
    roomCodePill.textContent = `ROOM: ${cleanCode}`;
    copyLinkBtn.style.display = 'inline-block';
    const url = new URL(window.location.href);
    url.searchParams.set('room', cleanCode);
    window.history.replaceState({}, '', url.toString());

    p2p.connect(cleanCode, getPlayerName(), createdByMe);
    if (createdByMe) {
      spawnSnake(gameState, p1Id(), getPlayerName(), false);
      for (const [pid, pname] of pendingPeerNames.entries()) {
        spawnSnake(gameState, pid, pname, false);
      }
      spawnBots(botCount);
      startAuthoritativeLoop();
    }
  }

  updateBadge();
  renderSidebar();
  startRenderLoop();
}

function leaveMatch(): void {
  inMatch = false;
  if (tickTimer !== null) {
    window.clearInterval(tickTimer);
    tickTimer = null;
  }
  p2p.disconnect();
  pendingPeerNames.clear();
  roomBar.style.display = 'none';
  deathOverlay.classList.add('hidden');
  lobbyOverlay.classList.remove('hidden');
  const url = new URL(window.location.href);
  url.searchParams.delete('room');
  window.history.replaceState({}, '', url.toString());
  updateBadge();
}

function respawnLocal(): void {
  if (!inMatch) return;
  deathOverlay.classList.add('hidden');
  if (mode === 'online' && !p2p.isHost) {
    p2p.sendRespawn(getPlayerName());
    return;
  }
  const s1 = gameState.snakes[p1Id()];
  if (!s1 || !s1.alive) {
    spawnSnake(gameState, p1Id(), mode === 'local2p' ? `${getPlayerName()} (P1)` : getPlayerName(), false);
  }
  if (mode === 'local2p') {
    const s2 = gameState.snakes[p2Id];
    if (!s2 || !s2.alive) {
      spawnSnake(gameState, p2Id, 'Player 2', false);
    }
  }
}

function checkLocalDeathOverlay(): void {
  if (!inMatch) return;
  const s1 = gameState.snakes[p1Id()];
  const s2 = mode === 'local2p' ? gameState.snakes[p2Id] : null;
  const bothDead = mode === 'local2p' ? Boolean(s1 && !s1.alive && s2 && !s2.alive) : Boolean(s1 && !s1.alive);

  if (bothDead) {
    const lastDeath = gameState.killFeed.find((k) => k.victimId === p1Id() || (mode === 'local2p' && k.victimId === p2Id));
    deathTitle.textContent = mode === 'local2p' ? 'Both Snakes Crashed!' : 'You Crashed!';
    if (lastDeath) {
      if (lastDeath.reason === 'body' && lastDeath.killerName) {
        deathDesc.textContent = `${lastDeath.victimName} hit ${lastDeath.killerName}'s body and dropped ${lastDeath.droppedFoodCount} food orbs!`;
      } else if (lastDeath.reason === 'head-on') {
        deathDesc.textContent = `${lastDeath.victimName} suffered a head-on crash and dropped ${lastDeath.droppedFoodCount} food orbs!`;
      } else if (lastDeath.reason === 'wall') {
        deathDesc.textContent = `${lastDeath.victimName} hit the arena wall and dropped ${lastDeath.droppedFoodCount} food orbs!`;
      } else {
        deathDesc.textContent = `${lastDeath.victimName} hit their own body and dropped ${lastDeath.droppedFoodCount} food orbs!`;
      }
    }
    deathOverlay.classList.remove('hidden');
  } else {
    deathOverlay.classList.add('hidden');
  }
}

function renderSidebar(): void {
  const snakes = Object.values(gameState.snakes).sort((a, b) => b.score - a.score);
  leaderboardEl.innerHTML = snakes
    .map(
      (s) => `
      <li class="lb-item ${s.alive ? '' : 'dead'}">
        <span class="lb-left">
          <span class="swatch" style="background:${s.color.head}"></span>
          <span class="lb-name">${escapeHtml(s.name)}</span>
        </span>
        <span class="lb-stats">${s.score} pts · ${s.kills}⚔</span>
      </li>`,
    )
    .join('');

  if (gameState.killFeed.length === 0) {
    killFeedEl.innerHTML = '<li class="kill-item">No crashes yet — hunt other snakes!</li>';
  } else {
    killFeedEl.innerHTML = gameState.killFeed
      .map((ev) => {
        let msg = '';
        if (ev.reason === 'body' && ev.killerName) {
          msg = `💥 <strong>${escapeHtml(ev.victimName)}</strong> hit <strong>${escapeHtml(ev.killerName)}</strong> (+${ev.droppedFoodCount} food dropped)`;
        } else if (ev.reason === 'head-on') {
          msg = `💥 <strong>${escapeHtml(ev.victimName)}</strong> head-on crash (+${ev.droppedFoodCount} food)`;
        } else if (ev.reason === 'wall') {
          msg = `🧱 <strong>${escapeHtml(ev.victimName)}</strong> hit wall (+${ev.droppedFoodCount} food)`;
        } else {
          msg = `➰ <strong>${escapeHtml(ev.victimName)}</strong> self-crash (+${ev.droppedFoodCount} food)`;
        }
        return `<li class="kill-item">${msg}</li>`;
      })
      .join('');
  }
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function sendDirForPlayer(targetId: string, dir: Direction): void {
  if (!inMatch) return;
  if (mode === 'online' && !p2p.isHost) {
    p2p.sendDirection(dir);
    return;
  }
  const snake = gameState.snakes[targetId];
  if (snake) queueDirection(snake, dir);
}

window.addEventListener('keydown', (e) => {
  if (!inMatch) return;
  const key = e.key.toLowerCase();

  if (key === ' ' || key === 'enter') {
    if (!deathOverlay.classList.contains('hidden')) {
      e.preventDefault();
      respawnLocal();
    }
    return;
  }

  const wasd: Record<string, Direction> = { w: 'up', s: 'down', a: 'left', d: 'right' };
  const arrows: Record<string, Direction> = {
    arrowup: 'up',
    arrowdown: 'down',
    arrowleft: 'left',
    arrowright: 'right',
  };

  if (mode === 'local2p') {
    if (wasd[key]) {
      e.preventDefault();
      sendDirForPlayer(p1Id(), wasd[key]);
    } else if (arrows[key]) {
      e.preventDefault();
      sendDirForPlayer(p2Id, arrows[key]);
    }
  } else {
    const dir = wasd[key] || arrows[key];
    if (dir) {
      e.preventDefault();
      sendDirForPlayer(p1Id(), dir);
    }
  }
});

document.querySelectorAll<HTMLButtonElement>('.touch-dpad button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const dir = btn.dataset.dir as Direction | undefined;
    if (dir) sendDirForPlayer(p1Id(), dir);
  });
});

document.getElementById('create-room-btn')!.addEventListener('click', () => {
  startMatch('online', randomRoomCode(), true);
});

document.getElementById('solo-bots-btn')!.addEventListener('click', () => {
  startMatch('solo');
});

document.getElementById('local-2p-btn')!.addEventListener('click', () => {
  startMatch('local2p');
});

document.getElementById('join-room-btn')!.addEventListener('click', () => {
  const code = joinCodeInput.value.trim().toUpperCase();
  if (!code) {
    joinCodeInput.focus();
    return;
  }
  startMatch('online', code, false);
});

document.getElementById('respawn-btn')!.addEventListener('click', respawnLocal);
document.getElementById('back-lobby-btn')!.addEventListener('click', leaveMatch);
leaveBtn.addEventListener('click', leaveMatch);

copyLinkBtn.addEventListener('click', async () => {
  const url = new URL(window.location.href);
  url.searchParams.set('room', currentRoomCode);
  try {
    await navigator.clipboard.writeText(url.toString());
    copyLinkBtn.textContent = 'Copied!';
    window.setTimeout(() => {
      copyLinkBtn.textContent = 'Copy Invite Link';
    }, 1500);
  } catch {
    copyLinkBtn.textContent = currentRoomCode;
  }
});

// Auto-fill join code if ?room=CODE is present in URL
const initialRoom = new URLSearchParams(window.location.search).get('room');
if (initialRoom) {
  joinCodeInput.value = initialRoom.toUpperCase();
}
renderer.render(gameState, new Set(), 0);
