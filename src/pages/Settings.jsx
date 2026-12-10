import { useRef, useState } from 'react';
import {
  User,
  Smile,
  Store,
  Wallet,
  SlidersHorizontal,
  Download,
  Upload,
  FileSpreadsheet,
  RefreshCw,
  LogOut,
  ChevronRight,
  X,
  Check,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useApp } from '../context/AppContext';
import { money } from '../lib/helpers';

export default function Settings() {
  const {
    state,
    updateState,
    user,
    syncStatus,
    pullCloud,
    downloadBackup,
    restoreBackupFile,
    exportCSV,
    showToast,
  } = useApp();

  const fileRef = useRef(null);
  const [modal, setModal] = useState(null); // null | 'auth' | 'profile' | 'biz' | 'finance' | 'kitchen'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const prefs = state.prefs || { userName: '', bizName: 'Andora Bakery', defaultSvc: 40, defaultGan: 60 };

  const [userName, setUserName] = useState(prefs.userName || '');
  const [bizName, setBizName] = useState(prefs.bizName || 'Andora Bakery');
  const [capital, setCapital] = useState(String(state.capital || 0));
  const [caja, setCaja] = useState(String(state.caja?.disponible || 0));
  const [defSvc, setDefSvc] = useState(String(prefs.defaultSvc ?? 40));
  const [defGan, setDefGan] = useState(String(prefs.defaultGan ?? 60));

  const openModal = (type) => {
    setUserName(prefs.userName || '');
    setBizName(prefs.bizName || 'Andora Bakery');
    setCapital(String(state.capital || 0));
    setCaja(String(state.caja?.disponible || 0));
    setDefSvc(String(prefs.defaultSvc ?? 40));
    setDefGan(String(prefs.defaultGan ?? 60));
    setModal(type);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) showToast(error.message);
    else {
      setModal(null);
      showToast('Sesión iniciada');
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    showToast('Sesión cerrada');
  };

  const saveProfile = (e) => {
    e.preventDefault();
    updateState((prev) => ({
      ...prev,
      prefs: { ...(prev.prefs || {}), userName: userName.trim() },
    }));
    setModal(null);
    showToast('Nombre actualizado');
  };

  const saveBiz = (e) => {
    e.preventDefault();
    updateState((prev) => ({
      ...prev,
      prefs: { ...(prev.prefs || {}), bizName: bizName.trim() || 'Andora Bakery' },
    }));
    setModal(null);
    showToast('Nombre del negocio actualizado');
  };

  const saveFinance = (e) => {
    e.preventDefault();
    const capVal = +capital || 0;
    const cajaVal = Math.max(0, +caja || 0);
    updateState((prev) => ({
      ...prev,
      capital: capVal,
      caja: { asignado: cajaVal, disponible: cajaVal },
    }));
    setModal(null);
    showToast('Finanzas base actualizadas');
  };

  const saveKitchen = (e) => {
    e.preventDefault();
    updateState((prev) => ({
      ...prev,
      prefs: {
        ...(prev.prefs || {}),
        defaultSvc: Math.max(0, +defSvc || 0),
        defaultGan: Math.max(0, +defGan || 0),
      },
    }));
    setModal(null);
    showToast('Preferencias de cocina guardadas');
  };

  return (
    <div>
      <h1 className="page-title editorial">Ajustes</h1>
      <p className="page-sub">Personaliza tu perfil, negocio, preferencias y respaldos.</p>

      <div className="list-card">
        {user ? (
          <div style={{ padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div className="set-ico lime" style={{ width: 44, height: 44, borderRadius: '50%' }}>
                <User size={20} />
              </div>
              <div className="set-body">
                <div className="set-title">{user.email}</div>
                <div className="set-sub">
                  Sincronización: {syncStatus === 'synced' ? 'Al día en la nube' : syncStatus}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn ghost sm" style={{ flex: 1 }} onClick={() => pullCloud(user)}>
                <RefreshCw size={15} /> Sincronizar
              </button>
              <button className="btn danger sm" onClick={handleLogout}>
                <LogOut size={15} /> Salir
              </button>
            </div>
          </div>
        ) : (
          <button className="set-row" onClick={() => openModal('auth')}>
            <span className="set-ico lime"><User size={18} /></span>
            <div className="set-body">
              <div className="set-title">Iniciar sesión en la nube</div>
              <div className="set-sub">Sincroniza tus datos con Supabase</div>
            </div>
            <ChevronRight size={18} color="var(--mut)" />
          </button>
        )}
      </div>

      <div className="set-group-title">Perfil y negocio</div>
      <div className="list-card">
        <button className="set-row" onClick={() => openModal('profile')}>
          <span className="set-ico lime"><Smile size={18} /></span>
          <div className="set-body">
            <div className="set-title">Tu nombre</div>
            <div className="set-sub">Aparece en el saludo de Inicio</div>
          </div>
          <span className="set-val">{prefs.userName || 'Sin definir'}</span>
          <ChevronRight size={18} color="var(--mut)" />
        </button>

        <button className="set-row" onClick={() => openModal('biz')}>
          <span className="set-ico"><Store size={18} /></span>
          <div className="set-body">
            <div className="set-title">Nombre del negocio</div>
            <div className="set-sub">Se muestra en el encabezado</div>
          </div>
          <span className="set-val">{prefs.bizName || 'Andora Bakery'}</span>
          <ChevronRight size={18} color="var(--mut)" />
        </button>

        <button className="set-row" onClick={() => openModal('finance')}>
          <span className="set-ico green"><Wallet size={18} /></span>
          <div className="set-body">
            <div className="set-title">Saldo inicial y caja chica</div>
            <div className="set-sub">Caja chica: {money(state.caja?.disponible || 0)}</div>
          </div>
          <span className="set-val">{money(state.capital || 0)}</span>
          <ChevronRight size={18} color="var(--mut)" />
        </button>

        <button className="set-row" onClick={() => openModal('kitchen')}>
          <span className="set-ico amber"><SlidersHorizontal size={18} /></span>
          <div className="set-body">
            <div className="set-title">Valores por defecto en recetas</div>
            <div className="set-sub">Servicios {prefs.defaultSvc ?? 40}% · Ganancia {prefs.defaultGan ?? 60}%</div>
          </div>
          <ChevronRight size={18} color="var(--mut)" />
        </button>
      </div>

      <div className="set-group-title">Datos y respaldos</div>
      <div className="list-card">
        <button className="set-row" onClick={downloadBackup}>
          <span className="set-ico"><Download size={18} /></span>
          <div className="set-body">
            <div className="set-title">Descargar respaldo (.json)</div>
            <div className="set-sub">
              {state.ings.length} insumos · {state.recipes.length} recetas · {(state.fin || []).length} mov.
            </div>
          </div>
          <ChevronRight size={18} color="var(--mut)" />
        </button>

        <button className="set-row" onClick={() => fileRef.current?.click()}>
          <span className="set-ico"><Upload size={18} /></span>
          <div className="set-body">
            <div className="set-title">Restaurar desde archivo</div>
            <div className="set-sub">Importar copia de seguridad .json</div>
          </div>
          <ChevronRight size={18} color="var(--mut)" />
        </button>

        <button className="set-row" onClick={exportCSV}>
          <span className="set-ico green"><FileSpreadsheet size={18} /></span>
          <div className="set-body">
            <div className="set-title">Exportar finanzas a Excel (.csv)</div>
            <div className="set-sub">Incluye métodos de pago y Nro. de operación</div>
          </div>
          <ChevronRight size={18} color="var(--mut)" />
        </button>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept=".json"
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files?.[0]) restoreBackupFile(e.target.files[0]);
          e.target.value = '';
        }}
      />

      {modal === 'auth' && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Iniciar sesión</h3>
              <button className="icon-btn" onClick={() => setModal(null)}><X size={18} /></button>
            </div>
            <form onSubmit={handleLogin} style={{ display: 'grid', gap: 10 }}>
              <label className="field-label">
                Correo
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </label>
              <label className="field-label">
                Contraseña
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </label>
              <button className="btn full" disabled={loading}>
                {loading ? 'Ingresando...' : 'Entrar'}
              </button>
            </form>
          </div>
        </div>
      )}

      {modal === 'profile' && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Tu nombre</h3>
              <button className="icon-btn" onClick={() => setModal(null)}><X size={18} /></button>
            </div>
            <form onSubmit={saveProfile}>
              <label className="field-label">
                ¿Cómo quieres que te saludemos en Inicio?
                <input
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="Ej. Ander"
                />
              </label>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setModal(null)}>Cancelar</button>
                <button type="submit" className="btn sm"><Check size={15} /> Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal === 'biz' && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Nombre del negocio</h3>
              <button className="icon-btn" onClick={() => setModal(null)}><X size={18} /></button>
            </div>
            <form onSubmit={saveBiz}>
              <label className="field-label">
                Nombre visible en la app
                <input value={bizName} onChange={(e) => setBizName(e.target.value)} placeholder="Ej. Andora Bakery" />
              </label>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setModal(null)}>Cancelar</button>
                <button type="submit" className="btn sm"><Check size={15} /> Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal === 'finance' && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Saldo inicial y caja chica</h3>
              <button className="icon-btn" onClick={() => setModal(null)}><X size={18} /></button>
            </div>
            <form onSubmit={saveFinance}>
              <label className="field-label">
                Saldo inicial del negocio (S/)
                <input type="number" step="any" value={capital} onChange={(e) => setCapital(e.target.value)} />
              </label>
              <label className="field-label">
                Fondo de caja chica (S/)
                <input type="number" step="any" min="0" value={caja} onChange={(e) => setCaja(e.target.value)} />
              </label>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setModal(null)}>Cancelar</button>
                <button type="submit" className="btn sm"><Check size={15} /> Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal === 'kitchen' && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Valores por defecto en recetas</h3>
              <button className="icon-btn" onClick={() => setModal(null)}><X size={18} /></button>
            </div>
            <form onSubmit={saveKitchen}>
              <div className="grid-2">
                <label className="field-label">
                  Servicios / fijos (%)
                  <input type="number" step="any" min="0" value={defSvc} onChange={(e) => setDefSvc(e.target.value)} />
                </label>
                <label className="field-label">
                  Ganancia (%)
                  <input type="number" step="any" min="0" value={defGan} onChange={(e) => setDefGan(e.target.value)} />
                </label>
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn ghost sm" onClick={() => setModal(null)}>Cancelar</button>
                <button type="submit" className="btn sm"><Check size={15} /> Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
