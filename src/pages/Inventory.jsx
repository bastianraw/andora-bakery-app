import { useState } from 'react';
import {
  Search,
  Plus,
  X,
  Trash2,
  AlertTriangle,
  CheckSquare,
  Square,
  Wheat,
  Box,
  CakeSlice,
  ShoppingCart,
  PackagePlus,
  Check,
  Clock,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  PAY_METHODS,
  UNIT_INFO,
  calcCajaImpact,
  formatDateShort,
  formatQty,
  money,
  recipesUsingItem,
  stockStatus,
  today,
  uid,
} from '../lib/helpers';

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
  if (expStr <= addDays(t, 3)) return { tone: 'warn', label: `Vence ${formatDateShort(expStr)}` };
  return { tone: '', label: `Vence ${formatDateShort(expStr)}` };
};

export default function Inventory({ onOpenBulk }) {
  const { state, updateState, showToast } = useApp();
  const [query, setQuery] = useState('');
  const [view, setView] = useState('ing'); // ing | pack | pt
  const [onlyLow, setOnlyLow] = useState(false);

  const [editing, setEditing] = useState(null); // null | 'new' | item
  const [buyItem, setBuyItem] = useState(null); // item para "Compré: sumar stock"
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [cajaWarn, setCajaWarn] = useState(null); // { impact, onConfirm }

  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  const [form, setForm] = useState({
    name: '',
    kind: 'ing',
    unit: 'g',
    stock: '0',
    min: '0',
    pricePerUnit: '0',
    exp: '',
    registerExpense: true,
    initialCost: '',
    payMethod: 'Yape',
  });

  const [buyForm, setBuyForm] = useState({
    qty: '',
    totalPay: '',
    exp: '',
    registerExpense: true,
    updatePrice: true,
    payMethod: 'Yape',
    date: today(),
  });

  const openNew = () => {
    setForm({
      name: '',
      kind: view === 'pack' ? 'pack' : 'ing',
      unit: view === 'pack' ? 'un' : 'g',
      stock: '0',
      min: '0',
      pricePerUnit: '0',
      exp: '',
      registerExpense: true,
      initialCost: '',
      payMethod: 'Yape',
    });
    setEditing('new');
  };

  const openEdit = (item) => {
    const u = UNIT_INFO[item.unit] || UNIT_INFO.un;
    setForm({
      name: item.name,
      kind: item.kind === 'pack' ? 'pack' : 'ing',
      unit: item.unit || 'un',
      stock: String(Math.round((item.stock || 0) * 100) / 100),
      min: String(Math.round((item.min || 0) * 100) / 100),
      pricePerUnit: String(+((item.price || 0) * u.priceFactor).toFixed(4)),
      exp: item.exp || '',
      registerExpense: false,
      initialCost: '',
      payMethod: 'Yape',
    });
    setEditing(item);
  };

  const openBuy = (item) => {
    setEditing(null);
    setBuyForm({
      qty: '',
      totalPay: '',
      exp: item.exp || '',
      registerExpense: true,
      updatePrice: true,
      payMethod: 'Yape',
      date: today(),
    });
    setBuyItem(item);
  };

  const commitNewItem = (newItem, expenseAmount, payMethod, impact) => {
    updateState((prev) => {
      const nextFin = [...(prev.fin || [])];
      let nextCaja = prev.caja || { asignado: 0, disponible: 0 };

      if (expenseAmount > 0) {
        nextFin.push({
          id: uid(),
          date: today(),
          ts: Date.now(),
          type: 'out',
          cost: 'variable',
          concept: `Re-stock: ${newItem.name} (${formatQty(newItem.stock, newItem.unit)})`,
          amount: expenseAmount,
          payMethod,
          fromCaja: impact?.fromCaja || 0,
        });
        if (impact?.fromCaja > 0) {
          nextCaja = { ...nextCaja, disponible: impact.newCaja };
        }
      }

      return {
        ...prev,
        ings: [...prev.ings, newItem],
        fin: nextFin,
        caja: nextCaja,
      };
    });

    setEditing(null);
    setCajaWarn(null);
    showToast(expenseAmount > 0 ? 'Ítem creado y gasto registrado' : 'Ítem creado');
  };

  const handleSave = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return showToast('Escribe el nombre del ítem');

    const u = UNIT_INFO[form.unit] || UNIT_INFO.un;
    const price = Math.max(0, +form.pricePerUnit || 0) / u.priceFactor;
    const stock = Math.max(0, +form.stock || 0);
    const min = Math.max(0, +form.min || 0);
    const exp = form.exp || '';

    if (editing === 'new') {
      const newItem = { id: 'i' + uid(), name, kind: form.kind, unit: form.unit, price, stock, min, exp };
      const estCost = +(stock * price).toFixed(2);
      const expenseAmount =
        stock > 0 && form.registerExpense
          ? Math.max(0, form.initialCost !== '' ? +form.initialCost || 0 : estCost)
          : 0;

      if (expenseAmount > 0) {
        const impact = calcCajaImpact(expenseAmount, 'gen', state);
        if (impact.needsWarning) {
          setCajaWarn({
            impact,
            amount: expenseAmount,
            onConfirm: () => commitNewItem(newItem, expenseAmount, form.payMethod, impact),
          });
          return;
        }
        commitNewItem(newItem, expenseAmount, form.payMethod, impact);
      } else {
        commitNewItem(newItem, 0, form.payMethod, null);
      }
      return;
    }

    updateState((prev) => ({
      ...prev,
      ings: prev.ings.map((it) =>
        it.id === editing.id ? { ...it, name, kind: form.kind, unit: form.unit, price, stock, min, exp } : it
      ),
    }));
    setEditing(null);
    showToast('Ítem actualizado');
  };

  const commitBuy = (item, qty, payAmount, impact) => {
    updateState((prev) => {
      const nextIngs = prev.ings.map((i) => {
        if (i.id !== item.id) return i;
        const nextPrice = buyForm.updatePrice && payAmount > 0 ? payAmount / qty : i.price;
        return {
          ...i,
          stock: +((i.stock || 0) + qty).toFixed(2),
          price: nextPrice,
          ...(buyForm.exp ? { exp: buyForm.exp } : {}),
        };
      });

      const nextFin = [...(prev.fin || [])];
      let nextCaja = prev.caja || { asignado: 0, disponible: 0 };

      if (buyForm.registerExpense && payAmount > 0) {
        nextFin.push({
          id: uid(),
          date: buyForm.date || today(),
          ts: Date.now(),
          type: 'out',
          cost: 'variable',
          concept: `Compra: ${item.name} (${formatQty(qty, item.unit)})`,
          amount: payAmount,
          payMethod: buyForm.payMethod,
          fromCaja: impact?.fromCaja || 0,
        });
        if (impact?.fromCaja > 0) {
          nextCaja = { ...nextCaja, disponible: impact.newCaja };
        }
      }

      return { ...prev, ings: nextIngs, fin: nextFin, caja: nextCaja };
    });

    setBuyItem(null);
    setCajaWarn(null);
    showToast('Stock sumado correctamente');
  };

  const handleBuySubmit = (e) => {
    e.preventDefault();
    if (!buyItem) return;
    const qty = Math.max(0, +buyForm.qty || 0);
    if (!(qty > 0)) return showToast('Escribe la cantidad comprada');

    const est = +(qty * (buyItem.price || 0)).toFixed(2);
    const payAmount = buyForm.totalPay !== '' ? Math.max(0, +buyForm.totalPay || 0) : est;

    if (buyForm.registerExpense && payAmount > 0) {
      const impact = calcCajaImpact(payAmount, 'gen', state);
      if (impact.needsWarning) {
        setCajaWarn({
          impact,
          amount: payAmount,
          onConfirm: () => commitBuy(buyItem, qty, payAmount, impact),
        });
        return;
      }
      commitBuy(buyItem, qty, payAmount, impact);
    } else {
      commitBuy(buyItem, qty, payAmount, null);
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const askDeleteItems = (items) => {
    const idSet = new Set(items.map((x) => x.id));
    const affectedRecipes = state.recipes.filter(
      (r) =>
        (r.lines || []).some((l) => idSet.has(l.i)) ||
        (r.empLines || []).some((l) => idSet.has(l.i)) ||
        (r.sliceEmpLines || []).some((l) => idSet.has(l.i))
    );
    setConfirmDelete({ items, recipes: affectedRecipes });
  };

  const executeDelete = (items) => {
    const idSet = new Set(items.map((x) => x.id));
    updateState((prev) => ({
      ...prev,
      ings: prev.ings.filter((i) => !idSet.has(i.id)),
      recipes: prev.recipes.map((r) => ({
        ...r,
        lines: (r.lines || []).filter((l) => !idSet.has(l.i)),
        empLines: (r.empLines || []).filter((l) => !idSet.has(l.i)),
        sliceEmpLines: (r.sliceEmpLines || []).filter((l) => !idSet.has(l.i)),
      })),
    }));
    setConfirmDelete(null);
    setEditing(null);
    setSelectedIds([]);
    setSelectMode(false);
    showToast(items.length === 1 ? 'Ítem eliminado' : `${items.length} ítems eliminados`);
  };

  const ingCount = state.ings.filter((i) => i.kind !== 'pack').length;
  const packCount = state.ings.filter((i) => i.kind === 'pack').length;
  const ptList = (state.recipes || []).filter((r) => (r.pt || 0) > 0);

  const filteredIngs = state.ings
    .filter((i) => {
      if (view === 'ing' && i.kind === 'pack') return false;
      if (view === 'pack' && i.kind !== 'pack') return false;
      if (query && !i.name.toLowerCase().includes(query.toLowerCase())) return false;
      if (onlyLow && stockStatus(i).code === 'ok') return false;
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const filteredPt = ptList
    .filter((r) => !query || r.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (b.pt || 0) - (a.pt || 0));

  const lowInView = state.ings.filter((i) => {
    if (view === 'ing' && i.kind === 'pack') return false;
    if (view === 'pack' && i.kind !== 'pack') return false;
    return stockStatus(i).code !== 'ok';
  }).length;

  const uInfo = UNIT_INFO[form.unit] || UNIT_INFO.un;
  const usedInEditing = editing && editing !== 'new' ? recipesUsingItem(editing.id, state.recipes) : [];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Inventario</h1>
          <p className="page-sub" style={{ margin: '2px 0 0' }}>Stock directo en gramos, ml y unidades.</p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {view !== 'pt' && (
            <button
              className="btn ghost sm"
              onClick={() => {
                setSelectMode(!selectMode);
                setSelectedIds([]);
              }}
            >
              {selectMode ? 'Listo' : 'Seleccionar'}
            </button>
          )}
          {!selectMode && view !== 'pt' && (
            <button className="btn sm" onClick={openNew}>
              <Plus size={16} /> Nuevo
            </button>
          )}
        </div>
      </div>

      {/* Acceso rápido a Compra en lote */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <div className="search-box" style={{ flex: 1, marginBottom: 0 }}>
          <Search size={18} />
          <input
            type="search"
            placeholder="Buscar..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button className="btn ghost sm" style={{ minHeight: 42, whiteSpace: 'nowrap' }} onClick={onOpenBulk}>
          <PackagePlus size={16} /> Compra en lote
        </button>
      </div>

      {/* 3 vistas: Ingredientes, Empaques, Producido */}
      <div className="chips">
        <button
          className={`chip ${view === 'ing' ? 'on' : ''}`}
          onClick={() => { setView('ing'); setSelectMode(false); setSelectedIds([]); }}
        >
          Ingredientes ({ingCount})
        </button>
        <button
          className={`chip ${view === 'pack' ? 'on' : ''}`}
          onClick={() => { setView('pack'); setSelectMode(false); setSelectedIds([]); }}
        >
          Empaques ({packCount})
        </button>
        <button
          className={`chip ${view === 'pt' ? 'on' : ''}`}
          onClick={() => { setView('pt'); setSelectMode(false); setSelectedIds([]); }}
        >
          Producido ({ptList.length})
        </button>
      </div>

      {view !== 'pt' && (
        <label className="chk-row" style={{ marginBottom: 10 }}>
          <input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} />
          <span>Solo los que hay que reponer ({lowInView})</span>
        </label>
      )}

      {view === 'pt' ? (
        <div className="list-card responsive-cards">
          {filteredPt.length === 0 ? (
            <p className="page-sub" style={{ padding: 16, margin: 0 }}>No tienes productos terminados en stock.</p>
          ) : (
            filteredPt.map((r) => {
              const expInfo = getExpBadge(r.exp);
              const expired = r.exp && r.exp < today();
              return (
                <div key={r.id} className="list-row" style={{ cursor: 'default' }}>
                  <span className={`inv-ico ${expired ? 'bad' : ''}`}>
                    <CakeSlice size={18} />
                  </span>
                  <div className="row-main">
                    <div className="row-title">{r.name}</div>
                    <div className="row-sub">
                      {expInfo ? expInfo.label : 'Sin fecha de vencimiento'}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flex: 'none' }}>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>
                      {r.pt} {r.mode === 'mold' ? 'molde(s)' : 'un.'}
                    </div>
                    <span className={`tag ${expired ? 'bad' : 'ok'}`}>
                      {expired ? 'Vencido' : 'Disponible'}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="list-card responsive-cards">
          {filteredIngs.length === 0 ? (
            <p className="page-sub" style={{ padding: 16, margin: 0 }}>No hay ítems en esta vista.</p>
          ) : (
            filteredIngs.map((item) => {
              const st = stockStatus(item);
              const u = UNIT_INFO[item.unit] || UNIT_INFO.un;
              const usedIn = recipesUsingItem(item.id, state.recipes);
              const expInfo = getExpBadge(item.exp);
              const isSel = selectedIds.includes(item.id);
              const isPack = item.kind === 'pack';
              const icoTone = st.code !== 'ok' ? st.code : isPack ? 'pack' : '';

              return (
                <button
                  key={item.id}
                  className="list-row"
                  onClick={() => (selectMode ? toggleSelect(item.id) : openEdit(item))}
                >
                  {selectMode ? (
                    <span style={{ color: isSel ? 'var(--ink)' : 'var(--mut)', flex: 'none' }}>
                      {isSel ? <CheckSquare size={20} /> : <Square size={20} />}
                    </span>
                  ) : (
                    <span className={`inv-ico ${icoTone}`}>
                      {isPack ? <Box size={18} /> : <Wheat size={18} />}
                    </span>
                  )}

                  <div className="row-main">
                    <div className="row-title">{item.name}</div>
                    <div className="row-sub">
                      {money((item.price || 0) * u.priceFactor)}/{u.priceUnit} · Mín: {formatQty(item.min, item.unit)}
                    </div>
                    {(usedIn.length > 0 || expInfo) && (
                      <div className="tag-row">
                        {expInfo && (
                          <span
                            className={`tag ${expInfo.tone}`}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                          >
                            <Clock size={10} /> {expInfo.label}
                          </span>
                        )}
                        {usedIn.slice(0, 2).map((r) => (
                          <span key={r.id} className="tag">{r.name}</span>
                        ))}
                        {usedIn.length > 2 && <span className="tag">+{usedIn.length - 2}</span>}
                      </div>
                    )}
                  </div>

                  <div style={{ textAlign: 'right', flex: 'none' }}>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{formatQty(item.stock, item.unit)}</div>
                    <span className={`tag ${st.code}`}>{st.label}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}

      {selectMode && selectedIds.length > 0 && (
        <div className="sticky-bar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <strong>{selectedIds.length} seleccionado(s)</strong>
          <button
            className="btn danger sm"
            onClick={() => askDeleteItems(state.ings.filter((i) => selectedIds.includes(i.id)))}
          >
            <Trash2 size={15} /> Eliminar ({selectedIds.length})
          </button>
        </div>
      )}

      {/* Modal Crear / Editar Ítem */}
      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>{editing === 'new' ? 'Nuevo ítem' : 'Editar ítem'}</h3>
              <button className="icon-btn" onClick={() => setEditing(null)}><X size={18} /></button>
            </div>

            <form onSubmit={handleSave}>
              <label className="field-label">
                Nombre
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ej. Harina sin preparar"
                  required
                />
              </label>

              <div className="grid-2">
                <label className="field-label">
                  Tipo
                  <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                    <option value="ing">Ingrediente</option>
                    <option value="pack">Empaque / Etiqueta</option>
                  </select>
                </label>
                <label className="field-label">
                  Unidad
                  <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                    <option value="g">Gramos (g)</option>
                    <option value="ml">Mililitros (ml)</option>
                    <option value="un">Unidades (un)</option>
                    <option value="cm">Centímetros (cm)</option>
                  </select>
                </label>
              </div>

              <div className="grid-2">
                <label className="field-label">
                  Stock ({uInfo.label})
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                  />
                </label>
                <label className="field-label">
                  Avisar bajo ({uInfo.label})
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={form.min}
                    onChange={(e) => setForm({ ...form, min: e.target.value })}
                  />
                </label>
              </div>

              <div className="grid-2">
                <label className="field-label">
                  Precio por {uInfo.priceUnit} (S/)
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={form.pricePerUnit}
                    onChange={(e) => setForm({ ...form, pricePerUnit: e.target.value })}
                  />
                </label>
                <label className="field-label">
                  Vencimiento (opcional)
                  <input
                    type="date"
                    value={form.exp}
                    onChange={(e) => setForm({ ...form, exp: e.target.value })}
                  />
                </label>
              </div>

              {form.exp && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: 'var(--mut)', marginTop: -4, marginBottom: 8 }}>
                  <span>Si vence con stock disponible, pasará solo a Mermas.</span>
                  <button
                    type="button"
                    className="chip"
                    style={{ padding: '2px 8px', fontSize: 11 }}
                    onClick={() => setForm((prev) => ({ ...prev, exp: '' }))}
                  >
                    Quitar fecha
                  </button>
                </div>
              )}

              {/* Al crear con stock inicial > 0, ofrecer registrar el gasto */}
              {editing === 'new' && +form.stock > 0 && (
                <div style={{ background: 'var(--field)', borderRadius: 14, padding: 12, marginTop: 8 }}>
                  <label className="chk-row" style={{ marginTop: 0 }}>
                    <input
                      type="checkbox"
                      checked={form.registerExpense}
                      onChange={(e) => setForm({ ...form, registerExpense: e.target.checked })}
                    />
                    <span>Registrar compra inicial como gasto</span>
                  </label>
                  {form.registerExpense && (
                    <>
                      <label className="field-label" style={{ marginTop: 6 }}>
                        Monto gastado (S/) — vacío usa precio × stock
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder={((+form.stock || 0) * ((+form.pricePerUnit || 0) / uInfo.priceFactor)).toFixed(2)}
                          value={form.initialCost}
                          onChange={(e) => setForm({ ...form, initialCost: e.target.value })}
                          style={{ background: 'var(--card)' }}
                        />
                      </label>
                      <div className="chips" style={{ paddingBottom: 0, marginBottom: 0 }}>
                        {PAY_METHODS.map((m) => (
                          <button
                            key={m}
                            type="button"
                            className={`chip ${form.payMethod === m ? 'on' : ''}`}
                            onClick={() => setForm({ ...form, payMethod: m })}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Al editar: botón "Compré: sumar stock" + etiquetas de recetas */}
              {editing !== 'new' && (
                <>
                  <button
                    type="button"
                    className="btn ghost sm full"
                    style={{ marginTop: 6, marginBottom: 10 }}
                    onClick={() => openBuy(editing)}
                  >
                    <ShoppingCart size={15} /> Compré: sumar stock y actualizar vencimiento
                  </button>

                  {usedInEditing.length > 0 && (
                    <div style={{ margin: '6px 0 10px' }}>
                      <div style={{ fontSize: 12, color: 'var(--mut)', marginBottom: 5 }}>
                        Se usa en {usedInEditing.length} receta(s):
                      </div>
                      <div className="tag-row">
                        {usedInEditing.map((r) => (
                          <span key={r.id} className="tag">{r.name}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', marginTop: 14 }}>
                {editing !== 'new' ? (
                  <button
                    type="button"
                    className="btn danger sm"
                    onClick={() => askDeleteItems([editing])}
                  >
                    <Trash2 size={15} /> Eliminar
                  </button>
                ) : <span />}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn ghost sm" onClick={() => setEditing(null)}>Cancelar</button>
                  <button type="submit" className="btn sm"><Check size={15} /> Guardar</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal "Compré: sumar stock" individual */}
      {buyItem && (
        <div className="modal-backdrop" onClick={() => setBuyItem(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Compré: {buyItem.name}</h3>
              <button className="icon-btn" onClick={() => setBuyItem(null)}><X size={18} /></button>
            </div>
            <p className="page-sub" style={{ marginTop: 0, marginBottom: 12 }}>
              Stock actual: <strong>{formatQty(buyItem.stock, buyItem.unit)}</strong>
            </p>
            <form onSubmit={handleBuySubmit}>
              <div className="grid-2">
                <label className="field-label">
                  Cantidad comprada ({buyItem.unit})
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder={buyItem.unit === 'g' ? 'Ej. 500' : 'Ej. 10'}
                    value={buyForm.qty}
                    onChange={(e) => setBuyForm({ ...buyForm, qty: e.target.value })}
                    required
                  />
                </label>
                <label className="field-label">
                  Total pagado (S/)
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder={((+buyForm.qty || 0) * (buyItem.price || 0)).toFixed(2)}
                    value={buyForm.totalPay}
                    onChange={(e) => setBuyForm({ ...buyForm, totalPay: e.target.value })}
                  />
                </label>
              </div>

              <div className="grid-2">
                <label className="field-label">
                  Fecha de compra
                  <input
                    type="date"
                    value={buyForm.date}
                    onChange={(e) => setBuyForm({ ...buyForm, date: e.target.value })}
                  />
                </label>
                <label className="field-label">
                  Nuevo vencimiento (opc.)
                  <input
                    type="date"
                    value={buyForm.exp}
                    onChange={(e) => setBuyForm({ ...buyForm, exp: e.target.value })}
                  />
                </label>
              </div>

              <label className="chk-row">
                <input
                  type="checkbox"
                  checked={buyForm.registerExpense}
                  onChange={(e) => setBuyForm({ ...buyForm, registerExpense: e.target.checked })}
                />
                <span>Registrar como gasto / re-stock del mes</span>
              </label>

              {buyForm.registerExpense && (
                <div className="chips" style={{ marginTop: 4 }}>
                  {PAY_METHODS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`chip ${buyForm.payMethod === m ? 'on' : ''}`}
                      onClick={() => setBuyForm({ ...buyForm, payMethod: m })}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}

              <label className="chk-row">
                <input
                  type="checkbox"
                  checked={buyForm.updatePrice}
                  onChange={(e) => setBuyForm({ ...buyForm, updatePrice: e.target.checked })}
                />
                <span>Actualizar el precio del ítem con esta compra</span>
              </label>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setBuyItem(null)}>Cancelar</button>
                <button type="submit" className="btn sm"><Check size={15} /> Guardar compra</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmación de borrado seguro */}
      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--bad)' }}>
                <AlertTriangle size={19} /> ¿Eliminar {confirmDelete.items.length === 1 ? 'ítem' : `${confirmDelete.items.length} ítems`}?
              </h3>
            </div>
            <p style={{ margin: '0 0 10px', fontSize: 14 }}>
              Se eliminarán del inventario permanentemente. Esta acción no se puede deshacer.
            </p>
            {confirmDelete.recipes.length > 0 && (
              <div style={{ background: 'var(--warn-bg)', color: 'var(--warn)', padding: 12, borderRadius: 12, fontSize: 13, marginBottom: 14 }}>
                <strong>Aviso:</strong> Se usan en: {confirmDelete.recipes.map((r) => r.name).join(', ')}.
                Se desvincularán automáticamente sin dañar esas recetas.
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn ghost sm" onClick={() => setConfirmDelete(null)}>Cancelar</button>
              <button className="btn danger sm" onClick={() => executeDelete(confirmDelete.items)}>
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Aviso de Caja Chica */}
      {cajaWarn && (
        <div className="modal-backdrop" onClick={() => setCajaWarn(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--warn)' }}>
                <AlertTriangle size={19} /> Aviso de caja chica
              </h3>
            </div>
            <p style={{ fontSize: 14, marginTop: 0 }}>
              Este gasto de <strong>{money(cajaWarn.amount)}</strong> supera tu dinero disponible para operar.
              {cajaWarn.impact.fromCaja > 0 && (
                <> Se tomarán <strong>{money(cajaWarn.impact.fromCaja)}</strong> de tu caja chica (quedará en {money(cajaWarn.impact.newCaja)}).</>
              )}
              {cajaWarn.impact.short > 0 && (
                <> Además, el saldo quedará en negativo por <strong>{money(cajaWarn.impact.short)}</strong>.</>
              )}
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn ghost sm" onClick={() => setCajaWarn(null)}>Cancelar</button>
              <button className="btn sm" onClick={cajaWarn.onConfirm}>Confirmar igual</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
