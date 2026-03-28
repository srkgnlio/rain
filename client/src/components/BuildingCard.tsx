export interface BuildingCardProps {
  name: string;
  level: number;
  effect: string;
  upgradeCost?: string;
  disabled?: boolean;
  onUpgrade?: () => void;
}

export default function BuildingCard({ name, level, effect, upgradeCost, disabled, onUpgrade }: BuildingCardProps) {
  return (
    <div
      style={{
        border: '1px solid #555',
        borderRadius: 8,
        padding: 16,
        backgroundColor: '#1a1a2e',
        color: '#eee',
        width: 200,
      }}
    >
      <div style={{ fontWeight: 600, fontSize: 16, marginBottom: 8 }}>{name}</div>
      <div style={{ fontSize: 14, color: '#aaa', marginBottom: 4 }}>等级: {level}</div>
      <div style={{ fontSize: 13, color: '#ccc', marginBottom: 12 }}>{effect}</div>
      {upgradeCost && (
        <div style={{ fontSize: 12, color: '#888', marginBottom: 8 }}>升级消耗: {upgradeCost}</div>
      )}
      <button
        onClick={onUpgrade}
        disabled={disabled}
        style={{
          width: '100%',
          padding: '6px 0',
          borderRadius: 4,
          border: 'none',
          backgroundColor: disabled ? '#555' : '#4caf50',
          color: disabled ? '#888' : '#fff',
          cursor: disabled ? 'not-allowed' : 'pointer',
          fontSize: 14,
        }}
      >
        升级
      </button>
    </div>
  );
}
