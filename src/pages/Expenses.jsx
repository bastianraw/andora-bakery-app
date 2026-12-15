import { useEffect, useState } from 'react';
import { Plus, X, Trash2, Check, AlertTriangle, ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import MonthPicker from '../components/MonthPicker';
import { PAY_METHODS, calcCajaImpact, formatQty, money, today, uid, formatDateTime } from '../lib/helpers';

// Obtiene los insumos vinculados a un gasto de re-stock (incluye soporte para registros anteriores)
function getLinkedRestockItems(entry, ings) {
  if (!entry) return [];
  if (Array.isArray(entry.restockItems) && entry.restockItems.length > 0) {
    return entry.restockItems;
  }
  const concept = String(entry.concept || '');
  const prefixMatch = concept.match(/^(?:Re-stock(?:\s*\(\d+\))?|Compra):\s*(.+)$/i);
  if (!prefixMatch) return [];

  const body = prefixMatch[1].replace(/…$/, '');
  const parts = body.split(/,\s*/);
  const found = [];

  parts.forEach((part) => {
    const m = part.trim().match(/^(.+?)\s*\(([\d.,]+)\s*([a-zA-Z]+)\)$/);
    if (!m) return;
    const rawName = m[1].trim().toLowerCase();
    let qty = parseFloat(m[2].replace(',', '.'));
    const parsedUnit = m[3].trim();
    if (!(qty > 0)) return;

    const ing = (ings || []).find((i) => i.name.trim().toLowerCase() === rawName);
    if (!ing) return;

    // Convertir unidades escaladas (kg -> g, L -> ml, m -> cm) si aplica
    if (ing.unit === 'g' && parsedUnit.toLowerCase() === 'kg') qty *= 1000;
    else if (ing.unit === 'ml' && parsedUnit.toLowerCase() === 'l') qty *= 1000;
    else if (ing.unit === 'cm' && parsedUnit.toLowerCase() === 'm') qty *= 100;

    found.push({
      id: ing.id,
      name: ing.name,
      qty: +qty.toFixed(2),
      unit: ing.unit || parsedUnit,
    });
  });

  return found;
}

export default function Expenses({ autoOpen, onAutoOpened }) {
  const { state, updateState, showToast } = useApp();
  const curMonth = today().slice(0, 7);
  const [month, setMonth] = useState(curMonth);
  const [groupMode, setGroupMode] = useState('list'); // list | type
  const [open, setOpen] = useState(false);
  const [cajaWarn, setCajaWarn] = useState(null);

  // Pop-up de detalle y confirmación de borrado
  const [detailExp, setDetailExp] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const [form, setForm] = useState({
    concept: '',
    amount: '',
    date: today(),
    cost: 'variable',
    payMethod: 'Yape',
    source: 'gen',
  });

  useEffect(() => {
    if (autoOpen) {
      openNew();
      onAutoOpened?.();
    }
  }, [autoOpen]);

  const openNew = () => {
    setForm({
      concept: '',
      amount: '',
      date: month === curMonth ? today() : `${month}-01`,
      cost: 'variable',
      payMethod: 'Yape',
      source: 'gen',
    });
    setOpen(true);
  };

  const commitExpense = (amount, impact) => {
    const concept = form.concept.trim() || 'Gasto';
    const dateVal = form.date || today();
    const entry = {
      id: uid(),
      date: dateVal,
      ts: Date.now(),
      type: 'out',
      cost: form.cost,
      concept,
      amount: +amount.toFixed(2),
      payMethod: form.payMethod,
      fromCaja: impact?.fromCaja || 0,
    };

    updateState((prev) => ({
      ...prev,
      fin: [...(prev.fin || []), entry],
      caja:
        impact?.fromCaja > 0
          ? { ...(prev.caja || { asignado: 0, disponible: 0 }), disponible: impact.newCaja }
          : prev.caja,
    }));

    setMonth(dateVal.slice(0, 7));
    setOpen(false);
    setCajaWarn(null);
    showToast('Gasto registrado');
  };

  const handleSave = (e) => {
    e.preventDefault();
    const amount = +form.amount;
    if (!(amount > 0)) return showToast('Escribe un monto válido');

    const impact = calcCajaImpact(amount, form.source, state);
    if (impact.needsWarning) {
      setCajaWarn({ amount, impact });
      return;
    }
    commitExpense(amount, impact);
  };

  const executeDelete = (item) => {
    const linkedItems = getLinkedRestockItems(item, state.ings);

    updateState((prev) => {
      let nextIngs = prev.ings || [];
      if (linkedItems.length > 0) {
        const deductById = new Map();
        linkedItems.forEach((ri) => {
          deductById.set(ri.id, (deductById.get(ri.id) || 0) + (+ri.qty || 0));
        });
        nextIngs = nextIngs.map((ing) => {
          if (!deductById.has(ing.id)) return ing;
          const nextStock = Math.max(0, +((ing.stock || 0) - deductById.get(ing.id)).toFixed(2));
          return { ...ing, stock: nextStock };
        });
      }

      return {
        ...prev,
        ings: nextIngs,
        fin: (prev.fin || []).filter((f) => f.id !== item.id),
        caja:
          item.fromCaja > 0
            ? {
                ...(prev.caja || { asignado: 0, disponible: 0 }),
                disponible: +((prev.caja?.disponible || 0) + item.fromCaja).toFixed(2),
              }
            : prev.caja,
      };
    });

    setConfirmDelete(null);
    setDetailExp(null);
    if (linkedItems.length > 0 && item.fromCaja > 0) {
      showToast('Re-stock eliminado, inventario y caja chica actualizados');
    } else if (linkedItems.length > 0) {
      showToast('Re-stock eliminado y restado del inventario');
    } else if (item.fromCaja > 0) {
      showToast('Gasto eliminado y caja chica restaurada');
    } else {
      showToast('Gasto eliminado');
    }
  };

  const monthFin = (state.fin || []).filter((f) => (f.date || '').startsWith(month));
  const monthExpenses = monthFin
    .filter((f) => f.type === 'out')
    .sort((a, b) => (b.ts || 0) - (a.ts || 0));

  const monthTotal = monthExpenses.reduce((acc, g) => acc + (+g.amount || 0), 0);
  const monthLosses = monthFin
    .filter((f) => f.type === 'loss')
    .reduce((acc, l) => acc + (+l.amount || 0), 0);

  const renderRow = (g) => (
    <button key={g.id} type="button" className="list-row" onClick={() => setDetailExp(g)}>
      <div className="row-main">
        <div className="row-title">{g.concept}</div>
        <div className="row-sub">{formatDateTime(g.date, g.ts)}</div>
        <div className="tag-row">
          {g.cost && <span className="tag">{g.cost === 'fijo' ? 'Fijo' : 'Variable'}</span>}
          {g.payMethod && <span className="tag">{g.payMethod}</span>}
          {g.fromCaja > 0 && <span className="tag warn">Caja chica {money(g.fromCaja)}</span>}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flex: 'none' }}>
        <strong style={{ color: 'var(--bad)', fontSize: 15 }}>−{money(g.amount)}</strong>
        <ChevronRight size={16} color="var(--mut)" />
      </div>
    </button>
  );

  const fijos = monthExpenses.filter((g) => g.cost === 'fijo');
  const variables = monthExpenses.filter((g) => g.cost === 'variable');
  const otros = monthExpenses.filter((g) => g.cost !== 'fijo' && g.cost !== 'variable');

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Gastos</h1>
          <p className="page-sub" style={{ margin: '2px 0 0' }}>Costos fijos, variables y caja chica.</p>
        </div>
        <button className="btn sm" onClick={openNew}>
          <Plus size={16} /> Gasto
        </button>
      </div>

      {/* Tarjeta resumen con MonthPicker integrado */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <span style={{ fontSize: 12.5, color: 'var(--mut)', fontWeight: 600 }}>Gastos del mes</span>
          <MonthPicker value={month} onChange={setMonth} maxMonth={curMonth} />
        </div>
        <div style={{ fontSize: 30, fontWeight: 700, color: 'var(--ink)' }}>{money(monthTotal)}</div>
        <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
          {monthExpenses.length} movimiento{monthExpenses.length === 1 ? '' : 's'}
          {monthLosses > 0 ? ` · más ${money(monthLosses)} en mermas` : ''}
        </div>
      </div>

      <div className="seg-pill" style={{ marginBottom: 12 }}>
        <button type="button" className={groupMode === 'list' ? 'on' : ''} onClick={() => setGroupMode('list')}>
          Por fecha
        </button>
        <button type="button" className={groupMode === 'type' ? 'on' : ''} onClick={() => setGroupMode('type')}>
          Por tipo (Fijo / Variable)
        </button>
      </div>

      {monthExpenses.length === 0 ? (
        <div className="card">
          <p className="page-sub" style={{ margin: 0 }}>Sin gastos registrados en este mes.</p>
        </div>
      ) : groupMode === 'list' ? (
        <div className="list-card">{monthExpenses.map(renderRow)}</div>
      ) : (
        <>
          {fijos.length > 0 && (
            <>
              <div className="set-group-title">
                Costos fijos · {money(fijos.reduce((a, g) => a + (+g.amount || 0), 0))}
              </div>
              <div className="list-card">{fijos.map(renderRow)}</div>
            </>
          )}
          {variables.length > 0 && (
            <>
              <div className="set-group-title">
                Costos variables · {money(variables.reduce((a, g) => a + (+g.amount || 0), 0))}
              </div>
              <div className="list-card">{variables.map(renderRow)}</div>
            </>
          )}
          {otros.length > 0 && (
            <>
              <div className="set-group-title">
                Sin clasificar · {money(otros.reduce((a, g) => a + (+g.amount || 0), 0))}
              </div>
              <div className="list-card">{otros.map(renderRow)}</div>
            </>
          )}
        </>
      )}

      {/* Pop-up Detalle de Gasto */}
      {detailExp && (
        <div className="modal-backdrop" onClick={() => setDetailExp(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Detalle de gasto</h3>
              <button className="icon-btn" onClick={() => setDetailExp(null)}><X size={18} /></button>
            </div>

            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>{detailExp.concept}</div>
              <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
                {formatDateTime(detailExp.date, detailExp.ts)}
              </div>
            </div>

            <div className="sum-row">
              <span style={{ color: 'var(--mut)' }}>Monto</span>
              <strong style={{ color: 'var(--bad)' }}>−{money(detailExp.amount)}</strong>
            </div>
            <div className="sum-row">
              <span style={{ color: 'var(--mut)' }}>Tipo de costo</span>
              <strong>{detailExp.cost === 'fijo' ? 'Costo fijo' : 'Costo variable'}</strong>
            </div>
            <div className="sum-row">
              <span style={{ color: 'var(--mut)' }}>Forma de pago</span>
              <strong>{detailExp.payMethod || 'Sin especificar'}</strong>
            </div>
            {detailExp.fromCaja > 0 && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Tomado de caja chica</span>
                <strong style={{ color: 'var(--warn)' }}>{money(detailExp.fromCaja)}</strong>
              </div>
            )}
            {(() => {
              const linked = getLinkedRestockItems(detailExp, state.ings);
              if (!linked.length) return null;
              return (
                <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
                  <div style={{ fontSize: 12, color: 'var(--mut)', marginBottom: 6 }}>
                    Insumos de este re-stock (se restarán del inventario si eliminas este gasto):
                  </div>
                  {linked.map((ri, idx) => (
                    <div key={`${ri.id}-${idx}`} className="sum-row" style={{ padding: '4px 0' }}>
                      <span>{ri.name}</span>
                      <strong>{formatQty(ri.qty, ri.unit)}</strong>
                    </div>
                  ))}
                </div>
              );
            })()}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 16 }}>
              <button type="button" className="btn danger sm" onClick={() => setConfirmDelete(detailExp)}>
                <Trash2 size={14} /> Eliminar
              </button>
              <button type="button" className="btn ghost sm" onClick={() => setDetailExp(null)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmación segura antes de eliminar gasto */}
      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--bad)' }}>
                <AlertTriangle size={18} /> Eliminar gasto
              </h3>
              <button className="icon-btn" onClick={() => setConfirmDelete(null)}><X size={18} /></button>
            </div>
            <p style={{ fontSize: 13.5, marginTop: 0, color: 'var(--ink-soft)' }}>
              ¿Seguro que deseas eliminar <strong>{confirmDelete.concept}</strong> ({money(confirmDelete.amount)})? Esta acción no se puede deshacer.
              {confirmDelete.fromCaja > 0 && ' El monto descontado de tu caja chica será restaurado.'}
              {getLinkedRestockItems(confirmDelete, state.ings).length > 0 && ' También se restarán del inventario las cantidades agregadas en este re-stock.'}
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
              <button type="button" className="btn ghost sm" onClick={() => setConfirmDelete(null)}>Cancelar</button>
              <button type="button" className="btn danger sm" onClick={() => executeDelete(confirmDelete)}>
                <Trash2 size={14} /> Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Registrar gasto</h3>
              <button className="icon-btn" onClick={() => setOpen(false)}><X size={18} /></button>
            </div>

            <form onSubmit={handleSave}>
              <label className="field-label">
                Descripción
                <input
                  value={form.concept}
                  onChange={(e) => setForm({ ...form, concept: e.target.value })}
                  placeholder="Ej. Gas, luz, delivery, empaques..."
                  required
                />
              </label>

              <div className="grid-2">
                <label className="field-label">
                  Monto (S/)
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="0.00"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    required
                  />
                </label>
                <label className="field-label">
                  Fecha
                  <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
                </label>
              </div>

              <div className="seg-pill" style={{ marginTop: 4 }}>
                <button
                  type="button"
                  className={form.cost === 'variable' ? 'on' : ''}
                  onClick={() => setForm({ ...form, cost: 'variable' })}
                >
                  Costo variable
                </button>
                <button
                  type="button"
                  className={form.cost === 'fijo' ? 'on' : ''}
                  onClick={() => setForm({ ...form, cost: 'fijo' })}
                >
                  Costo fijo
                </button>
              </div>

              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 12, color: 'var(--mut)', marginBottom: 5 }}>Forma de pago</div>
                <div className="chips" style={{ paddingBottom: 2, marginBottom: 0 }}>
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
              </div>

              <label className="field-label">
                Pagado desde
                <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
                  <option value="gen">Disponible para operar</option>
                  <option value="caja">
                    Fondo de caja chica (disponible: {money(state.caja?.disponible || 0)})
                  </option>
                </select>
              </label>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setOpen(false)}>Cancelar</button>
                <button type="submit" className="btn sm"><Check size={15} /> Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {cajaWarn && (
        <div className="modal-backdrop" onClick={() => setCajaWarn(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--warn)' }}>
                <AlertTriangle size={19} /> Aviso de caja chica
              </h3>
            </div>
            <p style={{ fontSize: 14, marginTop: 0 }}>
              Este gasto de <strong>{money(cajaWarn.amount)}</strong>{' '}
              {form.source === 'caja'
                ? 'se descontará de tu fondo de caja chica.'
                : 'supera tu dinero disponible para operar.'}
              {cajaWarn.impact.fromCaja > 0 && (
                <> Se tomarán <strong>{money(cajaWarn.impact.fromCaja)}</strong> de tu caja chica (quedará en {money(cajaWarn.impact.newCaja)}).</>
              )}
              {cajaWarn.impact.short > 0 && (
                <> Además, el saldo total quedará en negativo por <strong>{money(cajaWarn.impact.short)}</strong>.</>
              )}
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn ghost sm" onClick={() => setCajaWarn(null)}>Cancelar</button>
              <button className="btn sm" onClick={() => commitExpense(cajaWarn.amount, cajaWarn.impact)}>
                Confirmar gasto
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
