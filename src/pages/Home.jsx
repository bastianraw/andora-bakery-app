import { useState } from 'react';
import {
  BarChart3,
  Edit3,
  X,
  Check,
  Heart,
  Search,
  SlidersHorizontal,
  ArrowUpRight,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MONTHS_SHORT, calcBizMoney, formatQty, money, monthLabel, stockStatus, today } from '../lib/helpers';

const SEARCH_SCOPES = [
  { id: 'all', label: 'Todo' },
  { id: 'recipes', label: 'Recetas' },
  { id: 'ings', label: 'Insumos' },
  { id: 'orders', label: 'Pedidos' },
];

export default function Home({ onNavigate }) {
  const { state, user, updateState, showToast } = useApp();
  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [searchScope, setSearchScope] = useState('all');

  const [editFinOpen, setEditFinOpen] = useState(false);
  const [capInput, setCapInput] = useState(String(state.capital || 0));
  const [cajaInput, setCajaInput] = useState(String(state.caja?.disponible || 0));

  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const curMonth = today().slice(0, 7);

  const rawEmailName = user?.email ? user.email.split('@')[0].replace(/[0-9._-]+/g, ' ').trim() : '';
  const fallbackName = rawEmailName
    ? rawEmailName.charAt(0).toUpperCase() + rawEmailName.slice(1)
    : 'Ander';
  const displayName = (state.prefs?.userName || '').trim() || fallbackName;

  const biz = calcBizMoney(state);
  const fin = state.fin || [];
  const monthFin = fin.filter((f) => (f.date || '').startsWith(curMonth));

  const income = monthFin.filter((f) => f.type === 'in').reduce((a, f) => a + (+f.amount || 0), 0);
  const outOnly = monthFin.filter((f) => f.type === 'out').reduce((a, f) => a + (+f.amount || 0), 0);
  const lossOnly = monthFin.filter((f) => f.type === 'loss').reduce((a, f) => a + (+f.amount || 0), 0);
  const totalOut = outOnly + lossOnly;
  const net = income - totalOut;
  const margin = income > 0 ? (net / income) * 100 : 0;

  const last6 = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const total = fin
      .filter((f) => f.type === 'in' && (f.date || '').startsWith(key))
      .reduce((a, f) => a + (+f.amount || 0), 0);
    last6.push({ key, label: MONTHS_SHORT[d.getMonth()], total, isCur: key === curMonth });
  }
  const maxBar = Math.max(1, ...last6.map((m) => m.total));

  const lowStockCount = (state.ings || []).filter((i) => stockStatus(i).code !== 'ok').length;
  const pendingOrders = (state.orders || []).filter((o) => o.st !== 'ent').length;
  const prodCount = (state.prod || []).filter((p) => (p.date || '').startsWith(curMonth)).length;

  // Frase editorial en Newsreader: flujo natural dinámico (sin cortes rígidos) + cierre en cursiva
  const getEditorialHeadline = () => {
    if (income === 0 && totalOut === 0) {
      return (
        <>
          Horno encendido y listo, tu próxima hornada <em>empieza hoy.</em>
        </>
      );
    }
    if (net < 0) {
      return (
        <>
          Cada hornada suma, es momento de <em>equilibrar el mes.</em>
        </>
      );
    }
    if (pendingOrders > 0 && lowStockCount > 0) {
      return (
        <>
          Pedidos en marcha, revisa tu inventario <em>antes de hornear.</em>
        </>
      );
    }
    if (pendingOrders > 0) {
      return (
        <>
          {pendingOrders === 1 ? 'Tienes un pedido activo,' : `Tienes ${pendingOrders} pedidos activos,`}{' '}
          a darle todo el <em>sabor al día.</em>
        </>
      );
    }
    if (lowStockCount > 0) {
      return (
        <>
          Buen ritmo este mes, toca reponer{' '}
          <em>{lowStockCount} {lowStockCount === 1 ? 'insumo clave.' : 'insumos clave.'}</em>
        </>
      );
    }
    if (margin >= 50) {
      return (
        <>
          Números dulces, tu cocina está <em>rindiendo genial.</em>
        </>
      );
    }
    return (
      <>
        Recetas claras para lograr mejores resultados <em>cada día.</em>
      </>
    );
  };

  // Buscador general: abrir receta va directo al detalle de esa receta
  const q = search.trim().toLowerCase();
  const searchResults = [];
  if (q.length >= 1) {
    if (searchScope === 'all' || searchScope === 'recipes') {
      (state.recipes || []).forEach((r) => {
        if ((r.name || '').toLowerCase().includes(q)) {
          searchResults.push({
            id: `r-${r.id}`,
            title: r.name,
            sub: `Receta · rinde ${r.units}`,
            go: () => onNavigate('kitchen', 'recipes', r.id),
          });
        }
      });
    }
    if (searchScope === 'all' || searchScope === 'ings') {
      (state.ings || []).forEach((i) => {
        if ((i.name || '').toLowerCase().includes(q)) {
          searchResults.push({
            id: `i-${i.id}`,
            title: i.name,
            sub: `${i.kind === 'pack' ? 'Empaque' : 'Ingrediente'} · stock ${formatQty(i.stock, i.unit)}`,
            go: () => onNavigate('stock', 'inv'),
          });
        }
      });
    }
    if (searchScope === 'all' || searchScope === 'orders') {
      (state.orders || []).forEach((o) => {
        if (`${o.cust || ''} ${o.desc || ''}`.toLowerCase().includes(q)) {
          searchResults.push({
            id: `o-${o.id}`,
            title: `${o.cust} — ${o.desc}`,
            sub: `Pedido · ${o.due || 'Sin fecha'}`,
            go: () => onNavigate('kitchen', 'orders'),
          });
        }
      });
    }
  }

  const openEditFinance = () => {
    setCapInput(String(state.capital || 0));
    setCajaInput(String(state.caja?.disponible || 0));
    setEditFinOpen(true);
  };

  const saveFinance = (e) => {
    e.preventDefault();
    const capVal = +capInput || 0;
    const cajaVal = Math.max(0, +cajaInput || 0);
    updateState((prev) => ({
      ...prev,
      capital: capVal,
      caja: { asignado: cajaVal, disponible: cajaVal },
    }));
    setEditFinOpen(false);
    showToast('Saldo inicial y caja chica actualizados');
  };

  return (
    <div>
      {/* 1. Saludo siempre en una sola línea */}
      <div className="home-greet-line">
        <span>{greeting},</span>
        <strong>{displayName}</strong>
        <Heart size={14} fill="var(--heart)" color="var(--heart)" strokeWidth={1.6} style={{ flex: 'none' }} />
      </div>

      {/* 2. Frase editorial en Newsreader (regular + máx. 3 palabras en cursiva) */}
      <h1 className="home-editorial-phrase">{getEditorialHeadline()}</h1>

      {/* 3. Buscador en Pill Form + botón circular de filtro */}
      <div className="global-search-wrap">
        <div className="pill-search-row">
          <div className="pill-search-box">
            <Search size={17} />
            <input
              type="search"
              placeholder={
                searchScope === 'all'
                  ? 'Buscar receta, insumo o pedido...'
                  : `Buscar en ${SEARCH_SCOPES.find((s) => s.id === searchScope)?.label.toLowerCase()}...`
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button
            type="button"
            className={`filter-circle-btn ${showFilters || searchScope !== 'all' ? 'on' : ''}`}
            onClick={() => setShowFilters(!showFilters)}
            aria-label="Filtrar búsqueda"
          >
            <SlidersHorizontal size={17} />
          </button>
        </div>

        {showFilters && (
          <div className="chips" style={{ marginTop: 8, marginBottom: 0, paddingBottom: 2 }}>
            {SEARCH_SCOPES.map((sc) => (
              <button
                key={sc.id}
                type="button"
                className={`chip ${searchScope === sc.id ? 'on' : ''}`}
                onClick={() => setSearchScope(sc.id)}
              >
                {sc.label}
              </button>
            ))}
          </div>
        )}

        {q.length >= 1 && (
          <div className="global-search-results">
            {searchResults.length === 0 ? (
              <div style={{ padding: '12px 14px', fontSize: 13, color: 'var(--mut)' }}>
                Sin resultados para "{search}"
              </div>
            ) : (
              searchResults.slice(0, 7).map((item) => (
                <button
                  key={item.id}
                  className="list-row"
                  onClick={() => {
                    setSearch('');
                    item.go();
                  }}
                >
                  <div className="row-main">
                    <div className="row-title">{item.title}</div>
                    <div className="row-sub">{item.sub}</div>
                  </div>
                  <ArrowUpRight size={16} color="var(--mut)" />
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* 4. Dinero del negocio (tocar abre Cuentas y saldos) */}
      <div
        className="hero-dark-card"
        style={{ cursor: 'pointer' }}
        onClick={() => onNavigate('fin', 'accounts')}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 12, opacity: 0.72, fontWeight: 400, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            Dinero del negocio <ArrowUpRight size={12} />
          </span>
          <button
            type="button"
            className="hero-adjust-btn"
            onClick={(e) => {
              e.stopPropagation();
              openEditFinance();
            }}
          >
            <Edit3 size={11} /> Ajustar
          </button>
        </div>

        <div className="hero-big-num" style={{ color: biz.total < 0 ? '#FFB8B3' : undefined }}>
          {money(biz.total)}
        </div>

        <div className="hero-divider" />

        <div className="hero-meta-row">
          <div>
            <span className="hero-meta-label">Disponible para operar</span>
            <span className="hero-meta-val" style={{ color: biz.operating < 0 ? '#FFB8B3' : undefined }}>
              {money(biz.operating)}
            </span>
          </div>
          <div style={{ textAlign: 'right', cursor: 'pointer' }} onClick={(e) => { e.stopPropagation(); openEditFinance(); }}>
            <span className="hero-meta-label">Caja chica (límite)</span>
            <span className="hero-meta-val lime">{money(biz.caja)}</span>
          </div>
        </div>
      </div>

      {/* 5. 3 tarjetas minimalistas lado a lado */}
      <div className="kpi-row-3">
        <button className="kpi-mini sand" onClick={() => onNavigate('kitchen', 'orders')}>
          <span className="kpi-mini-label">Pedidos activos</span>
          <div className="kpi-mini-foot">
            <span className="kpi-mini-val">{pendingOrders}</span>
            <ArrowUpRight size={14} className="kpi-mini-arrow" />
          </div>
        </button>

        <button className="kpi-mini lime" onClick={() => onNavigate('kitchen', 'prod')}>
          <span className="kpi-mini-label">Producciones</span>
          <div className="kpi-mini-foot">
            <span className="kpi-mini-val">{prodCount}</span>
            <ArrowUpRight size={14} className="kpi-mini-arrow" />
          </div>
        </button>

        <button className="kpi-mini paper" onClick={() => onNavigate('stock', 'inv')}>
          <span className="kpi-mini-label">Por reponer</span>
          <div className="kpi-mini-foot">
            <span className={`kpi-mini-val ${lowStockCount > 0 ? 'bad' : ''}`}>{lowStockCount}</span>
            <ArrowUpRight size={14} className="kpi-mini-arrow" />
          </div>
        </button>
      </div>

      {/* 6. Resumen del mes + Gráfico + Botón en tono oliva/lima para diferenciarse */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <strong style={{ fontSize: 14.5, fontWeight: 500, textTransform: 'capitalize' }}>
            Resumen · {monthLabel(curMonth)}
          </strong>
          <span className={`tag ${net >= 0 ? 'lime' : 'bad'}`}>
            Margen {margin.toFixed(0)}%
          </span>
        </div>

        <div className="metrics-3" style={{ marginBottom: 4 }}>
          <div className="metric-box" style={{ background: 'var(--field)', border: 0 }}>
            <small>Ingresos</small>
            <strong style={{ color: 'var(--ok)' }}>{money(income)}</strong>
          </div>
          <div className="metric-box" style={{ background: 'var(--field)', border: 0 }}>
            <small>Gastos</small>
            <strong>{money(totalOut)}</strong>
          </div>
          <div className="metric-box" style={{ background: 'var(--field)', border: 0 }}>
            <small>Neto</small>
            <strong style={{ color: net < 0 ? 'var(--bad)' : 'var(--ink)' }}>{money(net)}</strong>
          </div>
        </div>

        {lossOnly > 0 && (
          <div style={{ fontSize: 12, color: 'var(--mut)', marginTop: 6 }}>
            Incluye {money(lossOnly)} en mermas este mes.
          </div>
        )}

        <div style={{ fontSize: 12, color: 'var(--mut)', marginTop: 12, fontWeight: 500 }}>
          Ingresos últimos 6 meses
        </div>
        <div className="chart-bars" style={{ marginTop: 6, marginBottom: 14 }}>
          {last6.map((m) => (
            <div key={m.key} className={`chart-col ${m.isCur ? 'cur' : ''}`} style={{ cursor: 'default' }}>
              <div className="chart-bar-wrap">
                <div
                  className="chart-bar"
                  style={{ height: m.total > 0 ? `${Math.max(10, (m.total / maxBar) * 100)}%` : '6px' }}
                  title={`${m.label}: ${money(m.total)}`}
                />
              </div>
              <span>{m.label}</span>
            </div>
          ))}
        </div>

        <button className="btn lime full" onClick={() => onNavigate('home', 'analytics')}>
          <BarChart3 size={16} /> Ver resumen anual y análisis
        </button>
      </div>

      {/* Modal rápido Saldo inicial y Caja chica */}
      {editFinOpen && (
        <div className="modal-backdrop" onClick={() => setEditFinOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Dinero base y caja chica</h3>
              <button className="icon-btn" onClick={() => setEditFinOpen(false)}><X size={18} /></button>
            </div>
            <form onSubmit={saveFinance}>
              <label className="field-label">
                Saldo inicial del negocio (S/)
                <input
                  type="number"
                  step="any"
                  value={capInput}
                  onChange={(e) => setCapInput(e.target.value)}
                />
              </label>
              <label className="field-label">
                Límite de caja chica (S/)
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={cajaInput}
                  onChange={(e) => setCajaInput(e.target.value)}
                />
              </label>
              <p style={{ fontSize: 12.5, color: 'var(--mut)', margin: '4px 0 14px' }}>
                La app te avisará si un gasto o compra supera tu dinero disponible para operar y toca este fondo.
              </p>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className="btn ghost sm" onClick={() => setEditFinOpen(false)}>Cancelar</button>
                <button type="submit" className="btn sm"><Check size={15} /> Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
