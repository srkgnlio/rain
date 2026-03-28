import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BasePage from './BasePage';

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

const mockUpgrade = vi.fn();

vi.mock('../api/apiClient', () => ({
  api: {
    building: {
      upgrade: (...args: any[]) => mockUpgrade(...args),
    },
  },
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <BasePage />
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

/* ── Tests ──────────────────────────────────────────────── */

describe('BasePage', () => {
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
  });

  it('renders with data-testid="base-page"', () => {
    renderPage();
    expect(screen.getByTestId('base-page')).toBeInTheDocument();
  });

  it('displays all 5 building cards', () => {
    renderPage();
    expect(screen.getByText('主控室')).toBeInTheDocument();
    expect(screen.getByText('仓库')).toBeInTheDocument();
    expect(screen.getByText('训练室')).toBeInTheDocument();
    expect(screen.getByText('炼金台')).toBeInTheDocument();
    expect(screen.getByText('研究室')).toBeInTheDocument();
  });

  it('shows level, effect, and upgrade cost for each building', () => {
    renderPage();
    // All buildings start at level 1
    const levelTexts = screen.getAllByText('等级: 1');
    expect(levelTexts.length).toBe(5);

    // Check effect descriptions
    expect(screen.getByText('侵蚀回复 1.0/分钟')).toBeInTheDocument();
    expect(screen.getByText('挂机缓冲 8小时')).toBeInTheDocument();
    expect(screen.getByText('挂机经验 10/小时')).toBeInTheDocument();
    expect(screen.getByText('基础配方')).toBeInTheDocument();
    expect(screen.getByText('强化上限 Lv.5')).toBeInTheDocument();
  });

  it('shows upgrade cost in 灵币', () => {
    renderPage();
    const costTexts = screen.getAllByText(/灵币/);
    expect(costTexts.length).toBeGreaterThan(0);
  });

  it('calls api.building.upgrade on upgrade click', async () => {
    mockUpgrade.mockResolvedValueOnce({ success: true });
    mockFetchProfile.mockResolvedValueOnce(undefined);

    renderPage();
    // Click the first upgrade button (主控室)
    const buttons = screen.getAllByText('升级');
    fireEvent.click(buttons[0]);

    await waitFor(() => {
      expect(mockUpgrade).toHaveBeenCalledWith('control_room');
    });
  });

  it('refreshes profile after successful upgrade', async () => {
    mockUpgrade.mockResolvedValueOnce({ success: true });
    mockFetchProfile.mockResolvedValueOnce(undefined);

    renderPage();
    const buttons = screen.getAllByText('升级');
    fireEvent.click(buttons[0]);

    await waitFor(() => {
      expect(mockFetchProfile).toHaveBeenCalled();
    });
  });

  it('disables upgrade button when resources are insufficient', () => {
    playerStoreState = {
      ...playerStoreState,
      playerData: { ...samplePlayer, lingCoins: 0 },
    };

    renderPage();
    const buttons = screen.getAllByText('升级');
    buttons.forEach((btn) => {
      expect(btn).toBeDisabled();
    });
  });

  it('shows error when upgrade fails', async () => {
    mockUpgrade.mockRejectedValueOnce(new Error('资源不足'));

    renderPage();
    const buttons = screen.getAllByText('升级');
    fireEvent.click(buttons[0]);

    await waitFor(() => {
      expect(screen.getByTestId('base-error')).toHaveTextContent('资源不足');
    });
  });

  it('shows loading spinner when loading with no data', () => {
    playerStoreState = {
      ...playerStoreState,
      playerData: null,
      loading: true,
    };

    renderPage();
    expect(screen.queryByTestId('base-page')).not.toBeInTheDocument();
  });
});
