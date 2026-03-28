import { useState, useEffect } from 'react';
import { usePlayerStore } from '../stores/playerStore';
import { api } from '../api/apiClient';
import LoadingSpinner from '../components/LoadingSpinner';
import PageHeader from '../components/PageHeader';
import type { PullResult, PoolInfo, Rarity } from '@shared/types';

/* ── Styles ─────────────────────────────────────────────── */

const pageStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 20,
};

const panelStyle: React.CSSProperties = {
  background: '#1a1a2e',
  borderRadius: 8,
  padding: 16,
};

const tabBarStyle: React.CSSProperties = {
  display: 'flex',
  gap: 0,
  borderBottom: '2px solid #30363d',
  marginBottom: 12,
};

const tabStyle = (active: boolean): React.CSSProperties => ({
  flex: 1,
  padding: '10px 0',
  textAlign: 'center',
  cursor: 'pointer',
  fontSize: 14,
  fontWeight: active ? 700 : 400,
  color: active ? '#6c63ff' : '#8b949e',
  marginBottom: -2,
  background: 'none',
  borderTop: 'none',
  borderLeft: 'none',
  borderRight: 'none',
  borderBottomStyle: 'solid',
  borderBottomWidth: 2,
  borderBottomColor: active ? '#6c63ff' : 'transparent',
});

const pullBtnStyle: React.CSSProperties = {
  marginTop: 12,
  padding: '12px 24px',
  background: '#6c63ff',
  color: '#fff',
  border: 'none',
  borderRadius: 6,
  cursor: 'pointer',
  fontSize: 15,
  fontWeight: 600,
  width: '100%',
};

const disabledBtnStyle: React.CSSProperties = {
  ...pullBtnStyle,
  background: '#444',
  cursor: 'not-allowed',
  opacity: 0.6,
};

const infoRow: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  padding: '6px 0',
  fontSize: 14,
  color: '#c9d1d9',
  borderBottom: '1px solid #21262d',
};

const rarityColors: Record<Rarity, string> = {
  R: '#9e9e9e',
  SR: '#2196f3',
  SSR: '#9c27b0',
  UR: '#ffc107',
};

const resultCardStyle = (rarity: Rarity): React.CSSProperties => ({
  border: `2px solid ${rarityColors[rarity]}`,
  borderRadius: 8,
  padding: 20,
  textAlign: 'center',
  background: '#16213e',
});

/* ── Pool tab IDs ───────────────────────────────────────── */

const POOL_TABS = [
  { poolId: 'standard', label: '标准池' },
  { poolId: 'newbie', label: '新手池' },
];

/* ── GachaPage ──────────────────────────────────────────── */

export default function GachaPage() {
  const { playerData, fetchProfile, loading } = usePlayerStore();
  const [selectedPool, setSelectedPool] = useState('standard');
  const [pulling, setPulling] = useState(false);
  const [result, setResult] = useState<PullResult | null>(null);
  const [pullError, setPullError] = useState('');
  const [pools, setPools] = useState<PoolInfo[]>([]);
  const [poolsLoading, setPoolsLoading] = useState(true);

  useEffect(() => {
    if (!playerData) fetchProfile();
  }, [playerData, fetchProfile]);

  useEffect(() => {
    let cancelled = false;
    setPoolsLoading(true);
    api.gacha.getPools()
      .then((data) => { if (!cancelled) setPools(data); })
      .catch(() => { /* ignore */ })
      .finally(() => { if (!cancelled) setPoolsLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const currentPool = pools.find((p) => p.poolId === selectedPool);

  const handlePull = async () => {
    if (pulling) return;
    setPulling(true);
    setResult(null);
    setPullError('');
    try {
      const res = await api.gacha.pull(selectedPool);
      setResult(res);
      await fetchProfile();
    } catch (err) {
      setPullError(err instanceof Error ? err.message : '抽卡失败，请重试');
    } finally {
      setPulling(false);
    }
  };

  if (loading && !playerData) return <LoadingSpinner />;

  return (
    <div data-testid="gacha-page" style={{ padding: 16, height: '100%', overflow: 'auto' }}>
      <PageHeader title="招募" />
      {/* Pool selection tabs */}
      <div style={panelStyle}>
        <div style={tabBarStyle}>
          {POOL_TABS.map((tab) => (
            <button
              key={tab.poolId}
              data-testid={`pool-tab-${tab.poolId}`}
              style={tabStyle(selectedPool === tab.poolId)}
              onClick={() => { setSelectedPool(tab.poolId); setResult(null); setPullError(''); }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Pool info */}
        {poolsLoading ? (
          <div style={{ color: '#8b949e', textAlign: 'center', padding: 12 }}>加载卡池信息...</div>
        ) : currentPool ? (
          <div>
            <div style={infoRow}>
              <span>卡池名称</span>
              <span>{currentPool.name}</span>
            </div>
            <div style={infoRow}>
              <span>消耗</span>
              <span>{currentPool.costAmount} × {costItemLabel(currentPool.costItem)}</span>
            </div>
          </div>
        ) : (
          <div style={{ color: '#8b949e', textAlign: 'center', padding: 12 }}>暂无卡池信息</div>
        )}

        {/* Newbie pool pity info */}
        {selectedPool === 'newbie' && (
          <div data-testid="newbie-pool-info" style={{ marginTop: 12, padding: '8px 0', borderTop: '1px solid #30363d' }}>
            <div style={{ ...infoRow, color: '#ffc107' }}>
              <span>新手池说明</span>
              <span>20抽保底SSR+</span>
            </div>
          </div>
        )}
      </div>

      {/* Pull button */}
      <div style={panelStyle}>
        <button
          data-testid="pull-btn"
          style={pulling ? disabledBtnStyle : pullBtnStyle}
          disabled={pulling}
          onClick={handlePull}
        >
          {pulling ? '抽卡中...' : '单抽'}
        </button>
      </div>

      {/* Pull error */}
      {pullError && (
        <div data-testid="pull-error" style={{ ...panelStyle, color: '#f44336', textAlign: 'center' }}>
          {pullError}
        </div>
      )}

      {/* Pull result */}
      {result && (
        <div data-testid="pull-result" style={panelStyle}>
          <div style={resultCardStyle(result.rarity)}>
            <div style={{
              width: 72, height: 72, borderRadius: '50%', backgroundColor: '#333',
              margin: '0 auto 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28,
            }}>
              👤
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#eee', marginBottom: 4 }}>
              {result.characterId}
            </div>
            <div style={{ fontSize: 16, fontWeight: 600, color: rarityColors[result.rarity], marginBottom: 8 }}>
              {result.rarity}
            </div>
            {result.isNew && (
              <span data-testid="new-badge" style={{
                display: 'inline-block', background: '#4caf50', color: '#fff',
                padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600,
              }}>
                新角色
              </span>
            )}
            {!result.isNew && result.tokenAwarded && (
              <div data-testid="token-awarded" style={{ marginTop: 8, fontSize: 13, color: '#ffc107' }}>
                已拥有，转化为信物：{result.tokenAwarded}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function costItemLabel(itemId: string): string {
  switch (itemId) {
    case 'item_normal_gacha_ticket': return '普通招募券';
    case 'item_premium_gacha_ticket': return '高级招募券';
    default: return itemId;
  }
}
