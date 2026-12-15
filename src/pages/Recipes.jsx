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
  GripVertical,
  AlertTriangle,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { calcRecipe, formatQty, fromSubRecipeId, initials, isSubRecipeId, money, recipeCategory } from '../lib/helpers';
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
  const [draggingId, setDraggingId] = useState(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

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

  const executeDeleteRecipes = () => {
    const ids = [...selectedIds];
    const idSet = new Set(ids);
    updateState((prev) => ({
      ...prev,
      recipes: prev.recipes
        .filter((r) => !idSet.has(r.id))
        .map((r) => ({
          ...r,
          lines: (r.lines || []).filter(
            (l) => !(isSubRecipeId(l.i) && idSet.has(fromSubRecipeId(l.i)))
          ),
        })),
    }));
    setConfirmDeleteOpen(false);
    setSelectedIds([]);
    setSelectMode(false);
    if (activeId && idSet.has(activeId)) setActiveId(null);
    showToast(ids.length === 1 ? 'Receta eliminada' : `${ids.length} recetas eliminadas`);
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // Reordenamiento táctil y con mouse (Pointer Events compatibles con iPhone, Android y PC)
  const moveRecipeToTarget = (fromId, toId) => {
    if (!fromId || !toId || fromId === toId) return;
    updateState((prev) => {
      const list = [...(prev.recipes || [])];
      const fromIdx = list.findIndex((r) => r.id === fromId);
      const toIdx = list.findIndex((r) => r.id === toId);
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return prev;
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      return { ...prev, recipes: list };
    });
  };

  const handleGripPointerDown = (e, recipeId) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    setDraggingId(recipeId);
  };

  const handleGripPointerMove = (e) => {
    if (!draggingId) return;
    e.preventDefault();
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const row = el?.closest?.('[data-recipe-id]');
    const targetId = row?.getAttribute?.('data-recipe-id');
    if (targetId && targetId !== draggingId) {
      moveRecipeToTarget(draggingId, targetId);
    }
  };

  const handleGripPointerEnd = (e) => {
    if (!draggingId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    setDraggingId(null);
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
    const c = calcRecipe(activeRecipe, state.ings, {}, state.recipes);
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
            ) : (activeRecipe.sections || []).length > 0 ? (
              activeRecipe.sections.map((sec, sIdx) => {
                const firstSecId = activeRecipe.sections[0]?.id;
                const secLines = activeRecipe.lines.filter((l) => {
                  const assigned =
                    l.sec && activeRecipe.sections.some((s) => s.id === l.sec)
                      ? l.sec
                      : firstSecId;
                  return assigned === sec.id;
                });
                if (secLines.length === 0) return null;
                return (
                  <div key={sec.id} style={{ marginTop: sIdx === 0 ? 0 : 12 }}>
                    <div
                      style={{
                        fontSize: 11.5,
                        fontWeight: 600,
                        color: 'var(--mut)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        marginBottom: 4,
                      }}
                    >
                      {sec.name}
                    </div>
                    {secLines.map((l, idx) => {
                      if (isSubRecipeId(l.i)) {
                        const sub = state.recipes.find((r) => r.id === fromSubRecipeId(l.i));
                        if (!sub) return null;
                        const uTxt = sub.mode === 'mold' ? 'molde(s)' : 'un';
                        return (
                          <div key={`${sec.id}-${idx}`} className="ing-line">
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              {sub.name}
                              <span className="tag lime">Receta base</span>
                            </span>
                            <strong>{formatQty((+l.q || 0) * mul, uTxt)}</strong>
                          </div>
                        );
                      }
                      const item = state.ings.find((x) => x.id === l.i);
                      if (!item) return null;
                      return (
                        <div key={`${sec.id}-${idx}`} className="ing-line">
                          <span>{item.name}</span>
                          <strong>{formatQty((+l.q || 0) * mul, item.unit)}</strong>
                        </div>
                      );
                    })}
                  </div>
                );
              })
            ) : (
              activeRecipe.lines.map((l, idx) => {
                if (isSubRecipeId(l.i)) {
                  const sub = state.recipes.find((r) => r.id === fromSubRecipeId(l.i));
                  if (!sub) return null;
                  const uTxt = sub.mode === 'mold' ? 'molde(s)' : 'un';
                  return (
                    <div key={idx} className="ing-line">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {sub.name}
                        <span className="tag lime">Receta base</span>
                      </span>
                      <strong>{formatQty((+l.q || 0) * mul, uTxt)}</strong>
                    </div>
                  );
                }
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
              setDraggingId(null);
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

      {selectMode && (
        <div
          style={{
            background: 'var(--field)',
            color: 'var(--ink-soft)',
            borderRadius: 11,
            padding: '8px 12px',
            fontSize: 12.5,
            marginBottom: 10,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <GripVertical size={15} color="var(--ink)" />
          <span>Toca para seleccionar o mantén presionado <strong>⋮⋮</strong> para arrastrar y ordenar.</span>
        </div>
      )}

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

      <div className={selectMode ? 'list-card' : 'list-card responsive-cards'}>
        {filtered.length === 0 ? (
          <p className="page-sub" style={{ padding: 16, margin: 0 }}>No hay recetas con ese filtro.</p>
        ) : (
          filtered.map((r) => {
            const c = calcRecipe(r, state.ings, {}, state.recipes);
            const isSel = selectedIds.includes(r.id);
            const isDragging = draggingId === r.id;

            return (
              <div
                key={r.id}
                data-recipe-id={r.id}
                className="list-row"
                role="button"
                tabIndex={0}
                onClick={() => (selectMode ? toggleSelect(r.id) : (setMul(1), setActiveId(r.id)))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    selectMode ? toggleSelect(r.id) : (setMul(1), setActiveId(r.id));
                  }
                }}
                style={{
                  background: isDragging ? 'var(--field)' : undefined,
                  opacity: isDragging ? 0.92 : 1,
                  boxShadow: isDragging ? '0 8px 20px rgba(24, 54, 28, 0.14)' : undefined,
                  position: isDragging ? 'relative' : undefined,
                  zIndex: isDragging ? 5 : undefined,
                  userSelect: selectMode ? 'none' : undefined,
                }}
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
                  {!selectMode ? (
                    <>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 14.5 }}>{money(c.priceUnit)}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>Margen {c.marginPct.toFixed(0)}%</div>
                      </div>
                      <ChevronRight size={18} color="var(--mut)" />
                    </>
                  ) : (
                    <span
                      onPointerDown={(e) => handleGripPointerDown(e, r.id)}
                      onPointerMove={handleGripPointerMove}
                      onPointerUp={handleGripPointerEnd}
                      onPointerCancel={handleGripPointerEnd}
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        touchAction: 'none',
                        cursor: isDragging ? 'grabbing' : 'grab',
                        padding: '8px 6px',
                        display: 'grid',
                        placeItems: 'center',
                        color: isDragging ? 'var(--ink)' : 'var(--mut)',
                        borderRadius: 8,
                        background: 'var(--field)',
                      }}
                      title="Arrastrar para ordenar"
                      aria-label="Arrastrar para ordenar receta"
                    >
                      <GripVertical size={18} />
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {selectMode && selectedIds.length > 0 && (
        <div className="sticky-bar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <strong>{selectedIds.length} seleccionada(s)</strong>
          <button className="btn danger sm" onClick={() => setConfirmDeleteOpen(true)}>
            <Trash2 size={15} /> Eliminar ({selectedIds.length})
          </button>
        </div>
      )}

      {/* Confirmación segura antes de borrar recetas */}
      {confirmDeleteOpen && (
        <div className="modal-backdrop" onClick={() => setConfirmDeleteOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--bad)' }}>
                <AlertTriangle size={18} /> Eliminar {selectedIds.length === 1 ? 'receta' : `${selectedIds.length} recetas`}
              </h3>
              <button className="icon-btn" onClick={() => setConfirmDeleteOpen(false)}><X size={18} /></button>
            </div>
            <p style={{ fontSize: 13.5, marginTop: 0, color: 'var(--ink-soft)' }}>
              ¿Seguro que deseas eliminar {selectedIds.length === 1 ? 'esta receta' : `estas ${selectedIds.length} recetas`} permanentemente? Esta acción no se puede deshacer.
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
              <button type="button" className="btn ghost sm" onClick={() => setConfirmDeleteOpen(false)}>Cancelar</button>
              <button type="button" className="btn danger sm" onClick={executeDeleteRecipes}>
                <Trash2 size={14} /> Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
