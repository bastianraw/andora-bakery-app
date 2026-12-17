import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  ArrowDownLeft,
  ArrowUpRight,
  Smartphone,
  Banknote,
  Landmark,
  SlidersHorizontal,
  Trash2,
  X,
  Check,
  HelpCircle,
  Star,
  History,
  Users,
  ChevronRight,
  AlertTriangle,
  Flame,
  Plus,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import MonthPicker from '../components/MonthPicker';
import Customers from './Customers';
import {
  PAY_METHODS,
  calcBizMoney,
  calcCustomerDebt,
  formatDateShort,
  formatDateTime,
  money,
  monthLabel,
  today,
  uid,
} from '../lib/helpers';

const UNASSIGNED = 'Sin asignar';

const ACCOUNT_META = {
  Yape: { icon: Smartphone, sub: 'Billetera digital', tone: 'lime' },
  Plin: { icon: Smartphone, sub: 'Billetera digital', tone: 'sand' },
  Efectivo: { icon: Banknote, sub: 'Caja física', tone: 'green' },
  Depósito: { icon: Landmark, sub: 'Cuenta principal', tone: 'green', isMain: true },
};

const MOV_FILTERS = [
  { id: 'all', label: 'Todos' },
  { id: 'in', label: 'Ventas' },
  { id: 'out', label: 'Gastos' },
  { id: 'debt', label: 'Por cobrar' },
  { id: 'loss', label: 'Mermas' },
  { id: 'transfer', label: 'Entre cuentas' },
];

function getLinkedRestockItems(entry, ings) {
  if (!entry) return [];
  if (Array.isArray(entry.restockItems) && entry.restockItems.length > 0) {
    return entry.restockItems;
  }
  const concept = String(entry.concept || '');
  const prefixMatch = concept.match(/^(?:Re-stock(?:\s*\(\d+\))?|Compra):\s*(.+)$/i);
  if (!prefixMatch) return [];

  const body = prefixMatch[1].replace(/…$/, '');
  const parts = body.split(/,\s*/);
  const found = [];

  parts.forEach((part) => {
    const m = part.trim().match(/^(.+?)\s*\(([\d.,]+)\s*([a-zA-Z]+)\)$/);
    if (!m) return;
    const rawName = m[1].trim().toLowerCase();
    let qty = parseFloat(m[2].replace(',', '.'));
    const parsedUnit = m[3].trim();
    if (!(qty > 0)) return;

    const ing = (ings || []).find((i) => i.name.trim().toLowerCase() === rawName);
    if (!ing) return;

    if (ing.unit === 'g' && parsedUnit.toLowerCase() === 'kg') qty *= 1000;
    else if (ing.unit === 'ml' && parsedUnit.toLowerCase() === 'l') qty *= 1000;
    else if (ing.unit === 'cm' && parsedUnit.toLowerCase() === 'm') qty *= 100;

    found.push({
      id: ing.id,
      name: ing.name,
      qty: +qty.toFixed(2),
      unit: ing.unit || parsedUnit,
    });
  });

  return found;
}

export default function FinanceHub({
  initialSection = 'summary', // 'summary' | 'movements' | 'customers'
  initialMonth = '',
  onOpenNewSale,
  onOpenNewExpense,
}) {
  const { state, updateState, showToast } = useApp();
  const curMonth = today().slice(0, 7);

  const [section, setSection] = useState(initialSection || 'summary');
  const [custFilter, setCustFilter] = useState('all');

  useEffect(() => {
    if (initialSection) setSection(initialSection);
  }, [initialSection]);

  // Estado de Resumen (Cuentas)
  const [viewMode, setViewMode] = useState('total'); // total | month
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferHistOpen, setTransferHistOpen] = useState(false);
  const [baseOpen, setBaseOpen] = useState(false);

  // Estado de Movimientos
  const [histMonth, setHistMonth] = useState(initialMonth || curMonth);

  useEffect(() => {
    if (initialMonth) setHistMonth(initialMonth);
  }, [initialMonth]);
  const [histFilter, setHistFilter] = useState('all');
  const [detailMov, setDetailMov] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  // Modal de cobro de saldo para ventas parciales / por cobrar desde Movimientos
  const [balanceModal, setBalanceModal] = useState(null);
  const [balForm, setBalForm] = useState({ amount: '', payMethod: 'Yape', payRef: '', date: today() });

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

  const biz = calcBizMoney(state);
  const debtInfo = calcCustomerDebt(state);
  const fin = state.fin || [];
  const transfers = [...(state.transfers || [])].sort(
    (a, b) => (b.ts || 0) - (a.ts || 0) || (b.date || '').localeCompare(a.date || '')
  );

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
  const monthNetAll = accounts.reduce((a, c) => a + c.balance, 0) + unassignedNet;

  const liveBalanceMap = { [UNASSIGNED]: totalData.uNet };
  totalData.accs.forEach((a) => {
    liveBalanceMap[a.name] = a.balance;
  });
  const selectedFromBalance = liveBalanceMap[tForm.from] ?? 0;
  const hasAnyUnassigned = Math.abs(totalData.uNet) > 0.01;
  const fromOptions = hasAnyUnassigned || tForm.from === UNASSIGNED ? [UNASSIGNED, ...PAY_METHODS] : PAY_METHODS;

  // Movimientos del mes seleccionado
  const monthFinAll = fin.filter((f) => (f.date || '').startsWith(histMonth));
  const monthTrAll = transfers.filter((t) => (t.date || '').startsWith(histMonth));

  const generalMovements = [
    ...monthFinAll.map((f) => ({
      uid: `fin-${f.id}`,
      kind: 'fin',
      movType: f.type,
      date: f.date || '',
      ts: f.ts || 0,
      title: f.concept || (f.type === 'in' ? 'Venta' : f.type === 'out' ? 'Gasto' : 'Merma'),
      amount: +f.amount || 0,
      raw: f,
    })),
    ...monthTrAll.map((t) => ({
      uid: `tr-${t.id}`,
      kind: 'transfer',
      movType: 'transfer',
      date: t.date || '',
      ts: t.ts || 0,
      title: `${t.from} → ${t.to}`,
      amount: +t.amount || 0,
      raw: t,
    })),
  ].sort((a, b) => (b.ts || 0) - (a.ts || 0) || (b.date || '').localeCompare(a.date || ''));

  const histInTotal = monthFinAll.filter((f) => f.type === 'in').reduce((a, f) => a + (+f.amount || 0), 0);
  const histOutTotal = monthFinAll.filter((f) => f.type === 'out').reduce((a, f) => a + (+f.amount || 0), 0);

  const visibleMovements = generalMovements.filter((m) => {
    if (histFilter === 'all') return true;
    if (histFilter === 'debt') return m.movType === 'in' && (+m.raw.remaining || 0) > 0.01;
    return m.movType === histFilter;
  });

  const getMovLabel = (type) => {
    if (type === 'in') return 'Venta';
    if (type === 'out') return 'Gasto';
    if (type === 'loss') return 'Merma';
    return 'Entre cuentas';
  };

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
      amount: +amount.toFixed(2),
      note: tForm.note.trim(),
    };

    updateState((prev) => ({
      ...prev,
      transfers: [...(prev.transfers || []), entry],
    }));

    setTransferOpen(false);
    showToast(`Movido ${money(amount)} de ${tForm.from} a ${tForm.to}`);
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

  const openBalanceModal = (sale) => {
    const rem = Math.max(0, +sale.remaining || 0);
    setBalForm({
      amount: String(rem),
      payMethod: 'Yape',
      payRef: '',
      date: today(),
    });
    setDetailMov(null);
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
        ...(prev.fin || []).map((f) => (f.id === sale.id ? { ...f, remaining: nextRem } : f)),
        balanceEntry,
      ],
    }));

    setBalanceModal(null);
    showToast(nextRem > 0.01 ? `Cobro registrado · resta ${money(nextRem)}` : 'Venta cobrada al 100%');
  };

  const executeDeleteConfirmed = () => {
    if (!confirmDelete) return;
    const { kind, item } = confirmDelete;

    if (kind === 'transfer') {
      updateState((prev) => ({
        ...prev,
        transfers: (prev.transfers || []).filter((t) => t.id !== item.id),
      }));
      showToast('Movimiento entre cuentas eliminado');
    } else if (kind === 'fin') {
      updateState((prev) => {
        let nextRecipes = prev.recipes;
        let nextIngs = prev.ings;
        let nextCaja = prev.caja;
        let nextFin = (prev.fin || []).filter((f) => f.id !== item.id);

        if (item.type === 'in') {
          if (item.items?.length) {
            nextRecipes = prev.recipes.map((r) => {
              const match = item.items.find((it) => it.rid === r.id);
              return match ? { ...r, pt: +((r.pt || 0) + match.q).toFixed(2) } : r;
            });
          }
          if (item.parentSaleId) {
            nextFin = nextFin.map((f) =>
              f.id === item.parentSaleId
                ? { ...f, remaining: +((+f.remaining || 0) + (+item.amount || 0)).toFixed(2) }
                : f
            );
          } else {
            nextFin = nextFin.filter((f) => f.parentSaleId !== item.id);
          }
        }

        if (item.type === 'out') {
          if (item.fromCaja > 0) {
            nextCaja = {
              ...(prev.caja || { asignado: 0, disponible: 0 }),
              disponible: +((prev.caja?.disponible || 0) + item.fromCaja).toFixed(2),
            };
          }
          const linkedRestock = getLinkedRestockItems(item, prev.ings);
          if (linkedRestock.length > 0) {
            const deductById = new Map();
            linkedRestock.forEach((ri) => {
              deductById.set(ri.id, (deductById.get(ri.id) || 0) + (+ri.qty || 0));
            });
            nextIngs = (prev.ings || []).map((ing) => {
              if (!deductById.has(ing.id)) return ing;
              return {
                ...ing,
                stock: Math.max(0, +((ing.stock || 0) - deductById.get(ing.id)).toFixed(2)),
              };
            });
          }
        }

        if (item.type === 'loss' && item.ls) {
          if (item.ls.k === 'r' && Array.isArray(item.ls.usedIngs)) {
            const refundMap = new Map();
            item.ls.usedIngs.forEach((u) => {
              refundMap.set(u.id, (refundMap.get(u.id) || 0) + (+u.qty || 0));
            });
            nextIngs = prev.ings.map((i) =>
              refundMap.has(i.id)
                ? { ...i, stock: +((i.stock || 0) + refundMap.get(i.id)).toFixed(2) }
                : i
            );
          } else if (item.ls.k === 'p') {
            nextRecipes = prev.recipes.map((r) =>
              r.id === item.ls.id ? { ...r, pt: +((r.pt || 0) + item.ls.q).toFixed(2) } : r
            );
          } else {
            nextIngs = prev.ings.map((i) =>
              i.id === item.ls.id ? { ...i, stock: +((i.stock || 0) + item.ls.q).toFixed(2) } : i
            );
          }
        }

        return {
          ...prev,
          recipes: nextRecipes,
          ings: nextIngs,
          caja: nextCaja,
          fin: nextFin,
        };
      });
      showToast('Movimiento eliminado y saldos actualizados');
    }

    setConfirmDelete(null);
    setDetailMov(null);
  };

  return (
    <div>
      {/* Encabezado unificado + 3 pestañas superiores */}
      <h1 className="page-title editorial" style={{ marginBottom: 4 }}>Finanzas</h1>
      <p className="page-sub" style={{ marginBottom: 10 }}>
        Tu dinero, movimientos y clientes en un solo lugar.
      </p>

      <div className="st-seg" style={{ marginBottom: 14 }}>
        <button
          type="button"
          className={section === 'summary' ? 'on' : ''}
          onClick={() => setSection('summary')}
        >
          Resumen
        </button>
        <button
          type="button"
          className={section === 'movements' ? 'on' : ''}
          onClick={() => setSection('movements')}
        >
          Movimientos
        </button>
        <button
          type="button"
          className={section === 'customers' ? 'on' : ''}
          onClick={() => {
            setCustFilter('all');
            setSection('customers');
          }}
        >
          Clientes
        </button>
      </div>

      {/* ===================== PESTAÑA 1: RESUMEN ===================== */}
      {section === 'summary' && (
        <div>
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

            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button
                type="button"
                className="btn lime sm"
                style={{ flex: 1, minHeight: 36 }}
                onClick={() => openTransfer()}
              >
                <ArrowLeftRight size={15} /> Mover entre cuentas
              </button>
              <button
                type="button"
                className="hero-adjust-btn"
                style={{ minHeight: 36, padding: '0 12px', fontSize: 12.5, flex: 'none' }}
                onClick={() => setTransferHistOpen(true)}
                title="Historial de movimientos entre cuentas"
              >
                <History size={14} /> {transfers.length > 0 ? transfers.length : 'Mov.'}
              </button>
            </div>
          </div>

          {/* Dos botones principales de acción rápida: + Venta y + Gasto */}
          <div className="grid-2" style={{ gap: 10, marginBottom: 12 }}>
            <button
              type="button"
              className="btn full"
              style={{ minHeight: 44 }}
              onClick={() => onOpenNewSale?.()}
            >
              <Plus size={16} /> Registrar venta
            </button>
            <button
              type="button"
              className="btn ghost full"
              style={{ minHeight: 44 }}
              onClick={() => onOpenNewExpense?.()}
            >
              <Plus size={16} /> Registrar gasto
            </button>
          </div>

          {/* Selector Saldo acumulado vs Solo este mes */}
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

          {/* Cuadrícula 2x2 de las 4 cuentas */}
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
                        {acc.isMain && <Star size={12} fill="var(--ink)" color="var(--ink)" />}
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

          {/* Tarjeta Por cobrar a clientes -> lleva directo a Clientes filtrando Deudores */}
          <button
            type="button"
            className="card"
            onClick={() => {
              setCustFilter('debt');
              setSection('customers');
            }}
            style={{
              width: '100%',
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              textAlign: 'left',
              cursor: 'pointer',
              borderColor: debtInfo.totalDebt > 0.01 ? 'var(--bad)' : 'var(--line)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <span
                className={`set-ico ${debtInfo.totalDebt > 0.01 ? 'red' : 'green'}`}
                style={{ width: 36, height: 36, flex: 'none' }}
              >
                <Users size={17} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--ink)' }}>
                  Por cobrar a clientes
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>
                  {debtInfo.count > 0
                    ? `${debtInfo.count} ${debtInfo.count === 1 ? 'cuenta pendiente' : 'cuentas pendientes'} · Ver deudores`
                    : 'Sin deudas pendientes por cobrar'}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 'none' }}>
              <strong
                style={{
                  fontSize: 16,
                  color: debtInfo.totalDebt > 0.01 ? 'var(--bad)' : 'var(--ok)',
                  whiteSpace: 'nowrap',
                }}
              >
                {money(debtInfo.totalDebt)}
              </strong>
              <ChevronRight size={16} color="var(--mut)" />
            </div>
          </button>

          {/* Dinero sin cuenta asignada */}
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
        </div>
      )}

      {/* ===================== PESTAÑA 2: MOVIMIENTOS ===================== */}
      {section === 'movements' && (
        <div>
          <div className="card" style={{ marginBottom: 10, padding: '13px 14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <span style={{ fontSize: 12.5, color: 'var(--mut)', fontWeight: 500 }}>Resumen del mes</span>
              <MonthPicker value={histMonth} onChange={setHistMonth} maxMonth={curMonth} />
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                borderTop: '1px solid var(--line)',
                paddingTop: 10,
              }}
            >
              <div style={{ paddingRight: 8 }}>
                <div style={{ fontSize: 11, color: 'var(--mut)', marginBottom: 2 }}>Ingresos</div>
                <strong style={{ fontSize: 15, color: 'var(--ok)', whiteSpace: 'nowrap' }}>
                  +{money(histInTotal)}
                </strong>
              </div>
              <div style={{ padding: '0 8px', borderLeft: '1px solid var(--line)' }}>
                <div style={{ fontSize: 11, color: 'var(--mut)', marginBottom: 2 }}>Gastos</div>
                <strong style={{ fontSize: 15, color: 'var(--bad)', whiteSpace: 'nowrap' }}>
                  −{money(histOutTotal)}
                </strong>
              </div>
              <div style={{ paddingLeft: 8, borderLeft: '1px solid var(--line)' }}>
                <div style={{ fontSize: 11, color: 'var(--mut)', marginBottom: 2 }}>Neto</div>
                <strong
                  style={{
                    fontSize: 15,
                    color: histInTotal - histOutTotal < 0 ? 'var(--bad)' : 'var(--ink)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {money(histInTotal - histOutTotal)}
                </strong>
              </div>
            </div>
          </div>

          <div className="chips">
            {MOV_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`chip ${histFilter === f.id ? 'on' : ''}`}
                onClick={() => setHistFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="list-card">
            {visibleMovements.length === 0 ? (
              <p className="page-sub" style={{ padding: 16, margin: 0 }}>
                Sin movimientos con este filtro en {monthLabel(histMonth)}.
              </p>
            ) : (
              visibleMovements.map((m) => {
                const isIn = m.movType === 'in';
                const isOut = m.movType === 'out';
                const isLoss = m.movType === 'loss';
                const hasRem = isIn && (+m.raw.remaining || 0) > 0.01;
                const isCreditZero = isIn && m.amount <= 0.001 && hasRem;

                return (
                  <div
                    key={m.uid}
                    className="list-row"
                    role="button"
                    tabIndex={0}
                    onClick={() => setDetailMov(m)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setDetailMov(m);
                    }}
                  >
                    <span
                      className={`set-ico ${isIn ? 'green' : isOut ? 'red' : isLoss ? 'amber' : ''}`}
                      style={{ width: 34, height: 34 }}
                    >
                      {isIn ? (
                        <ArrowDownLeft size={16} />
                      ) : isOut ? (
                        <ArrowUpRight size={16} />
                      ) : isLoss ? (
                        <Flame size={15} />
                      ) : (
                        <ArrowLeftRight size={15} />
                      )}
                    </span>

                    <div className="row-main">
                      <div className="row-title">{m.title}</div>
                      <div className="row-sub">
                        {formatDateTime(m.date, m.ts)}
                        {m.kind === 'fin' && m.raw.payMethod ? ` · ${m.raw.payMethod}` : ''}
                        {m.kind === 'transfer' && m.raw.note ? ` · ${m.raw.note}` : ''}
                      </div>
                      <div className="tag-row">
                        <span className={`tag ${isIn ? 'ok' : isOut ? 'bad' : isLoss ? 'warn' : ''}`}>
                          {getMovLabel(m.movType)}
                        </span>
                        {hasRem && (
                          <span className={`tag ${isCreditZero ? 'bad' : 'warn'}`}>
                            {isCreditZero ? `Por cobrar ${money(m.raw.remaining)}` : `Resta ${money(m.raw.remaining)}`}
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
                      <div style={{ textAlign: 'right' }}>
                        <strong
                          style={{
                            fontSize: 14.5,
                            whiteSpace: 'nowrap',
                            display: 'block',
                            color: isCreditZero
                              ? 'var(--bad)'
                              : isIn
                              ? 'var(--ok)'
                              : isOut || isLoss
                              ? 'var(--bad)'
                              : 'var(--ink)',
                          }}
                        >
                          {isCreditZero
                            ? money(m.raw.saleTotal || m.raw.remaining)
                            : isIn
                            ? `+${money(m.amount)}`
                            : isOut || isLoss
                            ? `−${money(m.amount)}`
                            : money(m.amount)}
                        </strong>
                        {hasRem && (
                          <button
                            type="button"
                            className="btn lime sm"
                            style={{ minHeight: 25, padding: '0 8px', fontSize: 11, marginTop: 3 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              openBalanceModal(m.raw);
                            }}
                          >
                            <Wallet size={11} /> Cobrar
                          </button>
                        )}
                      </div>
                      <ChevronRight size={15} color="var(--mut)" />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ===================== PESTAÑA 3: CLIENTES ===================== */}
      {section === 'customers' && (
        <Customers key={custFilter} initialFilter={custFilter} />
      )}

      {/* ===================== MODALES COMPARTIDOS ===================== */}

      {/* Pop-up Detalle de Movimiento */}
      {detailMov && (
        <div className="modal-backdrop" onClick={() => setDetailMov(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Detalle de movimiento</h3>
              <button className="icon-btn" onClick={() => setDetailMov(null)}><X size={18} /></button>
            </div>

            <div style={{ marginBottom: 12 }}>
              <span
                className={`tag ${
                  detailMov.movType === 'in'
                    ? 'ok'
                    : detailMov.movType === 'out'
                    ? 'bad'
                    : detailMov.movType === 'loss'
                    ? 'warn'
                    : ''
                }`}
              >
                {getMovLabel(detailMov.movType)}
              </span>
              <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)', marginTop: 6 }}>
                {detailMov.title}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
                {formatDateTime(detailMov.date, detailMov.ts)}
              </div>
            </div>

            {detailMov.kind === 'transfer' ? (
              <>
                <div className="sum-row">
                  <span style={{ color: 'var(--mut)' }}>Desde</span>
                  <strong>{detailMov.raw.from}</strong>
                </div>
                <div className="sum-row">
                  <span style={{ color: 'var(--mut)' }}>Hacia</span>
                  <strong>{detailMov.raw.to}</strong>
                </div>
                <div className="sum-row">
                  <span style={{ color: 'var(--mut)' }}>Monto movido</span>
                  <strong>{money(detailMov.amount)}</strong>
                </div>
                {detailMov.raw.note && (
                  <div className="sum-row">
                    <span style={{ color: 'var(--mut)' }}>Nota</span>
                    <strong>{detailMov.raw.note}</strong>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="sum-row">
                  <span style={{ color: 'var(--mut)' }}>Monto</span>
                  <strong style={{ color: detailMov.movType === 'in' ? 'var(--ok)' : 'var(--bad)' }}>
                    {detailMov.movType === 'in' ? '+' : '−'}{money(detailMov.amount)}
                  </strong>
                </div>
                {detailMov.raw.discountPct > 0 && (
                  <div className="sum-row">
                    <span style={{ color: 'var(--mut)' }}>Descuento ({detailMov.raw.discountPct}%)</span>
                    <strong style={{ color: 'var(--ok)' }}>−{money(detailMov.raw.discountAmount || 0)}</strong>
                  </div>
                )}
                {detailMov.raw.saleTotal > detailMov.amount && (
                  <div className="sum-row">
                    <span style={{ color: 'var(--mut)' }}>Total de la venta</span>
                    <strong>{money(detailMov.raw.saleTotal)}</strong>
                  </div>
                )}
                {(+detailMov.raw.remaining || 0) > 0.01 && (
                  <div className="sum-row">
                    <span style={{ color: 'var(--mut)' }}>Saldo pendiente</span>
                    <strong style={{ color: 'var(--bad)' }}>{money(detailMov.raw.remaining)}</strong>
                  </div>
                )}
                {detailMov.raw.customerName && (
                  <div className="sum-row">
                    <span style={{ color: 'var(--mut)' }}>Cliente</span>
                    <strong>{detailMov.raw.customerName}</strong>
                  </div>
                )}
                {detailMov.raw.payMethod && (
                  <div className="sum-row">
                    <span style={{ color: 'var(--mut)' }}>Cuenta / método</span>
                    <strong>{detailMov.raw.payMethod}</strong>
                  </div>
                )}
                {detailMov.raw.payRef && (
                  <div className="sum-row">
                    <span style={{ color: 'var(--mut)' }}>Nro. operación</span>
                    <strong>{detailMov.raw.payRef}</strong>
                  </div>
                )}
                {detailMov.raw.fromCaja > 0 && (
                  <div className="sum-row">
                    <span style={{ color: 'var(--mut)' }}>Usado de caja chica</span>
                    <strong style={{ color: 'var(--warn)' }}>{money(detailMov.raw.fromCaja)}</strong>
                  </div>
                )}
              </>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 16 }}>
              <button
                type="button"
                className="btn danger sm"
                onClick={() => setConfirmDelete({ kind: detailMov.kind, item: detailMov.raw, title: detailMov.title })}
              >
                <Trash2 size={14} /> Eliminar
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                {detailMov.movType === 'in' && (+detailMov.raw.remaining || 0) > 0.01 && (
                  <button type="button" className="btn lime sm" onClick={() => openBalanceModal(detailMov.raw)}>
                    <Wallet size={14} /> Cobrar saldo
                  </button>
                )}
                <button type="button" className="btn ghost sm" onClick={() => setDetailMov(null)}>
                  Cerrar
                </button>
              </div>
            </div>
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

      {/* Modal Historial de transferencias internas */}
      {transferHistOpen && (
        <div className="modal-backdrop" onClick={() => setTransferHistOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Movimientos entre cuentas ({transfers.length})</h3>
              <button className="icon-btn" onClick={() => setTransferHistOpen(false)}><X size={18} /></button>
            </div>
            {transfers.length === 0 ? (
              <p className="page-sub" style={{ marginTop: 0 }}>
                Sin transferencias internas todavía. Usa "Mover entre cuentas" cuando deposites efectivo al banco o pases de Yape a Plin.
              </p>
            ) : (
              <div className="list-card" style={{ marginBottom: 0 }}>
                {transfers.map((t) => (
                  <div key={t.id} className="list-row" style={{ cursor: 'default' }}>
                    <span className="set-ico" style={{ width: 32, height: 32 }}>
                      <ArrowLeftRight size={14} />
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
                      <strong style={{ fontSize: 13.5, whiteSpace: 'nowrap' }}>{money(t.amount)}</strong>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 30, height: 30 }}
                        onClick={() =>
                          setConfirmDelete({
                            kind: 'transfer',
                            item: t,
                            title: `${t.from} → ${t.to} (${money(t.amount)})`,
                          })
                        }
                        aria-label="Eliminar transferencia"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Mover dinero entre cuentas */}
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

      {/* Confirmación de borrado segura */}
      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--bad)' }}>
                <AlertTriangle size={18} /> Confirmar eliminación
              </h3>
              <button className="icon-btn" onClick={() => setConfirmDelete(null)}><X size={18} /></button>
            </div>
            <p style={{ fontSize: 13.5, marginTop: 0, color: 'var(--ink-soft)' }}>
              ¿Seguro que deseas eliminar <strong>{confirmDelete.title}</strong>? Esta acción no se puede deshacer y ajustará tus saldos e inventario automáticamente.
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
              <button type="button" className="btn ghost sm" onClick={() => setConfirmDelete(null)}>Cancelar</button>
              <button type="button" className="btn danger sm" onClick={executeDeleteConfirmed}>
                <Trash2 size={14} /> Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
