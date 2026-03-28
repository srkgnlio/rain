import { useEffect, useState } from 'react';
import { useInventoryStore } from '../stores/inventoryStore';
import ItemSlot from '../components/ItemSlot';
import LoadingSpinner from '../components/LoadingSpinner';
import PageHeader from '../components/PageHeader';

const CATEGORIES = [
  { key: 'precious_', label: '贵重品' },
  { key: 'equip_', label: '装备' },
  { key: 'resource_', label: '资源' },
  { key: 'token_', label: '信物' },
] as const;

export default function InventoryPage() {
  const { items, loading, error, fetchItems, getItemsByCategory } = useInventoryStore();
  const [activeTab, setActiveTab] = useState<string>(CATEGORIES[0].key);
  const [selectedItem, setSelectedItem] = useState<{ name: string; quantity: number } | null>(null);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  if (loading && items.length === 0) {
    return <LoadingSpinner />;
  }

  const filtered = getItemsByCategory(activeTab);

  return (
    <div data-testid="inventory-page" style={{ padding: 16, height: '100%', overflow: 'auto' }}>
      <PageHeader title="背包" />

      {error && <div data-testid="inventory-error" style={{ color: '#f44' }}>{error}</div>}

      {/* Category tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {CATEGORIES.map((cat) => (
          <button
            key={cat.key}
            data-testid={`tab-${cat.key}`}
            onClick={() => setActiveTab(cat.key)}
            style={{
              padding: '6px 14px',
              borderRadius: 4,
              border: 'none',
              cursor: 'pointer',
              backgroundColor: activeTab === cat.key ? '#6c5ce7' : '#2d2d44',
              color: '#eee',
              fontWeight: activeTab === cat.key ? 700 : 400,
            }}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Item grid */}
      <div data-testid="item-grid" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {filtered.length === 0 && <span style={{ color: '#888' }}>暂无物品</span>}
        {filtered.map((item) => (
          <ItemSlot
            key={item.itemTemplateId}
            name={item.itemTemplateId}
            quantity={item.quantity}
            onClick={() => setSelectedItem({ name: item.itemTemplateId, quantity: item.quantity })}
          />
        ))}
      </div>

      {/* Detail modal */}
      {selectedItem && (
        <div
          data-testid="item-detail-modal"
          onClick={() => setSelectedItem(null)}
          style={{
            position: 'fixed', inset: 0,
            backgroundColor: 'rgba(0,0,0,0.7)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 100,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ backgroundColor: '#1a1a2e', padding: 24, borderRadius: 8, minWidth: 200, color: '#eee' }}
          >
            <h3 style={{ margin: '0 0 8px' }}>{selectedItem.name}</h3>
            <p>数量: {selectedItem.quantity}</p>
            <button
              onClick={() => setSelectedItem(null)}
              style={{ marginTop: 12, padding: '6px 16px', borderRadius: 4, border: 'none', backgroundColor: '#6c5ce7', color: '#fff', cursor: 'pointer' }}
            >
              关闭
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
