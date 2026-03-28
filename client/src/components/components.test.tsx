import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import ErosionBar from './ErosionBar';
import ResourceDisplay from './ResourceDisplay';
import CharacterCard from './CharacterCard';
import BuildingCard from './BuildingCard';
import ItemSlot from './ItemSlot';
import ConfirmDialog from './ConfirmDialog';
import LoadingSpinner from './LoadingSpinner';
import ErrorToast from './ErrorToast';

describe('ErosionBar', () => {
  it('renders current/max values and tier label', () => {
    render(<ErosionBar current={35} max={100} tier="safe" />);
    expect(screen.getByText('35/100 (安全)')).toBeInTheDocument();
  });

  it('shows danger tier label', () => {
    render(<ErosionBar current={55} max={100} tier="danger" />);
    expect(screen.getByText('55/100 (危险)')).toBeInTheDocument();
  });

  it('shows entangled tier label', () => {
    render(<ErosionBar current={75} max={100} tier="entangled" />);
    expect(screen.getByText('75/100 (缠身)')).toBeInTheDocument();
  });

  it('shows soul_shatter tier label', () => {
    render(<ErosionBar current={95} max={100} tier="soul_shatter" />);
    expect(screen.getByText('95/100 (魂殇)')).toBeInTheDocument();
  });

  it('maps safe tier to green color (#4caf50)', () => {
    const { container } = render(<ErosionBar current={10} max={100} tier="safe" />);
    // Structure: root > [textRow, trackDiv] — trackDiv > fillDiv
    const trackDiv = container.firstChild!.childNodes[1] as HTMLElement;
    const fillDiv = trackDiv.firstChild as HTMLElement;
    expect(fillDiv.style.backgroundColor).toBe('rgb(76, 175, 80)');
  });

  it('maps danger tier to yellow color (#ffeb3b)', () => {
    const { container } = render(<ErosionBar current={55} max={100} tier="danger" />);
    const trackDiv = container.firstChild!.childNodes[1] as HTMLElement;
    const fillDiv = trackDiv.firstChild as HTMLElement;
    expect(fillDiv.style.backgroundColor).toBe('rgb(255, 235, 59)');
  });

  it('maps entangled tier to orange color (#ff9800)', () => {
    const { container } = render(<ErosionBar current={75} max={100} tier="entangled" />);
    const trackDiv = container.firstChild!.childNodes[1] as HTMLElement;
    const fillDiv = trackDiv.firstChild as HTMLElement;
    expect(fillDiv.style.backgroundColor).toBe('rgb(255, 152, 0)');
  });

  it('maps soul_shatter tier to red color (#f44336)', () => {
    const { container } = render(<ErosionBar current={95} max={100} tier="soul_shatter" />);
    const trackDiv = container.firstChild!.childNodes[1] as HTMLElement;
    const fillDiv = trackDiv.firstChild as HTMLElement;
    expect(fillDiv.style.backgroundColor).toBe('rgb(244, 67, 54)');
  });
});

describe('ResourceDisplay', () => {
  it('renders name and value', () => {
    render(<ResourceDisplay name="灵币" value={1234} />);
    expect(screen.getByText('灵币:')).toBeInTheDocument();
    expect(screen.getByText('1,234')).toBeInTheDocument();
  });

  it('renders rate when provided', () => {
    render(<ResourceDisplay name="灵币" value={100} ratePerSecond={10} />);
    expect(screen.getByText('(+10/秒)')).toBeInTheDocument();
  });

  it('renders icon when provided', () => {
    render(<ResourceDisplay name="灵币" value={0} icon="💰" />);
    expect(screen.getByText('💰')).toBeInTheDocument();
  });
});

describe('CharacterCard', () => {
  it('renders name and level', () => {
    render(<CharacterCard name="测试角色" level={10} rarity="SSR" />);
    expect(screen.getByText('测试角色')).toBeInTheDocument();
    expect(screen.getByText('Lv.10')).toBeInTheDocument();
    expect(screen.getByText('SSR')).toBeInTheDocument();
  });

  it('calls onClick when clicked', () => {
    const onClick = vi.fn();
    render(<CharacterCard name="角色" level={1} rarity="R" onClick={onClick} />);
    fireEvent.click(screen.getByText('角色'));
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe('BuildingCard', () => {
  it('renders building info', () => {
    render(<BuildingCard name="主控室" level={3} effect="侵蚀回复+3/分" />);
    expect(screen.getByText('主控室')).toBeInTheDocument();
    expect(screen.getByText('等级: 3')).toBeInTheDocument();
    expect(screen.getByText('侵蚀回复+3/分')).toBeInTheDocument();
  });

  it('disables upgrade button when disabled', () => {
    render(<BuildingCard name="仓库" level={1} effect="缓冲8h" disabled />);
    expect(screen.getByText('升级')).toBeDisabled();
  });

  it('calls onUpgrade when clicked', () => {
    const onUpgrade = vi.fn();
    render(<BuildingCard name="仓库" level={1} effect="缓冲8h" onUpgrade={onUpgrade} />);
    fireEvent.click(screen.getByText('升级'));
    expect(onUpgrade).toHaveBeenCalledOnce();
  });
});

describe('ItemSlot', () => {
  it('renders item name', () => {
    render(<ItemSlot name="灵石" quantity={1} />);
    expect(screen.getByText('灵石')).toBeInTheDocument();
  });

  it('shows quantity badge when > 1', () => {
    render(<ItemSlot name="灵石" quantity={5} />);
    expect(screen.getByText('×5')).toBeInTheDocument();
  });

  it('hides quantity badge when quantity is 1', () => {
    render(<ItemSlot name="灵石" quantity={1} />);
    expect(screen.queryByText('×1')).not.toBeInTheDocument();
  });
});

describe('ConfirmDialog', () => {
  it('renders message and buttons', () => {
    render(<ConfirmDialog message="确定升级？" onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText('确定升级？')).toBeInTheDocument();
    expect(screen.getByText('确认')).toBeInTheDocument();
    expect(screen.getByText('取消')).toBeInTheDocument();
  });

  it('calls onConfirm when confirm clicked', () => {
    const onConfirm = vi.fn();
    render(<ConfirmDialog message="确定？" onConfirm={onConfirm} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByText('确认'));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('calls onCancel when cancel clicked', () => {
    const onCancel = vi.fn();
    render(<ConfirmDialog message="确定？" onConfirm={vi.fn()} onCancel={onCancel} />);
    fireEvent.click(screen.getByText('取消'));
    expect(onCancel).toHaveBeenCalledOnce();
  });
});

describe('LoadingSpinner', () => {
  it('renders without crashing', () => {
    const { container } = render(<LoadingSpinner />);
    expect(container.firstChild).toBeTruthy();
  });
});

describe('ErrorToast', () => {
  it('renders error message', () => {
    render(<ErrorToast message="出错了" />);
    expect(screen.getByText('出错了')).toBeInTheDocument();
  });

  it('auto-dismisses after duration', () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<ErrorToast message="错误" duration={1000} onDismiss={onDismiss} />);
    expect(screen.getByText('错误')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.queryByText('错误')).not.toBeInTheDocument();
    expect(onDismiss).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});
