import { useState } from 'react';
import {
  Search,
  Plus,
  X,
  Check,
  Trash2,
  CakeSlice,
  Clock,
  ChevronRight,
  AlertTriangle,
  ChefHat,
  Minus,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import SearchSelect from '../components/SearchSelect';
import { calcRecipe, formatDateShort, money, today } from '../lib/helpers';

const addDays = (dateStr, days) => {
  const [y, m, d] = (dateStr || today()).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

const getExpBadge = (expStr) => {
  if (!expStr) return null;
  const t = today();
  if (expStr < t) return { tone: 'bad', label: `Venció ${formatDateShort(expStr)}` };
  if (expStr === t) return { tone: 'warn', label: `Vence hoy (${formatDateShort(expStr)})` };
  if (expStr <= addDays(t, 2)) return { tone: 'warn', label: `Vence ${formatDateShort(expStr)}` };
  return { tone: 'ok', label: `Vence ${formatDateShort(expStr)}` };
};

export default function Produced({ onGoProduce }) {
  const { state, updateState, showToast } = useApp();
  const [query, setQuery] = useState('');

  // Modal editar un producto terminado existente
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({ pt: '0', prepDate: '', exp: '' });

  // Modal agregar stock manualmente a una receta
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({ rid: '', qty: '1', prepDate: today(), exp: addDays(today(), 5) });

  // Confirmación segura para vaciar/borrar stock producido
  const [confirmClear, setConfirmClear] = useState(null);

  const ptList = (state.recipes || [])
    .filter((r) => (+r.pt || 0) > 0)
    .sort((a, b) => (b.pt || 0) - (a.pt || 0));

  const filteredPt = ptList.filter(
    (r) => !query || (r.name || '').toLowerCase().includes(query.toLowerCase())
  );

  const totalUnits = +ptList.reduce((acc, r) => acc + (+r.pt || 0), 0).toFixed(2);
  const totalSaleValue = +ptList
    .reduce((acc, r) => {
      const c = calcRecipe(r, state.ings, {}, state.recipes);
      return acc + (+r.pt || 0) * (c.priceUnit || 0);
    }, 0)
    .toFixed(2);

  const openEdit = (recipe) => {
    setEditForm({
      pt: String(+(+recipe.pt || 0).toFixed(2)),
      prepDate: recipe.prepDate || '',
      exp: recipe.exp || '',
    });
    setEditing(recipe);
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!editing) return;
    const nextPt = Math.max(0, +(+editForm.pt || 0).toFixed(2));
    // Si pone 0, pedir confirmación explícita de borrado
    if (nextPt <= 0) {
      setConfirmClear(editing);
      return;
    }
    const nextExp = editForm.exp || '';
    const nextPrep = editForm.prepDate || '';

    updateState((prev) => ({
      ...prev,
      recipes: (prev.recipes || []).map((r) =>
        r.id === editing.id ? { ...r, pt: nextPt, prepDate: nextPrep, exp: nextExp } : r
      ),
    }));

    setEditing(null);
    showToast('Stock producido actualizado');
  };

  const executeClearStock = (recipe) => {
    updateState((prev) => ({
      ...prev,
      recipes: (prev.recipes || []).map((r) =>
        r.id === recipe.id ? { ...r, pt: 0, prepDate: '', exp: '' } : r
      ),
    }));
    setConfirmClear(null);
    setEditing(null);
    showToast(`Stock de ${recipe.name} eliminado`);
  };

  const openAddModal = () => {
    if (!state.recipes?.length) {
      return showToast('Primero crea una receta en Cocina');
    }
    setAddForm({
      rid: state.recipes[0]?.id || '',
      qty: '1',
      prepDate: today(),
      exp: addDays(today(), 5),
    });
    setAddOpen(true);
  };

  const handleAddStock = (e) => {
    e.preventDefault();
    const rec = (state.recipes || []).find((r) => r.id === addForm.rid);
    if (!rec) return showToast('Elige una receta');
    const qty = Math.max(0, +addForm.qty || 0);
    if (!(qty > 0)) return showToast('Escribe una cantidad mayor a 0');

    updateState((prev) => ({
      ...prev,
      recipes: (prev.recipes || []).map((r) =>
        r.id === rec.id
          ? {
              ...r,
              pt: +((+r.pt || 0) + qty).toFixed(2),
              prepDate: addForm.prepDate || r.prepDate || today(),
              exp: addForm.exp || r.exp || '',
            }
          : r
      ),
    }));

    setAddOpen(false);
    showToast(`+${qty} ${rec.mode === 'mold' ? 'molde(s)' : 'un.'} agregado(s) a Producido`);
  };

  const adjustEditQty = (delta) => {
    setEditForm((prev) => {
      const cur = Math.max(0, +prev.pt || 0);
      const next = Math.max(0, +(cur + delta).toFixed(2));
      return { ...prev, pt: String(next) };
    });
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Producido</h1>
          <p className="page-sub" style={{ margin: '2px 0 0' }}>Stock terminado listo para vender o entregar.</p>
        </div>
        <button type="button" className="btn sm" onClick={openAddModal}>
          <Plus size={16} /> Agregar
        </button>
      </div>

      {/* Tarjeta resumen */}
      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <div style={{ fontSize: 12, color: 'var(--mut)' }}>Stock listo disponible</div>
            <div style={{ fontSize: 24, fontWeight: 500, color: 'var(--ink)', marginTop: 2 }}>
              {ptList.length} {ptList.length === 1 ? 'producto' : 'productos'}{' '}
              <span style={{ fontSize: 13.5, fontWeight: 400, color: 'var(--mut)' }}>
                · {totalUnits} un.
              </span>
            </div>
          </div>
          {totalSaleValue > 0 && (
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>Valor venta est.</div>
              <strong style={{ fontSize: 15, color: 'var(--ok)' }}>{money(totalSaleValue)}</strong>
            </div>
          )}
        </div>
      </div>

      {ptList.length > 0 && (
        <div className="search-box">
          <Search size={17} />
          <input
            type="search"
            placeholder="Buscar producto terminado..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      )}

      <div className="list-card responsive-cards">
        {filteredPt.length === 0 ? (
          <div style={{ padding: 16 }}>
            <p className="page-sub" style={{ margin: '0 0 12px' }}>
              {ptList.length === 0
                ? 'No tienes productos terminados en stock todavía.'
                : 'Ningún producto coincide con tu búsqueda.'}
            </p>
            {ptList.length === 0 && onGoProduce && (
              <button type="button" className="btn lime sm" onClick={onGoProduce}>
                <ChefHat size={15} /> Ir a Registrar producción
              </button>
            )}
          </div>
        ) : (
          filteredPt.map((r) => {
            const expInfo = getExpBadge(r.exp);
            const expired = r.exp && r.exp < today();
            const c = calcRecipe(r, state.ings, {}, state.recipes);
            const unitTxt = r.mode === 'mold' ? 'molde(s)' : 'un.';

            return (
              <button key={r.id} type="button" className="list-row" onClick={() => openEdit(r)}>
                <span className={`inv-ico ${expired ? 'bad' : expInfo?.tone === 'warn' ? 'warn' : ''}`}>
                  <CakeSlice size={18} />
                </span>
                <div className="row-main">
                  <div className="row-title">{r.name}</div>
                  <div className="row-sub">
                    {r.prepDate ? `Prep. ${formatDateShort(r.prepDate)} · ` : ''}{expInfo ? expInfo.label : 'Sin vencimiento'}
                    {c.priceUnit > 0 ? ` · ${money(c.priceUnit)}/${r.mode === 'mold' ? 'molde' : 'un.'}` : ''}
                  </div>
                  <div className="tag-row">
                    <span className={`tag ${expired ? 'bad' : expInfo?.tone === 'warn' ? 'warn' : 'ok'}`}>
                      {expired ? 'Vencido' : expInfo?.tone === 'warn' ? 'Por vencer' : 'Disponible'}
                    </span>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
                  <strong style={{ fontSize: 15, whiteSpace: 'nowrap' }}>
                    {r.pt} {unitTxt}
                  </strong>
                  <ChevronRight size={16} color="var(--mut)" />
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Modal Editar Stock Producido */}
      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Editar producido</h3>
              <button type="button" className="icon-btn" onClick={() => setEditing(null)}>
                <X size={18} />
              </button>
            </div>

            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>{editing.name}</div>
              <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                Ajusta la cantidad disponible o la fecha de vencimiento.
              </div>
            </div>

            <form onSubmit={handleSaveEdit}>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, marginBottom: 10 }}>
                <label className="field-label" style={{ flex: 1, marginBottom: 0 }}>
                  Cantidad en stock ({editing.mode === 'mold' ? 'moldes' : 'unidades'})
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editForm.pt}
                    onChange={(e) => setEditForm({ ...editForm, pt: e.target.value })}
                    required
                  />
                </label>
                <div className="stepper" style={{ marginBottom: 4 }}>
                  <button
                    type="button"
                    onClick={() => adjustEditQty(-1)}
                    disabled={(+editForm.pt || 0) <= 0}
                    aria-label="Restar 1"
                  >
                    <Minus size={15} />
                  </button>
                  <button
                    type="button"
                    className="plus"
                    onClick={() => adjustEditQty(1)}
                    aria-label="Sumar 1"
                  >
                    <Plus size={15} />
                  </button>
                </div>
              </div>

              <div className="grid-2">
                <label className="field-label">
                  Fecha de preparación
                  <input
                    type="date"
                    value={editForm.prepDate}
                    onChange={(e) => setEditForm({ ...editForm, prepDate: e.target.value })}
                  />
                </label>
                <label className="field-label">
                  Fecha de vencimiento (opc.)
                  <input
                    type="date"
                    value={editForm.exp}
                    onChange={(e) => setEditForm({ ...editForm, exp: e.target.value })}
                  />
                </label>
              </div>

              {editForm.exp && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: 'var(--mut)', marginTop: -4, marginBottom: 10 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={11} /> Si vence con stock, pasará solo a Mermas.
                  </span>
                  <button
                    type="button"
                    className="chip"
                    style={{ padding: '2px 8px', fontSize: 11 }}
                    onClick={() => setEditForm((prev) => ({ ...prev, exp: '' }))}
                  >
                    Quitar fecha
                  </button>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 16 }}>
                <button
                  type="button"
                  className="btn danger sm"
                  onClick={() => setConfirmClear(editing)}
                >
                  <Trash2 size={14} /> Eliminar stock
                </button>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn ghost sm" onClick={() => setEditing(null)}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn sm">
                    <Check size={15} /> Guardar
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Agregar Stock Producido manualmente */}
      {addOpen && (
        <div className="modal-backdrop" onClick={() => setAddOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Agregar stock producido</h3>
              <button type="button" className="icon-btn" onClick={() => setAddOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <p className="page-sub" style={{ marginTop: 0, marginBottom: 12 }}>
              Suma producto ya horneado sin descontar insumos (si quieres descontar insumos, usa <strong>Registrar producción</strong> en Cocina).
            </p>
            <form onSubmit={handleAddStock}>
              <div className="field-label">
                Receta / producto
                <SearchSelect
                  style={{ marginTop: 3 }}
                  value={addForm.rid}
                  placeholder="Buscar receta..."
                  options={(state.recipes || []).map((r) => ({
                    value: r.id,
                    label: r.name,
                    sub: (+r.pt || 0) > 0 ? `actual: ${r.pt}` : '',
                  }))}
                  onChange={(val) => setAddForm({ ...addForm, rid: val })}
                />
              </div>

              <label className="field-label">
                Cantidad a sumar
                <input
                  type="number"
                  step="any"
                  min="0.1"
                  value={addForm.qty}
                  onChange={(e) => setAddForm({ ...addForm, qty: e.target.value })}
                  required
                />
              </label>

              <div className="grid-2">
                <label className="field-label">
                  Fecha de preparación
                  <input
                    type="date"
                    value={addForm.prepDate}
                    onChange={(e) => setAddForm({ ...addForm, prepDate: e.target.value })}
                  />
                </label>
                <label className="field-label">
                  Vencimiento (opc.)
                  <input
                    type="date"
                    value={addForm.exp}
                    onChange={(e) => setAddForm({ ...addForm, exp: e.target.value })}
                  />
                </label>
              </div>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setAddOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn sm">
                  <Check size={15} /> Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmación segura para eliminar stock producido */}
      {confirmClear && (
        <div className="modal-backdrop" onClick={() => setConfirmClear(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--bad)' }}>
                <AlertTriangle size={18} /> Eliminar stock producido
              </h3>
              <button type="button" className="icon-btn" onClick={() => setConfirmClear(null)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: 13.5, marginTop: 0, color: 'var(--ink-soft)' }}>
              ¿Seguro que deseas retirar <strong>{confirmClear.pt} {confirmClear.mode === 'mold' ? 'molde(s)' : 'un.'}</strong> de <strong>{confirmClear.name}</strong> del stock producido? Tu receta no se borrará, pero el stock pasará a 0. Esta acción no se puede deshacer.
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
              <button type="button" className="btn ghost sm" onClick={() => setConfirmClear(null)}>
                Cancelar
              </button>
              <button type="button" className="btn danger sm" onClick={() => executeClearStock(confirmClear)}>
                <Trash2 size={14} /> Sí, eliminar stock
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
