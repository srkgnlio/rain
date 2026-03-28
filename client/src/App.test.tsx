import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Navigate } from 'react-router-dom';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import ProtectedRoute from './components/ProtectedRoute';
import MainLayout from './layouts/MainLayout';

/* ── Mock all page components to avoid store/API dependencies ── */

vi.mock('./pages/LoginPage', () => ({
  default: () => <div data-testid="login-page">LoginPage</div>,
}));
vi.mock('./pages/MainPage', () => ({
  default: () => <div data-testid="main-page">MainPage</div>,
}));
vi.mock('./pages/StagePage', () => ({
  default: () => <div data-testid="stage-page">StagePage</div>,
}));
vi.mock('./pages/GachaPage', () => ({
  default: () => <div data-testid="gacha-page">GachaPage</div>,
}));
vi.mock('./pages/BasePage', () => ({
  default: () => <div data-testid="base-page">BasePage</div>,
}));
vi.mock('./pages/CharacterListPage', () => ({
  default: () => <div data-testid="character-list-page">CharacterListPage</div>,
}));
vi.mock('./pages/CharacterDetailPage', () => ({
  default: () => <div data-testid="character-detail-page">CharacterDetailPage</div>,
}));
vi.mock('./pages/InventoryPage', () => ({
  default: () => <div data-testid="inventory-page">InventoryPage</div>,
}));
vi.mock('./pages/CodexPage', () => ({
  default: () => <div data-testid="codex-page">CodexPage</div>,
}));
vi.mock('./pages/SettingsPage', () => ({
  default: () => <div data-testid="settings-page">SettingsPage</div>,
}));

/* ── Import mocked pages (they're already mocked above) ── */
import LoginPage from './pages/LoginPage';
import MainPage from './pages/MainPage';
import StagePage from './pages/StagePage';
import GachaPage from './pages/GachaPage';
import BasePage from './pages/BasePage';
import CharacterListPage from './pages/CharacterListPage';
import CharacterDetailPage from './pages/CharacterDetailPage';
import InventoryPage from './pages/InventoryPage';
import CodexPage from './pages/CodexPage';
import SettingsPage from './pages/SettingsPage';

function renderWithRouter(initialRoute: string) {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<MainLayout />}>
            <Route path="/" element={<MainPage />} />
            <Route path="/stage" element={<StagePage />} />
            <Route path="/gacha" element={<GachaPage />} />
            <Route path="/base" element={<BasePage />} />
            <Route path="/characters" element={<CharacterListPage />} />
            <Route path="/characters/:id" element={<CharacterDetailPage />} />
            <Route path="/inventory" element={<InventoryPage />} />
            <Route path="/codex" element={<CodexPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('Routing & Auth Guard', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('redirects unauthenticated user to /login', () => {
    renderWithRouter('/');
    expect(screen.getByTestId('login-page')).toBeInTheDocument();
  });

  it('shows main page when authenticated', () => {
    localStorage.setItem('token', 'test-token');
    renderWithRouter('/');
    expect(screen.getByTestId('main-page')).toBeInTheDocument();
  });

  it('redirects unauthenticated user from /stage to /login', () => {
    renderWithRouter('/stage');
    expect(screen.getByTestId('login-page')).toBeInTheDocument();
  });

  it('renders stage page when authenticated', () => {
    localStorage.setItem('token', 'test-token');
    renderWithRouter('/stage');
    expect(screen.getByTestId('stage-page')).toBeInTheDocument();
  });

  it('renders gacha page when authenticated', () => {
    localStorage.setItem('token', 'test-token');
    renderWithRouter('/gacha');
    expect(screen.getByTestId('gacha-page')).toBeInTheDocument();
  });

  it('renders base page when authenticated', () => {
    localStorage.setItem('token', 'test-token');
    renderWithRouter('/base');
    expect(screen.getByTestId('base-page')).toBeInTheDocument();
  });

  it('renders characters page when authenticated', () => {
    localStorage.setItem('token', 'test-token');
    renderWithRouter('/characters');
    expect(screen.getByTestId('character-list-page')).toBeInTheDocument();
  });

  it('renders character detail page when authenticated', () => {
    localStorage.setItem('token', 'test-token');
    renderWithRouter('/characters/abc');
    expect(screen.getByTestId('character-detail-page')).toBeInTheDocument();
  });

  it('renders inventory page when authenticated', () => {
    localStorage.setItem('token', 'test-token');
    renderWithRouter('/inventory');
    expect(screen.getByTestId('inventory-page')).toBeInTheDocument();
  });

  it('renders codex page when authenticated', () => {
    localStorage.setItem('token', 'test-token');
    renderWithRouter('/codex');
    expect(screen.getByTestId('codex-page')).toBeInTheDocument();
  });

  it('renders settings page when authenticated', () => {
    localStorage.setItem('token', 'test-token');
    renderWithRouter('/settings');
    expect(screen.getByTestId('settings-page')).toBeInTheDocument();
  });

  it('allows access to /login without auth', () => {
    renderWithRouter('/login');
    expect(screen.getByTestId('login-page')).toBeInTheDocument();
  });
});

describe('MainLayout', () => {
  beforeEach(() => {
    localStorage.setItem('token', 'test-token');
  });

  it('renders TopNav with correct buttons', () => {
    renderWithRouter('/');
    const topNav = screen.getByTestId('top-nav');
    expect(topNav).toBeInTheDocument();
    expect(topNav.textContent).toContain('角色');
    expect(topNav.textContent).toContain('背包');
    expect(topNav.textContent).toContain('图鉴');
    expect(topNav.textContent).toContain('设置');
  });

  it('renders BottomNav with correct buttons', () => {
    renderWithRouter('/');
    const bottomNav = screen.getByTestId('bottom-nav');
    expect(bottomNav).toBeInTheDocument();
    expect(bottomNav.textContent).toContain('推图');
    expect(bottomNav.textContent).toContain('招募');
    expect(bottomNav.textContent).toContain('基建');
  });
});
