import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import InventoryPage from './InventoryPage';

/* ── Mocks ──────────────────────────────────────────────── */

const mockFetchItems = vi.fn();
const mockGetItemsByCategory = vi.fn();

let inventoryState: any = {
  items: [],
  loading: false,
  error: null,
  fetchItems: mockFetchItems,
  getItemsByCategory: mockGetItemsByCategory,
};

vi.mock('../stores/inventoryStore', () => ({
  useInventoryStore: (selector?: (s: any) => any) =>
    selector ? selector(inventoryState) : inventoryState,
}));

vi.mock('../components/LoadingSpinner', () => ({
  default: () => <div data-testid="loading-spinner">Loading...</div>,
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <InventoryPage />
    </MemoryRouter>,
  );
}

const sampleItems = [
  { itemTemplateId: 'precious_gem', quantity: 3 },
  { itemTemplateId: 'precious_ring', quantity: 1 },
  { itemTemplateId: 'equip_sword', quantity: 2 },
  { itemTemplateId: 'resource_wood', quantity: 50 },
  { itemTemplateId: 'token_char1', quantity: 5 },
];

/* ── Tests ──────────────────────────────────────────────── */

describe('InventoryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    inventoryState = {
      items: sampleItems,
      loading: false,
      error: null,
      fetchItems: mockFetchItems,
      getItemsByCategory: mockGetItemsByCategory,
    };
    mockGetItemsByCategory.mockReturnValue([
      { itemTemplateId: 'precious_gem', quantity: 3 },
      { itemTemplateId: 'precious_ring', quantity: 1 },
    ]);
  });

  it('renders with data-testid="inventory-page"', () => {
    renderPage();
    expect(screen.getByTestId('inventory-page')).toBeInTheDocument();
  });

  it('calls fetchItems on mount', () => {
    renderPage();
    expect(mockFetchItems).toHaveBeenCalled();
  });

  it('displays all 4 category tabs', () => {
    renderPage();
    expect(screen.getByText('贵重品')).toBeInTheDocument();
    expect(screen.getByText('装备')).toBeInTheDocument();
    expect(screen.getByText('资源')).toBeInTheDocument();
    expect(screen.getByText('信物')).toBeInTheDocument();
  });

  it('shows items filtered by active category', () => {
    renderPage();
    expect(mockGetItemsByCategory).toHaveBeenCalledWith('precious_');
    expect(screen.getByText('precious_gem')).toBeInTheDocument();
  });

  it('switches category on tab click', () => {
    mockGetItemsByCategory.mockReturnValue([{ itemTemplateId: 'equip_sword', quantity: 2 }]);
    renderPage();

    fireEvent.click(screen.getByText('装备'));
    expect(mockGetItemsByCategory).toHaveBeenCalledWith('equip_');
  });

  it('shows detail modal when item is clicked', () => {
    renderPage();
    fireEvent.click(screen.getByText('precious_gem'));
    expect(screen.getByTestId('item-detail-modal')).toBeInTheDocument();
    expect(screen.getByText('数量: 3')).toBeInTheDocument();
  });

  it('closes detail modal on close button click', () => {
    renderPage();
    fireEvent.click(screen.getByText('precious_gem'));
    expect(screen.getByTestId('item-detail-modal')).toBeInTheDocument();

    fireEvent.click(screen.getByText('关闭'));
    expect(screen.queryByTestId('item-detail-modal')).not.toBeInTheDocument();
  });

  it('shows empty message when no items in category', () => {
    mockGetItemsByCategory.mockReturnValue([]);
    renderPage();
    expect(screen.getByText('暂无物品')).toBeInTheDocument();
  });

  it('shows loading spinner when loading with no items', () => {
    inventoryState = { ...inventoryState, items: [], loading: true };
    renderPage();
    expect(screen.getByTestId('loading-spinner')).toBeInTheDocument();
  });

  it('shows error message when error occurs', () => {
    inventoryState = { ...inventoryState, error: '加载失败' };
    renderPage();
    expect(screen.getByTestId('inventory-error')).toHaveTextContent('加载失败');
  });
});
