import { useState } from 'react';
import {
  ChefHat,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import MonthPicker from '../components/MonthPicker';
import {
  calcRecipe,
  formatDateShort,
  formatDateTime,
  formatQty,
  money,
  today,
  uid,
} from '../lib/helpers';

const addDays = (dateStr, days) => {
  const [y, m, d] = (dateStr || today()).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

const getExpStatus = (expStr) => {
  if (!expStr) return null;
  const t = today();
  if (expStr < t) return { tone: 'bad', label: `Venció ${formatDateShort(expStr)}` };
  if (expStr === t) return { tone: 'warn', label: `Vence hoy (${formatDateShort(expStr)})` };
  const soon = addDays(t, 2);
  if (expStr <= soon) return { tone: 'warn', label: `Vence ${formatDateShort(expStr)}` };
  return { tone: 'ok', label: `Vence ${formatDateShort(expStr)}` };
};

export default function Production({ onGoShopping }) {
  const { state, updateState, showToast } = useApp();
  const curMonth = today().slice(0, 7);
  const [month, setMonth] = useState(curMonth);

  const [rid, setRid] = useState(state.recipes[0]?.id || '');
  const [batches, setBatches] = useState(1);
  const [expDate, setExpDate] = useState(addDays(today(), 5));
  const [showReqs, setShowReqs] = useState(false);

  const recipe = state.recipes.find((r) => r.id === rid) || state.recipes[0];

  const reqs = [];
  if (recipe) {
    const allLines = [...(recipe.lines || []), ...(recipe.empLines || [])];
    const map = new Map();
    allLines.forEach((l) => {
      const prev = map.get(l.i) || 0;
      map.set(l.i, prev + (+l.q || 0) * batches);
    });
    map.forEach((need, ingId) => {
      const ing = state.ings.find((x) => x.id === ingId);
      if (!ing) return;
      const have = +ing.stock || 0;
      const missing = Math.max(0, +(need - have).toFixed(2));
      reqs.push({ ing, need: +need.toFixed(2), have, missing });
    });
  }

  const missingReqs = reqs.filter((r) => r.missing > 0.001);
  const canBake = !!recipe && missingReqs.length === 0;

  const handleBake = () => {
    if (!recipe) return;
    if (!canBake) return showToast('Faltan insumos en inventario');

    const c = calcRecipe(recipe, state.ings);
    const unitsMade = +((+recipe.units || 1) * batches).toFixed(2);
    const batchCost = +(c.totalBatch * batches).toFixed(2);
    const nowDate = today();

    const prodEntry = {
      id: uid(),
      date: nowDate,
      ts: Date.now(),
      rid: recipe.id,
      name: recipe.name,
      batches,
      units: unitsMade,
      unitLabel: recipe.mode === 'mold' ? 'molde(s)' : 'un.',
      cost: batchCost,
      exp: expDate || '',
    };

    updateState((prev) => {
      const nextIngs = prev.ings.map((i) => {
        const req = reqs.find((r) => r.ing.id === i.id);
        if (!req) return i;
        return { ...i, stock: Math.max(0, +((+i.stock || 0) - req.need).toFixed(2)) };
      });
      const nextRecipes = prev.recipes.map((r) =>
        r.id === recipe.id
          ? {
              ...r,
              pt: +((+r.pt || 0) + unitsMade).toFixed(2),
              exp: expDate || r.exp || '',
            }
          : r
      );
      return {
        ...prev,
        ings: nextIngs,
        recipes: nextRecipes,
        prod: [...(prev.prod || []), prodEntry],
      };
    });

    setMonth(nowDate.slice(0, 7));
    showToast(`Producción registrada: ${unitsMade} ${prodEntry.unitLabel} de ${recipe.name}`);
  };

  const handleAddMissingToShopping = () => {
    if (missingReqs.length === 0) return;
    updateState((prev) => {
      const list = [...(prev.shoppingList || [])];
      missingReqs.forEach((m) => {
        const idx = list.findIndex((x) => x.ingId === m.ing.id);
        if (idx >= 0) {
          list[idx] = { ...list[idx], qty: +((+list[idx].qty || 0) + m.missing).toFixed(2) };
        } else {
          list.push({
            id: uid(),
            ingId: m.ing.id,
            name: m.ing.name,
            qty: m.missing,
            unit: m.ing.unit,
          });
        }
      });
      return { ...prev, shoppingList: list };
    });
    showToast(`${missingReqs.length} faltante(s) enviado(s) a Lista de compras`);
    onGoShopping?.();
  };

  const handleDeleteProd = (id) => {
    updateState((prev) => ({
      ...prev,
      prod: (prev.prod || []).filter((p) => p.id !== id),
    }));
    showToast('Registro eliminado del historial');
  };

  const monthProd = (state.prod || [])
    .filter((p) => (p.date || '').startsWith(month))
    .sort((a, b) => (b.ts || 0) - (a.ts || 0) || (b.date || '').localeCompare(a.date || ''));

  const totalUnitsMonth = monthProd.reduce((a, p) => a + (+p.units || 0), 0);
  const totalCostMonth = monthProd.reduce((a, p) => a + (+p.cost || 0), 0);

  return (
    <div>
      <h1 className="page-title">Producción</h1>
      <p className="page-sub">Hornea lotes, descuenta insumos y controla vencimientos.</p>

      {/* Bloque para registrar producción */}
      {!recipe ? (
        <div className="card">
          <p className="page-sub" style={{ margin: 0 }}>
            Crea al menos una receta para registrar tu producción.
          </p>
        </div>
      ) : (
        <div className="card">
          <label className="field-label">
            Receta a preparar
            <select value={recipe.id} onChange={(e) => setRid(e.target.value)}>
              {state.recipes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} (rinde {r.units} {r.mode === 'mold' ? 'molde(s)' : 'un.'})
                </option>
              ))}
            </select>
          </label>

          <div className="grid-2" style={{ alignItems: 'end', marginBottom: 10 }}>
            <div>
              <span style={{ fontSize: 12, color: 'var(--mut)', display: 'block', marginBottom: 5 }}>
                Lotes ({+((+recipe.units || 1) * batches).toFixed(2)}{' '}
                {recipe.mode === 'mold' ? 'molde(s)' : 'un.'})
              </span>
              <div className="stepper">
                <button
                  type="button"
                  onClick={() => setBatches(Math.max(1, batches - 1))}
                  disabled={batches <= 1}
                  aria-label="Menos lotes"
                >
                  <Minus size={15} />
                </button>
                <b>{batches}</b>
                <button
                  type="button"
                  className="plus"
                  onClick={() => setBatches(batches + 1)}
                  aria-label="Más lotes"
                >
                  <Plus size={15} />
                </button>
              </div>
            </div>

            <label className="field-label" style={{ marginBottom: 0 }}>
              Fecha de vencimiento
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
              />
            </label>
          </div>

          {reqs.length > 0 && (
            <div style={{ borderTop: '1px solid var(--line)', paddingTop: 8, marginBottom: 10 }}>
              <button
                type="button"
                className="acc-head"
                onClick={() => setShowReqs((v) => !v)}
                style={{ padding: '4px 0' }}
              >
                <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--ink)' }}>
                  Insumos necesarios ({reqs.length})
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className={`tag ${missingReqs.length > 0 ? 'bad' : 'ok'}`}>
                    {missingReqs.length > 0
                      ? `Faltan ${missingReqs.length}`
                      : 'Todo listo'}
                  </span>
                  {showReqs ? <ChevronUp size={16} color="var(--mut)" /> : <ChevronDown size={16} color="var(--mut)" />}
                </div>
              </button>

              {showReqs && (
                <div style={{ marginTop: 6 }}>
                  {reqs.map((r) => (
                    <div key={r.ing.id} className="ing-line" style={{ padding: '5px 0', fontSize: 13 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        {r.missing > 0 ? (
                          <AlertTriangle size={13} color="var(--bad)" />
                        ) : (
                          <CheckCircle2 size={13} color="var(--ok)" />
                        )}
                        {r.ing.name}
                      </span>
                      <span style={{ color: r.missing > 0 ? 'var(--bad)' : 'var(--ink)' }}>
                        {formatQty(r.need, r.ing.unit)}
                        {r.missing > 0 ? ` (falta ${formatQty(r.missing, r.ing.unit)})` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {canBake ? (
            <button type="button" className="btn full" onClick={handleBake}>
              <ChefHat size={16} /> Registrar producción
            </button>
          ) : (
            <button type="button" className="btn lime full" onClick={handleAddMissingToShopping}>
              <ShoppingCart size={16} /> Enviar {missingReqs.length} faltante(s) a Lista de compras
            </button>
          )}
        </div>
      )}

      {/* Historial de producción con MonthPicker */}
      <div className="set-group-title">Historial de producción</div>
      <div className="card" style={{ marginBottom: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <span style={{ fontSize: 12.5, color: 'var(--mut)', fontWeight: 500 }}>Resumen del mes</span>
          <MonthPicker value={month} onChange={setMonth} maxMonth={curMonth} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
          <div>
            <strong style={{ fontSize: 22, fontWeight: 400 }}>{monthProd.length}</strong>{' '}
            <span style={{ fontSize: 12.5, color: 'var(--mut)' }}>
              {monthProd.length === 1 ? 'lote' : 'lotes'} · {+totalUnitsMonth.toFixed(2)} un.
            </span>
          </div>
          {totalCostMonth > 0 && (
            <span style={{ fontSize: 13, color: 'var(--ink-soft)' }}>
              Costo: <strong>{money(totalCostMonth)}</strong>
            </span>
          )}
        </div>
      </div>

      <div className="list-card">
        {monthProd.length === 0 ? (
          <p className="page-sub" style={{ padding: 16, margin: 0 }}>
            Sin producciones registradas en este mes.
          </p>
        ) : (
          monthProd.map((p) => {
            const rec = state.recipes.find((r) => r.id === p.rid);
            const title = p.name || rec?.name || 'Producción';
            const expInfo = getExpStatus(p.exp || rec?.exp || '');
            const unitTxt = p.unitLabel || (rec?.mode === 'mold' ? 'molde(s)' : 'un.');

            return (
              <div key={p.id} className="list-row" style={{ cursor: 'default' }}>
                <div className="row-main">
                  <div className="row-title">{title}</div>
                  <div className="row-sub">
                    {formatDateTime(p.date, p.ts)}
                    {p.batches ? ` · ${p.batches} ${p.batches === 1 ? 'lote' : 'lotes'}` : ''}
                    {p.units ? ` (${p.units} ${unitTxt})` : ''}
                  </div>
                  <div className="tag-row">
                    {expInfo && (
                      <span className={`tag ${expInfo.tone}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={11} /> {expInfo.label}
                      </span>
                    )}
                    {p.cost > 0 && <span className="tag">Costo {money(p.cost)}</span>}
                  </div>
                </div>
                <button
                  className="icon-btn"
                  style={{ width: 32, height: 32 }}
                  onClick={() => handleDeleteProd(p.id)}
                  aria-label="Eliminar registro"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
