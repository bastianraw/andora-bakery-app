import { useState } from 'react';
import { Plus, X, Trash2, CheckSquare, Square, PackagePlus, AlertTriangle } from 'lucide-react';
import SearchSelect from '../components/SearchSelect';
import { useApp } from '../context/AppContext';
import { formatQty, uid } from '../lib/helpers';

export default function ShoppingList({ onOpenBulk }) {
  const { state, updateState, showToast } = useApp();
  const list = state.shoppingList || [];

  const [addOpen, setAddOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [addMode, setAddMode] = useState('existing');
  const [addForm, setAddForm] = useState({ itemId: '', name: '', unit: 'g', kind: 'ing', qty: '' });

  const toggleCheck = (id) => {
    updateState((prev) => ({
      ...prev,
      shoppingList: (prev.shoppingList || []).map((x) =>
        x.id === id ? { ...x, checked: !x.checked } : x
      ),
    }));
  };

  const updateQty = (id, val) => {
    updateState((prev) => ({
      ...prev,
      shoppingList: (prev.shoppingList || []).map((x) =>
        x.id === id ? { ...x, qty: Math.max(0, +val || 0) } : x
      ),
    }));
  };

  const executeRemoveItem = (entry) => {
    updateState((prev) => ({
      ...prev,
      shoppingList: (prev.shoppingList || []).filter((x) => x.id !== entry.id),
    }));
    setConfirmDelete(null);
    showToast('Producto quitado de la lista');
  };

  const openAdd = () => {
    setAddMode('existing');
    setAddForm({ itemId: '', name: '', unit: 'g', kind: 'ing', qty: '' });
    setAddOpen(true);
  };

  const handleAdd = (e) => {
    e.preventDefault();
    const qty = Math.max(0.01, +addForm.qty || 0);
    if (!(qty > 0)) return showToast('Escribe la cantidad a comprar');

    if (addMode === 'existing') {
      const item = state.ings.find((i) => i.id === addForm.itemId);
      if (!item) return showToast('Selecciona un producto del inventario');

      updateState((prev) => {
        const current = prev.shoppingList || [];
        const exists = current.find((x) => x.itemId === item.id);
        if (exists) {
          return {
            ...prev,
            shoppingList: current.map((x) =>
              x.id === exists.id ? { ...x, qty: +(x.qty + qty).toFixed(2) } : x
            ),
          };
        }
        return {
          ...prev,
          shoppingList: [
            ...current,
            {
              id: uid(),
              itemId: item.id,
              name: item.name,
              unit: item.unit,
              kind: item.kind || 'ing',
              qty,
              checked: false,
            },
          ],
        };
      });
    } else {
      const name = addForm.name.trim();
      if (!name) return showToast('Escribe el nombre del producto nuevo');

      updateState((prev) => ({
        ...prev,
        shoppingList: [
          ...(prev.shoppingList || []),
          {
            id: uid(),
            itemId: null,
            name,
            unit: addForm.unit,
            kind: addForm.kind,
            qty,
            checked: false,
          },
        ],
      }));
    }

    setAddOpen(false);
    showToast('Agregado a la lista de compras');
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Lista de compras</h1>
          <p className="page-sub" style={{ margin: '2px 0 0' }}>
            Faltantes de tus recetas y compras pendientes.
          </p>
        </div>
        <button className="btn sm" onClick={openAdd}>
          <Plus size={16} /> Agregar
        </button>
      </div>

      <div className="list-card">
        {list.length === 0 ? (
          <p className="page-sub" style={{ padding: 16, margin: 0 }}>
            Tu lista está vacía. Puedes agregar ítems aquí o armarla desde Producción con lo que falte de tus recetas.
          </p>
        ) : (
          list.map((entry) => (
            <div key={entry.id} className="list-row" style={{ cursor: 'default' }}>
              <button
                type="button"
                onClick={() => toggleCheck(entry.id)}
                style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: entry.checked ? 'var(--ok)' : 'var(--mut)' }}
                aria-label="Marcar comprado"
              >
                {entry.checked ? <CheckSquare size={22} /> : <Square size={22} />}
              </button>

              <div className="row-main" onClick={() => toggleCheck(entry.id)} style={{ cursor: 'pointer' }}>
                <div
                  className="row-title"
                  style={{ textDecoration: entry.checked ? 'line-through' : 'none', opacity: entry.checked ? 0.6 : 1 }}
                >
                  {entry.name}
                </div>
                {!entry.itemId && (
                  <div className="tag-row">
                    <span className="tag warn">Nuevo en inventario</span>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={entry.qty}
                  onChange={(e) => updateQty(entry.id, e.target.value)}
                  style={{ width: 74, minHeight: 34, height: 34, padding: '4px 8px', textAlign: 'right' }}
                  aria-label="Cantidad"
                />
                <span style={{ fontSize: 12.5, color: 'var(--mut)', minWidth: 22 }}>{entry.unit}</span>
                <button
                  className="icon-btn"
                  style={{ width: 30, height: 30 }}
                  onClick={() => setConfirmDelete(entry)}
                  aria-label="Quitar"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {list.length > 0 && (
        <div className="sticky-bar" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <strong>{list.length} {list.length === 1 ? 'producto pendiente' : 'productos pendientes'}</strong>
            <span style={{ fontSize: 12, color: 'var(--mut)' }}>Ingresa precios y gasto total</span>
          </div>
          <button className="btn full" onClick={onOpenBulk}>
            <PackagePlus size={18} /> Pasar a Compra en lote
          </button>
        </div>
      )}

      {addOpen && (
        <div className="modal-backdrop" onClick={() => setAddOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Agregar a lista de compras</h3>
              <button className="icon-btn" onClick={() => setAddOpen(false)}><X size={18} /></button>
            </div>

            <div className="chips" style={{ marginBottom: 12 }}>
              <button
                type="button"
                className={`chip ${addMode === 'existing' ? 'on' : ''}`}
                onClick={() => setAddMode('existing')}
              >
                Del inventario
              </button>
              <button
                type="button"
                className={`chip ${addMode === 'new' ? 'on' : ''}`}
                onClick={() => setAddMode('new')}
              >
                Producto nuevo
              </button>
            </div>

            <form onSubmit={handleAdd}>
              {addMode === 'existing' ? (
                <div className="field-label">
                  Producto
                  <SearchSelect
                    style={{ marginTop: 3 }}
                    value={addForm.itemId}
                    placeholder="Buscar insumo o empaque..."
                    options={[...state.ings]
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map((i) => ({
                        value: i.id,
                        label: `${i.name} (${i.unit})`,
                        sub: `stock: ${formatQty(i.stock, i.unit)}`,
                      }))}
                    onChange={(val) => setAddForm({ ...addForm, itemId: val })}
                  />
                </div>
              ) : (
                <>
                  <label className="field-label">
                    Nombre del producto nuevo
                    <input
                      value={addForm.name}
                      onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                      placeholder="Ej. Esencia de almendra"
                      required
                    />
                  </label>
                  <div className="grid-2">
                    <label className="field-label">
                      Tipo
                      <select value={addForm.kind} onChange={(e) => setAddForm({ ...addForm, kind: e.target.value })}>
                        <option value="ing">Ingrediente</option>
                        <option value="pack">Empaque</option>
                      </select>
                    </label>
                    <label className="field-label">
                      Unidad
                      <select value={addForm.unit} onChange={(e) => setAddForm({ ...addForm, unit: e.target.value })}>
                        <option value="g">Gramos (g)</option>
                        <option value="ml">Mililitros (ml)</option>
                        <option value="un">Unidades (un)</option>
                        <option value="cm">Centímetros (cm)</option>
                      </select>
                    </label>
                  </div>
                </>
              )}

              <label className="field-label">
                Cantidad a comprar
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="Ej. 500"
                  value={addForm.qty}
                  onChange={(e) => setAddForm({ ...addForm, qty: e.target.value })}
                  required
                />
              </label>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setAddOpen(false)}>Cancelar</button>
                <button type="submit" className="btn sm">Agregar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--bad)' }}>
                <AlertTriangle size={18} /> Quitar de la lista
              </h3>
              <button className="icon-btn" onClick={() => setConfirmDelete(null)}><X size={18} /></button>
            </div>
            <p style={{ fontSize: 13.5, marginTop: 0, color: 'var(--ink-soft)' }}>
              ¿Seguro que deseas eliminar <strong>{confirmDelete.name}</strong> de tu lista de compras? Esta acción no se puede deshacer.
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
              <button type="button" className="btn ghost sm" onClick={() => setConfirmDelete(null)}>Cancelar</button>
              <button type="button" className="btn danger sm" onClick={() => executeRemoveItem(confirmDelete)}>
                <Trash2 size={14} /> Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
