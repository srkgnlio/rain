import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CharacterListPage from './CharacterListPage';

/* ── Mocks ──────────────────────────────────────────────── */

const mockFetchCharacters = vi.fn();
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
  levelUp: vi.fn(),
  breakthrough: vi.fn(),
};

vi.mock('../stores/characterStore', () => ({
  useCharacterStore: Object.assign(
    (selector?: (s: any) => any) => (selector ? selector(characterStoreState) : characterStoreState),
    { getState: () => characterStoreState },
  ),
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <CharacterListPage />
    </MemoryRouter>,
  );
}

const sampleCharacters = [
  { id: 'c1', playerId: 'p1', characterTemplateId: 'char_sr_001', level: 10, breakthroughStage: 'fanqu', isFirstBreakthrough: false },
  { id: 'c2', playerId: 'p1', characterTemplateId: 'char_ssr_001', level: 5, breakthroughStage: 'fanqu', isFirstBreakthrough: false },
  { id: 'c3', playerId: 'p1', characterTemplateId: 'char_r_001', level: 20, breakthroughStage: 'tongan', isFirstBreakthrough: true },
];

/* ── Tests ──────────────────────────────────────────────── */

describe('CharacterListPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    characterStoreState = {
      characters: sampleCharacters,
      loading: false,
      error: null,
      fetchCharacters: mockFetchCharacters,
      levelUp: vi.fn(),
      breakthrough: vi.fn(),
    };
  });

  it('renders with data-testid="character-list-page"', () => {
    renderPage();
    expect(screen.getByTestId('character-list-page')).toBeInTheDocument();
  });

  it('calls fetchCharacters on mount', () => {
    renderPage();
    expect(mockFetchCharacters).toHaveBeenCalled();
  });

  it('displays character cards', () => {
    renderPage();
    expect(screen.getByText('char_sr_001')).toBeInTheDocument();
    expect(screen.getByText('char_ssr_001')).toBeInTheDocument();
    expect(screen.getByText('char_r_001')).toBeInTheDocument();
  });

  it('sorts characters by rarity then level', () => {
    renderPage();
    const cards = screen.getAllByText(/^char_/);
    // SSR first, then SR, then R
    expect(cards[0]).toHaveTextContent('char_ssr_001');
    expect(cards[1]).toHaveTextContent('char_sr_001');
    expect(cards[2]).toHaveTextContent('char_r_001');
  });

  it('navigates to detail page on card click', () => {
    renderPage();
    fireEvent.click(screen.getByText('char_ssr_001'));
    expect(mockNavigate).toHaveBeenCalledWith('/characters/c2');
  });

  it('shows empty message when no characters', () => {
    characterStoreState = { ...characterStoreState, characters: [] };
    renderPage();
    expect(screen.getByText('暂无角色')).toBeInTheDocument();
  });

  it('shows error message when error exists', () => {
    characterStoreState = { ...characterStoreState, error: '加载失败' };
    renderPage();
    expect(screen.getByTestId('character-list-error')).toHaveTextContent('加载失败');
  });

  it('shows loading spinner when loading with no characters', () => {
    characterStoreState = { ...characterStoreState, characters: [], loading: true };
    renderPage();
    expect(screen.queryByTestId('character-list-page')).not.toBeInTheDocument();
  });
});
