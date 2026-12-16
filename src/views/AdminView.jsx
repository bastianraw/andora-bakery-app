import React, { useState, useMemo } from 'react';
import {
  Shield,
  Sliders,
  Tags,
  Clock,
  RotateCcw,
  Plus,
  X,
  Check,
  Mail,
  Lock,
  Sparkles,
  Building2,
  ArrowUp,
  ArrowDown,
  ArrowRightLeft,
  LayoutGrid,
  Image as ImageIcon,
  Upload,
  Link2,
  Trash2,
  ExternalLink,
  Quote,
  Users,
} from 'lucide-react';
import {
  ACCENT_THEMES,
  DEFAULT_HUB_QUOTES,
  DEFAULT_ROLE_ORDER,
  DEFAULT_SYSTEM_CONFIG,
  ROLE_CONFIG,
  getEffectiveRoleOrder,
  sortPeopleByRoleOrder,
} from '../config/config';
import { compressImageFile } from '../utils/workspaceUtils';
import { Avatar } from '../components/common/Avatar';

export function AdminView({
  systemConfig = DEFAULT_SYSTEM_CONFIG,
  setSystemConfig,
  people = [],
  setPeople,
  boardsMeta = [],
  boardsById = {},
  accent = { hex: '#2563EB' },
  currentAuthEmail = '',
  onSwapDesigners,
  onCreateBoard,
  showToast,
}) {
  const teamHex = accent?.hex || '#2563EB';
  const [activeTab, setActiveTab] = useState('ROLES');

  // Inputs temporales para catálogos y dominios
  const [newProjType, setNewProjType] = useState('');
  const [newFbType, setNewFbType] = useState('');
  const [newClientType, setNewClientType] = useState('');
  const [newAttLabel, setNewAttLabel] = useState('');
  const [newAttIsOff, setNewAttIsOff] = useState(false);
  const [newAttDeductPct, setNewAttDeductPct] = useState(0);
  const [newDomain, setNewDomain] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [swapPersonAId, setSwapPersonAId] = useState('');
  const [swapPersonBId, setSwapPersonBId] = useState('');

  // Hub Appearance, Quotes & New Team states
  const hubImgInputRef = React.useRef(null);
  const [hubUnsplashUrl, setHubUnsplashUrl] = useState(() => {
    const u = String(systemConfig?.hubHeroImageUrl || '');
    return u.startsWith('http') ? u : '';
  });
  const [processingHubImg, setProcessingHubImg] = useState(false);
  const [newQuoteText, setNewQuoteText] = useState('');
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamAccent, setNewTeamAccent] = useState('indigo');
  const [newTeamDmId, setNewTeamDmId] = useState('');

  const roles = systemConfig?.roles || DEFAULT_SYSTEM_CONFIG.roles;
  const roleOrder = useMemo(
    () => getEffectiveRoleOrder(systemConfig),
    [systemConfig]
  );
  const pointWeights =
    systemConfig?.pointWeights || DEFAULT_SYSTEM_CONFIG.pointWeights;
  const shifts = systemConfig?.shifts || DEFAULT_SYSTEM_CONFIG.shifts;
  const projectTypes =
    systemConfig?.projectTypes || DEFAULT_SYSTEM_CONFIG.projectTypes;
  const DEFAULT_ATTENDANCE_LIST = [
    { value: 'AUTO', label: 'Auto (Shift)' },
    { value: 'WFO_1ST', label: 'WFO: 1st Shift' },
    { value: 'WFH_1ST', label: 'WFH: 1st Shift' },
    { value: 'WFH_2ND', label: 'WFH: 2nd Shift' },
    { value: 'SWITCH', label: 'SWITCH (Acting DM)' },
    { value: 'OFF_PERMISSION', label: 'OFF: Permission Leave' },
    { value: 'OFF_SICK', label: 'OFF: Sick Leave' },
    { value: 'OFF_VACATION', label: 'OFF: Vacation' },
  ];
  const attendanceOptions =
    Array.isArray(systemConfig?.attendanceOptions) &&
    systemConfig.attendanceOptions.length > 0
      ? systemConfig.attendanceOptions
      : DEFAULT_ATTENDANCE_LIST;

  const feedbackTypes =
    systemConfig?.feedbackTypes || DEFAULT_SYSTEM_CONFIG.feedbackTypes;
  const clientTypes =
    systemConfig?.clientTypes || DEFAULT_SYSTEM_CONFIG.clientTypes;
  const allowedDomains = systemConfig?.allowedDomains || ['24slides.com'];
  const adminEmails = systemConfig?.adminEmails || [];

  const DEFAULT_ADMIN_COPILOT_RULES = {
    prioritizeSeniorUrgent: true,
    neverExceedCapacity: true,
    balanceWorkloadEvenly: true,
    splitThresholdPts: 40,
    maxRdPerDesigner: 10,
    fuTargetMin: 8,
    fuTargetMax: 12,
    defaultGuidelines:
      'Split the order if it has more than 10 RD slides.\nNever exceed a designer\'s capacity.\nDistribute orders evenly so all designers have roughly the same workload.\nTarget 8–12 FU per designer (flexible, without exceeding capacity).',
  };

  const copilotRules = {
    ...DEFAULT_ADMIN_COPILOT_RULES,
    ...(systemConfig?.copilotRules || {}),
  };

  const updateCopilotRule = (field, value) => {
    setSystemConfig((prev) => ({
      ...prev,
      copilotRules: {
        ...DEFAULT_ADMIN_COPILOT_RULES,
        ...(prev.copilotRules || {}),
        [field]: value,
      },
    }));
  };

  const updateRoleField = (roleKey, field, value) => {
    setSystemConfig((prev) => ({
      ...prev,
      roles: {
        ...(prev.roles || DEFAULT_SYSTEM_CONFIG.roles),
        [roleKey]: {
          ...(prev.roles?.[roleKey] || DEFAULT_SYSTEM_CONFIG.roles[roleKey]),
          [field]: value,
        },
      },
    }));
  };

  // Mueve un puesto hacia arriba (-1) o hacia abajo (+1) en la jerarquía global
  const handleMoveRoleOrder = (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= roleOrder.length) return;

    const nextOrder = [...roleOrder];
    const temp = nextOrder[index];
    nextOrder[index] = nextOrder[targetIdx];
    nextOrder[targetIdx] = temp;

    setSystemConfig((prev) => ({
      ...prev,
      roleOrder: nextOrder,
    }));
  };

  const handleResetRoleOrderOnly = () => {
    setSystemConfig((prev) => ({
      ...prev,
      roleOrder: [...DEFAULT_ROLE_ORDER],
    }));
    showToast?.('Role hierarchy restored to official 1–8 order.');
  };

  const updatePointWeight = (key, val) => {
    const num = Math.max(0.25, Number(val) || 0);
    setSystemConfig((prev) => ({
      ...prev,
      pointWeights: {
        ...(prev.pointWeights || DEFAULT_SYSTEM_CONFIG.pointWeights),
        [key]: num,
      },
    }));
  };

  const updateShiftField = (shiftKey, field, value) => {
    setSystemConfig((prev) => ({
      ...prev,
      shifts: {
        ...(prev.shifts || DEFAULT_SYSTEM_CONFIG.shifts),
        [shiftKey]: {
          ...(prev.shifts?.[shiftKey] ||
            DEFAULT_SYSTEM_CONFIG.shifts[shiftKey]),
          [field]: value,
        },
      },
    }));
  };

  const handleUpdatePersonEmail = (personId, emailValue) => {
    const clean = emailValue.trim().toLowerCase();
    setPeople((prev) =>
      prev.map((p) => (p.id === personId ? { ...p, email: clean } : p))
    );
  };

  // Permite cambiar el puesto (incluyendo Head of Design) directamente desde el directorio global
  const handleUpdatePersonRole = (personId, nextRole) => {
    const target = people.find((p) => p.id === personId);
    if (!target) return;

    const isGlobalLeadership =
      nextRole === 'Head of Design' || nextRole === 'Design Lead';
    const fallbackBoard = boardsMeta[0]?.code || 'POLARIS';
    const nextTeam = isGlobalLeadership
      ? 'ALL'
      : target.team === 'ALL' || !target.team
      ? fallbackBoard
      : target.team;

    const cfg = roles[nextRole] || ROLE_CONFIG[nextRole] || {};
    const capNote =
      nextRole === 'Head of Design'
        ? 'Head of Design · Global Design Office Leadership.'
        : nextRole === 'Design Lead'
        ? 'Global Shift Planner · All Design Boards.'
        : nextRole === 'DM'
        ? `DM at ${nextTeam} · QA / Gestión.`
        : `${cfg.dailyCap ?? 60} pts/día · ${cfg.ptsPerHour ?? 9} pts/h · ${nextTeam}.`;

    setPeople((prev) =>
      prev.map((p) =>
        p.id === personId
          ? {
              ...p,
              role: nextRole,
              team: nextTeam,
              historyNote: capNote,
            }
          : p
      )
    );

    const displayRole = roles[nextRole]?.label || nextRole;
    showToast?.(
      `${target.fullName || target.name} is now ${displayRole} (${nextTeam}).`
    );
  };

  const handleUpdatePersonTeam = (personId, nextTeam) => {
    const target = people.find((p) => p.id === personId);
    if (!target) return;
    setPeople((prev) =>
      prev.map((p) => (p.id === personId ? { ...p, team: nextTeam } : p))
    );
    showToast?.(`${target.name} assigned to ${nextTeam}.`);
  };

  const handleAutoGenerateEmails = () => {
    const domain = allowedDomains[0] || '24slides.com';
    setPeople((prev) =>
      prev.map((p) => {
        if (p.email && p.email.trim()) return p;
        const slug = (p.name || 'user')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '.')
          .replace(/^\.+|\.+$/g, '');
        return { ...p, email: `${slug}@${domain}` };
      })
    );
    showToast?.(`Placeholder @${domain} emails generated for empty profiles.`);
  };

  const handleResetDefaults = () => {
    setSystemConfig({
      ...DEFAULT_SYSTEM_CONFIG,
      roleOrder: [...DEFAULT_ROLE_ORDER],
      adminEmails,
      allowedDomains,
    });
    showToast?.(
      'Role order, titles, points, shifts, and tags restored to factory defaults.'
    );
  };

  const filteredPeople = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const active = sortPeopleByRoleOrder(
      people.filter((p) => !p.inactive),
      systemConfig
    );
    if (!q) return active;
    return active.filter(
      (p) =>
        (p.name || '').toLowerCase().includes(q) ||
        (p.fullName || '').toLowerCase().includes(q) ||
        (p.email || '').toLowerCase().includes(q) ||
        (p.team || '').toLowerCase().includes(q) ||
        (p.role || '').toLowerCase().includes(q)
    );
  }, [people, memberSearch, systemConfig]);

  const isCustomOrder =
    JSON.stringify(roleOrder) !== JSON.stringify(DEFAULT_ROLE_ORDER);

  const tabs = [
    { id: 'HUB_TEAMS', label: 'Hub & Teams', icon: LayoutGrid },
    { id: 'ROLES', label: 'Roles & Capacities', icon: Sliders },
    { id: 'POINTS_SHIFTS', label: 'Points & Shifts', icon: Clock },
    { id: 'CATALOGS', label: 'Order Tags & Types', icon: Tags },
    { id: 'COPILOT', label: 'AI Copilot Rules', icon: Sparkles, beta: true },
    { id: 'ACCESS', label: 'Google Auth & Emails', icon: Lock },
  ];

  return (
    <div className="space-y-5">
      {/* CABECERA DEL BACK OFFICE */}
      <div className="bg-white rounded-2xl border border-zinc-200/90 p-5 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div
            style={{ backgroundColor: `${teamHex}16`, color: teamHex }}
            className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
          >
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold text-zinc-900 tracking-tight">
                Admin Panel & Back Office
              </h1>
              <span
                style={{ backgroundColor: teamHex }}
                className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full text-white"
              >
                Global Config
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Customize job hierarchy, titles, daily point targets, slide
              weights, shifts, and Google Workspace user mapping across all{' '}
              {boardsMeta.length} boards.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5 text-zinc-400" />
            Reset Business Rules
          </button>
        </div>
      </div>

      {/* BARRA DE SUB-PESTAÑAS */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 bg-white p-1.5 rounded-2xl border border-zinc-200/90 shadow-2xs">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                style={
                  active
                    ? { backgroundColor: teamHex, color: '#FFFFFF' }
                    : undefined
                }
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                  active ? 'shadow-2xs' : 'text-zinc-600 hover:bg-zinc-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                {t.beta && (
                  <span
                    className={`text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.2 rounded-full leading-none ${
                      active
                        ? 'bg-white/25 text-white'
                        : 'bg-indigo-100 text-indigo-700'
                    }`}
                  >
                    BETA
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 bg-white px-3.5 py-2 rounded-xl border border-zinc-200/80 text-xs">
          <Building2 className="w-3.5 h-3.5 text-zinc-400" />
          <span className="text-zinc-500 font-medium">Organization Name:</span>
          <input
            type="text"
            value={systemConfig?.companyName || '24Slides'}
            onChange={(e) =>
              setSystemConfig((prev) => ({
                ...prev,
                companyName: e.target.value,
              }))
            }
            className="font-bold text-zinc-900 border-b border-transparent hover:border-zinc-300 focus:border-zinc-900 focus:outline-none w-28"
          />
        </div>
      </div>

      {/* ================================================================ */}
      {/* TAB 0: HUB APPEARANCE, ROTATING QUOTES & ADD NEW TEAM            */}
      {/* ================================================================ */}
      {activeTab === 'HUB_TEAMS' && (() => {
        const currentHeroImg = (systemConfig?.hubHeroImageUrl || '').trim();
        const currentHeroTitle =
          (systemConfig?.hubHeroTitle || '').trim() ||
          'Asthra Dashboard';
        const currentQuotes =
          Array.isArray(systemConfig?.hubQuotes) &&
          systemConfig.hubQuotes.length > 0
            ? systemConfig.hubQuotes
            : DEFAULT_HUB_QUOTES;
        const activeCandidates = people.filter(
          (p) =>
            p.active !== false &&
            p.role !== 'Head of Design' &&
            p.role !== 'Design Lead'
        );

        const handleHubImageUpload = async (file) => {
          if (!file) return;
          setProcessingHubImg(true);
          try {
            const dataUrl = await compressImageFile(file, {
              maxWidth: 1600,
              maxHeight: 900,
              quality: 0.84,
            });
            setSystemConfig((prev) => ({
              ...prev,
              hubHeroImageUrl: dataUrl,
            }));
            setHubUnsplashUrl('');
            showToast?.('Hub hero image updated.');
          } catch {
            showToast?.('Could not read the selected image file.');
          } finally {
            setProcessingHubImg(false);
          }
        };

        const handleApplyHubUnsplash = (e) => {
          e?.preventDefault?.();
          const raw = hubUnsplashUrl.trim();
          if (!raw) return;
          const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
          if (
            normalized.includes('unsplash.com/photos/') &&
            !normalized.includes('images.unsplash.com')
          ) {
            showToast?.(
              'Tip: right-click the Unsplash photo and choose "Copy image address" (images.unsplash.com/...).'
            );
            return;
          }
          setSystemConfig((prev) => ({
            ...prev,
            hubHeroImageUrl: normalized,
          }));
          showToast?.('Hub Unsplash image applied.');
        };

        const handleAddQuote = (e) => {
          e?.preventDefault?.();
          const clean = newQuoteText.trim();
          if (!clean) return;
          setSystemConfig((prev) => ({
            ...prev,
            hubQuotes: [...currentQuotes, clean],
          }));
          setNewQuoteText('');
          showToast?.('Rotating phrase added to Hub.');
        };

        const handleUpdateQuote = (idxToUpdate, nextValue) => {
          const next = currentQuotes.map((item, i) =>
            i === idxToUpdate ? nextValue : item
          );
          setSystemConfig((prev) => ({
            ...prev,
            hubQuotes: next,
          }));
        };

        const handleRemoveQuote = (idxToRemove) => {
          const next = currentQuotes.filter((_, i) => i !== idxToRemove);
          setSystemConfig((prev) => ({
            ...prev,
            hubQuotes: next.length > 0 ? next : [...DEFAULT_HUB_QUOTES],
          }));
          showToast?.('Phrase removed.');
        };

        const handleCreateNewTeamSubmit = (e) => {
          e?.preventDefault?.();
          const cleanName = newTeamName.trim();
          if (!cleanName || typeof onCreateBoard !== 'function') return;
          onCreateBoard({
            name: cleanName,
            accentKey: newTeamAccent,
            initialDmId: newTeamDmId || undefined,
          });
          setNewTeamName('');
          setNewTeamDmId('');
        };

        return (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Izquierda: Hub Hero Image & Rotating Phrases */}
            <div className="xl:col-span-7 space-y-5">
              {/* Card 1: Hub Hero Image */}
              <div className="bg-white rounded-2xl border border-zinc-200/90 p-5 shadow-2xs space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-zinc-900">
                      Hub Hero Image &amp; Title Badge
                    </h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Upload a custom image or paste a direct Unsplash URL for
                      the top-right visual on the Hub.
                    </p>
                  </div>
                  <a
                    href="https://unsplash.com/s/photos/abstract-3d-light"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-zinc-600 hover:text-zinc-900 inline-flex items-center gap-1 shrink-0"
                  >
                    <span>Unsplash</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                {/* Live Mini Preview */}
                <div className="relative h-36 w-full rounded-2xl overflow-hidden border border-zinc-200/80 bg-gradient-to-br from-slate-50 via-indigo-50/70 to-sky-50">
                  {currentHeroImg ? (
                    <img
                      src={currentHeroImg}
                      alt={currentHeroTitle}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-zinc-400">
                      Default Abstract Light Artwork
                    </div>
                  )}
                  <div className="absolute left-3.5 bottom-3.5 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/85 backdrop-blur-md border border-white shadow-sm">
                    <span className="text-xs font-bold text-zinc-900">
                      {currentHeroTitle}
                    </span>
                  </div>
                </div>

                {/* Hero Badge Title */}
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Floating Badge Title
                  </label>
                  <input
                    type="text"
                    value={systemConfig?.hubHeroTitle ?? 'Asthra Dashboard'}
                    onChange={(e) =>
                      setSystemConfig((prev) => ({
                        ...prev,
                        hubHeroTitle: e.target.value,
                      }))
                    }
                    placeholder="Asthra Dashboard"
                    className="w-full text-xs border border-zinc-200 rounded-xl px-3 py-2 text-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/15"
                  />
                </div>

                {/* Upload & Remove Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={hubImgInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) handleHubImageUpload(file);
                    }}
                  />
                  <button
                    type="button"
                    disabled={processingHubImg}
                    onClick={() => hubImgInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-800 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {currentHeroImg ? 'Change Hub Image' : 'Upload Hub Image'}
                    </span>
                  </button>

                  {currentHeroImg && (
                    <button
                      type="button"
                      onClick={() => {
                        setSystemConfig((prev) => ({
                          ...prev,
                          hubHeroImageUrl: '',
                        }));
                        setHubUnsplashUrl('');
                        showToast?.('Hub image reset to default artwork.');
                      }}
                      className="px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Use Default</span>
                    </button>
                  )}
                </div>

                {/* Unsplash URL Form */}
                <form
                  onSubmit={handleApplyHubUnsplash}
                  className="flex items-center gap-2"
                >
                  <div className="relative flex-1 min-w-0">
                    <Link2 className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={hubUnsplashUrl}
                      onChange={(e) => setHubUnsplashUrl(e.target.value)}
                      placeholder="Paste Unsplash image URL (images.unsplash.com/...)"
                      className="w-full text-xs border border-zinc-200 rounded-xl pl-8 pr-3 py-2 text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900/15"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!hubUnsplashUrl.trim()}
                    className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-700 text-white text-xs font-semibold disabled:opacity-40 transition-colors shrink-0"
                  >
                    Apply URL
                  </button>
                </form>
              </div>

              {/* Card 2: Hub Greeting Subtitle & Rotating Phrases */}
              <div className="bg-white rounded-2xl border border-zinc-200/90 p-5 shadow-2xs space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-zinc-900 inline-flex items-center gap-1.5">
                      <Quote className="w-4 h-4 text-zinc-400" />
                      <span>Hub Greeting &amp; Rotating Phrases</span>
                    </h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Customize the greeting second line and edit the phrases
                      shown below it. Leave a single phrase if you want it fixed.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSystemConfig((prev) => ({
                        ...prev,
                        hubGreetingSubtitle: 'Here’s today’s orders.',
                        hubQuotes: [...DEFAULT_HUB_QUOTES],
                      }));
                      showToast?.('Default Hub greeting and phrases restored.');
                    }}
                    className="text-[11px] font-semibold text-zinc-500 hover:text-zinc-900 inline-flex items-center gap-1 shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>

                {/* Greeting Second Line ("Here's today's orders.") */}
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Greeting Second Line (below “Hey, [Name]!”)
                  </label>
                  <input
                    type="text"
                    value={
                      systemConfig?.hubGreetingSubtitle ??
                      'Here’s today’s orders.'
                    }
                    onChange={(e) =>
                      setSystemConfig((prev) => ({
                        ...prev,
                        hubGreetingSubtitle: e.target.value,
                      }))
                    }
                    placeholder="Here’s today’s orders."
                    className="w-full text-xs border border-zinc-200 rounded-xl px-3 py-2 text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900/15"
                  />
                </div>

                {/* Inline Editable Phrases */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-zinc-700">
                    Subtitle / Rotating Phrases ({currentQuotes.length})
                  </label>
                  {currentQuotes.map((qText, qIdx) => (
                    <div
                      key={qIdx}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={qText}
                        onChange={(e) =>
                          handleUpdateQuote(qIdx, e.target.value)
                        }
                        placeholder="Write phrase..."
                        className="flex-1 text-xs border border-zinc-200/80 bg-zinc-50/70 focus:bg-white rounded-xl px-3 py-2 text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900/15 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveQuote(qIdx)}
                        className="p-2 rounded-xl text-zinc-400 hover:text-rose-600 hover:bg-rose-50 shrink-0 transition-colors"
                        title="Remove phrase"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleAddQuote}
                  className="flex items-center gap-2 pt-1"
                >
                  <input
                    type="text"
                    value={newQuoteText}
                    onChange={(e) => setNewQuoteText(e.target.value)}
                    placeholder="Add another rotating phrase for the Hub..."
                    className="flex-1 text-xs border border-zinc-200 rounded-xl px-3 py-2 text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900/15"
                  />
                  <button
                    type="submit"
                    disabled={!newQuoteText.trim()}
                    style={{ backgroundColor: teamHex }}
                    className="px-3.5 py-2 rounded-xl text-white text-xs font-semibold hover:opacity-90 disabled:opacity-40 inline-flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </form>
              </div>
            </div>

            {/* Derecha: Add New Team & Existing Teams List */}
            <div className="xl:col-span-5 space-y-5">
              <div className="bg-white rounded-2xl border border-zinc-200/90 p-5 shadow-2xs space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-zinc-900 inline-flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-zinc-400" />
                    <span>Add New Design Team</span>
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Creates a new team board instantly in the Hub and Sidebar
                    with horizontal drag support.
                  </p>
                </div>

                <form
                  onSubmit={handleCreateNewTeamSubmit}
                  className="space-y-3.5"
                >
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Team Code / Name
                    </label>
                    <input
                      type="text"
                      value={newTeamName}
                      onChange={(e) => setNewTeamName(e.target.value)}
                      placeholder="e.g. NOVA, ORION, APEX"
                      className="w-full text-xs border border-zinc-200 rounded-xl px-3 py-2 text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900/15"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      Team Accent Color
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {Object.entries(ACCENT_THEMES).map(([key, item]) => {
                        const selected = newTeamAccent === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setNewTeamAccent(key)}
                            className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all ${
                              selected
                                ? 'border-zinc-900 bg-zinc-50 text-zinc-900 ring-1 ring-zinc-900'
                                : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300'
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/10 shrink-0"
                              style={{ backgroundColor: item.hex }}
                            />
                            <span>{item.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Initial Design Manager (optional)
                    </label>
                    <select
                      value={newTeamDmId}
                      onChange={(e) => setNewTeamDmId(e.target.value)}
                      className="w-full text-xs border border-zinc-200 rounded-xl px-3 py-2 bg-white text-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-900/15"
                    >
                      <option value="">Assign later in Team View</option>
                      {activeCandidates.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.fullName || p.name} ({p.team} · {p.role})
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={
                      !newTeamName.trim() || typeof onCreateBoard !== 'function'
                    }
                    style={{ backgroundColor: teamHex }}
                    className="w-full py-2.5 rounded-xl text-white text-xs font-semibold hover:opacity-90 disabled:opacity-40 inline-flex items-center justify-center gap-1.5 transition-opacity shadow-xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create New Team Board</span>
                  </button>
                </form>

                {/* Active Boards Summary */}
                <div className="pt-3 border-t border-zinc-100 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Active Team Boards ({boardsMeta.length})
                  </div>
                  <div className="space-y-1.5">
                    {boardsMeta.map((b) => {
                      const bSettings = boardsById?.[b.id]?.teamSettings || {};
                      const bCount = people.filter(
                        (p) => p.active !== false && p.team === b.code
                      ).length;
                      const bHex =
                        ACCENT_THEMES[bSettings.accentKey]?.hex || '#2563EB';
                      return (
                        <div
                          key={b.id}
                          className="flex items-center justify-between px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200/70 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: bHex }}
                            />
                            <span className="font-bold text-zinc-900 truncate">
                              {bSettings.teamName || `${b.label} Team`}
                            </span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-zinc-200 text-zinc-500">
                              {b.code}
                            </span>
                          </div>
                          <span className="text-[11px] font-medium text-zinc-500 inline-flex items-center gap-1 tabular-nums shrink-0">
                            <Users className="w-3 h-3 text-zinc-400" />
                            {bCount}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Module Visibility / Pilot Feature Flags */}
            <div className="bg-white rounded-2xl border border-zinc-200/90 p-5 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    Visible Modules (Pilot Scope)
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Turn optional tabs on or off across the Sidebar. Disabled modules stay safely on hold without losing any data.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  {
                    id: 'team',
                    label: 'Team & Profiles',
                    desc: 'Designer directory, photos, bios & individual profiles.',
                  },
                  {
                    id: 'clients',
                    label: 'Key Clients',
                    desc: 'Brand DNA, HEX colors, watchouts & stakeholders.',
                  },
                  {
                    id: 'docs',
                    label: 'Team Docs',
                    desc: 'Protocols, 14 Gold Design Rules & templates vault.',
                  },
                ].map((mod) => {
                  const isEnabled =
                    systemConfig?.enabledModules?.[mod.id] !== false;
                  return (
                    <div
                      key={mod.id}
                      className={`p-3.5 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                        isEnabled
                          ? 'bg-white border-zinc-200/90'
                          : 'bg-zinc-50/80 border-zinc-200/60 opacity-75'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-zinc-900">
                            {mod.label}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                              isEnabled
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-zinc-200/80 text-zinc-500'
                            }`}
                          >
                            {isEnabled ? 'Active' : 'On Hold'}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 mt-1 leading-snug">
                          {mod.desc}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={isEnabled}
                        onClick={() => {
                          setSystemConfig((prev) => ({
                            ...prev,
                            enabledModules: {
                              team: true,
                              clients: true,
                              docs: true,
                              ...(prev?.enabledModules || {}),
                              [mod.id]: !isEnabled,
                            },
                          }));
                          showToast?.(
                            !isEnabled
                              ? `${mod.label} enabled in Sidebar.`
                              : `${mod.label} hidden (put on hold).`
                          );
                        }}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors mt-0.5 ${
                          isEnabled ? 'bg-blue-600' : 'bg-zinc-300'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform mt-0.5 ${
                            isEnabled ? 'translate-x-4.5' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================================================================ */}
      {/* TAB 1: ROLES, HIERARCHY ORDER & CAPACITIES                       */}
      {/* ================================================================ */}
      {activeTab === 'ROLES' && (
        <div className="bg-white rounded-2xl border border-zinc-200/90 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-zinc-900">
                Role Hierarchy, Titles, Daily Point Targets & Permissions
              </h2>
              <p className="text-xs text-zinc-500">
                Use the ↑ / ↓ arrows to reorder positions at any time. Column
                order in Daily Workload &amp; Analytics updates automatically.
              </p>
            </div>

            {isCustomOrder && (
              <button
                type="button"
                onClick={handleResetRoleOrderOnly}
                className="px-3 py-1.5 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-700 inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3 h-3 text-zinc-400" />
                Reset Order (1–8)
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-zinc-50/80 border-b border-zinc-200 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  <th className="px-4 py-3 w-24">Order</th>
                  <th className="px-4 py-3">Internal Tier Key</th>
                  <th className="px-4 py-3">Visible Display Title</th>
                  <th className="px-4 py-3 text-center">Daily Target (pts)</th>
                  <th className="px-4 py-3 text-center">
                    Hourly Deduction (pts/h)
                  </th>
                  <th className="px-4 py-3 text-center">Can Delegated QA</th>
                  <th className="px-5 py-3 text-center">Can SWITCH (Act DM)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {roleOrder.map((roleKey, idx) => {
                  const cfg =
                    roles[roleKey] || DEFAULT_SYSTEM_CONFIG.roles[roleKey] || {};
                  const isLeadership =
                    roleKey === 'Head of Design' ||
                    roleKey === 'Design Lead' ||
                    roleKey === 'DM';

                  return (
                    <tr
                      key={roleKey}
                      className="hover:bg-zinc-50/60 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="w-5 text-[11px] font-bold text-zinc-400 tabular-nums">
                            #{idx + 1}
                          </span>
                          <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-white overflow-hidden">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveRoleOrder(idx, -1)}
                              className="p-1 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 disabled:opacity-25 disabled:hover:bg-white transition-colors"
                              title="Move role up"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === roleOrder.length - 1}
                              onClick={() => handleMoveRoleOrder(idx, 1)}
                              className="p-1 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 border-l border-zinc-200 disabled:opacity-25 disabled:hover:bg-white transition-colors"
                              title="Move role down"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 font-mono text-[11px] font-semibold text-zinc-500">
                        {roleKey}
                      </td>

                      <td className="px-4 py-3">
                        <input
                          type="text"
                          value={cfg.label ?? roleKey}
                          onChange={(e) =>
                            updateRoleField(roleKey, 'label', e.target.value)
                          }
                          className="w-52 border border-zinc-200 rounded-xl px-3 py-1.5 font-bold text-zinc-900 focus:outline-none focus:border-zinc-400"
                        />
                      </td>

                      <td className="px-4 py-3 text-center">
                        {isLeadership ? (
                          <span className="text-[11px] text-zinc-400 italic">
                            Leadership (0 pts)
                          </span>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            max="300"
                            value={cfg.dailyCap ?? 60}
                            onChange={(e) =>
                              updateRoleField(
                                roleKey,
                                'dailyCap',
                                Number(e.target.value)
                              )
                            }
                            className="w-20 text-center border border-zinc-200 rounded-xl px-2.5 py-1.5 font-bold tabular-nums text-zinc-900"
                          />
                        )}
                      </td>

                      <td className="px-4 py-3 text-center">
                        {isLeadership ? (
                          <span className="text-zinc-300">—</span>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            max="50"
                            step="0.5"
                            value={cfg.ptsPerHour ?? 9}
                            onChange={(e) =>
                              updateRoleField(
                                roleKey,
                                'ptsPerHour',
                                Number(e.target.value)
                              )
                            }
                            className="w-20 text-center border border-zinc-200 rounded-xl px-2.5 py-1.5 font-semibold tabular-nums text-zinc-700"
                          />
                        )}
                      </td>

                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(cfg.canQA)}
                          disabled={isLeadership}
                          onChange={(e) =>
                            updateRoleField(roleKey, 'canQA', e.target.checked)
                          }
                          className="w-4 h-4 rounded border-zinc-300 cursor-pointer accent-zinc-900"
                        />
                      </td>

                      <td className="px-5 py-3 text-center">
                        {isLeadership ? (
                          <span className="text-zinc-300">—</span>
                        ) : (
                          <input
                            type="checkbox"
                            checked={Boolean(cfg.canSwitch)}
                            onChange={(e) =>
                              updateRoleField(
                                roleKey,
                                'canSwitch',
                                e.target.checked
                              )
                            }
                            className="w-4 h-4 rounded border-zinc-300 cursor-pointer accent-zinc-900"
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 2: POINTS & SHIFTS                                           */}
      {/* ================================================================ */}
      {activeTab === 'POINTS_SHIFTS' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-zinc-200/90 p-5 shadow-2xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-zinc-900">
                Slide Treatment Point Multipliers (FU / RD / RW)
              </h3>
              <p className="text-xs text-zinc-500">
                Controls how many points each slide generates in Daily Workload
                and Monthly Analytics.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {[
                {
                  key: 'fu',
                  code: 'FU',
                  desc: 'Fix Up / Brush Up',
                  defaultVal: 1,
                },
                {
                  key: 'rd',
                  code: 'RD',
                  desc: 'Redesign / Visual',
                  defaultVal: 4,
                },
                {
                  key: 'rw',
                  code: 'RW',
                  desc: 'Redraw / Complex',
                  defaultVal: 8,
                },
              ].map((item) => (
                <div
                  key={item.key}
                  className="p-4 rounded-2xl border border-zinc-200 bg-zinc-50/60 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span
                      style={{
                        backgroundColor: `${teamHex}16`,
                        color: teamHex,
                      }}
                      className="text-xs font-extrabold px-2 py-0.5 rounded-md"
                    >
                      {item.code}
                    </span>
                    <span className="text-[10px] text-zinc-400">pts/slide</span>
                  </div>
                  <input
                    type="number"
                    step="0.25"
                    min="0.25"
                    value={pointWeights[item.key] ?? item.defaultVal}
                    onChange={(e) =>
                      updatePointWeight(item.key, e.target.value)
                    }
                    className="w-full text-lg font-extrabold text-zinc-900 bg-white border border-zinc-200 rounded-xl px-3 py-1.5 tabular-nums"
                  />
                  <div className="text-[11px] text-zinc-500">{item.desc}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-zinc-200/90 p-5 shadow-2xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-zinc-900">
                Official Team Shifts & Schedules
              </h3>
              <p className="text-xs text-zinc-500">
                Customize shift names and working hours shown in Shifts &
                Calendar and attendance dropdowns.
              </p>
            </div>

            <div className="space-y-3">
              {['1st', '2nd'].map((shKey) => {
                const sh = shifts[shKey] || {};
                return (
                  <div
                    key={shKey}
                    className="p-3.5 rounded-2xl border border-zinc-200 bg-zinc-50/50 grid grid-cols-1 sm:grid-cols-2 gap-3"
                  >
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-zinc-600">
                        {shKey} Shift Display Name
                      </label>
                      <input
                        type="text"
                        value={sh.label || ''}
                        onChange={(e) =>
                          updateShiftField(shKey, 'label', e.target.value)
                        }
                        className="w-full text-xs font-bold border border-zinc-200 bg-white rounded-xl px-3 py-2"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-zinc-600">
                        Working Hours Text
                      </label>
                      <input
                        type="text"
                        value={sh.hours || ''}
                        onChange={(e) =>
                          updateShiftField(shKey, 'hours', e.target.value)
                        }
                        placeholder="e.g. 09:00–17:00"
                        className="w-full text-xs font-mono border border-zinc-200 bg-white rounded-xl px-3 py-2"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'POINTS_SHIFTS' && (
        <div className="bg-white rounded-2xl border border-zinc-200/90 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-zinc-900">
                Daily Attendance &amp; Leave Dropdown Options (
                {attendanceOptions.length})
              </h3>
              <p className="text-xs text-zinc-500">
                Customize the options shown in each designer&apos;s attendance
                dropdown on Daily Workload. Options marked as{' '}
                <strong>OFF</strong> automatically set daily target to 0 pts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSystemConfig((prev) => ({
                  ...prev,
                  attendanceOptions: [...DEFAULT_ATTENDANCE_LIST],
                }));
                showToast?.('Attendance dropdown options restored to defaults.');
              }}
              className="px-3 py-1.5 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-700 inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3 h-3 text-zinc-400" />
              Reset Options
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cleanLabel = newAttLabel.trim();
              if (!cleanLabel) return;
              const slug = cleanLabel
                .toUpperCase()
                .replace(/[^A-Z0-9]+/g, '_')
                .replace(/^_+|_+$/g, '');
              const pct = newAttIsOff
                ? 100
                : Math.min(100, Math.max(0, Number(newAttDeductPct) || 0));
              const val =
                newAttIsOff || pct >= 100
                  ? slug.startsWith('OFF_')
                    ? slug
                    : `OFF_${slug}`
                  : slug;
              if (attendanceOptions.some((o) => o.value === val)) return;
              setSystemConfig((prev) => ({
                ...prev,
                attendanceOptions: [
                  ...attendanceOptions,
                  { value: val, label: cleanLabel, deductPct: pct },
                ],
              }));
              setNewAttLabel('');
              setNewAttIsOff(false);
              setNewAttDeductPct(0);
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              value={newAttLabel}
              onChange={(e) => setNewAttLabel(e.target.value)}
              placeholder="New option label (e.g. Half-Day Birthday or OFF: Maternity Leave)..."
              className="flex-1 min-w-[220px] text-xs border border-zinc-200 rounded-xl px-3 py-2 font-medium"
            />
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 px-2.5 py-1.5 rounded-xl border border-zinc-200 bg-zinc-50">
              <span className="text-[11px] text-zinc-500">Deduct:</span>
              <input
                type="number"
                min="0"
                max="100"
                step="5"
                disabled={newAttIsOff}
                value={newAttIsOff ? 100 : newAttDeductPct}
                onChange={(e) =>
                  setNewAttDeductPct(
                    Math.min(100, Math.max(0, Number(e.target.value) || 0))
                  )
                }
                className="w-14 text-center text-xs font-bold bg-white border border-zinc-200 rounded-lg px-1.5 py-1 tabular-nums disabled:bg-zinc-100 disabled:text-zinc-400"
              />
              <span className="text-[11px] text-zinc-500">%</span>
            </div>
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 px-2.5 py-2 rounded-xl border border-zinc-200 bg-zinc-50 cursor-pointer">
              <input
                type="checkbox"
                checked={newAttIsOff}
                onChange={(e) => {
                  setNewAttIsOff(e.target.checked);
                  if (e.target.checked) setNewAttDeductPct(100);
                  else if (newAttDeductPct === 100) setNewAttDeductPct(0);
                }}
                className="w-3.5 h-3.5 rounded border-zinc-300"
              />
              <span>Counts as OFF (0 pts)</span>
            </label>
            <button
              type="submit"
              style={{ backgroundColor: teamHex }}
              className="px-3.5 py-2 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Option
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {attendanceOptions.map((opt) => {
              const isProtected = opt.value === 'AUTO' || opt.value === 'SWITCH';
              const isOff =
                String(opt.value || '').startsWith('OFF') ||
                Number(opt.deductPct) >= 100;
              const pct = isOff
                ? 100
                : Math.min(100, Math.max(0, Number(opt.deductPct) || 0));
              return (
                <div
                  key={opt.value}
                  className="flex items-center gap-2 p-2.5 rounded-xl border border-zinc-200 bg-zinc-50/50"
                >
                  <span
                    className={`text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0 ${
                      isOff
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : opt.value === 'SWITCH'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : pct > 0
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    {isOff
                      ? 'OFF'
                      : opt.value === 'SWITCH'
                      ? 'DM'
                      : pct > 0
                      ? `−${pct}%`
                      : 'WORK'}
                  </span>
                  <input
                    type="text"
                    value={opt.label}
                    disabled={opt.value === 'AUTO'}
                    onChange={(e) =>
                      setSystemConfig((prev) => ({
                        ...prev,
                        attendanceOptions: attendanceOptions.map((item) =>
                          item.value === opt.value
                            ? { ...item, label: e.target.value }
                            : item
                        ),
                      }))
                    }
                    className="flex-1 min-w-0 text-xs font-semibold text-zinc-800 bg-white border border-zinc-200 rounded-lg px-2.5 py-1.5 disabled:bg-zinc-100 disabled:text-zinc-500"
                  />
                  {!isProtected && (
                    <div
                      className="inline-flex items-center gap-1 shrink-0"
                      title="Percentage of daily target points deducted"
                    >
                      <span className="text-[10px] font-semibold text-zinc-400">
                        −
                      </span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="5"
                        disabled={String(opt.value || '').startsWith('OFF')}
                        value={pct}
                        onChange={(e) => {
                          const nextPct = Math.min(
                            100,
                            Math.max(0, Number(e.target.value) || 0)
                          );
                          setSystemConfig((prev) => ({
                            ...prev,
                            attendanceOptions: attendanceOptions.map((item) =>
                              item.value === opt.value
                                ? { ...item, deductPct: nextPct }
                                : item
                            ),
                          }));
                        }}
                        className="w-12 text-center text-xs font-bold text-zinc-800 bg-white border border-zinc-200 rounded-lg px-1 py-1 tabular-nums disabled:bg-zinc-100 disabled:text-zinc-400"
                      />
                      <span className="text-[10px] font-semibold text-zinc-400">
                        %
                      </span>
                    </div>
                  )}
                  {!isProtected && (
                    <button
                      type="button"
                      onClick={() =>
                        setSystemConfig((prev) => ({
                          ...prev,
                          attendanceOptions: attendanceOptions.filter(
                            (item) => item.value !== opt.value
                          ),
                        }))
                      }
                      className="p-1 text-zinc-400 hover:text-rose-600 shrink-0"
                      title="Remove option"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 3: ORDER TAGS & CATALOGS                                     */}
      {/* ================================================================ */}
      {activeTab === 'CATALOGS' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-zinc-200/90 p-5 shadow-2xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-zinc-900">
                Project Order Tags ({projectTypes.length})
              </h3>
              <p className="text-xs text-zinc-500">
                Options available when assigning a new order in Daily Workload.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = newProjType.trim().toUpperCase();
                if (!clean || projectTypes.includes(clean)) return;
                setSystemConfig((prev) => ({
                  ...prev,
                  projectTypes: [...projectTypes, clean],
                }));
                setNewProjType('');
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={newProjType}
                onChange={(e) => setNewProjType(e.target.value)}
                placeholder="New project tag (e.g. VIP RUSH)..."
                className="flex-1 text-xs border border-zinc-200 rounded-xl px-3 py-2 uppercase font-semibold"
              />
              <button
                type="submit"
                style={{ backgroundColor: teamHex }}
                className="px-3.5 py-2 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              {projectTypes.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-100 text-zinc-800 text-xs font-bold border border-zinc-200"
                >
                  {tag}
                  {projectTypes.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSystemConfig((prev) => ({
                          ...prev,
                          projectTypes: projectTypes.filter((t) => t !== tag),
                        }))
                      }
                      className="text-zinc-400 hover:text-rose-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-zinc-200/90 p-5 shadow-2xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-zinc-900">
                Feedback Categories ({feedbackTypes.length})
              </h3>
              <p className="text-xs text-zinc-500">
                Categories available in the Feedback section of Daily Workload.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = newFbType.trim();
                if (!clean || feedbackTypes.includes(clean)) return;
                setSystemConfig((prev) => ({
                  ...prev,
                  feedbackTypes: [...feedbackTypes, clean],
                }));
                setNewFbType('');
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={newFbType}
                onChange={(e) => setNewFbType(e.target.value)}
                placeholder="New feedback tag (e.g. Client Restructure)..."
                className="flex-1 text-xs border border-zinc-200 rounded-xl px-3 py-2 font-semibold"
              />
              <button
                type="submit"
                style={{ backgroundColor: teamHex }}
                className="px-3.5 py-2 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              {feedbackTypes.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-100 text-zinc-800 text-xs font-bold border border-zinc-200"
                >
                  {tag}
                  {feedbackTypes.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSystemConfig((prev) => ({
                          ...prev,
                          feedbackTypes: feedbackTypes.filter((t) => t !== tag),
                        }))
                      }
                      className="text-zinc-400 hover:text-rose-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-zinc-200/90 p-5 shadow-2xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-zinc-900">
                Client Types ({clientTypes.length})
              </h3>
              <p className="text-xs text-zinc-500">
                Categories available when creating or editing clients in Clients View.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = newClientType.trim();
                if (!clean || clientTypes.includes(clean)) return;
                setSystemConfig((prev) => ({
                  ...prev,
                  clientTypes: [...clientTypes, clean],
                }));
                setNewClientType('');
              }}
              className="flex items-center gap-2 max-w-md"
            >
              <input
                type="text"
                value={newClientType}
                onChange={(e) => setNewClientType(e.target.value)}
                placeholder="New client type (e.g. Agency Partner)..."
                className="flex-1 text-xs border border-zinc-200 rounded-xl px-3 py-2 font-semibold"
              />
              <button
                type="submit"
                style={{ backgroundColor: teamHex }}
                className="px-3.5 py-2 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              {clientTypes.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-100 text-zinc-800 text-xs font-bold border border-zinc-200"
                >
                  {tag}
                  {clientTypes.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSystemConfig((prev) => ({
                          ...prev,
                          clientTypes: clientTypes.filter((t) => t !== tag),
                        }))
                      }
                      className="text-zinc-400 hover:text-rose-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB: AI COPILOT RULES (BETA)                                     */}
      {/* ================================================================ */}
      {activeTab === 'COPILOT' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-zinc-200/90 p-5 shadow-2xs space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-zinc-100">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-200/80 text-indigo-600 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-zinc-900">
                      AI Copilot Global Assignment Rules
                    </h2>
                    <span className="text-[9.5px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 border border-indigo-200">
                      BETA
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 mt-0.5 max-w-2xl">
                    Define the default operational rules used by Copilot across
                    all boards. Contract Owners from <strong>Clients</strong>{' '}
                    always take Priority #1, while <strong>NOF</strong> and{' '}
                    <strong>Decide Treatment</strong> remain locked for manual
                    DM review.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSystemConfig((prev) => ({
                    ...prev,
                    copilotRules: { ...DEFAULT_ADMIN_COPILOT_RULES },
                  }));
                  showToast?.('Copilot rules restored to defaults.');
                }}
                className="px-3 py-1.5 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-700 inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3 h-3 text-zinc-400" />
                Reset Copilot Rules
              </button>
            </div>

            {/* Guardrails & Distribution Toggles */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="p-3.5 rounded-2xl border border-zinc-200 bg-zinc-50/60 hover:bg-zinc-50 cursor-pointer flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={Boolean(copilotRules.neverExceedCapacity)}
                  onChange={(e) =>
                    updateCopilotRule('neverExceedCapacity', e.target.checked)
                  }
                  className="mt-0.5 w-4 h-4 rounded border-zinc-300 accent-indigo-600"
                />
                <div>
                  <div className="text-xs font-bold text-zinc-900">
                    Never exceed daily capacity
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    Prevents Copilot from suggesting assignments that push any
                    designer over their daily point target.
                  </div>
                </div>
              </label>

              <label className="p-3.5 rounded-2xl border border-zinc-200 bg-zinc-50/60 hover:bg-zinc-50 cursor-pointer flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={Boolean(copilotRules.balanceWorkloadEvenly)}
                  onChange={(e) =>
                    updateCopilotRule('balanceWorkloadEvenly', e.target.checked)
                  }
                  className="mt-0.5 w-4 h-4 rounded border-zinc-300 accent-indigo-600"
                />
                <div>
                  <div className="text-xs font-bold text-zinc-900">
                    Distribute workload evenly
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    Avoids filling one designer to 100% first; prioritizes team
                    members with higher remaining capacity ratio.
                  </div>
                </div>
              </label>

              <label className="p-3.5 rounded-2xl border border-zinc-200 bg-zinc-50/60 hover:bg-zinc-50 cursor-pointer flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={Boolean(copilotRules.prioritizeSeniorUrgent)}
                  onChange={(e) =>
                    updateCopilotRule(
                      'prioritizeSeniorUrgent',
                      e.target.checked
                    )
                  }
                  className="mt-0.5 w-4 h-4 rounded border-zinc-300 accent-indigo-600"
                />
                <div>
                  <div className="text-xs font-bold text-zinc-900">
                    Senior / JADM on Urgent &amp; High
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    Gives priority weighting to Senior Designers and JADMs when
                    deadlines are Urgent or High.
                  </div>
                </div>
              </label>
            </div>

            {/* Numeric Split Thresholds */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-4 rounded-2xl border border-zinc-200 bg-zinc-50/50 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-900">
                    Split if RD slides exceed
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                    RD Rule
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={copilotRules.maxRdPerDesigner ?? 10}
                    onChange={(e) =>
                      updateCopilotRule(
                        'maxRdPerDesigner',
                        Math.max(1, Number(e.target.value) || 10)
                      )
                    }
                    className="w-24 text-base font-extrabold text-zinc-900 bg-white border border-zinc-200 rounded-xl px-3 py-1.5 tabular-nums"
                  />
                  <span className="text-xs text-zinc-500 font-medium">
                    RD slides / designer
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500">
                  Orders with more RD slides than this threshold are split
                  across multiple designers.
                </p>
              </div>

              <div className="p-4 rounded-2xl border border-zinc-200 bg-zinc-50/50 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-900">
                    Target FU per designer
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                    Flexible
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={copilotRules.fuTargetMin ?? 8}
                    onChange={(e) =>
                      updateCopilotRule(
                        'fuTargetMin',
                        Math.max(1, Number(e.target.value) || 8)
                      )
                    }
                    className="w-20 text-base font-extrabold text-zinc-900 bg-white border border-zinc-200 rounded-xl px-3 py-1.5 tabular-nums text-center"
                  />
                  <span className="text-xs font-bold text-zinc-400">to</span>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={copilotRules.fuTargetMax ?? 12}
                    onChange={(e) =>
                      updateCopilotRule(
                        'fuTargetMax',
                        Math.max(1, Number(e.target.value) || 12)
                      )
                    }
                    className="w-20 text-base font-extrabold text-zinc-900 bg-white border border-zinc-200 rounded-xl px-3 py-1.5 tabular-nums text-center"
                  />
                  <span className="text-xs text-zinc-500 font-medium">FU</span>
                </div>
                <p className="text-[11px] text-zinc-500">
                  e.g. 30 FU splits evenly into 10 FU × 3 designers (adjusts
                  flexibly without exceeding cap).
                </p>
              </div>

              <div className="p-4 rounded-2xl border border-zinc-200 bg-zinc-50/50 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-900">
                    General split above
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-zinc-200/70 text-zinc-700">
                    Total Points
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="10"
                    max="200"
                    step="5"
                    value={copilotRules.splitThresholdPts ?? 40}
                    onChange={(e) =>
                      updateCopilotRule(
                        'splitThresholdPts',
                        Math.max(10, Number(e.target.value) || 40)
                      )
                    }
                    className="w-24 text-base font-extrabold text-zinc-900 bg-white border border-zinc-200 rounded-xl px-3 py-1.5 tabular-nums"
                  />
                  <span className="text-xs text-zinc-500 font-medium">
                    pts / order
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500">
                  Any order above this point total will be recommended as a
                  shared assignment.
                </p>
              </div>
            </div>

            {/* Global Baseline DM Playbook + Roadmap Note */}
            <div className="space-y-2 pt-2 border-t border-zinc-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-zinc-900">
                  Global Baseline Assignment Playbook (Reference for all DMs)
                </label>
                <span className="text-[10.5px] font-medium text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200/80">
                  Future AI phase: learns from DM assignment patterns
                </span>
              </div>
              <textarea
                rows={5}
                value={copilotRules.defaultGuidelines || ''}
                onChange={(e) =>
                  updateCopilotRule('defaultGuidelines', e.target.value)
                }
                placeholder="Write global operational guidelines for how DMs should distribute work across teams..."
                className="w-full text-xs bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 py-2.5 text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-indigo-400 resize-y leading-relaxed"
              />
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 4: GOOGLE AUTH, DOMINIOS, ROLES DIRECTOS Y CORREOS           */}
      {/* ================================================================ */}
      {activeTab === 'ACCESS' && (
        <div className="space-y-4">
          {/* BENTO ROW 1 (PRIMARY): User Directory ↔ Roles & Google Account Mapping */}
          {/* Tabla rápida de mapeo Correo Google + Asignación directa de Puesto (incl. Head of Design) */}
          <div className="bg-white rounded-2xl border border-zinc-200/90 shadow-2xs overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">
                  User Directory ↔ Roles &amp; Google Account Mapping (
                  {filteredPeople.length})
                </h3>
                <p className="text-xs text-zinc-500">
                  Assign any role (including Head of Design), team board, or
                  Google corporate email directly from here.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Filter member, role, or team..."
                  className="text-xs border border-zinc-200 rounded-xl px-3 py-1.5 w-52"
                />
                <button
                  type="button"
                  onClick={handleAutoGenerateEmails}
                  className="px-3 py-1.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-700 inline-flex items-center gap-1.5"
                >
                  <Sparkles
                    className="w-3.5 h-3.5"
                    style={{ color: teamHex }}
                  />
                  Auto-fill Empty Emails
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-zinc-50 border-b border-zinc-200 text-[10px] font-bold uppercase tracking-wider text-zinc-500 z-10">
                  <tr>
                    <th className="px-5 py-2.5">Member</th>
                    <th className="px-3 py-2.5">Role / Position</th>
                    <th className="px-3 py-2.5">Team</th>
                    <th className="px-5 py-2.5">Linked Google Email</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs">
                  {filteredPeople.map((person) => {
                    const isGlobalRole =
                      person.role === 'Head of Design' ||
                      person.role === 'Design Lead';

                    return (
                      <tr key={person.id} className="hover:bg-zinc-50/60">
                        <td className="px-5 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <Avatar
                              person={person}
                              sizeClass="w-7 h-7"
                              textClass="text-[10px]"
                            />
                            <div>
                              <div className="font-bold text-zinc-900">
                                {person.fullName || person.name}
                              </div>
                              <div className="text-[10px] text-zinc-400">
                                Short: {person.name}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-2.5">
                          <select
                            value={person.role || 'Designer'}
                            onChange={(e) =>
                              handleUpdatePersonRole(person.id, e.target.value)
                            }
                            className="border border-zinc-200 rounded-xl px-2.5 py-1.5 bg-white font-semibold text-zinc-800 focus:outline-none focus:border-zinc-400"
                          >
                            {roleOrder.map((rKey) => (
                              <option key={rKey} value={rKey}>
                                {roles[rKey]?.label || rKey}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="px-3 py-2.5">
                          {isGlobalRole ? (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-zinc-100 text-zinc-600 font-bold text-[11px]">
                              ALL (Global)
                            </span>
                          ) : (
                            <select
                              value={person.team || boardsMeta[0]?.code || 'POLARIS'}
                              onChange={(e) =>
                                handleUpdatePersonTeam(
                                  person.id,
                                  e.target.value
                                )
                              }
                              className="border border-zinc-200 rounded-xl px-2.5 py-1.5 bg-white font-bold text-zinc-700 focus:outline-none focus:border-zinc-400"
                            >
                              {boardsMeta.map((b) => (
                                <option key={b.id} value={b.code}>
                                  {b.label}
                                </option>
                              ))}
                            </select>
                          )}
                        </td>

                        <td className="px-5 py-2.5">
                          <div className="relative max-w-sm">
                            <Mail className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="email"
                              value={person.email || ''}
                              onChange={(e) =>
                                handleUpdatePersonEmail(
                                  person.id,
                                  e.target.value
                                )
                              }
                              placeholder={`e.g. ${person.name.toLowerCase()}@24slides.com`}
                              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-zinc-200 text-xs font-medium text-zinc-900 focus:outline-none focus:border-zinc-400"
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* BENTO ROW 2 (3-COL): View As Preview + Allowed Domains + Admin Emails */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
            {/* Admin "View as" Preview Mode Toggle */}
            <div className="bg-white rounded-2xl border border-zinc-200/90 p-5 shadow-2xs flex flex-col justify-between gap-3.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-zinc-900">
                    &ldquo;View as&rdquo; Designer Preview
                  </h3>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      systemConfig?.enableViewAsPreview
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-zinc-100 text-zinc-500 border-zinc-200'
                    }`}
                  >
                    {systemConfig?.enableViewAsPreview ? 'ENABLED' : 'OFF'}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 leading-relaxed">
                  Show a temporary <strong>View as</strong> selector in Daily
                  Workload so Admins can demo the board as any designer (e.g.
                  testing <em>My column first</em> and <em>Only my view</em>).
                </p>
              </div>

              <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-zinc-50 border border-zinc-200/80 cursor-pointer hover:bg-zinc-100/70 transition-colors">
                <span className="text-xs font-semibold text-zinc-800">
                  Enable Preview Mode in Workload
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(systemConfig?.enableViewAsPreview)}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setSystemConfig((prev) => ({
                      ...prev,
                      enableViewAsPreview: next,
                    }));
                    showToast?.(
                      next
                        ? '"View as" Preview Mode enabled in Daily Workload.'
                        : '"View as" Preview Mode turned off.'
                    );
                  }}
                  className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
                />
              </label>
            </div>
            <div className="bg-white rounded-2xl border border-zinc-200/90 p-5 shadow-2xs space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    Allowed Google Login Domains
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Restrict access to corporate emails (or disable restriction
                    during testing with personal Gmail accounts).
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={Boolean(systemConfig?.restrictDomainLogin)}
                    onChange={(e) =>
                      setSystemConfig((prev) => ({
                        ...prev,
                        restrictDomainLogin: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 rounded border-zinc-300"
                  />
                  Enforce Domain Filter
                </label>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = newDomain
                    .trim()
                    .toLowerCase()
                    .replace(/^@/, '');
                  if (!clean || allowedDomains.includes(clean)) return;
                  setSystemConfig((prev) => ({
                    ...prev,
                    allowedDomains: [...allowedDomains, clean],
                  }));
                  setNewDomain('');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  placeholder="e.g. 24slides.com or gmail.com"
                  className="flex-1 text-xs border border-zinc-200 rounded-xl px-3 py-2"
                />
                <button
                  type="submit"
                  style={{ backgroundColor: teamHex }}
                  className="px-3 py-2 rounded-xl text-white text-xs font-semibold"
                >
                  + Allow Domain
                </button>
              </form>

              <div className="flex flex-wrap gap-1.5">
                {allowedDomains.map((dom) => (
                  <span
                    key={dom}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 text-zinc-800 text-xs font-mono font-semibold"
                  >
                    @{dom}
                    {allowedDomains.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSystemConfig((prev) => ({
                            ...prev,
                            allowedDomains: allowedDomains.filter(
                              (d) => d !== dom
                            ),
                          }))
                        }
                        className="text-zinc-400 hover:text-rose-600"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-zinc-200/90 p-5 shadow-2xs space-y-3.5">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">
                  Back Office Admin Emails
                </h3>
                <p className="text-xs text-zinc-500">
                  Head of Design &amp; Design Leads automatically have global
                  access. Add specific Google emails here for permanent Admin rights.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = newAdminEmail.trim().toLowerCase();
                  if (!clean || adminEmails.includes(clean)) return;
                  setSystemConfig((prev) => ({
                    ...prev,
                    adminEmails: [...adminEmails, clean],
                  }));
                  setNewAdminEmail('');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="your.email@gmail.com or lead@24slides.com"
                  className="flex-1 text-xs border border-zinc-200 rounded-xl px-3 py-2"
                />
                <button
                  type="submit"
                  style={{ backgroundColor: teamHex }}
                  className="px-3 py-2 rounded-xl text-white text-xs font-semibold"
                >
                  + Add Admin
                </button>
              </form>

              <div className="flex flex-wrap gap-1.5">
                {currentAuthEmail && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
                    <Check className="w-3 h-3" /> Active: {currentAuthEmail}
                  </span>
                )}
                {adminEmails.map((em) => (
                  <span
                    key={em}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 text-zinc-800 text-xs font-medium"
                  >
                    {em}
                    <button
                      type="button"
                      onClick={() =>
                        setSystemConfig((prev) => ({
                          ...prev,
                          adminEmails: adminEmails.filter((x) => x !== em),
                        }))
                      }
                      className="text-zinc-400 hover:text-rose-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* BENTO ROW 3: 1-to-1 Designer Swap Across Boards */}
          {/* Intercambio 1-a-1 entre tableros (exclusivo Admin Back Office) */}
          {typeof onSwapDesigners === 'function' && (
            <div className="bg-white rounded-2xl border border-zinc-200/90 p-5 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                    <ArrowRightLeft
                      className="w-4 h-4"
                      style={{ color: teamHex }}
                    />
                    <span>1-to-1 Designer Swap Across Boards</span>
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Exchange two operational designers from different teams
                    simultaneously. Both keep their full order history.
                  </p>
                </div>
              </div>

              {(() => {
                const swappable = sortPeopleByRoleOrder(
                  people.filter(
                    (p) =>
                      !p.inactive &&
                      p.role !== 'Head of Design' &&
                      p.role !== 'Design Lead' &&
                      p.role !== 'DM'
                  ),
                  systemConfig
                );
                const personA = swappable.find((p) => p.id === swapPersonAId);
                const candidatesB = personA
                  ? swappable.filter((p) => p.team !== personA.team)
                  : swappable;

                return (
                  <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto] items-end gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                        Designer A
                      </label>
                      <select
                        value={swapPersonAId}
                        onChange={(e) => {
                          setSwapPersonAId(e.target.value);
                          setSwapPersonBId('');
                        }}
                        className="w-full text-xs border border-zinc-200 rounded-xl px-3 py-2 bg-white font-medium"
                      >
                        <option value="">Select first designer...</option>
                        {swappable.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.fullName || p.name} ·{' '}
                            {roles[p.role]?.label || p.role} ({p.team})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div
                      className="flex justify-center pb-2"
                      style={{ color: teamHex }}
                    >
                      <ArrowRightLeft className="w-4 h-4" />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                        Designer B (Different Board)
                      </label>
                      <select
                        value={swapPersonBId}
                        onChange={(e) => setSwapPersonBId(e.target.value)}
                        disabled={!swapPersonAId}
                        className="w-full text-xs border border-zinc-200 rounded-xl px-3 py-2 bg-white font-medium disabled:opacity-50"
                      >
                        <option value="">Select second designer...</option>
                        {candidatesB.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.fullName || p.name} ·{' '}
                            {roles[p.role]?.label || p.role} ({p.team})
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="button"
                      disabled={!swapPersonAId || !swapPersonBId}
                      onClick={() => {
                        if (!swapPersonAId || !swapPersonBId) return;
                        onSwapDesigners(swapPersonAId, swapPersonBId);
                        setSwapPersonAId('');
                        setSwapPersonBId('');
                      }}
                      style={{ backgroundColor: teamHex }}
                      className="px-4 py-2 rounded-xl text-white text-xs font-semibold hover:opacity-90 disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Confirm Swap</span>
                    </button>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
