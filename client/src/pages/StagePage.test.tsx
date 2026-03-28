import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StagePage from './StagePage';

/* ── Mocks ──────────────────────────────────────────────── */

const mockFetchProfile = vi.fn();
const mockUpdateAfterAction = vi.fn();

let playerStoreState = {
  playerData: null as any,
  erosionTier: 'safe' as string,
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

const mockChallengeStage = vi.fn();

vi.mock('../api/apiClient', () => ({
  api: {
    combat: { challengeStage: (...args: any[]) => mockChallengeStage(...args) },
  },
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <StagePage />
    </MemoryRouter>,
  );
}

const samplePlayer = {
  id: 'p1',
  erosion: 35,
  maxErosion: 100,
  lingCoins: 1000,
  yiGan: 50,
  currentChapter: 1,
  currentStage: 5,
  highestChapter: 1,
  lastClaimTs: Date.now(),
};

/* ── Tests ──────────────────────────────────────────────── */

describe('StagePage', () => {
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

  it('renders stage page with data-testid', () => {
    renderPage();
    expect(screen.getByTestId('stage-page')).toBeInTheDocument();
  });

  it('displays current chapter and stage info', () => {
    renderPage();
    expect(screen.getByText('雨幕初探')).toBeInTheDocument();
    expect(screen.getByText('第 5 关')).toBeInTheDocument();
  });

  it('displays estimated success rate', () => {
    renderPage();
    expect(screen.getByText('预估成功率')).toBeInTheDocument();
    // rate = min(95, max(0, 80 - (5-1)*0.5)) = 78
    expect(screen.getByText('78%')).toBeInTheDocument();
  });

  it('shows erosion bar with player data', () => {
    renderPage();
    expect(screen.getByText(/35\/100/)).toBeInTheDocument();
  });

  it('enables challenge button when erosion is safe', () => {
    renderPage();
    const btn = screen.getByTestId('challenge-btn');
    expect(btn).not.toBeDisabled();
    expect(btn).toHaveTextContent('发起挑战');
  });

  it('disables challenge button when erosion tier is entangled', () => {
    playerStoreState = { ...playerStoreState, erosionTier: 'entangled', erosionPercent: 75 };
    renderPage();
    const btn = screen.getByTestId('challenge-btn');
    expect(btn).toBeDisabled();
    expect(screen.getByTestId('erosion-warning')).toBeInTheDocument();
  });

  it('disables challenge button when erosion tier is soul_shatter', () => {
    playerStoreState = { ...playerStoreState, erosionTier: 'soul_shatter', erosionPercent: 95 };
    renderPage();
    const btn = screen.getByTestId('challenge-btn');
    expect(btn).toBeDisabled();
    expect(screen.getByTestId('erosion-warning')).toBeInTheDocument();
  });

  it('shows success result after challenge', async () => {
    mockChallengeStage.mockResolvedValueOnce({
      success: true,
      newStage: 6,
      erosionAdded: 1,
      rewards: { ling_coins: 50 },
    });
    mockFetchProfile.mockResolvedValueOnce(undefined);

    renderPage();
    fireEvent.click(screen.getByTestId('challenge-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('challenge-result')).toBeInTheDocument();
    });

    expect(screen.getByText('🎉 挑战成功！')).toBeInTheDocument();
    expect(screen.getByText('+1')).toBeInTheDocument();
    expect(screen.getByText('第 6 关')).toBeInTheDocument();
    expect(screen.getByText('灵币')).toBeInTheDocument();
    expect(screen.getByText('+50')).toBeInTheDocument();
  });

  it('shows failure result after challenge', async () => {
    mockChallengeStage.mockResolvedValueOnce({
      success: false,
      erosionAdded: 1,
    });
    mockFetchProfile.mockResolvedValueOnce(undefined);

    renderPage();
    fireEvent.click(screen.getByTestId('challenge-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('challenge-result')).toBeInTheDocument();
    });

    expect(screen.getByText('💀 挑战失败')).toBeInTheDocument();
  });

  it('shows new chapter unlock on boss clear', async () => {
    mockChallengeStage.mockResolvedValueOnce({
      success: true,
      newChapter: 2,
      newStage: 1,
      erosionAdded: 1,
      rewards: { ling_coins: 500 },
    });
    mockFetchProfile.mockResolvedValueOnce(undefined);

    renderPage();
    fireEvent.click(screen.getByTestId('challenge-btn'));

    await waitFor(() => {
      expect(screen.getByText('墓城深处')).toBeInTheDocument();
    });
  });

  it('shows error when challenge API fails', async () => {
    mockChallengeStage.mockRejectedValueOnce(new Error('侵蚀值过高'));

    renderPage();
    fireEvent.click(screen.getByTestId('challenge-btn'));

    await waitFor(() => {
      expect(screen.getByText('侵蚀值过高')).toBeInTheDocument();
    });
  });

  it('refreshes profile after successful challenge', async () => {
    mockChallengeStage.mockResolvedValueOnce({
      success: true,
      newStage: 6,
      erosionAdded: 1,
    });
    mockFetchProfile.mockResolvedValueOnce(undefined);

    renderPage();
    fireEvent.click(screen.getByTestId('challenge-btn'));

    await waitFor(() => {
      expect(mockFetchProfile).toHaveBeenCalled();
    });
  });

  it('shows loading spinner when loading with no data', () => {
    playerStoreState = { ...playerStoreState, loading: true, playerData: null };
    renderPage();
    expect(screen.queryByText('推图进度')).not.toBeInTheDocument();
  });

  it('shows error when loading fails with no data', () => {
    playerStoreState = { ...playerStoreState, error: '网络错误', playerData: null };
    renderPage();
    expect(screen.getByText(/加载失败：网络错误/)).toBeInTheDocument();
  });
});
