import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SettingsPage from './SettingsPage';

/* ── Mocks ──────────────────────────────────────────────── */

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

const mockLogout = vi.fn();

let authStoreState: any = {
  logout: mockLogout,
};

vi.mock('../stores/authStore', () => ({
  useAuthStore: (selector?: (s: any) => any) =>
    selector ? selector(authStoreState) : authStoreState,
}));

let playerStoreState: any = {
  playerData: { id: 'player-abc-123' },
};

vi.mock('../stores/playerStore', () => ({
  usePlayerStore: (selector?: (s: any) => any) =>
    selector ? selector(playerStoreState) : playerStoreState,
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <SettingsPage />
    </MemoryRouter>,
  );
}

/* ── Tests ──────────────────────────────────────────────── */

describe('SettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authStoreState = { logout: mockLogout };
    playerStoreState = { playerData: { id: 'player-abc-123' } };
  });

  it('renders with data-testid="settings-page"', () => {
    renderPage();
    expect(screen.getByTestId('settings-page')).toBeInTheDocument();
  });

  it('displays player ID', () => {
    renderPage();
    expect(screen.getByTestId('player-id')).toHaveTextContent('player-abc-123');
  });

  it('shows dash when no player data', () => {
    playerStoreState = { playerData: null };
    renderPage();
    expect(screen.getByTestId('player-id')).toHaveTextContent('—');
  });

  it('calls logout and navigates to /login on logout click', () => {
    renderPage();
    fireEvent.click(screen.getByTestId('logout-btn'));
    expect(mockLogout).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/login');
  });
});
