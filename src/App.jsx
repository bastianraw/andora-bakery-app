import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  Calculator as CalcIcon,
  Boxes,
  ShoppingCart,
  PackagePlus,
  Receipt,
  Wallet,
  ShoppingBag,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Clock,
  AlertTriangle,
  Sparkles,
  User,
  Users,
  Landmark,
  ChefHat,
  CakeSlice,
} from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import BottomNav from './components/BottomNav';
import Home from './pages/Home';
import Analytics from './pages/Analytics';
import Recipes from './pages/Recipes';
import Production from './pages/Production';
import Calculator from './pages/Calculator';
import Inventory from './pages/Inventory';
import Produced from './pages/Produced';
import BulkPurchase from './pages/BulkPurchase';
import ShoppingList from './pages/ShoppingList';
import Sales from './pages/Sales';
import Expenses from './pages/Expenses';
import Orders from './pages/Orders';
import Customers from './pages/Customers';
import Accounts from './pages/Accounts';
import Losses from './pages/Losses';
import Settings from './pages/Settings';
import { formatDateShort, initials, stockStatus, today } from './lib/helpers';

const STOCK_SUBS = new Set(['inv', 'produced', 'bulk', 'shop']);

const addDays = (dateStr, days) => {
  const [y, m, d] = (dateStr || today()).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

function AppContent() {
  const { user, syncStatus, state } = useApp();
  const [tab, setTab] = useState('home');
  const [sub, setSub] = useState(null);
  const [targetRecipeId, setTargetRecipeId] = useState(null);
  const [targetProdRecipeId, setTargetProdRecipeId] = useState(null);
  const [targetProdOrderId, setTargetProdOrderId] = useState(null);
  const [logoError, setLogoError] = useState(false);

  const [openSaleNow, setOpenSaleNow] = useState(false);
  const [openExpNow, setOpenExpNow] = useState(false);
  const [openOrderNow, setOpenOrderNow] = useState(false);
  const isPoppingHistory = useRef(false);

  const pushNavHistory = (nextTab, nextSub) => {
    if (isPoppingHistory.current) return;
    try {
      const cur = window.history.state;
      if (cur && cur.tab === nextTab && (cur.sub || null) === (nextSub || null)) return;
      window.history.pushState({ tab: nextTab, sub: nextSub || null }, '');
    } catch {}
  };

  useEffect(() => {
    try {
      window.history.replaceState({ tab: 'home', sub: null }, '');
    } catch {}

    const onPopState = (e) => {
      const st = e.state;
      if (st && st.tab) {
        isPoppingHistory.current = true;
        setTab(st.tab);
        setSub(st.sub || null);
        setTargetRecipeId(null);
        window.scrollTo(0, 0);
        setTimeout(() => {
          isPoppingHistory.current = false;
        }, 0);
      } else {
        // Si ya estaba en la raíz pero dentro de otra pestaña, volver a Inicio antes de salir
        setSub((curSub) => {
          if (curSub) {
            try {
              window.history.pushState({ tab, sub: null }, '');
            } catch {}
            return null;
          }
          return curSub;
        });
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextTab, nextSub = null, recipeId = null) => {
    let resolvedTab = nextTab;
    if (resolvedTab === 'ops') {
      resolvedTab = STOCK_SUBS.has(nextSub) ? 'stock' : 'fin';
    }
    pushNavHistory(resolvedTab, nextSub);
    setTab(resolvedTab);
    setSub(nextSub);
    setTargetRecipeId(recipeId);
    window.scrollTo(0, 0);
  };

  const handleTabChange = (nextTab) => {
    pushNavHistory(nextTab, null);
    setTab(nextTab);
    setSub(null);
    setTargetRecipeId(null);
    window.scrollTo(0, 0);
  };

  const openSub = (nextSub) => {
    pushNavHistory(tab, nextSub);
    setSub(nextSub);
    window.scrollTo(0, 0);
  };

  const openProductionFor = (recipeId = null, orderId = null) => {
    setTargetProdRecipeId(recipeId);
    setTargetProdOrderId(orderId);
    navigate('kitchen', 'prod');
  };

  const handleQuickAction = (action) => {
    if (action === 'prod') {
      openProductionFor(null, null);
    } else if (action === 'recipe') {
      navigate('kitchen', 'recipes');
    } else if (action === 'order') {
      navigate('kitchen', 'orders');
      setOpenOrderNow(true);
    } else if (action === 'sale') {
      navigate('fin', 'sales');
      setOpenSaleNow(true);
    } else if (action === 'expense') {
      navigate('fin', 'exp');
      setOpenExpNow(true);
    } else if (action === 'bulk') {
      navigate('stock', 'bulk');
    } else if (action === 'shop') {
      navigate('stock', 'shop');
    } else if (action === 'loss') {
      navigate('kitchen', 'loss');
    } else if (action === 'calc') {
      navigate('kitchen', 'calc');
    } else if (action === 'customers') {
      navigate('fin', 'customers');
    }
  };

  const todayStr = today();
  const soonStr = addDays(todayStr, 2);
  const lowCount = (state.ings || []).filter((i) => stockStatus(i).code !== 'ok').length;
  const shopCount = (state.shoppingList || []).length;
  const producedList = (state.recipes || []).filter((r) => (+r.pt || 0) > 0);
  const producedUnits = +producedList.reduce((acc, r) => acc + (+r.pt || 0), 0).toFixed(2);

  const activeOrders = (state.orders || [])
    .filter((o) => o.st !== 'ent')
    .sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  const pendOrders = activeOrders.length;

  // Recetas pendientes de producir vinculadas a pedidos
  const pendingPrepOrders = activeOrders.filter((o) => o.needsPrep && o.recipeId);
  const otherActiveOrders = activeOrders.filter((o) => !(o.needsPrep && o.recipeId));

  // Productos terminados o ingredientes próximos a vencer (hoy o en los próximos 2 días)
  const expPt = (state.recipes || []).filter((r) => (r.pt || 0) > 0 && r.exp && r.exp <= soonStr);
  const expIngs = (state.ings || []).filter((i) => (i.stock || 0) > 0 && i.exp && i.exp <= soonStr);

  // Nombre / iniciales para el círculo de usuario
  const userName = (state.prefs?.userName || '').trim() || (user?.email ? user.email.split('@')[0] : '');
  const avatarText = userName ? initials(userName) : '';
  const syncTitle = user
    ? syncStatus === 'synced'
      ? `Conectado (${user.email}) · Nube activa`
      : `Conectado (${user.email}) · ${syncStatus}`
    : 'Modo local · Toca para iniciar sesión en Ajustes';

  const BackToHub = ({ label }) => (
    <button className="back-btn" onClick={() => navigate(tab, null)}>
      <ChevronLeft size={15} /> {label}
    </button>
  );

  return (
    <div className="app-shell">
      <header className="app-header">
        {!logoError ? (
          <img
            src="/AndoraLogo.svg"
            alt={state.prefs?.bizName || 'Andora Bakery'}
            className="brand-logo"
            onError={() => setLogoError(true)}
            onClick={() => handleTabChange('home')}
            style={{ cursor: 'pointer' }}
          />
        ) : (
          <span className="brand-title" onClick={() => handleTabChange('home')} style={{ cursor: 'pointer' }}>
            {state.prefs?.bizName || 'ANDORA BAKERY'}
          </span>
        )}

        <button
          type="button"
          className={`user-avatar-btn ${user ? 'synced' : ''} ${tab === 'settings' ? 'active' : ''}`}
          onClick={() => handleTabChange('settings')}
          title={syncTitle}
          aria-label="Cuenta y ajustes"
        >
          {avatarText ? avatarText : <User size={16} />}
          <span
            className={`sync-dot ${
              user ? (syncStatus === 'synced' ? 'ok' : 'warn') : ''
            }`}
          />
        </button>
      </header>

      {/* INICIO + ANALYTICS */}
      {tab === 'home' && !sub && <Home onNavigate={navigate} />}
      {tab === 'home' && sub === 'analytics' && (
        <>
          <BackToHub label="Inicio" />
          <Analytics />
        </>
      )}

      {/* COCINA (HUB + EN TU COCINA HOY) */}
      {tab === 'kitchen' && !sub && (
        <div>
          <h1 className="page-title editorial">Cocina</h1>
          <p className="page-sub">Del ingrediente al postre, todo calculado.</p>

          <div className="list-card">
            <button className="set-row" onClick={() => openSub('recipes')}>
              <span className="set-ico"><BookOpen size={18} /></span>
              <div className="set-body">
                <div className="set-title">Recetas</div>
                <div className="set-sub">{state.recipes.length} recetas con costos, fotos y pasos</div>
              </div>
              <ChevronRight size={17} color="var(--mut)" />
            </button>

            <button className="set-row" onClick={() => openProductionFor(null, null)}>
              <span className="set-ico green"><ClipboardCheck size={18} /></span>
              <div className="set-body">
                <div className="set-title">Registrar producción</div>
                <div className="set-sub">
                  {pendingPrepOrders.length > 0
                    ? `${pendingPrepOrders.length} pendiente(s) de hornear`
                    : 'Hornear lotes o armar lista de faltantes'}
                </div>
              </div>
              <ChevronRight size={17} color="var(--mut)" />
            </button>

            <button className="set-row" onClick={() => openSub('orders')}>
              <span className="set-ico"><ShoppingBag size={18} /></span>
              <div className="set-body">
                <div className="set-title">Pedidos</div>
                <div className="set-sub">
                  {pendOrders > 0 ? `${pendOrders} pedido(s) activo(s)` : 'Sin pedidos pendientes'}
                </div>
              </div>
              <ChevronRight size={17} color="var(--mut)" />
            </button>

            <button className="set-row" onClick={() => openSub('calc')}>
              <span className="set-ico lime"><CalcIcon size={18} /></span>
              <div className="set-body">
                <div className="set-title">Calculadora de precios</div>
                <div className="set-sub">Simula márgenes, rendimientos y precios</div>
              </div>
              <ChevronRight size={17} color="var(--mut)" />
            </button>

            <button className="set-row" onClick={() => openSub('loss')}>
              <span className="set-ico amber"><Trash2 size={18} /></span>
              <div className="set-body">
                <div className="set-title">Mermas</div>
                <div className="set-sub">Registro de pérdidas y descuento de stock</div>
              </div>
              <ChevronRight size={17} color="var(--mut)" />
            </button>
          </div>

          <div className="set-group-title">En tu cocina hoy</div>
          <div className="list-card">
            {activeOrders.length === 0 && lowCount === 0 && expPt.length === 0 && expIngs.length === 0 ? (
              <div className="list-row" style={{ cursor: 'default' }}>
                <span className="set-ico green"><Sparkles size={17} /></span>
                <div className="row-main">
                  <div className="row-title">Todo listo para hornear</div>
                  <div className="row-sub">Sin pedidos urgentes ni insumos bajos.</div>
                </div>
              </div>
            ) : (
              <>
                {/* Recetas pendientes de producir (tocar lleva directo a Producción con ese pedido) */}
                {pendingPrepOrders.map((o) => {
                  const rec = (state.recipes || []).find((r) => r.id === o.recipeId);
                  return (
                    <button
                      key={`prep-${o.id}`}
                      className="list-row"
                      onClick={() => openProductionFor(o.recipeId, o.id)}
                    >
                      <span className="set-ico amber"><ChefHat size={17} /></span>
                      <div className="row-main">
                        <div className="row-title">
                          {rec ? `${rec.name} (${o.qty || 1} ${rec.mode === 'mold' ? 'molde(s)' : 'un.'})` : o.desc}
                        </div>
                        <div className="row-sub">
                          Pedido de {o.cust} · Entrega: {formatDateShort(o.due)}
                        </div>
                      </div>
                      <span className="tag warn">Por hornear</span>
                    </button>
                  );
                })}

                {/* Otros pedidos activos */}
                {otherActiveOrders.slice(0, 3).map((o) => (
                  <button key={o.id} className="list-row" onClick={() => openSub('orders')}>
                    <span className="set-ico"><Clock size={17} /></span>
                    <div className="row-main">
                      <div className="row-title">{o.desc} — {o.cust}</div>
                      <div className="row-sub">Entrega: {formatDateShort(o.due)}</div>
                    </div>
                    <span className={`tag ${o.st === 'listo' ? 'lime' : 'warn'}`}>
                      {o.st === 'listo' ? 'Listo' : 'Pendiente'}
                    </span>
                  </button>
                ))}

                {lowCount > 0 && (
                  <button className="list-row" onClick={() => navigate('stock', 'inv')}>
                    <span className="set-ico red"><AlertTriangle size={17} /></span>
                    <div className="row-main">
                      <div className="row-title">{lowCount} insumo{lowCount === 1 ? '' : 's'} por reponer</div>
                      <div className="row-sub">Revisa tu inventario antes de hornear</div>
                    </div>
                    <ChevronRight size={16} color="var(--mut)" />
                  </button>
                )}

                {expPt.length > 0 && (
                  <button className="list-row" onClick={() => navigate('stock', 'produced')}>
                    <span className="set-ico amber"><Clock size={17} /></span>
                    <div className="row-main">
                      <div className="row-title">{expPt.length} producto{expPt.length === 1 ? '' : 's'} por vencer</div>
                      <div className="row-sub">{expPt.map((r) => r.name).join(', ')}</div>
                    </div>
                    <ChevronRight size={16} color="var(--mut)" />
                  </button>
                )}

                {expIngs.length > 0 && (
                  <button className="list-row" onClick={() => navigate('stock', 'inv')}>
                    <span className="set-ico amber"><Clock size={17} /></span>
                    <div className="row-main">
                      <div className="row-title">{expIngs.length} insumo{expIngs.length === 1 ? '' : 's'} por vencer</div>
                      <div className="row-sub">{expIngs.map((i) => i.name).join(', ')}</div>
                    </div>
                    <ChevronRight size={16} color="var(--mut)" />
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {tab === 'kitchen' && sub === 'recipes' && (
        <Recipes
          autoNew={false}
          onAutoNewDone={() => {}}
          initialRecipeId={targetRecipeId}
          onClearInitialRecipe={() => setTargetRecipeId(null)}
          onPrepare={(rid) => openProductionFor(rid, null)}
          onBackToHub={() => navigate(tab, null)}
        />
      )}

      {tab === 'kitchen' && sub === 'prod' && (
        <>
          <BackToHub label="Cocina" />
          <Production
            onGoShopping={() => navigate('stock', 'shop')}
            initialRecipeId={targetProdRecipeId}
            initialOrderId={targetProdOrderId}
            onClearInitial={() => {
              setTargetProdRecipeId(null);
              setTargetProdOrderId(null);
            }}
          />
        </>
      )}

      {tab === 'kitchen' && sub === 'calc' && (
        <>
          <BackToHub label="Cocina" />
          <Calculator />
        </>
      )}

      {tab === 'kitchen' && sub === 'orders' && (
        <>
          <BackToHub label="Cocina" />
          <Orders
            autoOpen={openOrderNow}
            onAutoOpened={() => setOpenOrderNow(false)}
            onOpenCustomers={() => navigate('fin', 'customers')}
            onGoProduce={(ord) => openProductionFor(ord.recipeId, ord.id)}
          />
        </>
      )}

      {tab === 'kitchen' && sub === 'loss' && (
        <>
          <BackToHub label="Cocina" />
          <Losses />
        </>
      )}

      {/* ALMACÉN (Stock y abastecimiento) */}
      {tab === 'stock' && !sub && (
        <div>
          <h1 className="page-title editorial">Almacén</h1>
          <p className="page-sub">Stock, insumos y compras para tu cocina.</p>

          <div className="list-card">
            <button className="set-row" onClick={() => openSub('inv')}>
              <span className="set-ico green"><Boxes size={18} /></span>
              <div className="set-body">
                <div className="set-title">Inventario</div>
                <div className="set-sub">
                  {state.ings.length} insumos y empaques {lowCount > 0 ? `· ${lowCount} por reponer` : '· Todo al día'}
                </div>
              </div>
              <ChevronRight size={17} color="var(--mut)" />
            </button>

            <button className="set-row" onClick={() => openSub('produced')}>
              <span className="set-ico amber"><CakeSlice size={18} /></span>
              <div className="set-body">
                <div className="set-title">Producido</div>
                <div className="set-sub">
                  {producedList.length > 0
                    ? `${producedList.length} producto(s) · ${producedUnits} un. listas para vender`
                    : 'Sin productos terminados en stock'}
                </div>
              </div>
              <ChevronRight size={17} color="var(--mut)" />
            </button>

            <button className="set-row" onClick={() => openSub('bulk')}>
              <span className="set-ico"><PackagePlus size={18} /></span>
              <div className="set-body">
                <div className="set-title">Compra en lote (Re-stock)</div>
                <div className="set-sub">Ingresa varios productos, precios y 1 solo gasto</div>
              </div>
              <ChevronRight size={17} color="var(--mut)" />
            </button>

            <button className="set-row" onClick={() => openSub('shop')}>
              <span className="set-ico lime"><ShoppingCart size={18} /></span>
              <div className="set-body">
                <div className="set-title">Lista de compras</div>
                <div className="set-sub">
                  {shopCount > 0 ? `${shopCount} producto(s) pendiente(s)` : 'Sin faltantes pendientes'}
                </div>
              </div>
              <ChevronRight size={17} color="var(--mut)" />
            </button>
          </div>
        </div>
      )}

      {tab === 'stock' && sub === 'inv' && (
        <>
          <BackToHub label="Almacén" />
          <Inventory onOpenBulk={() => openSub('bulk')} />
        </>
      )}

      {tab === 'stock' && sub === 'produced' && (
        <>
          <BackToHub label="Almacén" />
          <Produced onGoProduce={() => openProductionFor(null, null)} />
        </>
      )}

      {tab === 'stock' && sub === 'bulk' && (
        <>
          <BackToHub label="Almacén" />
          <BulkPurchase onDone={() => openSub('inv')} />
        </>
      )}

      {tab === 'stock' && sub === 'shop' && (
        <>
          <BackToHub label="Almacén" />
          <ShoppingList onOpenBulk={() => openSub('bulk')} />
        </>
      )}

      {/* FINANZAS (Ventas y operaciones) */}
      {tab === 'fin' && !sub && (
        <div>
          <h1 className="page-title editorial">Finanzas</h1>
          <p className="page-sub">Ventas, gastos, cuentas y clientes del día a día.</p>

          <div className="list-card">
            <button className="set-row" onClick={() => openSub('sales')}>
              <span className="set-ico green"><Receipt size={18} /></span>
              <div className="set-body">
                <div className="set-title">Ventas</div>
                <div className="set-sub">Ingresos con Yape, Plin, depósito o efectivo</div>
              </div>
              <ChevronRight size={17} color="var(--mut)" />
            </button>

            <button className="set-row" onClick={() => openSub('exp')}>
              <span className="set-ico red"><Wallet size={18} /></span>
              <div className="set-body">
                <div className="set-title">Gastos</div>
                <div className="set-sub">Fijos, variables y control de caja chica</div>
              </div>
              <ChevronRight size={17} color="var(--mut)" />
            </button>

            <button className="set-row" onClick={() => openSub('accounts')}>
              <span className="set-ico"><Landmark size={18} /></span>
              <div className="set-body">
                <div className="set-title">Cuentas y saldos</div>
                <div className="set-sub">Yape, Plin, efectivo, depósito y transferencias</div>
              </div>
              <ChevronRight size={17} color="var(--mut)" />
            </button>

            <button className="set-row" onClick={() => openSub('customers')}>
              <span className="set-ico lime"><Users size={18} /></span>
              <div className="set-body">
                <div className="set-title">Clientes y deudores</div>
                <div className="set-sub">
                  {(state.customers || []).filter((c) => c.frequent).length} frecuente(s) · historial de compras y pagos
                </div>
              </div>
              <ChevronRight size={17} color="var(--mut)" />
            </button>
          </div>
        </div>
      )}

      {tab === 'fin' && sub === 'sales' && (
        <>
          <BackToHub label="Finanzas" />
          <Sales autoOpen={openSaleNow} onAutoOpened={() => setOpenSaleNow(false)} />
        </>
      )}

      {tab === 'fin' && sub === 'exp' && (
        <>
          <BackToHub label="Finanzas" />
          <Expenses autoOpen={openExpNow} onAutoOpened={() => setOpenExpNow(false)} />
        </>
      )}

      {tab === 'fin' && sub === 'accounts' && (
        <Accounts onBackToHub={() => navigate(tab, null)} />
      )}

      {tab === 'fin' && sub === 'customers' && (
        <Customers onBackToHub={() => navigate(tab, null)} />
      )}

      {/* AJUSTES (accesible desde el avatar superior derecho) */}
      {tab === 'settings' && <Settings />}

      <BottomNav tab={tab} setTab={handleTabChange} onQuickAction={handleQuickAction} />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
