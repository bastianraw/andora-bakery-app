import { useEffect, useState } from 'react';
import { X, Check, Search, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PAY_METHODS, calcRecipe, money, today, uid } from '../lib/helpers';

const PAY_PCTS = [30, 50, 100];

export default function NewSaleModal({ open, defaultDate, onClose, onSaved }) {
  const { state, updateState, showToast } = useApp();
  const [custDropOpen, setCustDropOpen] = useState(false);

  const [form, setForm] = useState({
    rid: '',
    qty: '1',
    amount: '',
    paidNow: '',
    customerName: '',
    applyDiscount: true,
    concept: '',
    payMethod: 'Yape',
    payRef: '',
    date: defaultDate || today(),
  });

  useEffect(() => {
    if (open) {
      setCustDropOpen(false);
      setForm({
        rid: '',
        qty: '1',
        amount: '',
        paidNow: '',
        customerName: '',
        applyDiscount: true,
        concept: '',
        payMethod: 'Yape',
        payRef: '',
        date: defaultDate || today(),
      });
    }
  }, [open, defaultDate]);

  if (!open) return null;

  const readyRecipes = (state.recipes || []).filter((r) => (+r.pt || 0) > 0);
  const selectedReadyRecipe = form.rid ? readyRecipes.find((r) => r.id === form.rid) : null;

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
    if (!(effectiveTotalNum > 0)) return showToast('Primero escribe el monto total de la venta');
    setForm((prev) => ({ ...prev, paidNow: String(+((effectiveTotalNum * pct) / 100).toFixed(2)) }));
  };

  const handleSave = (e) => {
    e.preventDefault();
    const rawTotal = +form.amount;
    if (!(rawTotal > 0)) return showToast('Escribe un monto total válido');
    const total = effectiveTotalNum;

    const rawPaid = String(form.paidNow).trim();
    const paidNow = rawPaid !== '' ? Math.min(total, Math.max(0, +rawPaid || 0)) : total;
    const remaining = Math.max(0, +(total - paidNow).toFixed(2));
    const isUnpaid = paidNow <= 0.001;
    const isPartial = !isUnpaid && remaining > 0.01;
    const paidPct = total > 0 ? Math.round((paidNow / total) * 100) : 100;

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
      form.concept.trim() || (custName ? `${custName} — ${defaultDesc}` : defaultDesc);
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
      ...(activeDiscountPct > 0
        ? { discountPct: activeDiscountPct, discountAmount, subtotal: +rawTotal.toFixed(2) }
        : {}),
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

    showToast(
      isUnpaid
        ? `Venta por cobrar de ${money(total)} registrada`
        : isPartial
        ? `Adelanto de ${money(paidNow)} registrado (resta ${money(remaining)})`
        : 'Venta registrada'
    );
    onSaved?.(dateVal);
    onClose?.();
  };

  const totalNum = effectiveTotalNum;
  const rawPaidStr = String(form.paidNow).trim();
  const isFormCredit = rawPaidStr !== '' && (+rawPaidStr || 0) <= 0.001;
  const paidNum = rawPaidStr !== '' ? Math.min(totalNum, Math.max(0, +rawPaidStr || 0)) : totalNum;
  const previewRem = Math.max(0, +(totalNum - paidNum).toFixed(2));

  const custQuery = (form.customerName || '').trim().toLowerCase();
  const filteredCustomers = [...(state.customers || [])]
    .sort((a, b) => (b.frequent ? 1 : 0) - (a.frequent ? 1 : 0) || (a.name || '').localeCompare(b.name || ''))
    .filter((c) => !custQuery || (c.name || '').toLowerCase().includes(custQuery));

  return (
    <div className="modal-backdrop" onClick={() => onClose?.()}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Registrar venta</h3>
          <button type="button" className="icon-btn" onClick={() => onClose?.()}>
            <X size={18} />
          </button>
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
              placeholder={
                totalNum > 0
                  ? `Vacío = pago completo (${money(totalNum)})`
                  : 'Vacío = 100% · 0 = por cobrar'
              }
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

          {/* Buscador personalizado de clientes */}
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
            <button type="button" className="btn ghost sm" onClick={() => onClose?.()}>
              Cancelar
            </button>
            <button type="submit" className="btn sm">
              <Check size={15} /> Guardar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
