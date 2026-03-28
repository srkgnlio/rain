import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCharacterStore } from '../stores/characterStore';
import CharacterCard from '../components/CharacterCard';
import LoadingSpinner from '../components/LoadingSpinner';
import PageHeader from '../components/PageHeader';
import type { PlayerCharacter, Rarity } from '@shared/types';

const rarityOrder: Record<Rarity, number> = { UR: 0, SSR: 1, SR: 2, R: 3 };

function sortCharacters(chars: PlayerCharacter[]): PlayerCharacter[] {
  return [...chars].sort((a, b) => {
    const ra = rarityOrder[(a.characterTemplateId.startsWith('char_ur') ? 'UR' : a.characterTemplateId.startsWith('char_ssr') ? 'SSR' : a.characterTemplateId.startsWith('char_sr') ? 'SR' : 'R') as Rarity] ?? 3;
    const rb = rarityOrder[(b.characterTemplateId.startsWith('char_ur') ? 'UR' : b.characterTemplateId.startsWith('char_ssr') ? 'SSR' : b.characterTemplateId.startsWith('char_sr') ? 'SR' : 'R') as Rarity] ?? 3;
    if (ra !== rb) return ra - rb;
    return b.level - a.level;
  });
}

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

const emptyStyle: React.CSSProperties = {
  color: '#888',
  textAlign: 'center',
  padding: 32,
};

export default function CharacterListPage() {
  const { characters, loading, error, fetchCharacters } = useCharacterStore();
  const navigate = useNavigate();

  useEffect(() => {
    fetchCharacters();
  }, [fetchCharacters]);

  if (loading && characters.length === 0) return <LoadingSpinner />;

  const sorted = sortCharacters(characters);

  return (
    <div data-testid="character-list-page" style={{ padding: 16, height: '100%', overflow: 'auto' }}>
      <PageHeader title="角色列表" />

      {error && <div data-testid="character-list-error" style={{ color: '#f44336', textAlign: 'center' }}>{error}</div>}

      {sorted.length === 0 && !loading ? (
        <div style={emptyStyle}>暂无角色</div>
      ) : (
        <div style={gridStyle}>
          {sorted.map((c) => (
            <CharacterCard
              key={c.id}
              name={c.characterTemplateId}
              level={c.level}
              rarity={c.characterTemplateId.startsWith('char_ur') ? 'UR' : c.characterTemplateId.startsWith('char_ssr') ? 'SSR' : c.characterTemplateId.startsWith('char_sr') ? 'SR' : 'R'}
              onClick={() => navigate(`/characters/${c.id}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
