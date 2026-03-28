import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MainPage from './MainPage';

/* ── Mocks ──────────────────────────────────────────────── */

const mockFetchProfile = vi.fn();
const mockUpdateAfterAction = vi.fn();

let playerStoreState = {
  playerData: null as any,
  erosionTier: 'safe' as const,
  erosionPercent: 0,
  loading: false,
  error: null as string | null,
  fetchProfile: mockFetchProfile,
  updateAfterAction: mockUpdateAfterAction,
};

vi.mock('../stores/playerStore', () => ({
  usePlayerStore: Object.assign(
    (selector?: (s: any) => any) => (selector ? selector(playerStoreState) : playerStoreState),
    { getState: () => playerStoreState },
  ),
}));

const mockClaimRewards = vi.fn();
const mockStartTimer = vi.fn();
const mockStopTimer = vi.fn();

const idleStoreState = {
  idleRewards: null,
  estimatedRewards: { lingCoins: 10, yiGan: 5 },
  claimRewards: mockClaimRewards,
  startEstimationTimer: mockStartTimer,
  stopEstimationTimer: mockStopTimer,
};

vi.mock('../stores/idleStore', () => ({
  useIdleStore: (selector?: (s: any) => any) => (selector ? selector(idleStoreState) : idleStoreState),
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <MainPage />
    </MemoryRouter>,
  );
}

const samplePlayer = {
  id: 'p1',
  erosion: 35,
  maxErosion: 100,
  lingCoins: 1234,
  yiGan: 56,
  currentChapter: 1,
  currentStage: 5,
  highestChapter: 1,
  lastClaimTs: Date.now(),
};

/* ── Tests ──────────────────────────────────────────────── */

describe('MainPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    playerStoreState = {
      playerData: samplePlayer,
      erosionTier: 'safe',
      erosionPercent: 35,
      loading: false,
      error: null,
      fetchProfile: mockFetchProfile,
      updateAfterAction: mockUpdateAfterAction,
    };
  });

  it('calls fetchProfile on mount', () => {
    renderPage();
    expect(mockFetchProfile).toHaveBeenCalled();
  });

  it('starts and stops estimation timer on mount/unmount', () => {
    const { unmount } = renderPage();
    expect(mockStartTimer).toHaveBeenCalled();
    unmount();
    expect(mockStopTimer).toHaveBeenCalled();
  });

  it('renders erosion panel with player data', () => {
    renderPage();
    expect(screen.getByTestId('erosion-panel')).toBeInTheDocument();
    expect(screen.getByText(/35\/100/)).toBeInTheDocument();
  });

  it('renders idle panel with resource displays', () => {
    renderPage();
    expect(screen.getByTestId('idle-panel')).toBeInTheDocument();
    // lingCoins = 1234 + 10 estimated = 1244
    expect(screen.getByText('1,244')).toBeInTheDocument();
    // yiGan = 56 + 5 estimated = 61
    expect(screen.getByText('61')).toBeInTheDocument();
  });

  it('renders claim button', () => {
    renderPage();
    expect(screen.getByTestId('claim-btn')).toBeInTheDocument();
    expect(screen.getByText('领取挂机收益')).toBeInTheDocument();
  });

  it('calls claimRewards when claim button is clicked', async () => {
    mockClaimRewards.mockResolvedValueOnce({ lingCoins: 100, yiGan: 10, elapsedSeconds: 60, cappedAtBuffer: false });
    mockFetchProfile.mockResolvedValueOnce(undefined);
    renderPage();
    fireEvent.click(screen.getByTestId('claim-btn'));
    await waitFor(() => {
      expect(mockClaimRewards).toHaveBeenCalled();
    });
  });

  it('shows loading spinner when loading', () => {
    playerStoreState = { ...playerStoreState, loading: true, playerData: null };
    renderPage();
    // LoadingSpinner renders a spinning div
    expect(screen.queryByTestId('erosion-panel')).not.toBeInTheDocument();
  });

  it('shows error message when error occurs', () => {
    playerStoreState = { ...playerStoreState, error: '网络错误', playerData: null };
    renderPage();
    expect(screen.getByText(/加载失败：网络错误/)).toBeInTheDocument();
  });
});
