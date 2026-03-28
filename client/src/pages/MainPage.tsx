import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePlayerStore } from '../stores/playerStore';
import { useIdleStore } from '../stores/idleStore';
import ErosionBar from '../components/ErosionBar';
import ResourceDisplay from '../components/ResourceDisplay';
import LoadingSpinner from '../components/LoadingSpinner';

export default function MainPage() {
  const navigate = useNavigate();
  const { playerData, erosionTier, fetchProfile, loading, error } = usePlayerStore();
  const { estimatedRewards, claimRewards, startEstimationTimer, stopEstimationTimer } = useIdleStore();

  useEffect(() => { fetchProfile(); }, [fetchProfile]);
  useEffect(() => {
    startEstimationTimer();
    return () => stopEstimationTimer();
  }, [startEstimationTimer, stopEstimationTimer]);

  const handleClaim = async () => {
    try { await claimRewards(); await fetchProfile(); } catch {}
  };

  if (loading && !playerData) return <LoadingSpinner />;
  if (error && !playerData) return (
    <div data-testid="main-page" style={{ color: '#f44', textAlign: 'center', paddingTop: 100 }}>
      加载失败：{error}
    </div>
  );

  return (
    <div data-testid="main-page" style={styles.page}>

      {/* ═══ Top-Left: Character nav buttons ═══ */}
      <div style={styles.topLeft}>
        <button className="nav-icon-btn" onClick={() => navigate('/characters')}>👤 角色</button>
        <button className="nav-icon-btn" onClick={() => navigate('/inventory')}>🎒 背包</button>
        <button className="nav-icon-btn" onClick={() => navigate('/codex')}>📖 图鉴</button>
      </div>

      {/* ═══ Top-Right: Settings ═══ */}
      <div style={styles.topRight}>
        <button className="nav-icon-btn" onClick={() => navigate('/settings')}>⚙️ 设置</button>
      </div>

      {/* ═══ Top-Center: Resources ═══ */}
      <div style={styles.topCenter}>
        <div className="panel" style={styles.resourcePanel}>
          <ResourceDisplay name="灵币" value={(playerData?.lingCoins ?? 0) + estimatedRewards.lingCoins} icon="🪙" ratePerSecond={1} />
          <ResourceDisplay name="异感" value={(playerData?.yiGan ?? 0) + estimatedRewards.yiGan} icon="✨" ratePerSecond={1} />
        </div>
      </div>

      {/* ═══ Erosion bar at top ═══ */}
      {playerData && (
        <div style={styles.erosionBar}>
          <ErosionBar current={playerData.erosion} max={playerData.maxErosion} tier={erosionTier} />
        </div>
      )}

      {/* ═══ Center Stage: Character vs Enemy ═══ */}
      <div style={styles.centerStage}>

        {/* Left: Shelter entrance */}
        <div style={styles.sideEntry} onClick={() => navigate('/base')}>
          <div style={styles.entryIcon}>🏠</div>
          <div style={styles.entryLabel}>庇护所</div>
        </div>

        {/* Player character model */}
        <div style={styles.characterModel}>
          <div style={styles.modelPlaceholder}>
            <span style={{ fontSize: 64 }}>🗡️</span>
            <div style={styles.modelLabel}>调查员</div>
          </div>
        </div>

        {/* VS indicator */}
        <div style={styles.vsIndicator}>
          <span className="glow-red" style={{ fontSize: 20, fontWeight: 900 }}>VS</span>
        </div>

        {/* Enemy model */}
        <div style={styles.characterModel}>
          <div style={styles.modelPlaceholder}>
            <span style={{ fontSize: 64 }}>👻</span>
            <div style={styles.modelLabel}>诡异</div>
          </div>
        </div>

        {/* Right: Stage entrance */}
        <div style={styles.sideEntry} onClick={() => navigate('/stage')}>
          <div style={styles.entryIcon}>⚔️</div>
          <div style={styles.entryLabel}>推图</div>
        </div>
      </div>

      {/* ═══ Bottom-Center: Gacha + Claim ═══ */}
      <div style={styles.bottomCenter}>
        <button className="btn btn-primary" style={styles.claimBtn} onClick={handleClaim}>
          领取挂机收益
        </button>
        <div style={styles.gachaEntry} onClick={() => navigate('/gacha')}>
          <div style={styles.gachaIcon}>🎴</div>
          <div style={styles.gachaLabel}>招募</div>
        </div>
      </div>

      {/* ═══ Bottom info: Chapter / Stage ═══ */}
      {playerData && (
        <div style={styles.bottomInfo}>
          第{playerData.currentChapter}章 · 第{playerData.currentStage}关
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    position: 'relative',
    width: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
  },

  /* ─── Top nav areas ─── */
  topLeft: {
    position: 'absolute',
    top: 12,
    left: 12,
    display: 'flex',
    gap: 8,
    zIndex: 20,
  },
  topRight: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 20,
  },
  topCenter: {
    position: 'absolute',
    top: 12,
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: 20,
  },
  resourcePanel: {
    display: 'flex',
    gap: 24,
    padding: '8px 20px',
    fontSize: 13,
  },

  /* ─── Erosion bar ─── */
  erosionBar: {
    position: 'absolute',
    top: 56,
    left: '50%',
    transform: 'translateX(-50%)',
    width: 'min(400px, 60vw)',
    zIndex: 20,
  },

  /* ─── Center stage ─── */
  centerStage: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    display: 'flex',
    alignItems: 'center',
    gap: 24,
    zIndex: 10,
  },
  sideEntry: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 6,
    cursor: 'pointer',
    transition: 'transform 0.2s',
    padding: 12,
  },
  entryIcon: {
    fontSize: 36,
    width: 64,
    height: 64,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgba(20,20,40,0.7)',
    border: '1px solid rgba(80,80,120,0.3)',
    borderRadius: 12,
    transition: 'all 0.2s',
  },
  entryLabel: {
    fontSize: 12,
    color: '#8b949e',
    fontWeight: 600,
  },
  characterModel: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
  modelPlaceholder: {
    width: 120,
    height: 160,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgba(15,15,30,0.5)',
    border: '1px solid rgba(80,80,120,0.2)',
    borderRadius: 12,
  },
  modelLabel: {
    marginTop: 8,
    fontSize: 13,
    color: '#8b949e',
    fontWeight: 600,
  },
  vsIndicator: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 48,
    height: 48,
  },

  /* ─── Bottom ─── */
  bottomCenter: {
    position: 'absolute',
    bottom: 60,
    left: '50%',
    transform: 'translateX(-50%)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 16,
    zIndex: 20,
  },
  claimBtn: {
    padding: '10px 32px',
    fontSize: 14,
  },
  gachaEntry: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 4,
    cursor: 'pointer',
    transition: 'transform 0.2s',
  },
  gachaIcon: {
    fontSize: 32,
    width: 56,
    height: 56,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgba(20,20,40,0.7)',
    border: '1px solid rgba(255,193,7,0.3)',
    borderRadius: 12,
    boxShadow: '0 0 12px rgba(255,193,7,0.1)',
  },
  gachaLabel: {
    fontSize: 12,
    color: '#ffc107',
    fontWeight: 600,
  },
  bottomInfo: {
    position: 'absolute',
    bottom: 16,
    left: '50%',
    transform: 'translateX(-50%)',
    fontSize: 12,
    color: '#5a6070',
    zIndex: 20,
  },
};
