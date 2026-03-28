import { useEffect, useState } from 'react';
import { api } from '../api/apiClient';
import LoadingSpinner from '../components/LoadingSpinner';
import PageHeader from '../components/PageHeader';
import type { CodexProgress } from '@shared/types';

type Tab = 'characters' | 'anomalies';

export default function CodexPage() {
  const [tab, setTab] = useState<Tab>('characters');
  const [characters, setCharacters] = useState<CodexProgress | null>(null);
  const [anomalies, setAnomalies] = useState<CodexProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    api.codex
      .getProgress()
      .then((data) => {
        setCharacters(data.characters);
        setAnomalies(data.anomalies);
      })
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;

  const current = tab === 'characters' ? characters : anomalies;

  return (
    <div data-testid="codex-page" style={{ padding: 16, height: '100%', overflow: 'auto' }}>
      <PageHeader title="图鉴" />

      {error && <div data-testid="codex-error" style={{ color: '#f44' }}>{error}</div>}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {([['characters', '角色图鉴'], ['anomalies', '诡异图鉴']] as const).map(([key, label]) => (
          <button
            key={key}
            data-testid={`tab-${key}`}
            onClick={() => setTab(key)}
            style={{
              padding: '6px 14px',
              borderRadius: 4,
              border: 'none',
              cursor: 'pointer',
              backgroundColor: tab === key ? '#6c5ce7' : '#2d2d44',
              color: '#eee',
              fontWeight: tab === key ? 700 : 400,
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {current && (
        <>
          {/* Progress bar */}
          <div data-testid="codex-progress" style={{ marginBottom: 16 }}>
            <span>
              收集进度: {current.unlocked}/{current.total}
            </span>
            <div style={{ height: 8, backgroundColor: '#2d2d44', borderRadius: 4, marginTop: 4 }}>
              <div
                style={{
                  height: '100%',
                  width: current.total > 0 ? `${(current.unlocked / current.total) * 100}%` : '0%',
                  backgroundColor: '#6c5ce7',
                  borderRadius: 4,
                }}
              />
            </div>
          </div>

          {/* Entries */}
          <div data-testid="codex-entries" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {current.entries.map((entry) => (
              <div
                key={entry.entryId}
                data-testid={`entry-${entry.entryId}`}
                style={{
                  width: 80,
                  height: 80,
                  borderRadius: 6,
                  border: '1px solid #555',
                  backgroundColor: entry.unlockedAt ? '#1a1a2e' : '#111',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: entry.unlockedAt ? '#eee' : '#444',
                  fontSize: entry.unlockedAt ? 12 : 24,
                }}
              >
                {entry.unlockedAt ? entry.entryId : '?'}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
