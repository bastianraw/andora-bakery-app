import { useState } from 'react';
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
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PAY_METHODS, formatDateShort, initials, money, today, uid } from '../lib/helpers';

const STATUSES = [
  { id: 'pend', label: 'Pendiente', tone: 'warn' },
  { id: 'listo', label: 'Listo', tone: 'lime' },
  { id: 'ent', label: 'Entregado', tone: 'ok' },
];

const ADVANCE_PCTS = [30, 50, 100];

const normName = (s) => (s || '').trim().toLowerCase();

const getOrderPaid = (o) => {
  if (Array.isArray(o.payments) && o.payments.length > 0) {
    return o.payments.reduce((a, p) => a + (+p.amount || 0), 0);
  }
  return o.sale ? +o.total || 0 : 0;
};

export default function Orders({ onOpenCustomers }) {
  const { state, updateState, showToast } = useApp();
  const [filter, setFilter] = useState('active'); // active | pend | listo | ent
  const [open, setOpen] = useState(false);

  // Modal de abono / cobro de saldo restante
  const [payModal, setPayModal] = useState(null); // { order, remaining, fromDeliver }
  const [payForm, setPayForm] = useState({ amount: '', payMethod: 'Yape', payRef: '', date: today() });

  const [form, setForm] = useState({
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
    st: 'pend',
  });

  const savedCustomers = [...(state.customers || [])].sort((a, b) =>
    (b.frequent ? 1 : 0) - (a.frequent ? 1 : 0) || a.name.localeCompare(b.name)
  );

  const openNew = () => {
    setForm({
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
      st: 'pend',
    });
    setOpen(true);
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

  const applyAdvancePct = (pct) => {
    const t = Math.max(0, +form.total || 0);
    if (!(t > 0)) return showToast('Primero escribe el total del pedido');
    setForm((prev) => ({ ...prev, advance: String(+((t * pct) / 100).toFixed(2)) }));
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.cust.trim() && !form.desc.trim()) {
      return showToast('Escribe el cliente o la descripción');
    }

    const custName = form.cust.trim() || 'Cliente';
    const custPhone = form.phone.trim();
    const total = Math.max(0, +form.total || 0);
    const adv = Math.min(total > 0 ? total : Infinity, Math.max(0, +form.advance || 0));
    const nowTs = Date.now();
    const todayStr = today();

    // Resolver o crear cliente si marcó "Cliente frecuente" o si ya existe por nombre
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
        concept: `${label}: ${custName} — ${form.desc.trim() || 'Pedido'}`,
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
      desc: form.desc.trim() || 'Pedido',
      flavor: form.flavor.trim(),
      filling: form.filling.trim(),
      notes: form.notes.trim(),
      total,
      due: form.due || '',
      st: form.st,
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
      return {
        ...prev,
        customers: nextCustomers,
        orders: [...(prev.orders || []), order],
        fin: newSaleEntry ? [...(prev.fin || []), newSaleEntry] : prev.fin || [],
      };
    });

    setFilter('active');
    setOpen(false);
    showToast(adv > 0 ? `Pedido registrado con adelanto de ${money(adv)}` : 'Pedido registrado');
  };

  const openPayModal = (order, fromDeliver = false) => {
    const paid = getOrderPaid(order);
    const remaining = Math.max(0, +((+order.total || 0) - paid).toFixed(2));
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
      orders: (prev.orders || []).map((o) => (o.id === order.id ? { ...o, st: nextSt } : o)),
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
      amount,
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
          amount,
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

  const handleDelete = (id) => {
    updateState((prev) => ({
      ...prev,
      orders: (prev.orders || []).filter((o) => o.id !== id),
    }));
    showToast('Pedido eliminado');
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
          </div>
          <div style={{ textAlign: 'right', flex: 'none' }}>
            <strong style={{ fontSize: 14.5 }}>{money(total)}</strong>
            <div style={{ marginTop: 2 }}>
              <span className={`tag ${stInfo.tone}`}>{stInfo.label}</span>
            </div>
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
          <button className="icon-btn" onClick={() => handleDelete(o.id)} aria-label="Eliminar pedido">
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Pedidos</h1>
          <p className="page-sub" style={{ margin: '2px 0 0' }}>Adelantos, saldos y entregas por cliente.</p>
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
                {/* Cabecera del cliente */}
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

                {/* Lista de pedidos del cliente (1 o varios stackeados) */}
                <div>{g.orders.map((o) => renderOrderItem(o, isStacked))}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Nuevo Pedido con Cliente Frecuente + Adelanto variable */}
      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Nuevo pedido</h3>
              <button className="icon-btn" onClick={() => setOpen(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleSave}>
              {savedCustomers.length > 0 && (
                <label className="field-label">
                  Elegir cliente guardado (opcional)
                  <select value={form.customerId} onChange={(e) => handleSelectCustomer(e.target.value)}>
                    <option value="">— Cliente nuevo —</option>
                    {savedCustomers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.frequent ? '★' : ''}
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

              {/* Bloque de Adelanto variable */}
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

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setOpen(false)}>Cancelar</button>
                <button type="submit" className="btn sm"><Check size={15} /> Guardar</button>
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
