export const MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];
export const MONTHS_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
export const DAYS_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
export const PAY_METHODS = ['Yape', 'Plin', 'Depósito', 'Efectivo'];

export const UNIT_INFO = {
  g: { label: 'gramos (g)', short: 'g', base: 'g', factor: 1, priceUnit: 'kg', priceFactor: 1000 },
  kg: { label: 'kilogramos (kg)', short: 'kg', base: 'g', factor: 1000, priceUnit: 'kg', priceFactor: 1 },
  ml: { label: 'mililitros (ml)', short: 'ml', base: 'ml', factor: 1, priceUnit: 'L', priceFactor: 1000 },
  l: { label: 'litros (L)', short: 'L', base: 'ml', factor: 1000, priceUnit: 'L', priceFactor: 1 },
  un: { label: 'unidades (un)', short: 'un', base: 'un', factor: 1, priceUnit: 'un', priceFactor: 1 },
  cm: { label: 'centímetros (cm)', short: 'cm', base: 'cm', factor: 1, priceUnit: 'm', priceFactor: 100 },
};

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const today = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const money = (n) => {
  const val = Number(n) || 0;
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(val).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}S/ ${abs}`;
};

export const formatQty = (q, unit = 'g') => {
  const n = Number(q) || 0;
  const u = UNIT_INFO[unit]?.short || unit || '';
  const formatted = Number.isInteger(n) ? String(n) : String(+n.toFixed(2));
  return `${formatted} ${u}`.trim();
};

export const initials = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

export const monthLabel = (ym) => {
  if (!ym || ym.length < 7) return '';
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return d.toLocaleDateString('es-PE', { month: 'long', year: 'numeric' });
};

export const shiftMonth = (ym, delta) => {
  const [y, m] = (ym || today().slice(0, 7)).split('-').map(Number);
  const d = new Date(y, (m || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/**
 * Formatea una fecha YYYY-MM-DD como "Mié 16 Dic"
 */
export const formatDateShort = (dateStr) => {
  if (!dateStr) return 'Sin fecha';
  const parts = String(dateStr).slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return String(dateStr);
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  if (isNaN(d.getTime())) return String(dateStr);
  return `${DAYS_SHORT[d.getDay()]} ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
};

/**
 * Formatea una fecha YYYY-MM-DD y opcionalmente un timestamp (ms) como "Mié 16 Dic | 6:06 pm"
 */
export const formatDateTime = (dateStr, ts) => {
  const base = dateStr
    ? formatDateShort(dateStr)
    : ts
    ? formatDateShort(new Date(ts).toISOString().slice(0, 10))
    : 'Sin fecha';
  if (!ts) return base;
  const d = new Date(ts);
  if (isNaN(d.getTime())) return base;
  let h = d.getHours();
  const min = String(d.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return `${base} | ${h}:${min} ${ampm}`;
};

export const recipeCategory = (r) => (r?.cat || '').trim() || 'General';

export const stockStatus = (item) => {
  const stock = Number(item?.stock) || 0;
  const min = Number(item?.min) || 0;
  if (stock <= 0) return { code: 'bad', label: 'Agotado' };
  if (min > 0 && stock <= min) return { code: 'warn', label: 'Bajo' };
  return { code: 'ok', label: 'OK' };
};

export const isSubRecipeId = (id) => String(id || '').startsWith('sub:');
export const toSubRecipeId = (rid) => `sub:${rid}`;
export const fromSubRecipeId = (id) => String(id || '').replace(/^sub:/, '');

/**
 * Desglosa recursivamente todos los insumos y empaques requeridos para hornear `batches` lotes
 * de una receta, expandiendo cualquier sub-receta (`sub:<recipeId>`) en sus ingredientes base.
 * Retorna Map<ingId, totalQty>.
 */
export const expandRecipeRequirements = (
  recipe,
  batches = 1,
  allRecipes = [],
  includeEmp = true,
  visited = new Set()
) => {
  const map = new Map();
  if (!recipe || !(batches > 0)) return map;

  const recMap = new Map((allRecipes || []).map((r) => [r.id, r]));
  const nextVisited = new Set(visited);
  if (recipe.id) nextVisited.add(recipe.id);

  const linesToProcess = includeEmp
    ? [...(recipe.lines || []), ...(recipe.empLines || [])]
    : [...(recipe.lines || [])];

  linesToProcess.forEach((l) => {
    const q = (Number(l.q) || 0) * batches;
    if (!(q > 0) || !l.i) return;

    if (isSubRecipeId(l.i)) {
      const subId = fromSubRecipeId(l.i);
      if (nextVisited.has(subId)) return; // Prevenir ciclos
      const subRec = recMap.get(subId);
      if (!subRec) return;
      const subYield = Math.max(0.01, Number(subRec.units) || 1);
      const subBatches = q / subYield;
      // En sub-recetas solo expandimos sus ingredientes (y sub-sub-recetas), no empaques de venta final
      const subMap = expandRecipeRequirements(subRec, subBatches, allRecipes, false, nextVisited);
      subMap.forEach((subQty, ingId) => {
        map.set(ingId, (map.get(ingId) || 0) + subQty);
      });
    } else {
      map.set(l.i, (map.get(l.i) || 0) + q);
    }
  });

  return map;
};

export const calcRecipe = (
  recipe,
  ings = [],
  priceOverrides = {},
  allRecipes = [],
  visited = new Set()
) => {
  const ingMap = new Map(ings.map((i) => [i.id, i]));
  const recMap = new Map((allRecipes || []).map((r) => [r.id, r]));
  const nextVisited = new Set(visited);
  if (recipe?.id) nextVisited.add(recipe.id);

  const costLines = (lines = []) =>
    lines.reduce((acc, l) => {
      const q = Number(l.q) || 0;
      if (!(q > 0) || !l.i) return acc;

      if (isSubRecipeId(l.i)) {
        const subId = fromSubRecipeId(l.i);
        if (nextVisited.has(subId)) return acc;
        const subRec = recMap.get(subId);
        if (!subRec) return acc;
        const subCalc = calcRecipe(subRec, ings, priceOverrides, allRecipes, nextVisited);
        return acc + q * (subCalc.costUnit || 0);
      }

      const item = ingMap.get(l.i);
      const unitPrice =
        priceOverrides && priceOverrides[l.i] !== undefined
          ? Number(priceOverrides[l.i]) || 0
          : item
          ? Number(item.price) || 0
          : Number(l.p) || 0;
      return acc + q * unitPrice;
    }, 0);

  const ingCost = costLines(recipe?.lines || []);
  const empCost = costLines(recipe?.empLines || []);
  const mermaPct = Number(recipe?.merma ?? 0) || 0;
  const svcPct = Number(recipe?.svc ?? 0) || 0;
  const ganPct = Number(recipe?.gan ?? 0) || 0;

  const mermaCost = ingCost * (mermaPct / 100);
  const svcCost = ingCost * (svcPct / 100);
  const totalBatch = ingCost + mermaCost + empCost + svcCost;
  const units = Math.max(0.01, Number(recipe?.units) || 1);
  const costUnit = totalBatch / units;
  const priceUnit = costUnit * (1 + ganPct / 100);
  const gainUnit = priceUnit - costUnit;
  const marginPct = priceUnit > 0 ? (gainUnit / priceUnit) * 100 : 0;

  const mold = recipe?.mode === 'mold';
  const slices = Math.max(1, Number(recipe?.slices) || 8);
  const totalSlices = units * slices;
  const sliceEmpCost = costLines(recipe?.sliceEmpLines || []);
  const sliceBase = mold ? costUnit / slices + sliceEmpCost : costUnit;
  const sliceGanPct = Number(recipe?.sliceGan ?? ganPct) || 0;
  const slicePrice = mold ? sliceBase * (1 + sliceGanPct / 100) : priceUnit;
  const sliceGain = slicePrice - sliceBase;

  return {
    ingCost,
    mermaPct,
    mermaCost,
    empCost,
    svcCost,
    totalBatch,
    units,
    costUnit,
    priceUnit,
    gainUnit,
    marginPct,
    mold,
    slices,
    totalSlices,
    sliceBase,
    sliceGanPct,
    sliceGain,
    slicePrice,
  };
};

export const calcBizMoney = (state) => {
  const cap = Number(state?.capital) || 0;
  const fin = state?.fin || [];
  const totalIn = fin.filter((f) => f.type === 'in').reduce((a, f) => a + (+f.amount || 0), 0);
  const totalOut = fin.filter((f) => f.type === 'out').reduce((a, f) => a + (+f.amount || 0), 0);
  const total = +(cap + totalIn - totalOut).toFixed(2);
  const caja = Math.max(0, Number(state?.caja?.disponible) || 0);
  const operating = +(total - caja).toFixed(2);
  return { total, caja, operating, totalIn, totalOut };
};

export const calcCajaImpact = (arg1, arg2, arg3) => {
  let amount = 0;
  let source = 'gen';
  let state = {};

  if (typeof arg1 === 'object' && arg1 !== null) {
    state = arg1;
    amount = Math.max(0, Number(arg2) || 0);
  } else {
    amount = Math.max(0, Number(arg1) || 0);
    source = arg2 || 'gen';
    state = arg3 || {};
  }

  const biz = calcBizMoney(state);
  if (source === 'caja') {
    const fromCaja = Math.min(amount, biz.caja);
    const newCaja = Math.max(0, +(biz.caja - amount).toFixed(2));
    const short = Math.max(0, +(amount - biz.total).toFixed(2));
    return {
      needsWarning: true,
      touchesCaja: true,
      fromCaja,
      newCaja,
      short,
      fromOperating: 0,
      remainingOperating: biz.operating,
    };
  }

  const fromOperating = Math.max(0, Math.min(amount, biz.operating));
  const fromCaja = Math.min(biz.caja, Math.max(0, +(amount - fromOperating).toFixed(2)));
  const newCaja = Math.max(0, +(biz.caja - fromCaja).toFixed(2));
  const short = Math.max(0, +(amount - biz.total).toFixed(2));
  const needsWarning = fromCaja > 0.01 || short > 0.01;

  return {
    needsWarning,
    touchesCaja: fromCaja > 0.01,
    fromCaja,
    newCaja,
    short,
    fromOperating,
    remainingOperating: +(biz.operating - amount).toFixed(2),
  };
};

export const compressImage = (file, maxWidth = 800, quality = 0.72) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

export const recipesUsingItem = (itemId, recipes = []) => {
  if (!itemId) return [];
  return (recipes || []).filter(
    (r) =>
      (r.lines || []).some((l) => l.i === itemId) ||
      (r.empLines || []).some((l) => l.i === itemId) ||
      (r.sliceEmpLines || []).some((l) => l.i === itemId)
  );
};

export const getOrderPaid = (order) => {
  if (!order) return 0;
  if (Array.isArray(order.payments) && order.payments.length > 0) {
    return +order.payments.reduce((a, p) => a + (+p.amount || 0), 0).toFixed(2);
  }
  return order.sale ? +(+order.total || 0).toFixed(2) : 0;
};

export const calcCustomerDebt = (state) => {
  const orders = state?.orders || [];
  const fin = state?.fin || [];

  const pendingOrders = [];
  let ordersDebt = 0;
  orders.forEach((o) => {
    const total = +o.total || 0;
    const paid = getOrderPaid(o);
    const rem = Math.max(0, +(total - paid).toFixed(2));
    if (rem > 0.01) {
      ordersDebt += rem;
      pendingOrders.push({
        id: o.id,
        kind: 'order',
        customer: o.cust || 'Cliente',
        desc: o.desc || 'Pedido',
        total,
        paid,
        remaining: rem,
        date: o.due || o.date || '',
      });
    }
  });

  const pendingSales = [];
  let salesDebt = 0;
  fin.forEach((f) => {
    if (f.type === 'in' && (+f.remaining || 0) > 0.01) {
      const rem = +(+f.remaining || 0).toFixed(2);
      salesDebt += rem;
      pendingSales.push({
        id: f.id,
        kind: 'sale',
        customer: f.customerName || 'Venta directa',
        desc: f.baseConcept || f.concept || 'Venta por cobrar',
        total: +f.saleTotal || rem,
        paid: Math.max(0, +((+f.saleTotal || rem) - rem).toFixed(2)),
        remaining: rem,
        date: f.date || '',
      });
    }
  });

  ordersDebt = +ordersDebt.toFixed(2);
  salesDebt = +salesDebt.toFixed(2);
  const totalDebt = +(ordersDebt + salesDebt).toFixed(2);
  const items = [...pendingOrders, ...pendingSales].sort((a, b) => b.remaining - a.remaining);

  return {
    totalDebt,
    ordersDebt,
    salesDebt,
    count: items.length,
    items,
  };
};
