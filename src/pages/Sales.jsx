import { useEffect, useState } from 'react';
import { Plus, X, Trash2, Check, Wallet, ChevronRight, AlertTriangle, Search, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import MonthPicker from '../components/MonthPicker';
import { PAY_METHODS, calcRecipe, formatDateTime, money, today, uid } from '../lib/helpers';

const PAY_PCTS = [30, 50, 100];

export default function Sales({ autoOpen, onAutoOpened }) {
  const { state, updateState, showToast } = useApp();
  const curMonth = today().slice(0, 7);
  const [month, setMonth] = useState(curMonth);
  const [open, setOpen] = useState(false);
  const [custDropOpen, setCustDropOpen] = useState(false);

  // Pop-up de detalle y confirmación de borrado
  const [detailSale, setDetailSale] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  // Modal para cobrar saldo restante de una venta parcial / por cobrar
  const [balanceModal, setBalanceModal] = useState(null); // { sale, remaining }
  const [balForm, setBalForm] = useState({ amount: '', payMethod: 'Yape', payRef: '', date: today() });

  const [form, setForm] = useState({
    rid: '',
    qty: '1',
    amount: '', // Total de la venta
    paidNow: '', // Monto pagado ahora (vacío = pago completo 100%, '0' = Por cobrar)
    customerName: '',
    applyDiscount: true,
    concept: '',
    payMethod: 'Yape',
    payRef: '',
    date: today(),
  });

  useEffect(() => {
    if (autoOpen) {
      openNew();
      onAutoOpened?.();
    }
  }, [autoOpen]);

  const openNew = () => {
    setForm({
      rid: '',
      qty: '1',
      amount: '',
      paidNow: '',
      customerName: '',
      concept: '',
      payMethod: 'Yape',
      payRef: '',
      date: month === curMonth ? today() : `${month}-01`,
    });
    setOpen(true);
  };

  const handleProductChange = (rid) => {
    const recipe = state.recipes.find((r) => r.id === rid);
    if (!recipe) {
      setForm((prev) => ({ ...prev, rid: '' }));
      return;
    }
    const c = calcRecipe(recipe, state.ings, {}, state.recipes);
    const qty = Math.max(0.1, +form.qty || 1);
    setForm((prev) => ({
      ...prev,
      rid,
      amount: c.priceUnit > 0 ? String(+(c.priceUnit * qty).toFixed(2)) : prev.amount,
      paidNow: prev.paidNow === '0' ? '0' : '',
    }));
  };

  const handleQtyChange = (val) => {
    const recipe = state.recipes.find((r) => r.id === form.rid);
    if (recipe) {
      const c = calcRecipe(recipe, state.ings, {}, state.recipes);
      const qty = Math.max(0, +val || 0);
      setForm((prev) => ({
        ...prev,
        qty: val,
        amount: qty > 0 && c.priceUnit > 0 ? String(+(c.priceUnit * qty).toFixed(2)) : prev.amount,
        paidNow: prev.paidNow === '0' ? '0' : '',
      }));
    } else {
      setForm((prev) => ({ ...prev, qty: val }));
    }
  };

  const matchedFormCust = form.customerName.trim()
    ? (state.customers || []).find(
        (c) => (c.name || '').trim().toLowerCase() === form.customerName.trim().toLowerCase()
      )
    : null;
  const custDiscountPct = Math.min(100, Math.max(0, +matchedFormCust?.discount || 0));
  const activeDiscountPct = custDiscountPct > 0 && form.applyDiscount ? custDiscountPct : 0;
  const rawTotalNum = Math.max(0, +form.amount || 0);
  const discountAmount =
    activeDiscountPct > 0 ? +(rawTotalNum * (activeDiscountPct / 100)).toFixed(2) : 0;
  const effectiveTotalNum = Math.max(0, +(rawTotalNum - discountAmount).toFixed(2));

  const applyPayPct = (pct) => {
    if (pct === 0) {
      setForm((prev) => ({ ...prev, paidNow: '0' }));
      return;
    }
    const total = effectiveTotalNum;
    if (!(total > 0)) return showToast('Primero escribe el monto total de la venta');
    setForm((prev) => ({ ...prev, paidNow: String(+((total * pct) / 100).toFixed(2)) }));
  };

  const handleSave = (e) => {
    e.preventDefault();
    const rawTotal = +form.amount;
    if (!(rawTotal > 0)) return showToast('Escribe un monto total válido');
    const total = effectiveTotalNum;

    const rawPaid = String(form.paidNow).trim();
    const paidNow =
      rawPaid !== ''
        ? Math.min(total, Math.max(0, +rawPaid || 0))
        : total;

    const remaining = Math.max(0, +(total - paidNow).toFixed(2));
    const isUnpaid = paidNow <= 0.001;
    const isPartial = !isUnpaid && remaining > 0.01;
    const paidPct = Math.round((paidNow / total) * 100);

    const recipe = form.rid ? state.recipes.find((r) => r.id === form.rid && (+r.pt || 0) > 0) : null;
    if (form.rid && !recipe) {
      return showToast('Ese producto ya no tiene stock producido disponible');
    }
    const qty = Math.max(0.01, +form.qty || 1);
    if (recipe && qty > (+recipe.pt || 0) + 0.001) {
      const unitTxt = recipe.mode === 'mold' ? 'molde(s)' : 'un.';
      return showToast(`Solo hay ${recipe.pt} ${unitTxt} disponible(s) en Producido`);
    }
    const custName = form.customerName.trim();
    const matchedCust = custName
      ? (state.customers || []).find((c) => (c.name || '').trim().toLowerCase() === custName.toLowerCase())
      : null;

    const defaultDesc = recipe ? `Venta ${recipe.name} × ${qty}` : 'Venta';
    const rawConcept =
      form.concept.trim() ||
      (custName ? `${custName} — ${defaultDesc}` : defaultDesc);
    const baseConcept =
      activeDiscountPct > 0 ? `${rawConcept} (Desc. ${activeDiscountPct}%)` : rawConcept;

    const concept = isUnpaid
      ? `${baseConcept} (Por cobrar)`
      : isPartial
      ? `${baseConcept} (Adelanto ${paidPct}%)`
      : baseConcept;

    const dateVal = form.date || today();

    const newSale = {
      id: uid(),
      date: dateVal,
      ts: Date.now(),
      type: 'in',
      concept,
      baseConcept,
      amount: +paidNow.toFixed(2),
      saleTotal: +total.toFixed(2),
      remaining,
      payMethod: isUnpaid ? '' : form.payMethod,
      payRef: isUnpaid ? '' : form.payRef.trim(),
      ...(activeDiscountPct > 0 ? { discountPct: activeDiscountPct, discountAmount, subtotal: +rawTotal.toFixed(2) } : {}),
      ...(custName ? { customerName: custName } : {}),
      ...(matchedCust ? { customerId: matchedCust.id } : {}),
      ...(recipe ? { items: [{ rid: recipe.id, name: recipe.name, q: qty }] } : {}),
    };

    updateState((prev) => ({
      ...prev,
      fin: [...(prev.fin || []), newSale],
      recipes: recipe
        ? prev.recipes.map((r) => {
            if (r.id !== recipe.id) return r;
            const nextPt = Math.max(0, +((+r.pt || 0) - qty).toFixed(2));
            return { ...r, pt: nextPt, exp: nextPt > 0 ? r.exp : '' };
          })
        : prev.recipes,
    }));

    setMonth(dateVal.slice(0, 7));
    setOpen(false);
    showToast(
      isUnpaid
        ? `Venta por cobrar de ${money(total)} registrada`
        : isPartial
        ? `Adelanto de ${money(paidNow)} registrado (resta ${money(remaining)})`
        : 'Venta registrada'
    );
  };

  const openBalanceModal = (sale) => {
    const rem = Math.max(0, +sale.remaining || 0);
    setBalForm({
      amount: String(rem),
      payMethod: 'Yape',
      payRef: '',
      date: today(),
    });
    setDetailSale(null);
    setBalanceModal({ sale, remaining: rem });
  };

  const handlePayBalance = (e) => {
    e.preventDefault();
    if (!balanceModal) return;
    const payAmt = Math.max(0, +balForm.amount || 0);
    if (!(payAmt > 0)) return showToast('Escribe un monto válido');

    const { sale, remaining } = balanceModal;
    const applied = Math.min(remaining, payAmt);
    const nextRem = Math.max(0, +(remaining - applied).toFixed(2));
    const dateVal = balForm.date || today();

    const balanceEntry = {
      id: uid(),
      date: dateVal,
      ts: Date.now(),
      type: 'in',
      concept: `Cobro${nextRem > 0.01 ? ' parcial' : ' final'}: ${sale.baseConcept || sale.concept}`,
      amount: +payAmt.toFixed(2),
      payMethod: balForm.payMethod,
      payRef: balForm.payRef.trim(),
      parentSaleId: sale.id,
      ...(sale.customerName ? { customerName: sale.customerName } : {}),
      ...(sale.customerId ? { customerId: sale.customerId } : {}),
    };

    updateState((prev) => ({
      ...prev,
      fin: [
        ...(prev.fin || []).map((f) =>
          f.id === sale.id ? { ...f, remaining: nextRem } : f
        ),
        balanceEntry,
      ],
    }));

    setBalanceModal(null);
    showToast(nextRem > 0.01 ? `Cobro registrado · resta ${money(nextRem)}` : 'Venta cobrada al 100%');
  };

  const executeDelete = (sale) => {
    updateState((prev) => {
      let nextRecipes = prev.recipes;
      if (sale.items?.length) {
        nextRecipes = prev.recipes.map((r) => {
          const match = sale.items.find((it) => it.rid === r.id);
          return match ? { ...r, pt: +((r.pt || 0) + match.q).toFixed(2) } : r;
        });
      }

      let nextFin = (prev.fin || []).filter((f) => f.id !== sale.id);
      if (sale.parentSaleId) {
        // Si se elimina un cobro parcial/final, restaurar el saldo pendiente de la venta original
        nextFin = nextFin.map((f) =>
          f.id === sale.parentSaleId
            ? { ...f, remaining: +((+f.remaining || 0) + (+sale.amount || 0)).toFixed(2) }
            : f
        );
      } else {
        // Si se elimina la venta principal, eliminar también sus cobros parciales asociados
        nextFin = nextFin.filter((f) => f.parentSaleId !== sale.id);
      }

      return {
        ...prev,
        recipes: nextRecipes,
        fin: nextFin,
      };
    });
    setConfirmDelete(null);
    setDetailSale(null);
    showToast(sale.parentSaleId ? 'Cobro eliminado y saldo pendiente restaurado' : 'Venta eliminada');
  };

  const monthSales = (state.fin || [])
    .filter((f) => f.type === 'in' && (f.date || '').startsWith(month))
    .sort((a, b) => (b.ts || 0) - (a.ts || 0));

  const monthTotal = monthSales.reduce((acc, s) => acc + (+s.amount || 0), 0);
  const monthPending = monthSales.reduce((acc, s) => acc + Math.max(0, +s.remaining || 0), 0);

  const totalNum = effectiveTotalNum;
  const rawPaidStr = String(form.paidNow).trim();
  const isFormCredit = rawPaidStr !== '' && (+rawPaidStr || 0) <= 0.001;
  const paidNum = rawPaidStr !== '' ? Math.min(totalNum, Math.max(0, +rawPaidStr || 0)) : totalNum;
  const previewRem = Math.max(0, +(totalNum - paidNum).toFixed(2));

  const readyRecipes = (state.recipes || []).filter((r) => (+r.pt || 0) > 0);
  const custQuery = (form.customerName || '').trim().toLowerCase();
  const filteredCustomers = [...(state.customers || [])]
    .sort((a, b) => (b.frequent ? 1 : 0) - (a.frequent ? 1 : 0) || (a.name || '').localeCompare(b.name || ''))
    .filter((c) => !custQuery || (c.name || '').toLowerCase().includes(custQuery));
  const selectedReadyRecipe = form.rid ? readyRecipes.find((r) => r.id === form.rid) : null;

  // Cobros hijos asociados al detalle seleccionado
  const detailPayments = detailSale
    ? (state.fin || []).filter((f) => f.parentSaleId === detailSale.id)
    : [];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Ventas</h1>
          <p className="page-sub" style={{ margin: '2px 0 0' }}>Ingresos, abonos y ventas por cobrar.</p>
        </div>
        <button className="btn sm" onClick={openNew}>
          <Plus size={16} /> Venta
        </button>
      </div>

      {/* Tarjeta resumen con MonthPicker integrado */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <span style={{ fontSize: 12.5, color: 'var(--mut)', fontWeight: 600 }}>Ingresos cobrados del mes</span>
          <MonthPicker value={month} onChange={setMonth} maxMonth={curMonth} />
        </div>
        <div style={{ fontSize: 30, fontWeight: 700, color: 'var(--ink)' }}>{money(monthTotal)}</div>
        <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
          {monthSales.length} {monthSales.length === 1 ? 'registro' : 'registros'}
          {monthPending > 0.01 && (
            <> · <strong style={{ color: 'var(--bad)' }}>Por cobrar: {money(monthPending)}</strong></>
          )}
        </div>
      </div>

      <div className="list-card">
        {monthSales.length === 0 ? (
          <p className="page-sub" style={{ padding: 16, margin: 0 }}>Sin ventas registradas en este mes.</p>
        ) : (
          monthSales.map((s) => {
            const hasRem = (+s.remaining || 0) > 0.01;
            const isCreditZero = (+s.amount || 0) <= 0.001 && hasRem;
            return (
              <div
                key={s.id}
                className="list-row"
                role="button"
                tabIndex={0}
                onClick={() => setDetailSale(s)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setDetailSale(s);
                }}
              >
                <div className="row-main">
                  <div className="row-title">{s.concept}</div>
                  <div className="row-sub">
                    {formatDateTime(s.date, s.ts)}
                    {s.customerName ? ` · ${s.customerName}` : ''}
                    {s.saleTotal > s.amount ? ` · Total: ${money(s.saleTotal)}` : ''}
                  </div>
                  <div className="tag-row">
                    {s.payMethod && <span className="tag ok">{s.payMethod}</span>}
                    {s.payRef && <span className="tag">Op: {s.payRef}</span>}
                    {isCreditZero ? (
                      <span className="tag bad">Por cobrar {money(s.remaining)}</span>
                    ) : hasRem ? (
                      <span className="tag warn">Resta {money(s.remaining)}</span>
                    ) : null}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
                  <div style={{ textAlign: 'right' }}>
                    {isCreditZero ? (
                      <strong style={{ color: 'var(--bad)', fontSize: 14.5, display: 'block' }}>
                        {money(s.saleTotal || s.remaining)}
                      </strong>
                    ) : (
                      <strong style={{ color: 'var(--ok)', fontSize: 15, display: 'block' }}>
                        +{money(s.amount)}
                      </strong>
                    )}
                    {hasRem && (
                      <button
                        type="button"
                        className="btn lime sm"
                        style={{ minHeight: 26, padding: '0 8px', fontSize: 11, marginTop: 3 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          openBalanceModal(s);
                        }}
                      >
                        <Wallet size={11} /> Cobrar
                      </button>
                    )}
                  </div>
                  <ChevronRight size={16} color="var(--mut)" />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pop-up Detalle de Venta */}
      {detailSale && (
        <div className="modal-backdrop" onClick={() => setDetailSale(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Detalle de venta</h3>
              <button className="icon-btn" onClick={() => setDetailSale(null)}><X size={18} /></button>
            </div>

            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>
                {detailSale.baseConcept || detailSale.concept}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
                {formatDateTime(detailSale.date, detailSale.ts)}
              </div>
            </div>

            {detailSale.discountPct > 0 && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Descuento aplicado ({detailSale.discountPct}%)</span>
                <strong style={{ color: 'var(--ok)' }}>−{money(detailSale.discountAmount || 0)}</strong>
              </div>
            )}
            <div className="sum-row">
              <span style={{ color: 'var(--mut)' }}>Total de la venta</span>
              <strong>{money(detailSale.saleTotal || detailSale.amount)}</strong>
            </div>
            <div className="sum-row">
              <span style={{ color: 'var(--mut)' }}>Cobrado en este registro</span>
              <strong style={{ color: 'var(--ok)' }}>+{money(detailSale.amount)}</strong>
            </div>
            {(+detailSale.remaining || 0) > 0.01 && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Saldo pendiente por cobrar</span>
                <strong style={{ color: 'var(--bad)' }}>{money(detailSale.remaining)}</strong>
              </div>
            )}
            {detailSale.customerName && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Cliente</span>
                <strong>{detailSale.customerName}</strong>
              </div>
            )}
            <div className="sum-row">
              <span style={{ color: 'var(--mut)' }}>Método de pago</span>
              <strong>{detailSale.payMethod || 'Pendiente de cobro'}</strong>
            </div>
            {detailSale.payRef && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Nro. de operación</span>
                <strong>{detailSale.payRef}</strong>
              </div>
            )}
            {detailSale.items?.length > 0 && (
              <div className="sum-row">
                <span style={{ color: 'var(--mut)' }}>Producto descontado</span>
                <strong>
                  {detailSale.items
                    .map((it) => {
                      const rec = state.recipes.find((r) => r.id === it.rid);
                      return `${it.name || rec?.name || 'Producto'} × ${it.q}`;
                    })
                    .join(', ')}
                </strong>
              </div>
            )}

            {detailPayments.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="sum-section">Cobros posteriores registrados</div>
                {detailPayments.map((p) => (
                  <div key={p.id} className="sum-row" style={{ fontSize: 12.5 }}>
                    <span>
                      {formatDateTime(p.date, p.ts)} {p.payMethod ? `· ${p.payMethod}` : ''}
                    </span>
                    <strong style={{ color: 'var(--ok)' }}>+{money(p.amount)}</strong>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 16 }}>
              <button
                type="button"
                className="btn danger sm"
                onClick={() => setConfirmDelete(detailSale)}
              >
                <Trash2 size={14} /> Eliminar
              </button>

              <div style={{ display: 'flex', gap: 8 }}>
                {(+detailSale.remaining || 0) > 0.01 && (
                  <button
                    type="button"
                    className="btn lime sm"
                    onClick={() => openBalanceModal(detailSale)}
                  >
                    <Wallet size={14} /> Cobrar saldo
                  </button>
                )}
                <button type="button" className="btn ghost sm" onClick={() => setDetailSale(null)}>
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmación segura antes de borrar */}
      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--bad)' }}>
                <AlertTriangle size={18} /> Eliminar venta
              </h3>
              <button className="icon-btn" onClick={() => setConfirmDelete(null)}><X size={18} /></button>
            </div>
            <p style={{ fontSize: 13.5, marginTop: 0, color: 'var(--ink-soft)' }}>
              ¿Seguro que deseas eliminar <strong>{confirmDelete.concept}</strong>? Esta acción no se puede deshacer.
              {confirmDelete.items?.length > 0 && ' El stock descontado del producto volverá a tu inventario.'}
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

      {/* Modal Registrar Venta con Porcentaje / Por cobrar (S/ 0) */}
      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Registrar venta</h3>
              <button className="icon-btn" onClick={() => setOpen(false)}><X size={18} /></button>
            </div>

            <form onSubmit={handleSave}>
              <label className="field-label">
                Origen de la venta
                <select value={form.rid} onChange={(e) => handleProductChange(e.target.value)}>
                  <option value="">Venta libre (sin descontar stock)</option>
                  {readyRecipes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} (stock producido: {r.pt} {r.mode === 'mold' ? 'molde(s)' : 'un.'})
                    </option>
                  ))}
                </select>
              </label>
              {readyRecipes.length === 0 && (
                <div style={{ fontSize: 11.5, color: 'var(--mut)', marginTop: -4, marginBottom: 8 }}>
                  No tienes stock producido disponible ahora. Usa Venta libre o registra un Pedido en Cocina.
                </div>
              )}

              <div className="grid-2">
                <label className="field-label">
                  Monto total (S/)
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
                  {selectedReadyRecipe ? `Cantidad (máx. ${selectedReadyRecipe.pt})` : 'Fecha'}
                  {selectedReadyRecipe ? (
                    <input
                      type="number"
                      step="any"
                      min="0.1"
                      max={selectedReadyRecipe.pt}
                      value={form.qty}
                      onChange={(e) => handleQtyChange(e.target.value)}
                    />
                  ) : (
                    <input
                      type="date"
                      value={form.date}
                      onChange={(e) => setForm({ ...form, date: e.target.value })}
                    />
                  )}
                </label>
              </div>

              {form.rid && (
                <label className="field-label">
                  Fecha
                  <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
                </label>
              )}

              {/* Bloque de pago parcial o Por cobrar (S/ 0) */}
              <div style={{ background: 'var(--field)', borderRadius: 12, padding: 11, marginBottom: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink)', marginBottom: 6 }}>
                  Monto pagado ahora (opcional)
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
                  <button
                    type="button"
                    className={`chip ${isFormCredit ? 'on' : ''}`}
                    style={{ padding: '4px 10px', fontSize: 11.5 }}
                    onClick={() => applyPayPct(0)}
                  >
                    Por cobrar (S/ 0)
                  </button>
                  {PAY_PCTS.map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      className="chip"
                      style={{ padding: '4px 9px', fontSize: 11.5 }}
                      onClick={() => applyPayPct(pct)}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>

                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder={totalNum > 0 ? `Vacío = pago completo (${money(totalNum)})` : 'Vacío = 100% · 0 = por cobrar'}
                  value={form.paidNow}
                  onChange={(e) => setForm({ ...form, paidNow: e.target.value })}
                  style={{ background: 'var(--card)' }}
                />

                {isFormCredit && totalNum > 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--bad)', marginTop: 6 }}>
                    Quedará como <strong>Por cobrar ({money(totalNum)})</strong> y se sumará a la deuda de clientes.
                  </div>
                ) : previewRem > 0.01 ? (
                  <div style={{ fontSize: 12, color: 'var(--warn)', marginTop: 6 }}>
                    Se registrará <strong>{money(paidNum)}</strong> hoy y quedará pendiente{' '}
                    <strong>{money(previewRem)}</strong> por cobrar.
                  </div>
                ) : null}
              </div>

              {!isFormCredit ? (
                <>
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
                    Nro. de referencia / operación (opcional)
                    <input
                      value={form.payRef}
                      onChange={(e) => setForm({ ...form, payRef: e.target.value })}
                      placeholder="Ej. 048291"
                    />
                  </label>
                </>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--mut)', marginBottom: 10 }}>
                  Elegirás la forma de pago (Yape, Plin, Efectivo o Depósito) cuando cobres esta venta.
                </div>
              )}

              <div className="field-label" style={{ position: 'relative' }}>
                Cliente {isFormCredit || previewRem > 0.01 ? '(recomendado para deuda)' : '(opcional)'}
                <div style={{ position: 'relative', marginTop: 3 }}>
                  <input
                    type="text"
                    value={form.customerName}
                    onFocus={() => setCustDropOpen(true)}
                    onBlur={() => setTimeout(() => setCustDropOpen(false), 160)}
                    onChange={(e) => {
                      setForm({ ...form, customerName: e.target.value });
                      setCustDropOpen(true);
                    }}
                    placeholder="Buscar cliente o escribir nombre..."
                    style={{ paddingRight: 36 }}
                    autoComplete="off"
                  />
                  {form.customerName ? (
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setForm({ ...form, customerName: '' });
                        setCustDropOpen(true);
                      }}
                      style={{
                        position: 'absolute',
                        right: 8,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        border: 0,
                        background: 'transparent',
                        color: 'var(--mut)',
                        display: 'grid',
                        placeItems: 'center',
                        cursor: 'pointer',
                        padding: 4,
                      }}
                      aria-label="Limpiar cliente"
                    >
                      <X size={15} />
                    </button>
                  ) : (
                    <Search
                      size={16}
                      style={{
                        position: 'absolute',
                        right: 11,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--mut)',
                        pointerEvents: 'none',
                      }}
                    />
                  )}
                </div>

                {custDropOpen && (state.customers || []).length > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      top: 'calc(100% + 4px)',
                      background: 'var(--card)',
                      border: '1px solid var(--line)',
                      borderRadius: 'var(--radius-md)',
                      boxShadow: 'var(--shadow-float)',
                      maxHeight: 200,
                      overflowY: 'auto',
                      zIndex: 35,
                    }}
                  >
                    {filteredCustomers.length === 0 ? (
                      <div style={{ padding: '10px 12px', fontSize: 12.5, color: 'var(--mut)' }}>
                        Se guardará como cliente nuevo: <strong>{form.customerName}</strong>
                      </div>
                    ) : (
                      filteredCustomers.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setForm({ ...form, customerName: c.name });
                            setCustDropOpen(false);
                          }}
                          style={{
                            width: '100%',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                            textAlign: 'left',
                            padding: '10px 12px',
                            border: 0,
                            borderBottom: '1px solid var(--line)',
                            background: 'transparent',
                            color: 'var(--ink)',
                            font: 'inherit',
                            fontSize: 13.5,
                            cursor: 'pointer',
                          }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                            {c.frequent && <Star size={12} fill="var(--ink)" color="var(--ink)" />}
                            <span>{c.name}</span>
                          </span>
                          {(+c.discount || 0) > 0 ? (
                            <span className="tag lime" style={{ flex: 'none' }}>−{c.discount}%</span>
                          ) : c.frequent ? (
                            <span className="tag lime" style={{ flex: 'none' }}>Frecuente</span>
                          ) : c.phone ? (
                            <span style={{ fontSize: 11.5, color: 'var(--mut)', flex: 'none' }}>{c.phone}</span>
                          ) : null}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {custDiscountPct > 0 && (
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
                      Aplicar descuento frecuente de {matchedFormCust.name} (−{custDiscountPct}%)
                    </span>
                  </label>
                  {form.applyDiscount && rawTotalNum > 0 && (
                    <div style={{ fontSize: 12, color: 'var(--ink-soft)', marginTop: 5, paddingLeft: 29 }}>
                      Subtotal {money(rawTotalNum)} − {money(discountAmount)} ={' '}
                      <strong style={{ color: 'var(--ink)' }}>Total final: {money(effectiveTotalNum)}</strong>
                    </div>
                  )}
                </div>
              )}

              <label className="field-label">
                Detalle / concepto (opcional)
                <input
                  value={form.concept}
                  onChange={(e) => setForm({ ...form, concept: e.target.value })}
                  placeholder="Ej. Caja de 6 cookies"
                />
              </label>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setOpen(false)}>Cancelar</button>
                <button type="submit" className="btn sm"><Check size={15} /> Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Cobrar Saldo Restante */}
      {balanceModal && (
        <div className="modal-backdrop" onClick={() => setBalanceModal(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Cobrar saldo restante</h3>
              <button className="icon-btn" onClick={() => setBalanceModal(null)}><X size={18} /></button>
            </div>
            <p style={{ marginTop: 0, fontSize: 13.5, color: 'var(--mut)' }}>
              {balanceModal.sale.baseConcept || balanceModal.sale.concept}<br />
              Resta por cobrar: <strong style={{ color: 'var(--ink)' }}>{money(balanceModal.remaining)}</strong>
            </p>
            <form onSubmit={handlePayBalance}>
              <div className="grid-2">
                <label className="field-label">
                  Monto recibido (S/)
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={balForm.amount}
                    onChange={(e) => setBalForm({ ...balForm, amount: e.target.value })}
                    required
                  />
                </label>
                <label className="field-label">
                  Fecha
                  <input
                    type="date"
                    value={balForm.date}
                    onChange={(e) => setBalForm({ ...balForm, date: e.target.value })}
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
                      className={`chip ${balForm.payMethod === m ? 'on' : ''}`}
                      onClick={() => setBalForm({ ...balForm, payMethod: m })}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <label className="field-label">
                Nro. de operación (opcional)
                <input
                  value={balForm.payRef}
                  onChange={(e) => setBalForm({ ...balForm, payRef: e.target.value })}
                  placeholder="Ej. 048291"
                />
              </label>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setBalanceModal(null)}>Cancelar</button>
                <button type="submit" className="btn sm"><Check size={15} /> Registrar cobro</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
