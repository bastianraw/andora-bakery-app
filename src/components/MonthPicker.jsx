import { useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { MONTHS_SHORT, shiftMonth, today } from '../lib/helpers';

export default function MonthPicker({ value, onChange, maxMonth }) {
  const curMonth = maxMonth || today().slice(0, 7);
  const [open, setOpen] = useState(false);

  const [valYear, valMonth] = (value || curMonth).split('-').map(Number);
  const [curYear, curMonthNum] = curMonth.split('-').map(Number);
  const [pickYear, setPickYear] = useState(valYear);

  const shortLabel = `${MONTHS_SHORT[(valMonth || 1) - 1]} ${valYear}`;

  const openModal = () => {
    setPickYear(valYear);
    setOpen(true);
  };

  const selectMonth = (mIdx) => {
    const next = `${pickYear}-${String(mIdx + 1).padStart(2, '0')}`;
    onChange(next);
    setOpen(false);
  };

  return (
    <>
      <div className="mp-wrap">
        <button
          type="button"
          className="mp-arrow"
          onClick={() => onChange(shiftMonth(value, -1))}
          aria-label="Mes anterior"
        >
          <ChevronLeft size={15} />
        </button>

        <button
          type="button"
          className="mp-trigger"
          onClick={openModal}
          title="Elegir mes y año"
        >
          <Calendar size={13} />
          <span>{shortLabel}</span>
        </button>

        <button
          type="button"
          className="mp-arrow"
          onClick={() => onChange(shiftMonth(value, 1))}
          disabled={value >= curMonth}
          aria-label="Mes siguiente"
        >
          <ChevronRight size={15} />
        </button>
      </div>

      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Seleccionar mes</h3>
              <button type="button" className="icon-btn" onClick={() => setOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="month-bar" style={{ marginBottom: 10 }}>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPickYear(pickYear - 1)}
                aria-label="Año anterior"
              >
                <ChevronLeft size={18} />
              </button>
              <strong>{pickYear}</strong>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPickYear(pickYear + 1)}
                disabled={pickYear >= curYear}
                aria-label="Año siguiente"
              >
                <ChevronRight size={18} />
              </button>
            </div>

            <div className="mp-grid">
              {MONTHS_SHORT.map((label, idx) => {
                const isSelected = pickYear === valYear && idx + 1 === valMonth;
                const isFuture = pickYear > curYear || (pickYear === curYear && idx + 1 > curMonthNum);
                return (
                  <button
                    key={label}
                    type="button"
                    className={`mp-cell ${isSelected ? 'on' : ''}`}
                    disabled={isFuture}
                    onClick={() => selectMonth(idx)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {value !== curMonth && (
              <button
                type="button"
                className="btn ghost sm full"
                style={{ marginTop: 12 }}
                onClick={() => {
                  onChange(curMonth);
                  setOpen(false);
                }}
              >
                Ir al mes actual
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
