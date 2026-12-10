import { useEffect, useState } from 'react';
import { Plus, X, Trash2, Check, Wallet } from 'lucide-react';
import { useApp } from '../context/AppContext';
import MonthPicker from '../components/MonthPicker';
import { PAY_METHODS, calcRecipe, formatDateTime, money, today, uid } from '../lib/helpers';

const PAY_PCTS = [30, 50, 100];

export default function Sales({ autoOpen, onAutoOpened }) {
  const { state, updateState, showToast } = useApp();
  const curMonth = today().slice(0, 7);
  const [month, setMonth] = useState(curMonth);
  const [open, setOpen] = useState(false);

  // Modal para cobrar saldo restante de una venta parcial
  const [balanceModal, setBalanceModal] = useState(null); // { sale, remaining }
  const [balForm, setBalForm] = useState({ amount: '', payMethod: 'Yape', payRef: '', date: today() });

  const [form, setForm] = useState({
    rid: '',
    qty: '1',
    amount: '', // Total de la venta
    paidNow: '', // Monto pagado ahora (vacío = pago completo 100%)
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
    const c = calcRecipe(recipe, state.ings);
    const qty = Math.max(0.1, +form.qty || 1);
    setForm((prev) => ({
      ...prev,
      rid,
      amount: c.priceUnit > 0 ? String(+(c.priceUnit * qty).toFixed(2)) : prev.amount,
      paidNow: '',
    }));
  };

  const handleQtyChange = (val) => {
    const recipe = state.recipes.find((r) => r.id === form.rid);
    if (recipe) {
      const c = calcRecipe(recipe, state.ings);
      const qty = Math.max(0, +val || 0);
      setForm((prev) => ({
        ...prev,
        qty: val,
        amount: qty > 0 && c.priceUnit > 0 ? String(+(c.priceUnit * qty).toFixed(2)) : prev.amount,
        paidNow: '',
      }));
    } else {
      setForm((prev) => ({ ...prev, qty: val }));
    }
  };

  const applyPayPct = (pct) => {
    const total = Math.max(0, +form.amount || 0);
    if (!(total > 0)) return showToast('Primero escribe el monto total de la venta');
    setForm((prev) => ({ ...prev, paidNow: String(+((total * pct) / 100).toFixed(2)) }));
  };

  const handleSave = (e) => {
    e.preventDefault();
    const total = +form.amount;
    if (!(total > 0)) return showToast('Escribe un monto total válido');

    const paidNow =
      form.paidNow !== ''
        ? Math.min(total, Math.max(0, +form.paidNow || 0))
        : total;

    if (!(paidNow > 0)) return showToast('El monto pagado debe ser mayor a 0');

    const remaining = Math.max(0, +(total - paidNow).toFixed(2));
    const isPartial = remaining > 0.01;
    const paidPct = Math.round((paidNow / total) * 100);

    const recipe = state.recipes.find((r) => r.id === form.rid);
    const qty = Math.max(0.01, +form.qty || 1);
    const baseConcept = form.concept.trim() || (recipe ? `Venta ${recipe.name} × ${qty}` : 'Venta');
    const concept = isPartial ? `${baseConcept} (Adelanto ${paidPct}%)` : baseConcept;
    const dateVal = form.date || today();

    const newSale = {
      id: uid(),
      date: dateVal,
      ts: Date.now(),
      type: 'in',
      concept,
      baseConcept,
      amount: paidNow,
      saleTotal: total,
      remaining,
      payMethod: form.payMethod,
      payRef: form.payRef.trim(),
      ...(recipe ? { items: [{ rid: recipe.id, q: qty }] } : {}),
    };

    updateState((prev) => ({
      ...prev,
      fin: [...(prev.fin || []), newSale],
      recipes: recipe
        ? prev.recipes.map((r) =>
            r.id === recipe.id ? { ...r, pt: Math.max(0, +((r.pt || 0) - qty).toFixed(2)) } : r
          )
        : prev.recipes,
    }));

    setMonth(dateVal.slice(0, 7));
    setOpen(false);
    showToast(
      isPartial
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
      concept: `Saldo${nextRem > 0.01 ? ' parcial' : ' final'}: ${sale.baseConcept || sale.concept}`,
      amount: payAmt,
      payMethod: balForm.payMethod,
      payRef: balForm.payRef.trim(),
      parentSaleId: sale.id,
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
    showToast(nextRem > 0.01 ? `Abono registrado · resta ${money(nextRem)}` : 'Saldo completado');
  };

  const handleDelete = (sale) => {
    updateState((prev) => {
      let nextRecipes = prev.recipes;
      if (sale.items?.length) {
        nextRecipes = prev.recipes.map((r) => {
          const match = sale.items.find((it) => it.rid === r.id);
          return match ? { ...r, pt: +((r.pt || 0) + match.q).toFixed(2) } : r;
        });
      }
      return {
        ...prev,
        recipes: nextRecipes,
        fin: (prev.fin || []).filter((f) => f.id !== sale.id),
      };
    });
    showToast('Venta eliminada');
  };

  const monthSales = (state.fin || [])
    .filter((f) => f.type === 'in' && (f.date || '').startsWith(month))
    .sort((a, b) => (b.ts || 0) - (a.ts || 0));

  const monthTotal = monthSales.reduce((acc, s) => acc + (+s.amount || 0), 0);

  const totalNum = Math.max(0, +form.amount || 0);
  const paidNum = form.paidNow !== '' ? Math.min(totalNum, Math.max(0, +form.paidNow || 0)) : totalNum;
  const previewRem = Math.max(0, +(totalNum - paidNum).toFixed(2));

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Ventas</h1>
          <p className="page-sub" style={{ margin: '2px 0 0' }}>Ingresos por método de pago y referencia.</p>
        </div>
        <button className="btn sm" onClick={openNew}>
          <Plus size={16} /> Venta
        </button>
      </div>

      {/* Tarjeta resumen con MonthPicker integrado */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <span style={{ fontSize: 12.5, color: 'var(--mut)', fontWeight: 600 }}>Ingresos del mes</span>
          <MonthPicker value={month} onChange={setMonth} maxMonth={curMonth} />
        </div>
        <div style={{ fontSize: 30, fontWeight: 700, color: 'var(--ink)' }}>{money(monthTotal)}</div>
        <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
          {monthSales.length} {monthSales.length === 1 ? 'venta' : 'ventas'}
        </div>
      </div>

      <div className="list-card">
        {monthSales.length === 0 ? (
          <p className="page-sub" style={{ padding: 16, margin: 0 }}>Sin ventas registradas en este mes.</p>
        ) : (
          monthSales.map((s) => {
            const hasRem = (+s.remaining || 0) > 0.01;
            return (
              <div key={s.id} className="list-row" style={{ cursor: 'default' }}>
                <div className="row-main">
                  <div className="row-title">{s.concept}</div>
                  <div className="row-sub">
                    {formatDateTime(s.date, s.ts)}
                    {s.saleTotal > s.amount ? ` · Total venta: ${money(s.saleTotal)}` : ''}
                  </div>
                  <div className="tag-row">
                    {s.payMethod && <span className="tag ok">{s.payMethod}</span>}
                    {s.payRef && <span className="tag">Op: {s.payRef}</span>}
                    {hasRem && <span className="tag warn">Resta {money(s.remaining)}</span>}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
                  <div style={{ textAlign: 'right' }}>
                    <strong style={{ color: 'var(--ok)', fontSize: 15, display: 'block' }}>+{money(s.amount)}</strong>
                    {hasRem && (
                      <button
                        type="button"
                        className="btn lime sm"
                        style={{ minHeight: 26, padding: '0 8px', fontSize: 11, marginTop: 3 }}
                        onClick={() => openBalanceModal(s)}
                      >
                        <Wallet size={11} /> Cobrar
                      </button>
                    )}
                  </div>
                  <button
                    className="icon-btn"
                    style={{ width: 32, height: 32 }}
                    onClick={() => handleDelete(s)}
                    aria-label="Eliminar venta"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Registrar Venta con Porcentaje / Pago Parcial */}
      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Registrar venta</h3>
              <button className="icon-btn" onClick={() => setOpen(false)}><X size={18} /></button>
            </div>

            <form onSubmit={handleSave}>
              <label className="field-label">
                Producto (opcional)
                <select value={form.rid} onChange={(e) => handleProductChange(e.target.value)}>
                  <option value="">Venta libre (sin descontar stock)</option>
                  {state.recipes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} {r.pt > 0 ? `(stock: ${r.pt})` : '(sin stock)'}
                    </option>
                  ))}
                </select>
              </label>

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
                  {form.rid ? 'Cantidad' : 'Fecha'}
                  {form.rid ? (
                    <input
                      type="number"
                      step="any"
                      min="0.1"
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

              {/* Bloque de pago parcial / porcentaje puntual */}
              <div style={{ background: 'var(--field)', borderRadius: 12, padding: 11, marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink)' }}>
                    Monto pagado ahora (opcional)
                  </span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {PAY_PCTS.map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        className="chip"
                        style={{ padding: '2px 8px', fontSize: 11 }}
                        onClick={() => applyPayPct(pct)}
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
                  placeholder={totalNum > 0 ? `Vacío = pago completo (${money(totalNum)})` : 'Vacío = 100% del total'}
                  value={form.paidNow}
                  onChange={(e) => setForm({ ...form, paidNow: e.target.value })}
                  style={{ background: 'var(--card)' }}
                />

                {previewRem > 0.01 && (
                  <div style={{ fontSize: 12, color: 'var(--warn)', marginTop: 6 }}>
                    Se registrará <strong>{money(paidNum)}</strong> hoy y quedará pendiente{' '}
                    <strong>{money(previewRem)}</strong> por cobrar.
                  </div>
                )}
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
                Nro. de referencia / operación (opcional)
                <input
                  value={form.payRef}
                  onChange={(e) => setForm({ ...form, payRef: e.target.value })}
                  placeholder="Ej. 048291"
                />
              </label>

              <label className="field-label">
                Detalle / cliente (opcional)
                <input
                  value={form.concept}
                  onChange={(e) => setForm({ ...form, concept: e.target.value })}
                  placeholder="Ej. Pedido Ana - 6 cookies"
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
