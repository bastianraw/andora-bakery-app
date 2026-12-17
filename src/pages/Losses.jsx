import { useState } from 'react';
import { Plus, X, Trash2, Check, ChevronRight, AlertTriangle, FlaskConical } from 'lucide-react';
import { useApp } from '../context/AppContext';
import MonthPicker from '../components/MonthPicker';
import SearchSelect from '../components/SearchSelect';
import {
  calcRecipe,
  expandRecipeRequirements,
  formatQty,
  money,
  today,
  uid,
  formatDateTime,
} from '../lib/helpers';

const REASONS = ['Vencido', 'Rotura', 'Error de preparación', 'Prueba de receta'];
const TEST_FRACTIONS = [0.25, 0.5, 1];

export default function Losses() {
  const { state, updateState, showToast } = useApp();
  const curMonth = today().slice(0, 7);
  const [month, setMonth] = useState(curMonth);
  const [open, setOpen] = useState(false);

  // Pop-up de detalle y confirmación de borrado
  const [detailLoss, setDetailLoss] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const [lossType, setLossType] = useState('item'); // 'item' | 'recipeTest'

  const [form, setForm] = useState({
    target: '',
    mode: 'part',
    qty: '',
    reason: 'Vencido',
    date: today(),
    note: '',
  });

  const [testForm, setTestForm] = useState({
    rid: '',
    batches: '0.5',
    date: today(),
    note: '',
  });

  const finishedWithStock = (state.recipes || []).filter((r) => (r.pt || 0) > 0);
  const ingsWithStock = (state.ings || []).filter((i) => (i.stock || 0) > 0);

  const itemOptions = [
    ...finishedWithStock.map((r) => ({
      value: `p:${r.id}`,
      label: r.name,
      sub: `Producido · stock: ${r.pt}`,
      group: 'Productos terminados',
    })),
    ...ingsWithStock
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((i) => ({
        value: `i:${i.id}`,
        label: i.name,
        sub: `stock: ${formatQty(i.stock, i.unit)}`,
        group: 'Ingredientes y empaques',
      })),
  ];

  const getTargetInfo = (val) => {
    const [kind, id] = (val || ':').split(':');
    if (kind === 'p') {
      const r = state.recipes.find((x) => x.id === id);
      if (!r) return null;
      const c = calcRecipe(r, state.ings, {}, state.recipes);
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
    const first = itemOptions[0]?.value || '';
    const hasRecipes = (state.recipes || []).length > 0;
    if (!first && !hasRecipes) {
      return showToast('No hay artículos con stock ni recetas para registrar merma');
    }

    const defaultDate = month === curMonth ? today() : `${month}-01`;
    setLossType(first ? 'item' : 'recipeTest');
    setForm({
      target: first,
      mode: 'part',
      qty: '',
      reason: 'Vencido',
      date: defaultDate,
      note: '',
    });
    setTestForm({
      rid: state.recipes[0]?.id || '',
      batches: '0.5',
      date: defaultDate,
      note: '',
    });
    setOpen(true);
  };

  // Cálculo para artículo suelto
  const info = getTargetInfo(form.target);
  const qtyNum = info ? (form.mode === 'all' ? info.stock : Math.max(0, +form.qty || 0)) : 0;
  const estLoss = info ? +(qtyNum * info.unitCost).toFixed(2) : 0;

  // Cálculo para prueba de receta completa
  const testRecipe = (state.recipes || []).find((r) => r.id === testForm.rid) || null;
  const testBatches = Math.max(0, +testForm.batches || 0);
  const testIngList = [];
  let testEstLoss = 0;
  if (testRecipe && testBatches > 0) {
    const reqMap = expandRecipeRequirements(testRecipe, testBatches, state.recipes, false);
    reqMap.forEach((need, ingId) => {
      const ing = state.ings.find((x) => x.id === ingId);
      if (!ing) return;
      const qty = +need.toFixed(2);
      const cost = qty * (+ing.price || 0);
      testEstLoss += cost;
      testIngList.push({
        id: ing.id,
        name: ing.name,
        qty,
        unit: ing.unit || 'un',
        have: +ing.stock || 0,
      });
    });
    testEstLoss = +testEstLoss.toFixed(2);
  }

  const handleSave = (e) => {
    e.preventDefault();

    if (lossType === 'recipeTest') {
      if (!testRecipe) return showToast('Selecciona una receta');
      if (!(testBatches > 0)) return showToast('Escribe una fracción de lote mayor a 0');
      if (testIngList.length === 0) return showToast('Esta receta no tiene ingredientes registrados');

      const dateVal = testForm.date || today();
      const noteTxt = testForm.note.trim();
      const concept = `Prueba de receta: ${testRecipe.name} (${testBatches} lote)${
        noteTxt ? ` — ${noteTxt}` : ''
      }`;

      updateState((prev) => {
        const deductMap = new Map();
        testIngList.forEach((u) => {
          deductMap.set(u.id, (deductMap.get(u.id) || 0) + u.qty);
        });

        // Guardar lo realmente descontado para devolver exacto si se elimina la merma
        const actualDeducted = [];
        const nextIngs = (prev.ings || []).map((ing) => {
          if (!deductMap.has(ing.id)) return ing;
          const curStock = +ing.stock || 0;
          const used = Math.min(curStock, deductMap.get(ing.id));
          actualDeducted.push({
            id: ing.id,
            name: ing.name,
            qty: +used.toFixed(2),
            unit: ing.unit || 'un',
          });
          return { ...ing, stock: Math.max(0, +(curStock - used).toFixed(2)) };
        });

        return {
          ...prev,
          ings: nextIngs,
          fin: [
            ...(prev.fin || []),
            {
              id: uid(),
              date: dateVal,
              ts: Date.now(),
              type: 'loss',
              concept,
              amount: testEstLoss,
              ls: {
                k: 'r',
                id: testRecipe.id,
                name: testRecipe.name,
                q: testBatches,
                unit: 'lote',
                r: 'Prueba de receta',
                note: noteTxt,
                usedIngs: actualDeducted,
              },
            },
          ],
        };
      });

      setMonth(dateVal.slice(0, 7));
      setOpen(false);
      showToast('Prueba de receta registrada e insumos descontados');
      return;
    }

    if (!info) return showToast('Selecciona un artículo');
    if (!(qtyNum > 0)) return showToast('Escribe una cantidad válida');
    if (qtyNum > info.stock + 1e-6) return showToast('La cantidad supera el stock disponible');

    const dateVal = form.date || today();
    const noteTxt = form.note.trim();
    const prefix = form.reason === 'Prueba de receta' ? 'Prueba' : 'Merma';
    const concept = `${prefix}: ${info.name} (${formatQty(qtyNum, info.unit)} · ${form.reason})${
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
          ls: {
            k: info.kind,
            id: info.id,
            name: info.name,
            q: qtyNum,
            unit: info.unit,
            r: form.reason,
            note: noteTxt,
          },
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
        if (entry.ls.k === 'r' && Array.isArray(entry.ls.usedIngs)) {
          const refundMap = new Map();
          entry.ls.usedIngs.forEach((u) => {
            refundMap.set(u.id, (refundMap.get(u.id) || 0) + (+u.qty || 0));
          });
          nextIngs = prev.ings.map((i) =>
            refundMap.has(i.id)
              ? { ...i, stock: +((i.stock || 0) + refundMap.get(i.id)).toFixed(2) }
              : i
          );
        } else if (entry.ls.k === 'p') {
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
          <p className="page-sub" style={{ margin: '2px 0 0' }}>Vencimientos, roturas, errores y pruebas de receta.</p>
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
          monthLosses.map((l) => {
            const isTest = l.ls?.r === 'Prueba de receta';
            return (
              <button key={l.id} type="button" className="list-row" onClick={() => setDetailLoss(l)}>
                <div className="row-main">
                  <div className="row-title">{l.concept}</div>
                  <div className="row-sub">{formatDateTime(l.date, l.ts)}</div>
                  <div className="tag-row">
                    {l.ls?.r && (
                      <span
                        className={`tag ${isTest ? 'lime' : 'warn'}`}
                        style={isTest ? { display: 'inline-flex', alignItems: 'center', gap: 3 } : undefined}
                      >
                        {isTest && <FlaskConical size={10} />}
                        {l.ls.r}
                      </span>
                    )}
                    {l.auto && <span className="tag">Automática</span>}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flex: 'none' }}>
                  <strong style={{ color: 'var(--bad)', fontSize: 15 }}>−{money(l.amount)}</strong>
                  <ChevronRight size={16} color="var(--mut)" />
                </div>
              </button>
            );
          })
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
              <span style={{ color: 'var(--mut)' }}>Costo / pérdida estimada</span>
              <strong style={{ color: 'var(--bad)' }}>−{money(detailLoss.amount)}</strong>
            </div>
            {detailLoss.ls?.k && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Tipo</span>
                <strong>
                  {detailLoss.ls.k === 'r'
                    ? 'Prueba de receta completa'
                    : detailLoss.ls.k === 'p'
                    ? 'Producto terminado'
                    : 'Ingrediente / empaque'}
                </strong>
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
            {Array.isArray(detailLoss.ls?.usedIngs) && detailLoss.ls.usedIngs.length > 0 && (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
                <div style={{ fontSize: 12, color: 'var(--mut)', marginBottom: 6 }}>
                  Insumos descontados en esta prueba:
                </div>
                {detailLoss.ls.usedIngs.map((u, idx) => (
                  <div key={`${u.id}-${idx}`} className="sum-row" style={{ padding: '4px 0', fontSize: 13 }}>
                    <span>{u.name}</span>
                    <strong>{formatQty(u.qty, u.unit)}</strong>
                  </div>
                ))}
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

            <div className="seg-pill" style={{ marginTop: 0, marginBottom: 12 }}>
              <button
                type="button"
                className={lossType === 'item' ? 'on' : ''}
                onClick={() => setLossType('item')}
              >
                Artículo / Insumo
              </button>
              <button
                type="button"
                className={lossType === 'recipeTest' ? 'on' : ''}
                onClick={() => setLossType('recipeTest')}
              >
                Prueba de receta
              </button>
            </div>

            <form onSubmit={handleSave}>
              {lossType === 'item' ? (
                <>
                  <div className="field-label">
                    Artículo con stock
                    <SearchSelect
                      style={{ marginTop: 3 }}
                      value={form.target}
                      placeholder="Buscar producto o insumo..."
                      options={itemOptions}
                      onChange={(val) => setForm({ ...form, target: val })}
                    />
                  </div>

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
                </>
              ) : (
                <>
                  <p className="page-sub" style={{ marginTop: 0, marginBottom: 10, fontSize: 12.5 }}>
                    Descuenta de golpe los ingredientes usados en una prueba de receta sin sumar stock para venta.
                  </p>

                  <div className="field-label">
                    Receta probada
                    <SearchSelect
                      style={{ marginTop: 3 }}
                      value={testForm.rid}
                      placeholder="Buscar receta..."
                      options={(state.recipes || []).map((r) => ({
                        value: r.id,
                        label: r.name,
                        sub: `rinde ${r.units} ${r.mode === 'mold' ? 'molde(s)' : 'un.'}`,
                      }))}
                      onChange={(val) => setTestForm({ ...testForm, rid: val })}
                    />
                  </div>

                  <div style={{ marginBottom: 8 }}>
                    <div style={{ fontSize: 12, color: 'var(--mut)', marginBottom: 5 }}>Fracción del lote probado</div>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                      {TEST_FRACTIONS.map((f) => (
                        <button
                          key={f}
                          type="button"
                          className={`chip ${(+testForm.batches || 0) === f ? 'on' : ''}`}
                          onClick={() => setTestForm({ ...testForm, batches: String(f) })}
                        >
                          {f === 0.25 ? '¼ lote' : f === 0.5 ? '½ lote' : '1 lote'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid-2">
                    <label className="field-label">
                      Lotes (editable)
                      <input
                        type="number"
                        step="any"
                        min="0.05"
                        value={testForm.batches}
                        onChange={(e) => setTestForm({ ...testForm, batches: e.target.value })}
                        required
                      />
                    </label>
                    <label className="field-label">
                      Costo estimado
                      <input readOnly value={money(testEstLoss)} />
                    </label>
                  </div>

                  {testIngList.length > 0 && (
                    <div
                      style={{
                        background: 'var(--field)',
                        borderRadius: 10,
                        padding: '8px 10px',
                        marginBottom: 10,
                        maxHeight: 130,
                        overflowY: 'auto',
                        fontSize: 12.5,
                      }}
                    >
                      <div style={{ fontSize: 11.5, color: 'var(--mut)', marginBottom: 4 }}>
                        Insumos que se descontarán ({testIngList.length}):
                      </div>
                      {testIngList.map((u) => (
                        <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}>
                          <span>{u.name}</span>
                          <strong>{formatQty(u.qty, u.unit)}</strong>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid-2">
                    <label className="field-label">
                      Fecha
                      <input
                        type="date"
                        value={testForm.date}
                        onChange={(e) => setTestForm({ ...testForm, date: e.target.value })}
                      />
                    </label>
                    <label className="field-label">
                      Nota (opcional)
                      <input
                        value={testForm.note}
                        onChange={(e) => setTestForm({ ...testForm, note: e.target.value })}
                        placeholder="Ej. Ajuste de dulzor"
                      />
                    </label>
                  </div>
                </>
              )}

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
