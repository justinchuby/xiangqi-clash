/**
 * Canvas-based particle system overlay.
 *
 * Renders lightweight 2D particles for captures and checkmate effects.
 * Exposes an imperative `emitParticles(x, y, count, color)` API via ref.
 */

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Remaining life fraction 1→0 */
  life: number;
  /** Total lifetime in seconds */
  maxLife: number;
  size: number;
  color: string;
}

export interface ParticleCanvasHandle {
  emitParticles: (x: number, y: number, count: number, color: string) => void;
  /** Emit BRILLIANT-style particles: wider spread, higher velocity, larger */
  emitBrilliant: (x: number, y: number) => void;
}

interface ParticleCanvasProps {
  width: number;
  height: number;
}

export const ParticleCanvas = forwardRef<
  ParticleCanvasHandle,
  ParticleCanvasProps
>(function ParticleCanvas({ width, height }, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const animFrameRef = useRef<number>(0);

  const emitParticles = useCallback(
    (x: number, y: number, count: number, color: string) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const speed = 1.5 + Math.random() * 2.5;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1,
          life: 1,
          maxLife: 0.6 + Math.random() * 0.4,
          size: 2 + Math.random() * 3,
          color,
        });
      }
    },
    [],
  );

  const emitBrilliant = useCallback(
    (x: number, y: number) => {
      const count = 16;
      const color = "#FFD700";
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.8;
        const speed = 2.5 + Math.random() * 1.5; // 2.5-4 px/frame
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.5,
          life: 1,
          maxLife: 1.0 + Math.random() * 0.2, // 1.0-1.2s (longer than capture)
          size: 3 + Math.random() * 2, // 3-5px radius
          color,
        });
      }
    },
    [],
  );

  useImperativeHandle(ref, () => ({ emitParticles, emitBrilliant }), [emitParticles, emitBrilliant]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let lastTime = performance.now();

    const animate = (time: number) => {
      const dt = (time - lastTime) / 1000;
      lastTime = time;

      ctx.clearRect(0, 0, width, height);

      const particles = particlesRef.current;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 3 * dt; // gravity
        p.life -= dt / p.maxLife;

        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      animFrameRef.current = requestAnimationFrame(animate);
    };

    animFrameRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [width, height]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        pointerEvents: "none",
        zIndex: 7,
      }}
    />
  );
});
