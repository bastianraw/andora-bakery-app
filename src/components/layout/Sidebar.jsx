import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutGrid,
  BarChart3,
  Calendar,
  Users,
  Briefcase,
  FileText,
  Palette,
  Shield,
  Check,
  Home,
  Star,
  LogOut,
  User,
  Bell,
  Volume2,
  X,
} from 'lucide-react';
import { getRoleLabel } from '../../config/config';
import { Avatar } from '../common/Avatar';
import { NOTIFICATION_SOUNDS } from '../../hooks/useNotifications';

export function Sidebar({
  showHub,
  setShowHub,
  activeNav,
  setActiveNav,
  isAnyLeadOrDM,
  teamSettings,
  activeTeamCode,
  accent,
  boardsMeta,
  activeBoardId,
  defaultBoardId,
  activePeople,
  loggedInUser,
  isSuperAdminEmail,
  systemConfig,
  currentAuthEmail,
  onSelectBoard,
  onToggleDefaultBoard,
  liveViewers = [],
  onOpenProfile,
  onSignOut,
  showToast,
  notifPrefs,
  updateNotifPref,
  setSoundMode,
  updateNotifSound,
  toggleDesktopNotif,
  testNotifSound,
}) {
  const [boardMenuOpen, setBoardMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [viewersMenuOpen, setViewersMenuOpen] = useState(false);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const boardMenuRef = useRef(null);
  const userMenuRef = useRef(null);
  const viewersMenuRef = useRef(null);

  useEffect(() => {
    if (!boardMenuOpen) return;
    const handleClickOutside = (e) => {
      if (boardMenuRef.current && !boardMenuRef.current.contains(e.target)) {
        setBoardMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [boardMenuOpen]);

  useEffect(() => {
    if (!userMenuOpen) return;
    const handleClickOutside = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [userMenuOpen]);

  useEffect(() => {
    if (!viewersMenuOpen) return;
    const handleClickOutside = (e) => {
      if (
        viewersMenuRef.current &&
        !viewersMenuRef.current.contains(e.target)
      ) {
        setViewersMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [viewersMenuOpen]);

  const enabledModules = systemConfig?.enabledModules || {};
  const navItems = [
    { id: 'workload', label: 'Daily Workload', icon: LayoutGrid },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'shifts', label: 'Shifts & Calendar', icon: Calendar },
    ...(enabledModules.team !== false
      ? [{ id: 'team', label: 'Team & Profiles', icon: Users }]
      : []),
    ...(enabledModules.clients !== false
      ? [{ id: 'clients', label: 'Key Clients', icon: Briefcase }]
      : []),
    ...(enabledModules.docs !== false
      ? [{ id: 'docs', label: 'Team Docs', icon: FileText }]
      : []),
    { id: 'style', label: 'Team Style', icon: Palette },
    ...(isAnyLeadOrDM
      ? [
          {
            id: 'admin',
            label: 'Admin Back Office',
            icon: Shield,
            globalAllowed: true,
          },
        ]
      : []),
  ];

  const sidebarStyle = showHub
    ? 'light'
    : teamSettings.sidebarStyle ||
      (teamSettings.sidebarDark ? 'dark' : 'light');
  const sbDark = sidebarStyle === 'dark' || sidebarStyle === 'tinted';
  const sidebarCapsuleClass =
    sidebarStyle === 'dark'
      ? 'bg-zinc-950 border-zinc-800 text-zinc-100'
      : sidebarStyle === 'tinted'
      ? accent.sidebarTinted
      : 'bg-white border-zinc-200/90 text-zinc-800';
  const sidebarCapsuleInlineStyle =
    sidebarStyle === 'tinted' ? accent.sidebarTintedStyle : undefined;

  const teamInitial = (teamSettings.teamName || activeTeamCode || 'T')
    .trim()
    .charAt(0)
    .toUpperCase();

  const loggedInRoleLabel = isSuperAdminEmail
    ? `${getRoleLabel(loggedInUser.role, systemConfig)} · Admin`
    : getRoleLabel(loggedInUser.role, systemConfig);

  const displayEmail = loggedInUser?.email || currentAuthEmail || '';

  return (
    <div className="shrink-0 p-3 pr-0 sticky top-0 h-screen z-40">
      <aside
        style={sidebarCapsuleInlineStyle}
        className={`w-[62px] h-full rounded-3xl border shadow-xs flex flex-col items-center justify-between py-4 transition-colors ${sidebarCapsuleClass}`}
      >
        {/* Top: Team Logo (en tablero) o emblema 24Slides (en MoM Board) */}
        <div className="relative" ref={boardMenuRef}>
          <button
            type="button"
            onClick={() => {
              setUserMenuOpen(false);
              setBoardMenuOpen((o) => !o);
            }}
            aria-label="Switch Design Board"
            className="group relative flex items-center justify-center focus:outline-none"
          >
            {showHub ? (
              <div className="w-10 h-10 rounded-full bg-white border border-zinc-200/80 p-1.5 overflow-hidden shadow-sm ring-2 ring-transparent group-hover:ring-zinc-200 transition-all flex items-center justify-center">
                <img
                  src="/asthra-logo.png"
                  alt="Asthra Dashboard"
                  className="w-full h-full object-contain select-none"
                  draggable={false}
                />
              </div>
            ) : (
              <div
                style={accent.bgStyle}
                className={`w-10 h-10 rounded-full ${accent.bg} text-white text-sm font-bold flex items-center justify-center overflow-hidden shadow-sm ring-2 ring-transparent group-hover:ring-white/40 transition-all`}
              >
                {teamSettings.logoImageUrl ? (
                  <img
                    src={teamSettings.logoImageUrl}
                    alt="Logo"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  teamInitial
                )}
              </div>
            )}

            {!boardMenuOpen && (
              <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute left-full ml-3 px-2.5 py-1.5 rounded-lg bg-zinc-900 text-white text-[11px] font-semibold whitespace-nowrap shadow-lg z-50">
                {showHub
                  ? 'Asthra Dashboard · Quick Jump'
                  : `${teamSettings.teamName} · Switch Board`}
              </span>
            )}
          </button>

          {/* Right-side Floating Dropdown */}
          {boardMenuOpen && (
            <div
              className={`absolute left-full top-0 ml-3 z-50 w-[236px] rounded-2xl border shadow-xl p-2 space-y-1 ${
                sbDark
                  ? 'bg-zinc-900 border-zinc-800 text-zinc-100'
                  : 'bg-white border-zinc-200 text-zinc-800'
              }`}
            >
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Switch Design Board
              </div>

              {boardsMeta.map((b) => {
                const isSelected = !showHub && b.id === activeBoardId;
                const isPinned = defaultBoardId === b.id;
                const memberCount = activePeople.filter(
                  (p) => p.team === b.code
                ).length;

                return (
                  <div
                    key={b.id}
                    className={`flex items-center justify-between gap-1 rounded-xl px-2 py-1.5 transition-colors ${
                      isSelected
                        ? sbDark
                          ? 'bg-zinc-800 text-white'
                          : 'bg-zinc-100 text-zinc-900'
                        : sbDark
                        ? 'hover:bg-zinc-800/60 text-zinc-300'
                        : 'hover:bg-zinc-50 text-zinc-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setBoardMenuOpen(false);
                        onSelectBoard(b.id);
                      }}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left text-xs"
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          b.badgeColor || 'bg-zinc-500'
                        }`}
                      />
                      <span
                        className={`truncate ${
                          isSelected ? 'font-bold' : 'font-medium'
                        }`}
                      >
                        {b.label}
                      </span>
                      <span className="text-[10px] text-zinc-400 tabular-nums">
                        ({memberCount})
                      </span>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleDefaultBoard(b.id)}
                        title={
                          isPinned
                            ? 'Unpin as default start board'
                            : 'Pin as default start board'
                        }
                        className={`p-1 rounded-lg transition-colors ${
                          isPinned
                            ? 'text-amber-500'
                            : 'text-zinc-400 hover:text-amber-500'
                        }`}
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            isPinned ? 'fill-amber-400' : ''
                          }`}
                        />
                      </button>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      )}
                    </div>
                  </div>
                );
              })}

              {!showHub && (
                <div
                  className={`pt-1.5 mt-1 border-t ${
                    sbDark ? 'border-zinc-800' : 'border-zinc-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setBoardMenuOpen(false);
                      setShowHub(true);
                    }}
                    className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                      sbDark
                        ? 'text-zinc-300 hover:bg-zinc-800'
                        : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                    }`}
                  >
                    <Home className="w-3.5 h-3.5" />
                    All Boards (Asthra Dashboard)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Center: Navigation Icons */}
        <nav className="flex flex-col items-center gap-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const disabledInHub = showHub && !item.globalAllowed;
            const active = !showHub && activeNav === item.id;

            return (
              <button
                key={item.id}
                type="button"
                disabled={disabledInHub}
                onClick={() => {
                  if (disabledInHub) return;
                  if (showHub && item.globalAllowed) {
                    setShowHub(false);
                  }
                  setActiveNav(item.id);
                }}
                aria-label={item.label}
                style={active && !sbDark ? accent.bgStyle : undefined}
                className={`group relative w-10 h-10 rounded-full flex items-center justify-center transition-all focus:outline-none ${
                  disabledInHub
                    ? 'text-zinc-300 cursor-not-allowed opacity-60'
                    : active
                    ? sbDark
                      ? 'bg-white text-zinc-900 shadow-sm'
                      : `${accent.bg} text-white shadow-sm`
                    : sbDark
                    ? 'text-white/65 hover:bg-white/10 hover:text-white'
                    : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute left-full ml-3 px-2.5 py-1 rounded-lg bg-zinc-900 text-white text-[11px] font-semibold whitespace-nowrap shadow-lg z-50">
                  {disabledInHub
                    ? `${item.label} · Select a board first`
                    : item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom: Home / MoM Board + Live Viewers Stack + User Avatar Menu */}
        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowHub(true)}
            aria-label="All Boards (Asthra Dashboard)"
            className={`group relative w-9 h-9 rounded-full flex items-center justify-center transition-all focus:outline-none ${
              showHub
                ? sbDark
                  ? 'bg-white/15 text-white'
                  : 'bg-zinc-100 text-zinc-900 ring-1 ring-zinc-200/80'
                : sbDark
                ? 'text-white/65 hover:bg-white/10 hover:text-white'
                : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            <Home className="w-[16px] h-[16px]" />
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute left-full ml-3 px-2.5 py-1 rounded-lg bg-zinc-900 text-white text-[11px] font-semibold whitespace-nowrap shadow-lg z-50">
              {showHub ? 'Asthra Hub (Active)' : 'All Boards (Asthra Dashboard)'}
            </span>
          </button>

          {/* Presencia en vivo: circulitos superpuestos (máx. 2 + "+N") */}
          {liveViewers.length > 0 && (
            <div className="relative" ref={viewersMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setBoardMenuOpen(false);
                  setUserMenuOpen(false);
                  setViewersMenuOpen((o) => !o);
                }}
                aria-label="Active board viewers"
                className="group relative flex flex-col items-center justify-center py-0.5 focus:outline-none"
              >
                <div className="flex items-center justify-center -space-x-2">
                  {liveViewers.slice(0, 2).map((viewer, idx) => (
                    <div
                      key={viewer.userId || idx}
                      style={{ zIndex: 20 - idx }}
                      className={`rounded-full ring-2 ${
                        sbDark ? 'ring-zinc-900' : 'ring-white'
                      }`}
                    >
                      <Avatar
                        person={viewer}
                        sizeClass="w-6 h-6"
                        textClass="text-[9px]"
                      />
                    </div>
                  ))}
                  {liveViewers.length > 2 && (
                    <span
                      style={{ zIndex: 10 }}
                      className={`w-6 h-6 rounded-full text-[9px] font-bold flex items-center justify-center ring-2 tabular-nums ${
                        sbDark
                          ? 'bg-zinc-800 text-zinc-100 ring-zinc-900'
                          : 'bg-zinc-100 text-zinc-700 ring-white border border-zinc-200'
                      }`}
                    >
                      +{liveViewers.length - 2}
                    </span>
                  )}
                </div>

                {!viewersMenuOpen && (
                  <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute left-full ml-3 px-2.5 py-1.5 rounded-lg bg-zinc-900 text-white text-[11px] font-semibold whitespace-nowrap shadow-lg z-50">
                    Viewing now ({liveViewers.length}):{' '}
                    {liveViewers.map((v) => v.name).join(', ')}
                  </span>
                )}
              </button>

              {viewersMenuOpen && (
                <div
                  className={`absolute left-full bottom-0 ml-3 z-50 w-[232px] rounded-2xl border shadow-xl p-2 space-y-1 ${
                    sbDark
                      ? 'bg-zinc-900 border-zinc-800 text-zinc-100'
                      : 'bg-white border-zinc-200 text-zinc-800'
                  }`}
                >
                  <div className="px-2.5 py-1 flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Viewing Now
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-500">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      {liveViewers.length} online
                    </span>
                  </div>

                  <div className="space-y-0.5 max-h-48 overflow-y-auto">
                    {liveViewers.map((viewer) => (
                      <div
                        key={viewer.userId}
                        className={`flex items-center gap-2.5 px-2 py-1.5 rounded-xl ${
                          sbDark ? 'hover:bg-zinc-800/70' : 'hover:bg-zinc-50'
                        }`}
                      >
                        <div className="relative shrink-0">
                          <Avatar
                            person={viewer}
                            sizeClass="w-7 h-7"
                            textClass="text-[10px]"
                          />
                          <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold truncate">
                            {viewer.fullName || viewer.name}
                          </div>
                          <div className="text-[10px] text-zinc-400 truncate">
                            {getRoleLabel(viewer.role, systemConfig)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="relative" ref={userMenuRef}>
            <button
              type="button"
              onClick={() => {
                setBoardMenuOpen(false);
                setUserMenuOpen((o) => !o);
              }}
              aria-label="Account menu"
              className="group relative flex items-center justify-center focus:outline-none"
            >
              <div className="relative">
                <Avatar
                  person={loggedInUser}
                  sizeClass="w-9 h-9"
                  textClass="text-xs"
                  className={`ring-2 transition-all ${
                    userMenuOpen
                      ? 'ring-emerald-400'
                      : 'ring-transparent group-hover:ring-zinc-300'
                  }`}
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
              </div>

              {!userMenuOpen && (
                <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute left-full ml-3 px-2.5 py-1 rounded-lg bg-zinc-900 text-white text-[11px] font-semibold whitespace-nowrap shadow-lg z-50">
                  {loggedInUser.fullName || loggedInUser.name} · Account
                </span>
              )}
            </button>

            {/* Popover estilo Slack */}
            {userMenuOpen && (
              <div
                className={`absolute left-full bottom-0 ml-3 z-50 w-[252px] rounded-2xl border shadow-xl overflow-hidden ${
                  sbDark
                    ? 'bg-zinc-900 border-zinc-800 text-zinc-100'
                    : 'bg-white border-zinc-200 text-zinc-800'
                }`}
              >
                {/* Header usuario */}
                <div
                  className={`p-3.5 border-b flex items-center gap-3 ${
                    sbDark ? 'border-zinc-800' : 'border-zinc-100'
                  }`}
                >
                  <div className="relative shrink-0">
                    <Avatar
                      person={loggedInUser}
                      sizeClass="w-10 h-10"
                      textClass="text-xs"
                    />
                    <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate">
                      {loggedInUser.fullName || loggedInUser.name}
                    </div>
                    <div className="text-[11px] text-emerald-500 font-semibold truncate">
                      {loggedInRoleLabel}
                    </div>
                    {displayEmail && (
                      <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                        {displayEmail}
                      </div>
                    )}
                  </div>
                </div>

                {/* Acciones esenciales */}
                <div className="p-1.5 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      if (loggedInUser?.isDirectoryMember && loggedInUser?.id) {
                        onOpenProfile(loggedInUser.id);
                      } else {
                        showToast(
                          `Signed in as ${
                            loggedInUser.fullName || loggedInUser.name
                          } (${displayEmail})`
                        );
                      }
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors text-left ${
                      sbDark
                        ? 'text-zinc-200 hover:bg-zinc-800'
                        : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
                    }`}
                  >
                    <User className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span>View Profile</span>
                  </button>

                  {notifPrefs && (
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setNotifModalOpen(true);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors text-left ${
                        sbDark
                          ? 'text-zinc-200 hover:bg-zinc-800'
                          : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 min-w-0">
                        <Bell className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span className="truncate">Notifications &amp; Sounds</span>
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums ${
                          notifPrefs.approved || notifPrefs.readyForQa || notifPrefs.assigned
                            ? 'bg-blue-50 text-blue-600'
                            : 'bg-zinc-100 text-zinc-400'
                        }`}
                      >
                        {[notifPrefs.approved, notifPrefs.readyForQa, notifPrefs.assigned].filter(Boolean).length}/3
                      </span>
                    </button>
                  )}
                </div>



                {/* Separador + Sign Out */}
                <div
                  className={`p-1.5 border-t ${
                    sbDark ? 'border-zinc-800' : 'border-zinc-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      setBoardMenuOpen(false);
                      onSignOut();
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors text-left ${
                      sbDark
                        ? 'text-rose-400 hover:bg-rose-500/15'
                        : 'text-rose-600 hover:bg-rose-50'
                    }`}
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span>Sign out of Asthra Dashboard</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>
      {/* Notifications & Sounds Pop-up Modal */}
      {notifModalOpen && notifPrefs && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setNotifModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-zinc-200 shadow-xl w-full max-w-md overflow-hidden text-zinc-900"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    Notifications &amp; Sounds
                  </h3>
                  <p className="text-[11px] text-zinc-500">
                    Choose which alerts play and customize your sound.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNotifModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Sound Mode Segmented Control */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Sound Mode
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-100">
                  <button
                    type="button"
                    onClick={() => setSoundMode?.('global')}
                    className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                      notifPrefs.soundMode !== 'custom'
                        ? 'bg-white text-zinc-900 shadow-2xs'
                        : 'text-zinc-500 hover:text-zinc-800'
                    }`}
                  >
                    One sound for all
                  </button>
                  <button
                    type="button"
                    onClick={() => setSoundMode?.('custom')}
                    className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                      notifPrefs.soundMode === 'custom'
                        ? 'bg-white text-zinc-900 shadow-2xs'
                        : 'text-zinc-500 hover:text-zinc-800'
                    }`}
                  >
                    Custom per alert
                  </button>
                </div>

                {/* 4 Sound Choices when "One sound for all" is active */}
                {notifPrefs.soundMode !== 'custom' && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {NOTIFICATION_SOUNDS.map((s) => {
                      const active = (notifPrefs.globalSound || 'chime') === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => updateNotifSound?.('global', s.id)}
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-all ${
                            active
                              ? 'border-blue-600 bg-blue-50/70 text-blue-900'
                              : 'border-zinc-200 bg-white hover:border-zinc-300 text-zinc-700'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">
                              {s.label}
                            </div>
                            <div className="text-[10px] text-zinc-400 truncate">
                              {s.desc}
                            </div>
                          </div>
                          <Volume2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              active ? 'text-blue-600' : 'text-zinc-400'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Alert Triggers */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Alert Triggers
                </span>
                <div className="space-y-2">
                  {[
                    {
                      key: 'approved',
                      label: 'Order Approved',
                      desc: 'When a new Approved order arrives in Incomings',
                    },
                    {
                      key: 'readyForQa',
                      label: 'Ready for QA',
                      desc: 'When a designer marks an order as Done',
                    },
                    {
                      key: 'assigned',
                      label: 'Assigned to Me',
                      desc: 'When a new order is assigned to your column',
                    },
                  ].map((item) => {
                    const enabled = Boolean(notifPrefs[item.key]);
                    const selectedSound =
                      notifPrefs.sounds?.[item.key] ||
                      notifPrefs.globalSound ||
                      'chime';
                    return (
                      <div
                        key={item.key}
                        className="p-3 rounded-xl border border-zinc-200/80 bg-zinc-50/60 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-zinc-900">
                              {item.label}
                            </div>
                            <div className="text-[10.5px] text-zinc-500">
                              {item.desc}
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            onClick={() => updateNotifPref?.(item.key, !enabled)}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors ${
                              enabled ? 'bg-blue-600' : 'bg-zinc-300'
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform mt-0.5 ${
                                enabled ? 'translate-x-4.5' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                        </div>

                        {notifPrefs.soundMode === 'custom' && enabled && (
                          <div className="flex items-center gap-2 pt-1 border-t border-zinc-200/60">
                            <span className="text-[10.5px] font-medium text-zinc-500 shrink-0">
                              Tone:
                            </span>
                            <select
                              value={selectedSound}
                              onChange={(e) =>
                                updateNotifSound?.(item.key, e.target.value)
                              }
                              className="flex-1 text-xs bg-white border border-zinc-200 rounded-lg px-2 py-1 text-zinc-800 focus:outline-none focus:border-zinc-400"
                            >
                              {NOTIFICATION_SOUNDS.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => testNotifSound?.(selectedSound)}
                              title="Preview sound"
                              className="p-1.5 rounded-lg bg-white border border-zinc-200 text-zinc-500 hover:text-blue-600 hover:border-blue-300 transition-colors"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Desktop Pop-ups */}
              <div className="pt-3 border-t border-zinc-100 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-zinc-900">
                    Desktop pop-ups
                  </div>
                  <div className="text-[10.5px] text-zinc-500">
                    Show browser alerts even when working in PowerPoint
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(notifPrefs.desktop)}
                  onClick={() => toggleDesktopNotif?.()}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors ${
                    notifPrefs.desktop ? 'bg-blue-600' : 'bg-zinc-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform mt-0.5 ${
                      notifPrefs.desktop ? 'translate-x-4.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-zinc-100 bg-zinc-50/70 flex justify-end">
              <button
                type="button"
                onClick={() => setNotifModalOpen(false)}
                className="px-4 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
