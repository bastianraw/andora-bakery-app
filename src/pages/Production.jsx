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
  Edit3,
  Check,
  CheckSquare,
  Square,
  Layers,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import MonthPicker from '../components/MonthPicker';
import SearchSelect from '../components/SearchSelect';
import {
  calcRecipe,
  expandRecipeRequirements,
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
  const [prepDate, setPrepDate] = useState(today());
  const [expDate, setExpDate] = useState(addDays(today(), 5));
  const [showReqs, setShowReqs] = useState(false);
  const [linkedOrderId, setLinkedOrderId] = useState(initialOrderId || null);

  // Plan de horneado múltiple (selección de varios pedidos pendientes)
  const [planOpen, setPlanOpen] = useState(false);
  const [planOrderIds, setPlanOrderIds] = useState([]);

  // Pop-up de detalle, edición y confirmación segura de borrado
  const [detailProd, setDetailProd] = useState(null);
  const [editProd, setEditProd] = useState(null);
  const [editForm, setEditForm] = useState({ date: today(), batches: 1, exp: '' });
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
    setPlanOpen(false);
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

  // Insumos requeridos para la receta individual seleccionada (incluye desglose de sub-recetas)
  const reqs = [];
  if (recipe) {
    const map = expandRecipeRequirements(recipe, batches, state.recipes, true);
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

  // --- Lógica de Plan de Horneado Múltiple ---
  const togglePlanOrder = (oid) => {
    setPlanOrderIds((prev) => (prev.includes(oid) ? prev.filter((x) => x !== oid) : [...prev, oid]));
  };

  const toggleAllPlanOrders = () => {
    if (planOrderIds.length === pendingOrders.length) {
      setPlanOrderIds([]);
    } else {
      setPlanOrderIds(pendingOrders.map((o) => o.id));
    }
  };

  // Agrupar pedidos seleccionados por receta para calcular lotes totales y sumar todos los insumos
  const selectedPlanOrders = pendingOrders.filter((o) => planOrderIds.includes(o.id));
  const planByRecipe = new Map();
  selectedPlanOrders.forEach((o) => {
    const rec = state.recipes.find((r) => r.id === o.recipeId);
    if (!rec) return;
    if (!planByRecipe.has(rec.id)) {
      planByRecipe.set(rec.id, { recipe: rec, totalQtyOrdered: 0, orders: [] });
    }
    const g = planByRecipe.get(rec.id);
    g.totalQtyOrdered = +(g.totalQtyOrdered + (+o.qty || 1)).toFixed(2);
    g.orders.push(o);
  });

  const planGroups = [];
  const combinedIngMap = new Map();
  planByRecipe.forEach((g) => {
    const yieldUnits = Math.max(0.01, +g.recipe.units || 1);
    const reqBatches = Math.max(1, Math.ceil(g.totalQtyOrdered / yieldUnits));
    planGroups.push({ ...g, batches: reqBatches, unitsMade: +(yieldUnits * reqBatches).toFixed(2) });

    const rMap = expandRecipeRequirements(g.recipe, reqBatches, state.recipes, true);
    rMap.forEach((need, ingId) => {
      combinedIngMap.set(ingId, (combinedIngMap.get(ingId) || 0) + need);
    });
  });

  const planReqs = [];
  combinedIngMap.forEach((need, ingId) => {
    const ing = state.ings.find((x) => x.id === ingId);
    if (!ing) return;
    const have = +ing.stock || 0;
    const missing = Math.max(0, +(need - have).toFixed(2));
    planReqs.push({ ing, need: +need.toFixed(2), have, missing });
  });
  const planMissing = planReqs.filter((r) => r.missing > 0.001);
  const canBakePlan = planGroups.length > 0 && planMissing.length === 0;

  const sendMissingListToShopping = (missingList) => {
    if (!missingList.length) return;
    updateState((prev) => {
      const list = [...(prev.shoppingList || [])];
      missingList.forEach((m) => {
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
    showToast(`${missingList.length} faltante(s) enviado(s) a Lista de compras`);
    onGoShopping?.();
  };

  const handleBakePlan = () => {
    if (!canBakePlan) return showToast('Faltan insumos para completar el plan');
    const chosenDate = prepDate || today();
    const nowTs = Date.now();

    updateState((prev) => {
      const nextIngs = (prev.ings || []).map((i) => {
        const need = combinedIngMap.get(i.id);
        if (!need) return i;
        return { ...i, stock: Math.max(0, +((+i.stock || 0) - need).toFixed(2)) };
      });

      const surplusByRec = new Map();
      const readyOrderIds = new Set();
      const newProdEntries = [];

      planGroups.forEach((g) => {
        const c = calcRecipe(g.recipe, prev.ings, {}, prev.recipes);
        const batchCost = +(c.totalBatch * g.batches).toFixed(2);
        const reserved = Math.min(g.unitsMade, g.totalQtyOrdered);
        const surplus = Math.max(0, +(g.unitsMade - reserved).toFixed(2));
        surplusByRec.set(g.recipe.id, (surplusByRec.get(g.recipe.id) || 0) + surplus);

        const rMap = expandRecipeRequirements(g.recipe, g.batches, prev.recipes, true);
        const usedIngs = [];
        rMap.forEach((q, ingId) => {
          const ingObj = prev.ings.find((x) => x.id === ingId);
          if (ingObj) {
            usedIngs.push({
              id: ingObj.id,
              name: ingObj.name,
              qty: +q.toFixed(2),
              unit: ingObj.unit || 'un',
            });
          }
        });

        g.orders.forEach((o) => readyOrderIds.add(o.id));
        const custSummary = g.orders.map((o) => o.cust).join(', ');

        newProdEntries.push({
          id: uid(),
          date: chosenDate,
          ts: nowTs,
          rid: g.recipe.id,
          name: g.recipe.name,
          batches: g.batches,
          units: g.unitsMade,
          surplusUnits: surplus,
          unitLabel: g.recipe.mode === 'mold' ? 'molde(s)' : 'un.',
          cost: batchCost,
          exp: expDate || '',
          usedIngs,
          orderId: g.orders.length === 1 ? g.orders[0].id : null,
          orderIds: g.orders.map((o) => o.id),
          orderCust: custSummary,
          orderQty: reserved,
        });
      });

      const nextRecipes = (prev.recipes || []).map((r) => {
        if (!surplusByRec.has(r.id)) return r;
        const addPt = surplusByRec.get(r.id);
        return {
          ...r,
          pt: +((+r.pt || 0) + addPt).toFixed(2),
          exp: addPt > 0 ? expDate || r.exp || '' : r.exp || '',
        };
      });

      const nextOrders = (prev.orders || []).map((o) =>
        readyOrderIds.has(o.id)
          ? { ...o, needsPrep: false, st: 'listo', stockDeducted: true }
          : o
      );

      return {
        ...prev,
        ings: nextIngs,
        recipes: nextRecipes,
        orders: nextOrders,
        prod: [...(prev.prod || []), ...newProdEntries],
      };
    });

    setMonth(chosenDate.slice(0, 7));
    setPlanOrderIds([]);
    setPlanOpen(false);
    showToast(`Plan horneado: ${selectedPlanOrders.length} pedido(s) marcados como listos`);
  };

  // --- Horneado Individual ---
  const handleBake = () => {
    if (!recipe) return;
    if (!canBake) return showToast('Faltan insumos en inventario');

    const c = calcRecipe(recipe, state.ings, {}, state.recipes);
    const unitsMade = +((+recipe.units || 1) * batches).toFixed(2);
    const batchCost = +(c.totalBatch * batches).toFixed(2);
    const chosenDate = prepDate || today();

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
      date: chosenDate,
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

    setMonth(chosenDate.slice(0, 7));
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

  // --- Editar un registro de producción existente ---
  const openEditProdModal = (entry) => {
    setDetailProd(null);
    setEditProd(entry);
    setEditForm({
      date: entry.date || today(),
      batches: Math.max(1, +entry.batches || 1),
      exp: entry.exp || '',
    });
  };

  const handleSaveEditProd = (e) => {
    e.preventDefault();
    if (!editProd) return;
    const nextBatches = Math.max(1, +editForm.batches || 1);
    const nextDate = editForm.date || today();
    const nextExp = editForm.exp || '';

    const rec = state.recipes.find((r) => r.id === editProd.rid);
    const oldBatches = Math.max(1, +editProd.batches || 1);

    // Si cambió la cantidad de lotes y existe la receta, validar que alcancen los insumos tras devolver los anteriores
    let newUsedIngs = editProd.usedIngs || [];
    let newUnits = editProd.units || 0;
    let newSurplus =
      editProd.surplusUnits !== undefined
        ? +editProd.surplusUnits || 0
        : Math.max(0, +((+editProd.units || 0) - (+editProd.orderQty || 0)).toFixed(2));
    let newCost = editProd.cost || 0;

    const oldRestoreMap = new Map();
    if (Array.isArray(editProd.usedIngs) && editProd.usedIngs.length > 0) {
      editProd.usedIngs.forEach((u) => {
        oldRestoreMap.set(u.id, (oldRestoreMap.get(u.id) || 0) + (+u.qty || 0));
      });
    } else if (rec) {
      const fallbackMap = expandRecipeRequirements(rec, oldBatches, state.recipes, true);
      fallbackMap.forEach((q, id) => oldRestoreMap.set(id, q));
    }

    const nextNeedMap = new Map();
    if (nextBatches !== oldBatches) {
      if (!rec) {
        return showToast('La receta original ya no existe; solo puedes editar la fecha');
      }
      const calcMap = expandRecipeRequirements(rec, nextBatches, state.recipes, true);
      for (const [ingId, needQty] of calcMap.entries()) {
        const ing = state.ings.find((x) => x.id === ingId);
        if (!ing) continue;
        const availWithRefund = (+ing.stock || 0) + (oldRestoreMap.get(ingId) || 0);
        if (needQty > availWithRefund + 0.001) {
          return showToast(`No alcanza ${ing.name} en inventario para ${nextBatches} lotes`);
        }
        nextNeedMap.set(ingId, +needQty.toFixed(2));
      }

      const c = calcRecipe(rec, state.ings, {}, state.recipes);
      newUnits = +((+rec.units || 1) * nextBatches).toFixed(2);
      const reserved = Math.min(newUnits, Math.max(0, +editProd.orderQty || 0));
      newSurplus = Math.max(0, +(newUnits - reserved).toFixed(2));
      newCost = +(c.totalBatch * nextBatches).toFixed(2);
      newUsedIngs = [];
      nextNeedMap.forEach((qty, id) => {
        const ing = state.ings.find((x) => x.id === id);
        if (ing) newUsedIngs.push({ id, name: ing.name, qty, unit: ing.unit || 'un' });
      });
    }

    const oldSurplus =
      editProd.surplusUnits !== undefined
        ? Math.max(0, +editProd.surplusUnits || 0)
        : Math.max(0, +((+editProd.units || 0) - (+editProd.orderQty || 0)).toFixed(2));

    updateState((prev) => {
      let nextIngs = prev.ings || [];
      let nextRecipes = prev.recipes || [];

      if (nextBatches !== oldBatches) {
        nextIngs = nextIngs.map((ing) => {
          const refunded = (+ing.stock || 0) + (oldRestoreMap.get(ing.id) || 0);
          const deducted = nextNeedMap.get(ing.id) || 0;
          if (!oldRestoreMap.has(ing.id) && !nextNeedMap.has(ing.id)) return ing;
          return { ...ing, stock: Math.max(0, +(refunded - deducted).toFixed(2)) };
        });
      }

      nextRecipes = nextRecipes.map((r) => {
        if (r.id !== editProd.rid) return r;
        const adjustedPt = Math.max(0, +((+r.pt || 0) - oldSurplus + newSurplus).toFixed(2));
        return {
          ...r,
          pt: adjustedPt,
          exp: nextExp || r.exp || '',
        };
      });

      const nextProd = (prev.prod || []).map((p) =>
        p.id === editProd.id
          ? {
              ...p,
              date: nextDate,
              batches: nextBatches,
              units: newUnits,
              surplusUnits: newSurplus,
              cost: newCost,
              exp: nextExp,
              usedIngs: newUsedIngs,
            }
          : p
      );

      return {
        ...prev,
        ings: nextIngs,
        recipes: nextRecipes,
        prod: nextProd,
      };
    });

    setMonth(nextDate.slice(0, 7));
    setEditProd(null);
    showToast('Producción actualizada');
  };

  // --- Eliminar producción y revertir todo ---
  const executeDeleteProd = (entry) => {
    updateState((prev) => {
      const restoreMap = new Map();
      if (Array.isArray(entry.usedIngs) && entry.usedIngs.length > 0) {
        entry.usedIngs.forEach((u) => {
          restoreMap.set(u.id, (restoreMap.get(u.id) || 0) + (+u.qty || 0));
        });
      } else if (entry.rid) {
        const rec = (prev.recipes || []).find((r) => r.id === entry.rid);
        const b = Math.max(1, +entry.batches || 1);
        if (rec) {
          const calcMap = expandRecipeRequirements(rec, b, prev.recipes, true);
          calcMap.forEach((q, id) => restoreMap.set(id, q));
        }
      }

      const nextIngs = (prev.ings || []).map((ing) => {
        if (!restoreMap.has(ing.id)) return ing;
        return {
          ...ing,
          stock: +((+ing.stock || 0) + restoreMap.get(ing.id)).toFixed(2),
        };
      });

      const addedPt =
        entry.surplusUnits !== undefined
          ? Math.max(0, +entry.surplusUnits || 0)
          : Math.max(0, +((+entry.units || 0) - (+entry.orderQty || 0)).toFixed(2));

      const nextRecipes = (prev.recipes || []).map((r) => {
        if (r.id !== entry.rid || !(addedPt > 0)) return r;
        return { ...r, pt: Math.max(0, +((+r.pt || 0) - addedPt).toFixed(2)) };
      });

      const linkedIds = new Set(
        [...(entry.orderIds || []), entry.orderId].filter(Boolean)
      );
      const nextOrders =
        linkedIds.size > 0
          ? (prev.orders || []).map((o) =>
              linkedIds.has(o.id) && o.st !== 'ent'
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
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.ts || 0) - (a.ts || 0));

  const totalUnitsMonth = monthProd.reduce((a, p) => a + (+p.units || 0), 0);
  const totalCostMonth = monthProd.reduce((a, p) => a + (+p.cost || 0), 0);

  return (
    <div>
      <h1 className="page-title">Producción</h1>
      <p className="page-sub">Hornea lotes, planifica pedidos del día y controla vencimientos.</p>

      {/* Lista de pendientes de producir + Plan de horneado múltiple */}
      {pendingOrders.length > 0 && (
        <>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
              margin: '4px 4px 7px',
            }}
          >
            <div className="set-group-title" style={{ margin: 0 }}>
              Pendientes de producir ({pendingOrders.length})
            </div>
            {pendingOrders.length > 1 && (
              <button
                type="button"
                className={`btn sm ${planOpen ? '' : 'ghost'}`}
                style={{ minHeight: 30, padding: '0 10px', fontSize: 12 }}
                onClick={() => {
                  const next = !planOpen;
                  setPlanOpen(next);
                  if (next && planOrderIds.length === 0) {
                    setPlanOrderIds(pendingOrders.map((o) => o.id));
                  }
                }}
              >
                <Layers size={13} /> {planOpen ? 'Cerrar plan múltiple' : 'Plan del día'}
              </button>
            )}
          </div>

          <div className="list-card" style={{ marginBottom: 12 }}>
            {planOpen && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '9px 14px',
                  background: 'var(--field)',
                  borderBottom: '1px solid var(--line)',
                  fontSize: 12.5,
                }}
              >
                <span>Marca los pedidos a sumar para calcular todos los insumos juntos:</span>
                <button
                  type="button"
                  className="chip"
                  style={{ padding: '3px 9px', fontSize: 11.5 }}
                  onClick={toggleAllPlanOrders}
                >
                  {planOrderIds.length === pendingOrders.length ? 'Ninguno' : 'Todos'}
                </button>
              </div>
            )}

            {pendingOrders.map((o) => {
              const rec = state.recipes.find((r) => r.id === o.recipeId);
              if (!rec) return null;
              const reqBatches = Math.max(1, Math.ceil((+o.qty || 1) / Math.max(0.01, +rec.units || 1)));
              const isSelectedSingle = !planOpen && linkedOrder?.id === o.id;
              const isCheckedPlan = planOrderIds.includes(o.id);

              return (
                <div
                  key={o.id}
                  className="list-row"
                  onClick={() => (planOpen ? togglePlanOrder(o.id) : null)}
                  style={{
                    cursor: planOpen ? 'pointer' : 'default',
                    background: isSelectedSingle || (planOpen && isCheckedPlan) ? 'var(--field)' : undefined,
                  }}
                >
                  {planOpen ? (
                    <span style={{ color: isCheckedPlan ? 'var(--ink)' : 'var(--mut)', flex: 'none' }}>
                      {isCheckedPlan ? <CheckSquare size={20} /> : <Square size={20} />}
                    </span>
                  ) : (
                    <span className="set-ico amber" style={{ width: 34, height: 34 }}>
                      <ChefHat size={16} />
                    </span>
                  )}
                  <div className="row-main">
                    <div className="row-title">
                      {rec.name} ({o.qty || 1} {rec.mode === 'mold' ? 'molde(s)' : 'un.'})
                    </div>
                    <div className="row-sub">
                      {o.cust} · Entrega: {formatDateShort(o.due)} · {reqBatches} {reqBatches === 1 ? 'lote' : 'lotes'}
                    </div>
                  </div>
                  {!planOpen && (
                    <button
                      type="button"
                      className={`btn sm ${isSelectedSingle ? '' : 'lime'}`}
                      style={{ minHeight: 32, padding: '0 11px', fontSize: 12 }}
                      onClick={() => selectOrderForPrep(o)}
                    >
                      {isSelectedSingle ? 'Seleccionado' : 'Preparar'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Resumen combinado del Plan del Día */}
          {planOpen && selectedPlanOrders.length > 0 && (
            <div className="card" style={{ border: '1.5px solid var(--acc)', marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong>
                  Plan combinado ({selectedPlanOrders.length}{' '}
                  {selectedPlanOrders.length === 1 ? 'pedido' : 'pedidos'})
                </strong>
                <span className={`tag ${planMissing.length > 0 ? 'bad' : 'ok'}`}>
                  {planMissing.length > 0 ? `Faltan ${planMissing.length} insumo(s)` : 'Stock completo'}
                </span>
              </div>

              <div style={{ marginBottom: 10 }}>
                {planGroups.map((g) => (
                  <div key={g.recipe.id} className="sum-row" style={{ fontSize: 13 }}>
                    <span>{g.recipe.name}</span>
                    <strong>
                      {g.batches} {g.batches === 1 ? 'lote' : 'lotes'} ({g.unitsMade}{' '}
                      {g.recipe.mode === 'mold' ? 'molde(s)' : 'un.'})
                    </strong>
                  </div>
                ))}
              </div>

              <div className="grid-2" style={{ marginBottom: 10 }}>
                <label className="field-label" style={{ marginBottom: 0 }}>
                  Fecha de preparación
                  <input
                    type="date"
                    value={prepDate}
                    onChange={(e) => setPrepDate(e.target.value)}
                  />
                </label>
                <label className="field-label" style={{ marginBottom: 0 }}>
                  Vencimiento sobrante
                  <input
                    type="date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                  />
                </label>
              </div>

              <div style={{ maxHeight: 200, overflowY: 'auto', borderTop: '1px solid var(--line)', paddingTop: 6, marginBottom: 10 }}>
                {planReqs.map((r) => (
                  <div key={r.ing.id} className="ing-line" style={{ padding: '4px 0', fontSize: 12.5 }}>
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

              {canBakePlan ? (
                <button type="button" className="btn full" onClick={handleBakePlan}>
                  <ChefHat size={16} /> Hornear todo el plan y marcar {selectedPlanOrders.length} pedido(s) listos
                </button>
              ) : (
                <button
                  type="button"
                  className="btn lime full"
                  onClick={() => sendMissingListToShopping(planMissing)}
                >
                  <ShoppingCart size={16} /> Enviar {planMissing.length} faltante(s) del plan a Lista de compras
                </button>
              )}
            </div>
          )}
        </>
      )}

      {/* Bloque para registrar producción individual */}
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

          <div style={{ marginBottom: 10 }}>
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

          <div className="grid-2" style={{ marginBottom: 10 }}>
            <label className="field-label" style={{ marginBottom: 0 }}>
              Fecha de preparación
              <input
                type="date"
                value={prepDate}
                onChange={(e) => setPrepDate(e.target.value)}
              />
            </label>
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
              <ChefHat size={16} /> {linkedOrder ? 'Registrar y marcar pedido listo' : 'Registrar producción'}
            </button>
          ) : (
            <button type="button" className="btn lime full" onClick={() => sendMissingListToShopping(missingReqs)}>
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
            const expInfo = getExpStatus(p.exp || '');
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
                    Prep: {formatDateShort(p.date)}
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
                Fecha de preparación: <strong style={{ color: 'var(--ink)' }}>{formatDateShort(detailProd.date)}</strong>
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
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn ghost sm" onClick={() => openEditProdModal(detailProd)}>
                  <Edit3 size={14} /> Editar
                </button>
                <button type="button" className="btn ghost sm" onClick={() => setDetailProd(null)}>
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Editar Producción Registrada */}
      {editProd && (
        <div className="modal-backdrop" onClick={() => setEditProd(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Editar preparación</h3>
              <button type="button" className="icon-btn" onClick={() => setEditProd(null)}>
                <X size={18} />
              </button>
            </div>
            <p className="page-sub" style={{ marginTop: 0, marginBottom: 12 }}>
              <strong>{editProd.name}</strong> — si cambias los lotes, el inventario y el stock producido se recalcularán automáticamente.
            </p>
            <form onSubmit={handleSaveEditProd}>
              <div style={{ marginBottom: 10 }}>
                <span style={{ fontSize: 12, color: 'var(--mut)', display: 'block', marginBottom: 5 }}>
                  Lotes horneados
                </span>
                <div className="stepper">
                  <button
                    type="button"
                    onClick={() =>
                      setEditForm((prev) => ({ ...prev, batches: Math.max(1, prev.batches - 1) }))
                    }
                    disabled={editForm.batches <= 1}
                  >
                    <Minus size={15} />
                  </button>
                  <b>{editForm.batches}</b>
                  <button
                    type="button"
                    className="plus"
                    onClick={() => setEditForm((prev) => ({ ...prev, batches: prev.batches + 1 }))}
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
                    value={editForm.date}
                    onChange={(e) => setEditForm({ ...editForm, date: e.target.value })}
                    required
                  />
                </label>
                <label className="field-label">
                  Fecha de vencimiento
                  <input
                    type="date"
                    value={editForm.exp}
                    onChange={(e) => setEditForm({ ...editForm, exp: e.target.value })}
                  />
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 14 }}>
                <button
                  type="button"
                  className="btn danger sm"
                  onClick={() => {
                    const target = editProd;
                    setEditProd(null);
                    setConfirmDelete(target);
                  }}
                >
                  <Trash2 size={14} /> Eliminar
                </button>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn ghost sm" onClick={() => setEditProd(null)}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn sm">
                    <Check size={15} /> Guardar cambios
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmación segura antes de borrar producción */}
      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--bad)' }}>
                <AlertTriangle size={18} /> Eliminar preparación
              </h3>
              <button className="icon-btn" onClick={() => setConfirmDelete(null)}><X size={18} /></button>
            </div>
            <p style={{ fontSize: 13.5, marginTop: 0, color: 'var(--ink-soft)' }}>
              ¿Seguro que deseas eliminar la preparación de <strong>{confirmDelete.name}</strong> ({formatDateShort(confirmDelete.date)})? Se devolverán al inventario los insumos usados y se descontará el stock producido. Esta acción no se puede deshacer.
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
