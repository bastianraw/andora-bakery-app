import { useState } from 'react';
import {
  Home,
  ChefHat,
  Package,
  Wallet,
  Plus,
  BookOpen,
  ShoppingBag,
  ClipboardCheck,
  Receipt,
} from 'lucide-react';

const QUICK_ACTIONS = [
  { id: 'recipe', label: 'Recetas', Icon: BookOpen },
  { id: 'order', label: 'Registrar pedido', Icon: ShoppingBag },
  { id: 'expense', label: 'Registrar gasto', Icon: Wallet },
  { id: 'sale', label: 'Registrar venta', Icon: Receipt },
  { id: 'prod', label: 'Registrar producción', Icon: ClipboardCheck },
];

export default function BottomNav({ tab, setTab, onQuickAction }) {
  const [open, setOpen] = useState(false);

  const handleSelectTab = (next) => {
    setOpen(false);
    setTab(next);
  };

  const handleAction = (actionId) => {
    setOpen(false);
    onQuickAction?.(actionId);
  };

  return (
    <>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}

      {open && (
        <div className="plus-stack" role="menu" aria-label="Acciones rápidas">
          {QUICK_ACTIONS.map((item, idx) => {
            const Icon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                className="plus-pill"
                style={{ animationDelay: `${(QUICK_ACTIONS.length - 1 - idx) * 28}ms` }}
                onClick={() => handleAction(item.id)}
              >
                <span className="plus-pill-icon">
                  <Icon size={20} strokeWidth={1.9} />
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      <nav className="nav-wrap" aria-label="Navegación principal">
        <div className="nav-bar">
          <button
            type="button"
            className={`nav-btn ${tab === 'home' ? 'on' : ''}`}
            onClick={() => handleSelectTab('home')}
          >
            <Home size={20} strokeWidth={1.85} />
            <span>Inicio</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${tab === 'kitchen' ? 'on' : ''}`}
            onClick={() => handleSelectTab('kitchen')}
          >
            <ChefHat size={20} strokeWidth={1.85} />
            <span>Cocina</span>
          </button>

          <div aria-hidden="true" />

          <button
            type="button"
            className={`nav-btn ${tab === 'stock' ? 'on' : ''}`}
            onClick={() => handleSelectTab('stock')}
          >
            <Package size={20} strokeWidth={1.85} />
            <span>Almacén</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${tab === 'fin' ? 'on' : ''}`}
            onClick={() => handleSelectTab('fin')}
          >
            <Wallet size={20} strokeWidth={1.85} />
            <span>Finanzas</span>
          </button>
        </div>

        <button
          type="button"
          className={`fab ${open ? 'open' : ''}`}
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? 'Cerrar acciones rápidas' : 'Abrir acciones rápidas'}
          aria-expanded={open}
        >
          <Plus size={25} strokeWidth={2.2} />
        </button>
      </nav>
    </>
  );
}
