import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { calcRecipe, formatDateShort, formatQty, money, today, uid } from '../lib/helpers';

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
  auditLog: [],
  caja: { asignado: 0, disponible: 0 },
  capital: 0,
  prefs: { bizName: 'Andora Bakery', defaultSvc: 40, defaultGan: 60 },
};

const MAX_AUDIT_ENTRIES = 80;
const MAX_AUDIT_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 días

function pruneAuditLog(list) {
  if (!Array.isArray(list) || list.length === 0) return [];
  const cutoff = Date.now() - MAX_AUDIT_AGE_MS;
  return list
    .filter((entry) => entry && (+entry.ts || 0) >= cutoff)
    .slice(0, MAX_AUDIT_ENTRIES);
}

function detectAuditEntries(prev, next) {
  if (!prev || !next || prev === next) return [];
  // Si el propio cambio tocó auditLog explícitamente (ej. vaciar historial o restaurar respaldo), no duplicar
  if (next.auditLog !== prev.auditLog) return [];

  const entries = [];
  const nowDate = today();
  const nowTs = Date.now();
  const push = (cat, text) => {
    entries.push({ id: uid(), date: nowDate, ts: nowTs, cat, text });
  };

  // 1. Producción
  const prevProdIds = new Set((prev.prod || []).map((p) => p.id));
  const nextProdIds = new Set((next.prod || []).map((p) => p.id));
  const addedProd = (next.prod || []).filter((p) => !prevProdIds.has(p.id));
  const removedProd = (prev.prod || []).filter((p) => !nextProdIds.has(p.id));
  addedProd.slice(0, 2).forEach((p) =>
    push('Producción', `Horneado: ${p.name || 'Receta'} (${p.units || 0} ${p.unitLabel || 'un.'})`)
  );
  removedProd.slice(0, 2).forEach((p) =>
    push('Producción', `Producción eliminada: ${p.name || 'Receta'} (insumos devueltos)`)
  );

  // 2. Finanzas (Ventas, Gastos, Mermas)
  const prevFinIds = new Set((prev.fin || []).map((f) => f.id));
  const nextFinIds = new Set((next.fin || []).map((f) => f.id));
  const addedFin = (next.fin || []).filter((f) => !prevFinIds.has(f.id));
  const removedFin = (prev.fin || []).filter((f) => !nextFinIds.has(f.id));

  addedFin.slice(0, 2).forEach((f) => {
    if (f.type === 'in') push('Ventas', `Venta: ${f.concept || 'Ingreso'} (${money(f.amount)})`);
    else if (f.type === 'out') push('Gastos', `Gasto: ${f.concept || 'Egreso'} (${money(f.amount)})`);
    else if (f.type === 'loss') push('Mermas', `Merma: ${f.concept || 'Pérdida'}`);
  });
  removedFin.slice(0, 2).forEach((f) => {
    if (f.type === 'in') push('Ventas', `Venta eliminada: ${f.concept || 'Ingreso'}`);
    else if (f.type === 'out') {
      const note = Array.isArray(f.restockItems) && f.restockItems.length ? ' (inventario ajustado)' : '';
      push('Gastos', `Gasto eliminado: ${f.concept || 'Egreso'}${note}`);
    } else if (f.type === 'loss') {
      push('Mermas', `Merma eliminada: ${f.concept || 'Pérdida'} (stock restaurado)`);
    }
  });

  const hasCoreOp =
    addedProd.length > 0 ||
    removedProd.length > 0 ||
    addedFin.length > 0 ||
    removedFin.length > 0;

  // 3. Pedidos
  const prevOrdIds = new Set((prev.orders || []).map((o) => o.id));
  const nextOrdIds = new Set((next.orders || []).map((o) => o.id));
  const addedOrd = (next.orders || []).filter((o) => !prevOrdIds.has(o.id));
  const removedOrd = (prev.orders || []).filter((o) => !nextOrdIds.has(o.id));
  addedOrd.slice(0, 2).forEach((o) =>
    push('Pedidos', `Nuevo pedido: ${o.cust || 'Cliente'}${o.desc ? ` · ${o.desc}` : ''}`)
  );
  removedOrd.slice(0, 2).forEach((o) =>
    push('Pedidos', `Pedido eliminado: ${o.cust || 'Cliente'}`)
  );

  // 4. Recetas
  const prevRecMap = new Map((prev.recipes || []).map((r) => [r.id, r]));
  const nextRecIds = new Set((next.recipes || []).map((r) => r.id));
  const addedRec = (next.recipes || []).filter((r) => !prevRecMap.has(r.id));
  const removedRec = (prev.recipes || []).filter((r) => !nextRecIds.has(r.id));
  addedRec.slice(0, 2).forEach((r) => push('Recetas', `Receta creada: ${r.name}`));
  if (removedRec.length === 1) push('Recetas', `Receta eliminada: ${removedRec[0].name}`);
  else if (removedRec.length > 1) push('Recetas', `${removedRec.length} recetas eliminadas`);

  if (!hasCoreOp && addedRec.length === 0 && removedRec.length === 0) {
    const editedRec = (next.recipes || []).find((r) => {
      const old = prevRecMap.get(r.id);
      if (!old || old === r) return false;
      // Ignorar cambios que solo afectan stock terminado (.pt) cuando vienen de pedidos
      const a = { ...old, pt: 0, exp: '' };
      const b = { ...r, pt: 0, exp: '' };
      return JSON.stringify(a) !== JSON.stringify(b);
    });
    if (editedRec) push('Recetas', `Receta editada: ${editedRec.name}`);
  }

  // 5. Inventario
  const prevIngMap = new Map((prev.ings || []).map((i) => [i.id, i]));
  const nextIngIds = new Set((next.ings || []).map((i) => i.id));
  const addedIng = (next.ings || []).filter((i) => !prevIngMap.has(i.id));
  const removedIng = (prev.ings || []).filter((i) => !nextIngIds.has(i.id));
  if (addedIng.length === 1 && !hasCoreOp) push('Inventario', `Nuevo ítem: ${addedIng[0].name}`);
  else if (addedIng.length > 1 && !hasCoreOp) push('Inventario', `${addedIng.length} ítems nuevos agregados`);
  if (removedIng.length === 1) push('Inventario', `Ítem eliminado: ${removedIng[0].name}`);
  else if (removedIng.length > 1) push('Inventario', `${removedIng.length} ítems eliminados`);

  if (!hasCoreOp && addedIng.length === 0 && removedIng.length === 0) {
    const editedIngs = (next.ings || []).filter((i) => {
      const old = prevIngMap.get(i.id);
      return old && old !== i && JSON.stringify(old) !== JSON.stringify(i);
    });
    if (editedIngs.length === 1) push('Inventario', `Ítem actualizado: ${editedIngs[0].name}`);
    else if (editedIngs.length > 1) push('Inventario', `${editedIngs.length} ítems actualizados`);
  }

  // 6. Ajustes / Saldo base
  if (entries.length === 0) {
    if (JSON.stringify(prev.prefs) !== JSON.stringify(next.prefs)) {
      push('Ajustes', 'Preferencias de la app actualizadas');
    } else if (
      prev.capital !== next.capital ||
      prev.caja?.disponible !== next.caja?.disponible ||
      prev.caja?.asignado !== next.caja?.asignado
    ) {
      push('Ajustes', 'Saldo inicial o caja chica actualizado');
    }
  }

  return entries.slice(0, 3);
}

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
        return { ...DEFAULT_STATE, ...saved, auditLog: pruneAuditLog(saved.auditLog) };
      }
    } catch {}
    return DEFAULT_STATE;
  });

  const [user, setUser] = useState(null);
  const [syncStatus, setSyncStatus] = useState('local');
  const [toastMsg, setToastMsg] = useState('');
  const [cloudConflict, setCloudConflict] = useState(null); // { remoteUpdatedAt, pendingLocal }
  const syncTimer = useRef(null);
  const toastTimer = useRef(null);
  const lastCloudUpdatedAt = useRef(null);
  const hasUnsyncedLocal = useRef(false);
  const userRef = useRef(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const showToast = (msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 2800);
  };

  const saveLocalSafe = (data) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      showToast('Aviso: almacenamiento local lleno (reduce fotos pesadas)');
    }
  };

  const pushCloud = async (activeUser, dataToSave, forceOverwrite = false) => {
    if (!activeUser) return;
    try {
      // Verificar si otro dispositivo guardó algo más reciente antes de sobrescribir
      if (!forceOverwrite && lastCloudUpdatedAt.current) {
        const { data: meta, error: metaErr } = await supabase
          .from('user_app_data')
          .select('updated_at')
          .eq('user_id', activeUser.id)
          .maybeSingle();

        if (!metaErr && meta?.updated_at) {
          const remoteMs = Date.parse(meta.updated_at);
          const knownMs = Date.parse(lastCloudUpdatedAt.current);
          if (remoteMs > knownMs + 1000) {
            setSyncStatus('conflict');
            setCloudConflict({
              remoteUpdatedAt: meta.updated_at,
              pendingLocal: dataToSave,
            });
            return;
          }
        }
      }

      const nextIso = new Date().toISOString();
      const { error } = await supabase.from('user_app_data').upsert(
        {
          user_id: activeUser.id,
          app_state: dataToSave,
          updated_at: nextIso,
        },
        { onConflict: 'user_id' }
      );
      if (error) {
        setSyncStatus('offline');
      } else {
        lastCloudUpdatedAt.current = nextIso;
        hasUnsyncedLocal.current = false;
        setCloudConflict(null);
        setSyncStatus('synced');
      }
    } catch {
      setSyncStatus('offline');
    }
  };

  const updateState = (updater) => {
    setState((prev) => {
      const rawNext = typeof updater === 'function' ? updater(prev) : updater;
      const newLogs = detectAuditEntries(prev, rawNext);
      const baseLog = Array.isArray(rawNext.auditLog) ? rawNext.auditLog : prev.auditLog || [];
      const next = {
        ...rawNext,
        auditLog: pruneAuditLog([...newLogs, ...baseLog]),
      };
      saveLocalSafe(next);
      hasUnsyncedLocal.current = true;
      const activeUser = userRef.current;
      if (activeUser) {
        setSyncStatus('syncing');
        clearTimeout(syncTimer.current);
        syncTimer.current = setTimeout(() => pushCloud(activeUser, next, false), 550);
      }
      return next;
    });
  };

  const clearAuditLog = () => {
    updateState((prev) => ({ ...prev, auditLog: [] }));
    showToast('Historial de cambios vaciado');
  };

  const pullCloud = async (activeUser, silent = false) => {
    if (!activeUser) return;
    if (!silent) setSyncStatus('syncing');
    try {
      const { data, error } = await supabase
        .from('user_app_data')
        .select('app_state, updated_at')
        .eq('user_id', activeUser.id)
        .maybeSingle();

      if (error) {
        setSyncStatus('offline');
        return;
      }

      if (data?.app_state?.ings) {
        // Si es chequeo silencioso al volver a la pestaña y la nube no cambió, no pisar nada
        if (
          silent &&
          lastCloudUpdatedAt.current &&
          data.updated_at &&
          Date.parse(data.updated_at) <= Date.parse(lastCloudUpdatedAt.current) + 500
        ) {
          setSyncStatus('synced');
          return;
        }

        // Si había cambios locales sin subir y la nube también cambió, avisar conflicto
        if (
          silent &&
          hasUnsyncedLocal.current &&
          lastCloudUpdatedAt.current &&
          data.updated_at &&
          Date.parse(data.updated_at) > Date.parse(lastCloudUpdatedAt.current) + 1000
        ) {
          setSyncStatus('conflict');
          setCloudConflict((prev) => prev || { remoteUpdatedAt: data.updated_at, pendingLocal: state });
          return;
        }

        lastCloudUpdatedAt.current = data.updated_at || new Date().toISOString();
        hasUnsyncedLocal.current = false;
        setCloudConflict(null);

        const merged = {
          ...DEFAULT_STATE,
          ...data.app_state,
          auditLog: pruneAuditLog(data.app_state.auditLog),
        };
        const { nextState, count } = sweepExpiredToLosses(merged);
        setState(nextState);
        saveLocalSafe(nextState);

        if (count > 0) {
          await pushCloud(activeUser, nextState, true);
          showToast(`${count} vencido(s) pasaron automáticamente a Mermas`);
        } else {
          setSyncStatus('synced');
          if (!silent) showToast('Datos sincronizados desde la nube');
        }
      } else {
        const { nextState, count } = sweepExpiredToLosses(state);
        if (count > 0) {
          setState(nextState);
          saveLocalSafe(nextState);
          showToast(`${count} vencido(s) pasaron automáticamente a Mermas`);
        }
        await pushCloud(activeUser, nextState, true);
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

  // Sincronización automática al volver a abrir la app/pestaña o recuperar internet
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && userRef.current && !hasUnsyncedLocal.current) {
        pullCloud(userRef.current, true);
      }
    };
    const handleOnline = () => {
      const activeUser = userRef.current;
      if (!activeUser) return;
      if (hasUnsyncedLocal.current) {
        setState((cur) => {
          pushCloud(activeUser, cur, false);
          return cur;
        });
      } else {
        pullCloud(activeUser, true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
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
        clearAuditLog,
        showToast,
      }}
    >
      {children}
      {cloudConflict && (
        <div className="modal-backdrop" style={{ zIndex: 70 }}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 style={{ color: 'var(--warn)' }}>Datos nuevos en otro dispositivo</h3>
            </div>
            <p style={{ fontSize: 13.5, marginTop: 0, color: 'var(--ink-soft)' }}>
              Se detectaron cambios más recientes guardados en la nube desde otro teléfono o computadora.
              Para evitar sobrescribir el inventario o las ventas por accidente, elige qué versión conservar:
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
              <button
                type="button"
                className="btn full"
                onClick={() => {
                  hasUnsyncedLocal.current = false;
                  setCloudConflict(null);
                  if (userRef.current) pullCloud(userRef.current, false);
                }}
              >
                Traer los datos recientes de la nube (recomendado)
              </button>
              <button
                type="button"
                className="btn ghost sm full"
                onClick={() => {
                  const localData = cloudConflict.pendingLocal || state;
                  setCloudConflict(null);
                  if (userRef.current) pushCloud(userRef.current, localData, true);
                }}
              >
                Conservar lo que tengo en esta pantalla y sobrescribir nube
              </button>
            </div>
          </div>
        </div>
      )}
      {toastMsg && <div className="toast">{toastMsg}</div>}
    </AppContext.Provider>
  );
}

export const useApp = () => useContext(AppContext);
