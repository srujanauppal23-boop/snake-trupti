import type { GameState, Snake } from './types';

export class ArenaRenderer {
  private ctx: CanvasRenderingContext2D;
  private cellSize = 18;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;
  }

  public resize(gridWidth: number, gridHeight: number): void {
    const parent = this.canvas.parentElement;
    const maxW = parent ? parent.clientWidth : 960;
    const size = Math.max(10, Math.min(20, Math.floor(maxW / gridWidth)));
    this.cellSize = size;
    this.canvas.width = gridWidth * size;
    this.canvas.height = gridHeight * size;
  }

  public render(state: GameState, localIds: Set<string>, nowMs: number): void {
    const { ctx, cellSize } = this;
    const w = state.gridWidth * cellSize;
    const h = state.gridHeight * cellSize;

    // Background
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, w, h);

    // Subtle grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= state.gridWidth; x++) {
      ctx.moveTo(x * cellSize + 0.5, 0);
      ctx.lineTo(x * cellSize + 0.5, h);
    }
    for (let y = 0; y <= state.gridHeight; y++) {
      ctx.moveTo(0, y * cellSize + 0.5);
      ctx.lineTo(w, y * cellSize + 0.5);
    }
    ctx.stroke();

    // Arena boundary glow
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);

    // Render food orbs (ambient + dropped along dead bodies)
    const pulse = 0.85 + 0.15 * Math.sin(nowMs / 180);
    for (const food of state.foods) {
      const cx = (food.x + 0.5) * cellSize;
      const cy = (food.y + 0.5) * cellSize;

      if (food.isDrop) {
        ctx.save();
        ctx.shadowColor = food.color;
        ctx.shadowBlur = 10 * pulse;
        ctx.fillStyle = food.color;
        ctx.beginPath();
        ctx.arc(cx, cy, cellSize * 0.38 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy, cellSize * 0.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = food.color;
        ctx.beginPath();
        ctx.arc(cx, cy, cellSize * 0.26, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Render alive snakes
    for (const snake of Object.values(state.snakes)) {
      if (!snake.alive || snake.body.length === 0) continue;
      this.drawSnake(snake, localIds.has(snake.id));
    }
  }

  private drawSnake(snake: Snake, isLocal: boolean): void {
    const { ctx, cellSize } = this;
    const pad = Math.max(1.5, cellSize * 0.08);
    const radius = Math.max(3, cellSize * 0.28);

    // Draw tail-to-head so head sits cleanly on top
    for (let i = snake.body.length - 1; i >= 0; i--) {
      const seg = snake.body[i];
      const x = seg.x * cellSize + pad;
      const y = seg.y * cellSize + pad;
      const s = cellSize - pad * 2;
      const isHead = i === 0;

      ctx.save();
      if (isHead) {
        ctx.shadowColor = snake.color.glow;
        ctx.shadowBlur = isLocal ? 14 : 8;
        ctx.fillStyle = snake.color.head;
      } else {
        ctx.fillStyle = snake.color.body;
        ctx.globalAlpha = Math.max(0.7, 1 - (i / Math.max(12, snake.body.length)) * 0.25);
      }

      this.roundRect(x, y, s, s, isHead ? radius * 1.2 : radius);
      ctx.fill();
      ctx.restore();

      if (isHead) {
        this.drawEyes(snake, seg.x * cellSize, seg.y * cellSize);
      }
    }

    // Name label above head
    const head = snake.body[0];
    const hx = (head.x + 0.5) * cellSize;
    const hy = head.y * cellSize - 5;
    ctx.save();
    ctx.font = `600 ${Math.max(10, Math.floor(cellSize * 0.62))}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const label = isLocal ? `${snake.name} (You)` : snake.name;
    const metrics = ctx.measureText(label);
    const tw = metrics.width + 8;
    const th = 14;
    ctx.fillStyle = 'rgba(9, 13, 22, 0.78)';
    this.roundRect(hx - tw / 2, Math.max(2, hy - th), tw, th, 4);
    ctx.fill();
    ctx.fillStyle = isLocal ? '#f8fafc' : snake.color.head;
    ctx.fillText(label, hx, Math.max(14, hy - 1));
    ctx.restore();
  }

  private drawEyes(snake: Snake, px: number, py: number): void {
    const { ctx, cellSize } = this;
    const eyeR = Math.max(1.5, cellSize * 0.11);
    const cx = px + cellSize / 2;
    const cy = py + cellSize / 2;
    const off = cellSize * 0.2;

    let e1 = { x: cx + off, y: cy - off };
    let e2 = { x: cx + off, y: cy + off };
    if (snake.dir === 'left') {
      e1 = { x: cx - off, y: cy - off };
      e2 = { x: cx - off, y: cy + off };
    } else if (snake.dir === 'up') {
      e1 = { x: cx - off, y: cy - off };
      e2 = { x: cx + off, y: cy - off };
    } else if (snake.dir === 'down') {
      e1 = { x: cx - off, y: cy + off };
      e2 = { x: cx + off, y: cy + off };
    }

    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.arc(e1.x, e1.y, eyeR, 0, Math.PI * 2);
    ctx.arc(e2.x, e2.y, eyeR, 0, Math.PI * 2);
    ctx.fill();
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number): void {
    const { ctx } = this;
    const cr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + cr, y);
    ctx.arcTo(x + w, y, x + w, y + h, cr);
    ctx.arcTo(x + w, y + h, x, y + h, cr);
    ctx.arcTo(x, y + h, x, y, cr);
    ctx.arcTo(x, y, x + w, y, cr);
    ctx.closePath();
  }
}
