import { useEffect, useState } from 'react';
import {
  Search,
  Plus,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ChefHat,
  Trash2,
  CheckSquare,
  Square,
  Clock,
  Tag,
  Layers,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { calcRecipe, formatQty, initials, money, recipeCategory } from '../lib/helpers';
import RecipeEditor from './RecipeEditor';

const MULS = [0.5, 1, 2, 3];

export default function Recipes({
  autoNew,
  onAutoNewDone,
  initialRecipeId,
  onClearInitialRecipe,
  onPrepare,
  onBackToHub,
}) {
  const { state, updateState, showToast } = useApp();
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [activeId, setActiveId] = useState(initialRecipeId || null);
  const [editingMode, setEditingMode] = useState(null); // null | 'new' | 'edit'
  const [mul, setMul] = useState(1);

  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    if (initialRecipeId) {
      setActiveId(initialRecipeId);
      setEditingMode(null);
      setMul(1);
      onClearInitialRecipe?.();
    }
  }, [initialRecipeId]);

  useEffect(() => {
    if (autoNew) {
      setActiveId(null);
      setEditingMode('new');
      onAutoNewDone?.();
    }
  }, [autoNew]);

  const deleteRecipes = (ids) => {
    const idSet = new Set(ids);
    updateState((prev) => ({
      ...prev,
      recipes: prev.recipes.filter((r) => !idSet.has(r.id)),
    }));
    setSelectedIds([]);
    setSelectMode(false);
    if (activeId && idSet.has(activeId)) setActiveId(null);
    showToast(ids.length === 1 ? 'Receta eliminada' : `${ids.length} recetas eliminadas`);
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const activeRecipe = activeId ? state.recipes.find((r) => r.id === activeId) : null;

  if (editingMode) {
    return (
      <RecipeEditor
        initialRecipe={editingMode === 'edit' ? activeRecipe : null}
        isNew={editingMode === 'new'}
        onClose={() => setEditingMode(null)}
        onSaved={(savedId) => {
          setActiveId(savedId);
          setEditingMode(null);
        }}
        onDeleted={() => {
          setActiveId(null);
          setEditingMode(null);
        }}
        onPrepare={(rid) => {
          setEditingMode(null);
          onPrepare?.(rid);
        }}
      />
    );
  }

  if (activeRecipe) {
    const c = calcRecipe(activeRecipe, state.ings);
    const unitName = activeRecipe.mode === 'mold' ? 'molde(s)' : 'un.';

    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <button className="btn ghost sm" onClick={() => setActiveId(null)}>
            <ChevronLeft size={16} /> Recetas
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn ghost sm" onClick={() => setEditingMode('edit')}>
              <Edit3 size={15} /> Editar
            </button>
            <button className="btn sm" onClick={() => onPrepare?.(activeRecipe.id)}>
              <ChefHat size={15} /> Preparar
            </button>
          </div>
        </div>

        {activeRecipe.photo && (
          <img className="rec-hero-img" src={activeRecipe.photo} alt={activeRecipe.name} />
        )}

        <h1 className="page-title">{activeRecipe.name}</h1>
        <div className="tag-row" style={{ marginBottom: 14 }}>
          <span className="tag">{recipeCategory(activeRecipe)}</span>
          {activeRecipe.time && <span className="tag">{activeRecipe.time}</span>}
          {activeRecipe.pt > 0 && <span className="tag ok">Stock: {activeRecipe.pt}</span>}
        </div>

        <div className="metrics-3">
          <div className="metric-box">
            <Tag size={15} color="var(--mut)" />
            <small>{c.mold ? 'Molde / Tajada' : 'Precio sugerido'}</small>
            <strong>
              {money(c.priceUnit)}
              {c.mold ? ` · ${money(c.slicePrice)}` : ''}
            </strong>
          </div>
          <div className="metric-box">
            <Layers size={15} color="var(--mut)" />
            <small>Costo / {c.mold ? 'molde' : 'un.'}</small>
            <strong>{money(c.costUnit)}</strong>
          </div>
          <div className="metric-box">
            <Clock size={15} color="var(--mut)" />
            <small>Rendimiento</small>
            <strong>{activeRecipe.units * mul} {unitName}</strong>
          </div>
        </div>

        <div className="recipe-detail-grid">
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>Ingredientes ({(activeRecipe.lines || []).length})</strong>
              <span style={{ fontSize: 12.5, color: 'var(--mut)' }}>Escala: {mul}x</span>
            </div>

            <div className="mul-bar">
              {MULS.map((m) => (
                <button key={m} className={mul === m ? 'on' : ''} onClick={() => setMul(m)}>
                  {m}x
                </button>
              ))}
            </div>

            {(activeRecipe.lines || []).length === 0 ? (
              <p className="page-sub" style={{ margin: 0 }}>Sin ingredientes registrados.</p>
            ) : (
              activeRecipe.lines.map((l, idx) => {
                const item = state.ings.find((x) => x.id === l.i);
                if (!item) return null;
                return (
                  <div key={idx} className="ing-line">
                    <span>{item.name}</span>
                    <strong>{formatQty((+l.q || 0) * mul, item.unit)}</strong>
                  </div>
                );
              })
            )}

            {(activeRecipe.empLines || []).length > 0 && (
              <>
                <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--mut)', marginTop: 14, marginBottom: 4 }}>
                  EMPAQUETADO DEL LOTE
                </div>
                {activeRecipe.empLines.map((l, idx) => {
                  const item = state.ings.find((x) => x.id === l.i);
                  if (!item) return null;
                  return (
                    <div key={idx} className="ing-line">
                      <span>{item.name}</span>
                      <strong>{formatQty((+l.q || 0) * mul, item.unit)}</strong>
                    </div>
                  );
                })}
              </>
            )}
          </div>

          <div className="card">
            <strong>Instrucciones</strong>
            <p
              style={{
                whiteSpace: 'pre-wrap',
                margin: '10px 0 0',
                fontSize: 14,
                color: activeRecipe.steps ? 'var(--ink)' : 'var(--mut)',
              }}
            >
              {activeRecipe.steps?.trim() || 'Aún no hay pasos escritos para esta receta.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const cats = [...new Set(state.recipes.map(recipeCategory))].sort();
  const filtered = state.recipes.filter((r) => {
    if (catFilter !== 'all' && recipeCategory(r) !== catFilter) return false;
    if (query && !r.name.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  });

  return (
    <div>
      {onBackToHub && (
        <button className="back-btn" onClick={onBackToHub}>
          <ChevronLeft size={16} /> Cocina
        </button>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Recetas</h1>
          <p className="page-sub" style={{ margin: '2px 0 0' }}>{state.recipes.length} recetas registradas.</p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className="btn ghost sm"
            onClick={() => {
              setSelectMode(!selectMode);
              setSelectedIds([]);
            }}
          >
            {selectMode ? 'Listo' : 'Seleccionar'}
          </button>
          {!selectMode && (
            <button className="btn sm" onClick={() => setEditingMode('new')}>
              <Plus size={16} /> Nueva
            </button>
          )}
        </div>
      </div>

      <div className="search-box">
        <Search size={18} />
        <input
          type="search"
          placeholder="Buscar receta..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="chips">
        <button className={`chip ${catFilter === 'all' ? 'on' : ''}`} onClick={() => setCatFilter('all')}>
          Todas
        </button>
        {cats.map((c) => (
          <button key={c} className={`chip ${catFilter === c ? 'on' : ''}`} onClick={() => setCatFilter(c)}>
            {c}
          </button>
        ))}
      </div>

      <div className="list-card responsive-cards">
        {filtered.length === 0 ? (
          <p className="page-sub" style={{ padding: 16, margin: 0 }}>No hay recetas con ese filtro.</p>
        ) : (
          filtered.map((r) => {
            const c = calcRecipe(r, state.ings);
            const isSel = selectedIds.includes(r.id);
            return (
              <button
                key={r.id}
                className="list-row"
                onClick={() => (selectMode ? toggleSelect(r.id) : (setMul(1), setActiveId(r.id)))}
              >
                {selectMode && (
                  <span style={{ color: isSel ? 'var(--ink)' : 'var(--mut)', flex: 'none' }}>
                    {isSel ? <CheckSquare size={20} /> : <Square size={20} />}
                  </span>
                )}
                {r.photo ? (
                  <img className="rec-thumb" src={r.photo} alt="" />
                ) : (
                  <span className="rec-thumb">{initials(r.name)}</span>
                )}
                <div className="row-main">
                  <div className="row-title">{r.name}</div>
                  <div className="row-sub">
                    {recipeCategory(r)} · Rinde {r.units} {r.mode === 'mold' ? 'molde(s)' : 'un.'}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flex: 'none', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14.5 }}>{money(c.priceUnit)}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>Margen {c.marginPct.toFixed(0)}%</div>
                  </div>
                  {!selectMode && <ChevronRight size={18} color="var(--mut)" />}
                </div>
              </button>
            );
          })
        )}
      </div>

      {selectMode && selectedIds.length > 0 && (
        <div className="sticky-bar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <strong>{selectedIds.length} seleccionada(s)</strong>
          <button className="btn danger sm" onClick={() => deleteRecipes(selectedIds)}>
            <Trash2 size={15} /> Eliminar ({selectedIds.length})
          </button>
        </div>
      )}
    </div>
  );
}
