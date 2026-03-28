export interface ResourceDisplayProps {
  name: string;
  value: number;
  icon?: string;
  ratePerSecond?: number;
}

export default function ResourceDisplay({ name, value, icon, ratePerSecond }: ResourceDisplayProps) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
      {icon && <span style={{ fontSize: 18 }}>{icon}</span>}
      <span style={{ fontWeight: 600 }}>{name}:</span>
      <span>{value.toLocaleString()}</span>
      {ratePerSecond !== undefined && (
        <span style={{ color: '#aaa', fontSize: 12 }}>
          (+{ratePerSecond}/秒)
        </span>
      )}
    </div>
  );
}
