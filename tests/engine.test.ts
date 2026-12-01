import { describe, expect, it } from 'vitest';
import { allocateUniqueColor, SNAKE_PALETTE } from '../src/colors';
import { createInitialState, pointKey, queueDirection, spawnSnake, stepGame } from '../src/engine';

describe('Snake colors', () => {
  it('assigns distinct colors to multiple snakes', () => {
    const state = createInitialState(40, 30, 0);
    const colors = new Set<string>();
    for (let i = 0; i < SNAKE_PALETTE.length; i++) {
      const s = spawnSnake(state, `p${i}`, `Player ${i}`);
      colors.add(s.color.id);
    }
    expect(colors.size).toBe(SNAKE_PALETTE.length);
  });

  it('allocates unused color before wrapping', () => {
    const used = SNAKE_PALETTE.slice(0, 5).map((c) => c.id);
    const picked = allocateUniqueColor(used, 0);
    expect(used).not.toContain(picked.id);
  });
});

describe('Body collision and food dropping', () => {
  it('kills snake when its head hits another snake body and drops food along its body', () => {
    const state = createInitialState(30, 20, 0);

    // Snake A moving right toward Snake B's vertical body at x=12
    const snakeA = spawnSnake(state, 'a', 'Alice');
    snakeA.dir = 'right';
    snakeA.nextDirs = [];
    snakeA.body = [
      { x: 11, y: 10 },
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ];

    const snakeB = spawnSnake(state, 'b', 'Bob');
    snakeB.dir = 'down';
    snakeB.nextDirs = [];
    snakeB.body = [
      { x: 12, y: 12 },
      { x: 12, y: 11 },
      { x: 12, y: 10 },
      { x: 12, y: 9 },
    ];

    stepGame(state);

    expect(snakeA.alive).toBe(false);
    expect(snakeB.alive).toBe(true);
    expect(snakeB.kills).toBe(1);

    // Food must be dropped at every segment of Alice's dead body
    const foodCells = new Set(state.foods.map((f) => pointKey(f.x, f.y)));
    for (const seg of snakeA.body) {
      expect(foodCells.has(pointKey(seg.x, seg.y))).toBe(true);
    }
    const droppedOrbs = state.foods.filter((f) => f.isDrop && f.droppedFrom === 'Alice');
    expect(droppedOrbs.length).toBe(4);
    expect(droppedOrbs[0].color).toBe(snakeA.color.head);
    expect(state.killFeed[0].victimName).toBe('Alice');
    expect(state.killFeed[0].killerName).toBe('Bob');
  });

  it('kills both snakes on head-to-head collision and drops food for both', () => {
    const state = createInitialState(30, 20, 0);

    const snakeA = spawnSnake(state, 'a', 'Alice');
    snakeA.dir = 'right';
    snakeA.nextDirs = [];
    snakeA.body = [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ];

    const snakeB = spawnSnake(state, 'b', 'Bob');
    snakeB.dir = 'left';
    snakeB.nextDirs = [];
    snakeB.body = [
      { x: 12, y: 10 },
      { x: 13, y: 10 },
      { x: 14, y: 10 },
    ];

    stepGame(state);

    expect(snakeA.alive).toBe(false);
    expect(snakeB.alive).toBe(false);

    const foodCells = new Set(state.foods.map((f) => pointKey(f.x, f.y)));
    for (const seg of [...snakeA.body, ...snakeB.body]) {
      expect(foodCells.has(pointKey(seg.x, seg.y))).toBe(true);
    }
  });

  it('prevents 180-degree instant self reversal', () => {
    const state = createInitialState(30, 20, 0);
    const snake = spawnSnake(state, 'a', 'Alice');
    snake.dir = 'right';
    snake.nextDirs = [];
    queueDirection(snake, 'left');
    expect(snake.nextDirs).toEqual([]);
    queueDirection(snake, 'up');
    expect(snake.nextDirs).toEqual(['up']);
  });
});
