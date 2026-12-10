import { useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Smartphone,
  Banknote,
  Landmark,
  SlidersHorizontal,
  Trash2,
  X,
  Check,
  HelpCircle,
  Star,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PAY_METHODS, calcBizMoney, formatDateTime, money, monthLabel, today, uid } from '../lib/helpers';

const UNASSIGNED = 'Sin asignar';

const ACCOUNT_META = {
  Yape: { icon: Smartphone, sub: 'Billetera digital', tone: 'lime' },
  Plin: { icon: Smartphone, sub: 'Billetera digital', tone: 'sand' },
  Efectivo: { icon: Banknote, sub: 'Caja física', tone: 'green' },
  Depósito: { icon: Landmark, sub: 'Cuenta principal', tone: 'green', isMain: true },
};

export default function Accounts() {
  const { state, updateState, showToast } = useApp();
  const [viewMode, setViewMode] = useState('total'); // total | month
  const [transferOpen, setTransferOpen] = useState(false);
  const [baseOpen, setBaseOpen] = useState(false);

  const [tForm, setTForm] = useState({
    from: 'Efectivo',
    to: 'Depósito',
    amount: '',
    date: today(),
    note: '',
  });

  const savedBases = state.accountBases || {};
  const [baseForm, setBaseForm] = useState({
    Yape: String(savedBases.Yape || ''),
    Plin: String(savedBases.Plin || ''),
    Efectivo: String(savedBases.Efectivo || ''),
    Depósito: String(savedBases['Depósito'] || ''),
  });

  const curMonth = today().slice(0, 7);
  const biz = calcBizMoney(state);
  const fin = state.fin || [];
  const transfers = [...(state.transfers || [])].sort(
    (a, b) => (b.ts || 0) - (a.ts || 0) || (b.date || '').localeCompare(a.date || '')
  );

  // Saldos reales totales (siempre se usan para mostrar cuánto hay disponible al transferir)
  const computeBalances = (finList, trList, includeBases) => {
    const s = {};
    PAY_METHODS.forEach((m) => {
      s[m] = {
        base: includeBases ? +savedBases[m] || 0 : 0,
        inAmt: 0,
        outAmt: 0,
        trIn: 0,
        trOut: 0,
      };
    });
    let uIn = 0;
    let uOut = 0;
    let uTrIn = 0;
    let uTrOut = 0;

    finList.forEach((f) => {
      const amt = +f.amount || 0;
      const method = PAY_METHODS.includes(f.payMethod) ? f.payMethod : null;
      if (f.type === 'in') {
        if (method) s[method].inAmt += amt;
        else uIn += amt;
      } else if (f.type === 'out') {
        if (method) s[method].outAmt += amt;
        else uOut += amt;
      }
    });

    trList.forEach((t) => {
      const amt = +t.amount || 0;
      if (s[t.from]) s[t.from].trOut += amt;
      else if (t.from === UNASSIGNED) uTrOut += amt;

      if (s[t.to]) s[t.to].trIn += amt;
      else if (t.to === UNASSIGNED) uTrIn += amt;
    });

    const accs = PAY_METHODS.map((m) => {
      const d = s[m];
      const balance = +(d.base + d.inAmt - d.outAmt + d.trIn - d.trOut).toFixed(2);
      return { name: m, ...ACCOUNT_META[m], ...d, balance };
    });

    const sumBases = PAY_METHODS.reduce((a, m) => a + (+savedBases[m] || 0), 0);
    const uBase = includeBases ? +((+state.capital || 0) - sumBases).toFixed(2) : 0;
    const uNet = +(uBase + uIn - uOut + uTrIn - uTrOut).toFixed(2);

    return { accs, uNet };
  };

  const totalData = computeBalances(fin, transfers, true);
  const finFiltered = viewMode === 'month' ? fin.filter((f) => (f.date || '').startsWith(curMonth)) : fin;
  const trFiltered =
    viewMode === 'month' ? transfers.filter((t) => (t.date || '').startsWith(curMonth)) : transfers;
  const viewData = viewMode === 'month' ? computeBalances(finFiltered, trFiltered, false) : totalData;

  const accounts = viewData.accs;
  const unassignedNet = viewData.uNet;
  const showUnassigned = Math.abs(unassignedNet) > 0.01;

  // Mapa de saldos reales disponibles para el modal de "Mover dinero"
  const liveBalanceMap = { [UNASSIGNED]: totalData.uNet };
  totalData.accs.forEach((a) => {
    liveBalanceMap[a.name] = a.balance;
  });
  const selectedFromBalance = liveBalanceMap[tForm.from] ?? 0;

  const openTransfer = (presetFrom = 'Efectivo', presetTo = 'Depósito', presetAmt = '') => {
    setTForm({
      from: presetFrom,
      to: presetTo,
      amount: presetAmt,
      date: today(),
      note: '',
    });
    setTransferOpen(true);
  };

  const swapAccounts = () => {
    if (tForm.from === UNASSIGNED) return;
    setTForm((prev) => ({ ...prev, from: prev.to, to: prev.from }));
  };

  const handleSaveTransfer = (e) => {
    e.preventDefault();
    const amount = Math.max(0, +tForm.amount || 0);
    if (!(amount > 0)) return showToast('Escribe un monto válido');
    if (tForm.from === tForm.to) return showToast('Elige dos cuentas diferentes');

    const entry = {
      id: uid(),
      date: tForm.date || today(),
      ts: Date.now(),
      from: tForm.from,
      to: tForm.to,
      amount,
      note: tForm.note.trim(),
    };

    updateState((prev) => ({
      ...prev,
      transfers: [...(prev.transfers || []), entry],
    }));

    setTransferOpen(false);
    showToast(`Movido ${money(amount)} de ${tForm.from} a ${tForm.to}`);
  };

  const handleDeleteTransfer = (id) => {
    updateState((prev) => ({
      ...prev,
      transfers: (prev.transfers || []).filter((t) => t.id !== id),
    }));
    showToast('Movimiento eliminado');
  };

  const openBases = () => {
    setBaseForm({
      Yape: savedBases.Yape ? String(savedBases.Yape) : '',
      Plin: savedBases.Plin ? String(savedBases.Plin) : '',
      Efectivo: savedBases.Efectivo ? String(savedBases.Efectivo) : '',
      Depósito: savedBases['Depósito'] ? String(savedBases['Depósito']) : '',
    });
    setBaseOpen(true);
  };

  const handleSaveBases = (e) => {
    e.preventDefault();
    const nextBases = {
      Yape: +baseForm.Yape || 0,
      Plin: +baseForm.Plin || 0,
      Efectivo: +baseForm.Efectivo || 0,
      Depósito: +baseForm['Depósito'] || 0,
    };
    const nextCap = +(nextBases.Yape + nextBases.Plin + nextBases.Efectivo + nextBases['Depósito']).toFixed(2);

    updateState((prev) => ({
      ...prev,
      accountBases: nextBases,
      capital: nextCap,
    }));
    setBaseOpen(false);
    showToast('Saldos iniciales por cuenta actualizados');
  };

  const monthNetAll = accounts.reduce((a, c) => a + c.balance, 0) + unassignedNet;
  const hasAnyUnassigned = Math.abs(totalData.uNet) > 0.01;
  const fromOptions = hasAnyUnassigned || tForm.from === UNASSIGNED ? [UNASSIGNED, ...PAY_METHODS] : PAY_METHODS;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Cuentas y saldos</h1>
          <p className="page-sub" style={{ margin: '2px 0 0' }}>Separa tu dinero por Yape, Plin, efectivo y banco.</p>
        </div>
      </div>

      {/* Tarjeta principal estilo banca */}
      <div className="hero-dark-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 12, opacity: 0.72, fontWeight: 400 }}>
            {viewMode === 'total' ? 'Saldo total del negocio' : `Flujo neto · ${monthLabel(curMonth)}`}
          </span>
          <button type="button" className="hero-adjust-btn" onClick={openBases}>
            <SlidersHorizontal size={11} /> Saldos iniciales
          </button>
        </div>

        <div className="hero-big-num">
          {money(viewMode === 'total' ? biz.total : monthNetAll)}
        </div>

        <div className="hero-divider" />

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn lime sm"
            style={{ flex: 1, minHeight: 36 }}
            onClick={() => openTransfer()}
          >
            <ArrowLeftRight size={15} /> Mover dinero entre cuentas
          </button>
        </div>
      </div>

      {/* Selector: Saldo acumulado vs Solo este mes */}
      <div className="seg-pill" style={{ marginBottom: 12 }}>
        <button
          type="button"
          className={viewMode === 'total' ? 'on' : ''}
          onClick={() => setViewMode('total')}
        >
          Saldo actual
        </button>
        <button
          type="button"
          className={viewMode === 'month' ? 'on' : ''}
          onClick={() => setViewMode('month')}
        >
          Solo {monthLabel(curMonth)}
        </button>
      </div>

      {/* Grid de 4 cuentas estilo banca */}
      <div className="grid-2" style={{ gap: 10, marginBottom: 12 }}>
        {accounts.map((acc) => {
          const Icon = acc.icon;
          return (
            <div
              key={acc.name}
              className="card"
              style={{
                marginBottom: 0,
                padding: 13,
                border: acc.isMain ? '1.5px solid var(--ink)' : undefined,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span
                  className={`set-ico ${acc.tone === 'lime' ? 'lime' : acc.tone === 'green' ? 'green' : ''}`}
                  style={{ width: 32, height: 32, flex: 'none' }}
                >
                  <Icon size={16} />
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: 13.5,
                      fontWeight: 500,
                      color: 'var(--ink)',
                      lineHeight: 1.2,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <span>{acc.name}</span>
                    {acc.isMain && (
                      <Star
                        size={12}
                        fill="var(--ink)"
                        color="var(--ink)"
                        title="Cuenta principal del negocio"
                      />
                    )}
                  </div>
                  <div style={{ fontSize: 11, color: acc.isMain ? 'var(--ok)' : 'var(--mut)', fontWeight: acc.isMain ? 500 : 400 }}>
                    {acc.sub}
                  </div>
                </div>
              </div>

              <div
                style={{
                  fontSize: 21,
                  fontWeight: 400,
                  letterSpacing: '-0.02em',
                  color: acc.balance < 0 ? 'var(--bad)' : 'var(--ink)',
                  marginBottom: 8,
                  whiteSpace: 'nowrap',
                }}
              >
                {money(acc.balance)}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--mut)', borderTop: '1px solid var(--line)', paddingTop: 6 }}>
                <span style={{ color: 'var(--ok)' }}>+{money(acc.inAmt + acc.trIn)}</span>
                <span>−{money(acc.outAmt + acc.trOut)}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Tarjeta compacta de dinero sin cuenta asignada (clicable para repartir) */}
      {showUnassigned && (
        <button
          type="button"
          className="card"
          onClick={() => openTransfer(UNASSIGNED, 'Depósito', unassignedNet > 0 ? String(unassignedNet) : '')}
          style={{
            width: '100%',
            padding: '12px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            textAlign: 'left',
            cursor: 'pointer',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span className="set-ico" style={{ width: 34, height: 34, flex: 'none' }}>
              <HelpCircle size={16} />
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--ink)' }}>Sin asignar</div>
              <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>Toca para mover a una cuenta</div>
            </div>
          </div>
          <strong style={{ fontSize: 15, whiteSpace: 'nowrap', flex: 'none' }}>
            {money(unassignedNet)}
          </strong>
        </button>
      )}

      {/* Historial de movimientos entre cuentas */}
      <div className="set-group-title">Movimientos entre cuentas ({trFiltered.length})</div>
      <div className="list-card">
        {trFiltered.length === 0 ? (
          <p className="page-sub" style={{ padding: 14, margin: 0 }}>
            Sin transferencias internas. Usa "Mover dinero entre cuentas" cuando deposites efectivo al banco o pases de Yape a Plin.
          </p>
        ) : (
          trFiltered.map((t) => (
            <div key={t.id} className="list-row" style={{ cursor: 'default' }}>
              <span className="set-ico" style={{ width: 34, height: 34 }}>
                <ArrowLeftRight size={15} />
              </span>
              <div className="row-main">
                <div className="row-title" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span>{t.from}</span>
                  <ArrowRight size={13} color="var(--mut)" />
                  <span>{t.to}</span>
                </div>
                <div className="row-sub">
                  {formatDateTime(t.date, t.ts)} {t.note ? `· ${t.note}` : ''}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none' }}>
                <strong style={{ fontSize: 14, whiteSpace: 'nowrap' }}>{money(t.amount)}</strong>
                <button
                  className="icon-btn"
                  style={{ width: 30, height: 30 }}
                  onClick={() => handleDeleteTransfer(t.id)}
                  aria-label="Eliminar transferencia"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal Mover dinero entre cuentas (con saldo disponible y botón Pasar todo) */}
      {transferOpen && (
        <div className="modal-backdrop" onClick={() => setTransferOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Mover dinero entre cuentas</h3>
              <button className="icon-btn" onClick={() => setTransferOpen(false)}><X size={18} /></button>
            </div>
            <p className="page-sub" style={{ marginTop: 0, marginBottom: 12 }}>
              Esto solo mueve tu saldo interno; no se registra como venta ni como gasto.
            </p>
            <form onSubmit={handleSaveTransfer}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 8, alignItems: 'end', marginBottom: 10 }}>
                <label className="field-label" style={{ marginBottom: 0 }}>
                  Desde
                  <select value={tForm.from} onChange={(e) => setTForm({ ...tForm, from: e.target.value })}>
                    {fromOptions.map((m) => (
                      <option key={m} value={m}>
                        {m} ({money(liveBalanceMap[m] ?? 0)})
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 36, height: 36, marginBottom: 2, opacity: tForm.from === UNASSIGNED ? 0.35 : 1 }}
                  onClick={swapAccounts}
                  disabled={tForm.from === UNASSIGNED}
                  title="Intercambiar cuentas"
                >
                  <ArrowLeftRight size={15} />
                </button>

                <label className="field-label" style={{ marginBottom: 0 }}>
                  Hacia
                  <select value={tForm.to} onChange={(e) => setTForm({ ...tForm, to: e.target.value })}>
                    {PAY_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m === 'Depósito' ? 'Depósito ★ (Principal)' : m}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Barra informativa del saldo disponible en la cuenta origen */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'var(--field)',
                  borderRadius: 10,
                  padding: '8px 11px',
                  marginBottom: 10,
                  fontSize: 12.5,
                }}
              >
                <span style={{ color: 'var(--ink-soft)' }}>
                  Disponible en <strong>{tForm.from}</strong>:{' '}
                  <strong style={{ color: selectedFromBalance < 0 ? 'var(--bad)' : 'var(--ink)' }}>
                    {money(selectedFromBalance)}
                  </strong>
                </span>
                {selectedFromBalance > 0 && (
                  <button
                    type="button"
                    className="chip on"
                    style={{ padding: '3px 10px', fontSize: 11.5 }}
                    onClick={() => setTForm((prev) => ({ ...prev, amount: String(selectedFromBalance) }))}
                  >
                    Pasar todo
                  </button>
                )}
              </div>

              <div className="grid-2">
                <label className="field-label">
                  Monto (S/)
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    placeholder="0.00"
                    value={tForm.amount}
                    onChange={(e) => setTForm({ ...tForm, amount: e.target.value })}
                    required
                  />
                </label>
                <label className="field-label">
                  Fecha
                  <input
                    type="date"
                    value={tForm.date}
                    onChange={(e) => setTForm({ ...tForm, date: e.target.value })}
                  />
                </label>
              </div>

              <label className="field-label">
                Nota (opcional)
                <input
                  value={tForm.note}
                  onChange={(e) => setTForm({ ...tForm, note: e.target.value })}
                  placeholder="Ej. Depósito de caja al banco"
                />
              </label>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setTransferOpen(false)}>Cancelar</button>
                <button type="submit" className="btn sm"><Check size={15} /> Confirmar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Saldos iniciales por cuenta */}
      {baseOpen && (
        <div className="modal-backdrop" onClick={() => setBaseOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Saldos iniciales por cuenta</h3>
              <button className="icon-btn" onClick={() => setBaseOpen(false)}><X size={18} /></button>
            </div>
            <p className="page-sub" style={{ marginTop: 0, marginBottom: 12 }}>
              Reparte con cuánto dinero empezaste en cada cuenta. La suma actualizará tu saldo inicial total.
            </p>
            <form onSubmit={handleSaveBases}>
              <div className="grid-2">
                {PAY_METHODS.map((m) => (
                  <label key={m} className="field-label">
                    {m === 'Depósito' ? 'Depósito ★ (Principal)' : m} (S/)
                    <input
                      type="number"
                      step="any"
                      placeholder="0.00"
                      value={baseForm[m]}
                      onChange={(e) => setBaseForm({ ...baseForm, [m]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setBaseOpen(false)}>Cancelar</button>
                <button type="submit" className="btn sm"><Check size={15} /> Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
