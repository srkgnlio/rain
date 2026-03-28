import { useMemo } from 'react';

interface RainDrop {
  left: string;
  height: string;
  delay: string;
  duration: string;
  slow: boolean;
}

export default function RainEffect({ count = 80 }: { count?: number }) {
  const drops: RainDrop[] = useMemo(() => {
    return Array.from({ length: count }, () => ({
      left: `${Math.random() * 100}%`,
      height: `${12 + Math.random() * 20}px`,
      delay: `${Math.random() * 5}s`,
      duration: `${0.6 + Math.random() * 0.8}s`,
      slow: Math.random() > 0.6,
    }));
  }, [count]);

  return (
    <div className="rain-container">
      {drops.map((d, i) => (
        <div
          key={i}
          className={d.slow ? 'rain-drop-slow' : 'rain-drop'}
          style={{
            left: d.left,
            height: d.height,
            animationDelay: d.delay,
            animationDuration: d.duration,
          }}
        />
      ))}
    </div>
  );
}
