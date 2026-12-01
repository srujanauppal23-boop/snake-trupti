import { DIR_VECTORS, pointKey, queueDirection } from './engine';
import type { Direction, GameState, Snake } from './types';

const ALL_DIRS: Direction[] = ['up', 'down', 'left', 'right'];

export function chooseBotDirection(bot: Snake, state: GameState, rng: () => number = Math.random): void {
  if (!bot.alive || bot.body.length === 0) return;
  const head = bot.body[0];

  const danger = new Set<string>();
  for (const snake of Object.values(state.snakes)) {
    if (!snake.alive) continue;
    for (let i = 0; i < snake.body.length - 1; i++) {
      danger.add(pointKey(snake.body[i].x, snake.body[i].y));
    }
  }

  const safeDirs = ALL_DIRS.filter((d) => {
    const vec = DIR_VECTORS[d];
    const nx = head.x + vec.x;
    const ny = head.y + vec.y;
    if (nx < 0 || nx >= state.gridWidth || ny < 0 || ny >= state.gridHeight) return false;
    return !danger.has(pointKey(nx, ny));
  });

  if (safeDirs.length === 0) return;

  // Prefer nearest food orb (favoring dropped food along dead bodies)
  if (state.foods.length > 0) {
    let bestDir = safeDirs[0];
    let bestScore = Infinity;
    for (const d of safeDirs) {
      const vec = DIR_VECTORS[d];
      const nx = head.x + vec.x;
      const ny = head.y + vec.y;
      let nearest = Infinity;
      for (const f of state.foods) {
        const dist = Math.abs(f.x - nx) + Math.abs(f.y - ny) - (f.isDrop ? 2.5 : 0);
        if (dist < nearest) nearest = dist;
      }
      // Small preference to keep current heading if tied
      if (d === bot.dir) nearest -= 0.15;
      if (nearest < bestScore) {
        bestScore = nearest;
        bestDir = d;
      }
    }
    queueDirection(bot, bestDir);
    return;
  }

  queueDirection(bot, safeDirs[Math.floor(rng() * safeDirs.length)]);
}
