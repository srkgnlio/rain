import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { usePlayerStore } from '../stores/playerStore';
import PageHeader from '../components/PageHeader';

export default function SettingsPage() {
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);
  const playerData = usePlayerStore((s) => s.playerData);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div data-testid="settings-page" style={{ padding: 16, height: '100%', overflow: 'auto' }}>
      <PageHeader title="设置" />

      <div className="panel" style={{ marginBottom: 16 }}>
        <h3 style={{ margin: '0 0 8px', fontSize: 14, color: '#8b949e' }}>账号信息</h3>
        <p data-testid="player-id" style={{ margin: 0 }}>
          玩家 ID: {playerData?.id ?? '—'}
        </p>
      </div>

      <button data-testid="logout-btn" className="btn btn-danger" onClick={handleLogout}>
        登出
      </button>
    </div>
  );
}
