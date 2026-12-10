import { useEffect, useState } from 'react';
import { Check, Minus, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { calcRecipe, money } from '../lib/helpers';

const QUICK_MARGINS = [35, 50, 65, 80];

export default function Calculator() {
  const { state, updateState, showToast } = useApp();
  const [rid, setRid] = useState(state.recipes[0]?.id || '');
  const [yieldVal, setYieldVal] = useState(1);
  const [margin, setMargin] = useState(50);
  const [lockMargin, setLockMargin] = useState(false);
  const [customPrice, setCustomPrice] = useState('');

  const recipe = state.recipes.find((r) => r.id === rid) || state.recipes[0];

  useEffect(() => {
    if (!recipe) return;
    const c = calcRecipe(recipe, state.ings);
    setRid(recipe.id);
    setYieldVal(+recipe.units || 1);
    setMargin(Math.min(95, Math.max(0, Math.round(c.marginPct || 50))));
    setCustomPrice('');
  }, [recipe?.id]);

  if (!recipe) {
    return (
      <div>
        <h1 className="page-title">Calculadora de precios</h1>
        <p className="page-sub">Crea al menos una receta para simular precios y márgenes.</p>
      </div>
    );
  }

  const c = calcRecipe(recipe, state.ings);
  const y = Math.max(0.01, +yieldVal || 1);
  const unitCost = c.totalBatch / y;
  const clampedMargin = Math.min(95, Math.max(0, +margin || 0));
  const suggested = unitCost / (1 - clampedMargin / 100);

  const manual = +customPrice > 0;
  const activePrice = manual ? +customPrice : suggested;
  const gain = activePrice - unitCost;
  const realMargin = activePrice > 0 ? (gain / activePrice) * 100 : 0;
  const markupPct = unitCost > 0 ? (gain / unitCost) * 100 : 0;
  const costPct = activePrice > 0 ? (unitCost / activePrice) * 100 : 0;

  const displayedMargin = manual ? Math.max(0, Math.min(99, realMargin)) : clampedMargin;

  const stepYield = (dir) => {
    const step = y >= 200 ? 50 : y >= 50 ? 10 : y >= 20 ? 5 : 1;
    const next = Math.max(1, y + dir * step);
    setYieldVal(next);
    if (lockMargin && manual) setCustomPrice('');
  };

  const applyToRecipe = () => {
    const newGanPct = unitCost > 0 ? +Math.max(0, markupPct).toFixed(2) : 0;
    updateState((prev) => ({
      ...prev,
      recipes: prev.recipes.map((r) =>
        r.id === recipe.id ? { ...r, units: y, gan: newGanPct } : r
      ),
    }));
    showToast(`Receta "${recipe.name}" actualizada`);
  };

  return (
    <div>
      <h1 className="page-title">Calculadora</h1>
      <p className="page-sub">Simula rendimiento, margen y precio sugerido antes de aplicarlo.</p>

      <div className="card">
        <label className="field-label" style={{ marginBottom: 0 }}>
          Receta
          <select value={recipe.id} onChange={(e) => setRid(e.target.value)}>
            {state.recipes.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </label>
      </div>

      {/* Tarjeta oscura compacta sin cajas de color internas */}
      <div className="hero-dark-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: 12, opacity: 0.72 }}>
            {manual ? 'Tu precio de venta' : 'Precio sugerido'}
          </span>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent-lime)' }}>
            +{markupPct.toFixed(0)}% s/costo
          </span>
        </div>

        <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 2 }}>
          {money(activePrice)}
        </div>
        <div style={{ fontSize: 12, opacity: 0.72 }}>
          Margen {displayedMargin.toFixed(1)}% · rinde {y} {recipe.mode === 'mold' ? 'molde(s)' : 'un.'}
        </div>

        <div className="hero-divider" />

        <div className="hero-meta-row">
          <div>
            <span className="hero-meta-label">Ganancia/un.</span>
            <span className={`hero-meta-val ${gain >= 0 ? 'lime' : ''}`} style={{ color: gain < 0 ? '#FFB8B3' : undefined }}>
              {money(gain)}
            </span>
          </div>
          <div>
            <span className="hero-meta-label">Costo/un.</span>
            <span className="hero-meta-val">{money(unitCost)}</span>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span className="hero-meta-label">% costo</span>
            <span className="hero-meta-val">{costPct.toFixed(0)}%</span>
          </div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <strong>Rendimiento</strong>
            <div style={{ fontSize: 12, color: 'var(--mut)' }}>unidades por receta</div>
          </div>
          <div className="stepper">
            <button onClick={() => stepYield(-1)} aria-label="Menos"><Minus size={15} /></button>
            <input
              type="number"
              step="any"
              min="0.1"
              value={yieldVal}
              onChange={(e) => {
                setYieldVal(e.target.value);
                if (lockMargin && manual) setCustomPrice('');
              }}
              style={{ width: 68, minHeight: 34, height: 34, textAlign: 'center', padding: '4px 6px' }}
            />
            <button className="plus" onClick={() => stepYield(1)} aria-label="Más"><Plus size={15} /></button>
          </div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
          <strong>Margen sobre venta</strong>
          <div style={{ textAlign: 'right' }}>
            <strong style={{ fontSize: 15.5 }}>{displayedMargin.toFixed(1)}%</strong>
            <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>
              Ganancia s/costo: <strong>{markupPct.toFixed(0)}%</strong>
            </div>
          </div>
        </div>

        <input
          type="range"
          min="0"
          max="95"
          step="1"
          value={Math.min(95, Math.round(displayedMargin))}
          onChange={(e) => {
            setMargin(+e.target.value);
            setCustomPrice('');
          }}
          style={{ padding: 0, background: 'none', border: 0, minHeight: 28, accentColor: 'var(--acc)' }}
        />

        {/* 4 chips fijos en una sola fila sin scroll */}
        <div className="margin-grid-4">
          {QUICK_MARGINS.map((m) => (
            <button
              key={m}
              type="button"
              className={`chip ${!manual && clampedMargin === m ? 'on' : ''}`}
              onClick={() => {
                setMargin(m);
                setCustomPrice('');
              }}
            >
              {m}%
            </button>
          ))}
        </div>

        <label className="chk-row" style={{ marginBottom: 0 }}>
          <input type="checkbox" checked={lockMargin} onChange={(e) => setLockMargin(e.target.checked)} />
          <span>Bloquear margen al cambiar rendimiento</span>
        </label>
      </div>

      <div className="card">
        <label className="field-label" style={{ marginBottom: 6 }}>
          Mi precio de venta (S/) — opcional
          <input
            type="number"
            step="any"
            min="0"
            placeholder="Ej. 12.00"
            value={customPrice}
            onChange={(e) => setCustomPrice(e.target.value)}
          />
        </label>
        <div style={{ fontSize: 12, color: 'var(--mut)' }}>
          {manual
            ? `Con tu precio: margen ${realMargin.toFixed(1)}% (${markupPct.toFixed(0)}% sobre costo) y ganancia de ${money(gain)} por unidad.`
            : 'Escribe un precio si quieres ver qué margen y ganancia sobre costo te deja.'}
        </div>
      </div>

      <button className="btn full" onClick={applyToRecipe}>
        <Check size={16} /> Aplicar a la receta
      </button>
    </div>
  );
}
