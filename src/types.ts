export type Direction = 'up' | 'down' | 'left' | 'right';

export interface Point {
  x: number;
  y: number;
}

export interface SnakeColor {
  id: string;
  name: string;
  body: string;
  head: string;
  glow: string;
}

export interface Snake {
  id: string;
  name: string;
  isBot: boolean;
  color: SnakeColor;
  body: Point[];
  dir: Direction;
  nextDirs: Direction[];
  alive: boolean;
  score: number;
  kills: number;
  pendingGrowth: number;
}

export interface FoodOrb {
  id: string;
  x: number;
  y: number;
  value: number;
  color: string;
  isDrop: boolean;
  droppedFrom?: string;
}

export type DeathReason = 'body' | 'head-on' | 'self' | 'wall';

export interface KillEvent {
  id: number;
  victimId: string;
  victimName: string;
  killerName: string | null;
  reason: DeathReason;
  droppedFoodCount: number;
  tick: number;
}

export interface GameState {
  gridWidth: number;
  gridHeight: number;
  tick: number;
  snakes: Record<string, Snake>;
  foods: FoodOrb[];
  killFeed: KillEvent[];
  targetAmbientFood: number;
  nextEventId: number;
  nextFoodId: number;
}
