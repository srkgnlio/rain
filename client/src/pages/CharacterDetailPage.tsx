import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useCharacterStore } from '../stores/characterStore';
import { usePlayerStore } from '../stores/playerStore';
import LoadingSpinner from '../components/LoadingSpinner';
import type { PlayerCharacter, BreakthroughStage } from '@shared/types';

/* ── Helpers ────────────────────────────────────────────── */

const breakthroughLabels: Record<BreakthroughStage, string> = {
  fanqu: '凡躯',
  tongan: '通感',
  immortal: '不朽',
};

const breakthroughMaxLevel: Record<BreakthroughStage, number> = {
  fanqu: 40,
  tongan: 60,
  immortal: 100,
};

function computeStats(level: number) {
  return {
    hp: 100 + level * 10,
    atk: 20 + level * 3,
    def: 15 + level * 2,
  };
}

function getDebuffMultiplier(erosionPercent: number): number {
  if (erosionPercent >= 90) return 0.5;
  if (erosionPercent >= 70) return 0.75;
  if (erosionPercent >= 50) return 0.9;
  return 1.0;
}

/* ── Styles ─────────────────────────────────────────────── */

const pageStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  maxWidth: 480,
  margin: '0 auto',
};

const titleStyle: React.CSSProperties = {
  fontSize: 18,
  fontWeight: 700,
  color: '#eee',
};

const panelStyle: React.CSSProperties = {
  background: '#1a1a2e',
  borderRadius: 8,
  padding: 16,
  color: '#eee',
};

const statRow: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  padding: '4px 0',
};

const btnStyle: React.CSSProperties = {
  padding: '10px 20px',
  borderRadius: 6,
  border: 'none',
  fontWeight: 600,
  cursor: 'pointer',
  fontSize: 14,
};

const enabledBtn: React.CSSProperties = {
  ...btnStyle,
  background: '#4caf50',
  color: '#fff',
};

const disabledBtn: React.CSSProperties = {
  ...btnStyle,
  background: '#555',
  color: '#888',
  cursor: 'not-allowed',
};

const errorStyle: React.CSSProperties = {
  color: '#f44336',
  textAlign: 'center',
  padding: 8,
};

const backStyle: React.CSSProperties = {
  color: '#90caf9',
  cursor: 'pointer',
  fontSize: 14,
  background: 'none',
  border: 'none',
  padding: 0,
};

/* ── Component ──────────────────────────────────────────── */

export default function CharacterDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { characters, fetchCharacters, levelUp, breakthrough } = useCharacterStore();
  const { playerData, erosionPercent, fetchProfile } = usePlayerStore();
  const [actionError, setActionError] = useState('');
  const [acting, setActing] = useState(false);

  useEffect(() => {
    if (characters.length === 0) fetchCharacters();
    if (!playerData) fetchProfile();
  }, [characters.length, fetchCharacters, playerData, fetchProfile]);

  const character: PlayerCharacter | undefined = characters.find((c) => c.id === id);

  const handleLevelUp = useCallback(async () => {
    if (!id || acting) return;
    setActing(true);
    setActionError('');
    try {
      await levelUp(id);
      await fetchProfile();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '升级失败');
    } finally {
      setActing(false);
    }
  }, [id, acting, levelUp, fetchProfile]);

  const handleBreakthrough = useCallback(async () => {
    if (!id || acting) return;
    setActing(true);
    setActionError('');
    try {
      await breakthrough(id);
      await fetchProfile();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '突破失败');
    } finally {
      setActing(false);
    }
  }, [id, acting, breakthrough, fetchProfile]);

  if (!character) {
    return (
      <div data-testid="character-detail-page" style={pageStyle}>
        {characters.length === 0 ? <LoadingSpinner /> : <div style={{ color: '#888', textAlign: 'center' }}>角色未找到</div>}
        <button style={backStyle} onClick={() => navigate('/characters')}>← 返回列表</button>
      </div>
    );
  }

  const maxLevel = breakthroughMaxLevel[character.breakthroughStage];
  const atMaxLevel = character.level >= maxLevel;
  const stats = computeStats(character.level);
  const multiplier = getDebuffMultiplier(erosionPercent);
  const effectiveStats = {
    hp: Math.floor(stats.hp * multiplier),
    atk: Math.floor(stats.atk * multiplier),
    def: Math.floor(stats.def * multiplier),
  };

  const lingCoins = playerData?.lingCoins ?? 0;
  const yiGan = playerData?.yiGan ?? 0;
  // Simple cost model: level * 50 lingCoins, level * 10 yiGan
  const levelUpCostLing = character.level * 50;
  const levelUpCostYiGan = character.level * 10;
  const canAffordLevelUp = lingCoins >= levelUpCostLing && yiGan >= levelUpCostYiGan;
  const canLevelUp = !atMaxLevel && canAffordLevelUp;

  const canBreakthrough = atMaxLevel && character.breakthroughStage !== 'immortal';

  return (
    <div data-testid="character-detail-page" style={pageStyle}>
      <button style={backStyle} onClick={() => navigate('/characters')} data-testid="back-btn">← 返回列表</button>

      <div style={titleStyle}>{character.characterTemplateId}</div>

      <div style={panelStyle}>
        <div style={statRow}>
          <span>等级</span>
          <span data-testid="char-level">{character.level} / {maxLevel}</span>
        </div>
        <div style={statRow}>
          <span>突破阶段</span>
          <span data-testid="char-stage">{breakthroughLabels[character.breakthroughStage]}</span>
        </div>
      </div>

      <div style={panelStyle} data-testid="stats-panel">
        <div style={{ fontWeight: 600, marginBottom: 8 }}>属性 {multiplier < 1 ? `(侵蚀减益 ×${multiplier})` : ''}</div>
        <div style={statRow}>
          <span>生命</span>
          <span data-testid="stat-hp">{effectiveStats.hp}{multiplier < 1 ? ` (${stats.hp})` : ''}</span>
        </div>
        <div style={statRow}>
          <span>攻击</span>
          <span data-testid="stat-atk">{effectiveStats.atk}{multiplier < 1 ? ` (${stats.atk})` : ''}</span>
        </div>
        <div style={statRow}>
          <span>防御</span>
          <span data-testid="stat-def">{effectiveStats.def}{multiplier < 1 ? ` (${stats.def})` : ''}</span>
        </div>
      </div>

      {actionError && <div data-testid="action-error" style={errorStyle}>{actionError}</div>}

      <div style={{ display: 'flex', gap: 12 }}>
        <button
          data-testid="levelup-btn"
          style={canLevelUp && !acting ? enabledBtn : disabledBtn}
          disabled={!canLevelUp || acting}
          onClick={handleLevelUp}
        >
          升级 ({levelUpCostLing}灵币 + {levelUpCostYiGan}异感)
        </button>

        <button
          data-testid="breakthrough-btn"
          style={canBreakthrough && !acting ? enabledBtn : disabledBtn}
          disabled={!canBreakthrough || acting}
          onClick={handleBreakthrough}
        >
          突破
        </button>
      </div>
    </div>
  );
}
