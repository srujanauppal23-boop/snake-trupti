import { allocateUniqueColor } from './colors';
import type { DeathReason, Direction, FoodOrb, GameState, Point, Snake } from './types';

export const DIR_VECTORS: Record<Direction, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const OPPOSITE_DIR: Record<Direction, Direction> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

const AMBIENT_COLORS = ['#fde047', '#f8fafc', '#93c5fd', '#86efac'];

export function pointKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function createInitialState(
  gridWidth = 56,
  gridHeight = 36,
  targetAmbientFood = 26,
  rng: () => number = Math.random,
): GameState {
  const state: GameState = {
    gridWidth,
    gridHeight,
    tick: 0,
    snakes: {},
    foods: [],
    killFeed: [],
    targetAmbientFood,
    nextEventId: 1,
    nextFoodId: 1,
  };
  replenishAmbientFood(state, rng);
  return state;
}

export function getUsedColorIds(state: GameState, excludeSnakeId?: string): string[] {
  return Object.values(state.snakes)
    .filter((s) => s.id !== excludeSnakeId)
    .map((s) => s.color.id);
}

function getOccupiedSet(state: GameState): Set<string> {
  const occupied = new Set<string>();
  for (const snake of Object.values(state.snakes)) {
    if (!snake.alive) continue;
    for (const seg of snake.body) {
      occupied.add(pointKey(seg.x, seg.y));
    }
  }
  return occupied;
}

function findSafeSpawn(
  state: GameState,
  rng: () => number,
  length = 4,
): { body: Point[]; dir: Direction } {
  const occupied = getOccupiedSet(state);
  const dirs: Direction[] = ['right', 'left', 'down', 'up'];
  const margin = 5;

  for (let attempt = 0; attempt < 150; attempt++) {
    const dir = dirs[Math.floor(rng() * dirs.length)];
    const vec = DIR_VECTORS[dir];
    const x = margin + Math.floor(rng() * Math.max(1, state.gridWidth - margin * 2));
    const y = margin + Math.floor(rng() * Math.max(1, state.gridHeight - margin * 2));

    const body: Point[] = [];
    let valid = true;
    // Also require 2 clear cells ahead of the head so spawns don't immediately crash
    for (let ahead = 1; ahead <= 2; ahead++) {
      const ax = x + vec.x * ahead;
      const ay = y + vec.y * ahead;
      if (ax < 0 || ax >= state.gridWidth || ay < 0 || ay >= state.gridHeight || occupied.has(pointKey(ax, ay))) {
        valid = false;
        break;
      }
    }
    if (!valid) continue;

    for (let i = 0; i < length; i++) {
      const sx = x - vec.x * i;
      const sy = y - vec.y * i;
      if (
        sx < 1 ||
        sx >= state.gridWidth - 1 ||
        sy < 1 ||
        sy >= state.gridHeight - 1 ||
        occupied.has(pointKey(sx, sy))
      ) {
        valid = false;
        break;
      }
      body.push({ x: sx, y: sy });
    }
    if (valid) {
      return { body, dir };
    }
  }

  // Deterministic fallback near center-ish free space
  const midX = Math.floor(state.gridWidth / 2);
  const midY = Math.floor(state.gridHeight / 2);
  return {
    dir: 'right',
    body: [
      { x: midX, y: midY },
      { x: midX - 1, y: midY },
      { x: midX - 2, y: midY },
      { x: midX - 3, y: midY },
    ],
  };
}

export function spawnSnake(
  state: GameState,
  id: string,
  name: string,
  isBot = false,
  rng: () => number = Math.random,
): Snake {
  const existing = state.snakes[id];
  const usedIds = getUsedColorIds(state, id);
  const color = existing ? existing.color : allocateUniqueColor(usedIds, Object.keys(state.snakes).length);
  const { body, dir } = findSafeSpawn(state, rng, 4);

  const snake: Snake = {
    id,
    name: name.trim() || 'Player',
    isBot,
    color,
    body,
    dir,
    nextDirs: [],
    alive: true,
    score: existing ? existing.score : 0,
    kills: existing ? existing.kills : 0,
    pendingGrowth: 0,
  };
  state.snakes[id] = snake;
  return snake;
}

export function removeSnake(state: GameState, id: string): void {
  delete state.snakes[id];
}

export function queueDirection(snake: Snake, dir: Direction): void {
  if (!snake.alive) return;
  const lastScheduled = snake.nextDirs.length > 0 ? snake.nextDirs[snake.nextDirs.length - 1] : snake.dir;
  if (dir === lastScheduled || OPPOSITE_DIR[lastScheduled] === dir) {
    return;
  }
  if (snake.nextDirs.length < 2) {
    snake.nextDirs.push(dir);
  }
}

export function replenishAmbientFood(state: GameState, rng: () => number = Math.random): void {
  const ambientCount = state.foods.filter((f) => !f.isDrop).length;
  const needed = Math.max(0, state.targetAmbientFood - ambientCount);
  if (needed === 0) return;

  const occupied = getOccupiedSet(state);
  const foodCells = new Set(state.foods.map((f) => pointKey(f.x, f.y)));

  let spawned = 0;
  let attempts = 0;
  while (spawned < needed && attempts < needed * 20) {
    attempts++;
    const x = Math.floor(rng() * state.gridWidth);
    const y = Math.floor(rng() * state.gridHeight);
    const key = pointKey(x, y);
    if (occupied.has(key) || foodCells.has(key)) continue;
    foodCells.add(key);
    state.foods.push({
      id: `f_${state.nextFoodId++}`,
      x,
      y,
      value: 1,
      color: AMBIENT_COLORS[Math.floor(rng() * AMBIENT_COLORS.length)],
      isDrop: false,
    });
    spawned++;
  }
}

function dropFoodAlongBody(state: GameState, deadSnake: Snake): number {
  const foodByCell = new Map<string, FoodOrb>();
  for (const f of state.foods) {
    foodByCell.set(pointKey(f.x, f.y), f);
  }

  let dropped = 0;
  for (const seg of deadSnake.body) {
    if (seg.x < 0 || seg.x >= state.gridWidth || seg.y < 0 || seg.y >= state.gridHeight) {
      continue;
    }
    const key = pointKey(seg.x, seg.y);
    const existing = foodByCell.get(key);
    if (existing) {
      // Upgrade existing cell to dropped orb if it was ambient food
      if (!existing.isDrop) {
        existing.value = Math.max(existing.value, 2);
        existing.color = deadSnake.color.head;
        existing.isDrop = true;
        existing.droppedFrom = deadSnake.name;
        dropped++;
      }
      continue;
    }

    const orb: FoodOrb = {
      id: `f_${state.nextFoodId++}`,
      x: seg.x,
      y: seg.y,
      value: 2,
      color: deadSnake.color.head,
      isDrop: true,
      droppedFrom: deadSnake.name,
    };
    state.foods.push(orb);
    foodByCell.set(key, orb);
    dropped++;
  }
  return dropped;
}

export function stepGame(state: GameState, rng: () => number = Math.random): void {
  state.tick += 1;
  const aliveSnakes = Object.values(state.snakes).filter((s) => s.alive);
  if (aliveSnakes.length === 0) return;

  // 1. Determine next direction and next head position for each alive snake
  const nextHeads = new Map<string, Point>();
  for (const snake of aliveSnakes) {
    if (snake.nextDirs.length > 0) {
      snake.dir = snake.nextDirs.shift()!;
    }
    const vec = DIR_VECTORS[snake.dir];
    const head = snake.body[0];
    nextHeads.set(snake.id, { x: head.x + vec.x, y: head.y + vec.y });
  }

  // Track which snakes eat food on this tick (so we know whether their tail stays)
  const foodMap = new Map<string, FoodOrb>();
  for (const f of state.foods) {
    foodMap.set(pointKey(f.x, f.y), f);
  }
  const willGrow = new Set<string>();
  for (const snake of aliveSnakes) {
    const nh = nextHeads.get(snake.id)!;
    if (snake.pendingGrowth > 0 || foodMap.has(pointKey(nh.x, nh.y))) {
      willGrow.add(snake.id);
    }
  }

  // 2. Detect collisions
  const deaths = new Map<string, { reason: DeathReason; killer: Snake | null }>();

  // 2a. Head-to-head collisions (multiple snakes moving into same cell)
  const headTargets = new Map<string, Snake[]>();
  for (const snake of aliveSnakes) {
    const nh = nextHeads.get(snake.id)!;
    const key = pointKey(nh.x, nh.y);
    const arr = headTargets.get(key) ?? [];
    arr.push(snake);
    headTargets.set(key, arr);
  }
  for (const group of headTargets.values()) {
    if (group.length > 1) {
      for (const s of group) {
        deaths.set(s.id, { reason: 'head-on', killer: null });
      }
    }
  }

  // 2b. Wall & body collisions
  for (const snake of aliveSnakes) {
    if (deaths.has(snake.id)) continue;
    const nh = nextHeads.get(snake.id)!;

    if (nh.x < 0 || nh.x >= state.gridWidth || nh.y < 0 || nh.y >= state.gridHeight) {
      deaths.set(snake.id, { reason: 'wall', killer: null });
      continue;
    }

    // Check against every alive snake's body
    for (const other of aliveSnakes) {
      const limit = willGrow.has(other.id) ? other.body.length : other.body.length - 1;
      // For self-collision, skip index 0 (old head) since our head is moving out of index 0
      const startIdx = other.id === snake.id ? 1 : 0;
      let hit = false;
      for (let i = startIdx; i < limit; i++) {
        const seg = other.body[i];
        if (seg.x === nh.x && seg.y === nh.y) {
          hit = true;
          break;
        }
      }
      if (hit) {
        if (other.id === snake.id) {
          deaths.set(snake.id, { reason: 'self', killer: null });
        } else {
          deaths.set(snake.id, { reason: 'body', killer: other });
        }
        break;
      }
    }
  }

  // 3. Move surviving snakes and consume food
  const consumedFoodIds = new Set<string>();
  for (const snake of aliveSnakes) {
    if (deaths.has(snake.id)) continue;
    const nh = nextHeads.get(snake.id)!;
    snake.body.unshift(nh);

    const eaten = foodMap.get(pointKey(nh.x, nh.y));
    if (eaten && !consumedFoodIds.has(eaten.id)) {
      consumedFoodIds.add(eaten.id);
      snake.score += eaten.value * 10;
      snake.pendingGrowth += eaten.value;
    }

    if (snake.pendingGrowth > 0) {
      snake.pendingGrowth -= 1;
    } else {
      snake.body.pop();
    }
  }

  if (consumedFoodIds.size > 0) {
    state.foods = state.foods.filter((f) => !consumedFoodIds.has(f.id));
  }

  // 4. Process deaths & drop food along every dead snake's body
  for (const [victimId, info] of deaths.entries()) {
    const victim = state.snakes[victimId];
    if (!victim) continue;
    victim.alive = false;
    if (info.killer && info.killer.id !== victim.id) {
      info.killer.kills += 1;
      info.killer.score += 50;
    }
    const droppedCount = dropFoodAlongBody(state, victim);
    state.killFeed.unshift({
      id: state.nextEventId++,
      victimId: victim.id,
      victimName: victim.name,
      killerName: info.killer ? info.killer.name : null,
      reason: info.reason,
      droppedFoodCount: droppedCount,
      tick: state.tick,
    });
  }

  if (state.killFeed.length > 8) {
    state.killFeed = state.killFeed.slice(0, 8);
  }

  replenishAmbientFood(state, rng);
}
