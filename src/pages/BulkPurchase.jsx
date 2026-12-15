import { useState } from 'react';
import { Plus, X, Check, ShoppingCart, AlertTriangle, Clock } from 'lucide-react';
import { useApp } from '../context/AppContext';
import SearchSelect from '../components/SearchSelect';
import {
  PAY_METHODS,
  UNIT_INFO,
  calcCajaImpact,
  formatQty,
  money,
  today,
  uid,
} from '../lib/helpers';

export default function BulkPurchase({ onDone }) {
  const { state, updateState, showToast } = useApp();

  // Lista de filas a ingresar en esta compra en lote
  const [rows, setRows] = useState([]);
  const [payMethod, setPayMethod] = useState('Yape');
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [registerExpense, setRegisterExpense] = useState(true);
  const [customTotal, setCustomTotal] = useState('');
  const [cajaWarn, setCajaWarn] = useState(null);

  // Modal para agregar un producto nuevo que aún no existe en inventario
  const [newOpen, setNewOpen] = useState(false);
  const [newForm, setNewForm] = useState({ name: '', kind: 'ing', unit: 'g', qty: '', pricePerUnit: '', exp: '' });

  const addExisting = (itemId) => {
    if (!itemId) return;
    if (rows.some((r) => r.itemId === itemId)) return showToast('Ya está en la lista');
    const item = state.ings.find((i) => i.id === itemId);
    if (!item) return;
    const u = UNIT_INFO[item.unit] || UNIT_INFO.un;
    setRows((prev) => [
      ...prev,
      {
        rowId: uid(),
        itemId: item.id,
        name: item.name,
        kind: item.kind || 'ing',
        unit: item.unit || 'un',
        qty: '',
        pricePerUnit: String(+((item.price || 0) * u.priceFactor).toFixed(4)),
        exp: item.exp || '',
      },
    ]);
  };

  const loadFromShoppingList = () => {
    const shop = state.shoppingList || [];
    if (!shop.length) return showToast('Tu Lista de compras está vacía');
    const added = [];
    shop.forEach((s) => {
      const matchId = s.itemId || s.ingId;
      if (matchId && rows.some((r) => r.itemId === matchId)) return;
      const existing = matchId ? state.ings.find((i) => i.id === matchId) : null;
      const u = UNIT_INFO[s.unit || 'un'] || UNIT_INFO.un;
      added.push({
        rowId: uid(),
        fromShopId: s.id,
        itemId: existing ? existing.id : null,
        name: s.name,
        kind: s.kind || existing?.kind || 'ing',
        unit: s.unit || existing?.unit || 'un',
        qty: String(s.qty || ''),
        pricePerUnit: existing ? String(+((existing.price || 0) * u.priceFactor).toFixed(4)) : '0',
        exp: existing?.exp || '',
      });
    });
    if (!added.length) return showToast('Esos ítems ya están cargados');
    setRows((prev) => [...prev, ...added]);
    showToast(`${added.length} ítem(s) cargados desde Lista de compras`);
  };

  const addNewProduct = (e) => {
    e.preventDefault();
    const name = newForm.name.trim();
    if (!name) return showToast('Escribe el nombre');
    setRows((prev) => [
      ...prev,
      {
        rowId: uid(),
        itemId: null,
        name,
        kind: newForm.kind,
        unit: newForm.unit,
        qty: newForm.qty || '',
        pricePerUnit: newForm.pricePerUnit || '0',
        exp: newForm.exp || '',
      },
    ]);
    setNewForm({ name: '', kind: 'ing', unit: 'g', qty: '', pricePerUnit: '', exp: '' });
    setNewOpen(false);
  };

  const updateRow = (rowId, field, val) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, [field]: val } : r)));
  };

  const removeRow = (rowId) => {
    setRows((prev) => prev.filter((r) => r.rowId !== rowId));
  };

  const rowSubtotal = (r) => {
    const u = UNIT_INFO[r.unit] || UNIT_INFO.un;
    const qty = Math.max(0, +r.qty || 0);
    const unitPrice = Math.max(0, +r.pricePerUnit || 0) / u.priceFactor;
    return +(qty * unitPrice).toFixed(2);
  };

  const validRows = rows.filter((r) => +r.qty > 0);
  const autoTotal = +validRows.reduce((acc, r) => acc + rowSubtotal(r), 0).toFixed(2);
  const finalExpense = registerExpense
    ? customTotal !== ''
      ? Math.max(0, +customTotal || 0)
      : autoTotal
    : 0;

  const commitBulk = (impact) => {
    updateState((prev) => {
      const nextIngs = prev.ings.map((i) => ({ ...i }));
      const shopIdsToClear = new Set();
      const summaryNames = [];
      const restockItems = [];

      validRows.forEach((r) => {
        const u = UNIT_INFO[r.unit] || UNIT_INFO.un;
        const qty = Math.max(0, +r.qty || 0);
        const unitPrice = Math.max(0, +r.pricePerUnit || 0) / u.priceFactor;
        if (r.fromShopId) shopIdsToClear.add(r.fromShopId);
        summaryNames.push(`${r.name} (${formatQty(qty, r.unit)})`);

        const existing = r.itemId ? nextIngs.find((i) => i.id === r.itemId) : null;
        if (existing) {
          existing.stock = +((existing.stock || 0) + qty).toFixed(2);
          if (unitPrice > 0) existing.price = unitPrice;
          if (r.exp) existing.exp = r.exp;
          restockItems.push({
            id: existing.id,
            name: existing.name,
            qty,
            unit: existing.unit || r.unit || 'un',
          });
        } else {
          const newId = 'i' + uid();
          nextIngs.push({
            id: newId,
            name: r.name,
            kind: r.kind || 'ing',
            unit: r.unit || 'un',
            price: unitPrice,
            stock: qty,
            min: 0,
            exp: r.exp || '',
          });
          restockItems.push({
            id: newId,
            name: r.name,
            qty,
            unit: r.unit || 'un',
          });
        }
      });

      const nextFin = [...(prev.fin || [])];
      let nextCaja = prev.caja || { asignado: 0, disponible: 0 };

      if (finalExpense > 0) {
        const concept =
          note.trim() ||
          `Re-stock (${validRows.length}): ${summaryNames.slice(0, 3).join(', ')}${
            summaryNames.length > 3 ? '…' : ''
          }`;
        nextFin.push({
          id: uid(),
          date: date || today(),
          ts: Date.now(),
          type: 'out',
          cost: 'variable',
          concept,
          amount: finalExpense,
          payMethod,
          fromCaja: impact?.fromCaja || 0,
          restockItems,
        });
        if (impact?.fromCaja > 0) {
          nextCaja = { ...nextCaja, disponible: impact.newCaja };
        }
      }

      return {
        ...prev,
        ings: nextIngs,
        fin: nextFin,
        caja: nextCaja,
        shoppingList: (prev.shoppingList || []).filter((s) => !shopIdsToClear.has(s.id)),
      };
    });

    setCajaWarn(null);
    showToast(`+${validRows.length} ítems sumados al inventario`);
    onDone?.();
  };

  const handleConfirm = () => {
    if (!validRows.length) return showToast('Agrega al menos un ítem con cantidad mayor a 0');

    if (finalExpense > 0) {
      const impact = calcCajaImpact(finalExpense, 'gen', state);
      if (impact.needsWarning) {
        setCajaWarn({ impact, amount: finalExpense });
        return;
      }
      commitBulk(impact);
    } else {
      commitBulk(null);
    }
  };

  const sortedIngs = [...state.ings].sort((a, b) => a.name.localeCompare(b.name));
  const shopCount = (state.shoppingList || []).length;

  return (
    <div>
      <h1 className="page-title long">Compra en lote</h1>
      <p className="page-sub">
        Llena tu inventario de una sola vez con cantidades, vencimiento opcional y un solo gasto.
      </p>

      {/* Controles para agregar ítems */}
      <div className="card compact-card">
        <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
          {shopCount > 0 && (
            <button type="button" className="btn ghost sm" onClick={loadFromShoppingList}>
              <ShoppingCart size={15} /> Traer Lista de compras ({shopCount})
            </button>
          )}
          <button type="button" className="btn ghost sm" onClick={() => setNewOpen(true)}>
            <Plus size={15} /> Producto nuevo
          </button>
        </div>

        <SearchSelect
          mode="action"
          placeholder="+ Buscar producto de tu inventario..."
          options={sortedIngs.map((i) => ({
            value: i.id,
            label: i.name,
            sub: `stock: ${formatQty(i.stock, i.unit)}`,
          }))}
          onChange={(val) => addExisting(val)}
        />
      </div>

      {/* Lista de productos a comprar */}
      {rows.length === 0 ? (
        <div className="card">
          <p className="page-sub" style={{ margin: 0 }}>
            Selecciona productos arriba o tráelos desde tu Lista de compras para empezar.
          </p>
        </div>
      ) : (
        <div className="card compact-card">
          {rows.map((r) => {
            const u = UNIT_INFO[r.unit] || UNIT_INFO.un;
            const sub = rowSubtotal(r);
            return (
              <div key={r.rowId} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
                <div className="editor-line" style={{ padding: 0, borderBottom: 0 }}>
                  <div className="el-nm">
                    <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--ink)' }}>{r.name}</div>
                    {!r.itemId && <span className="tag warn">Nuevo</span>}
                  </div>
                  <div className="input-unit el-qty">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="Cant."
                      value={r.qty}
                      onChange={(e) => updateRow(r.rowId, 'qty', e.target.value)}
                    />
                    <span className="u-suf">{r.unit}</span>
                  </div>
                  <div className="input-unit has-prefix el-prc">
                    <span className="u-pre">S/</span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="Precio"
                      value={r.pricePerUnit}
                      onChange={(e) => updateRow(r.rowId, 'pricePerUnit', e.target.value)}
                    />
                    <span className="u-suf">/{u.priceUnit}</span>
                  </div>
                  <div className="el-act" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span className="el-sub" style={{ fontWeight: 600, fontSize: 13, color: 'var(--ink)' }}>
                      {money(sub)}
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 28, height: 28 }}
                      onClick={() => removeRow(r.rowId)}
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>

                {/* Vencimiento opcional para el insumo comprado */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                  <span style={{ fontSize: 11.5, color: 'var(--mut)', display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}>
                    <Clock size={12} /> Vence (opc.):
                  </span>
                  <input
                    type="date"
                    value={r.exp || ''}
                    onChange={(e) => updateRow(r.rowId, 'exp', e.target.value)}
                    style={{ maxWidth: 185, height: 34, minHeight: 34, padding: '4px 8px' }}
                  />
                  {r.exp && (
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 24, height: 24 }}
                      onClick={() => updateRow(r.rowId, 'exp', '')}
                      title="Quitar fecha"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Opciones de gasto */}
      {rows.length > 0 && (
        <div className="card compact-card">
          <label className="chk-row" style={{ marginTop: 0 }}>
            <input
              type="checkbox"
              checked={registerExpense}
              onChange={(e) => setRegisterExpense(e.target.checked)}
            />
            <span>Registrar como gasto / re-stock en Finanzas</span>
          </label>

          {registerExpense && (
            <>
              <div className="grid-2" style={{ marginTop: 8 }}>
                <label className="field-label">
                  Total pagado (S/) — auto: {money(autoTotal)}
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder={autoTotal.toFixed(2)}
                    value={customTotal}
                    onChange={(e) => setCustomTotal(e.target.value)}
                  />
                </label>
                <label className="field-label">
                  Fecha
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </label>
              </div>

              <div className="chips" style={{ marginTop: 4 }}>
                {PAY_METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`chip ${payMethod === m ? 'on' : ''}`}
                    onClick={() => setPayMethod(m)}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <label className="field-label" style={{ marginBottom: 0 }}>
                Nota (opcional)
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ej. Compras en mercado mayorista"
                />
              </label>
            </>
          )}
        </div>
      )}

      {/* Barra inferior fija */}
      {validRows.length > 0 && (
        <div className="sticky-bar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>{validRows.length} producto(s)</div>
            <strong style={{ fontSize: 16.5 }}>Total: {money(finalExpense || autoTotal)}</strong>
          </div>
          <button className="btn sm" onClick={handleConfirm}>
            <Check size={16} /> Guardar re-stock
          </button>
        </div>
      )}

      {/* Modal Producto Nuevo */}
      {newOpen && (
        <div className="modal-backdrop" onClick={() => setNewOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Producto nuevo para la compra</h3>
              <button className="icon-btn" onClick={() => setNewOpen(false)}><X size={18} /></button>
            </div>
            <form onSubmit={addNewProduct}>
              <label className="field-label">
                Nombre
                <input
                  value={newForm.name}
                  onChange={(e) => setNewForm({ ...newForm, name: e.target.value })}
                  placeholder="Ej. Esencia de vainilla"
                  required
                />
              </label>
              <div className="grid-2">
                <label className="field-label">
                  Tipo
                  <select value={newForm.kind} onChange={(e) => setNewForm({ ...newForm, kind: e.target.value })}>
                    <option value="ing">Ingrediente</option>
                    <option value="pack">Empaque</option>
                  </select>
                </label>
                <label className="field-label">
                  Unidad
                  <select value={newForm.unit} onChange={(e) => setNewForm({ ...newForm, unit: e.target.value })}>
                    <option value="g">Gramos (g)</option>
                    <option value="ml">Mililitros (ml)</option>
                    <option value="un">Unidades (un)</option>
                    <option value="cm">Centímetros (cm)</option>
                  </select>
                </label>
              </div>
              <div className="grid-2">
                <label className="field-label">
                  Cantidad ({newForm.unit})
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={newForm.qty}
                    onChange={(e) => setNewForm({ ...newForm, qty: e.target.value })}
                    required
                  />
                </label>
                <label className="field-label">
                  Precio por {(UNIT_INFO[newForm.unit] || UNIT_INFO.un).priceUnit} (S/)
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={newForm.pricePerUnit}
                    onChange={(e) => setNewForm({ ...newForm, pricePerUnit: e.target.value })}
                  />
                </label>
              </div>
              <label className="field-label">
                Fecha de vencimiento (opcional)
                <input
                  type="date"
                  value={newForm.exp}
                  onChange={(e) => setNewForm({ ...newForm, exp: e.target.value })}
                />
              </label>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setNewOpen(false)}>Cancelar</button>
                <button type="submit" className="btn sm"><Check size={15} /> Agregar</button>
              </div>
            </form>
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
              Esta compra de <strong>{money(cajaWarn.amount)}</strong> supera tu dinero disponible para operar.
              {cajaWarn.impact.fromCaja > 0 && (
                <> Se tomarán <strong>{money(cajaWarn.impact.fromCaja)}</strong> de tu caja chica (quedará en {money(cajaWarn.impact.newCaja)}).</>
              )}
              {cajaWarn.impact.short > 0 && (
                <> Además, el saldo quedará en negativo por <strong>{money(cajaWarn.impact.short)}</strong>.</>
              )}
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn ghost sm" onClick={() => setCajaWarn(null)}>Cancelar</button>
              <button className="btn sm" onClick={() => commitBulk(cajaWarn.impact)}>Confirmar igual</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
