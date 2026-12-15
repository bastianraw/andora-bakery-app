import { useEffect, useRef, useState } from 'react';
import { Search, ChevronDown, X } from 'lucide-react';

/**
 * Selector reutilizable con buscador integrado para listas largas.
 *
 * Props:
 * - options: Array<{ value: string, label: string, sub?: string, group?: string }>
 * - value: string (valor seleccionado actual; si mode='action', se limpia tras elegir)
 * - onChange: (value: string) => void
 * - placeholder: string
 * - emptyText: string
 * - mode: 'select' | 'action' (default 'select')
 * - extraAction: { label: string, onClick: () => void } (opcional, ej. "+ Crear nuevo")
 * - style: object (opcional para el contenedor)
 */
export default function SearchSelect({
  options = [],
  value = '',
  onChange,
  placeholder = 'Buscar...',
  emptyText = 'Sin resultados',
  mode = 'select',
  extraAction = null,
  style = {},
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef(null);
  const inputRef = useRef(null);

  const selectedOpt = mode === 'select' ? options.find((o) => o.value === value) : null;

  useEffect(() => {
    const handleOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? options.filter(
        (o) =>
          o.label.toLowerCase().includes(q) ||
          (o.sub && o.sub.toLowerCase().includes(q)) ||
          (o.group && o.group.toLowerCase().includes(q))
      )
    : options;

  const handlePick = (val) => {
    onChange?.(val);
    setQuery('');
    setOpen(false);
  };

  const displayValue = open ? query : selectedOpt ? selectedOpt.label : '';

  return (
    <div ref={wrapRef} style={{ position: 'relative', ...style }}>
      <div style={{ position: 'relative' }}>
        <input
          ref={inputRef}
          type="text"
          value={displayValue}
          placeholder={selectedOpt ? selectedOpt.label : placeholder}
          onFocus={() => {
            setOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          style={{ paddingRight: 36 }}
        />
        {open && query ? (
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              setQuery('');
              inputRef.current?.focus();
            }}
            style={{
              position: 'absolute',
              right: 8,
              top: '50%',
              transform: 'translateY(-50%)',
              border: 0,
              background: 'transparent',
              color: 'var(--mut)',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
              padding: 4,
            }}
            aria-label="Limpiar búsqueda"
          >
            <X size={15} />
          </button>
        ) : (
          <span
            style={{
              position: 'absolute',
              right: 11,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--mut)',
              pointerEvents: 'none',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            {open || mode === 'action' ? <Search size={16} /> : <ChevronDown size={16} />}
          </span>
        )}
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
            maxHeight: 240,
            overflowY: 'auto',
            zIndex: 35,
          }}
        >
          {extraAction && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setOpen(false);
                setQuery('');
                extraAction.onClick?.();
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
              {extraAction.label}
            </button>
          )}

          {filtered.length === 0 ? (
            <div style={{ padding: '10px 12px', fontSize: 13, color: 'var(--mut)' }}>
              {emptyText}
            </div>
          ) : (
            filtered.map((opt) => {
              const isSelected = mode === 'select' && opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handlePick(opt.value);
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
                    background: isSelected ? 'var(--field)' : 'transparent',
                    color: 'var(--ink)',
                    font: 'inherit',
                    fontSize: 13.5,
                    fontWeight: isSelected ? 600 : 400,
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ minWidth: 0 }}>{opt.label}</span>
                  {opt.sub && (
                    <span
                      style={{
                        fontSize: 11.5,
                        color: 'var(--mut)',
                        flex: 'none',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {opt.sub}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
