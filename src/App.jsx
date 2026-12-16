import React, { useState, useEffect, useMemo } from 'react';
import { Loader2, AlertTriangle, RefreshCw } from 'lucide-react';

import {
  ROLE_CONFIG,
  DEFAULT_SYSTEM_CONFIG,
  applySystemConfigToGlobals,
  sortPeopleByRoleOrder,
  resolveAccentTheme,
} from './config/config';

import {
  INITIAL_BOARDS_META,
  INITIAL_BOARDS,
  INITIAL_PEOPLE,
  INITIAL_HOLIDAYS,
  INITIAL_CLIENTS,
} from './config/initialData';

import {
  DEFAULT_BOARD_STORAGE_KEY,
  MASTER_ADMIN_EMAILS,
  stripViewAsFromBoards,
  getInitialsFromName,
  loadSavedWorkspace,
  readSavedDefaultBoard,
  inferAccentHex,
} from './utils/workspaceUtils';

import {
  AssignmentModal,
  DayDateModal,
  DeductionModal,
  DelegatedQAPopup,
  ProfileModal,
  ContentCheckModal,
} from './components/common/Modals';

import { LoginScreen } from './views/LoginScreen';
import { Sidebar } from './components/layout/Sidebar';
import { ConfirmDialog } from './components/common/ConfirmDialog';
import { ActivityLogDrawer } from './components/common/ActivityLogDrawer';
import { Toast } from './components/common/Toast';
import { WorkspaceHub } from './views/WorkspaceHub';
import { WorkloadView } from './views/workload/WorkloadView';
import { AnalyticsView } from './views/AnalyticsView';
import { ShiftsView } from './views/ShiftsView';
import { TeamView } from './views/TeamView';
import { ClientsView } from './views/ClientsView';
import { DocsView } from './views/DocsView';
import { StyleView } from './views/StyleView';
import { AdminView } from './views/AdminView';

import { useWorkspaceSync } from './hooks/useWorkspaceSync';
import { useNotifications } from './hooks/useNotifications';
import { useWorkloadActions } from './hooks/useWorkloadActions';
import { useTeamActions } from './hooks/useTeamActions';

// Escudo contra pantallas blancas: si alguna vista lanza un error, muestra el detalle y permite recuperarse sin perder el Sidebar
class ViewErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, error: null });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-2xl border border-rose-200 p-8 max-w-xl mx-auto mt-10 text-center space-y-4 shadow-xs">
          <div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto text-rose-600">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-zinc-900">
              Something went wrong loading this tab
            </h2>
            <p className="text-xs text-zinc-500 break-words font-mono bg-zinc-50 p-2.5 rounded-lg border border-zinc-200">
              {this.state.error?.message || 'Unexpected render error'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, error: null })}
              className="px-3.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Try again
            </button>
            {typeof this.props.onBackToWorkload === 'function' && (
              <button
                type="button"
                onClick={this.props.onBackToWorkload}
                className="px-3.5 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-semibold"
              >
                Back to Workload
              </button>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ============================================================================
// MAIN APPLICATION COMPONENT (MULTI-BOARD WORKSPACE + SUPABASE REALTIME)
// ============================================================================

export default function App() {
  const savedWorkspace = useMemo(() => loadSavedWorkspace(), []);
  const initialBoardsById = useMemo(
    () => stripViewAsFromBoards(savedWorkspace?.boardsById || INITIAL_BOARDS),
    [savedWorkspace]
  );
  const initialDefaultBoard = useMemo(
    () => readSavedDefaultBoard(initialBoardsById),
    [initialBoardsById]
  );

  const [systemConfig, setSystemConfig] = useState(
    savedWorkspace?.systemConfig || DEFAULT_SYSTEM_CONFIG
  );
  applySystemConfigToGlobals(systemConfig);

  const [defaultBoardId, setDefaultBoardId] = useState(initialDefaultBoard);
  const [showHub, setShowHub] = useState(!initialDefaultBoard);

  const [activeNav, setActiveNav] = useState('workload');
  const [selectedMonth, setSelectedMonth] = useState(
    savedWorkspace?.selectedMonth || '2026-12'
  );
  const [myColFirst, setMyColFirst] = useState(() => {
    try {
      return window.localStorage.getItem('mom_board_my_col_first') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        'mom_board_my_col_first',
        myColFirst ? 'true' : 'false'
      );
    } catch {
      // ignore storage errors
    }
  }, [myColFirst]);

  const [boardsMeta, setBoardsMeta] = useState(
    savedWorkspace?.boardsMeta || INITIAL_BOARDS_META
  );
  const [activeBoardId, setActiveBoardId] = useState(
    initialDefaultBoard || savedWorkspace?.boardsMeta?.[0]?.id || 'polaris'
  );
  const [boardsById, setBoardsById] = useState(initialBoardsById);

  const [people, setPeople] = useState(
    savedWorkspace?.people || INITIAL_PEOPLE
  );
  const [holidays, setHolidays] = useState(
    savedWorkspace?.holidays || INITIAL_HOLIDAYS
  );
  const [clients, setClients] = useState(
    savedWorkspace?.clients || INITIAL_CLIENTS
  );

  const [assignModal, setAssignModal] = useState(null);
  const [dayModal, setDayModal] = useState(null);
  const [deductionModal, setDeductionModal] = useState(null);
  const [contentCheckModal, setContentCheckModal] = useState(null);
  const [qaPopup, setQaPopup] = useState(null);
  const [profileModalId, setProfileModalId] = useState(null);
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3400);
  };

  const [authPreviewUser, setAuthPreviewUser] = useState(null);

  const {
    authSession,
    authChecking,
    authError,
    cloudBooting,
    currentAuthEmail,
    latestWorkspaceRef,
    pushWorkspaceToCloudNow,
    livePresenceUsers,
    handleSignOut,
  } = useWorkspaceSync({
    boardsMeta,
    setBoardsMeta,
    boardsById,
    setBoardsById,
    people,
    setPeople,
    holidays,
    setHolidays,
    clients,
    setClients,
    selectedMonth,
    systemConfig,
    setSystemConfig,
    presenceUser: authPreviewUser,
    activeBoardId,
    showHub,
    showToast,
  });

  const currentBoard =
    boardsById[activeBoardId] || Object.values(boardsById)[0];
  const activeTeamCode = currentBoard.teamCode;
  const { teamSettings, days, assignments, shiftSchedules, docs } =
    currentBoard;

  const updateActiveBoardField = (field, updater) => {
    setBoardsById((prev) => {
      const board = prev[activeBoardId];
      if (!board) return prev;
      const nextVal =
        typeof updater === 'function' ? updater(board[field]) : updater;
      const { viewAsUserId: _ignored, ...cleanBoard } = board;
      return {
        ...prev,
        [activeBoardId]: {
          ...cleanBoard,
          [field]: nextVal,
        },
      };
    });
  };

  const setTeamSettings = (updater) =>
    updateActiveBoardField('teamSettings', updater);
  const setDays = (updater) => updateActiveBoardField('days', updater);
  const setAssignments = (updater) =>
    updateActiveBoardField('assignments', updater);
  const setShiftSchedules = (updater) =>
    updateActiveBoardField('shiftSchedules', updater);
  const setDocs = (updater) => updateActiveBoardField('docs', updater);
  const plannedAbsences = currentBoard.plannedAbsences || [];
  const setPlannedAbsences = (updater) =>
    updateActiveBoardField('plannedAbsences', updater);
  const activityLog = currentBoard.activityLog || [];
  const setActivityLog = (updater) =>
    updateActiveBoardField('activityLog', updater);

  // Migración única para timers heredados en RUNNING sin timerStartedAt (cero intervalos de 1s)
  useEffect(() => {
    let needsStamp = false;
    Object.keys(boardsById).forEach((bId) => {
      const list = boardsById[bId]?.assignments;
      if (
        Array.isArray(list) &&
        list.some((a) => a.status === 'RUNNING' && !a.timerStartedAt)
      ) {
        needsStamp = true;
      }
    });
    if (!needsStamp) return;

    const now = Date.now();
    setBoardsById((prevBoards) => {
      let anyChanged = false;
      const nextBoards = {};
      Object.keys(prevBoards).forEach((bId) => {
        const board = prevBoards[bId];
        const list = Array.isArray(board?.assignments) ? board.assignments : [];
        const hasUnstamped = list.some(
          (a) => a.status === 'RUNNING' && !a.timerStartedAt
        );
        if (!hasUnstamped) {
          nextBoards[bId] = board;
        } else {
          anyChanged = true;
          nextBoards[bId] = {
            ...board,
            assignments: list.map((a) =>
              a.status === 'RUNNING' && !a.timerStartedAt
                ? { ...a, timerStartedAt: now }
                : a
            ),
          };
        }
      });
      return anyChanged ? nextBoards : prevBoards;
    });
  }, [boardsById]);

  const activePeople = useMemo(
    () =>
      sortPeopleByRoleOrder(
        people.filter((p) => !p.inactive),
        systemConfig
      ),
    [people, systemConfig]
  );

  const isSuperAdminEmail = useMemo(() => {
    if (!currentAuthEmail) return false;
    if (MASTER_ADMIN_EMAILS.includes(currentAuthEmail)) return true;
    const admins = Array.isArray(systemConfig?.adminEmails)
      ? systemConfig.adminEmails.map((e) => e.trim().toLowerCase())
      : [];
    return admins.includes(currentAuthEmail);
  }, [systemConfig?.adminEmails, currentAuthEmail]);

  const loggedInUser = useMemo(() => {
    const matched = currentAuthEmail
      ? activePeople.find(
          (p) => (p.email || '').trim().toLowerCase() === currentAuthEmail
        )
      : null;

    if (matched) {
      const metaAvatar =
        authSession?.user?.user_metadata?.avatar_url ||
        authSession?.user?.user_metadata?.picture ||
        '';
      return {
        ...matched,
        email: matched.email || currentAuthEmail,
        avatarUrl: matched.avatarUrl || metaAvatar,
        isDirectoryMember: true,
      };
    }

    const meta = authSession?.user?.user_metadata || {};
    const rawFullName =
      meta.full_name ||
      meta.name ||
      (currentAuthEmail ? currentAuthEmail.split('@')[0] : 'Workspace Member');
    const shortName = String(rawFullName).trim().split(/\s+/)[0] || 'Member';
    const avatarUrl = meta.avatar_url || meta.picture || '';

    return {
      id: `auth-${authSession?.user?.id || 'guest'}`,
      name: shortName,
      fullName: rawFullName,
      initials: getInitialsFromName(rawFullName),
      role: isSuperAdminEmail ? 'Design Lead' : 'Designer',
      team: isSuperAdminEmail ? 'ALL' : '',
      email: currentAuthEmail,
      avatarBg: 'bg-zinc-800',
      avatarUrl,
      isDirectoryMember: false,
    };
  }, [activePeople, currentAuthEmail, authSession?.user, isSuperAdminEmail]);

  useEffect(() => {
    setAuthPreviewUser(loggedInUser);
  }, [loggedInUser]);

  const dmPerson = useMemo(
    () =>
      activePeople.find((p) => p.team === activeTeamCode && p.role === 'DM') ||
      activePeople.find((p) => p.role === 'Head of Design') ||
      activePeople.find((p) => p.role === 'Design Lead') ||
      activePeople[0] ||
      people[0],
    [activePeople, people, activeTeamCode]
  );

  const [viewAsUserId, setViewAsUserId] = useState(null);

  const isRealGlobalLead =
    isSuperAdminEmail ||
    loggedInUser?.role === 'Head of Design' ||
    loggedInUser?.role === 'Design Lead';

  const viewAsEnabled = Boolean(
    isRealGlobalLead && systemConfig?.enableViewAsPreview
  );

  useEffect(() => {
    if (!viewAsEnabled && viewAsUserId) {
      setViewAsUserId(null);
    }
  }, [viewAsEnabled, viewAsUserId]);

  const effectiveUser = useMemo(() => {
    if (viewAsEnabled && viewAsUserId) {
      const target = activePeople.find((p) => p.id === viewAsUserId);
      if (target) return { ...target, isDirectoryMember: true };
    }
    return loggedInUser;
  }, [viewAsEnabled, viewAsUserId, activePeople, loggedInUser]);

  const isPreviewingDesigner = Boolean(
    viewAsEnabled && viewAsUserId && effectiveUser?.id !== loggedInUser?.id
  );

  const isGlobalLead =
    !isPreviewingDesigner &&
    (isSuperAdminEmail ||
      effectiveUser?.role === 'Head of Design' ||
      effectiveUser?.role === 'Design Lead');

  const isAnyLeadOrDM = isGlobalLead || effectiveUser?.role === 'DM';

  useEffect(() => {
    const mods = systemConfig?.enabledModules;
    if (mods && mods[activeNav] === false) {
      setActiveNav('workload');
    }
  }, [activeNav, systemConfig?.enabledModules]);

  const {
    notifPrefs,
    updateNotifPref,
    setSoundMode,
    updateNotifSound,
    toggleDesktopNotif,
    testNotifSound,
  } = useNotifications({
    activeBoardId,
    activeTeamCode,
    assignments,
    people,
    loggedInUser,
    isAnyLeadOrDM,
    showToast,
  });

  const canManageActiveBoard =
    isGlobalLead ||
    (effectiveUser?.role === 'DM' &&
      (effectiveUser?.team === activeTeamCode || effectiveUser?.team === 'ALL'));

  const isDesignerRole = !isAnyLeadOrDM;

  const isBoardAdmOrJadm = Boolean(
    (effectiveUser?.role === 'ADM' || effectiveUser?.role === 'JADM') &&
      (effectiveUser?.team === activeTeamCode || effectiveUser?.team === 'ALL')
  );

  useEffect(() => {
    if (activeNav === 'admin' && !isAnyLeadOrDM) {
      setActiveNav('workload');
    }
  }, [activeNav, isAnyLeadOrDM]);

  const activeDesigners = useMemo(
    () =>
      sortPeopleByRoleOrder(
        activePeople.filter(
          (p) =>
            p.team === activeTeamCode &&
            p.role !== 'DM' &&
            p.role !== 'Design Lead' &&
            p.role !== 'Head of Design'
        ),
        systemConfig
      ),
    [activePeople, activeTeamCode, systemConfig]
  );

  const qaEligibleDesigners = useMemo(
    () =>
      activeDesigners.filter(
        (p) =>
          systemConfig?.roles?.[p.role]?.canQA ?? ROLE_CONFIG[p.role]?.canQA
      ),
    [activeDesigners, systemConfig]
  );

  const otherTeamDesigners = useMemo(
    () =>
      sortPeopleByRoleOrder(
        activePeople.filter(
          (p) =>
            p.team !== activeTeamCode &&
            p.team !== 'ALL' &&
            p.role !== 'DM' &&
            p.role !== 'Design Lead' &&
            p.role !== 'Head of Design'
        ),
        systemConfig
      ),
    [activePeople, activeTeamCode, systemConfig]
  );

  const visibleLiveViewers = useMemo(() => {
    const list = Array.isArray(livePresenceUsers) ? livePresenceUsers : [];
    if (showHub) return list;
    return list.filter((u) => u.activeBoardId === activeBoardId);
  }, [livePresenceUsers, showHub, activeBoardId]);

  const handleSelectBoard = (nextBoardId) => {
    if (!boardsById[nextBoardId]) return;
    setActiveBoardId(nextBoardId);
    setShowHub(false);
    if (activeNav === 'admin') {
      setActiveNav('workload');
    }
    setAssignModal(null);
    setDayModal(null);
    setDeductionModal(null);
    setContentCheckModal(null);
    setQaPopup(null);
    setConfirmState(null);
  };

  const handleToggleDefaultBoard = (boardId) => {
    const nextVal = defaultBoardId === boardId ? '' : boardId;
    setDefaultBoardId(nextVal);
    try {
      if (nextVal) {
        localStorage.setItem(DEFAULT_BOARD_STORAGE_KEY, nextVal);
      } else {
        localStorage.removeItem(DEFAULT_BOARD_STORAGE_KEY);
      }
    } catch {
      // ignore storage restrictions
    }
    const meta = boardsMeta.find((b) => b.id === boardId);
    showToast(
      nextVal
        ? `${meta?.label || 'Board'} pinned as your default start screen.`
        : 'Default start board unpinned (you will see all boards on startup).'
    );
  };

  const rawAccent = resolveAccentTheme(teamSettings);
  const accent = useMemo(
    () => ({
      ...rawAccent,
      hex: inferAccentHex(rawAccent),
    }),
    [rawAccent]
  );

  const {
    currentMonthMeta,
    monthDays,
    getDayEffectiveDM,
    canManageDay,
    getDesignerDayInfo,
    monthlyMetrics,
    analyticsData,
    handleChangeMonthStep,
    handleSaveDayModal,
    handleDeleteDay,
    handleAdjustRows,
    handleAttendanceChange,
    handleAddDeduction,
    handleRemoveDeduction,
    handleToggleHalfDay,
    handleToggleTimer,
    handleToggleDone,
    handleConfirmContentCheck,
    handleMovePriority,
    handleToggleQAGroupDone,
    handleSaveAssignments,
    handleDeleteAssignment,
  } = useWorkloadActions({
    activeBoardId,
    selectedMonth,
    setSelectedMonth,
    days,
    setDays,
    assignments,
    setAssignments,
    setActivityLog,
    shiftSchedules,
    plannedAbsences,
    people,
    dmPerson,
    activeDesigners,
    loggedInUser: effectiveUser,
    canManageActiveBoard,
    systemConfig,
    setDayModal,
    setAssignModal,
    setContentCheckModal,
    setConfirmState,
    showToast,
  });

  const {
    handleUpdateAvatar,
    handleUpdateBestOrders,
    handleTransferDesigner,
    handleSwapDesigners,
    handleSavePerson,
    handleTogglePersonActive,
    handleManageLeadership,
    handleCreateBoard,
    handleImageFileUpload,
  } = useTeamActions({
    people,
    setPeople,
    boardsMeta,
    setBoardsMeta,
    boardsById,
    setBoardsById,
    activeBoardId,
    setActiveBoardId,
    activeTeamCode,
    setShowHub,
    systemConfig,
    latestWorkspaceRef,
    pushWorkspaceToCloudNow,
    showToast,
  });

  if (authChecking || cloudBooting) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex flex-col items-center justify-center gap-3 text-zinc-600 font-sans">
        <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
        <div className="text-xs font-semibold">
          {authChecking
            ? 'Checking Google session...'
            : 'Syncing live workspace from cloud...'}
        </div>
      </div>
    );
  }

  if (!authSession?.user) {
    return (
      <LoginScreen
        companyName={systemConfig?.companyName || '24Slides'}
        authError={authError}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-zinc-900 flex font-sans">
      <Sidebar
        showHub={showHub}
        setShowHub={setShowHub}
        activeNav={activeNav}
        setActiveNav={setActiveNav}
        isAnyLeadOrDM={isAnyLeadOrDM}
        teamSettings={teamSettings}
        activeTeamCode={activeTeamCode}
        accent={accent}
        boardsMeta={boardsMeta}
        activeBoardId={activeBoardId}
        defaultBoardId={defaultBoardId}
        activePeople={activePeople}
        loggedInUser={loggedInUser}
        isSuperAdminEmail={isSuperAdminEmail}
        systemConfig={systemConfig}
        currentAuthEmail={currentAuthEmail}
        onSelectBoard={handleSelectBoard}
        onToggleDefaultBoard={handleToggleDefaultBoard}
        liveViewers={visibleLiveViewers}
        onOpenProfile={setProfileModalId}
        onSignOut={handleSignOut}
        showToast={showToast}
        notifPrefs={notifPrefs}
        updateNotifPref={updateNotifPref}
        setSoundMode={setSoundMode}
        updateNotifSound={updateNotifSound}
        toggleDesktopNotif={toggleDesktopNotif}
        testNotifSound={testNotifSound}
      />

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 md:p-5 overflow-x-clip">
        <ViewErrorBoundary
          resetKey={`${showHub ? 'hub' : activeBoardId}-${activeNav}-${selectedMonth}`}
          onBackToWorkload={() => setActiveNav('workload')}
        >
          {showHub ? (
            <WorkspaceHub
              boardsMeta={boardsMeta}
              boardsById={boardsById}
              people={activePeople}
              defaultBoardId={defaultBoardId}
              loggedInUser={loggedInUser}
              systemConfig={systemConfig}
              onEnterBoard={handleSelectBoard}
              onToggleDefaultBoard={handleToggleDefaultBoard}
              onOpenProfile={(personId) =>
                personId && setProfileModalId(personId)
              }
            />
          ) : (
            <>
              {activeNav === 'workload' && (
                <WorkloadView
                  activeTeamCode={activeTeamCode}
                  teamSettings={teamSettings}
                  setTeamSettings={setTeamSettings}
                  currentMonthMeta={currentMonthMeta}
                  activeDesigners={activeDesigners}
                  monthlyMetrics={monthlyMetrics}
                  accent={accent}
                  monthDays={monthDays}
                  shiftSchedules={shiftSchedules}
                  selectedMonth={selectedMonth}
                  isDesignerRole={isDesignerRole}
                  myColFirst={myColFirst}
                  loggedInUser={effectiveUser}
                  isSuperAdminEmail={!isPreviewingDesigner && isSuperAdminEmail}
                  canManageActiveBoard={canManageActiveBoard}
                  viewAsEnabled={viewAsEnabled}
                  viewAsUserId={viewAsUserId}
                  setViewAsUserId={setViewAsUserId}
                  systemConfig={systemConfig}
                  setActiveNav={setActiveNav}
                  setProfileModalId={setProfileModalId}
                  setDayModal={setDayModal}
                  assignments={assignments}
                  people={people}
                  clients={clients}
                  getDayEffectiveDM={getDayEffectiveDM}
                  canManageDay={canManageDay}
                  getDesignerDayInfo={getDesignerDayInfo}
                  handleAdjustRows={handleAdjustRows}
                  handleDeleteDay={handleDeleteDay}
                  handleAttendanceChange={handleAttendanceChange}
                  handleMovePriority={handleMovePriority}
                  handleToggleTimer={handleToggleTimer}
                  handleToggleDone={handleToggleDone}
                  handleToggleHalfDay={handleToggleHalfDay}
                  handleToggleQAGroupDone={handleToggleQAGroupDone}
                  setAssignModal={setAssignModal}
                  setDeductionModal={setDeductionModal}
                  setQaPopup={setQaPopup}
                  activityCount={activityLog.length}
                  onOpenHistory={() => setHistoryDrawerOpen(true)}
                  showToast={showToast}
                  setSelectedMonth={setSelectedMonth}
                  handleChangeMonthStep={handleChangeMonthStep}
                  isLeadOrDM={canManageActiveBoard}
                  setMyColFirst={setMyColFirst}
                />
              )}
              {activeNav === 'analytics' && (
                <AnalyticsView
                  currentMonthMeta={currentMonthMeta}
                  selectedMonth={selectedMonth}
                  setSelectedMonth={setSelectedMonth}
                  analyticsData={analyticsData}
                  activeDesigners={activeDesigners}
                  days={days}
                  monthDays={monthDays}
                  assignments={assignments}
                  systemConfig={systemConfig}
                  accent={accent}
                  teamSettings={teamSettings}
                  setTeamSettings={setTeamSettings}
                  isLeadOrDM={canManageActiveBoard}
                  showToast={showToast}
                />
              )}
              {activeNav === 'shifts' && (
                <ShiftsView
                  shiftSchedules={shiftSchedules}
                  setShiftSchedules={setShiftSchedules}
                  holidays={holidays}
                  setHolidays={setHolidays}
                  plannedAbsences={plannedAbsences}
                  setPlannedAbsences={setPlannedAbsences}
                  activeDesigners={activeDesigners}
                  days={days}
                  setDays={setDays}
                  selectedMonth={selectedMonth}
                  setSelectedMonth={setSelectedMonth}
                  currentMonthMeta={currentMonthMeta}
                  monthDays={monthDays}
                  accent={accent}
                  isLeadOrDM={
                    canManageActiveBoard ||
                    ((effectiveUser?.role === 'ADM' ||
                      effectiveUser?.role === 'JADM') &&
                      (effectiveUser?.team === activeTeamCode ||
                        effectiveUser?.team === 'ALL'))
                  }
                  showToast={showToast}
                />
              )}
              {activeNav === 'team' && (
                <TeamView
                  teamName={teamSettings.teamName}
                  activeTeamCode={activeTeamCode}
                  teamSettings={teamSettings}
                  setTeamSettings={setTeamSettings}
                  boardsMeta={boardsMeta}
                  boardsById={boardsById}
                  people={people}
                  dmPerson={dmPerson}
                  activeDesigners={activeDesigners}
                  otherTeamDesigners={otherTeamDesigners}
                  systemConfig={systemConfig}
                  accent={accent}
                  isLeadOrDM={canManageActiveBoard}
                  isAdmin={isGlobalLead}
                  onTransferDesigner={handleTransferDesigner}
                  onSwapDesigners={handleSwapDesigners}
                  onSavePerson={handleSavePerson}
                  onTogglePersonActive={handleTogglePersonActive}
                  onManageLeadership={handleManageLeadership}
                  onCreateBoard={handleCreateBoard}
                  onOpenProfile={setProfileModalId}
                  showToast={showToast}
                />
              )}
              {activeNav === 'clients' && (
                <ClientsView
                  clients={clients}
                  setClients={setClients}
                  activeTeamCode={activeTeamCode}
                  activeDesigners={activeDesigners}
                  people={people}
                  boardsMeta={boardsMeta}
                  accent={accent}
                  isLeadOrDM={canManageActiveBoard}
                  showToast={showToast}
                />
              )}
              {activeNav === 'docs' && (
                <DocsView
                  docs={docs}
                  setDocs={setDocs}
                  activeTeamCode={activeTeamCode}
                  accent={accent}
                  isLeadOrDM={canManageActiveBoard}
                  showToast={showToast}
                />
              )}
              {activeNav === 'style' && (
                <StyleView
                  activeBoardId={activeBoardId}
                  teamSettings={teamSettings}
                  setTeamSettings={setTeamSettings}
                  onImageFileUpload={handleImageFileUpload}
                  isLeadOrDM={canManageActiveBoard}
                  showToast={showToast}
                />
              )}
              {activeNav === 'admin' && isAnyLeadOrDM && (
                <AdminView
                  systemConfig={systemConfig}
                  setSystemConfig={setSystemConfig}
                  people={people}
                  setPeople={setPeople}
                  boardsMeta={boardsMeta}
                  boardsById={boardsById}
                  accent={accent}
                  currentAuthEmail={currentAuthEmail}
                  onSwapDesigners={handleSwapDesigners}
                  onCreateBoard={handleCreateBoard}
                  showToast={showToast}
                />
              )}
            </>
          )}
        </ViewErrorBoundary>
      </main>

      {/* MODALS & POP-UPS */}
      {assignModal && (
        <AssignmentModal
          modal={assignModal}
          day={days.find((d) => d.id === assignModal.dayId)}
          activeDesigners={activeDesigners}
          qaEligibleDesigners={qaEligibleDesigners}
          effectiveDM={
            getDayEffectiveDM(days.find((d) => d.id === assignModal.dayId))
              .person
          }
          getDesignerDayInfo={getDesignerDayInfo}
          accent={accent}
          onClose={() => setAssignModal(null)}
          onSave={handleSaveAssignments}
          onDelete={handleDeleteAssignment}
        />
      )}

      {dayModal && (
        <DayDateModal
          modal={dayModal}
          selectedMonth={selectedMonth}
          monthDays={monthDays}
          holidays={holidays}
          accent={accent}
          onClose={() => setDayModal(null)}
          onSave={handleSaveDayModal}
        />
      )}

      {deductionModal && (
        <DeductionModal
          day={days.find((d) => d.id === deductionModal.dayId)}
          designer={people.find((p) => p.id === deductionModal.designerId)}
          canEdit={
            canManageDay(days.find((d) => d.id === deductionModal.dayId)) ||
            isBoardAdmOrJadm
          }
          systemConfig={systemConfig}
          accent={accent}
          onAdd={handleAddDeduction}
          onRemove={handleRemoveDeduction}
          onToggleHalfDay={handleToggleHalfDay}
          onClose={() => setDeductionModal(null)}
        />
      )}

      {contentCheckModal && (
        <ContentCheckModal
          modal={contentCheckModal}
          systemConfig={systemConfig}
          accent={accent}
          onConfirm={handleConfirmContentCheck}
          onClose={() => setContentCheckModal(null)}
        />
      )}

      {qaPopup && (
        <DelegatedQAPopup
          day={days.find((d) => d.id === qaPopup.dayId)}
          designer={people.find((p) => p.id === qaPopup.designerId)}
          items={assignments.filter(
            (a) =>
              a.dayId === qaPopup.dayId && a.qaOwnerId === qaPopup.designerId
          )}
          canApprove={
            loggedInUser?.id === qaPopup.designerId ||
            canManageDay(days.find((d) => d.id === qaPopup.dayId))
          }
          onToggleDone={handleToggleQAGroupDone}
          onClose={() => setQaPopup(null)}
        />
      )}

      {profileModalId && (
        <ProfileModal
          person={people.find((p) => p.id === profileModalId)}
          canEditPhoto={isGlobalLead || loggedInUser?.id === profileModalId}
          systemConfig={systemConfig}
          boardsMeta={boardsMeta}
          boardsById={boardsById}
          accent={accent}
          onUpdateAvatar={handleUpdateAvatar}
          onUpdateBestOrders={handleUpdateBestOrders}
          showToast={showToast}
          onClose={() => setProfileModalId(null)}
        />
      )}

      <ActivityLogDrawer
        open={historyDrawerOpen}
        onClose={() => setHistoryDrawerOpen(false)}
        teamName={teamSettings?.teamName || activeTeamCode}
        activityLog={activityLog}
        systemConfig={systemConfig}
        canManageHistory={canManageActiveBoard}
        onDeleteEntry={(entryId) => {
          setActivityLog((prev) =>
            (Array.isArray(prev) ? prev : []).filter((it) => it.id !== entryId)
          );
          showToast('History entry deleted.');
        }}
        onClearHistory={(categoryFilter) => {
          if (!categoryFilter || categoryFilter === 'ALL') {
            setActivityLog([]);
            showToast('Board history cleared.');
          } else {
            setActivityLog((prev) =>
              (Array.isArray(prev) ? prev : []).filter(
                (it) => it.category !== categoryFilter
              )
            );
            showToast('Filtered history entries cleared.');
          }
        }}
      />

      <ConfirmDialog
        confirmState={confirmState}
        onCancel={() => setConfirmState(null)}
      />

      <Toast message={toast} />
    </div>
  );
}