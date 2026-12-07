import { useEffect, useId, useRef } from "react";

export type VoicePhase = "idle" | "starting" | "listening" | "thinking" | "speaking";

const CENTER = 50;
const RADIUS = 34;
const ROUND_CONTOUR = "M50 16a34 34 0 1 1 0 68a34 34 0 1 1 0-68Z";
const ANGLES = Array.from({ length: 32 }, (_, i) => (i * 2 * Math.PI) / 32);

function speakingContour(time: number, level: number) {
  const points = ANGLES.map((angle) => {
    const ripple = .65 * Math.sin(3 * angle + time * 5) + .35 * Math.cos(5 * angle - time * 4);
    const radius = RADIUS + 5 * level + (1.2 + 8 * level) * ripple;
    return { x: CENTER + radius * Math.cos(angle), y: CENTER + radius * Math.sin(angle) };
  });

  // Join neighboring points at their midpoints so the contour stays smooth.
  const segments = points.map((point, index) => {
    const next = points[(index + 1) % points.length]!;
    const x = ((point.x + next.x) / 2).toFixed(1);
    const y = ((point.y + next.y) / 2).toFixed(1);
    return { end: `${x} ${y}`, control: `${point.x.toFixed(1)} ${point.y.toFixed(1)}` };
  });
  return `M${segments.at(-1)!.end}${segments.map(({ control, end }) => `Q${control} ${end}`).join("")}Z`;
}

const SPEAKING_STILL = speakingContour(0, .48);

export function VoiceAura({
  phase,
  active,
  readLevel,
}: {
  phase: VoicePhase;
  active: boolean;
  readLevel: () => number;
}) {
  const id = useId();
  const shape = useRef<SVGPathElement>(null);
  const contour = phase === "speaking" ? SPEAKING_STILL : ROUND_CONTOUR;

  useEffect(() => {
    const path = shape.current;
    if (!path || !active || phase !== "speaking") return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let level = 0;

    const animate = (time: number) => {
      const target = Math.min(readLevel() * 6, 1);
      level += (target - level) * (target > level ? .45 : .16);
      path.setAttribute("d", speakingContour(time / 1000, level));
      frame = requestAnimationFrame(animate);
    };

    const updateMotion = () => {
      cancelAnimationFrame(frame);
      if (motion.matches) path.setAttribute("d", SPEAKING_STILL);
      else frame = requestAnimationFrame(animate);
    };
    updateMotion();
    motion.addEventListener("change", updateMotion);

    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", updateMotion);
    };
  }, [active, phase, readLevel]);

  return (
    <svg className="voice-aura" viewBox="0 0 100 100" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-gradient`} x1="19" y1="14" x2="82" y2="88" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D4B8F5" />
          <stop offset=".43" stopColor="#996AE1" />
          <stop offset=".78" stopColor="#7040B5" />
          <stop offset="1" stopColor="#C9A0F7" />
        </linearGradient>
        <path id={`${id}-shape`} ref={shape} d={contour} />
      </defs>
      {phase === "listening" && <circle className="aura-listening-echo" cx="50" cy="50" r="34" />}
      {phase === "speaking" && <use className="aura-speaking-echo" href={`#${id}-shape`} />}
      <use className="aura-contour" href={`#${id}-shape`} stroke={`url(#${id}-gradient)`} strokeLinejoin="round" />
      {phase === "thinking" && (
        <circle className="aura-thinking-arc" cx="50" cy="50" r="35" pathLength="100" strokeDasharray="22 78" />
      )}
    </svg>
  );
}
