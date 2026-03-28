import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import GachaPage from './GachaPage';

/* ── Mocks ──────────────────────────────────────────────── */

const mockFetchProfile = vi.fn();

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

const mockPull = vi.fn();
const mockGetPools = vi.fn();

vi.mock('../api/apiClient', () => ({
  api: {
    gacha: {
      pull: (...args: any[]) => mockPull(...args),
      getPools: (...args: any[]) => mockGetPools(...args),
    },
  },
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <GachaPage />
    </MemoryRouter>,
  );
}

const samplePlayer = {
  id: 'p1',
  erosion: 20,
  maxErosion: 100,
  lingCoins: 5000,
  yiGan: 100,
  currentChapter: 1,
  currentStage: 3,
  highestChapter: 1,
  lastClaimTs: Date.now(),
};

const samplePools = [
  { poolId: 'standard', name: '标准卡池', type: 'permanent', costItem: 'item_normal_gacha_ticket', costAmount: 1 },
  { poolId: 'newbie', name: '新手卡池', type: 'limited_pulls', costItem: 'item_normal_gacha_ticket', costAmount: 1 },
];

/* ── Tests ──────────────────────────────────────────────── */

describe('GachaPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    playerStoreState = {
      playerData: samplePlayer,
      erosionTier: 'safe',
      erosionPercent: 20,
      loading: false,
      error: null,
      fetchProfile: mockFetchProfile,
      updateAfterAction: vi.fn(),
    };
    mockGetPools.mockResolvedValue(samplePools);
  });

  it('renders with data-testid="gacha-page"', async () => {
    renderPage();
    expect(screen.getByTestId('gacha-page')).toBeInTheDocument();
  });

  it('displays pool selection tabs', async () => {
    renderPage();
    expect(screen.getByTestId('pool-tab-standard')).toBeInTheDocument();
    expect(screen.getByTestId('pool-tab-newbie')).toBeInTheDocument();
  });

  it('loads and displays pool info', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByText('标准卡池')).toBeInTheDocument();
    });
    expect(screen.getByText(/普通招募券/)).toBeInTheDocument();
  });

  it('switches pool tab and shows newbie pool info', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByText('标准卡池')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('pool-tab-newbie'));

    await waitFor(() => {
      expect(screen.getByTestId('newbie-pool-info')).toBeInTheDocument();
    });
    expect(screen.getByText('20抽保底SSR+')).toBeInTheDocument();
  });

  it('shows pull button', () => {
    renderPage();
    const btn = screen.getByTestId('pull-btn');
    expect(btn).toBeInTheDocument();
    expect(btn).toHaveTextContent('单抽');
    expect(btn).not.toBeDisabled();
  });

  it('calls api.gacha.pull with selected pool on click', async () => {
    mockPull.mockResolvedValueOnce({
      characterId: 'char_1001',
      rarity: 'SR',
      isNew: true,
    });
    mockFetchProfile.mockResolvedValueOnce(undefined);

    renderPage();
    fireEvent.click(screen.getByTestId('pull-btn'));

    await waitFor(() => {
      expect(mockPull).toHaveBeenCalledWith('standard');
    });
  });

  it('displays pull result with new character badge', async () => {
    mockPull.mockResolvedValueOnce({
      characterId: 'char_1001',
      rarity: 'SSR',
      isNew: true,
    });
    mockFetchProfile.mockResolvedValueOnce(undefined);

    renderPage();
    fireEvent.click(screen.getByTestId('pull-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('pull-result')).toBeInTheDocument();
    });
    expect(screen.getByText('char_1001')).toBeInTheDocument();
    expect(screen.getByText('SSR')).toBeInTheDocument();
    expect(screen.getByTestId('new-badge')).toHaveTextContent('新角色');
  });

  it('displays token awarded for duplicate character', async () => {
    mockPull.mockResolvedValueOnce({
      characterId: 'char_1002',
      rarity: 'R',
      isNew: false,
      tokenAwarded: 'token_R',
    });
    mockFetchProfile.mockResolvedValueOnce(undefined);

    renderPage();
    fireEvent.click(screen.getByTestId('pull-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('pull-result')).toBeInTheDocument();
    });
    expect(screen.getByTestId('token-awarded')).toHaveTextContent('token_R');
    expect(screen.queryByTestId('new-badge')).not.toBeInTheDocument();
  });

  it('refreshes player profile after pull', async () => {
    mockPull.mockResolvedValueOnce({
      characterId: 'char_1001',
      rarity: 'SR',
      isNew: true,
    });
    mockFetchProfile.mockResolvedValueOnce(undefined);

    renderPage();
    fireEvent.click(screen.getByTestId('pull-btn'));

    await waitFor(() => {
      expect(mockFetchProfile).toHaveBeenCalled();
    });
  });

  it('shows error when pull fails', async () => {
    mockPull.mockRejectedValueOnce(new Error('货币不足'));

    renderPage();
    fireEvent.click(screen.getByTestId('pull-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('pull-error')).toHaveTextContent('货币不足');
    });
  });

  it('pulls from newbie pool when selected', async () => {
    mockPull.mockResolvedValueOnce({
      characterId: 'char_1001',
      rarity: 'UR',
      isNew: true,
    });
    mockFetchProfile.mockResolvedValueOnce(undefined);

    renderPage();
    fireEvent.click(screen.getByTestId('pool-tab-newbie'));
    fireEvent.click(screen.getByTestId('pull-btn'));

    await waitFor(() => {
      expect(mockPull).toHaveBeenCalledWith('newbie');
    });
  });

  it('clears previous result when switching pools', async () => {
    mockPull.mockResolvedValueOnce({
      characterId: 'char_1001',
      rarity: 'SR',
      isNew: true,
    });
    mockFetchProfile.mockResolvedValueOnce(undefined);

    renderPage();
    fireEvent.click(screen.getByTestId('pull-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('pull-result')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('pool-tab-newbie'));
    expect(screen.queryByTestId('pull-result')).not.toBeInTheDocument();
  });
});
