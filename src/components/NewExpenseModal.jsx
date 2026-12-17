import { useEffect, useState } from 'react';
import { X, Check, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PAY_METHODS, calcCajaImpact, money, today, uid } from '../lib/helpers';

export default function NewExpenseModal({ open, defaultDate, onClose, onSaved }) {
  const { state, updateState, showToast } = useApp();
  const [cajaWarn, setCajaWarn] = useState(null);

  const [form, setForm] = useState({
    concept: '',
    amount: '',
    date: defaultDate || today(),
    cost: 'variable',
    payMethod: 'Yape',
    source: 'gen',
  });

  useEffect(() => {
    if (open) {
      setCajaWarn(null);
      setForm({
        concept: '',
        amount: '',
        date: defaultDate || today(),
        cost: 'variable',
        payMethod: 'Yape',
        source: 'gen',
      });
    }
  }, [open, defaultDate]);

  if (!open) return null;

  const commitExpense = (amount, impact) => {
    const concept = form.concept.trim() || 'Gasto';
    const dateVal = form.date || today();
    const entry = {
      id: uid(),
      date: dateVal,
      ts: Date.now(),
      type: 'out',
      cost: form.cost,
      concept,
      amount: +amount.toFixed(2),
      payMethod: form.payMethod,
      fromCaja: impact?.fromCaja || 0,
    };

    updateState((prev) => ({
      ...prev,
      fin: [...(prev.fin || []), entry],
      caja:
        impact?.fromCaja > 0
          ? { ...(prev.caja || { asignado: 0, disponible: 0 }), disponible: impact.newCaja }
          : prev.caja,
    }));

    setCajaWarn(null);
    showToast('Gasto registrado');
    onSaved?.(dateVal);
    onClose?.();
  };

  const handleSave = (e) => {
    e.preventDefault();
    const amount = +form.amount;
    if (!(amount > 0)) return showToast('Escribe un monto válido');

    const impact = calcCajaImpact(amount, form.source, state);
    if (impact.needsWarning) {
      setCajaWarn({ amount, impact });
      return;
    }
    commitExpense(amount, impact);
  };

  return (
    <>
      <div className="modal-backdrop" onClick={() => onClose?.()}>
        <div className="modal-box" onClick={(e) => e.stopPropagation()}>
          <div className="modal-head">
            <h3>Registrar gasto</h3>
            <button type="button" className="icon-btn" onClick={() => onClose?.()}>
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSave}>
            <label className="field-label">
              Descripción
              <input
                value={form.concept}
                onChange={(e) => setForm({ ...form, concept: e.target.value })}
                placeholder="Ej. Gas, luz, delivery, empaques..."
                required
              />
            </label>

            <div className="grid-2">
              <label className="field-label">
                Monto (S/)
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="0.00"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  required
                />
              </label>
              <label className="field-label">
                Fecha
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                />
              </label>
            </div>

            <div className="seg-pill" style={{ marginTop: 4 }}>
              <button
                type="button"
                className={form.cost === 'variable' ? 'on' : ''}
                onClick={() => setForm({ ...form, cost: 'variable' })}
              >
                Costo variable
              </button>
              <button
                type="button"
                className={form.cost === 'fijo' ? 'on' : ''}
                onClick={() => setForm({ ...form, cost: 'fijo' })}
              >
                Costo fijo
              </button>
            </div>

            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 12, color: 'var(--mut)', marginBottom: 5 }}>Forma de pago</div>
              <div className="chips" style={{ paddingBottom: 2, marginBottom: 0 }}>
                {PAY_METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`chip ${form.payMethod === m ? 'on' : ''}`}
                    onClick={() => setForm({ ...form, payMethod: m })}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <label className="field-label">
              Pagado desde
              <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
                <option value="gen">Disponible para operar</option>
                <option value="caja">
                  Fondo de caja chica (disponible: {money(state.caja?.disponible || 0)})
                </option>
              </select>
            </label>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
              <button type="button" className="btn ghost sm" onClick={() => onClose?.()}>
                Cancelar
              </button>
              <button type="submit" className="btn sm">
                <Check size={15} /> Guardar
              </button>
            </div>
          </form>
        </div>
      </div>

      {cajaWarn && (
        <div className="modal-backdrop" style={{ zIndex: 50 }} onClick={() => setCajaWarn(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--warn)' }}>
                <AlertTriangle size={19} /> Aviso de caja chica
              </h3>
            </div>
            <p style={{ fontSize: 14, marginTop: 0 }}>
              Este gasto de <strong>{money(cajaWarn.amount)}</strong>{' '}
              {form.source === 'caja'
                ? 'se descontará de tu fondo de caja chica.'
                : 'supera tu dinero disponible para operar.'}
              {cajaWarn.impact.fromCaja > 0 && (
                <>
                  {' '}
                  Se tomarán <strong>{money(cajaWarn.impact.fromCaja)}</strong> de tu caja chica (quedará en{' '}
                  {money(cajaWarn.impact.newCaja)}).
                </>
              )}
              {cajaWarn.impact.short > 0 && (
                <>
                  {' '}
                  Además, el saldo total quedará en negativo por <strong>{money(cajaWarn.impact.short)}</strong>.
                </>
              )}
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn ghost sm" onClick={() => setCajaWarn(null)}>
                Cancelar
              </button>
              <button type="button" className="btn sm" onClick={() => commitExpense(cajaWarn.amount, cajaWarn.impact)}>
                Confirmar gasto
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
