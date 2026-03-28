import { useState, useEffect, useCallback } from 'react';
import { usePlayerStore } from '../stores/playerStore';
import { api } from '../api/apiClient';
import BuildingCard from '../components/BuildingCard';
import LoadingSpinner from '../components/LoadingSpinner';
import PageHeader from '../components/PageHeader';

/* ── Building definitions ───────────────────────────────── */

interface BuildingDef {
  id: string;
  name: string;
  effectFn: (level: number) => string;
  costFn: (level: number) => number;
  maxConfigLevel: number;
}

const BUILDINGS: BuildingDef[] = [
  {
    id: 'control_room',
    name: '主控室',
    effectFn: (lv) => `侵蚀回复 ${(1.0 + (lv - 1) * 0.5).toFixed(1)}/分钟`,
    costFn: (lv) => lv === 1 ? 500 : lv === 2 ? 1500 : 3000,
    maxConfigLevel: 3,
  },
  {
    id: 'warehouse',
    name: '仓库',
    effectFn: (lv) => `挂机缓冲 ${lv === 1 ? 8 : lv === 2 ? 12 : 24}小时`,
    costFn: (lv) => lv === 1 ? 500 : lv === 2 ? 1500 : 3000,
    maxConfigLevel: 3,
  },
  {
    id: 'training_room',
    name: '训练室',
    effectFn: (lv) => `挂机经验 ${lv * 10}/小时`,
    costFn: (lv) => lv === 1 ? 500 : 1500,
    maxConfigLevel: 2,
  },
  {
    id: 'alchemy_lab',
    name: '炼金台',
    effectFn: (lv) => lv === 1 ? '基础配方' : '高级合成已解锁',
    costFn: (lv) => lv === 1 ? 500 : 1500,
    maxConfigLevel: 2,
  },
  {
    id: 'research_lab',
    name: '研究室',
    effectFn: (lv) => `强化上限 Lv.${lv * 5}`,
    costFn: (lv) => lv === 1 ? 500 : 1500,
    maxConfigLevel: 2,
  },
];

/* ── Styles ─────────────────────────────────────────────── */

const pageStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
};

const titleStyle: React.CSSProperties = {
  fontSize: 18,
  fontWeight: 700,
  color: '#eee',
  marginBottom: 4,
};

const gridStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 16,
  justifyContent: 'center',
};

const errorStyle: React.CSSProperties = {
  background: '#1a1a2e',
  borderRadius: 8,
  padding: 12,
  color: '#f44336',
  textAlign: 'center',
};

/* ── BasePage ───────────────────────────────────────────── */

export default function BasePage() {
  const { playerData, fetchProfile, loading } = usePlayerStore();
  const [buildingLevels, setBuildingLevels] = useState<Record<string, number>>({});
  const [upgrading, setUpgrading] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Initialize building levels — use defaults (all level 1) as placeholder
  useEffect(() => {
    if (!playerData) fetchProfile();
    // Default all buildings to level 1 if no data available
    const defaults: Record<string, number> = {};
    for (const b of BUILDINGS) {
      defaults[b.id] = 1;
    }
    setBuildingLevels(defaults);
  }, [playerData, fetchProfile]);

  const handleUpgrade = useCallback(async (buildingId: string) => {
    if (upgrading) return;
    setUpgrading(buildingId);
    setError('');
    try {
      await api.building.upgrade(buildingId);
      // Optimistically bump local level
      setBuildingLevels((prev) => ({
        ...prev,
        [buildingId]: (prev[buildingId] || 1) + 1,
      }));
      await fetchProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : '升级失败，请重试');
    } finally {
      setUpgrading(null);
    }
  }, [upgrading, fetchProfile]);

  if (loading && !playerData) return <LoadingSpinner />;

  const lingCoins = playerData?.lingCoins ?? 0;

  return (
    <div data-testid="base-page" style={{ padding: 16, height: '100%', overflow: 'auto' }}>
      <PageHeader title="庇护所基建" />

      {error && <div data-testid="base-error" style={errorStyle}>{error}</div>}

      <div style={gridStyle}>
        {BUILDINGS.map((b) => {
          const level = buildingLevels[b.id] || 1;
          const atMax = level >= b.maxConfigLevel;
          const nextCost = atMax ? 0 : b.costFn(level);
          const canAfford = lingCoins >= nextCost;

          return (
            <BuildingCard
              key={b.id}
              name={b.name}
              level={level}
              effect={b.effectFn(level)}
              upgradeCost={atMax ? '已满级' : `${nextCost} 灵币`}
              disabled={atMax || !canAfford || upgrading === b.id}
              onUpgrade={() => handleUpgrade(b.id)}
            />
          );
        })}
      </div>
    </div>
  );
}
