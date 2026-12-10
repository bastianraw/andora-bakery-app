import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

const STORAGE_KEY = 'andora_v1';

const DEFAULT_STATE = {
  ings: [],
  recipes: [],
  prod: [],
  fin: [],
  orders: [],
  customers: [],
  shoppingList: [],
  caja: { asignado: 0, disponible: 0 },
  capital: 0,
  prefs: { bizName: 'Andora Bakery', defaultSvc: 40, defaultGan: 60 },
};

const AppContext = createContext(null);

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

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2400);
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
        setState(merged);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        setSyncStatus('synced');
        showToast('Datos sincronizados desde la nube');
      } else {
        await pushCloud(activeUser, state);
      }
    } catch {
      setSyncStatus('offline');
    }
  };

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
        updateState({ ...DEFAULT_STATE, ...parsed });
        showToast('Respaldo restaurado correctamente');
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
