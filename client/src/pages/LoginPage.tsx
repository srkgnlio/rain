import { useState, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import RainEffect from '../components/RainEffect';

export default function LoginPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { login, register } = useAuthStore();

  function validate(): string | null {
    if (username.length < 3 || username.length > 20) return '用户名需要 3-20 个字符';
    if (password.length < 6) return '密码至少需要 6 个字符';
    return null;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const v = validate();
    if (v) { setError(v); return; }
    setLoading(true);
    try {
      if (mode === 'login') await login(username, password);
      else await register(username, password);
      navigate('/');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '操作失败');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div data-testid="login-page" style={styles.page}>
      <RainEffect count={120} />

      {/* Dark city silhouette gradient at bottom */}
      <div style={styles.cityGradient} />

      <div style={styles.card}>
        <h1 className="glow-text" style={styles.title}>雨中墓城</h1>
        <p style={styles.subtitle}>灵异调查员档案系统</p>

        <div style={styles.tabs}>
          <button type="button" style={mode === 'login' ? styles.tabActive : styles.tab}
            onClick={() => { setMode('login'); setError(''); }}>登录</button>
          <button type="button" style={mode === 'register' ? styles.tabActive : styles.tab}
            onClick={() => { setMode('register'); setError(''); }}>注册</button>
        </div>

        {error && <div style={styles.error}>{error}</div>}

        <form onSubmit={handleSubmit} style={styles.form}>
          <label style={styles.label}>
            用户名
            <input type="text" value={username} onChange={e => setUsername(e.target.value)}
              placeholder="3-20 个字符" style={styles.input} autoComplete="username" />
          </label>
          <label style={styles.label}>
            密码
            <input type="password" value={password} onChange={e => setPassword(e.target.value)}
              placeholder="至少 6 个字符" style={styles.input}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          </label>
          <button type="submit" disabled={loading} className="btn btn-primary" style={styles.submit}>
            {loading ? '处理中...' : mode === 'login' ? '登录' : '注册'}
          </button>
        </form>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '100vh',
    background: 'linear-gradient(180deg, #05050d 0%, #0c0c1a 40%, #111128 100%)',
    overflow: 'hidden',
  },
  cityGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '30%',
    background: 'linear-gradient(to top, rgba(5,5,13,0.95), transparent)',
    zIndex: 1,
  },
  card: {
    position: 'relative',
    zIndex: 10,
    width: '100%',
    maxWidth: 380,
    background: 'rgba(16, 16, 32, 0.88)',
    border: '1px solid rgba(88, 166, 255, 0.15)',
    borderRadius: 14,
    padding: 36,
    backdropFilter: 'blur(12px)',
    boxShadow: '0 8px 40px rgba(0,0,0,0.6), 0 0 60px rgba(88,166,255,0.05)',
  },
  title: {
    textAlign: 'center' as const,
    color: '#c9d1d9',
    fontSize: 32,
    fontWeight: 700,
    letterSpacing: 4,
  },
  subtitle: {
    textAlign: 'center' as const,
    color: '#5a6070',
    fontSize: 13,
    marginTop: 6,
    marginBottom: 28,
    letterSpacing: 2,
  },
  tabs: {
    display: 'flex',
    marginBottom: 20,
    borderBottom: '1px solid rgba(80,80,120,0.3)',
  },
  tab: {
    flex: 1,
    padding: '10px 0',
    background: 'none',
    border: 'none',
    borderBottom: '2px solid transparent',
    color: '#5a6070',
    fontSize: 15,
    cursor: 'pointer',
    transition: 'color 0.2s',
  },
  tabActive: {
    flex: 1,
    padding: '10px 0',
    background: 'none',
    border: 'none',
    borderBottom: '2px solid #58a6ff',
    color: '#58a6ff',
    fontSize: 15,
    cursor: 'pointer',
    fontWeight: 600,
  },
  error: {
    background: 'rgba(244,67,54,0.12)',
    border: '1px solid rgba(244,67,54,0.3)',
    borderRadius: 6,
    padding: '8px 12px',
    color: '#ef5350',
    fontSize: 13,
    marginBottom: 12,
    textAlign: 'center' as const,
  },
  form: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 16,
  },
  label: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 6,
    color: '#8b949e',
    fontSize: 13,
  },
  input: {
    padding: '10px 12px',
    borderRadius: 6,
    border: '1px solid rgba(80,80,120,0.3)',
    background: 'rgba(10,10,20,0.6)',
    color: '#d0d0d8',
    fontSize: 14,
    outline: 'none',
    transition: 'border-color 0.2s',
  },
  submit: {
    marginTop: 8,
    padding: '12px 0',
    fontSize: 15,
    width: '100%',
  },
};
