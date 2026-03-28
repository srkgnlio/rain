import { useState, useEffect } from 'react';
import { usePlayerStore } from '../stores/playerStore';
import { api } from '../api/apiClient';
import ErosionBar from '../components/ErosionBar';
import LoadingSpinner from '../components/LoadingSpinner';
import PageHeader from '../components/PageHeader';
import type { ChallengeResult } from '@shared/types';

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

const sectionTitle: React.CSSProperties = {
  fontSize: 16,
  fontWeight: 600,
  marginBottom: 12,
  color: '#c9d1d9',
};

const challengeBtnStyle: React.CSSProperties = {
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
  ...challengeBtnStyle,
  background: '#444',
  cursor: 'not-allowed',
  opacity: 0.6,
};

const warningStyle: React.CSSProperties = {
  color: '#f44336',
  fontSize: 13,
  marginTop: 8,
  textAlign: 'center',
};

const resultPanelStyle: React.CSSProperties = {
  ...panelStyle,
  border: '1px solid #30363d',
};

const successStyle: React.CSSProperties = {
  color: '#4caf50',
  fontSize: 18,
  fontWeight: 700,
  textAlign: 'center',
  marginBottom: 8,
};

const failureStyle: React.CSSProperties = {
  color: '#f44336',
  fontSize: 18,
  fontWeight: 700,
  textAlign: 'center',
  marginBottom: 8,
};

const infoRow: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  padding: '6px 0',
  fontSize: 14,
  color: '#c9d1d9',
  borderBottom: '1px solid #21262d',
};

/* ── Chapter names (client-side labels) ─────────────────── */

const chapterNames: Record<number, string> = {
  1: '雨幕初探',
  2: '墓城深处',
};

/* ── StagePage ──────────────────────────────────────────── */

export default function StagePage() {
  const { playerData, erosionTier, erosionPercent, fetchProfile, loading, error } = usePlayerStore();
  const [challenging, setChallenging] = useState(false);
  const [result, setResult] = useState<ChallengeResult | null>(null);
  const [challengeError, setChallengeError] = useState('');

  useEffect(() => {
    if (!playerData) fetchProfile();
  }, [playerData, fetchProfile]);

  const canChallenge = erosionTier !== 'entangled' && erosionTier !== 'soul_shatter';

  const handleChallenge = async () => {
    if (!canChallenge || challenging) return;
    setChallenging(true);
    setResult(null);
    setChallengeError('');
    try {
      const res = await api.combat.challengeStage();
      setResult(res);
      await fetchProfile();
    } catch (err) {
      setChallengeError(err instanceof Error ? err.message : '挑战失败，请重试');
    } finally {
      setChallenging(false);
    }
  };

  if (loading && !playerData) return <LoadingSpinner />;

  if (error && !playerData) {
    return (
      <div data-testid="stage-page" style={pageStyle}>
        <div style={{ color: '#f44336', textAlign: 'center' }}>加载失败：{error}</div>
      </div>
    );
  }

  const chapter = playerData?.currentChapter ?? 1;
  const stage = playerData?.currentStage ?? 1;
  const chapterName = chapterNames[chapter] ?? `第${chapter}章`;

  // Rough success rate estimate for display (simplified client-side)
  const estimatedRate = Math.min(95, Math.max(0, 80 - (stage - 1) * 0.5));

  return (
    <div data-testid="stage-page" style={{ padding: 16, height: '100%', overflow: 'auto' }}>
      <PageHeader title="推图" />
      {playerData && (
        <div style={panelStyle}>
          <ErosionBar current={playerData.erosion} max={playerData.maxErosion} tier={erosionTier} />
        </div>
      )}

      {/* Chapter & stage info */}
      <div style={panelStyle}>
        <div style={sectionTitle}>推图进度</div>
        <div style={infoRow}>
          <span>当前章节</span>
          <span>{chapterName}</span>
        </div>
        <div style={infoRow}>
          <span>当前关卡</span>
          <span>第 {stage} 关</span>
        </div>
        <div style={infoRow}>
          <span>预估成功率</span>
          <span>{estimatedRate.toFixed(0)}%</span>
        </div>
      </div>

      {/* Challenge button */}
      <div style={panelStyle}>
        <button
          data-testid="challenge-btn"
          style={canChallenge ? challengeBtnStyle : disabledBtnStyle}
          disabled={!canChallenge || challenging}
          onClick={handleChallenge}
        >
          {challenging ? '挑战中...' : '发起挑战'}
        </button>

        {!canChallenge && (
          <div style={warningStyle} data-testid="erosion-warning">
            ⚠️ 侵蚀值过高（{erosionPercent}%），无法进行挑战。请等待侵蚀值回复。
          </div>
        )}
      </div>

      {/* Challenge error */}
      {challengeError && (
        <div style={{ ...panelStyle, color: '#f44336', textAlign: 'center' }}>
          {challengeError}
        </div>
      )}

      {/* Challenge result */}
      {result && (
        <div style={resultPanelStyle} data-testid="challenge-result">
          <div style={result.success ? successStyle : failureStyle}>
            {result.success ? '🎉 挑战成功！' : '💀 挑战失败'}
          </div>

          <div style={infoRow}>
            <span>侵蚀值增加</span>
            <span style={{ color: '#ff9800' }}>+{result.erosionAdded}</span>
          </div>

          {result.success && result.newChapter && (
            <div style={infoRow}>
              <span>解锁新章节</span>
              <span style={{ color: '#4caf50' }}>
                {chapterNames[result.newChapter] ?? `第${result.newChapter}章`}
              </span>
            </div>
          )}

          {result.success && result.newStage && !result.newChapter && (
            <div style={infoRow}>
              <span>推进至</span>
              <span>第 {result.newStage} 关</span>
            </div>
          )}

          {result.rewards && Object.keys(result.rewards).length > 0 && (
            <>
              <div style={{ ...sectionTitle, marginTop: 12, fontSize: 14 }}>奖励</div>
              {Object.entries(result.rewards).map(([key, amount]) => (
                <div key={key} style={infoRow}>
                  <span>{rewardLabel(key)}</span>
                  <span style={{ color: '#4caf50' }}>+{amount}</span>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function rewardLabel(key: string): string {
  switch (key) {
    case 'ling_coins': return '灵币';
    case 'yi_gan': return '异感';
    default: return key;
  }
}
