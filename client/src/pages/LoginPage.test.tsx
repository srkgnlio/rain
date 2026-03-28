import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LoginPage from './LoginPage';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

const mockLogin = vi.fn();
const mockRegister = vi.fn();
vi.mock('../stores/authStore', () => ({
  useAuthStore: () => ({ login: mockLogin, register: mockRegister }),
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  );
}

function getForm() {
  return screen.getByPlaceholderText('3-20 个字符').closest('form')!;
}

function getSubmitButton() {
  return getForm().querySelector('button[type="submit"]') as HTMLButtonElement;
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders login mode by default', () => {
    renderPage();
    expect(screen.getByText('雨中墓城')).toBeInTheDocument();
    expect(getSubmitButton().textContent).toBe('登录');
  });

  it('toggles between login and register modes', () => {
    renderPage();
    expect(getSubmitButton().textContent).toBe('登录');
    // click the register tab (type="button")
    const tabs = screen.getAllByRole('button').filter((b) => b.getAttribute('type') === 'button');
    const registerTab = tabs.find((b) => b.textContent === '注册')!;
    fireEvent.click(registerTab);
    expect(getSubmitButton().textContent).toBe('注册');
  });

  it('shows error when username is too short', async () => {
    renderPage();
    fireEvent.change(screen.getByPlaceholderText('3-20 个字符'), { target: { value: 'ab' } });
    fireEvent.change(screen.getByPlaceholderText('至少 6 个字符'), { target: { value: '123456' } });
    fireEvent.submit(getForm());
    await waitFor(() => {
      expect(screen.getByText('用户名需要 3-20 个字符')).toBeInTheDocument();
    });
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('shows error when password is too short', async () => {
    renderPage();
    fireEvent.change(screen.getByPlaceholderText('3-20 个字符'), { target: { value: 'testuser' } });
    fireEvent.change(screen.getByPlaceholderText('至少 6 个字符'), { target: { value: '12345' } });
    fireEvent.submit(getForm());
    await waitFor(() => {
      expect(screen.getByText('密码至少需要 6 个字符')).toBeInTheDocument();
    });
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('calls login and navigates on success', async () => {
    mockLogin.mockResolvedValueOnce(undefined);
    renderPage();
    fireEvent.change(screen.getByPlaceholderText('3-20 个字符'), { target: { value: 'testuser' } });
    fireEvent.change(screen.getByPlaceholderText('至少 6 个字符'), { target: { value: '123456' } });
    fireEvent.submit(getForm());
    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('testuser', '123456');
      expect(mockNavigate).toHaveBeenCalledWith('/');
    });
  });

  it('calls register and navigates on success', async () => {
    mockRegister.mockResolvedValueOnce(undefined);
    renderPage();
    // switch to register mode
    const tabs = screen.getAllByRole('button').filter((b) => b.getAttribute('type') === 'button');
    fireEvent.click(tabs.find((b) => b.textContent === '注册')!);
    fireEvent.change(screen.getByPlaceholderText('3-20 个字符'), { target: { value: 'newuser' } });
    fireEvent.change(screen.getByPlaceholderText('至少 6 个字符'), { target: { value: 'password' } });
    fireEvent.submit(getForm());
    await waitFor(() => {
      expect(mockRegister).toHaveBeenCalledWith('newuser', 'password');
      expect(mockNavigate).toHaveBeenCalledWith('/');
    });
  });

  it('shows error when username is too long', async () => {
    renderPage();
    fireEvent.change(screen.getByPlaceholderText('3-20 个字符'), { target: { value: 'a'.repeat(21) } });
    fireEvent.change(screen.getByPlaceholderText('至少 6 个字符'), { target: { value: '123456' } });
    fireEvent.submit(getForm());
    await waitFor(() => {
      expect(screen.getByText('用户名需要 3-20 个字符')).toBeInTheDocument();
    });
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('shows error toast on login failure', async () => {
    mockLogin.mockRejectedValueOnce(new Error('认证失败'));
    renderPage();
    fireEvent.change(screen.getByPlaceholderText('3-20 个字符'), { target: { value: 'testuser' } });
    fireEvent.change(screen.getByPlaceholderText('至少 6 个字符'), { target: { value: '123456' } });
    fireEvent.submit(getForm());
    await waitFor(() => {
      expect(screen.getByText('认证失败')).toBeInTheDocument();
    });
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
