import { useState } from 'react';
import { Plus, X, Trash2, Check, ChevronRight, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import MonthPicker from '../components/MonthPicker';
import { calcRecipe, formatQty, money, today, uid, formatDateTime } from '../lib/helpers';

const REASONS = ['Vencido', 'Rotura', 'Error de preparación'];

export default function Losses() {
  const { state, updateState, showToast } = useApp();
  const curMonth = today().slice(0, 7);
  const [month, setMonth] = useState(curMonth);
  const [open, setOpen] = useState(false);

  // Pop-up de detalle y confirmación de borrado
  const [detailLoss, setDetailLoss] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const [form, setForm] = useState({
    target: '',
    mode: 'part',
    qty: '',
    reason: 'Vencido',
    date: today(),
    note: '',
  });

  const finishedWithStock = (state.recipes || []).filter((r) => (r.pt || 0) > 0);
  const ingsWithStock = (state.ings || []).filter((i) => (i.stock || 0) > 0);

  const getTargetInfo = (val) => {
    const [kind, id] = (val || ':').split(':');
    if (kind === 'p') {
      const r = state.recipes.find((x) => x.id === id);
      if (!r) return null;
      const c = calcRecipe(r, state.ings);
      return {
        kind: 'p',
        id: r.id,
        name: r.name,
        stock: r.pt || 0,
        unit: r.mode === 'mold' ? 'molde(s)' : 'un',
        unitCost: c.costUnit,
      };
    }
    if (kind === 'i') {
      const item = state.ings.find((x) => x.id === id);
      if (!item) return null;
      return {
        kind: 'i',
        id: item.id,
        name: item.name,
        stock: item.stock || 0,
        unit: item.unit || 'un',
        unitCost: item.price || 0,
      };
    }
    return null;
  };

  const openNew = () => {
    const first = finishedWithStock[0]
      ? `p:${finishedWithStock[0].id}`
      : ingsWithStock[0]
      ? `i:${ingsWithStock[0].id}`
      : '';

    if (!first) return showToast('No hay artículos con stock para registrar merma');

    setForm({
      target: first,
      mode: 'part',
      qty: '',
      reason: 'Vencido',
      date: month === curMonth ? today() : `${month}-01`,
      note: '',
    });
    setOpen(true);
  };

  const info = getTargetInfo(form.target);
  const qtyNum = info ? (form.mode === 'all' ? info.stock : Math.max(0, +form.qty || 0)) : 0;
  const estLoss = info ? +(qtyNum * info.unitCost).toFixed(2) : 0;

  const handleSave = (e) => {
    e.preventDefault();
    if (!info) return showToast('Selecciona un artículo');
    if (!(qtyNum > 0)) return showToast('Escribe una cantidad válida');
    if (qtyNum > info.stock + 1e-6) return showToast('La cantidad supera el stock disponible');

    const dateVal = form.date || today();
    const noteTxt = form.note.trim();
    const concept = `Merma: ${info.name} (${formatQty(qtyNum, info.unit)} · ${form.reason})${
      noteTxt ? ` — ${noteTxt}` : ''
    }`;

    updateState((prev) => ({
      ...prev,
      recipes:
        info.kind === 'p'
          ? prev.recipes.map((r) =>
              r.id === info.id ? { ...r, pt: Math.max(0, +(r.pt - qtyNum).toFixed(2)) } : r
            )
          : prev.recipes,
      ings:
        info.kind === 'i'
          ? prev.ings.map((i) =>
              i.id === info.id ? { ...i, stock: Math.max(0, +(i.stock - qtyNum).toFixed(2)) } : i
            )
          : prev.ings,
      fin: [
        ...(prev.fin || []),
        {
          id: uid(),
          date: dateVal,
          ts: Date.now(),
          type: 'loss',
          concept,
          amount: estLoss,
          ls: { k: info.kind, id: info.id, name: info.name, q: qtyNum, unit: info.unit, r: form.reason, note: noteTxt },
        },
      ],
    }));

    setMonth(dateVal.slice(0, 7));
    setOpen(false);
    showToast('Merma registrada y stock descontado');
  };

  const executeDelete = (entry) => {
    updateState((prev) => {
      let nextRecipes = prev.recipes;
      let nextIngs = prev.ings;
      if (entry.ls) {
        if (entry.ls.k === 'p') {
          nextRecipes = prev.recipes.map((r) =>
            r.id === entry.ls.id ? { ...r, pt: +((r.pt || 0) + entry.ls.q).toFixed(2) } : r
          );
        } else {
          nextIngs = prev.ings.map((i) =>
            i.id === entry.ls.id ? { ...i, stock: +((i.stock || 0) + entry.ls.q).toFixed(2) } : i
          );
        }
      }
      return {
        ...prev,
        recipes: nextRecipes,
        ings: nextIngs,
        fin: (prev.fin || []).filter((f) => f.id !== entry.id),
      };
    });
    setConfirmDelete(null);
    setDetailLoss(null);
    showToast('Merma eliminada y stock restaurado');
  };

  const monthLosses = (state.fin || [])
    .filter((f) => f.type === 'loss' && (f.date || '').startsWith(month))
    .sort((a, b) => (b.ts || 0) - (a.ts || 0));

  const monthTotal = monthLosses.reduce((acc, l) => acc + (+l.amount || 0), 0);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Mermas</h1>
          <p className="page-sub" style={{ margin: '2px 0 0' }}>Pérdidas por vencimiento, rotura o preparación.</p>
        </div>
        <button className="btn sm" onClick={openNew}>
          <Plus size={16} /> Merma
        </button>
      </div>

      {/* Tarjeta resumen con MonthPicker integrado */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <span style={{ fontSize: 12.5, color: 'var(--mut)', fontWeight: 600 }}>Mermas del mes</span>
          <MonthPicker value={month} onChange={setMonth} maxMonth={curMonth} />
        </div>
        <div style={{ fontSize: 30, fontWeight: 700, color: 'var(--warn)' }}>{money(monthTotal)}</div>
        <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
          {monthLosses.length} registro{monthLosses.length === 1 ? '' : 's'}
        </div>
      </div>

      <div className="list-card">
        {monthLosses.length === 0 ? (
          <p className="page-sub" style={{ padding: 16, margin: 0 }}>Sin mermas registradas en este mes.</p>
        ) : (
          monthLosses.map((l) => (
            <button key={l.id} type="button" className="list-row" onClick={() => setDetailLoss(l)}>
              <div className="row-main">
                <div className="row-title">{l.concept}</div>
                <div className="row-sub">{formatDateTime(l.date, l.ts)}</div>
                <div className="tag-row">
                  {l.ls?.r && <span className="tag warn">{l.ls.r}</span>}
                  {l.auto && <span className="tag">Automática</span>}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, flex: 'none' }}>
                <strong style={{ color: 'var(--bad)', fontSize: 15 }}>−{money(l.amount)}</strong>
                <ChevronRight size={16} color="var(--mut)" />
              </div>
            </button>
          ))
        )}
      </div>

      {/* Pop-up Detalle de Merma */}
      {detailLoss && (
        <div className="modal-backdrop" onClick={() => setDetailLoss(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Detalle de merma</h3>
              <button className="icon-btn" onClick={() => setDetailLoss(null)}><X size={18} /></button>
            </div>

            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>{detailLoss.concept}</div>
              <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
                {formatDateTime(detailLoss.date, detailLoss.ts)}
              </div>
            </div>

            <div className="sum-row">
              <span style={{ color: 'var(--mut)' }}>Pérdida estimada</span>
              <strong style={{ color: 'var(--bad)' }}>−{money(detailLoss.amount)}</strong>
            </div>
            {detailLoss.ls?.k && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Tipo</span>
                <strong>{detailLoss.ls.k === 'p' ? 'Producto terminado' : 'Ingrediente / empaque'}</strong>
              </div>
            )}
            {detailLoss.ls?.q > 0 && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Cantidad descontada</span>
                <strong>{formatQty(detailLoss.ls.q, detailLoss.ls.unit || 'un')}</strong>
              </div>
            )}
            {detailLoss.ls?.r && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Motivo</span>
                <strong>{detailLoss.ls.r}</strong>
              </div>
            )}
            {detailLoss.ls?.note && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Nota</span>
                <strong>{detailLoss.ls.note}</strong>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 16 }}>
              <button type="button" className="btn danger sm" onClick={() => setConfirmDelete(detailLoss)}>
                <Trash2 size={14} /> Eliminar
              </button>
              <button type="button" className="btn ghost sm" onClick={() => setDetailLoss(null)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmación segura antes de eliminar merma */}
      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--bad)' }}>
                <AlertTriangle size={18} /> Eliminar merma
              </h3>
              <button className="icon-btn" onClick={() => setConfirmDelete(null)}><X size={18} /></button>
            </div>
            <p style={{ fontSize: 13.5, marginTop: 0, color: 'var(--ink-soft)' }}>
              ¿Seguro que deseas eliminar este registro de merma? Esta acción no se puede deshacer y el stock descontado volverá a tu inventario.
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
              <h3>Registrar merma</h3>
              <button className="icon-btn" onClick={() => setOpen(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleSave}>
              <label className="field-label">
                Artículo con stock
                <select value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })}>
                  {finishedWithStock.length > 0 && (
                    <optgroup label="Productos terminados">
                      {finishedWithStock.map((r) => (
                        <option key={r.id} value={`p:${r.id}`}>
                          {r.name} — stock: {r.pt}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {ingsWithStock.length > 0 && (
                    <optgroup label="Ingredientes y empaques">
                      {ingsWithStock.map((i) => (
                        <option key={i.id} value={`i:${i.id}`}>
                          {i.name} — stock: {formatQty(i.stock, i.unit)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </label>

              <div className="seg-pill" style={{ marginTop: 4 }}>
                <button
                  type="button"
                  className={form.mode === 'part' ? 'on' : ''}
                  onClick={() => setForm({ ...form, mode: 'part' })}
                >
                  Solo una parte
                </button>
                <button
                  type="button"
                  className={form.mode === 'all' ? 'on' : ''}
                  onClick={() => setForm({ ...form, mode: 'all' })}
                >
                  Todo el stock
                </button>
              </div>

              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 12, color: 'var(--mut)', marginBottom: 5 }}>Motivo</div>
                <div className="chips" style={{ paddingBottom: 2, marginBottom: 0 }}>
                  {REASONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      className={`chip ${form.reason === r ? 'on' : ''}`}
                      onClick={() => setForm({ ...form, reason: r })}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid-2">
                <label className="field-label">
                  Cantidad ({info?.unit || ''})
                  <input
                    type="number"
                    step="any"
                    min="0"
                    disabled={form.mode === 'all'}
                    value={form.mode === 'all' ? info?.stock || 0 : form.qty}
                    onChange={(e) => setForm({ ...form, qty: e.target.value })}
                    placeholder={info ? `Máx ${info.stock}` : '0'}
                  />
                </label>
                <label className="field-label">
                  Pérdida estimada
                  <input readOnly value={money(estLoss)} />
                </label>
              </div>

              <div className="grid-2">
                <label className="field-label">
                  Fecha
                  <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
                </label>
                <label className="field-label">
                  Nota (opcional)
                  <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Ej. Se quemó lote" />
                </label>
              </div>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setOpen(false)}>Cancelar</button>
                <button type="submit" className="btn sm"><Check size={15} /> Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
