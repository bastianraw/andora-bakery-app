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
  PackagePlus,
  ShoppingCart,
  Trash2,
  Calculator,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ALL_QUICK_ACTIONS = [
  { id: 'recipe', label: 'Recetas', Icon: BookOpen },
  { id: 'order', label: 'Registrar pedido', Icon: ShoppingBag },
  { id: 'expense', label: 'Registrar gasto', Icon: Wallet },
  { id: 'sale', label: 'Registrar venta', Icon: Receipt },
  { id: 'prod', label: 'Registrar producción', Icon: ClipboardCheck },
  { id: 'bulk', label: 'Compra en lote', Icon: PackagePlus },
  { id: 'shop', label: 'Lista de compras', Icon: ShoppingCart },
  { id: 'loss', label: 'Mermas', Icon: Trash2 },
  { id: 'calc', label: 'Calculadora', Icon: Calculator },
  { id: 'customers', label: 'Clientes', Icon: Users },
];

export const DEFAULT_QUICK_ACTION_IDS = ['recipe', 'order', 'expense', 'sale', 'prod'];

export default function BottomNav({ tab, setTab, onQuickAction }) {
  const { state } = useApp();
  const [open, setOpen] = useState(false);

  const savedIds =
    Array.isArray(state.prefs?.quickActions) && state.prefs.quickActions.length > 0
      ? state.prefs.quickActions
      : DEFAULT_QUICK_ACTION_IDS;

  const actionsMap = new Map(ALL_QUICK_ACTIONS.map((a) => [a.id, a]));
  const activeActions = savedIds.map((id) => actionsMap.get(id)).filter(Boolean);
  const actionsToShow = activeActions.length > 0 ? activeActions : ALL_QUICK_ACTIONS.slice(0, 5);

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
          {actionsToShow.map((item, idx) => {
            const Icon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                className="plus-pill"
                style={{ animationDelay: `${(actionsToShow.length - 1 - idx) * 28}ms` }}
                onClick={() => handleAction(item.id)}
              >
                <span className="plus-pill-icon">
                  <Icon size={21} strokeWidth={1.9} />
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
            <Home size={23} strokeWidth={1.85} />
            <span>Inicio</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${tab === 'kitchen' ? 'on' : ''}`}
            onClick={() => handleSelectTab('kitchen')}
          >
            <ChefHat size={23} strokeWidth={1.85} />
            <span>Cocina</span>
          </button>

          <div aria-hidden="true" />

          <button
            type="button"
            className={`nav-btn ${tab === 'stock' ? 'on' : ''}`}
            onClick={() => handleSelectTab('stock')}
          >
            <Package size={23} strokeWidth={1.85} />
            <span>Almacén</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${tab === 'fin' ? 'on' : ''}`}
            onClick={() => handleSelectTab('fin')}
          >
            <Wallet size={23} strokeWidth={1.85} />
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
          <Plus size={28} strokeWidth={2.2} />
        </button>
      </nav>
    </>
  );
}
