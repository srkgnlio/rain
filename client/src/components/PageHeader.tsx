import { useNavigate } from 'react-router-dom';

interface PageHeaderProps {
  title: string;
  backTo?: string;
}

export default function PageHeader({ title, backTo = '/' }: PageHeaderProps) {
  const navigate = useNavigate();

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      marginBottom: 16,
    }}>
      <button
        className="nav-icon-btn"
        onClick={() => navigate(backTo)}
        style={{ padding: '6px 10px' }}
      >
        ← 返回
      </button>
      <h2 style={{ fontSize: 18, fontWeight: 700, color: '#d0d0d8', margin: 0 }}>{title}</h2>
    </div>
  );
}
