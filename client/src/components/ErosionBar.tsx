import type { ErosionTier } from '@shared/types';

export interface ErosionBarProps {
  current: number;
  max: number;
  tier: ErosionTier;
}

const tierColors: Record<ErosionTier, string> = {
  safe: '#4caf50',
  danger: '#ffeb3b',
  entangled: '#ff9800',
  soul_shatter: '#f44336',
};

const tierLabels: Record<ErosionTier, string> = {
  safe: '安全',
  danger: '危险',
  entangled: '缠身',
  soul_shatter: '魂殇',
};

export default function ErosionBar({ current, max, tier }: ErosionBarProps) {
  const percent = max > 0 ? Math.min(100, (current / max) * 100) : 0;
  const color = tierColors[tier];

  return (
    <div style={{ width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontSize: 14 }}>
        <span>侵蚀值</span>
        <span>
          {current}/{max} ({tierLabels[tier]})
        </span>
      </div>
      <div
        style={{
          width: '100%',
          height: 16,
          backgroundColor: '#333',
          borderRadius: 8,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${percent}%`,
            height: '100%',
            backgroundColor: color,
            borderRadius: 8,
            transition: 'width 0.3s ease',
          }}
        />
      </div>
    </div>
  );
}
