import { useEffect, useRef } from "react";

interface ConfettiBurstProps {
  /** Incrementing counter that triggers a celebratory confetti burst when > 0 */
  triggerKey: number;
  /** "contained" renders inside a relative parent card; "viewport" renders fixed fullscreen */
  mode?: "contained" | "viewport";
  particleCount?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rotation: number;
  vr: number;
  alpha: number;
  shape: "rect" | "circle";
}

const CONFETTI_COLORS = [
  "#10b981", // Emerald 500
  "#047857", // Emerald 700
  "#34d399", // Emerald 400
  "#E5B94E", // Sport Gold
  "#f59e0b", // Amber 500
  "#FFF6DC", // Cream
  "#ffffff", // White
];

export function ConfettiBurst({
  triggerKey,
  mode = "contained",
  particleCount = 68,
}: ConfettiBurstProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (triggerKey <= 0) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(rect.width, 320);
    const height = Math.max(rect.height, 220);

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const originX = width * 0.5;
    const originY = mode === "viewport" ? height * 0.28 : height * 0.42;

    const particles: Particle[] = Array.from({ length: particleCount }, (_, i) => {
      const spreadAngle = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const speed = 4 + Math.random() * 7.5;
      return {
        x: originX + (Math.random() - 0.5) * 40,
        y: originY + (Math.random() - 0.5) * 20,
        vx: Math.cos(spreadAngle) * speed + (Math.random() - 0.5) * 2.5,
        vy: Math.sin(spreadAngle) * speed - Math.random() * 2.5,
        w: 6 + Math.random() * 6,
        h: 4 + Math.random() * 5,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.24,
        alpha: 1,
        shape: i % 4 === 0 ? "circle" : "rect",
      };
    });

    let rafId = 0;
    const start = performance.now();
    const duration = 2700;

    const tick = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, width, height);

      let alive = false;
      for (const p of particles) {
        p.vx *= 0.988;
        p.vy = p.vy * 0.988 + 0.16; // smooth gravity
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vr;

        if (elapsed > duration * 0.55) {
          p.alpha = Math.max(0, 1 - (elapsed - duration * 0.55) / (duration * 0.45));
        }

        if (p.alpha > 0.02 && p.y < height + 40) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          if (p.shape === "circle") {
            ctx.beginPath();
            ctx.arc(0, 0, p.w * 0.42, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          }
          ctx.restore();
        }
      }

      if (alive && elapsed < duration) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [triggerKey, mode, particleCount]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={
        mode === "viewport"
          ? "pointer-events-none fixed inset-0 z-50 h-full w-full"
          : "pointer-events-none absolute inset-0 z-20 h-full w-full"
      }
    />
  );
}
