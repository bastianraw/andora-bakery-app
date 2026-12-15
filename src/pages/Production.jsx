import { useEffect, useState } from 'react';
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
  ChevronRight,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import MonthPicker from '../components/MonthPicker';
import SearchSelect from '../components/SearchSelect';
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

export default function Production({ onGoShopping, initialRecipeId, initialOrderId, onClearInitial }) {
  const { state, updateState, showToast } = useApp();
  const curMonth = today().slice(0, 7);
  const [month, setMonth] = useState(curMonth);

  const [rid, setRid] = useState(initialRecipeId || state.recipes[0]?.id || '');
  const [batches, setBatches] = useState(1);
  const [expDate, setExpDate] = useState(addDays(today(), 5));
  const [showReqs, setShowReqs] = useState(false);
  const [linkedOrderId, setLinkedOrderId] = useState(initialOrderId || null);

  // Pop-up de detalle y confirmación segura de borrado
  const [detailProd, setDetailProd] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const pendingOrders = (state.orders || [])
    .filter((o) => o.needsPrep && o.st !== 'ent' && o.recipeId)
    .sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));

  const selectOrderForPrep = (order) => {
    const rec = state.recipes.find((r) => r.id === order.recipeId);
    if (!rec) return;
    const reqBatches = Math.max(1, Math.ceil((+order.qty || 1) / Math.max(0.01, +rec.units || 1)));
    setRid(rec.id);
    setBatches(reqBatches);
    setLinkedOrderId(order.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (initialOrderId) {
      const ord = (state.orders || []).find((o) => o.id === initialOrderId);
      if (ord && ord.recipeId) {
        selectOrderForPrep(ord);
      }
      onClearInitial?.();
    } else if (initialRecipeId) {
      setRid(initialRecipeId);
      setLinkedOrderId(null);
      onClearInitial?.();
    }
  }, [initialRecipeId, initialOrderId]);

  const recipe = state.recipes.find((r) => r.id === rid) || state.recipes[0];
  const linkedOrder = linkedOrderId
    ? pendingOrders.find((o) => o.id === linkedOrderId && o.recipeId === recipe?.id)
    : null;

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

    // Si se produce para un pedido pendiente, reservamos su cantidad y solo el sobrante suma al stock libre
    const reservedForOrder = linkedOrder ? Math.min(unitsMade, Math.max(0, +linkedOrder.qty || 0)) : 0;
    const surplusUnits = Math.max(0, +(unitsMade - reservedForOrder).toFixed(2));

    const usedIngs = reqs.map((r) => ({
      id: r.ing.id,
      name: r.ing.name,
      qty: r.need,
      unit: r.ing.unit || 'un',
    }));

    const prodEntry = {
      id: uid(),
      date: nowDate,
      ts: Date.now(),
      rid: recipe.id,
      name: recipe.name,
      batches,
      units: unitsMade,
      surplusUnits,
      unitLabel: recipe.mode === 'mold' ? 'molde(s)' : 'un.',
      cost: batchCost,
      exp: expDate || '',
      usedIngs,
      ...(linkedOrder ? { orderId: linkedOrder.id, orderCust: linkedOrder.cust, orderQty: reservedForOrder } : {}),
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
              pt: +((+r.pt || 0) + surplusUnits).toFixed(2),
              exp: surplusUnits > 0 ? expDate || r.exp || '' : r.exp || '',
            }
          : r
      );
      const nextOrders = linkedOrder
        ? (prev.orders || []).map((o) =>
            o.id === linkedOrder.id
              ? { ...o, needsPrep: false, st: 'listo', stockDeducted: true }
              : o
          )
        : prev.orders || [];

      return {
        ...prev,
        ings: nextIngs,
        recipes: nextRecipes,
        orders: nextOrders,
        prod: [...(prev.prod || []), prodEntry],
      };
    });

    setMonth(nowDate.slice(0, 7));
    if (linkedOrder) {
      setLinkedOrderId(null);
      showToast(
        surplusUnits > 0
          ? `Pedido de ${linkedOrder.cust} listo · +${surplusUnits} ${prodEntry.unitLabel} a stock`
          : `Producción registrada · Pedido de ${linkedOrder.cust} listo`
      );
    } else {
      showToast(`Producción registrada: ${unitsMade} ${prodEntry.unitLabel} de ${recipe.name}`);
    }
  };

  const handleAddMissingToShopping = () => {
    if (missingReqs.length === 0) return;
    updateState((prev) => {
      const list = [...(prev.shoppingList || [])];
      missingReqs.forEach((m) => {
        const idx = list.findIndex((x) => (x.itemId || x.ingId) === m.ing.id);
        if (idx >= 0) {
          list[idx] = { ...list[idx], qty: +((+list[idx].qty || 0) + m.missing).toFixed(2) };
        } else {
          list.push({
            id: uid(),
            itemId: m.ing.id,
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

  const executeDeleteProd = (entry) => {
    updateState((prev) => {
      // 1. Determinar insumos a devolver (guardados o recalculados para registros antiguos)
      const restoreMap = new Map();
      if (Array.isArray(entry.usedIngs) && entry.usedIngs.length > 0) {
        entry.usedIngs.forEach((u) => {
          restoreMap.set(u.id, (restoreMap.get(u.id) || 0) + (+u.qty || 0));
        });
      } else if (entry.rid) {
        const rec = (prev.recipes || []).find((r) => r.id === entry.rid);
        const b = Math.max(1, +entry.batches || 1);
        if (rec) {
          [...(rec.lines || []), ...(rec.empLines || [])].forEach((l) => {
            const need = (+l.q || 0) * b;
            if (need > 0) restoreMap.set(l.i, (restoreMap.get(l.i) || 0) + need);
          });
        }
      }

      const nextIngs = (prev.ings || []).map((ing) => {
        if (!restoreMap.has(ing.id)) return ing;
        return {
          ...ing,
          stock: +((+ing.stock || 0) + restoreMap.get(ing.id)).toFixed(2),
        };
      });

      // 2. Descontar del stock terminado (pt) lo que esta producción sumó
      const addedPt =
        entry.surplusUnits !== undefined
          ? Math.max(0, +entry.surplusUnits || 0)
          : Math.max(0, +((+entry.units || 0) - (+entry.orderQty || 0)).toFixed(2));

      const nextRecipes = (prev.recipes || []).map((r) => {
        if (r.id !== entry.rid || !(addedPt > 0)) return r;
        return { ...r, pt: Math.max(0, +((+r.pt || 0) - addedPt).toFixed(2)) };
      });

      // 3. Si estaba vinculada a un pedido aún no entregado, volver a marcarlo por hornear
      const nextOrders = entry.orderId
        ? (prev.orders || []).map((o) =>
            o.id === entry.orderId && o.st !== 'ent'
              ? { ...o, needsPrep: true, st: 'pend', stockDeducted: false }
              : o
          )
        : prev.orders || [];

      return {
        ...prev,
        ings: nextIngs,
        recipes: nextRecipes,
        orders: nextOrders,
        prod: (prev.prod || []).filter((p) => p.id !== entry.id),
      };
    });

    setConfirmDelete(null);
    setDetailProd(null);
    showToast('Producción eliminada e insumos devueltos al inventario');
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

      {/* Lista de pendientes de producir provenientes de Pedidos */}
      {pendingOrders.length > 0 && (
        <>
          <div className="set-group-title" style={{ marginTop: 4 }}>
            Pendientes de producir ({pendingOrders.length})
          </div>
          <div className="list-card" style={{ marginBottom: 12 }}>
            {pendingOrders.map((o) => {
              const rec = state.recipes.find((r) => r.id === o.recipeId);
              if (!rec) return null;
              const reqBatches = Math.max(1, Math.ceil((+o.qty || 1) / Math.max(0.01, +rec.units || 1)));
              const isSelected = linkedOrder?.id === o.id;
              return (
                <div
                  key={o.id}
                  className="list-row"
                  style={{
                    cursor: 'default',
                    background: isSelected ? 'var(--field)' : undefined,
                  }}
                >
                  <span className="set-ico amber" style={{ width: 34, height: 34 }}>
                    <ChefHat size={16} />
                  </span>
                  <div className="row-main">
                    <div className="row-title">
                      {rec.name} ({o.qty || 1} {rec.mode === 'mold' ? 'molde(s)' : 'un.'})
                    </div>
                    <div className="row-sub">
                      {o.cust} · Entrega: {formatDateShort(o.due)} · {reqBatches} {reqBatches === 1 ? 'lote' : 'lotes'}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`btn sm ${isSelected ? '' : 'lime'}`}
                    style={{ minHeight: 32, padding: '0 11px', fontSize: 12 }}
                    onClick={() => selectOrderForPrep(o)}
                  >
                    {isSelected ? 'Seleccionado' : 'Preparar'}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Bloque para registrar producción */}
      {!recipe ? (
        <div className="card">
          <p className="page-sub" style={{ margin: 0 }}>
            Crea al menos una receta para registrar tu producción.
          </p>
        </div>
      ) : (
        <div className="card">
          {linkedOrder && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                background: 'var(--warn-bg)',
                color: 'var(--warn)',
                borderRadius: 10,
                padding: '7px 10px',
                marginBottom: 10,
                fontSize: 12,
              }}
            >
              <span>
                Produciendo para pedido de <strong>{linkedOrder.cust}</strong> ({linkedOrder.qty || 1}{' '}
                {recipe.mode === 'mold' ? 'molde(s)' : 'un.'})
              </span>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 24, height: 24 }}
                onClick={() => setLinkedOrderId(null)}
                title="Desvincular pedido"
              >
                <X size={13} />
              </button>
            </div>
          )}

          <div className="field-label">
            Receta a preparar
            <SearchSelect
              style={{ marginTop: 3 }}
              value={recipe.id}
              placeholder="Buscar receta..."
              options={state.recipes.map((r) => ({
                value: r.id,
                label: r.name,
                sub: `rinde ${r.units} ${r.mode === 'mold' ? 'molde(s)' : 'un.'}`,
              }))}
              onChange={(val) => {
                setRid(val);
                if (linkedOrder && linkedOrder.recipeId !== val) setLinkedOrderId(null);
              }}
            />
          </div>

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
              <ChefHat size={16} /> {linkedOrder ? `Registrar y marcar pedido listo` : 'Registrar producción'}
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
              <button
                key={p.id}
                type="button"
                className="list-row"
                onClick={() => setDetailProd(p)}
              >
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
                    {p.orderCust && <span className="tag lime">Pedido: {p.orderCust}</span>}
                    {p.cost > 0 && <span className="tag">Costo {money(p.cost)}</span>}
                  </div>
                </div>
                <ChevronRight size={16} color="var(--mut)" />
              </button>
            );
          })
        )}
      </div>

      {/* Pop-up Detalle de Producción */}
      {detailProd && (
        <div className="modal-backdrop" onClick={() => setDetailProd(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Detalle de producción</h3>
              <button className="icon-btn" onClick={() => setDetailProd(null)}><X size={18} /></button>
            </div>

            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>
                {detailProd.name || 'Producción'}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
                {formatDateTime(detailProd.date, detailProd.ts)}
              </div>
            </div>

            <div className="sum-row">
              <span style={{ color: 'var(--mut)' }}>Lotes horneados</span>
              <strong>{detailProd.batches || 1}</strong>
            </div>
            <div className="sum-row">
              <span style={{ color: 'var(--mut)' }}>Rendimiento producido</span>
              <strong>
                {detailProd.units || 0} {detailProd.unitLabel || 'un.'}
              </strong>
            </div>
            {detailProd.cost > 0 && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Costo de insumos del lote</span>
                <strong>{money(detailProd.cost)}</strong>
              </div>
            )}
            {detailProd.exp && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Fecha de vencimiento</span>
                <strong>{formatDateShort(detailProd.exp)}</strong>
              </div>
            )}
            {detailProd.orderCust && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Preparado para pedido</span>
                <strong>
                  {detailProd.orderCust}
                  {detailProd.orderQty ? ` (${detailProd.orderQty} ${detailProd.unitLabel || 'un.'})` : ''}
                </strong>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 16 }}>
              <button type="button" className="btn danger sm" onClick={() => setConfirmDelete(detailProd)}>
                <Trash2 size={14} /> Eliminar
              </button>
              <button type="button" className="btn ghost sm" onClick={() => setDetailProd(null)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmación segura antes de borrar producción */}
      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--bad)' }}>
                <AlertTriangle size={18} /> Eliminar registro
              </h3>
              <button className="icon-btn" onClick={() => setConfirmDelete(null)}><X size={18} /></button>
            </div>
            <p style={{ fontSize: 13.5, marginTop: 0, color: 'var(--ink-soft)' }}>
              ¿Seguro que deseas eliminar este registro de producción de <strong>{confirmDelete.name}</strong> del historial? Esta acción no se puede deshacer.
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
              <button type="button" className="btn ghost sm" onClick={() => setConfirmDelete(null)}>Cancelar</button>
              <button type="button" className="btn danger sm" onClick={() => executeDeleteProd(confirmDelete)}>
                <Trash2 size={14} /> Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
