import { useState } from 'react';
import {
  Search,
  Plus,
  X,
  Check,
  ChevronLeft,
  ChevronRight,
  Star,
  Phone,
  Edit3,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PAY_METHODS, formatDateShort, formatDateTime, initials, money, today, uid } from '../lib/helpers';

const normName = (s) => (s || '').trim().toLowerCase();

const getOrderPaid = (o) => {
  if (Array.isArray(o.payments) && o.payments.length > 0) {
    return o.payments.reduce((a, p) => a + (+p.amount || 0), 0);
  }
  return o.sale ? +o.total || 0 : 0;
};

export default function Customers({ onBackToHub }) {
  const { state, updateState, showToast } = useApp();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all'); // all | freq | debt
  const [activeKey, setActiveKey] = useState(null); // customer id or "name:<norm>"

  const [editModal, setEditModal] = useState(null); // null | 'new' | customerObj
  const [form, setForm] = useState({ name: '', phone: '', frequent: true, notes: '' });

  const [payModal, setPayModal] = useState(null); // { order, remaining }
  const [payForm, setPayForm] = useState({ amount: '', payMethod: 'Yape', payRef: '', date: today() });

  const savedCustomers = state.customers || [];
  const allOrders = state.orders || [];

  // Unificar clientes guardados + clientes que aparecen en pedidos (sin duplicar por nombre)
  const map = new Map();

  savedCustomers.forEach((c) => {
    const k = normName(c.name);
    map.set(c.id, {
      key: c.id,
      id: c.id,
      name: c.name,
      phone: c.phone || '',
      frequent: !!c.frequent,
      notes: c.notes || '',
      orders: [],
      _norm: k,
    });
  });

  allOrders.forEach((o) => {
    const k = normName(o.cust);
    let target = o.customerId && map.get(o.customerId);
    if (!target) {
      target = [...map.values()].find((c) => c._norm === k && k);
    }
    if (!target) {
      const virtualKey = `name:${k || o.id}`;
      target = map.get(virtualKey);
      if (!target) {
        target = {
          key: virtualKey,
          id: null,
          name: o.cust || 'Cliente',
          phone: o.phone || '',
          frequent: false,
          notes: '',
          orders: [],
          _norm: k,
        };
        map.set(virtualKey, target);
      }
    }
    if (!target.phone && o.phone) target.phone = o.phone;
    target.orders.push(o);
  });

  const directory = [...map.values()]
    .map((c) => {
      const ordersSorted = [...c.orders].sort((a, b) => (b.ts || 0) - (a.ts || 0));
      const totalBought = ordersSorted.reduce((a, o) => a + (+o.total || 0), 0);
      const totalPaid = ordersSorted.reduce((a, o) => a + getOrderPaid(o), 0);
      const debt = Math.max(0, +(totalBought - totalPaid).toFixed(2));
      const payments = [];
      ordersSorted.forEach((o) => {
        if (Array.isArray(o.payments) && o.payments.length > 0) {
          o.payments.forEach((p) => {
            payments.push({ ...p, orderDesc: o.desc, orderId: o.id });
          });
        } else if (o.sale && o.total > 0) {
          payments.push({
            id: o.sale,
            date: o.due || '',
            amount: +o.total,
            payMethod: '',
            label: 'Pago completo',
            orderDesc: o.desc,
            orderId: o.id,
          });
        }
      });
      payments.sort((a, b) => (b.ts || 0) - (a.ts || 0) || (b.date || '').localeCompare(a.date || ''));
      return { ...c, orders: ordersSorted, totalBought, totalPaid, debt, payments };
    })
    .sort((a, b) => b.debt - a.debt || (b.frequent ? 1 : 0) - (a.frequent ? 1 : 0) || a.name.localeCompare(b.name));

  const openNewCustomer = () => {
    setForm({ name: '', phone: '', frequent: true, notes: '' });
    setEditModal('new');
  };

  const openEditCustomer = (c) => {
    setForm({ name: c.name, phone: c.phone || '', frequent: !!c.frequent, notes: c.notes || '' });
    setEditModal(c);
  };

  const handleSaveCustomer = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return showToast('Escribe el nombre del cliente');

    if (editModal === 'new' || !editModal.id) {
      const newId = 'c' + uid();
      const created = {
        id: newId,
        name,
        phone: form.phone.trim(),
        frequent: !!form.frequent,
        notes: form.notes.trim(),
        ts: Date.now(),
      };
      const oldNorm = editModal !== 'new' ? editModal._norm : normName(name);
      updateState((prev) => ({
        ...prev,
        customers: [...(prev.customers || []), created],
        orders: (prev.orders || []).map((o) =>
          !o.customerId && normName(o.cust) === oldNorm ? { ...o, customerId: newId, cust: name } : o
        ),
      }));
      if (activeKey && editModal !== 'new') setActiveKey(newId);
      setEditModal(null);
      showToast('Cliente guardado');
    } else {
      updateState((prev) => ({
        ...prev,
        customers: (prev.customers || []).map((c) =>
          c.id === editModal.id
            ? { ...c, name, phone: form.phone.trim(), frequent: !!form.frequent, notes: form.notes.trim() }
            : c
        ),
        orders: (prev.orders || []).map((o) =>
          o.customerId === editModal.id ? { ...o, cust: name, phone: form.phone.trim() || o.phone } : o
        ),
      }));
      setEditModal(null);
      showToast('Cliente actualizado');
    }
  };

  const toggleFrequent = (c) => {
    if (c.id) {
      updateState((prev) => ({
        ...prev,
        customers: (prev.customers || []).map((x) =>
          x.id === c.id ? { ...x, frequent: !x.frequent } : x
        ),
      }));
      showToast(c.frequent ? 'Quitado de frecuentes' : 'Marcado como cliente frecuente');
    } else {
      const newId = 'c' + uid();
      updateState((prev) => ({
        ...prev,
        customers: [
          ...(prev.customers || []),
          { id: newId, name: c.name, phone: c.phone || '', frequent: true, notes: '', ts: Date.now() },
        ],
        orders: (prev.orders || []).map((o) =>
          !o.customerId && normName(o.cust) === c._norm ? { ...o, customerId: newId } : o
        ),
      }));
      setActiveKey(newId);
      showToast('Guardado como cliente frecuente');
    }
  };

  const deleteCustomer = (c) => {
    if (!c.id) return;
    if (!confirm(`¿Eliminar a "${c.name}" del directorio? Sus pedidos pasados se conservarán.`)) return;
    updateState((prev) => ({
      ...prev,
      customers: (prev.customers || []).filter((x) => x.id !== c.id),
      orders: (prev.orders || []).map((o) => (o.customerId === c.id ? { ...o, customerId: null } : o)),
    }));
    setActiveKey(null);
    showToast('Cliente eliminado del directorio');
  };

  const openPayModal = (order) => {
    const paid = getOrderPaid(order);
    const remaining = Math.max(0, +((+order.total || 0) - paid).toFixed(2));
    setPayForm({
      amount: remaining > 0 ? String(remaining) : '',
      payMethod: 'Yape',
      payRef: '',
      date: today(),
    });
    setPayModal({ order, remaining });
  };

  const handleRegisterPayment = (e) => {
    e.preventDefault();
    if (!payModal) return;
    const amount = Math.max(0, +payForm.amount || 0);
    if (!(amount > 0)) return showToast('Escribe un monto válido');

    const { order, remaining } = payModal;
    const isFinal = amount >= remaining - 0.01;
    const payId = uid();
    const saleId = uid();
    const label = isFinal ? 'Saldo final' : 'Abono';

    const newPayment = {
      id: payId,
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

  const activeCustomer = activeKey ? directory.find((c) => c.key === activeKey) : null;

  // Vista detalle del cliente (Historial de compras, productos, pagos y deuda)
  if (activeCustomer) {
    const unpaidOrders = activeCustomer.orders.filter((o) => (+o.total || 0) - getOrderPaid(o) > 0.01);

    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <button className="btn ghost sm" onClick={() => setActiveKey(null)}>
            <ChevronLeft size={16} /> Clientes
          </button>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className={`btn sm ${activeCustomer.frequent ? 'lime' : 'ghost'}`}
              onClick={() => toggleFrequent(activeCustomer)}
            >
              <Star size={14} fill={activeCustomer.frequent ? 'currentColor' : 'none'} />
              {activeCustomer.frequent ? 'Frecuente' : 'Hacer frecuente'}
            </button>
            <button className="btn ghost sm" onClick={() => openEditCustomer(activeCustomer)}>
              <Edit3 size={14} /> Editar
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <span className={`cust-avatar ${activeCustomer.frequent ? 'freq' : ''}`} style={{ width: 48, height: 48, fontSize: 16 }}>
            {initials(activeCustomer.name)}
          </span>
          <div>
            <h1 className="page-title" style={{ margin: 0 }}>{activeCustomer.name}</h1>
            <div style={{ fontSize: 12.5, color: 'var(--mut)', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {activeCustomer.phone && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Phone size={12} /> {activeCustomer.phone}
                </span>
              )}
              <span>{activeCustomer.orders.length} pedido(s)</span>
            </div>
          </div>
        </div>

        {activeCustomer.notes && (
          <div className="card" style={{ padding: '10px 14px', fontSize: 13 }}>
            <strong>Notas:</strong> {activeCustomer.notes}
          </div>
        )}

        {/* Resumen financiero del cliente */}
        <div className="metrics-3">
          <div className="metric-box">
            <small>Comprado</small>
            <strong>{money(activeCustomer.totalBought)}</strong>
          </div>
          <div className="metric-box">
            <small>Pagado</small>
            <strong style={{ color: 'var(--ok)' }}>{money(activeCustomer.totalPaid)}</strong>
          </div>
          <div className="metric-box">
            <small>Por pagar</small>
            <strong style={{ color: activeCustomer.debt > 0 ? 'var(--bad)' : 'var(--ink)' }}>
              {money(activeCustomer.debt)}
            </strong>
          </div>
        </div>

        {/* Pedidos y productos */}
        <div className="set-group-title">Compras y pedidos ({activeCustomer.orders.length})</div>
        <div className="list-card">
          {activeCustomer.orders.length === 0 ? (
            <p className="page-sub" style={{ padding: 14, margin: 0 }}>Aún no tiene pedidos registrados.</p>
          ) : (
            activeCustomer.orders.map((o) => {
              const paid = getOrderPaid(o);
              const total = +o.total || 0;
              const rem = Math.max(0, +(total - paid).toFixed(2));
              const pct = total > 0 ? Math.min(100, (paid / total) * 100) : 100;

              return (
                <div key={o.id} className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', cursor: 'default' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div className="row-main">
                      <div className="row-title">{o.desc}</div>
                      <div className="row-sub">
                        {o.due ? `Entrega: ${formatDateShort(o.due)}` : 'Sin fecha'}
                        {o.flavor ? ` · ${o.flavor}` : ''}
                      </div>
                    </div>
                    <strong style={{ fontSize: 14.5 }}>{money(total)}</strong>
                  </div>

                  <div className="pay-progress">
                    <div className="pay-progress-bar" style={{ width: `${pct}%` }} />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                    <span style={{ color: 'var(--mut)' }}>
                      Pagado: <strong style={{ color: 'var(--ok)' }}>{money(paid)}</strong>
                      {rem > 0 && (
                        <> · Resta: <strong style={{ color: 'var(--bad)' }}>{money(rem)}</strong></>
                      )}
                    </span>
                    {rem > 0 ? (
                      <button className="btn lime sm" style={{ minHeight: 28, padding: '0 10px', fontSize: 12 }} onClick={() => openPayModal(o)}>
                        <Wallet size={13} /> Abonar
                      </button>
                    ) : (
                      <span className="tag ok">Pagado</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Historial de pagos / abonos */}
        <div className="set-group-title">Historial de pagos ({activeCustomer.payments.length})</div>
        <div className="list-card">
          {activeCustomer.payments.length === 0 ? (
            <p className="page-sub" style={{ padding: 14, margin: 0 }}>Sin abonos registrados todavía.</p>
          ) : (
            activeCustomer.payments.map((p, idx) => (
              <div key={`${p.id}-${idx}`} className="list-row" style={{ cursor: 'default' }}>
                <div className="row-main">
                  <div className="row-title">{p.label || 'Abono'} · {p.orderDesc}</div>
                  <div className="row-sub">
                    {formatDateTime(p.date, p.ts)} {p.payMethod ? `· ${p.payMethod}` : ''} {p.payRef ? `· Op: ${p.payRef}` : ''}
                  </div>
                </div>
                <strong style={{ color: 'var(--ok)', fontSize: 14.5 }}>+{money(p.amount)}</strong>
              </div>
            ))
          )}
        </div>

        {activeCustomer.id && (
          <button className="btn danger sm full" style={{ marginTop: 6 }} onClick={() => deleteCustomer(activeCustomer)}>
            <Trash2 size={15} /> Eliminar del directorio
          </button>
        )}

        {/* Modal Registrar Abono */}
        {payModal && (
          <div className="modal-backdrop" onClick={() => setPayModal(null)}>
            <div className="modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <h3>Registrar abono</h3>
                <button className="icon-btn" onClick={() => setPayModal(null)}><X size={18} /></button>
              </div>
              <p className="page-sub" style={{ marginTop: 0, marginBottom: 10 }}>
                {payModal.order.desc} · Resta por pagar: <strong>{money(payModal.remaining)}</strong>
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
                  Nro. de operación (opcional)
                  <input
                    value={payForm.payRef}
                    onChange={(e) => setPayForm({ ...payForm, payRef: e.target.value })}
                    placeholder="Ej. 048291"
                  />
                </label>

                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                  <button type="button" className="btn ghost sm" onClick={() => setPayModal(null)}>Cancelar</button>
                  <button type="submit" className="btn sm"><Check size={15} /> Guardar abono</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Editar Cliente */}
        {editModal && (
          <div className="modal-backdrop" onClick={() => setEditModal(null)}>
            <div className="modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <h3>{editModal === 'new' ? 'Nuevo cliente' : 'Editar cliente'}</h3>
                <button className="icon-btn" onClick={() => setEditModal(null)}><X size={18} /></button>
              </div>
              <form onSubmit={handleSaveCustomer}>
                <label className="field-label">
                  Nombre
                  <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                </label>
                <label className="field-label">
                  Teléfono / Instagram
                  <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Ej. 997881641" />
                </label>
                <label className="chk-row">
                  <input
                    type="checkbox"
                    checked={form.frequent}
                    onChange={(e) => setForm({ ...form, frequent: e.target.checked })}
                  />
                  <span>Cliente frecuente</span>
                </label>
                <label className="field-label">
                  Notas / preferencias (opcional)
                  <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Ej. Prefiere sin nueces..." />
                </label>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                  <button type="button" className="btn ghost sm" onClick={() => setEditModal(null)}>Cancelar</button>
                  <button type="submit" className="btn sm"><Check size={15} /> Guardar</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Vista principal del directorio de clientes y deudores
  const debtorsCount = directory.filter((c) => c.debt > 0.01).length;
  const totalDebtAll = directory.reduce((a, c) => a + c.debt, 0);
  const freqCount = directory.filter((c) => c.frequent).length;

  const filtered = directory.filter((c) => {
    if (filter === 'freq' && !c.frequent) return false;
    if (filter === 'debt' && !(c.debt > 0.01)) return false;
    if (query && !c.name.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  });

  return (
    <div>
      {onBackToHub && (
        <button className="back-btn" onClick={onBackToHub}>
          <ChevronLeft size={15} /> Gestión
        </button>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Clientes</h1>
          <p className="page-sub" style={{ margin: '2px 0 0' }}>Frecuentes, deudores e historial de pagos.</p>
        </div>
        <button className="btn sm" onClick={openNewCustomer}>
          <Plus size={16} /> Cliente
        </button>
      </div>

      {totalDebtAll > 0 && (
        <div className="hero-dark-card" style={{ padding: '12px 15px' }}>
          <span style={{ fontSize: 12, opacity: 0.72 }}>Total por cobrar ({debtorsCount} {debtorsCount === 1 ? 'deudor' : 'deudores'})</span>
          <div className="hero-big-num" style={{ fontSize: 26 }}>{money(totalDebtAll)}</div>
        </div>
      )}

      <div className="search-box">
        <Search size={17} />
        <input
          type="search"
          placeholder="Buscar cliente..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="chips">
        <button className={`chip ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}>
          Todos ({directory.length})
        </button>
        <button className={`chip ${filter === 'freq' ? 'on' : ''}`} onClick={() => setFilter('freq')}>
          Frecuentes ({freqCount})
        </button>
        <button className={`chip ${filter === 'debt' ? 'on' : ''}`} onClick={() => setFilter('debt')}>
          Deudores ({debtorsCount})
        </button>
      </div>

      <div className="list-card responsive-cards">
        {filtered.length === 0 ? (
          <p className="page-sub" style={{ padding: 16, margin: 0 }}>No hay clientes en esta vista.</p>
        ) : (
          filtered.map((c) => (
            <button key={c.key} className="list-row" onClick={() => setActiveKey(c.key)}>
              <span className={`cust-avatar ${c.frequent ? 'freq' : ''}`}>
                {initials(c.name)}
              </span>
              <div className="row-main">
                <div className="row-title" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span>{c.name}</span>
                  {c.frequent && <Star size={12} fill="var(--ink)" color="var(--ink)" />}
                </div>
                <div className="row-sub">
                  {c.orders.length} {c.orders.length === 1 ? 'pedido' : 'pedidos'} · Comprado: {money(c.totalBought)}
                </div>
              </div>
              <div style={{ textAlign: 'right', flex: 'none', display: 'flex', alignItems: 'center', gap: 6 }}>
                <div>
                  {c.debt > 0.01 ? (
                    <>
                      <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--bad)' }}>{money(c.debt)}</div>
                      <span className="tag bad">Debe</span>
                    </>
                  ) : (
                    <span className="tag ok">Al día</span>
                  )}
                </div>
                <ChevronRight size={17} color="var(--mut)" />
              </div>
            </button>
          ))
        )}
      </div>

      {editModal && (
        <div className="modal-backdrop" onClick={() => setEditModal(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Nuevo cliente</h3>
              <button className="icon-btn" onClick={() => setEditModal(null)}><X size={18} /></button>
            </div>
            <form onSubmit={handleSaveCustomer}>
              <label className="field-label">
                Nombre
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej. Karla Dávila" required />
              </label>
              <label className="field-label">
                Teléfono / Instagram
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Ej. 997881548" />
              </label>
              <label className="chk-row">
                <input
                  type="checkbox"
                  checked={form.frequent}
                  onChange={(e) => setForm({ ...form, frequent: e.target.checked })}
                />
                <span>Cliente frecuente</span>
              </label>
              <label className="field-label">
                Notas / preferencias (opcional)
                <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Ej. Prefiere entregas por la tarde" />
              </label>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setEditModal(null)}>Cancelar</button>
                <button type="submit" className="btn sm"><Check size={15} /> Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
