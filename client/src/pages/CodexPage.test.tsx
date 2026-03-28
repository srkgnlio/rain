import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CodexPage from './CodexPage';

/* ── Mocks ──────────────────────────────────────────────── */

const mockGetProgress = vi.fn();

vi.mock('../api/apiClient', () => ({
  api: {
    codex: {
      getProgress: (...args: any[]) => mockGetProgress(...args),
    },
  },
}));

vi.mock('../components/LoadingSpinner', () => ({
  default: () => <div data-testid="loading-spinner">Loading...</div>,
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <CodexPage />
    </MemoryRouter>,
  );
}

const sampleData = {
  characters: {
    unlocked: 3,
    total: 10,
    entries: [
      { entryType: 'character' as const, entryId: 'char_1', unlockedAt: 1000 },
      { entryType: 'character' as const, entryId: 'char_2', unlockedAt: 2000 },
      { entryType: 'character' as const, entryId: 'char_3', unlockedAt: 3000 },
      { entryType: 'character' as const, entryId: 'char_4' },
    ],
  },
  anomalies: {
    unlocked: 1,
    total: 5,
    entries: [
      { entryType: 'anomaly' as const, entryId: 'anom_1', unlockedAt: 1000 },
      { entryType: 'anomaly' as const, entryId: 'anom_2' },
    ],
  },
};

/* ── Tests ──────────────────────────────────────────────── */

describe('CodexPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetProgress.mockResolvedValue(sampleData);
  });

  it('renders with data-testid="codex-page"', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByTestId('codex-page')).toBeInTheDocument();
    });
  });

  it('displays both tabs', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByText('角色图鉴')).toBeInTheDocument();
      expect(screen.getByText('诡异图鉴')).toBeInTheDocument();
    });
  });

  it('shows character progress by default', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByTestId('codex-progress')).toHaveTextContent('3/10');
    });
  });

  it('shows unlocked entries with their ID', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByTestId('entry-char_1')).toHaveTextContent('char_1');
    });
  });

  it('shows "?" for locked entries', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByTestId('entry-char_4')).toHaveTextContent('?');
    });
  });

  it('switches to anomaly tab', async () => {
    renderPage();
    await waitFor(() => screen.getByText('诡异图鉴'));

    fireEvent.click(screen.getByText('诡异图鉴'));
    expect(screen.getByTestId('codex-progress')).toHaveTextContent('1/5');
  });

  it('shows error when API fails', async () => {
    mockGetProgress.mockRejectedValueOnce(new Error('网络错误'));
    renderPage();
    await waitFor(() => {
      expect(screen.getByTestId('codex-error')).toHaveTextContent('网络错误');
    });
  });
});
