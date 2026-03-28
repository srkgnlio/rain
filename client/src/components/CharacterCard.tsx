import type { Rarity } from '@shared/types';

export interface CharacterCardProps {
  name: string;
  level: number;
  rarity: Rarity;
  onClick?: () => void;
}

const rarityBorderColors: Record<Rarity, string> = {
  R: '#9e9e9e',
  SR: '#2196f3',
  SSR: '#9c27b0',
  UR: '#ffc107',
};

export default function CharacterCard({ name, level, rarity, onClick }: CharacterCardProps) {
  return (
    <div
      onClick={onClick}
      style={{
        border: `2px solid ${rarityBorderColors[rarity]}`,
        borderRadius: 8,
        padding: 12,
        width: 120,
        textAlign: 'center',
        cursor: onClick ? 'pointer' : 'default',
        backgroundColor: '#1a1a2e',
        color: '#eee',
      }}
    >
      <div
        style={{
          width: 64,
          height: 64,
          borderRadius: '50%',
          backgroundColor: '#333',
          margin: '0 auto 8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 24,
        }}
      >
        👤
      </div>
      <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>{name}</div>
      <div style={{ fontSize: 12, color: rarityBorderColors[rarity] }}>{rarity}</div>
      <div style={{ fontSize: 12, color: '#aaa' }}>Lv.{level}</div>
    </div>
  );
}
