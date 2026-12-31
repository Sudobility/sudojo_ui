import { useCallback, useEffect, useRef, useState } from 'react';
import { UI_PLATFORM } from '@sudobility/ui';
import { Box, type ElementSize } from '@sudobility/ui/components';
import { Canvas, type CanvasContext2D } from '@sudobility/ui/canvas';

const WEB = UI_PLATFORM === 'web';

interface Particle {
  id: number;
  /** Position, in percent of the area. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  /** Degrees. */
  rotation: number;
  rotationSpeed: number;
  isCircle: boolean;
}

export interface CompletionCelebrationProps {
  show: boolean;
  /** Called once, when a run ends by itself (not when `show` turns false). */
  onComplete?: () => void;
  /**
   * The area the confetti flies in, in points: on React Native it fills its
   * nearest positioned ancestor, whose size this is. The web ignores it and
   * celebrates across the whole window, as it always has.
   */
  width: number;
  height: number;
}

// The confetti's colours: a festive set drawn on a canvas, which takes
// concrete colours; not theme chrome.
const COLORS = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#ec4899',
];
const PARTICLE_COUNT = 50;
const ANIMATION_DURATION = 3000;

/** One frame of confetti, as canvas calls. */
export function drawConfetti(
  ctx: CanvasContext2D,
  particles: readonly Particle[],
  width: number,
  height: number
): void {
  for (const particle of particles) {
    const opacity = Math.max(0, 1 - particle.y / 150);
    if (opacity === 0) continue;
    const half = particle.size / 2;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = particle.color;
    ctx.translate(
      (particle.x / 100) * width + half,
      (particle.y / 100) * height + half
    );
    ctx.rotate((particle.rotation * Math.PI) / 180);
    ctx.beginPath();
    if (particle.isCircle) {
      ctx.arc(0, 0, half, 0, Math.PI * 2);
    } else {
      ctx.roundRect(-half, -half, particle.size, particle.size, 2);
    }
    ctx.fill();
    ctx.restore();
  }
}

/**
 * Confetti for three seconds, then `onComplete`: across the window on the
 * web, over its parent (which must be positioned) on React Native. One run per `show` turning true; turning it false
 * early, or unmounting, stops the run without calling `onComplete`.
 */
export function CompletionCelebration({
  show,
  onComplete,
  width,
  height,
}: CompletionCelebrationProps) {
  const [particles, setParticles] = useState<Particle[]>([]);
  const [isAnimating, setIsAnimating] = useState(false);

  // The latest onComplete, read when the run ends: an inline callback (a new
  // function every render) can then neither restart nor cancel a run.
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  });

  // Depends on `show` only: its own state changes must not re-run it, or the
  // cleanup would clear the timeout.
  useEffect(() => {
    if (!show) return undefined;
    setIsAnimating(true);

    // From the centre, outwards.
    const created: Particle[] = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const angle = (Math.PI * 2 * i) / PARTICLE_COUNT + Math.random() * 0.5;
      const speed = 2 + Math.random() * 4;
      created.push({
        id: i,
        x: 50,
        y: 50,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2, // a slight upward bias
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        size: 8 + Math.random() * 8,
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 20,
        isCircle: Math.random() > 0.5,
      });
    }
    setParticles(created);

    const timeout = setTimeout(() => {
      setIsAnimating(false);
      setParticles([]);
      onCompleteRef.current?.();
    }, ANIMATION_DURATION);

    return () => {
      clearTimeout(timeout);
      setIsAnimating(false);
      setParticles([]);
    };
  }, [show]);

  const running = isAnimating && particles.length > 0;
  useEffect(() => {
    if (!running) return undefined;
    const interval = setInterval(() => {
      setParticles(previous =>
        previous.map(p => ({
          ...p,
          x: p.x + p.vx * 0.5,
          y: p.y + p.vy * 0.5,
          vy: p.vy + 0.15, // gravity
          rotation: p.rotation + p.rotationSpeed,
        }))
      );
    }, 16);
    return () => clearInterval(interval);
  }, [running]);

  // The web flies the confetti across the window, whatever the game's box:
  // the area is fixed over it and measured.
  const [area, setArea] = useState<ElementSize>({ width: 0, height: 0 });

  if (!running) return null;

  // Above everything, letting presses through. React Native: fills its
  // nearest positioned ancestor, whose size is given.
  return (
    <Box
      fixed
      className='pointer-events-none z-50 overflow-hidden'
      aria-hidden={WEB ? true : undefined}
      onResize={WEB ? setArea : undefined}
    >
      <Confetti
        particles={particles}
        width={WEB ? area.width : width}
        height={WEB ? area.height : height}
      />
    </Box>
  );
}

function Confetti({
  particles,
  width,
  height,
}: {
  particles: readonly Particle[];
  width: number;
  height: number;
}) {
  // A new function each frame, which is what makes the canvas redraw.
  const onDraw = useCallback(
    (ctx: CanvasContext2D) => drawConfetti(ctx, particles, width, height),
    [particles, width, height]
  );
  if (width <= 0 || height <= 0) return null;
  return (
    <Canvas
      width={width}
      height={height}
      onDraw={onDraw}
      className='pointer-events-none'
      testID='sudoku-confetti'
    />
  );
}
