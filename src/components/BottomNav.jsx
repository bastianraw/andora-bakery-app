import { useState } from 'react';
import { Home, ChefHat, Receipt, Settings, Plus, BookOpen, Wallet, ClipboardCheck } from 'lucide-react';

const QUICK_ACTIONS = [
  { id: 'recipe', label: 'Nueva receta', icon: BookOpen },
  { id: 'expense', label: 'Registrar gasto', icon: Wallet },
  { id: 'sale', label: 'Registrar venta', icon: Receipt },
  { id: 'prod', label: 'Registrar producción', icon: ClipboardCheck },
];

export default function BottomNav({ tab, setTab, onQuickAction }) {
  const [open, setOpen] = useState(false);

  const handleQuick = (action) => {
    setOpen(false);
    onQuickAction(action);
  };

  return (
    <>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}

      {open && (
        <div className="plus-stack">
          {QUICK_ACTIONS.map((item, idx) => {
            const Icon = item.icon;
            const delay = (QUICK_ACTIONS.length - 1 - idx) * 45;
            return (
              <button
                key={item.id}
                className="plus-pill"
                style={{ animationDelay: `${delay}ms` }}
                onClick={() => handleQuick(item.id)}
              >
                <span className="plus-pill-icon">
                  <Icon size={18} />
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="nav-wrap">
        <div className="nav-bar">
          <button className={`nav-btn ${tab === 'home' ? 'on' : ''}`} onClick={() => setTab('home')}>
            <Home size={20} /> Inicio
          </button>
          <button className={`nav-btn ${tab === 'kitchen' ? 'on' : ''}`} onClick={() => setTab('kitchen')}>
            <ChefHat size={20} /> Cocina
          </button>
          <span />
          <button className={`nav-btn ${tab === 'ops' ? 'on' : ''}`} onClick={() => setTab('ops')}>
            <Receipt size={20} /> Gestión
          </button>
          <button className={`nav-btn ${tab === 'settings' ? 'on' : ''}`} onClick={() => setTab('settings')}>
            <Settings size={20} /> Ajustes
          </button>
        </div>

        <button
          className={`fab ${open ? 'open' : ''}`}
          onClick={() => setOpen(!open)}
          aria-label="Acciones rápidas"
        >
          <Plus size={26} />
        </button>
      </div>
    </>
  );
}
