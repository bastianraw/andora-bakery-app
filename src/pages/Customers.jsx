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
  AlertTriangle,
  MessageCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  PAY_METHODS,
  calcCustomerDebt,
  formatDateShort,
  formatDateTime,
  getOrderPaid,
  initials,
  money,
  today,
  uid,
} from '../lib/helpers';

const normName = (s) => (s || '').trim().toLowerCase();

const getPhoneActions = (rawContact) => {
  const str = String(rawContact || '').trim();
  if (!str || str.startsWith('@')) return null;
  const digits = str.replace(/\D/g, '');
  if (digits.length < 7) return null;
  // Si es celular de Perú (9 dígitos empezando en 9), agrega automáticamente código 51 para WhatsApp
  const waNumber = digits.length === 9 && digits.startsWith('9') ? `51${digits}` : digits;
  const telHref = str.startsWith('+') ? `tel:+${digits}` : `tel:${digits}`;
  return {
    waHref: `https://wa.me/${waNumber}`,
    telHref,
  };
};

const DISCOUNT_PRESETS = [0, 5, 10, 15, 20];

export default function Customers({ onBackToHub, initialFilter = 'all' }) {
  const { state, updateState, showToast } = useApp();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(initialFilter || 'all'); // all | freq | debt
  const [activeKey, setActiveKey] = useState(null); // customer id or "name:<norm>"

  const [editModal, setEditModal] = useState(null); // null | 'new' | customerObj
  const [form, setForm] = useState({ name: '', phone: '', frequent: true, discount: '', notes: '' });
  const [confirmDeleteCust, setConfirmDeleteCust] = useState(null);

  // Modal de abono para pedidos o ventas por cobrar
  const [payModal, setPayModal] = useState(null); // { kind: 'order' | 'sale', item, remaining }
  const [payForm, setPayForm] = useState({ amount: '', payMethod: 'Yape', payRef: '', date: today() });

  const savedCustomers = state.customers || [];
  const allOrders = state.orders || [];
  const allFin = state.fin || [];

  // Ventas directas asociadas a cliente (con customerId o customerName)
  const customerSales = allFin.filter(
    (f) => f.type === 'in' && !f.parentSaleId && (f.customerId || f.customerName)
  );

  // Unificar clientes guardados + clientes en pedidos + clientes en ventas directas
  const map = new Map();

  savedCustomers.forEach((c) => {
    const k = normName(c.name);
    map.set(c.id, {
      key: c.id,
      id: c.id,
      name: c.name,
      phone: c.phone || '',
      frequent: !!c.frequent,
      discount: Math.min(100, Math.max(0, +c.discount || 0)),
      notes: c.notes || '',
      orders: [],
      sales: [],
      _norm: k,
    });
  });

  const findOrCreateTarget = (customerId, rawName, phone = '', fallbackKey = '') => {
    const k = normName(rawName);
    let target = customerId && map.get(customerId);
    if (!target && k) {
      target = [...map.values()].find((c) => c._norm === k);
    }
    if (!target) {
      const virtualKey = `name:${k || fallbackKey}`;
      target = map.get(virtualKey);
      if (!target) {
        target = {
          key: virtualKey,
          id: null,
          name: rawName || 'Cliente',
          phone: phone || '',
          frequent: false,
          discount: 0,
          notes: '',
          orders: [],
          sales: [],
          _norm: k,
        };
        map.set(virtualKey, target);
      }
    }
    if (!target.phone && phone) target.phone = phone;
    return target;
  };

  allOrders.forEach((o) => {
    const target = findOrCreateTarget(o.customerId, o.cust, o.phone, o.id);
    target.orders.push(o);
  });

  customerSales.forEach((s) => {
    const target = findOrCreateTarget(s.customerId, s.customerName, '', s.id);
    target.sales.push(s);
  });

  const directory = [...map.values()]
    .map((c) => {
      const ordersSorted = [...c.orders].sort((a, b) => (b.ts || 0) - (a.ts || 0));
      const salesSorted = [...c.sales].sort((a, b) => (b.ts || 0) - (a.ts || 0));

      const ordersBought = ordersSorted.reduce((a, o) => a + (+o.total || 0), 0);
      const ordersPaid = ordersSorted.reduce((a, o) => a + getOrderPaid(o), 0);

      const salesBought = salesSorted.reduce((a, s) => a + (+s.saleTotal || +s.amount || 0), 0);
      const salesDebt = salesSorted.reduce((a, s) => a + Math.max(0, +s.remaining || 0), 0);
      const salesPaid = Math.max(0, +(salesBought - salesDebt).toFixed(2));

      const totalBought = +(ordersBought + salesBought).toFixed(2);
      const totalPaid = +(ordersPaid + salesPaid).toFixed(2);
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

      salesSorted.forEach((s) => {
        if ((+s.amount || 0) > 0) {
          payments.push({
            id: s.id,
            date: s.date || '',
            ts: s.ts || 0,
            amount: +s.amount,
            payMethod: s.payMethod || '',
            payRef: s.payRef || '',
            label: (+s.remaining || 0) > 0.01 ? 'Adelanto venta' : 'Venta pagada',
            orderDesc: s.baseConcept || s.concept,
          });
        }
        allFin
          .filter((f) => f.parentSaleId === s.id)
          .forEach((p) => {
            payments.push({
              id: p.id,
              date: p.date || '',
              ts: p.ts || 0,
              amount: +p.amount || 0,
              payMethod: p.payMethod || '',
              payRef: p.payRef || '',
              label: 'Cobro venta',
              orderDesc: s.baseConcept || s.concept,
            });
          });
      });

      payments.sort((a, b) => (b.ts || 0) - (a.ts || 0) || (b.date || '').localeCompare(a.date || ''));
      return {
        ...c,
        orders: ordersSorted,
        sales: salesSorted,
        totalOps: ordersSorted.length + salesSorted.length,
        totalBought,
        totalPaid,
        debt,
        payments,
      };
    })
    .sort((a, b) => b.debt - a.debt || (b.frequent ? 1 : 0) - (a.frequent ? 1 : 0) || a.name.localeCompare(b.name));

  const openNewCustomer = () => {
    setForm({ name: '', phone: '', frequent: true, discount: '', notes: '' });
    setEditModal('new');
  };

  const openEditCustomer = (c) => {
    setForm({ name: c.name, phone: c.phone || '', frequent: !!c.frequent, discount: c.discount > 0 ? String(c.discount) : '', notes: c.notes || '' });
    setEditModal(c);
  };

  const handleSaveCustomer = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return showToast('Escribe el nombre del cliente');

    const discountVal = Math.min(100, Math.max(0, +form.discount || 0));
    const isFrequent = !!form.frequent || discountVal > 0;

    if (editModal === 'new' || !editModal.id) {
      const newId = 'c' + uid();
      const created = {
        id: newId,
        name,
        phone: form.phone.trim(),
        frequent: isFrequent,
        discount: discountVal,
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
        fin: (prev.fin || []).map((f) =>
          !f.customerId && normName(f.customerName) === oldNorm ? { ...f, customerId: newId, customerName: name } : f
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
            ? { ...c, name, phone: form.phone.trim(), frequent: isFrequent, discount: discountVal, notes: form.notes.trim() }
            : c
        ),
        orders: (prev.orders || []).map((o) =>
          o.customerId === editModal.id ? { ...o, cust: name, phone: form.phone.trim() || o.phone } : o
        ),
        fin: (prev.fin || []).map((f) =>
          f.customerId === editModal.id ? { ...f, customerName: name } : f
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
        fin: (prev.fin || []).map((f) =>
          !f.customerId && normName(f.customerName) === c._norm ? { ...f, customerId: newId } : f
        ),
      }));
      setActiveKey(newId);
      showToast('Guardado como cliente frecuente');
    }
  };

  const executeDeleteCustomer = (c) => {
    if (!c?.id) return;
    updateState((prev) => ({
      ...prev,
      customers: (prev.customers || []).filter((x) => x.id !== c.id),
      orders: (prev.orders || []).map((o) => (o.customerId === c.id ? { ...o, customerId: null } : o)),
      fin: (prev.fin || []).map((f) => (f.customerId === c.id ? { ...f, customerId: null } : f)),
    }));
    setConfirmDeleteCust(null);
    setActiveKey(null);
    showToast('Cliente eliminado del directorio');
  };

  const openOrderPayModal = (order) => {
    const paid = getOrderPaid(order);
    const remaining = Math.max(0, +((+order.total || 0) - paid).toFixed(2));
    setPayForm({
      amount: remaining > 0 ? String(remaining) : '',
      payMethod: 'Yape',
      payRef: '',
      date: today(),
    });
    setPayModal({ kind: 'order', item: order, remaining, title: order.desc });
  };

  const openSalePayModal = (sale) => {
    const remaining = Math.max(0, +sale.remaining || 0);
    setPayForm({
      amount: remaining > 0 ? String(remaining) : '',
      payMethod: 'Yape',
      payRef: '',
      date: today(),
    });
    setPayModal({ kind: 'sale', item: sale, remaining, title: sale.baseConcept || sale.concept });
  };

  const handleRegisterPayment = (e) => {
    e.preventDefault();
    if (!payModal) return;
    const amount = Math.max(0, +payForm.amount || 0);
    if (!(amount > 0)) return showToast('Escribe un monto válido');

    const { kind, item, remaining } = payModal;
    const dateVal = payForm.date || today();

    if (kind === 'order') {
      const isFinal = amount >= remaining - 0.01;
      const payId = uid();
      const saleId = uid();
      const label = isFinal ? 'Saldo final' : 'Abono';

      const newPayment = {
        id: payId,
        saleId,
        date: dateVal,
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
            date: dateVal,
            ts: Date.now(),
            type: 'in',
            concept: `${label}: ${item.cust} — ${item.desc}`,
            amount: +amount.toFixed(2),
            payMethod: payForm.payMethod,
            payRef: payForm.payRef.trim(),
          },
        ],
        orders: (prev.orders || []).map((o) => {
          if (o.id !== item.id) return o;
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
    } else if (kind === 'sale') {
      const applied = Math.min(remaining, amount);
      const nextRem = Math.max(0, +(remaining - applied).toFixed(2));

      const balanceEntry = {
        id: uid(),
        date: dateVal,
        ts: Date.now(),
        type: 'in',
        concept: `Cobro${nextRem > 0.01 ? ' parcial' : ' final'}: ${item.baseConcept || item.concept}`,
        amount: +amount.toFixed(2),
        payMethod: payForm.payMethod,
        payRef: payForm.payRef.trim(),
        parentSaleId: item.id,
        ...(item.customerName ? { customerName: item.customerName } : {}),
        ...(item.customerId ? { customerId: item.customerId } : {}),
      };

      updateState((prev) => ({
        ...prev,
        fin: [
          ...(prev.fin || []).map((f) => (f.id === item.id ? { ...f, remaining: nextRem } : f)),
          balanceEntry,
        ],
      }));

      setPayModal(null);
      showToast(nextRem > 0.01 ? `Cobro registrado · resta ${money(nextRem)}` : 'Venta cobrada al 100%');
    }
  };

  const activeCustomer = activeKey ? directory.find((c) => c.key === activeKey) : null;

  // Vista detalle del cliente
  if (activeCustomer) {
    const phoneActions = getPhoneActions(activeCustomer.phone);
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
              <span>{activeCustomer.totalOps} compra(s)</span>
              {activeCustomer.discount > 0 && (
                <span className="tag lime">Descuento −{activeCustomer.discount}%</span>
              )}
            </div>
          </div>
        </div>

        {phoneActions && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <a
              href={phoneActions.waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn sm"
              style={{ flex: 1, textDecoration: 'none', background: 'var(--ok)', color: '#FFFFFF' }}
            >
              <MessageCircle size={15} /> WhatsApp
            </a>
            <a
              href={phoneActions.telHref}
              className="btn ghost sm"
              style={{ flex: 1, textDecoration: 'none' }}
            >
              <Phone size={15} /> Llamar número
            </a>
          </div>
        )}

        {activeCustomer.notes && (
          <div className="card" style={{ padding: '10px 14px', fontSize: 13 }}>
            <strong>Notas:</strong> {activeCustomer.notes}
          </div>
        )}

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

        {/* Pedidos y ventas directas del cliente */}
        <div className="set-group-title">Pedidos y ventas ({activeCustomer.totalOps})</div>
        <div className="list-card">
          {activeCustomer.totalOps === 0 ? (
            <p className="page-sub" style={{ padding: 14, margin: 0 }}>Aún no tiene pedidos ni ventas registradas.</p>
          ) : (
            <>
              {activeCustomer.orders.map((o) => {
                const paid = getOrderPaid(o);
                const total = +o.total || 0;
                const rem = Math.max(0, +(total - paid).toFixed(2));
                const pct = total > 0 ? Math.min(100, (paid / total) * 100) : 100;

                return (
                  <div key={`ord-${o.id}`} className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', cursor: 'default' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div className="row-main">
                        <div className="row-title">{o.desc}</div>
                        <div className="row-sub">
                          Pedido · {o.due ? `Entrega: ${formatDateShort(o.due)}` : 'Sin fecha'}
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
                        <button className="btn lime sm" style={{ minHeight: 28, padding: '0 10px', fontSize: 12 }} onClick={() => openOrderPayModal(o)}>
                          <Wallet size={13} /> Abonar
                        </button>
                      ) : (
                        <span className="tag ok">Pagado</span>
                      )}
                    </div>
                  </div>
                );
              })}

              {activeCustomer.sales.map((s) => {
                const total = +s.saleTotal || +s.amount || 0;
                const rem = Math.max(0, +s.remaining || 0);
                const paid = Math.max(0, +(total - rem).toFixed(2));
                const pct = total > 0 ? Math.min(100, (paid / total) * 100) : 100;

                return (
                  <div key={`sale-${s.id}`} className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', cursor: 'default' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div className="row-main">
                        <div className="row-title">{s.baseConcept || s.concept}</div>
                        <div className="row-sub">Venta directa · {formatDateTime(s.date, s.ts)}</div>
                      </div>
                      <strong style={{ fontSize: 14.5 }}>{money(total)}</strong>
                    </div>

                    <div className="pay-progress">
                      <div className="pay-progress-bar" style={{ width: `${pct}%` }} />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                      <span style={{ color: 'var(--mut)' }}>
                        Pagado: <strong style={{ color: 'var(--ok)' }}>{money(paid)}</strong>
                        {rem > 0.01 && (
                          <> · Resta: <strong style={{ color: 'var(--bad)' }}>{money(rem)}</strong></>
                        )}
                      </span>
                      {rem > 0.01 ? (
                        <button className="btn lime sm" style={{ minHeight: 28, padding: '0 10px', fontSize: 12 }} onClick={() => openSalePayModal(s)}>
                          <Wallet size={13} /> Cobrar
                        </button>
                      ) : (
                        <span className="tag ok">Pagado</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </>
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
          <button
            className="btn danger sm full"
            style={{ marginTop: 6 }}
            onClick={() => setConfirmDeleteCust(activeCustomer)}
          >
            <Trash2 size={15} /> Eliminar del directorio
          </button>
        )}

        {/* Confirmación segura para eliminar cliente */}
        {confirmDeleteCust && (
          <div className="modal-backdrop" onClick={() => setConfirmDeleteCust(null)}>
            <div className="modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--bad)' }}>
                  <AlertTriangle size={18} /> Eliminar cliente
                </h3>
                <button className="icon-btn" onClick={() => setConfirmDeleteCust(null)}><X size={18} /></button>
              </div>
              <p style={{ fontSize: 13.5, marginTop: 0, color: 'var(--ink-soft)' }}>
                ¿Seguro que deseas eliminar a <strong>{confirmDeleteCust.name}</strong> del directorio? Esta acción no se puede deshacer (sus pedidos y ventas pasadas se conservarán).
              </p>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setConfirmDeleteCust(null)}>Cancelar</button>
                <button type="button" className="btn danger sm" onClick={() => executeDeleteCustomer(confirmDeleteCust)}>
                  <Trash2 size={14} /> Sí, eliminar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Registrar Abono / Cobro */}
        {payModal && (
          <div className="modal-backdrop" onClick={() => setPayModal(null)}>
            <div className="modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <h3>{payModal.kind === 'order' ? 'Registrar abono' : 'Cobrar venta'}</h3>
                <button className="icon-btn" onClick={() => setPayModal(null)}><X size={18} /></button>
              </div>
              <p className="page-sub" style={{ marginTop: 0, marginBottom: 10 }}>
                {payModal.title} · Resta por pagar: <strong>{money(payModal.remaining)}</strong>
              </p>
              <form onSubmit={handleRegisterPayment}>
                <div className="grid-2">
                  <label className="field-label">
                    Monto a cobrar (S/)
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
                  <button type="submit" className="btn sm"><Check size={15} /> Guardar pago</button>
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
                <div style={{ background: 'var(--field)', borderRadius: 12, padding: 10, marginBottom: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink)', marginBottom: 6 }}>
                    Descuento frecuente (%) — aplica automático en Ventas y Pedidos
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 7 }}>
                    {DISCOUNT_PRESETS.map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        className={`chip ${(+form.discount || 0) === pct ? 'on' : ''}`}
                        style={{ padding: '4px 9px', fontSize: 11.5 }}
                        onClick={() =>
                          setForm({
                            ...form,
                            discount: pct === 0 ? '' : String(pct),
                            frequent: pct > 0 ? true : form.frequent,
                          })
                        }
                      >
                        {pct === 0 ? 'Sin desc.' : `${pct}%`}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max="100"
                    placeholder="Ej. 20"
                    value={form.discount}
                    onChange={(e) => {
                      const v = e.target.value;
                      setForm({
                        ...form,
                        discount: v,
                        frequent: (+v || 0) > 0 ? true : form.frequent,
                      });
                    }}
                    style={{ background: 'var(--card)' }}
                  />
                </div>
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
  const globalDebt = calcCustomerDebt(state);
  const unnamedDebt = Math.max(0, +(globalDebt.totalDebt - directory.reduce((a, c) => a + c.debt, 0)).toFixed(2));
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
          <ChevronLeft size={15} /> Finanzas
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

      {globalDebt.totalDebt > 0.01 && (
        <div className="hero-dark-card" style={{ padding: '12px 15px' }}>
          <span style={{ fontSize: 12, opacity: 0.72 }}>
            Total por cobrar ({debtorsCount} {debtorsCount === 1 ? 'deudor' : 'deudores'}
            {unnamedDebt > 0.01 ? ` · incl. ${money(unnamedDebt)} en ventas sin cliente` : ''})
          </span>
          <div className="hero-big-num" style={{ fontSize: 26 }}>{money(globalDebt.totalDebt)}</div>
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
                  {c.discount > 0 && <span className="tag lime">−{c.discount}%</span>}
                </div>
                <div className="row-sub">
                  {c.totalOps} {c.totalOps === 1 ? 'compra' : 'compras'} · Comprado: {money(c.totalBought)}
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
                <div style={{ background: 'var(--field)', borderRadius: 12, padding: 10, marginBottom: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink)', marginBottom: 6 }}>
                    Descuento frecuente (%) — aplica automático en Ventas y Pedidos
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 7 }}>
                    {DISCOUNT_PRESETS.map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        className={`chip ${(+form.discount || 0) === pct ? 'on' : ''}`}
                        style={{ padding: '4px 9px', fontSize: 11.5 }}
                        onClick={() =>
                          setForm({
                            ...form,
                            discount: pct === 0 ? '' : String(pct),
                            frequent: pct > 0 ? true : form.frequent,
                          })
                        }
                      >
                        {pct === 0 ? 'Sin desc.' : `${pct}%`}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max="100"
                    placeholder="Ej. 20"
                    value={form.discount}
                    onChange={(e) => {
                      const v = e.target.value;
                      setForm({
                        ...form,
                        discount: v,
                        frequent: (+v || 0) > 0 ? true : form.frequent,
                      });
                    }}
                    style={{ background: 'var(--card)' }}
                  />
                </div>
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
