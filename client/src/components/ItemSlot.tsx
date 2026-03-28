export interface ItemSlotProps {
  name: string;
  quantity: number;
  icon?: string;
  onClick?: () => void;
}

export default function ItemSlot({ name, quantity, icon, onClick }: ItemSlotProps) {
  return (
    <div
      onClick={onClick}
      style={{
        width: 72,
        height: 72,
        border: '1px solid #555',
        borderRadius: 6,
        backgroundColor: '#1a1a2e',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: onClick ? 'pointer' : 'default',
        position: 'relative',
        color: '#eee',
      }}
    >
      <span style={{ fontSize: 24 }}>{icon ?? '📦'}</span>
      <span style={{ fontSize: 10, marginTop: 2, maxWidth: 64, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {name}
      </span>
      {quantity > 1 && (
        <span
          style={{
            position: 'absolute',
            bottom: 2,
            right: 4,
            fontSize: 10,
            color: '#ffc107',
            fontWeight: 600,
          }}
        >
          ×{quantity}
        </span>
      )}
    </div>
  );
}
