import { useEffect, useState } from 'react';
import {
  Plus,
  X,
  Trash2,
  Check,
  Calendar,
  Phone,
  Star,
  Wallet,
  Users,
  Eye,
  Edit3,
  ChefHat,
  Package,
  AlertTriangle,
  MessageCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  PAY_METHODS,
  calcRecipe,
  formatDateShort,
  formatDateTime,
  getOrderPaid,
  initials,
  money,
  today,
  uid,
} from '../lib/helpers';

const STATUSES = [
  { id: 'pend', label: 'Pendiente', tone: 'warn' },
  { id: 'listo', label: 'Listo', tone: 'lime' },
  { id: 'ent', label: 'Entregado', tone: 'ok' },
];

const ADVANCE_PCTS = [30, 50, 100];

const normName = (s) => (s || '').trim().toLowerCase();

const buildOrderWhatsAppHref = (order, customers = [], bizName = 'Andora Bakery') => {
  if (!order) return '#';
  const paid = getOrderPaid(order);
  const total = +order.total || 0;
  const rem = Math.max(0, +(total - paid).toFixed(2));

  const lines = [
    `Hola ${order.cust || 'cliente'} 👋, te compartimos el resumen de tu pedido en *${bizName}*:`,
    '',
    `• Pedido: ${order.desc || 'Pedido'}`,
  ];
  if (order.flavor) lines.push(`• Sabor: ${order.flavor}`);
  if (order.filling) lines.push(`• Relleno: ${order.filling}`);
  if (order.due) lines.push(`• Fecha de entrega: ${formatDateShort(order.due)}`);
  if (order.discountPct > 0) lines.push(`• Descuento frecuente aplicado: ${order.discountPct}%`);
  lines.push(`• Total: ${money(total)}`);
  if (paid > 0) lines.push(`• Pagado / Adelanto: ${money(paid)}`);
  if (rem > 0.01) lines.push(`• Saldo pendiente: ${money(rem)}`);
  else if (total > 0) lines.push('• Estado de pago: Pagado completo ✅');
  if (order.notes) lines.push(`• Detalles: ${order.notes}`);
  lines.push('', '¡Gracias por tu preferencia! 🧁');

  const text = encodeURIComponent(lines.join('\n'));

  const linkedCust = order.customerId
    ? customers.find((c) => c.id === order.customerId)
    : customers.find((c) => normName(c.name) === normName(order.cust));
  const rawContact = String(order.phone || linkedCust?.phone || '').trim();
  if (rawContact && !rawContact.startsWith('@')) {
    const digits = rawContact.replace(/\D/g, '');
    if (digits.length >= 7) {
      const waNumber = digits.length === 9 && digits.startsWith('9') ? `51${digits}` : digits;
      return `https://wa.me/${waNumber}?text=${text}`;
    }
  }
  return `https://wa.me/?text=${text}`;
};

export default function Orders({ autoOpen, onAutoOpened, onOpenCustomers, onGoProduce }) {
  const { state, updateState, showToast } = useApp();
  const [filter, setFilter] = useState('active'); // active | pend | listo | ent
  const [open, setOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null); // null = crear, orderObj = editar

  // Pop-up de detalle (botón Ojo) y confirmación segura de borrado
  const [detailOrderId, setDetailOrderId] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  // Modal de abono / cobro de saldo restante
  const [payModal, setPayModal] = useState(null); // { order, remaining, fromDeliver }
  const [payForm, setPayForm] = useState({ amount: '', payMethod: 'Yape', payRef: '', date: today() });

  const [form, setForm] = useState({
    sourceMode: 'recipe', // recipe | stock | custom
    recipeId: '',
    qty: '1',
    customerId: '',
    cust: '',
    phone: '',
    saveFrequent: false,
    applyDiscount: true,
    desc: '',
    flavor: '',
    filling: '',
    notes: '',
    total: '',
    advance: '',
    payMethod: 'Yape',
    payRef: '',
    due: today(),
    st: 'pend',
  });

  useEffect(() => {
    if (autoOpen) {
      openNew();
      onAutoOpened?.();
    }
  }, [autoOpen]);

  const savedCustomers = [...(state.customers || [])].sort(
    (a, b) => (b.frequent ? 1 : 0) - (a.frequent ? 1 : 0) || a.name.localeCompare(b.name)
  );
  const readyRecipes = (state.recipes || []).filter((r) => (+r.pt || 0) > 0);
  const allRecipes = state.recipes || [];

  const openNew = () => {
    const defaultMode = allRecipes.length > 0 ? 'recipe' : 'custom';
    setEditingOrder(null);
    setForm({
      sourceMode: defaultMode,
      recipeId: '',
      qty: '1',
      customerId: '',
      cust: '',
      phone: '',
      saveFrequent: false,
      desc: '',
      flavor: '',
      filling: '',
      notes: '',
      total: '',
      advance: '',
      payMethod: 'Yape',
      payRef: '',
      due: today(),
      st: defaultMode === 'stock' ? 'listo' : 'pend',
    });
    setOpen(true);
  };

  const openEdit = (order) => {
    const custObj = order.customerId ? (state.customers || []).find((c) => c.id === order.customerId) : null;
    setDetailOrderId(null);
    setEditingOrder(order);
    setForm({
      sourceMode: order.sourceMode || (order.recipeId ? (order.needsPrep ? 'recipe' : 'stock') : 'custom'),
      recipeId: order.recipeId || '',
      qty: String(order.qty || 1),
      customerId: order.customerId || '',
      cust: order.cust || '',
      phone: order.phone || '',
      saveFrequent: !!custObj?.frequent,
      applyDiscount: order.discountPct > 0,
      desc: order.desc || '',
      flavor: order.flavor || '',
      filling: order.filling || '',
      notes: order.notes || '',
      total: order.subtotal ? String(order.subtotal) : order.total ? String(order.total) : '',
      advance: '',
      payMethod: 'Yape',
      payRef: '',
      due: order.due || today(),
      st: order.st || 'pend',
    });
    setOpen(true);
  };

  const applyRecipeSelection = (nextMode, nextRecipeId, nextQtyStr) => {
    const rec = allRecipes.find((r) => r.id === nextRecipeId);
    if (!rec) {
      setForm((prev) => ({ ...prev, sourceMode: nextMode, recipeId: nextRecipeId, qty: nextQtyStr }));
      return;
    }
    const qtyNum = Math.max(0.1, +nextQtyStr || 1);
    const c = calcRecipe(rec, state.ings, {}, state.recipes);
    const unitLabel = rec.mode === 'mold' ? 'molde(s)' : 'un.';
    const suggestedDesc = `${qtyNum} ${unitLabel} de ${rec.name}`;
    const suggestedTotal = c.priceUnit > 0 ? String(+(c.priceUnit * qtyNum).toFixed(2)) : '';

    setForm((prev) => ({
      ...prev,
      sourceMode: nextMode,
      recipeId: nextRecipeId,
      qty: nextQtyStr,
      desc: suggestedDesc,
      total: suggestedTotal || prev.total,
      st: editingOrder ? prev.st : nextMode === 'stock' ? 'listo' : 'pend',
    }));
  };

  const handleModeChange = (nextMode) => {
    if (nextMode === 'custom') {
      setForm((prev) => ({
        ...prev,
        sourceMode: 'custom',
        recipeId: '',
        st: editingOrder ? prev.st : 'pend',
      }));
      return;
    }
    const pool = nextMode === 'stock' ? readyRecipes : allRecipes;
    const validExisting = pool.some((r) => r.id === form.recipeId) ? form.recipeId : '';
    if (validExisting) {
      applyRecipeSelection(nextMode, validExisting, form.qty);
    } else {
      setForm((prev) => ({
        ...prev,
        sourceMode: nextMode,
        recipeId: '',
        st: editingOrder ? prev.st : nextMode === 'stock' ? 'listo' : 'pend',
      }));
    }
  };

  const handleSelectCustomer = (cid) => {
    if (!cid) {
      setForm((prev) => ({ ...prev, customerId: '', saveFrequent: false }));
      return;
    }
    const c = savedCustomers.find((x) => x.id === cid);
    if (!c) return;
    setForm((prev) => ({
      ...prev,
      customerId: c.id,
      cust: c.name,
      phone: c.phone || prev.phone,
      saveFrequent: !!c.frequent,
    }));
  };

  const matchedOrderCust = form.customerId
    ? savedCustomers.find((c) => c.id === form.customerId)
    : form.cust.trim()
    ? savedCustomers.find((c) => normName(c.name) === normName(form.cust))
    : null;
  const orderCustDiscountPct = Math.min(100, Math.max(0, +matchedOrderCust?.discount || 0));
  const activeOrderDiscountPct =
    orderCustDiscountPct > 0 && form.applyDiscount ? orderCustDiscountPct : 0;
  const rawOrderTotal = Math.max(0, +form.total || 0);
  const orderDiscountAmount =
    activeOrderDiscountPct > 0
      ? +(rawOrderTotal * (activeOrderDiscountPct / 100)).toFixed(2)
      : 0;
  const effectiveOrderTotal = Math.max(0, +(rawOrderTotal - orderDiscountAmount).toFixed(2));

  const applyAdvancePct = (pct) => {
    const t = effectiveOrderTotal;
    if (!(t > 0)) return showToast('Primero escribe el total del pedido');
    setForm((prev) => ({ ...prev, advance: String(+((t * pct) / 100).toFixed(2)) }));
  };

  const handleSave = (e) => {
    e.preventDefault();
    const isStockMode = form.sourceMode === 'stock';
    const isRecipeMode = form.sourceMode === 'recipe';
    const selectedRec = (isStockMode || isRecipeMode) && form.recipeId
      ? allRecipes.find((r) => r.id === form.recipeId)
      : null;

    if ((isStockMode || isRecipeMode) && !selectedRec) {
      return showToast(isStockMode ? 'Elige un producto con stock listo' : 'Elige la receta a preparar');
    }

    const qtyNum = Math.max(0.01, +form.qty || 1);

    // Validar stock disponible al crear pedido "De stock listo"
    if (!editingOrder && isStockMode && selectedRec) {
      const avail = +selectedRec.pt || 0;
      if (qtyNum > avail + 0.001) {
        return showToast(`Solo hay ${avail} disponible(s) de ${selectedRec.name}`);
      }
    }

    if (!form.cust.trim() && !form.desc.trim() && !selectedRec) {
      return showToast('Escribe el cliente o la descripción');
    }

    const custName = form.cust.trim() || 'Cliente';
    const custPhone = form.phone.trim();
    const total = effectiveOrderTotal;
    const nowTs = Date.now();
    const todayStr = today();
    const unitLabel = selectedRec?.mode === 'mold' ? 'molde(s)' : 'un.';
    const finalDesc =
      form.desc.trim() ||
      (selectedRec ? `${qtyNum} ${unitLabel} de ${selectedRec.name}` : 'Pedido');

    // Resolver o crear cliente
    let resolvedCustomerId = form.customerId || null;
    const existingByName = !resolvedCustomerId
      ? (state.customers || []).find((c) => normName(c.name) === normName(custName))
      : null;
    if (existingByName) resolvedCustomerId = existingByName.id;

    let newCustomerObj = null;
    if (form.saveFrequent && !resolvedCustomerId) {
      resolvedCustomerId = 'c' + uid();
      newCustomerObj = {
        id: resolvedCustomerId,
        name: custName,
        phone: custPhone,
        frequent: true,
        notes: '',
        ts: nowTs,
      };
    }

    // MODO EDICIÓN de pedido existente
    if (editingOrder) {
      const nextNeedsPrep =
        isRecipeMode && form.st !== 'ent' && form.st !== 'listo'
          ? true
          : false;
      const shouldDeductNew = isStockMode && !!selectedRec && form.st !== 'ent';

      updateState((prev) => {
        let nextCustomers = [...(prev.customers || [])];
        if (newCustomerObj) {
          nextCustomers.push(newCustomerObj);
        } else if (resolvedCustomerId && form.saveFrequent) {
          nextCustomers = nextCustomers.map((c) =>
            c.id === resolvedCustomerId ? { ...c, frequent: true, phone: custPhone || c.phone } : c
          );
        }

        // Reconciliar stock reservado (devolver lo anterior si aplicaba y descontar lo nuevo)
        let nextRecipes = (prev.recipes || []).map((r) => ({ ...r }));
        const hadDeducted =
          editingOrder.stockDeducted &&
          editingOrder.st !== 'ent' &&
          editingOrder.recipeId &&
          (+editingOrder.qty || 0) > 0;

        if (hadDeducted) {
          const oldRec = nextRecipes.find((r) => r.id === editingOrder.recipeId);
          if (oldRec) {
            oldRec.pt = +((+oldRec.pt || 0) + (+editingOrder.qty || 0)).toFixed(2);
          }
        }
        if (shouldDeductNew) {
          const newRec = nextRecipes.find((r) => r.id === selectedRec.id);
          if (newRec) {
            newRec.pt = Math.max(0, +((+newRec.pt || 0) - qtyNum).toFixed(2));
          }
        }

        const nextOrders = (prev.orders || []).map((o) =>
          o.id === editingOrder.id
            ? {
                ...o,
                customerId: resolvedCustomerId,
                cust: custName,
                phone: custPhone,
                desc: finalDesc,
                flavor: form.flavor.trim(),
                filling: form.filling.trim(),
                notes: form.notes.trim(),
                total,
                subtotal: activeOrderDiscountPct > 0 ? +rawOrderTotal.toFixed(2) : null,
                discountPct: activeOrderDiscountPct,
                discountAmount: orderDiscountAmount,
                due: form.due || '',
                st: form.st,
                sourceMode: form.sourceMode,
                recipeId: selectedRec ? selectedRec.id : null,
                recipeName: selectedRec ? selectedRec.name : '',
                qty: selectedRec ? qtyNum : null,
                needsPrep: nextNeedsPrep,
                stockDeducted: shouldDeductNew || (editingOrder.stockDeducted && form.st === 'ent'),
              }
            : o
        );

        return {
          ...prev,
          recipes: nextRecipes,
          customers: nextCustomers,
          orders: nextOrders,
        };
      });

      setOpen(false);
      setEditingOrder(null);
      showToast('Pedido actualizado');
      return;
    }

    // MODO CREACIÓN de nuevo pedido
    const adv = Math.min(total > 0 ? total : Infinity, Math.max(0, +form.advance || 0));
    const payments = [];
    let newSaleEntry = null;
    if (adv > 0) {
      const saleId = uid();
      const label = total > 0 && adv >= total - 0.01 ? 'Pago completo' : 'Adelanto';
      payments.push({
        id: uid(),
        saleId,
        date: todayStr,
        ts: nowTs,
        amount: adv,
        payMethod: form.payMethod,
        payRef: form.payRef.trim(),
        label,
      });
      newSaleEntry = {
        id: saleId,
        date: todayStr,
        ts: nowTs,
        type: 'in',
        concept: `${label}: ${custName} — ${finalDesc}`,
        amount: adv,
        payMethod: form.payMethod,
        payRef: form.payRef.trim(),
      };
    }

    const order = {
      id: uid(),
      ts: nowTs,
      customerId: resolvedCustomerId,
      cust: custName,
      phone: custPhone,
      desc: finalDesc,
      flavor: form.flavor.trim(),
      filling: form.filling.trim(),
      notes: form.notes.trim(),
      total,
      ...(activeOrderDiscountPct > 0 ? { subtotal: +rawOrderTotal.toFixed(2), discountPct: activeOrderDiscountPct, discountAmount: orderDiscountAmount } : {}),
      due: form.due || '',
      st: isStockMode ? 'listo' : form.st,
      sourceMode: form.sourceMode,
      recipeId: selectedRec ? selectedRec.id : null,
      recipeName: selectedRec ? selectedRec.name : '',
      qty: selectedRec ? qtyNum : null,
      needsPrep: isRecipeMode,
      stockDeducted: isStockMode && !!selectedRec,
      payments,
      sale: newSaleEntry && total > 0 && adv >= total - 0.01 ? newSaleEntry.id : null,
    };

    updateState((prev) => {
      let nextCustomers = [...(prev.customers || [])];
      if (newCustomerObj) {
        nextCustomers.push(newCustomerObj);
      } else if (resolvedCustomerId && form.saveFrequent) {
        nextCustomers = nextCustomers.map((c) =>
          c.id === resolvedCustomerId
            ? { ...c, frequent: true, phone: custPhone || c.phone }
            : c
        );
      }

      const nextRecipes =
        isStockMode && selectedRec
          ? (prev.recipes || []).map((r) =>
              r.id === selectedRec.id
                ? { ...r, pt: Math.max(0, +((+r.pt || 0) - qtyNum).toFixed(2)) }
                : r
            )
          : prev.recipes;

      return {
        ...prev,
        recipes: nextRecipes,
        customers: nextCustomers,
        orders: [...(prev.orders || []), order],
        fin: newSaleEntry ? [...(prev.fin || []), newSaleEntry] : prev.fin || [],
      };
    });

    setFilter('active');
    setOpen(false);
    showToast(
      isStockMode
        ? `Pedido reservado desde stock listo (${qtyNum} ${unitLabel})`
        : isRecipeMode
        ? 'Pedido guardado · Agregado a pendientes de producir'
        : adv > 0
        ? `Pedido registrado con adelanto de ${money(adv)}`
        : 'Pedido registrado'
    );
  };

  const openPayModal = (order, fromDeliver = false) => {
    const paid = getOrderPaid(order);
    const remaining = Math.max(0, +((+order.total || 0) - paid).toFixed(2));
    setDetailOrderId(null);
    setPayForm({
      amount: remaining > 0 ? String(remaining) : '',
      payMethod: 'Yape',
      payRef: '',
      date: today(),
    });
    setPayModal({ order, remaining, fromDeliver });
  };

  const handleStatusChange = (order, nextSt) => {
    if (order.st === nextSt) return;
    updateState((prev) => ({
      ...prev,
      orders: (prev.orders || []).map((o) =>
        o.id === order.id
          ? {
              ...o,
              st: nextSt,
              ...(nextSt !== 'pend' && o.needsPrep ? { needsPrep: false } : {}),
            }
          : o
      ),
    }));

    const paid = getOrderPaid(order);
    const remaining = Math.max(0, +((+order.total || 0) - paid).toFixed(2));

    if (nextSt === 'ent' && remaining > 0.01) {
      openPayModal(order, true);
    } else if (nextSt === 'ent') {
      showToast('Pedido movido a Entregados');
    }
  };

  const handleRegisterPayment = (e) => {
    e.preventDefault();
    if (!payModal) return;
    const amount = Math.max(0, +payForm.amount || 0);
    if (!(amount > 0)) return showToast('Escribe un monto válido');

    const { order, remaining } = payModal;
    const isFinal = amount >= remaining - 0.01;
    const saleId = uid();
    const label = isFinal ? 'Saldo final' : 'Abono';

    const newPayment = {
      id: uid(),
      saleId,
      date: payForm.date || today(),
      ts: Date.now(),
      amount: +amount.toFixed(2),
      payMethod: payForm.payMethod,
      payRef: payForm.payRef.trim(),
      label,
    };

    updateState((prev) => ({
      ...prev,
      fin: [
        ...(prev.fin || []),
        {
          id: saleId,
          date: payForm.date || today(),
          ts: Date.now(),
          type: 'in',
          concept: `${label}: ${order.cust} — ${order.desc}`,
          amount: +amount.toFixed(2),
          payMethod: payForm.payMethod,
          payRef: payForm.payRef.trim(),
        },
      ],
      orders: (prev.orders || []).map((o) => {
        if (o.id !== order.id) return o;
        const prevPays = Array.isArray(o.payments)
          ? o.payments
          : o.sale
          ? [{ id: o.sale, date: o.due || today(), amount: +o.total || 0, label: 'Pago' }]
          : [];
        const nextPays = [...prevPays, newPayment];
        const totalPaid = nextPays.reduce((a, p) => a + (+p.amount || 0), 0);
        return {
          ...o,
          payments: nextPays,
          sale: totalPaid >= (+o.total || 0) - 0.01 ? saleId : o.sale || null,
        };
      }),
    }));

    setPayModal(null);
    showToast(`Abono de ${money(amount)} registrado en Ventas`);
  };

  const executeDelete = (order) => {
    const linkedSaleIds = new Set(
      [
        ...(order.payments || []).map((p) => p.saleId),
        order.sale,
      ].filter(Boolean)
    );

    updateState((prev) => {
      let nextRecipes = prev.recipes;
      // Si se había descontado de stock listo y aún no estaba entregado, devolvemos el stock
      if (order.stockDeducted && order.st !== 'ent' && order.recipeId && (+order.qty || 0) > 0) {
        nextRecipes = (prev.recipes || []).map((r) =>
          r.id === order.recipeId
            ? { ...r, pt: +((+r.pt || 0) + (+order.qty || 0)).toFixed(2) }
            : r
        );
      }

      // Eliminar también los adelantos/abonos de este pedido registrados en Finanzas
      const nextFin =
        linkedSaleIds.size > 0
          ? (prev.fin || []).filter((f) => !linkedSaleIds.has(f.id) && !linkedSaleIds.has(f.parentSaleId))
          : prev.fin || [];

      return {
        ...prev,
        recipes: nextRecipes,
        fin: nextFin,
        orders: (prev.orders || []).filter((o) => o.id !== order.id),
      };
    });
    setConfirmDelete(null);
    setDetailOrderId(null);
    showToast(
      linkedSaleIds.size > 0
        ? 'Pedido y sus abonos eliminados'
        : 'Pedido eliminado'
    );
  };

  const allOrders = state.orders || [];
  const activeCount = allOrders.filter((o) => o.st !== 'ent').length;
  const entCount = allOrders.filter((o) => o.st === 'ent').length;

  const visibleOrders = allOrders
    .filter((o) => {
      if (filter === 'active') return o.st !== 'ent';
      return o.st === filter;
    })
    .sort((a, b) => (b.ts || 0) - (a.ts || 0));

  // Agrupar ("stackear") pedidos bajo el mismo cliente
  const groupsMap = new Map();
  visibleOrders.forEach((o) => {
    const cObj =
      (o.customerId && (state.customers || []).find((c) => c.id === o.customerId)) ||
      (state.customers || []).find((c) => normName(c.name) === normName(o.cust));
    const gKey = cObj ? `cid:${cObj.id}` : `nm:${normName(o.cust) || o.id}`;
    if (!groupsMap.has(gKey)) {
      groupsMap.set(gKey, {
        key: gKey,
        name: cObj?.name || o.cust || 'Cliente',
        phone: cObj?.phone || o.phone || '',
        frequent: !!cObj?.frequent,
        orders: [],
      });
    }
    const g = groupsMap.get(gKey);
    if (!g.phone && o.phone) g.phone = o.phone;
    g.orders.push(o);
  });

  const groups = [...groupsMap.values()].map((g) => {
    const totalSum = g.orders.reduce((a, o) => a + (+o.total || 0), 0);
    const paidSum = g.orders.reduce((a, o) => a + getOrderPaid(o), 0);
    const remSum = Math.max(0, +(totalSum - paidSum).toFixed(2));
    return { ...g, totalSum, paidSum, remSum };
  });

  const detailOrder = detailOrderId ? allOrders.find((o) => o.id === detailOrderId) : null;
  const detailPaid = detailOrder ? getOrderPaid(detailOrder) : 0;
  const detailRem = detailOrder ? Math.max(0, +((+detailOrder.total || 0) - detailPaid).toFixed(2)) : 0;
  const detailRecipe = detailOrder?.recipeId ? allRecipes.find((r) => r.id === detailOrder.recipeId) : null;

  const renderOrderItem = (o, isStacked) => {
    const stInfo = STATUSES.find((s) => s.id === o.st) || STATUSES[0];
    const total = +o.total || 0;
    const paid = getOrderPaid(o);
    const rem = Math.max(0, +(total - paid).toFixed(2));
    const pct = total > 0 ? Math.min(100, (paid / total) * 100) : 100;

    return (
      <div key={o.id} className={isStacked ? 'order-stack-item' : ''}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--ink)' }}>{o.desc}</div>
            {(o.flavor || o.filling || o.notes) && (
              <div style={{ fontSize: 12, color: 'var(--mut)', marginTop: 2, display: 'grid', gap: 1 }}>
                {o.flavor && <span>Sabor: {o.flavor}</span>}
                {o.filling && <span>Relleno: {o.filling}</span>}
                {o.notes && <span>Notas: {o.notes}</span>}
              </div>
            )}
            <div className="tag-row" style={{ marginTop: 4 }}>
              <span className={`tag ${stInfo.tone}`}>{stInfo.label}</span>
              {o.needsPrep && o.st !== 'ent' && (
                <span className="tag warn" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <ChefHat size={10} /> Por producir
                </span>
              )}
              {o.sourceMode === 'stock' && (
                <span className="tag ok" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <Package size={10} /> De stock listo
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, flex: 'none' }}>
            <strong style={{ fontSize: 14.5, paddingTop: 4 }}>{money(total)}</strong>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 32, height: 32 }}
              onClick={() => setDetailOrderId(o.id)}
              title="Ver detalle, editar o eliminar"
              aria-label="Ver detalle del pedido"
            >
              <Eye size={15} />
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, fontSize: 12, color: 'var(--mut)' }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {o.due && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Calendar size={12} /> {formatDateShort(o.due)}
              </span>
            )}
            {!isStacked && o.phone && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Phone size={12} /> {o.phone}
              </span>
            )}
          </div>
          {rem > 0.01 ? (
            <span>
              Pagado {money(paid)} · <strong style={{ color: 'var(--bad)' }}>Resta {money(rem)}</strong>
            </span>
          ) : (
            <span style={{ color: 'var(--ok)', fontWeight: 500 }}>Pagado completo</span>
          )}
        </div>

        {total > 0 && (
          <div className="pay-progress">
            <div className="pay-progress-bar" style={{ width: `${pct}%` }} />
          </div>
        )}

        <div style={{ display: 'flex', gap: 6, marginTop: 9, alignItems: 'center' }}>
          <div className="st-seg">
            {STATUSES.map((s) => (
              <button
                key={s.id}
                type="button"
                className={o.st === s.id ? 'on' : ''}
                onClick={() => handleStatusChange(o, s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>
          {rem > 0.01 && (
            <button
              type="button"
              className="btn lime sm"
              style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}
              onClick={() => openPayModal(o, false)}
              title="Registrar abono"
            >
              <Wallet size={13} /> Abonar
            </button>
          )}
        </div>
      </div>
    );
  };

  const selectedFormRecipe = form.recipeId ? allRecipes.find((r) => r.id === form.recipeId) : null;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Pedidos</h1>
          <p className="page-sub" style={{ margin: '2px 0 0' }}>Adelantos, producción pendiente y entregas.</p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {onOpenCustomers && (
            <button className="btn ghost sm" onClick={onOpenCustomers} title="Clientes y deudores">
              <Users size={15} /> Clientes
            </button>
          )}
          <button className="btn sm" onClick={openNew}>
            <Plus size={16} /> Pedido
          </button>
        </div>
      </div>

      <div className="chips">
        <button className={`chip ${filter === 'active' ? 'on' : ''}`} onClick={() => setFilter('active')}>
          Activos ({activeCount})
        </button>
        <button className={`chip ${filter === 'pend' ? 'on' : ''}`} onClick={() => setFilter('pend')}>
          Pendiente
        </button>
        <button className={`chip ${filter === 'listo' ? 'on' : ''}`} onClick={() => setFilter('listo')}>
          Listo
        </button>
        <button className={`chip ${filter === 'ent' ? 'on' : ''}`} onClick={() => setFilter('ent')}>
          Entregado ({entCount})
        </button>
      </div>

      {groups.length === 0 ? (
        <div className="card">
          <p className="page-sub" style={{ margin: 0 }}>
            {filter === 'active'
              ? 'No tienes pedidos activos pendientes.'
              : 'No hay pedidos en esta vista.'}
          </p>
        </div>
      ) : (
        <div className="responsive-cards">
          {groups.map((g) => {
            const isStacked = g.orders.length > 1;
            return (
              <div key={g.key} className="card" style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: isStacked ? 8 : 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                    <span className={`cust-avatar ${g.frequent ? 'freq' : ''}`} style={{ width: 32, height: 32, fontSize: 12 }}>
                      {initials(g.name)}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <strong style={{ fontSize: 15 }}>{g.name}</strong>
                        {g.frequent && <Star size={12} fill="var(--ink)" color="var(--ink)" />}
                      </div>
                      {isStacked && (
                        <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>
                          {g.orders.length} pedidos · Total {money(g.totalSum)}
                          {g.remSum > 0.01 ? ` · Debe ${money(g.remSum)}` : ' · Al día'}
                        </div>
                      )}
                    </div>
                  </div>
                  {isStacked && g.phone && (
                    <span style={{ fontSize: 11.5, color: 'var(--mut)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <Phone size={12} /> {g.phone}
                    </span>
                  )}
                </div>

                <div>{g.orders.map((o) => renderOrderItem(o, isStacked))}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pop-up Detalle del Pedido (desencadenado por el botón Ojo) */}
      {detailOrder && (
        <div className="modal-backdrop" onClick={() => setDetailOrderId(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Detalle del pedido</h3>
              <button className="icon-btn" onClick={() => setDetailOrderId(null)}><X size={18} /></button>
            </div>

            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 16.5, fontWeight: 600, color: 'var(--ink)' }}>{detailOrder.desc}</div>
              <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
                Cliente: <strong style={{ color: 'var(--ink)' }}>{detailOrder.cust}</strong>
                {detailOrder.phone ? ` · ${detailOrder.phone}` : ''}
              </div>
              <div className="tag-row" style={{ marginTop: 6 }}>
                <span className={`tag ${(STATUSES.find((s) => s.id === detailOrder.st) || STATUSES[0]).tone}`}>
                  {(STATUSES.find((s) => s.id === detailOrder.st) || STATUSES[0]).label}
                </span>
                {detailOrder.needsPrep && detailOrder.st !== 'ent' && (
                  <span className="tag warn">Pendiente de producir</span>
                )}
                {detailOrder.sourceMode === 'stock' && (
                  <span className="tag ok">De stock listo</span>
                )}
              </div>
            </div>

            {detailRecipe && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Receta vinculada</span>
                <strong>
                  {detailRecipe.name} ({detailOrder.qty || 1} {detailRecipe.mode === 'mold' ? 'molde(s)' : 'un.'})
                </strong>
              </div>
            )}
            <div className="sum-row">
              <span style={{ color: 'var(--mut)' }}>Fecha de entrega</span>
              <strong>{detailOrder.due ? formatDateShort(detailOrder.due) : 'Sin fecha'}</strong>
            </div>
            {detailOrder.flavor && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Sabor</span>
                <strong>{detailOrder.flavor}</strong>
              </div>
            )}
            {detailOrder.filling && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Relleno</span>
                <strong>{detailOrder.filling}</strong>
              </div>
            )}
            {detailOrder.notes && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Detalles</span>
                <strong style={{ textAlign: 'right', maxWidth: '65%' }}>{detailOrder.notes}</strong>
              </div>
            )}

            {detailOrder.discountPct > 0 && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Descuento frecuente ({detailOrder.discountPct}%)</span>
                <strong style={{ color: 'var(--ok)' }}>−{money(detailOrder.discountAmount || 0)}</strong>
              </div>
            )}
            <div className="sum-row">
              <span style={{ color: 'var(--mut)' }}>Total del pedido</span>
              <strong>{money(detailOrder.total)}</strong>
            </div>
            <div className="sum-row">
              <span style={{ color: 'var(--mut)' }}>Pagado</span>
              <strong style={{ color: 'var(--ok)' }}>{money(detailPaid)}</strong>
            </div>
            {detailRem > 0.01 && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Por cobrar</span>
                <strong style={{ color: 'var(--bad)' }}>{money(detailRem)}</strong>
              </div>
            )}

            {Array.isArray(detailOrder.payments) && detailOrder.payments.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="sum-section">Abonos registrados</div>
                {detailOrder.payments.map((p, idx) => (
                  <div key={`${p.id || idx}`} className="sum-row" style={{ fontSize: 12.5 }}>
                    <span>
                      {p.label || 'Abono'} · {formatDateTime(p.date, p.ts)}
                      {p.payMethod ? ` · ${p.payMethod}` : ''}
                    </span>
                    <strong style={{ color: 'var(--ok)' }}>+{money(p.amount)}</strong>
                  </div>
                ))}
              </div>
            )}

            {/* Acciones dentro del pop-up (WhatsApp, Editar, Ir a producir, Abonar y Eliminar seguro) */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
              <a
                href={buildOrderWhatsAppHref(detailOrder, state.customers || [], state.prefs?.bizName || 'Andora Bakery')}
                target="_blank"
                rel="noopener noreferrer"
                className="btn sm"
                style={{
                  flex: '1 1 100%',
                  textDecoration: 'none',
                  background: 'var(--ok)',
                  color: '#FFFFFF',
                }}
              >
                <MessageCircle size={15} /> Enviar resumen por WhatsApp
              </a>
              <button
                type="button"
                className="btn ghost sm"
                style={{ flex: 1 }}
                onClick={() => openEdit(detailOrder)}
              >
                <Edit3 size={14} /> Editar pedido
              </button>

              {detailOrder.needsPrep && detailOrder.st !== 'ent' && detailOrder.recipeId && onGoProduce && (
                <button
                  type="button"
                  className="btn sm"
                  style={{ flex: 1 }}
                  onClick={() => {
                    const target = detailOrder;
                    setDetailOrderId(null);
                    onGoProduce(target);
                  }}
                >
                  <ChefHat size={14} /> Producir ahora
                </button>
              )}

              {detailRem > 0.01 && (
                <button
                  type="button"
                  className="btn lime sm"
                  style={{ flex: 1 }}
                  onClick={() => openPayModal(detailOrder, false)}
                >
                  <Wallet size={14} /> Abonar
                </button>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
              <button
                type="button"
                className="btn danger sm"
                onClick={() => setConfirmDelete(detailOrder)}
              >
                <Trash2 size={14} /> Eliminar pedido
              </button>
              <button type="button" className="btn ghost sm" onClick={() => setDetailOrderId(null)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmación segura antes de borrar pedido */}
      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--bad)' }}>
                <AlertTriangle size={18} /> Eliminar pedido
              </h3>
              <button className="icon-btn" onClick={() => setConfirmDelete(null)}><X size={18} /></button>
            </div>
            <p style={{ fontSize: 13.5, marginTop: 0, color: 'var(--ink-soft)' }}>
              ¿Seguro que deseas eliminar el pedido <strong>{confirmDelete.desc}</strong> de <strong>{confirmDelete.cust}</strong>? Esta acción no se puede deshacer.
              {confirmDelete.stockDeducted && confirmDelete.st !== 'ent' && ' El stock reservado volverá a tus productos terminados.'}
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

      {/* Modal Nuevo / Editar Pedido */}
      {open && (
        <div className="modal-backdrop" onClick={() => { setOpen(false); setEditingOrder(null); }}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>{editingOrder ? 'Editar pedido' : 'Nuevo pedido'}</h3>
              <button className="icon-btn" onClick={() => { setOpen(false); setEditingOrder(null); }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave}>
              {/* Tipo de pedido: Receta por preparar / De stock listo / Libre */}
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 12, color: 'var(--mut)', marginBottom: 5 }}>Origen del producto</div>
                <div className="st-seg">
                  <button
                    type="button"
                    className={form.sourceMode === 'recipe' ? 'on' : ''}
                    onClick={() => handleModeChange('recipe')}
                  >
                    Por preparar
                  </button>
                  <button
                    type="button"
                    className={form.sourceMode === 'stock' ? 'on' : ''}
                    onClick={() => handleModeChange('stock')}
                  >
                    Stock listo ({readyRecipes.length})
                  </button>
                  <button
                    type="button"
                    className={form.sourceMode === 'custom' ? 'on' : ''}
                    onClick={() => handleModeChange('custom')}
                  >
                    Libre
                  </button>
                </div>
              </div>

              {form.sourceMode !== 'custom' && (
                <div style={{ background: 'var(--field)', borderRadius: 12, padding: 10, marginBottom: 10 }}>
                  <label className="field-label">
                    {form.sourceMode === 'stock'
                      ? 'Elegir producto ya producido'
                      : 'Elegir receta (quedará pendiente en Cocina y Producción)'}
                    <select
                      value={form.recipeId}
                      onChange={(e) => applyRecipeSelection(form.sourceMode, e.target.value, form.qty)}
                      style={{ background: 'var(--card)' }}
                    >
                      <option value="">
                        {form.sourceMode === 'stock'
                          ? readyRecipes.length > 0
                            ? '— Selecciona producto en stock —'
                            : 'No hay productos terminados en stock'
                          : '— Selecciona una receta —'}
                      </option>
                      {(form.sourceMode === 'stock' ? readyRecipes : allRecipes).map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} {form.sourceMode === 'stock' ? `(disponible: ${r.pt})` : `(rinde ${r.units})`}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="grid-2" style={{ alignItems: 'center' }}>
                    <label className="field-label" style={{ marginBottom: 0 }}>
                      Cantidad ({selectedFormRecipe?.mode === 'mold' ? 'moldes' : 'unidades'})
                      <input
                        type="number"
                        step="any"
                        min="0.1"
                        value={form.qty}
                        onChange={(e) => applyRecipeSelection(form.sourceMode, form.recipeId, e.target.value)}
                        style={{ background: 'var(--card)' }}
                      />
                    </label>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-soft)', paddingTop: 14 }}>
                      {form.sourceMode === 'recipe' && selectedFormRecipe ? (
                        <>≈ {Math.max(1, Math.ceil((+form.qty || 1) / Math.max(0.01, +selectedFormRecipe.units || 1)))} lote(s) por hornear</>
                      ) : form.sourceMode === 'stock' && selectedFormRecipe ? (
                        <>Stock actual: <strong>{selectedFormRecipe.pt}</strong></>
                      ) : null}
                    </div>
                  </div>
                </div>
              )}

              {savedCustomers.length > 0 && (
                <label className="field-label">
                  Elegir cliente guardado (opcional)
                  <select value={form.customerId} onChange={(e) => handleSelectCustomer(e.target.value)}>
                    <option value="">— Cliente nuevo —</option>
                    {savedCustomers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.frequent ? '★' : ''}{(+c.discount || 0) > 0 ? ` (−${c.discount}%)` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="grid-2">
                <label className="field-label">
                  Cliente
                  <input
                    value={form.cust}
                    onChange={(e) => setForm({ ...form, cust: e.target.value })}
                    placeholder="Nombre"
                  />
                </label>
                <label className="field-label">
                  Contacto
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="Teléfono / IG"
                  />
                </label>
              </div>

              <label className="chk-row" style={{ marginTop: 0, marginBottom: 10 }}>
                <input
                  type="checkbox"
                  checked={form.saveFrequent}
                  onChange={(e) => setForm({ ...form, saveFrequent: e.target.checked })}
                />
                <span>Guardar como cliente frecuente</span>
              </label>

              <label className="field-label">
                Descripción del pedido
                <input
                  value={form.desc}
                  onChange={(e) => setForm({ ...form, desc: e.target.value })}
                  placeholder="Ej. Caja de 12 cookies variadas"
                />
              </label>

              <div className="grid-2">
                <label className="field-label">
                  Sabor
                  <input value={form.flavor} onChange={(e) => setForm({ ...form, flavor: e.target.value })} />
                </label>
                <label className="field-label">
                  Relleno
                  <input value={form.filling} onChange={(e) => setForm({ ...form, filling: e.target.value })} />
                </label>
              </div>

              <label className="field-label">
                Detalles especiales
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Dedicatoria, alergias, horario..."
                />
              </label>

              <div className="grid-2">
                <label className="field-label">
                  Total (S/)
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="0.00"
                    value={form.total}
                    onChange={(e) => setForm({ ...form, total: e.target.value })}
                  />
                </label>
                <label className="field-label">
                  Fecha de entrega
                  <input type="date" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} />
                </label>
              </div>

              {orderCustDiscountPct > 0 && (
                <div
                  style={{
                    background: 'var(--accent-lime)',
                    borderRadius: 12,
                    padding: '9px 11px',
                    marginBottom: 10,
                  }}
                >
                  <label className="chk-row" style={{ margin: 0 }}>
                    <input
                      type="checkbox"
                      checked={form.applyDiscount}
                      onChange={(e) => setForm({ ...form, applyDiscount: e.target.checked })}
                    />
                    <span style={{ fontWeight: 500 }}>
                      Aplicar descuento frecuente de {matchedOrderCust.name} (−{orderCustDiscountPct}%)
                    </span>
                  </label>
                  {form.applyDiscount && rawOrderTotal > 0 && (
                    <div style={{ fontSize: 12, color: 'var(--ink-soft)', marginTop: 5, paddingLeft: 29 }}>
                      Subtotal {money(rawOrderTotal)} − {money(orderDiscountAmount)} ={' '}
                      <strong style={{ color: 'var(--ink)' }}>Total final: {money(effectiveOrderTotal)}</strong>
                    </div>
                  )}
                </div>
              )}

              {/* Bloque de Adelanto solo al crear (al editar, los abonos se manejan con el botón Abonar) */}
              {!editingOrder && (
                <div style={{ background: 'var(--field)', borderRadius: 12, padding: 11, marginTop: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink)' }}>Abono de adelanto (opcional)</span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {ADVANCE_PCTS.map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          className="chip"
                          style={{ padding: '2px 8px', fontSize: 11 }}
                          onClick={() => applyAdvancePct(pct)}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>

                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="Monto adelantado (S/)"
                    value={form.advance}
                    onChange={(e) => setForm({ ...form, advance: e.target.value })}
                    style={{ background: 'var(--card)' }}
                  />

                  {+form.advance > 0 && (
                    <div style={{ marginTop: 8 }}>
                      <div className="chips" style={{ paddingBottom: 0, marginBottom: 6 }}>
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
                      <input
                        value={form.payRef}
                        onChange={(e) => setForm({ ...form, payRef: e.target.value })}
                        placeholder="Nro. de operación (opcional)"
                        style={{ background: 'var(--card)' }}
                      />
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => { setOpen(false); setEditingOrder(null); }}>
                  Cancelar
                </button>
                <button type="submit" className="btn sm">
                  <Check size={15} /> {editingOrder ? 'Guardar cambios' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Abonar / Cobrar saldo restante */}
      {payModal && (
        <div className="modal-backdrop" onClick={() => setPayModal(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>{payModal.fromDeliver ? 'Pedido entregado · Cobrar saldo' : 'Registrar abono'}</h3>
              <button className="icon-btn" onClick={() => setPayModal(null)}><X size={18} /></button>
            </div>
            <p style={{ marginTop: 0, fontSize: 13.5, color: 'var(--mut)' }}>
              {payModal.order.cust} — {payModal.order.desc}.<br />
              Resta por pagar: <strong style={{ color: 'var(--ink)' }}>{money(payModal.remaining)}</strong>
            </p>
            <form onSubmit={handleRegisterPayment}>
              <div className="grid-2">
                <label className="field-label">
                  Monto a abonar (S/)
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={payForm.amount}
                    onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                    required
                  />
                </label>
                <label className="field-label">
                  Fecha
                  <input
                    type="date"
                    value={payForm.date}
                    onChange={(e) => setPayForm({ ...payForm, date: e.target.value })}
                  />
                </label>
              </div>

              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 12, color: 'var(--mut)', marginBottom: 5 }}>Forma de pago</div>
                <div className="chips" style={{ paddingBottom: 0, marginBottom: 0 }}>
                  {PAY_METHODS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`chip ${payForm.payMethod === m ? 'on' : ''}`}
                      onClick={() => setPayForm({ ...payForm, payMethod: m })}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <label className="field-label">
                Nro. de referencia / operación (opcional)
                <input
                  value={payForm.payRef}
                  onChange={(e) => setPayForm({ ...payForm, payRef: e.target.value })}
                  placeholder="Ej. 048291"
                />
              </label>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setPayModal(null)}>
                  {payModal.fromDeliver ? 'Dejar como deuda' : 'Cancelar'}
                </button>
                <button type="submit" className="btn sm"><Check size={15} /> Registrar pago</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
