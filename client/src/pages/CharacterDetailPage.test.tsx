import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CharacterDetailPage from './CharacterDetailPage';

/* ── Mocks ──────────────────────────────────────────────── */

const mockFetchCharacters = vi.fn();
const mockLevelUp = vi.fn();
const mockBreakthrough = vi.fn();
const mockFetchProfile = vi.fn();
const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

let characterStoreState = {
  characters: [] as any[],
  loading: false,
  error: null as string | null,
  fetchCharacters: mockFetchCharacters,
  levelUp: mockLevelUp,
  breakthrough: mockBreakthrough,
};

vi.mock('../stores/characterStore', () => ({
  useCharacterStore: Object.assign(
    (selector?: (s: any) => any) => (selector ? selector(characterStoreState) : characterStoreState),
    { getState: () => characterStoreState },
  ),
}));

let playerStoreState = {
  playerData: null as any,
  erosionTier: 'safe' as string,
  erosionPercent: 0,
  loading: false,
  error: null as string | null,
  fetchProfile: mockFetchProfile,
  updateAfterAction: vi.fn(),
};

vi.mock('../stores/playerStore', () => ({
  usePlayerStore: Object.assign(
    (selector?: (s: any) => any) => (selector ? selector(playerStoreState) : playerStoreState),
    { getState: () => playerStoreState },
  ),
}));

function renderPage(charId = 'c1') {
  return render(
    <MemoryRouter initialEntries={[`/characters/${charId}`]}>
      <Routes>
        <Route path="/characters/:id" element={<CharacterDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const sampleCharacter = {
  id: 'c1',
  playerId: 'p1',
  characterTemplateId: 'char_sr_001',
  level: 10,
  breakthroughStage: 'fanqu' as const,
  isFirstBreakthrough: false,
};

const samplePlayer = {
  id: 'p1',
  erosion: 20,
  maxErosion: 100,
  lingCoins: 5000,
  yiGan: 500,
  currentChapter: 1,
  currentStage: 3,
  highestChapter: 1,
  lastClaimTs: Date.now(),
};

/* ── Tests ──────────────────────────────────────────────── */

describe('CharacterDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    characterStoreState = {
      characters: [sampleCharacter],
      loading: false,
      error: null,
      fetchCharacters: mockFetchCharacters,
      levelUp: mockLevelUp,
      breakthrough: mockBreakthrough,
    };
    playerStoreState = {
      playerData: samplePlayer,
      erosionTier: 'safe',
      erosionPercent: 20,
      loading: false,
      error: null,
      fetchProfile: mockFetchProfile,
      updateAfterAction: vi.fn(),
    };
  });

  it('renders with data-testid="character-detail-page"', () => {
    renderPage();
    expect(screen.getByTestId('character-detail-page')).toBeInTheDocument();
  });

  it('displays character level and breakthrough stage', () => {
    renderPage();
    expect(screen.getByTestId('char-level')).toHaveTextContent('10 / 40');
    expect(screen.getByTestId('char-stage')).toHaveTextContent('凡躯');
  });

  it('displays character stats (hp, atk, def)', () => {
    renderPage();
    expect(screen.getByTestId('stat-hp')).toBeInTheDocument();
    expect(screen.getByTestId('stat-atk')).toBeInTheDocument();
    expect(screen.getByTestId('stat-def')).toBeInTheDocument();
  });

  it('shows effective stats with erosion debuff', () => {
    playerStoreState = { ...playerStoreState, erosionPercent: 55 };
    renderPage();
    // At 55% erosion (danger tier), multiplier = 0.9
    // hp = 100 + 10*10 = 200, effective = floor(200 * 0.9) = 180
    expect(screen.getByTestId('stat-hp')).toHaveTextContent('180');
    expect(screen.getByText(/侵蚀减益/)).toBeInTheDocument();
  });

  it('shows levelup button enabled when resources sufficient', () => {
    renderPage();
    const btn = screen.getByTestId('levelup-btn');
    expect(btn).not.toBeDisabled();
  });

  it('disables levelup button when resources insufficient', () => {
    playerStoreState = {
      ...playerStoreState,
      playerData: { ...samplePlayer, lingCoins: 0, yiGan: 0 },
    };
    renderPage();
    expect(screen.getByTestId('levelup-btn')).toBeDisabled();
  });

  it('calls levelUp on button click', async () => {
    mockLevelUp.mockResolvedValueOnce(undefined);
    mockFetchProfile.mockResolvedValueOnce(undefined);
    renderPage();
    fireEvent.click(screen.getByTestId('levelup-btn'));
    await waitFor(() => {
      expect(mockLevelUp).toHaveBeenCalledWith('c1');
    });
  });

  it('disables levelup when at max level for stage', () => {
    characterStoreState = {
      ...characterStoreState,
      characters: [{ ...sampleCharacter, level: 40 }],
    };
    renderPage();
    expect(screen.getByTestId('levelup-btn')).toBeDisabled();
  });

  it('enables breakthrough button when at max level', () => {
    characterStoreState = {
      ...characterStoreState,
      characters: [{ ...sampleCharacter, level: 40 }],
    };
    renderPage();
    expect(screen.getByTestId('breakthrough-btn')).not.toBeDisabled();
  });

  it('disables breakthrough button when not at max level', () => {
    renderPage();
    expect(screen.getByTestId('breakthrough-btn')).toBeDisabled();
  });

  it('calls breakthrough on button click', async () => {
    characterStoreState = {
      ...characterStoreState,
      characters: [{ ...sampleCharacter, level: 40 }],
    };
    mockBreakthrough.mockResolvedValueOnce(undefined);
    mockFetchProfile.mockResolvedValueOnce(undefined);
    renderPage();
    fireEvent.click(screen.getByTestId('breakthrough-btn'));
    await waitFor(() => {
      expect(mockBreakthrough).toHaveBeenCalledWith('c1');
    });
  });

  it('shows error when action fails', async () => {
    mockLevelUp.mockRejectedValueOnce(new Error('资源不足'));
    renderPage();
    fireEvent.click(screen.getByTestId('levelup-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('action-error')).toHaveTextContent('资源不足');
    });
  });

  it('shows not found when character id does not match', () => {
    renderPage('nonexistent');
    expect(screen.getByText('角色未找到')).toBeInTheDocument();
  });

  it('navigates back to list on back button click', () => {
    renderPage();
    fireEvent.click(screen.getByTestId('back-btn'));
    expect(mockNavigate).toHaveBeenCalledWith('/characters');
  });
});
