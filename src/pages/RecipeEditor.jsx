import { useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  ChefHat,
  Check,
  Copy,
  Trash2,
  X,
  Camera,
  Search,
  GripVertical,
  Plus,
  AlertTriangle,
  Layers,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  UNIT_INFO,
  calcRecipe,
  isSubRecipeId,
  toSubRecipeId,
  fromSubRecipeId,
  compressImage,
  money,
  uid,
} from '../lib/helpers';

const DEFAULT_CATS = ['Galletas', 'Tortas y pies', 'Postres'];

function SearchableItemPicker({ items, placeholder, createLabel, onSelect, onCreateNew }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? items.filter((i) => i.name.toLowerCase().includes(q))
    : items;

  return (
    <div style={{ position: 'relative', marginTop: 8 }}>
      <div style={{ position: 'relative' }}>
        <input
          type="text"
          value={query}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 160)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          style={{ paddingRight: 36 }}
        />
        <Search
          size={16}
          style={{
            position: 'absolute',
            right: 11,
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--mut)',
            pointerEvents: 'none',
          }}
        />
      </div>

      {open && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 'calc(100% + 4px)',
            background: 'var(--card)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow-float)',
            maxHeight: 220,
            overflowY: 'auto',
            zIndex: 25,
          }}
        >
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              setOpen(false);
              setQuery('');
              onCreateNew();
            }}
            style={{
              width: '100%',
              textAlign: 'left',
              padding: '10px 12px',
              border: 0,
              borderBottom: '1px solid var(--line)',
              background: 'var(--field)',
              color: 'var(--ink)',
              font: 'inherit',
              fontSize: 13,
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            {createLabel}
          </button>

          {filtered.length === 0 ? (
            <div style={{ padding: '10px 12px', fontSize: 13, color: 'var(--mut)' }}>
              No se encontraron resultados.
            </div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(item.id);
                  setQuery('');
                  setOpen(false);
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  textAlign: 'left',
                  padding: '10px 12px',
                  border: 0,
                  borderBottom: '1px solid var(--line)',
                  background: 'transparent',
                  color: 'var(--ink)',
                  font: 'inherit',
                  fontSize: 13.5,
                  cursor: 'pointer',
                }}
              >
                <span>{item.name}</span>
                <span style={{ fontSize: 12, color: 'var(--mut)', flex: 'none' }}>
                  ({item.unit})
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default function RecipeEditor({
  initialRecipe,
  isNew,
  onClose,
  onSaved,
  onDeleted,
  onPrepare,
}) {
  const { state, updateState, showToast } = useApp();
  const prefs = state.prefs || { defaultSvc: 40, defaultGan: 60 };
  const photoRef = useRef(null);

  const [draft, setDraft] = useState(() => {
    if (initialRecipe) {
      const copy = JSON.parse(JSON.stringify(initialRecipe));
      const cleanLines = (arr) =>
        (arr || []).map((l) => ({
          ...l,
          q: l.q === 0 || l.q === undefined ? '' : String(l.q),
        }));
      return {
        ...copy,
        merma: copy.merma ?? 0,
        sections: Array.isArray(copy.sections) ? copy.sections : [],
        lines: cleanLines(copy.lines),
        empLines: cleanLines(copy.empLines),
        sliceEmpLines: cleanLines(copy.sliceEmpLines),
      };
    }
    return {
      id: 'r' + uid(),
      name: '',
      cat: 'Postres',
      time: '',
      photo: '',
      mode: 'unit',
      units: 10,
      slices: 8,
      merma: 5,
      svc: prefs.defaultSvc ?? 40,
      gan: prefs.defaultGan ?? 60,
      sliceGan: prefs.defaultGan ?? 60,
      steps: '',
      sections: [],
      lines: [],
      empLines: [],
      sliceEmpLines: [],
    };
  });

  // Guarda texto editable del precio por kg/L/un para evitar el bug del 0 pegado
  const [priceInputs, setPriceInputs] = useState({});
  const [ingOpen, setIngOpen] = useState(true);
  const [catDropOpen, setCatDropOpen] = useState(false);
  const [empOpen, setEmpOpen] = useState(false);
  const [draggingLineIdx, setDraggingLineIdx] = useState(null);
  const [dragOverSecId, setDragOverSecId] = useState(null);
  const [confirmDeleteRecipe, setConfirmDeleteRecipe] = useState(false);
  const [confirmDeleteSec, setConfirmDeleteSec] = useState(null); // secObj
  const [confirmRemoveLine, setConfirmRemoveLine] = useState(null); // { field, idx, name }

  const [quickItem, setQuickItem] = useState(null);
  const [newItemForm, setNewItemForm] = useState({
    name: '',
    unit: 'g',
    pricePerUnit: '',
    stock: '',
  });

  // Convertir priceInputs a precio unitario numérico para calcRecipe
  const priceOverrides = {};
  Object.entries(priceInputs).forEach(([id, strVal]) => {
    const item = state.ings.find((x) => x.id === id);
    if (!item) return;
    const u = UNIT_INFO[item.unit] || UNIT_INFO.un;
    priceOverrides[id] = Math.max(0, +strVal || 0) / u.priceFactor;
  });

  const c = calcRecipe(draft, state.ings, priceOverrides, state.recipes);
  const isMold = draft.mode === 'mold';

  const getUnitPrice = (item) =>
    priceOverrides[item.id] !== undefined
      ? priceOverrides[item.id]
      : item.price || 0;

  const getDisplayPrice = (item) => {
    if (priceInputs[item.id] !== undefined) return priceInputs[item.id];
    const u = UNIT_INFO[item.unit] || UNIT_INFO.un;
    const val = +((item.price || 0) * u.priceFactor).toFixed(4);
    return val === 0 ? '' : String(val);
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImage(file, 640, 0.72);
      setDraft((prev) => ({ ...prev, photo: dataUrl }));
      showToast('Foto agregada');
    } catch {
      showToast('No se pudo cargar la foto');
    }
    e.target.value = '';
  };

  const handleDesiredPrice = (val, kind) => {
    const pDes = +val;
    if (!(pDes >= 0)) return;
    if (kind === 'slice') {
      if (c.sliceBase > 0) {
        const pct = ((pDes - c.sliceBase) / c.sliceBase) * 100;
        setDraft((prev) => ({ ...prev, sliceGan: +pct.toFixed(2) }));
      }
    } else {
      if (c.costUnit > 0) {
        const pct = ((pDes - c.costUnit) / c.costUnit) * 100;
        setDraft((prev) => ({ ...prev, gan: +pct.toFixed(2) }));
      }
    }
  };

  const handleSelectItem = (field, val, kind, secId = '') => {
    if (!val) return;
    if (val === '__new__') {
      setNewItemForm({
        name: '',
        unit: kind === 'pack' ? 'un' : 'g',
        pricePerUnit: '',
        stock: '',
      });
      setQuickItem({ target: field, kind, secId });
      return;
    }
    setDraft((prev) => ({
      ...prev,
      [field]: [
        ...(prev[field] || []),
        { i: val, q: kind === 'pack' ? '1' : '', ...(secId ? { sec: secId } : {}) },
      ],
    }));
  };

  const createQuickItem = (e) => {
    e.preventDefault();
    const name = newItemForm.name.trim();
    if (!name) return showToast('Escribe el nombre del ítem');

    const u = UNIT_INFO[newItemForm.unit] || UNIT_INFO.un;
    const price = Math.max(0, +newItemForm.pricePerUnit || 0) / u.priceFactor;
    const stock = Math.max(0, +newItemForm.stock || 0);
    const created = {
      id: 'i' + uid(),
      name,
      kind: quickItem.kind,
      unit: newItemForm.unit,
      price,
      stock,
      min: 0,
    };

    updateState((prev) => ({ ...prev, ings: [...prev.ings, created] }));
    setDraft((prev) => ({
      ...prev,
      [quickItem.target]: [
        ...(prev[quickItem.target] || []),
        {
          i: created.id,
          q: quickItem.kind === 'pack' ? '1' : '',
          ...(quickItem.secId ? { sec: quickItem.secId } : {}),
        },
      ],
    }));
    setQuickItem(null);
    showToast(`${name} agregado al inventario y a la receta`);
  };

  // Permite vaciar el campo libremente sin forzar un 0 pegado
  const updateLineQty = (field, idx, val) => {
    setDraft((prev) => ({
      ...prev,
      [field]: prev[field].map((l, k) => (k === idx ? { ...l, q: val } : l)),
    }));
  };

  const removeLine = (field, idx) => {
    setDraft((prev) => ({
      ...prev,
      [field]: prev[field].filter((_, k) => k !== idx),
    }));
  };

  // --- Secciones de ingredientes ---
  const sections = draft.sections || [];

  const handleAddSection = () => {
    setDraft((prev) => {
      const curSecs = prev.sections || [];
      if (curSecs.length === 0) {
        const baseId = 's' + uid();
        const secondId = 's' + uid();
        const nextLines = (prev.lines || []).map((l) => ({ ...l, sec: baseId }));
        return {
          ...prev,
          sections: [
            { id: baseId, name: 'Base' },
            { id: secondId, name: 'Toppings' },
          ],
          lines: nextLines,
        };
      }
      const nextId = 's' + uid();
      return {
        ...prev,
        sections: [...curSecs, { id: nextId, name: `Sección ${curSecs.length + 1}` }],
      };
    });
  };

  const handleRenameSection = (secId, newName) => {
    setDraft((prev) => ({
      ...prev,
      sections: (prev.sections || []).map((s) =>
        s.id === secId ? { ...s, name: newName } : s
      ),
    }));
  };

  const handleDeleteSection = (secId) => {
    setDraft((prev) => {
      const remaining = (prev.sections || []).filter((s) => s.id !== secId);
      const fallbackId = remaining[0]?.id || '';
      const nextLines = (prev.lines || []).map((l) => {
        if (l.sec === secId) {
          const copy = { ...l };
          if (fallbackId) copy.sec = fallbackId;
          else delete copy.sec;
          return copy;
        }
        return l;
      });
      return {
        ...prev,
        sections: remaining,
        lines: nextLines,
      };
    });
  };

  // --- Arrastre táctil y con mouse para mover ingredientes entre secciones u ordenarlos ---
  const moveLineTo = (fromIdx, toIdx, targetSecId) => {
    setDraft((prev) => {
      const list = [...(prev.lines || [])];
      if (fromIdx < 0 || fromIdx >= list.length) return prev;
      const item = { ...list[fromIdx] };
      if (targetSecId !== undefined) {
        if (targetSecId) item.sec = targetSecId;
        else delete item.sec;
      }
      list.splice(fromIdx, 1);
      const insertAt =
        toIdx === null || toIdx === undefined
          ? list.length
          : Math.max(0, Math.min(list.length, toIdx));
      list.splice(insertAt, 0, item);
      return { ...prev, lines: list };
    });
  };

  const handleLineGripDown = (e, lineIdx) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    setDraggingLineIdx(lineIdx);
  };

  const handleLineGripMove = (e) => {
    if (draggingLineIdx === null) return;
    e.preventDefault();
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el) return;

    const secEl = el.closest?.('[data-sec-id]');
    const hoveredSecId = secEl?.getAttribute?.('data-sec-id') ?? null;
    setDragOverSecId(hoveredSecId);

    const rowEl = el.closest?.('[data-line-idx]');
    if (rowEl) {
      const targetIdx = parseInt(rowEl.getAttribute('data-line-idx'), 10);
      const targetSec = rowEl.getAttribute('data-line-sec') || '';
      if (!Number.isNaN(targetIdx) && targetIdx !== draggingLineIdx) {
        moveLineTo(draggingLineIdx, targetIdx, targetSec);
        setDraggingLineIdx(targetIdx);
      }
      return;
    }

    if (hoveredSecId !== null) {
      const curLine = draft.lines?.[draggingLineIdx];
      const curSec = curLine?.sec || sections[0]?.id || '';
      if (curLine && curSec !== hoveredSecId) {
        moveLineTo(draggingLineIdx, draft.lines.length - 1, hoveredSecId);
        setDraggingLineIdx(draft.lines.length - 1);
      }
    }
  };

  const handleLineGripEnd = (e) => {
    if (draggingLineIdx === null) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    setDraggingLineIdx(null);
    setDragOverSecId(null);
  };

  const handleSave = () => {
    const name = (draft.name || '').trim();
    if (!name) return showToast('Escribe el nombre de la receta');

    const cleanSections = (draft.sections || []).map((s, idx) => ({
      id: s.id,
      name: (s.name || '').trim() || `Sección ${idx + 1}`,
    }));
    const validSecIds = new Set(cleanSections.map((s) => s.id));
    const firstSecId = cleanSections[0]?.id || '';

    const toNumLines = (arr, keepSec = false) =>
      (arr || [])
        .filter((l) => l.i)
        .map((l) => {
          const base = { i: l.i, q: Math.max(0, +l.q || 0) };
          if (keepSec && cleanSections.length > 0) {
            base.sec = validSecIds.has(l.sec) ? l.sec : firstSecId;
          }
          return base;
        });

    const clean = {
      ...draft,
      name,
      units: Math.max(0.1, +draft.units || 1),
      slices: Math.max(1, Math.round(+draft.slices || 8)),
      merma: Math.max(0, +draft.merma || 0),
      svc: Math.max(0, +draft.svc || 0),
      gan: Math.max(0, +draft.gan || 0),
      sections: cleanSections,
      lines: toNumLines(draft.lines, true),
      empLines: toNumLines(draft.empLines, false),
      sliceEmpLines: toNumLines(draft.sliceEmpLines, false),
    };

    updateState((prev) => {
      const nextIngs = prev.ings.map((i) =>
        priceOverrides[i.id] !== undefined
          ? { ...i, price: priceOverrides[i.id] }
          : i
      );
      const exists = prev.recipes.some((r) => r.id === clean.id);
      const nextRecipes = exists
        ? prev.recipes.map((r) => (r.id === clean.id ? clean : r))
        : [...prev.recipes, clean];
      return { ...prev, ings: nextIngs, recipes: nextRecipes };
    });

    showToast(isNew ? 'Receta creada' : 'Cambios guardados');
    onSaved?.(clean.id);
  };

  const handleDuplicate = () => {
    const copy = {
      ...JSON.parse(JSON.stringify(draft)),
      id: 'r' + uid(),
      name: `${draft.name || 'Receta'} (copia)`,
      pt: 0,
      exp: '',
      merma: Math.max(0, +draft.merma || 0),
      lines: (draft.lines || []).map((l) => ({
        i: l.i,
        q: Math.max(0, +l.q || 0),
        ...(l.sec ? { sec: l.sec } : {}),
      })),
      empLines: (draft.empLines || []).map((l) => ({
        i: l.i,
        q: Math.max(0, +l.q || 0),
      })),
      sliceEmpLines: (draft.sliceEmpLines || []).map((l) => ({
        i: l.i,
        q: Math.max(0, +l.q || 0),
      })),
    };
    updateState((prev) => ({ ...prev, recipes: [...prev.recipes, copy] }));
    showToast('Receta duplicada');
    onSaved?.(copy.id);
  };

  const handleDelete = () => {
    setConfirmDeleteRecipe(true);
  };

  const executeDeleteRecipe = () => {
    const subToken = toSubRecipeId(draft.id);
    updateState((prev) => ({
      ...prev,
      recipes: prev.recipes
        .filter((r) => r.id !== draft.id)
        .map((r) => ({
          ...r,
          lines: (r.lines || []).filter((l) => l.i !== subToken),
        })),
    }));
    setConfirmDeleteRecipe(false);
    showToast('Receta eliminada');
    onDeleted?.();
  };

  const usedIngIds = new Set((draft.lines || []).map((l) => l.i));
  const usedEmpIds = new Set((draft.empLines || []).map((l) => l.i));
  const usedSliceIds = new Set((draft.sliceEmpLines || []).map((l) => l.i));

  // Obtiene ingredientes y sub-recetas disponibles para una sección específica
  // (permite repetir el mismo ingrediente en secciones distintas, ej. Azúcar en Base y en Toppings)
  const getAvailIngs = (secId = null) => {
    const firstSecId = sections[0]?.id;
    const blockedIds = secId
      ? new Set(
          (draft.lines || [])
            .filter((l) => {
              const assigned =
                l.sec && sections.some((s) => s.id === l.sec) ? l.sec : firstSecId;
              return assigned === secId;
            })
            .map((l) => l.i)
        )
      : usedIngIds;

    const subList = (state.recipes || [])
      .filter((r) => {
        if (r.id === draft.id) return false;
        const token = toSubRecipeId(r.id);
        if (blockedIds.has(token)) return false;
        if ((r.lines || []).some((l) => l.i === toSubRecipeId(draft.id))) return false;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((r) => ({
        id: toSubRecipeId(r.id),
        name: `✦ Sub-receta: ${r.name}`,
        unit: r.mode === 'mold' ? 'molde' : 'un',
        isSub: true,
      }));

    return [
      ...subList,
      ...state.ings
        .filter((i) => i.kind !== 'pack' && !blockedIds.has(i.id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    ];
  };

  const availIngs = getAvailIngs(null);
  const availPacks = state.ings
    .filter((i) => i.kind === 'pack' && !usedEmpIds.has(i.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const availSlicePacks = state.ings
    .filter((i) => i.kind === 'pack' && !usedSliceIds.has(i.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  const renderSingleLine = (field, l, idx, draggable = false, secId = '') => {
    const isSub = isSubRecipeId(l.i);
    const subRec = isSub
      ? (state.recipes || []).find((r) => r.id === fromSubRecipeId(l.i))
      : null;
    const item = !isSub ? state.ings.find((x) => x.id === l.i) : null;
    if (!isSub && !item) return null;
    if (isSub && !subRec) return null;

    const subCalc = isSub
      ? calcRecipe(subRec, state.ings, priceOverrides, state.recipes)
      : null;
    const u = !isSub ? UNIT_INFO[item.unit] || UNIT_INFO.un : null;
    const unitLabel = isSub ? (subRec.mode === 'mold' ? 'molde' : 'un') : item.unit;
    const unitPrice = isSub ? subCalc.costUnit || 0 : getUnitPrice(item);
    const subtotal = unitPrice * (+l.q || 0);
    const displayName = isSub ? subRec.name : item.name;
    const rowKey = isSub ? `sub-${subRec.id}-${idx}` : `${item.id}-${idx}`;
    const isDragging = draggable && draggingLineIdx === idx;

    return (
      <div
        key={rowKey}
        className="editor-line"
        data-line-idx={draggable ? idx : undefined}
        data-line-sec={draggable ? secId : undefined}
        style={
          isDragging
            ? {
                background: 'var(--field)',
                borderRadius: 10,
                padding: '8px 6px',
                boxShadow: '0 6px 16px rgba(24, 54, 28, 0.14)',
                opacity: 0.92,
              }
            : undefined
        }
      >
        <div
          className="el-nm"
          style={{
            fontWeight: 600,
            color: 'var(--ink)',
            fontSize: 13.5,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            flexWrap: 'wrap',
          }}
        >
          {draggable && (
            <span
              onPointerDown={(e) => handleLineGripDown(e, idx)}
              onPointerMove={handleLineGripMove}
              onPointerUp={handleLineGripEnd}
              onPointerCancel={handleLineGripEnd}
              style={{
                touchAction: 'none',
                cursor: isDragging ? 'grabbing' : 'grab',
                color: isDragging ? 'var(--ink)' : 'var(--mut)',
                display: 'inline-grid',
                placeItems: 'center',
                padding: '4px 2px',
                flex: 'none',
              }}
              title="Arrastrar ingrediente"
              aria-label="Arrastrar ingrediente"
            >
              <GripVertical size={16} />
            </span>
          )}
          <span style={{ minWidth: 0 }}>{displayName}</span>
          {isSub && (
            <span className="tag lime" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <Layers size={10} /> Receta base
            </span>
          )}
        </div>
        <div className="input-unit el-qty">
          <input
            type="number"
            step="any"
            min="0"
            placeholder="0"
            value={l.q}
            onChange={(e) => updateLineQty(field, idx, e.target.value)}
            aria-label="Cantidad"
          />
          <span className="u-suf">{unitLabel}</span>
        </div>
        {isSub ? (
          <div
            className="el-prc"
            style={{
              fontSize: 12,
              color: 'var(--mut)',
              background: 'var(--field)',
              borderRadius: 9,
              padding: '7px 10px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
            title="Costo automático calculado desde la receta base"
          >
            {money(unitPrice)} /{unitLabel}
          </div>
        ) : (
          <div className="input-unit has-prefix el-prc">
            <span className="u-pre">S/</span>
            <input
              type="number"
              step="any"
              min="0"
              placeholder="0"
              value={getDisplayPrice(item)}
              onChange={(e) =>
                setPriceInputs((prev) => ({
                  ...prev,
                  [item.id]: e.target.value,
                }))
              }
              aria-label={`Precio por ${u.priceUnit}`}
            />
            <span className="u-suf">/{u.priceUnit}</span>
          </div>
        )}
        <div
          className="el-act"
          style={{ display: 'flex', alignItems: 'center', gap: 5 }}
        >
          <span
            className="el-sub"
            style={{
              fontWeight: 600,
              fontSize: 13,
              color: 'var(--ink)',
              whiteSpace: 'nowrap',
            }}
          >
            {money(subtotal)}
          </span>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 28, height: 28 }}
            onClick={() => setConfirmRemoveLine({ field, idx, name: displayName })}
            aria-label="Quitar"
          >
            <X size={13} />
          </button>
        </div>
      </div>
    );
  };

  const renderLines = (field, list, draggable = false) =>
    list.length === 0 ? (
      <p className="page-sub" style={{ margin: '6px 0' }}>
        Sin ítems agregados aún.
      </p>
    ) : (
      list.map((l, idx) => renderSingleLine(field, l, idx, draggable, l.sec || ''))
    );

  const qUnitInfo = UNIT_INFO[newItemForm.unit] || UNIT_INFO.un;
  const allCats = [
    ...new Set([
      ...DEFAULT_CATS,
      ...(state.recipes || []).map((r) => (r.cat || '').trim()).filter(Boolean),
    ]),
  ].sort((a, b) => a.localeCompare(b));
  const catQuery = (draft.cat || '').trim().toLowerCase();
  const filteredCats = catQuery
    ? allCats.filter((cat) => cat.toLowerCase().includes(catQuery))
    : allCats;

  return (
    <div>
      {/* Barra superior única */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          marginBottom: 10,
        }}
      >
        <button type="button" className="btn ghost sm" onClick={onClose}>
          <ChevronLeft size={16} /> Volver
        </button>
        <div style={{ display: 'flex', gap: 6 }}>
          {!isNew && (
            <button
              type="button"
              className="btn ghost sm"
              onClick={() => onPrepare?.(draft.id)}
            >
              <ChefHat size={15} /> Preparar
            </button>
          )}
          <button type="button" className="btn sm" onClick={handleSave}>
            <Check size={15} /> Guardar
          </button>
        </div>
      </div>

      {/* Tarjeta principal COMPACTA con foto */}
      <div className="card compact-card">
        <div
          style={{
            display: 'flex',
            gap: 10,
            alignItems: 'flex-end',
            marginBottom: 8,
          }}
        >
          <button
            type="button"
            className="photo-pick"
            onClick={() => photoRef.current?.click()}
            title="Subir foto de la receta"
          >
            {draft.photo ? (
              <img src={draft.photo} alt="" />
            ) : (
              <Camera size={20} />
            )}
          </button>
          <input
            ref={photoRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handlePhotoUpload}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <label className="field-label" style={{ marginBottom: 0 }}>
              Nombre de la receta
              <input
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="Ej. Cookies Red Velvet"
                style={{ fontWeight: 600 }}
              />
            </label>
          </div>
          {draft.photo && (
            <button
              type="button"
              className="icon-btn"
              style={{ width: 32, height: 32 }}
              onClick={() => setDraft({ ...draft, photo: '' })}
              title="Quitar foto"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="grid-2">
          <div className="field-label" style={{ position: 'relative' }}>
            Categoría
            <div style={{ position: 'relative', marginTop: 3 }}>
              <input
                type="text"
                value={draft.cat || ''}
                onFocus={() => setCatDropOpen(true)}
                onBlur={() => setTimeout(() => setCatDropOpen(false), 160)}
                onChange={(e) => {
                  setDraft({ ...draft, cat: e.target.value });
                  setCatDropOpen(true);
                }}
                placeholder="Postres"
                style={{ paddingRight: 30 }}
                autoComplete="off"
              />
              {draft.cat ? (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setDraft({ ...draft, cat: '' });
                    setCatDropOpen(true);
                  }}
                  style={{
                    position: 'absolute',
                    right: 6,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    border: 0,
                    background: 'transparent',
                    color: 'var(--mut)',
                    display: 'grid',
                    placeItems: 'center',
                    cursor: 'pointer',
                    padding: 3,
                  }}
                  aria-label="Limpiar categoría"
                >
                  <X size={14} />
                </button>
              ) : (
                <ChevronDown
                  size={15}
                  style={{
                    position: 'absolute',
                    right: 9,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--mut)',
                    pointerEvents: 'none',
                  }}
                />
              )}
            </div>

            {catDropOpen && (
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: 'calc(100% + 4px)',
                  background: 'var(--card)',
                  border: '1px solid var(--line)',
                  borderRadius: 'var(--radius-md)',
                  boxShadow: 'var(--shadow-float)',
                  maxHeight: 190,
                  overflowY: 'auto',
                  zIndex: 30,
                }}
              >
                {filteredCats.length === 0 ? (
                  <div style={{ padding: '9px 11px', fontSize: 12.5, color: 'var(--mut)' }}>
                    Nueva categoría: <strong>{draft.cat}</strong>
                  </div>
                ) : (
                  filteredCats.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setDraft({ ...draft, cat });
                        setCatDropOpen(false);
                      }}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '9px 11px',
                        border: 0,
                        borderBottom: '1px solid var(--line)',
                        background:
                          (draft.cat || '').trim().toLowerCase() === cat.toLowerCase()
                            ? 'var(--field)'
                            : 'transparent',
                        color: 'var(--ink)',
                        font: 'inherit',
                        fontSize: 13.5,
                        cursor: 'pointer',
                      }}
                    >
                      {cat}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
          <label className="field-label">
            Tiempo
            <input
              value={draft.time || ''}
              onChange={(e) => setDraft({ ...draft, time: e.target.value })}
              placeholder="Ej. 45 min"
            />
          </label>
        </div>

        <div className="seg-pill">
          <button
            type="button"
            className={!isMold ? 'on' : ''}
            onClick={() => setDraft({ ...draft, mode: 'unit' })}
          >
            Unidad
          </button>
          <button
            type="button"
            className={isMold ? 'on' : ''}
            onClick={() =>
              setDraft({ ...draft, mode: 'mold', slices: draft.slices || 8 })
            }
          >
            Porcionado
          </button>
        </div>

        {!isMold ? (
          <>
            <div className="grid-2">
              <label className="field-label">
                Unidades
                <input
                  type="number"
                  step="any"
                  min="0.1"
                  value={draft.units}
                  onChange={(e) =>
                    setDraft({ ...draft, units: e.target.value })
                  }
                />
              </label>
              <label className="field-label">
                Merma ing. %
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={draft.merma}
                  onChange={(e) =>
                    setDraft({ ...draft, merma: e.target.value })
                  }
                />
              </label>
              <label className="field-label">
                Servicios %
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={draft.svc}
                  onChange={(e) => setDraft({ ...draft, svc: e.target.value })}
                />
              </label>
              <label className="field-label">
                Ganancia %
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={draft.gan}
                  onChange={(e) => setDraft({ ...draft, gan: e.target.value })}
                />
              </label>
            </div>
            <label className="field-label" style={{ marginBottom: 0 }}>
              Precio unidad (S/) — edita para ajustar ganancia
              <input
                type="number"
                step="any"
                min="0"
                key={`pu-${c.priceUnit.toFixed(2)}`}
                defaultValue={+c.priceUnit.toFixed(2)}
                onBlur={(e) => handleDesiredPrice(e.target.value, 'main')}
              />
            </label>
          </>
        ) : (
          <>
            <div className="grid-2">
              <label className="field-label">
                Moldes
                <input
                  type="number"
                  step="any"
                  min="0.1"
                  value={draft.units}
                  onChange={(e) =>
                    setDraft({ ...draft, units: e.target.value })
                  }
                />
              </label>
              <label className="field-label">
                Porciones / Tajadas
                <input
                  type="number"
                  step="1"
                  min="1"
                  placeholder="8"
                  value={draft.slices ?? ''}
                  onChange={(e) =>
                    setDraft({ ...draft, slices: e.target.value })
                  }
                />
              </label>
              <label className="field-label">
                Merma ing. %
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={draft.merma}
                  onChange={(e) =>
                    setDraft({ ...draft, merma: e.target.value })
                  }
                />
              </label>
              <label className="field-label">
                Servicios %
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={draft.svc}
                  onChange={(e) => setDraft({ ...draft, svc: e.target.value })}
                />
              </label>
              <label className="field-label">
                Ganancia molde %
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={draft.gan}
                  onChange={(e) => setDraft({ ...draft, gan: e.target.value })}
                />
              </label>
              <label className="field-label">
                Precio molde (S/)
                <input
                  type="number"
                  step="any"
                  min="0"
                  key={`pm-${c.priceUnit.toFixed(2)}`}
                  defaultValue={+c.priceUnit.toFixed(2)}
                  onBlur={(e) => handleDesiredPrice(e.target.value, 'main')}
                />
              </label>
              <label className="field-label" style={{ marginBottom: 0 }}>
                Ganancia tajada %
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={draft.sliceGan ?? draft.gan}
                  onChange={(e) =>
                    setDraft({ ...draft, sliceGan: e.target.value })
                  }
                />
              </label>
              <label className="field-label" style={{ marginBottom: 0 }}>
                Precio tajada (S/)
                <input
                  type="number"
                  step="any"
                  min="0"
                  key={`ps-${c.slicePrice.toFixed(2)}`}
                  defaultValue={+c.slicePrice.toFixed(2)}
                  onBlur={(e) => handleDesiredPrice(e.target.value, 'slice')}
                />
              </label>
            </div>
          </>
        )}
      </div>

      {/* Ingredientes */}
      <div className="card compact-card">
        <button
          type="button"
          className="acc-head"
          onClick={() => setIngOpen(!ingOpen)}
        >
          <strong>Ingredientes ({draft.lines.length})</strong>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ color: 'var(--mut)', fontWeight: 600 }}>
              {money(c.ingCost)}
            </span>
            {ingOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </div>
        </button>

        {ingOpen && (
          <div style={{ marginTop: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <span style={{ fontSize: 11.5, color: 'var(--mut)' }}>
                {sections.length > 0
                  ? 'Arrastra ⋮⋮ para mover ingredientes entre secciones.'
                  : 'Organiza en secciones (ej. Base, Toppings) si lo necesitas.'}
              </span>
              <button
                type="button"
                className="btn ghost sm"
                style={{ minHeight: 30, padding: '0 10px', fontSize: 12, whiteSpace: 'nowrap' }}
                onClick={handleAddSection}
              >
                <Plus size={14} /> Sección
              </button>
            </div>

            {sections.length === 0 ? (
              <>
                {renderLines('lines', draft.lines, true)}
                <SearchableItemPicker
                  items={availIngs}
                  placeholder="+ Buscar y agregar ingrediente..."
                  createLabel="✦ Crear ingrediente nuevo..."
                  onSelect={(id) => handleSelectItem('lines', id, 'ing')}
                  onCreateNew={() => handleSelectItem('lines', '__new__', 'ing')}
                />
              </>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {sections.map((sec, sIdx) => {
                  const firstSecId = sections[0]?.id;
                  const secEntries = (draft.lines || [])
                    .map((l, globalIdx) => ({ l, globalIdx }))
                    .filter(({ l }) => {
                      const assigned = l.sec && sections.some((s) => s.id === l.sec) ? l.sec : firstSecId;
                      return assigned === sec.id;
                    });
                  const isDropTarget = dragOverSecId === sec.id && draggingLineIdx !== null;

                  return (
                    <div
                      key={sec.id}
                      data-sec-id={sec.id}
                      style={{
                        border: isDropTarget ? '1.5px dashed var(--acc)' : '1px solid var(--line)',
                        borderRadius: 12,
                        padding: '9px 10px',
                        background: isDropTarget ? 'var(--field)' : 'var(--bg)',
                        transition: 'border-color 0.12s, background 0.12s',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                        <input
                          type="text"
                          value={sec.name}
                          onChange={(e) => handleRenameSection(sec.id, e.target.value)}
                          placeholder={`Sección ${sIdx + 1}`}
                          style={{
                            fontWeight: 600,
                            fontSize: 13.5,
                            minHeight: 34,
                            height: 34,
                            background: 'var(--card)',
                          }}
                        />
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 30, height: 30 }}
                          onClick={() => setConfirmDeleteSec(sec)}
                          title="Eliminar sección (sus ingredientes se conservan)"
                          aria-label="Eliminar sección"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      {secEntries.length === 0 ? (
                        <p className="page-sub" style={{ margin: '6px 2px', fontSize: 12 }}>
                          Arrastra ingredientes aquí o agrégalos abajo.
                        </p>
                      ) : (
                        secEntries.map(({ l, globalIdx }) =>
                          renderSingleLine('lines', l, globalIdx, true, sec.id)
                        )
                      )}

                      <SearchableItemPicker
                        items={getAvailIngs(sec.id)}
                        placeholder={`+ Agregar a ${sec.name || 'esta sección'}...`}
                        createLabel="✦ Crear ingrediente nuevo..."
                        onSelect={(id) => handleSelectItem('lines', id, 'ing', sec.id)}
                        onCreateNew={() => handleSelectItem('lines', '__new__', 'ing', sec.id)}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Empaquetado */}
      <div className="card compact-card">
        <button
          type="button"
          className="acc-head"
          onClick={() => setEmpOpen(!empOpen)}
        >
          <strong>Empaquetado del lote ({draft.empLines.length})</strong>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ color: 'var(--mut)', fontWeight: 600 }}>
              {money(c.empCost)}
            </span>
            {empOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </div>
        </button>

        {empOpen && (
          <div style={{ marginTop: 8 }}>
            <p className="page-sub" style={{ margin: '0 0 6px', fontSize: 12 }}>
              Cantidad total para todo el lote (se descuenta tal cual al
              producir).
            </p>
            {renderLines('empLines', draft.empLines)}
            <SearchableItemPicker
              items={availPacks}
              placeholder="+ Buscar y agregar empaque..."
              createLabel="✦ Crear empaque nuevo..."
              onSelect={(id) => handleSelectItem('empLines', id, 'pack')}
              onCreateNew={() => handleSelectItem('empLines', '__new__', 'pack')}
            />

            {isMold && (
              <div
                style={{
                  marginTop: 12,
                  paddingTop: 10,
                  borderTop: '1px solid var(--line)',
                }}
              >
                <strong style={{ fontSize: 13 }}>
                  Empaquetado por tajada (opcional)
                </strong>
                {renderLines('sliceEmpLines', draft.sliceEmpLines || [])}
                <SearchableItemPicker
                  items={availSlicePacks}
                  placeholder="+ Buscar empaque por tajada..."
                  createLabel="✦ Crear empaque nuevo..."
                  onSelect={(id) => handleSelectItem('sliceEmpLines', id, 'pack')}
                  onCreateNew={() => handleSelectItem('sliceEmpLines', '__new__', 'pack')}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Instrucciones */}
      <div className="card compact-card">
        <label className="field-label" style={{ marginBottom: 0 }}>
          Instrucciones de preparación (opcional)
          <textarea
            rows={3}
            value={draft.steps || ''}
            onChange={(e) => setDraft({ ...draft, steps: e.target.value })}
            placeholder="Pasos de preparación, temperatura de horno..."
          />
        </label>
      </div>

      {/* Resumen detallado en tiempo real */}
      <div className="card compact-card">
        <div className="sum-section">Costo de preparación</div>
        <div className="sum-row">
          <span>Total ingredientes</span>
          <span>{money(c.ingCost)}</span>
        </div>
        {c.mermaPct > 0 && (
          <div className="sum-row">
            <span>Merma ingredientes ({c.mermaPct}%)</span>
            <span>{money(c.mermaCost)}</span>
          </div>
        )}
        <div className="sum-row">
          <span>Empaquetado del lote</span>
          <span>{money(c.empCost)}</span>
        </div>
        <div className="sum-row">
          <span>Servicios ({draft.svc || 0}%)</span>
          <span>{money(c.svcCost)}</span>
        </div>
        <div className="sum-row">
          <strong>Costo total del lote</strong>
          <strong>{money(c.totalBatch)}</strong>
        </div>

        <div className="sum-section">
          {isMold ? `Molde completo (${c.units})` : 'Precio por unidad'}
        </div>
        <div className="sum-row sum-box">
          <span>Costo por {isMold ? 'molde' : 'unidad'}</span>
          <span>{money(c.costUnit)}</span>
        </div>
        <div className="sum-row">
          <span>Ganancia ({draft.gan || 0}%)</span>
          <span>{money(c.gainUnit)}</span>
        </div>
        <div className="sum-row sum-hl">
          <span>Precio final / {isMold ? 'molde' : 'unidad'}</span>
          <span>{money(c.priceUnit)}</span>
        </div>

        {isMold && (
          <>
            <div className="sum-section">
              Por tajada ({c.totalSlices} tajadas)
            </div>
            <div className="sum-row sum-box">
              <span>Costo por tajada</span>
              <span>{money(c.sliceBase)}</span>
            </div>
            <div className="sum-row">
              <span>Ganancia tajada ({c.sliceGanPct}%)</span>
              <span>{money(c.sliceGain)}</span>
            </div>
            <div className="sum-row sum-hl">
              <span>Precio final / tajada</span>
              <span>{money(c.slicePrice)}</span>
            </div>
          </>
        )}
      </div>

      {!isNew && (
        <div
          style={{ display: 'flex', gap: 10, marginTop: 10, marginBottom: 14 }}
        >
          <button
            type="button"
            className="btn ghost sm"
            style={{ flex: 1 }}
            onClick={handleDuplicate}
          >
            <Copy size={15} /> Duplicar
          </button>
          <button
            type="button"
            className="btn danger sm"
            style={{ flex: 1 }}
            onClick={handleDelete}
          >
            <Trash2 size={15} /> Eliminar
          </button>
        </div>
      )}

      {/* Barra flotante compacta */}
      <div
        className="sticky-bar"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div>
          <div style={{ fontSize: 11, color: 'var(--mut)' }}>
            {isMold ? 'Molde / Tajada' : 'Precio sugerido / un.'}
          </div>
          <strong style={{ fontSize: 16 }}>
            {money(c.priceUnit)}
            {isMold ? ` · ${money(c.slicePrice)}` : ''}
          </strong>
        </div>
        <button type="button" className="btn sm" onClick={handleSave}>
          <Check size={15} /> Guardar cambios
        </button>
      </div>

      {/* Mini-modal para crear insumo/empaque nuevo */}
      {quickItem && (
        <div className="modal-backdrop" onClick={() => setQuickItem(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>
                {quickItem.kind === 'pack'
                  ? 'Nuevo empaque'
                  : 'Nuevo ingrediente'}
              </h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setQuickItem(null)}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={createQuickItem}>
              <label className="field-label">
                Nombre
                <input
                  value={newItemForm.name}
                  onChange={(e) =>
                    setNewItemForm({ ...newItemForm, name: e.target.value })
                  }
                  placeholder={
                    quickItem.kind === 'pack'
                      ? 'Ej. Bolsa celofán 5x6'
                      : 'Ej. Pistachos'
                  }
                  required
                />
              </label>
              <div className="grid-2">
                <label className="field-label">
                  Unidad
                  <select
                    value={newItemForm.unit}
                    onChange={(e) =>
                      setNewItemForm({ ...newItemForm, unit: e.target.value })
                    }
                  >
                    <option value="g">Gramos (g)</option>
                    <option value="ml">Mililitros (ml)</option>
                    <option value="un">Unidades (un)</option>
                    <option value="cm">Centímetros (cm)</option>
                  </select>
                </label>
                <label className="field-label">
                  Precio por {qUnitInfo.priceUnit} (S/)
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="0.00"
                    value={newItemForm.pricePerUnit}
                    onChange={(e) =>
                      setNewItemForm({
                        ...newItemForm,
                        pricePerUnit: e.target.value,
                      })
                    }
                  />
                </label>
              </div>
              <label className="field-label">
                Stock inicial ({qUnitInfo.label})
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="0"
                  value={newItemForm.stock}
                  onChange={(e) =>
                    setNewItemForm({ ...newItemForm, stock: e.target.value })
                  }
                />
              </label>
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  justifyContent: 'flex-end',
                  marginTop: 14,
                }}
              >
                <button
                  type="button"
                  className="btn ghost sm"
                  onClick={() => setQuickItem(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn sm">
                  <Check size={15} /> Crear y agregar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmación segura antes de eliminar receta */}
      {confirmDeleteRecipe && (
        <div className="modal-backdrop" onClick={() => setConfirmDeleteRecipe(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--bad)' }}>
                <AlertTriangle size={18} /> Eliminar receta
              </h3>
              <button type="button" className="icon-btn" onClick={() => setConfirmDeleteRecipe(false)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: 13.5, marginTop: 0, color: 'var(--ink-soft)' }}>
              ¿Seguro que deseas eliminar <strong>{draft.name || 'esta receta'}</strong> permanentemente? Esta acción no se puede deshacer.
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
              <button type="button" className="btn ghost sm" onClick={() => setConfirmDeleteRecipe(false)}>
                Cancelar
              </button>
              <button type="button" className="btn danger sm" onClick={executeDeleteRecipe}>
                <Trash2 size={14} /> Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmación segura antes de eliminar sección */}
      {confirmDeleteSec && (
        <div className="modal-backdrop" onClick={() => setConfirmDeleteSec(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--bad)' }}>
                <AlertTriangle size={18} /> Eliminar sección
              </h3>
              <button type="button" className="icon-btn" onClick={() => setConfirmDeleteSec(null)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: 13.5, marginTop: 0, color: 'var(--ink-soft)' }}>
              ¿Seguro que deseas eliminar la sección <strong>{confirmDeleteSec.name || 'sin nombre'}</strong>? Sus ingredientes no se perderán (pasarán a la sección principal), pero esta acción no se puede deshacer.
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
              <button type="button" className="btn ghost sm" onClick={() => setConfirmDeleteSec(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn danger sm"
                onClick={() => {
                  handleDeleteSection(confirmDeleteSec.id);
                  setConfirmDeleteSec(null);
                }}
              >
                <Trash2 size={14} /> Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmación segura antes de quitar un ingrediente/empaque de la receta */}
      {confirmRemoveLine && (
        <div className="modal-backdrop" onClick={() => setConfirmRemoveLine(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--bad)' }}>
                <AlertTriangle size={18} /> Quitar de la receta
              </h3>
              <button type="button" className="icon-btn" onClick={() => setConfirmRemoveLine(null)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: 13.5, marginTop: 0, color: 'var(--ink-soft)' }}>
              ¿Seguro que deseas quitar <strong>{confirmRemoveLine.name}</strong> de esta receta?
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
              <button type="button" className="btn ghost sm" onClick={() => setConfirmRemoveLine(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn danger sm"
                onClick={() => {
                  removeLine(confirmRemoveLine.field, confirmRemoveLine.idx);
                  setConfirmRemoveLine(null);
                }}
              >
                <Trash2 size={14} /> Sí, quitar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}