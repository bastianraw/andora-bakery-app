import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { calcRecipe, formatDateShort, formatQty, today, uid } from '../lib/helpers';

const STORAGE_KEY = 'andora_v1';

const DEFAULT_STATE = {
  ings: [],
  recipes: [],
  prod: [],
  fin: [],
  orders: [],
  customers: [],
  transfers: [],
  shoppingList: [],
  caja: { asignado: 0, disponible: 0 },
  capital: 0,
  prefs: { bizName: 'Andora Bakery', defaultSvc: 40, defaultGan: 60 },
};

const AppContext = createContext(null);

/**
 * Revisa ingredientes y productos terminados cuya fecha de vencimiento ya pasó (exp < hoy).
 * Si encuentra vencidos con stock > 0, los descuenta a 0, limpia exp y los registra automáticamente en Mermas.
 */
function sweepExpiredToLosses(currentState) {
  if (!currentState) return { nextState: currentState, count: 0 };
  const todayStr = today();
  const nowTs = Date.now();
  const newLosses = [];
  let changed = false;

  const nextIngs = (currentState.ings || []).map((item) => {
    const qty = +item.stock || 0;
    if (qty > 0 && item.exp && String(item.exp).slice(0, 10) < todayStr) {
      changed = true;
      const lossAmt = +(qty * (+item.price || 0)).toFixed(2);
      newLosses.push({
        id: uid(),
        date: todayStr,
        ts: nowTs,
        type: 'loss',
        auto: true,
        concept: `Merma automática: ${item.name} (${formatQty(qty, item.unit)} · Venció ${formatDateShort(item.exp)})`,
        amount: lossAmt,
        ls: {
          k: 'i',
          id: item.id,
          name: item.name,
          q: qty,
          unit: item.unit || 'un',
          r: 'Vencido',
          note: `Paso automático a merma (venció ${item.exp})`,
        },
      });
      return { ...item, stock: 0, exp: '' };
    }
    return item;
  });

  const nextRecipes = (currentState.recipes || []).map((rec) => {
    const qty = +rec.pt || 0;
    if (qty > 0 && rec.exp && String(rec.exp).slice(0, 10) < todayStr) {
      changed = true;
      const c = calcRecipe(rec, currentState.ings || []);
      const unit = rec.mode === 'mold' ? 'molde(s)' : 'un';
      const lossAmt = +(qty * (c.costUnit || 0)).toFixed(2);
      newLosses.push({
        id: uid(),
        date: todayStr,
        ts: nowTs,
        type: 'loss',
        auto: true,
        concept: `Merma automática: ${rec.name} (${formatQty(qty, unit)} · Venció ${formatDateShort(rec.exp)})`,
        amount: lossAmt,
        ls: {
          k: 'p',
          id: rec.id,
          name: rec.name,
          q: qty,
          unit,
          r: 'Vencido',
          note: `Paso automático a merma (venció ${rec.exp})`,
        },
      });
      return { ...rec, pt: 0, exp: '' };
    }
    return rec;
  });

  if (!changed) return { nextState: currentState, count: 0 };

  return {
    nextState: {
      ...currentState,
      ings: nextIngs,
      recipes: nextRecipes,
      fin: [...(currentState.fin || []), ...newLosses],
    },
    count: newLosses.length,
  };
}

export function AppProvider({ children }) {
  const [state, setState] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved && Array.isArray(saved.ings)) {
        return { ...DEFAULT_STATE, ...saved };
      }
    } catch {}
    return DEFAULT_STATE;
  });

  const [user, setUser] = useState(null);
  const [syncStatus, setSyncStatus] = useState('local');
  const [toastMsg, setToastMsg] = useState('');
  const syncTimer = useRef(null);
  const toastTimer = useRef(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 2800);
  };

  const pushCloud = async (activeUser, dataToSave) => {
    if (!activeUser) return;
    try {
      const { error } = await supabase.from('user_app_data').upsert(
        {
          user_id: activeUser.id,
          app_state: dataToSave,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
      setSyncStatus(error ? 'offline' : 'synced');
    } catch {
      setSyncStatus('offline');
    }
  };

  const updateState = (updater) => {
    setState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      if (user) {
        setSyncStatus('syncing');
        clearTimeout(syncTimer.current);
        syncTimer.current = setTimeout(() => pushCloud(user, next), 500);
      }
      return next;
    });
  };

  const pullCloud = async (activeUser) => {
    if (!activeUser) return;
    setSyncStatus('syncing');
    try {
      const { data, error } = await supabase
        .from('user_app_data')
        .select('app_state')
        .eq('user_id', activeUser.id)
        .maybeSingle();

      if (error) {
        setSyncStatus('offline');
        return;
      }
      if (data?.app_state?.ings) {
        const merged = { ...DEFAULT_STATE, ...data.app_state };
        const { nextState, count } = sweepExpiredToLosses(merged);
        setState(nextState);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
        } catch {}
        if (count > 0) {
          await pushCloud(activeUser, nextState);
          showToast(`${count} vencido(s) pasaron automáticamente a Mermas`);
        } else {
          setSyncStatus('synced');
          showToast('Datos sincronizados desde la nube');
        }
      } else {
        const { nextState, count } = sweepExpiredToLosses(state);
        if (count > 0) {
          setState(nextState);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
          } catch {}
          showToast(`${count} vencido(s) pasaron automáticamente a Mermas`);
        }
        await pushCloud(activeUser, nextState);
      }
    } catch {
      setSyncStatus('offline');
    }
  };

  // Barrido inicial local al abrir la app (por si está sin conexión o en modo local)
  useEffect(() => {
    const { nextState, count } = sweepExpiredToLosses(state);
    if (count > 0) {
      setState(nextState);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      } catch {}
      showToast(`${count} vencido(s) pasaron automáticamente a Mermas`);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setUser(session.user);
        pullCloud(session.user);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_ev, session) => {
      const nextUser = session?.user || null;
      setUser(nextUser);
      if (nextUser) pullCloud(nextUser);
      else setSyncStatus('local');
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const downloadBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `andora_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Respaldo descargado (.json)');
  };

  const restoreBackupFile = (file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!Array.isArray(parsed.ings) || !Array.isArray(parsed.recipes)) {
          return showToast('El archivo no es un respaldo válido');
        }
        const merged = { ...DEFAULT_STATE, ...parsed };
        const { nextState, count } = sweepExpiredToLosses(merged);
        updateState(nextState);
        showToast(
          count > 0
            ? `Respaldo restaurado (${count} vencido(s) pasaron a Mermas)`
            : 'Respaldo restaurado correctamente'
        );
      } catch {
        showToast('Error al leer el archivo JSON');
      }
    };
    reader.readAsText(file);
  };

  const exportCSV = () => {
    const rows = [['Fecha', 'Tipo', 'Concepto', 'Método de pago', 'Nro. Operación', 'Monto (S/)', 'De caja chica (S/)']];
    (state.fin || []).forEach((f) => {
      rows.push([
        f.date || '',
        f.type || '',
        `"${String(f.concept || '').replace(/"/g, '""')}"`,
        f.payMethod || '',
        f.payRef || '',
        Number(f.amount || 0).toFixed(2),
        f.fromCaja > 0 ? Number(f.fromCaja).toFixed(2) : '',
      ]);
    });
    const csv = '\uFEFF' + rows.map((r) => r.join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `andora_finanzas_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Excel (.csv) descargado');
  };

  return (
    <AppContext.Provider
      value={{
        state,
        updateState,
        user,
        syncStatus,
        pullCloud,
        downloadBackup,
        restoreBackupFile,
        exportCSV,
        showToast,
      }}
    >
      {children}
      {toastMsg && <div className="toast">{toastMsg}</div>}
    </AppContext.Provider>
  );
}

export const useApp = () => useContext(AppContext);
