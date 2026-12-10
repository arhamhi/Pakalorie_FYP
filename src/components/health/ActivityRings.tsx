import React from 'react';
import Svg, { Circle } from 'react-native-svg';

export const RING_COLORS = {
  steps: '#1BAD66',
  kcal: '#FF6B6B',
  minutes: '#FFC107',
} as const;

interface Ring {
  progress: number; // 0..1
  color: string;
  track: string;
}

/** Concentric rings, outermost first. A wide translucent stroke under each arc
 * gives the glow (Android has no blur filter for SVG). */
export function ActivityRings({ rings, size = 96, stroke = 9 }: { rings: Ring[]; size?: number; stroke?: number }) {
  const center = size / 2;
  const glow = stroke * 0.6;
  return (
    <Svg width={size} height={size}>
      {rings.map((ring, i) => {
        const r = center - glow / 2 - stroke / 2 - i * (stroke + 3);
        const length = 2 * Math.PI * r;
        const filled = Math.max(0, Math.min(1, ring.progress)) * length;
        const arc = {
          cx: center,
          cy: center,
          r,
          fill: 'none',
          stroke: ring.color,
          strokeLinecap: 'round' as const,
          strokeDasharray: [filled, length],
          transform: `rotate(-90 ${center} ${center})`,
        };
        return (
          <React.Fragment key={i}>
            <Circle cx={center} cy={center} r={r} fill="none" stroke={ring.track} strokeWidth={stroke} />
            {filled > 0 && <Circle {...arc} strokeWidth={stroke + glow} strokeOpacity={0.25} />}
            {filled > 0 && <Circle {...arc} strokeWidth={stroke} />}
          </React.Fragment>
        );
      })}
    </Svg>
  );
}
