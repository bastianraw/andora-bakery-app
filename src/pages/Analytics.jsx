import { useState } from 'react';
import { ChevronLeft, ChevronRight, TrendingUp } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MONTHS, MONTHS_SHORT, money, today } from '../lib/helpers';

export default function Analytics() {
  const { state } = useApp();
  const currentYear = Number(today().slice(0, 4));
  const [year, setYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState('all'); // 'all' | 0..11

  const fin = state.fin || [];

  // Construir los 12 meses del año seleccionado
  const monthsData = Array.from({ length: 12 }, (_, idx) => {
    const key = `${year}-${String(idx + 1).padStart(2, '0')}`;
    const rows = fin.filter((f) => (f.date || '').startsWith(key));
    const inc = rows.filter((f) => f.type === 'in').reduce((a, f) => a + (+f.amount || 0), 0);
    const out = rows.filter((f) => f.type === 'out').reduce((a, f) => a + (+f.amount || 0), 0);
    const loss = rows.filter((f) => f.type === 'loss').reduce((a, f) => a + (+f.amount || 0), 0);
    const totalOut = out + loss;
    const net = inc - totalOut;
    const salesCount = rows.filter((f) => f.type === 'in').length;
    return { idx, key, name: MONTHS[idx], short: MONTHS_SHORT[idx], inc, out, loss, totalOut, net, salesCount };
  });

  const activeData =
    selectedMonth === 'all'
      ? {
          title: `Año ${year}`,
          inc: monthsData.reduce((a, m) => a + m.inc, 0),
          out: monthsData.reduce((a, m) => a + m.out, 0),
          loss: monthsData.reduce((a, m) => a + m.loss, 0),
          totalOut: monthsData.reduce((a, m) => a + m.totalOut, 0),
          net: monthsData.reduce((a, m) => a + m.net, 0),
          salesCount: monthsData.reduce((a, m) => a + m.salesCount, 0),
        }
      : {
          title: `${MONTHS[selectedMonth]} ${year}`,
          ...monthsData[selectedMonth],
        };

  const margin = activeData.inc > 0 ? (activeData.net / activeData.inc) * 100 : 0;
  const maxBar = Math.max(1, ...monthsData.map((m) => m.inc));

  const bestMonth = monthsData.reduce(
    (best, m) => (m.inc > best.inc ? m : best),
    { inc: 0, name: '—' }
  );

  return (
    <div>
      <h1 className="page-title">Resumen anual</h1>
      <p className="page-sub">Analiza tus ingresos, gastos y rentabilidad por año o mes.</p>

      {/* Selector de Año */}
      <div className="month-bar">
        <button className="icon-btn" onClick={() => { setYear(year - 1); setSelectedMonth('all'); }} aria-label="Año anterior">
          <ChevronLeft size={18} />
        </button>
        <strong>{year}</strong>
        <button
          className="icon-btn"
          onClick={() => { setYear(year + 1); setSelectedMonth('all'); }}
          disabled={year >= currentYear}
          aria-label="Año siguiente"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {/* KPI Principal del período seleccionado */}
      <div className="card" style={{ padding: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <span style={{ fontSize: 13, color: 'var(--mut)', fontWeight: 600, textTransform: 'capitalize' }}>
            Ganancia neta · {activeData.title}
          </span>
          {selectedMonth !== 'all' && (
            <button
              className="btn ghost sm"
              style={{ minHeight: 28, padding: '0 10px', fontSize: 12 }}
              onClick={() => setSelectedMonth('all')}
            >
              Ver todo {year}
            </button>
          )}
        </div>

        <div
          style={{
            fontSize: 'clamp(28px, 7vw, 36px)',
            fontWeight: 700,
            color: activeData.net < 0 ? 'var(--bad)' : 'var(--ok)',
            marginBottom: 14,
          }}
        >
          {money(activeData.net)}
        </div>

        <div className="metrics-3" style={{ marginBottom: 10 }}>
          <div className="metric-box" style={{ background: 'var(--field)', border: 0, boxShadow: 'none' }}>
            <small>Ingresos</small>
            <strong>{money(activeData.inc)}</strong>
          </div>
          <div className="metric-box" style={{ background: 'var(--field)', border: 0, boxShadow: 'none' }}>
            <small>Gastos + Mermas</small>
            <strong>{money(activeData.totalOut)}</strong>
          </div>
          <div className="metric-box" style={{ background: 'var(--field)', border: 0, boxShadow: 'none' }}>
            <small>Margen</small>
            <strong>{margin.toFixed(1)}%</strong>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: 'var(--mut)', flexWrap: 'wrap', gap: 6 }}>
          <span>Ventas registradas: <strong>{activeData.salesCount}</strong></span>
          {activeData.loss > 0 && <span>Mermas: <strong>{money(activeData.loss)}</strong></span>}
          {selectedMonth === 'all' && bestMonth.inc > 0 && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, textTransform: 'capitalize' }}>
              <TrendingUp size={13} /> Mejor mes: <strong>{bestMonth.name}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Gráfico interactivo de 12 meses */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontSize: 14.5 }}>Ingresos mes a mes ({year})</strong>
          <span style={{ fontSize: 11.5, color: 'var(--mut)' }}>Toca un mes para filtrar</span>
        </div>

        <div className="chart-bars">
          {monthsData.map((m) => {
            const isSel = selectedMonth === m.idx;
            return (
              <button
                key={m.key}
                type="button"
                className={`chart-col ${isSel ? 'cur' : ''}`}
                onClick={() => setSelectedMonth(isSel ? 'all' : m.idx)}
                title={`${m.name}: ${money(m.inc)}`}
              >
                <div className="chart-bar-wrap">
                  <div
                    className="chart-bar"
                    style={{ height: m.inc > 0 ? `${Math.max(8, (m.inc / maxBar) * 100)}%` : '5px' }}
                  />
                </div>
                <span>{m.short}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tabla desglose mes a mes */}
      <div className="card">
        <strong style={{ fontSize: 14.5, display: 'block', marginBottom: 8 }}>Detalle mensual</strong>
        <table className="data-table">
          <thead>
            <tr>
              <th>Mes</th>
              <th>Ingresos</th>
              <th>Gastos</th>
              <th>Neto</th>
            </tr>
          </thead>
          <tbody>
            {monthsData.map((m) => {
              const isSel = selectedMonth === m.idx;
              return (
                <tr
                  key={m.key}
                  onClick={() => setSelectedMonth(isSel ? 'all' : m.idx)}
                  style={{
                    cursor: 'pointer',
                    background: isSel ? 'var(--field)' : 'transparent',
                    opacity: m.inc === 0 && m.totalOut === 0 ? 0.5 : 1,
                  }}
                >
                  <td style={{ textTransform: 'capitalize', fontWeight: isSel ? 700 : 500 }}>{m.name}</td>
                  <td>{money(m.inc)}</td>
                  <td>
                    {money(m.totalOut)}
                    {m.loss > 0 && <div style={{ fontSize: 10.5, color: 'var(--warn)' }}>merma {money(m.loss)}</div>}
                  </td>
                  <td style={{ fontWeight: 700, color: m.net < 0 ? 'var(--bad)' : m.net > 0 ? 'var(--ok)' : 'var(--mut)' }}>
                    {money(m.net)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
