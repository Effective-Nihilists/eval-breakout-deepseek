import React, { useEffect, useRef, useCallback, useState } from 'react';

// ─── Constants ─────────────────────────────────────────────────────────────────

const BALL_RADIUS = 8;
const PADDLE_WIDTH = 120;
const PADDLE_HEIGHT = 16;
const PADDLE_Y_OFFSET = 40;
const BRICK_ROWS = 6;
const BRICK_COLS = 10;
const BRICK_GAP = 4;
const BRICK_H = 22;
const BRICK_TOP_MARGIN = 60;
const INITIAL_LIVES = 3;
const BALL_SPEED = 6;
const MAX_LIVES = 5;

const BRICK_COLORS: string[][] = [
  ['#ff6b6b', '#ff6b6b', '#ff6b6b', '#ff6b6b', '#ff6b6b', '#ff6b6b', '#ff6b6b', '#ff6b6b', '#ff6b6b', '#ff6b6b'],
  ['#ffa94d', '#ffa94d', '#ffa94d', '#ffa94d', '#ffa94d', '#ffa94d', '#ffa94d', '#ffa94d', '#ffa94d', '#ffa94d'],
  ['#ffd43b', '#ffd43b', '#ffd43b', '#ffd43b', '#ffd43b', '#ffd43b', '#ffd43b', '#ffd43b', '#ffd43b', '#ffd43b'],
  ['#69db7c', '#69db7c', '#69db7c', '#69db7c', '#69db7c', '#69db7c', '#69db7c', '#69db7c', '#69db7c', '#69db7c'],
  ['#4dabf7', '#4dabf7', '#4dabf7', '#4dabf7', '#4dabf7', '#4dabf7', '#4dabf7', '#4dabf7', '#4dabf7', '#4dabf7'],
  ['#da77f2', '#da77f2', '#da77f2', '#da77f2', '#da77f2', '#da77f2', '#da77f2', '#da77f2', '#da77f2', '#da77f2'],
];
const BRICK_POINTS = [60, 50, 40, 30, 20, 10];

// ─── Types ─────────────────────────────────────────────────────────────────────

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

interface Brick {
  alive: boolean;
  color: string;
  points: number;
  row: number;
  col: number;
}

interface PowerUp {
  x: number;
  y: number;
  vy: number;
  type: 'widen' | 'slow' | 'multi' | 'life';
  color: string;
}

type GameState = 'ready' | 'playing' | 'win' | 'gameover';

interface GameData {
  paddle: { x: number; y: number; w: number; h: number };
  bricks: Brick[];
  particles: Particle[];
  trails: { x: number; y: number; life: number }[];
  powerUps: PowerUp[];
  activeBalls: Ball[];
  score: number;
  lives: number;
  state: GameState;
  mouseX: number;
  animId: number;
  canvasW: number;
  canvasH: number;
  lastTime: number;
  comboCount: number;
  comboTimer: number;
  shakeAmount: number;
  widenTimeout: ReturnType<typeof setTimeout> | null;
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function rand(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

// ─── Component ─────────────────────────────────────────────────────────────────

export default function BreakoutGame(): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const gameRef = useRef<GameData>({
    paddle: { x: 0, y: 0, w: PADDLE_WIDTH, h: PADDLE_HEIGHT },
    bricks: [],
    particles: [],
    trails: [],
    powerUps: [],
    activeBalls: [],
    score: 0,
    lives: INITIAL_LIVES,
    state: 'ready',
    mouseX: 0,
    animId: 0,
    canvasW: 800,
    canvasH: 600,
    lastTime: 0,
    comboCount: 0,
    comboTimer: 0,
    shakeAmount: 0,
    widenTimeout: null,
  });

  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(INITIAL_LIVES);
  const [gameState, setGameState] = useState<GameState>('ready');
  const [highScore, setHighScore] = useState(() => {
    try {
      const val = localStorage.getItem('breakout_high') ?? '0';
      return parseInt(val, 10) || 0;
    } catch {
      return 0;
    }
  });

  // ─── Init / Reset helpers ────────────────────────────────────────────────────

  const initBricks = useCallback((canvasW: number) => {
    const totalGapW = (BRICK_COLS - 1) * BRICK_GAP;
    const brickW = (canvasW - 40 - totalGapW) / BRICK_COLS;
    const bricks: Brick[] = [];
    for (let r = 0; r < BRICK_ROWS; r++) {
      for (let c = 0; c < BRICK_COLS; c++) {
        bricks.push({
          alive: true,
          color: BRICK_COLORS[r]![c]!,
          points: BRICK_POINTS[r]!,
          row: r,
          col: c,
        });
      }
    }
    return { bricks, brickW };
  }, []);

  const makeBall = useCallback((canvasW: number, canvasH: number, paddleX: number, paddleY: number): Ball => {
    const angle = rand(-Math.PI / 3, Math.PI / 3);
    return {
      x: paddleX + PADDLE_WIDTH / 2,
      y: paddleY - BALL_RADIUS - 2,
      vx: Math.sin(angle) * BALL_SPEED,
      vy: -Math.cos(angle) * BALL_SPEED,
    };
  }, []);

  const resetGame = useCallback((canvasW: number, canvasH: number) => {
    const { bricks } = initBricks(canvasW);
    const paddleX = canvasW / 2 - PADDLE_WIDTH / 2;
    const paddleY = canvasH - PADDLE_Y_OFFSET - PADDLE_HEIGHT;
    const ball = makeBall(canvasW, canvasH, paddleX, paddleY);
    const g = gameRef.current;
    if (g.widenTimeout) clearTimeout(g.widenTimeout);
    g.paddle = { x: paddleX, y: paddleY, w: PADDLE_WIDTH, h: PADDLE_HEIGHT };
    g.bricks = bricks;
    g.particles = [];
    g.trails = [];
    g.powerUps = [];
    g.activeBalls = [ball];
    g.score = 0;
    g.lives = INITIAL_LIVES;
    g.state = 'ready';
    g.comboCount = 0;
    g.comboTimer = 0;
    g.shakeAmount = 0;
    g.widenTimeout = null;
    setScore(0);
    setLives(INITIAL_LIVES);
    setGameState('ready');
  }, [initBricks, makeBall]);

  // ─── Particles ───────────────────────────────────────────────────────────────

  const spawnParticles = useCallback((x: number, y: number, color: string, count: number) => {
    const g = gameRef.current;
    for (let i = 0; i < count; i++) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(1.5, 6);
      g.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: rand(20, 45),
        color,
        size: rand(2, 5),
      });
    }
  }, []);

  // ─── Resize ──────────────────────────────────────────────────────────────────

  const handleResize = useCallback(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const rect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = rect.width;
    const h = rect.height;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const g = gameRef.current;
    g.canvasW = w;
    g.canvasH = h;
    g.paddle.y = h - PADDLE_Y_OFFSET - PADDLE_HEIGHT;
    g.paddle.x = Math.min(g.paddle.x, w - PADDLE_WIDTH);
  }, []);

  // ─── Game loop ───────────────────────────────────────────────────────────────

  const gameLoop = useCallback((timestamp: number) => {
    const g = gameRef.current;
    if (g.lastTime === 0) g.lastTime = timestamp;
    const dt = Math.min((timestamp - g.lastTime) / 16.67, 3);
    g.lastTime = timestamp;

    const { canvasW: W, canvasH: H } = g;

    if (g.state === 'playing') {
      // ── Paddle ──────────────────────────────────────────────────
      const targetX = g.mouseX - PADDLE_WIDTH / 2;
      g.paddle.x += (targetX - g.paddle.x) * 0.25 * dt;
      g.paddle.x = Math.max(0, Math.min(W - g.paddle.w, g.paddle.x));

      // ── Combo timer ─────────────────────────────────────────────
      if (g.comboTimer > 0) {
        g.comboTimer -= dt;
        if (g.comboTimer <= 0) {
          g.comboCount = 0;
          g.comboTimer = 0;
        }
      }

      // ── Shake decay ────────────────────────────────────────────
      if (g.shakeAmount > 0) {
        g.shakeAmount *= 0.85;
        if (g.shakeAmount < 0.1) g.shakeAmount = 0;
      }

      // ── Power-ups ──────────────────────────────────────────────
      for (let i = g.powerUps.length - 1; i >= 0; i--) {
        const pu = g.powerUps[i];
        if (!pu) continue;
        pu.y += pu.vy * dt;

        // Collision with paddle
        if (
          pu.y + 12 > g.paddle.y &&
          pu.y < g.paddle.y + PADDLE_HEIGHT &&
          pu.x > g.paddle.x &&
          pu.x < g.paddle.x + g.paddle.w
        ) {
          if (pu.type === 'widen') {
            g.paddle.w = Math.min(PADDLE_WIDTH * 1.6, W * 0.8);
            if (g.widenTimeout) clearTimeout(g.widenTimeout);
            g.widenTimeout = setTimeout(() => { g.paddle.w = PADDLE_WIDTH; }, 10000);
          } else if (pu.type === 'multi') {
            const existing = [...g.activeBalls];
            const newBalls: Ball[] = [];
            for (const b of existing) {
              newBalls.push({ x: b.x, y: b.y, vx: b.vx * 0.8, vy: b.vy * 0.8 });
              newBalls.push({ x: b.x, y: b.y, vx: -b.vx * 0.8, vy: b.vy * 0.8 });
            }
            if (newBalls.length <= 8) g.activeBalls = newBalls;
          } else if (pu.type === 'life') {
            g.lives = Math.min(g.lives + 1, MAX_LIVES);
            setLives(g.lives);
          }
          spawnParticles(pu.x, pu.y, pu.color, 12);
          g.powerUps.splice(i, 1);
          continue;
        }

        if (pu.y > H + 20) {
          g.powerUps.splice(i, 1);
        }
      }

      // ── Balls ──────────────────────────────────────────────────
      for (let bi = g.activeBalls.length - 1; bi >= 0; bi--) {
        const ball = g.activeBalls[bi];
        if (!ball) continue;

        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;

        // Trail
        g.trails.push({ x: ball.x, y: ball.y, life: 6 });
        if (g.trails.length > 80) g.trails.shift();

        // Walls
        if (ball.x - BALL_RADIUS <= 0) {
          ball.x = BALL_RADIUS;
          ball.vx = Math.abs(ball.vx);
        }
        if (ball.x + BALL_RADIUS >= W) {
          ball.x = W - BALL_RADIUS;
          ball.vx = -Math.abs(ball.vx);
        }
        if (ball.y - BALL_RADIUS <= 0) {
          ball.y = BALL_RADIUS;
          ball.vy = Math.abs(ball.vy);
        }

        // Bottom — lose ball
        if (ball.y + BALL_RADIUS > H + 20) {
          g.activeBalls.splice(bi, 1);
          spawnParticles(ball.x, H, '#ffffff', 15);
          continue;
        }

        // Paddle collision
        const px = g.paddle.x;
        const py = g.paddle.y;
        const pw = g.paddle.w;
        if (
          ball.y + BALL_RADIUS > py &&
          ball.y - BALL_RADIUS < py + PADDLE_HEIGHT &&
          ball.x > px &&
          ball.x < px + pw &&
          ball.vy > 0
        ) {
          ball.y = py - BALL_RADIUS;
          const hitPos = (ball.x - px) / pw;
          const angle = (hitPos - 0.5) * Math.PI * 0.7;
          const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
          ball.vx = Math.sin(angle) * speed;
          ball.vy = -Math.cos(angle) * speed;
          if (Math.abs(ball.vy) < 2) ball.vy = -2;
          spawnParticles(ball.x, ball.y, '#ffffff', 6);
        }

        // Brick collision
        const totalGapW = (BRICK_COLS - 1) * BRICK_GAP;
        const brickW = (W - 40 - totalGapW) / BRICK_COLS;
        const brickLayoutX = 20;

        for (const brick of g.bricks) {
          if (!brick.alive) continue;
          const bx = brickLayoutX + brick.col * (brickW + BRICK_GAP);
          const by = BRICK_TOP_MARGIN + brick.row * (BRICK_H + BRICK_GAP);

          const closestX = Math.max(bx, Math.min(ball.x, bx + brickW));
          const closestY = Math.max(by, Math.min(ball.y, by + BRICK_H));
          const dx = ball.x - closestX;
          const dy = ball.y - closestY;

          if (dx * dx + dy * dy < BALL_RADIUS * BALL_RADIUS) {
            brick.alive = false;
            g.comboCount++;
            g.comboTimer = 60;
            const comboBonus = Math.min(g.comboCount - 1, 10) * 5;
            g.score += brick.points + comboBonus;
            setScore(g.score);
            g.shakeAmount = Math.min(g.shakeAmount + 0.8, 8);
            spawnParticles(bx + brickW / 2, by + BRICK_H / 2, brick.color, 14);

            // Power-up drop
            if (Math.random() < 0.12) {
              const types: PowerUp['type'][] = ['widen', 'slow', 'multi', 'life'];
              const type = types[Math.floor(Math.random() * types.length)]!;
              const colors: Record<PowerUp['type'], string> = {
                widen: '#51cf66',
                slow: '#4dabf7',
                multi: '#ffd43b',
                life: '#ff6b6b',
              };
              g.powerUps.push({
                x: bx + brickW / 2,
                y: by + BRICK_H / 2,
                vy: 2.5,
                type,
                color: colors[type],
              });
            }

            // Bounce direction
            const overlapLeft = ball.x + BALL_RADIUS - bx;
            const overlapRight = bx + brickW - (ball.x - BALL_RADIUS);
            const overlapTop = ball.y + BALL_RADIUS - by;
            const overlapBottom = by + BRICK_H - (ball.y - BALL_RADIUS);
            const minX = Math.min(overlapLeft, overlapRight);
            const minY = Math.min(overlapTop, overlapBottom);

            if (minX < minY) {
              ball.vx = overlapLeft < overlapRight ? -Math.abs(ball.vx) : Math.abs(ball.vx);
            } else {
              ball.vy = overlapTop < overlapBottom ? -Math.abs(ball.vy) : Math.abs(ball.vy);
            }
            break;
          }
        }
      }

      // ── No balls left ──────────────────────────────────────────
      if (g.activeBalls.length === 0) {
        g.lives--;
        setLives(g.lives);
        g.comboCount = 0;
        g.comboTimer = 0;
        if (g.lives <= 0) {
          g.state = 'gameover';
          setGameState('gameover');
          if (g.score > highScore) {
            setHighScore(g.score);
            try { localStorage.setItem('breakout_high', String(g.score)); } catch { /* noop */ }
          }
        } else {
          const newBall = makeBall(W, H, g.paddle.x + g.paddle.w / 2, g.paddle.y);
          g.activeBalls = [newBall];
          g.state = 'ready';
          setGameState('ready');
        }
      }

      // ── Win check ──────────────────────────────────────────────
      if (g.bricks.every(b => !b.alive)) {
        g.state = 'win';
        setGameState('win');
        g.score += 500;
        setScore(g.score);
        if (g.score > highScore) {
          setHighScore(g.score);
          try { localStorage.setItem('breakout_high', String(g.score)); } catch { /* noop */ }
        }
      }

      // ── Particles ──────────────────────────────────────────────
      for (let i = g.particles.length - 1; i >= 0; i--) {
        const p = g.particles[i];
        if (!p) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 0.15 * dt;
        p.life -= dt;
        if (p.life <= 0) g.particles.splice(i, 1);
      }

      // ── Trails ─────────────────────────────────────────────────
      for (let i = g.trails.length - 1; i >= 0; i--) {
        const t = g.trails[i];
        if (!t) continue;
        t.life -= dt;
        if (t.life <= 0) g.trails.splice(i, 1);
      }
    }

    // ── Render ─────────────────────────────────────────────────────────────
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    ctx.save();
    ctx.scale(dpr, dpr);

    // Shake offset
    let shakeX = 0, shakeY = 0;
    if (g.shakeAmount > 0.1) {
      shakeX = (Math.random() - 0.5) * g.shakeAmount * 2;
      shakeY = (Math.random() - 0.5) * g.shakeAmount * 2;
    }

    // Background
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0b0b1a');
    grad.addColorStop(0.5, '#14142b');
    grad.addColorStop(1, '#0d0d20');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle grid
    ctx.strokeStyle = 'rgba(255,255,255,0.015)';
    ctx.lineWidth = 1;
    const gridSize = 40;
    for (let x = gridSize; x < W; x += gridSize) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = gridSize; y < H; y += gridSize) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // ── Bricks ────────────────────────────────────────────────────────
    const totalGapW = (BRICK_COLS - 1) * BRICK_GAP;
    const brickW = (W - 40 - totalGapW) / BRICK_COLS;
    const brickLayoutX = 20;

    for (const brick of g.bricks) {
      if (!brick.alive) continue;
      const bx = brickLayoutX + brick.col * (brickW + BRICK_GAP);
      const by = BRICK_TOP_MARGIN + brick.row * (BRICK_H + BRICK_GAP);

      ctx.shadowColor = brick.color;
      ctx.shadowBlur = 6;
      ctx.fillStyle = brick.color;
      ctx.beginPath();
      ctx.roundRect(bx, by, brickW, BRICK_H, 3);
      ctx.fill();

      ctx.shadowBlur = 0;
      const hlGrad = ctx.createLinearGradient(bx, by, bx, by + BRICK_H);
      hlGrad.addColorStop(0, 'rgba(255,255,255,0.25)');
      hlGrad.addColorStop(0.5, 'rgba(255,255,255,0.05)');
      hlGrad.addColorStop(1, 'rgba(0,0,0,0.15)');
      ctx.fillStyle = hlGrad;
      ctx.fill();
    }

    // ── Paddle ─────────────────────────────────────────────────────────
    const px = g.paddle.x;
    const py = g.paddle.y;
    const pw = g.paddle.w;

    ctx.shadowColor = '#4dabf7';
    ctx.shadowBlur = 14;
    const pGrad = ctx.createLinearGradient(px, py, px, py + PADDLE_HEIGHT);
    pGrad.addColorStop(0, '#5cb8ff');
    pGrad.addColorStop(0.4, '#339af0');
    pGrad.addColorStop(1, '#1c7ed6');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, PADDLE_HEIGHT, 8);
    ctx.fill();

    ctx.shadowBlur = 0;
    const phGrad = ctx.createLinearGradient(px, py, px, py + PADDLE_HEIGHT / 2);
    phGrad.addColorStop(0, 'rgba(255,255,255,0.3)');
    phGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = phGrad;
    ctx.beginPath();
    ctx.roundRect(px + 2, py + 1, pw - 4, PADDLE_HEIGHT / 2, [7, 7, 0, 0]);
    ctx.fill();

    // ── Trails ─────────────────────────────────────────────────────────
    for (const t of g.trails) {
      const alpha = (t.life / 6) * 0.4;
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, BALL_RADIUS * (t.life / 6) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // ── Balls ──────────────────────────────────────────────────────────
    for (const ball of g.activeBalls) {
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 18;
      const bGrad = ctx.createRadialGradient(ball.x - 2, ball.y - 2, 0, ball.x, ball.y, BALL_RADIUS);
      bGrad.addColorStop(0, '#ffffff');
      bGrad.addColorStop(0.5, '#e0e0ff');
      bGrad.addColorStop(1, '#8080cc');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    // ── Particles ──────────────────────────────────────────────────────
    for (const p of g.particles) {
      const alpha = p.life / 45;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // ── Power-ups ──────────────────────────────────────────────────────
    for (const pu of g.powerUps) {
      ctx.shadowColor = pu.color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = pu.color;
      ctx.beginPath();
      ctx.arc(pu.x, pu.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#000';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const letter = pu.type === 'widen' ? 'W' : pu.type === 'slow' ? 'S' : pu.type === 'multi' ? 'M' : '\u2665';
      ctx.fillText(letter, pu.x, pu.y + 0.5);
    }

    ctx.restore(); // shake

    // ── HUD ────────────────────────────────────────────────────────────
    const hudGrad = ctx.createLinearGradient(0, 0, 0, 50);
    hudGrad.addColorStop(0, 'rgba(0,0,0,0.5)');
    hudGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hudGrad;
    ctx.fillRect(0, 0, W, 50);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`SCORE ${g.score.toLocaleString()}`, 24, 30);

    ctx.textAlign = 'right';
    ctx.fillText(`HI ${highScore.toLocaleString()}`, W - 24, 30);

    ctx.textAlign = 'center';
    ctx.font = '18px sans-serif';
    const heartsStr = '\u2665'.repeat(g.lives) + '\u2661'.repeat(Math.max(0, INITIAL_LIVES - g.lives));
    ctx.fillText(heartsStr, W / 2, 30);

    // Combo
    if (g.comboCount > 1 && g.comboTimer > 0) {
      const comboAlpha = Math.min(1, g.comboTimer / 20);
      ctx.fillStyle = `rgba(255, 212, 59, ${comboAlpha})`;
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`COMBO x${g.comboCount}`, W / 2, 48);
    }

    // ── Overlays ───────────────────────────────────────────────────────
    if (g.state === 'ready') {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 36px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BREAKOUT', W / 2, H / 2 - 30);
      ctx.font = '16px sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillText('Click or press Space to launch', W / 2, H / 2 + 20);
      ctx.fillText('Mouse / touch / \u2190 \u2192 to move paddle', W / 2, H / 2 + 44);
    }

    if (g.state === 'gameover') {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ff6b6b';
      ctx.font = 'bold 40px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GAME OVER', W / 2, H / 2 - 20);
      ctx.fillStyle = '#ffffff';
      ctx.font = '18px sans-serif';
      ctx.fillText(`Final Score: ${g.score.toLocaleString()}`, W / 2, H / 2 + 20);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = '14px sans-serif';
      ctx.fillText('Click or press Space to restart', W / 2, H / 2 + 50);
    }

    if (g.state === 'win') {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffd43b';
      ctx.font = 'bold 40px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('YOU WIN! \uD83C\uDF89', W / 2, H / 2 - 20);
      ctx.fillStyle = '#ffffff';
      ctx.font = '18px sans-serif';
      ctx.fillText(`Score: ${g.score.toLocaleString()}`, W / 2, H / 2 + 20);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = '14px sans-serif';
      ctx.fillText('Click or press Space to play again', W / 2, H / 2 + 50);
    }

    ctx.restore(); // dpr scale

    g.animId = requestAnimationFrame(gameLoop);
  }, [highScore, makeBall, spawnParticles]);

  // ─── Setup effect ────────────────────────────────────────────────────────────

  useEffect(() => {
    handleResize();
    const g = gameRef.current;
    const { bricks } = initBricks(g.canvasW);
    g.bricks = bricks;
    const paddleY = g.canvasH - PADDLE_Y_OFFSET - PADDLE_HEIGHT;
    g.paddle.y = paddleY;
    const ball = makeBall(g.canvasW, g.canvasH, g.canvasW / 2 - PADDLE_WIDTH / 2, paddleY);
    g.activeBalls = [ball];

    g.animId = requestAnimationFrame(gameLoop);

    const onResize = () => handleResize();
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(g.animId);
      window.removeEventListener('resize', onResize);
      if (g.widenTimeout) clearTimeout(g.widenTimeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── Input helpers ───────────────────────────────────────────────────────────

  const getCanvasX = useCallback((clientX: number): number => {
    const canvas = canvasRef.current;
    if (!canvas) return 0;
    const rect = canvas.getBoundingClientRect();
    return clientX - rect.left;
  }, []);

  const launchOrRestart = useCallback(() => {
    const g = gameRef.current;
    if (g.state === 'ready') {
      g.state = 'playing';
      setGameState('playing');
    } else if (g.state === 'gameover' || g.state === 'win') {
      resetGame(g.canvasW, g.canvasH);
      gameRef.current.state = 'playing';
      setGameState('playing');
    }
  }, [resetGame]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    gameRef.current.mouseX = getCanvasX(e.clientX);
  }, [getCanvasX]);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    e.preventDefault();
    if (e.touches.length > 0) {
      gameRef.current.mouseX = getCanvasX(e.touches[0]!.clientX);
    }
  }, [getCanvasX]);

  const handleClick = useCallback(() => {
    launchOrRestart();
  }, [launchOrRestart]);

  // Keyboard
  const keysDown = useRef<Set<string>>(new Set());
  const keyFrameRef = useRef<number>(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysDown.current.add(e.key);
      if (e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        launchOrRestart();
      }
      if (e.key === 'ArrowLeft' || e.key === 'Left' || e.key === 'ArrowRight' || e.key === 'Right') {
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.current.delete(e.key);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const moveLoop = () => {
      const g = gameRef.current;
      const speed = 8;
      if (keysDown.current.has('ArrowLeft') || keysDown.current.has('Left')) {
        g.mouseX = Math.max(0, g.mouseX - speed * 2);
      }
      if (keysDown.current.has('ArrowRight') || keysDown.current.has('Right')) {
        g.mouseX = Math.min(g.canvasW, g.mouseX + speed * 2);
      }
      keyFrameRef.current = requestAnimationFrame(moveLoop);
    };
    keyFrameRef.current = requestAnimationFrame(moveLoop);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      cancelAnimationFrame(keyFrameRef.current);
    };
  }, [launchOrRestart]);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        background: '#0b0b1a',
        cursor: gameState === 'playing' ? 'none' : 'default',
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        position: 'fixed',
        top: 0,
        left: 0,
      }}
      onMouseMove={handleMouseMove}
      onTouchMove={handleTouchMove}
      onClick={handleClick}
    >
      <canvas
        ref={canvasRef}
        style={{ display: 'block', width: '100%', height: '100%' }}
      />
    </div>
  );
}

