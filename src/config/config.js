// ============================================================================
// BUSINESS CONSTANTS & DYNAMIC SYSTEM CONFIGURATION
// ============================================================================

export const DEFAULT_ROLE_ORDER = [
  'Head of Design',
  'Design Lead',
  'DM',
  'ADM',
  'JADM',
  'Senior',
  'Designer',
  'Junior',
];

export const DEFAULT_ROLE_CONFIG = {
  'Head of Design': {
    label: 'Head of Design',
    dailyCap: 0,
    ptsPerHour: 0,
    canQA: true,
    canSwitch: false,
    isGlobalLead: true,
  },
  'Design Lead': {
    label: 'Design Lead',
    dailyCap: 0,
    ptsPerHour: 0,
    canQA: true,
    canSwitch: false,
    isGlobalLead: true,
  },
  DM: {
    label: 'Design Manager',
    dailyCap: 0,
    ptsPerHour: 0,
    canQA: true,
    canSwitch: false,
  },
  ADM: {
    label: 'ADM',
    dailyCap: 60,
    ptsPerHour: 9,
    canQA: true,
    canSwitch: true,
  },
  JADM: {
    label: 'JADM',
    dailyCap: 70,
    ptsPerHour: 10,
    canQA: true,
    canSwitch: true,
  },
  Senior: {
    label: 'Senior Designer',
    dailyCap: 80,
    ptsPerHour: 12,
    canQA: true,
    canSwitch: true,
  },
  Designer: {
    label: 'Designer',
    dailyCap: 60,
    ptsPerHour: 9,
    canQA: false,
    canSwitch: false,
  },
  Junior: {
    label: 'Junior',
    dailyCap: 50,
    ptsPerHour: 7,
    canQA: false,
    canSwitch: false,
  },
};

export const ROLE_CONFIG = JSON.parse(JSON.stringify(DEFAULT_ROLE_CONFIG));

// Devuelve siempre una lista válida con los 8 roles en el orden activo de systemConfig
export function getEffectiveRoleOrder(sysConfig) {
  const custom = Array.isArray(sysConfig?.roleOrder) ? sysConfig.roleOrder : [];
  const valid = custom.filter((k) => DEFAULT_ROLE_CONFIG[k]);
  const missing = DEFAULT_ROLE_ORDER.filter((k) => !valid.includes(k));
  return [...valid, ...missing];
}

// Ordena cualquier lista de personas respetando la jerarquía activa de puestos
export function sortPeopleByRoleOrder(list = [], sysConfig) {
  if (!Array.isArray(list)) return [];
  const order = getEffectiveRoleOrder(sysConfig);
  const rankMap = new Map(order.map((roleKey, idx) => [roleKey, idx]));

  return [...list].sort((a, b) => {
    const rankA = rankMap.has(a?.role) ? rankMap.get(a.role) : 999;
    const rankB = rankMap.has(b?.role) ? rankMap.get(b.role) : 999;
    if (rankA !== rankB) return rankA - rankB;
    return 0;
  });
}

export const POINT_WEIGHTS = {
  fu: 1,
  rd: 4,
  rw: 8,
};

export const DEFAULT_SHIFT_CONFIG = {
  '1st': { label: '1st Shift', hours: '09:00–17:00', endHour: 17 },
  '2nd': { label: '2nd Shift', hours: '14:00–21:00', endHour: 21 },
};

export const SHIFT_CONFIG = JSON.parse(JSON.stringify(DEFAULT_SHIFT_CONFIG));

export const ATTENDANCE_OPTIONS = [
  { value: 'AUTO', label: 'Auto (Team Shift)' },
  { value: 'WFO_1ST', label: 'WFO: 1st Shift' },
  { value: 'WFH_1ST', label: 'WFH: 1st Shift' },
  { value: 'WFH_2ND', label: 'WFH: 2nd Shift' },
  { value: 'SWITCH', label: 'SWITCH (Acting DM)' },
  { value: 'OFF_LEAVE', label: 'OFF: Permission Leave' },
  { value: 'OFF_SICK', label: 'OFF: Sick Leave' },
  { value: 'OFF_VACATION', label: 'OFF: Vacation' },
];

export const DEFAULT_PROJECT_TYPES = [
  'CONTRACT',
  '10 HOURS',
  'REGULAR',
  'INTERNAL',
  'HIGH VALUE',
  'NEW CUST.',
  'SAMPLE',
  'ADDITIONAL',
];

export const PROJECT_TYPES = [...DEFAULT_PROJECT_TYPES];

export const DEFAULT_FEEDBACK_TYPES = [
  'FB Minor',
  'FB Normal',
  'FB Heavy',
  'Rework',
  'Minor but a lot',
];

export const FEEDBACK_TYPES = [...DEFAULT_FEEDBACK_TYPES];

export const DEFAULT_CLIENT_TYPES = [
  'Enterprise',
  'Contract VIP',
  'Dedicated Retainer',
  '10 Hours Plan',
  'Recurring',
  'Pay-per-Order',
  'Internal / Key',
];

export const CLIENT_TYPES = [...DEFAULT_CLIENT_TYPES];

export const FEEDBACK_WEIGHTS = [0.25, 0.5, 1, 4];

export const DEFAULT_LAB_TOOLS = [
  {
    id: 'typo-terminator',
    name: 'Typo Terminator',
    badge: 'Typo Terminator',
    desc: 'Spelling, grammar & slide text verification',
    url: 'https://lab-tt.24slides.dev/',
  },
  {
    id: 'text-appeal',
    name: 'TextAppeal',
    badge: 'TextAppeal',
    desc: 'OCR & visual text comparison check',
    url: 'https://lab-ocr.24slides.dev/',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    badge: 'Gemini',
    desc: 'AI content consistency, clarity & proofreading',
    url: 'https://gemini.google.com/',
  },
];

export const DEFAULT_HUB_QUOTES = [
  'Select a design team board to manage daily workload, timers, shifts, and quality assurance.',
  'Every great deck starts with clear priorities. Pick a workspace below to check today’s flow.',
  'Focus on quality over rush — review urgent and contract orders first to keep the team ahead.',
  'Smooth handoffs and active timers keep daily production transparent across every design pod.',
];

export const DEFAULT_ENABLED_MODULES = {
  team: true,
  clients: true,
  docs: true,
};

export const DEFAULT_SYSTEM_CONFIG = {
  companyName: '24Slides',
  hubHeroImageUrl: '',
  hubHeroTitle: 'Asthra Dashboard',
  hubGreetingSubtitle: 'Here’s today’s orders.',
  hubQuotes: [...DEFAULT_HUB_QUOTES],
  roleOrder: [...DEFAULT_ROLE_ORDER],
  roles: JSON.parse(JSON.stringify(DEFAULT_ROLE_CONFIG)),
  pointWeights: { fu: 1, rd: 4, rw: 8 },
  shifts: JSON.parse(JSON.stringify(DEFAULT_SHIFT_CONFIG)),
  projectTypes: [...DEFAULT_PROJECT_TYPES],
  feedbackTypes: [...DEFAULT_FEEDBACK_TYPES],
  clientTypes: [...DEFAULT_CLIENT_TYPES],
  labTools: [...DEFAULT_LAB_TOOLS],
  allowedDomains: ['24slides.com'],
  restrictDomainLogin: false,
  adminEmails: [],
  enabledModules: { ...DEFAULT_ENABLED_MODULES },
};

// Sincroniza en caliente las constantes exportadas cuando cambia systemConfig
export function applySystemConfigToGlobals(sysConfig) {
  if (!sysConfig) return;

  if (sysConfig.roles && typeof sysConfig.roles === 'object') {
    Object.keys(DEFAULT_ROLE_CONFIG).forEach((roleKey) => {
      const incoming = sysConfig.roles[roleKey];
      if (incoming) {
        ROLE_CONFIG[roleKey] = {
          ...DEFAULT_ROLE_CONFIG[roleKey],
          ...incoming,
          dailyCap: Number(incoming.dailyCap) || 0,
          ptsPerHour: Number(incoming.ptsPerHour) || 0,
        };
      }
    });
  }

  if (sysConfig.pointWeights) {
    POINT_WEIGHTS.fu = Number(sysConfig.pointWeights.fu) || 1;
    POINT_WEIGHTS.rd = Number(sysConfig.pointWeights.rd) || 4;
    POINT_WEIGHTS.rw = Number(sysConfig.pointWeights.rw) || 8;
  }

  if (sysConfig.shifts) {
    if (sysConfig.shifts['1st']) {
      SHIFT_CONFIG['1st'] = {
        ...DEFAULT_SHIFT_CONFIG['1st'],
        ...sysConfig.shifts['1st'],
      };
    }
    if (sysConfig.shifts['2nd']) {
      SHIFT_CONFIG['2nd'] = {
        ...DEFAULT_SHIFT_CONFIG['2nd'],
        ...sysConfig.shifts['2nd'],
      };
    }
  }

  if (Array.isArray(sysConfig.projectTypes) && sysConfig.projectTypes.length) {
    PROJECT_TYPES.splice(0, PROJECT_TYPES.length, ...sysConfig.projectTypes);
  }

  if (
    Array.isArray(sysConfig.feedbackTypes) &&
    sysConfig.feedbackTypes.length
  ) {
    FEEDBACK_TYPES.splice(0, FEEDBACK_TYPES.length, ...sysConfig.feedbackTypes);
  }

  if (Array.isArray(sysConfig.clientTypes) && sysConfig.clientTypes.length) {
    CLIENT_TYPES.splice(0, CLIENT_TYPES.length, ...sysConfig.clientTypes);
  }
}

export function getRoleLabel(roleKey, sysConfig) {
  return (
    sysConfig?.roles?.[roleKey]?.label || ROLE_CONFIG[roleKey]?.label || roleKey
  );
}

export const TYPE_STYLES = {
  CONTRACT: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  '10 HOURS': 'bg-rose-50 text-rose-700 border-rose-200',
  REGULAR: 'bg-sky-50 text-sky-700 border-sky-200',
  INTERNAL: 'bg-zinc-100 text-zinc-700 border-zinc-200',
  'HIGH VALUE': 'bg-amber-50 text-amber-800 border-amber-200',
  'NEW CUST.': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SAMPLE: 'bg-violet-50 text-violet-700 border-violet-200',
  ADDITIONAL: 'bg-teal-50 text-teal-700 border-teal-200',
  'FB Minor': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'FB Normal': 'bg-amber-50 text-amber-700 border-amber-200',
  'FB Heavy': 'bg-rose-50 text-rose-700 border-rose-200',
  Rework: 'bg-orange-50 text-orange-700 border-orange-200',
  'Minor but a lot': 'bg-purple-50 text-purple-700 border-purple-200',
};

export const URGENCY_COLORS = {
  Urgent: 'bg-rose-600 text-white',
  High: 'bg-zinc-900 text-white',
  Normal: 'bg-zinc-200 text-zinc-800',
};

export const ACCENT_THEMES = {
  charcoal: {
    name: 'Minimal Charcoal',
    hex: '#18181B',
    bg: 'bg-zinc-900',
    btn: 'bg-zinc-900 hover:bg-zinc-700 text-white',
    text: 'text-zinc-900',
    bar: 'bg-zinc-900',
    soft: 'bg-zinc-100 text-zinc-900',
    ring: 'ring-zinc-900',
    sidebarTinted: 'bg-zinc-900 border-zinc-800 text-zinc-100',
  },
  indigo: {
    name: 'Soft Indigo',
    hex: '#4F46E5',
    bg: 'bg-indigo-600',
    btn: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    text: 'text-indigo-700',
    bar: 'bg-indigo-600',
    soft: 'bg-indigo-50 text-indigo-700',
    ring: 'ring-indigo-600',
    sidebarTinted: 'bg-indigo-950 border-indigo-900 text-indigo-50',
  },
  blue: {
    name: 'Ocean Blue',
    hex: '#2563EB',
    bg: 'bg-blue-600',
    btn: 'bg-blue-600 hover:bg-blue-700 text-white',
    text: 'text-blue-700',
    bar: 'bg-blue-600',
    soft: 'bg-blue-50 text-blue-700',
    ring: 'ring-blue-600',
    sidebarTinted: 'bg-blue-950 border-blue-900 text-blue-50',
  },
  sky: {
    name: 'Sky',
    hex: '#0284C7',
    bg: 'bg-sky-600',
    btn: 'bg-sky-600 hover:bg-sky-700 text-white',
    text: 'text-sky-700',
    bar: 'bg-sky-600',
    soft: 'bg-sky-50 text-sky-700',
    ring: 'ring-sky-600',
    sidebarTinted: 'bg-sky-950 border-sky-900 text-sky-50',
  },
  teal: {
    name: 'Teal',
    hex: '#0D9488',
    bg: 'bg-teal-600',
    btn: 'bg-teal-600 hover:bg-teal-700 text-white',
    text: 'text-teal-700',
    bar: 'bg-teal-600',
    soft: 'bg-teal-50 text-teal-700',
    ring: 'ring-teal-600',
    sidebarTinted: 'bg-teal-950 border-teal-900 text-teal-50',
  },
  emerald: {
    name: 'Sage',
    hex: '#059669',
    bg: 'bg-emerald-600',
    btn: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    text: 'text-emerald-700',
    bar: 'bg-emerald-600',
    soft: 'bg-emerald-50 text-emerald-700',
    ring: 'ring-emerald-600',
    sidebarTinted: 'bg-emerald-950 border-emerald-900 text-emerald-50',
  },
  violet: {
    name: 'Lavender',
    hex: '#7C3AED',
    bg: 'bg-violet-600',
    btn: 'bg-violet-600 hover:bg-violet-700 text-white',
    text: 'text-violet-700',
    bar: 'bg-violet-600',
    soft: 'bg-violet-50 text-violet-700',
    ring: 'ring-violet-600',
    sidebarTinted: 'bg-violet-950 border-violet-900 text-violet-50',
  },
  fuchsia: {
    name: 'Studio Fuchsia',
    hex: '#C026D3',
    bg: 'bg-fuchsia-600',
    btn: 'bg-fuchsia-600 hover:bg-fuchsia-700 text-white',
    text: 'text-fuchsia-700',
    bar: 'bg-fuchsia-600',
    soft: 'bg-fuchsia-50 text-fuchsia-700',
    ring: 'ring-fuchsia-600',
    sidebarTinted: 'bg-fuchsia-950 border-fuchsia-900 text-fuchsia-50',
  },
  rose: {
    name: 'Coral',
    hex: '#E11D48',
    bg: 'bg-rose-600',
    btn: 'bg-rose-600 hover:bg-rose-700 text-white',
    text: 'text-rose-700',
    bar: 'bg-rose-600',
    soft: 'bg-rose-50 text-rose-700',
    ring: 'ring-rose-600',
    sidebarTinted: 'bg-rose-950 border-rose-900 text-rose-50',
  },
  amber: {
    name: 'Amber',
    hex: '#D97706',
    bg: 'bg-amber-600',
    btn: 'bg-amber-600 hover:bg-amber-700 text-white',
    text: 'text-amber-700',
    bar: 'bg-amber-600',
    soft: 'bg-amber-50 text-amber-700',
    ring: 'ring-amber-600',
    sidebarTinted: 'bg-amber-950 border-amber-900 text-amber-50',
  },
  orange: {
    name: 'Terracotta',
    hex: '#EA580C',
    bg: 'bg-orange-600',
    btn: 'bg-orange-600 hover:bg-orange-700 text-white',
    text: 'text-orange-700',
    bar: 'bg-orange-600',
    soft: 'bg-orange-50 text-orange-700',
    ring: 'ring-orange-600',
    sidebarTinted: 'bg-orange-950 border-orange-900 text-orange-50',
  },
};

export function normalizeHex(hex, fallback = '#2563EB') {
  if (typeof hex !== 'string') return fallback;
  const clean = hex.trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(clean)) return clean.toUpperCase();
  if (/^#[0-9A-Fa-f]{3}$/.test(clean)) {
    const r = clean[1];
    const g = clean[2];
    const b = clean[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function hexToRgb(hex) {
  const norm = normalizeHex(hex);
  return {
    r: parseInt(norm.slice(1, 3), 16),
    g: parseInt(norm.slice(3, 5), 16),
    b: parseInt(norm.slice(5, 7), 16),
  };
}

function getContrastTextHex(hex) {
  const { r, g, b } = hexToRgb(hex);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 165 ? '#18181B' : '#FFFFFF';
}

function darkenHex(hex, factor = 0.34) {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  const toHex = (n) => clamp(n).toString(16).padStart(2, '0');
  return `#${toHex(r * factor)}${toHex(g * factor)}${toHex(
    b * factor
  )}`.toUpperCase();
}

export function resolveAccentTheme(teamSettings = {}) {
  const accentKey = teamSettings?.accentKey || 'charcoal';

  if (accentKey === 'custom' && teamSettings?.customAccentHex) {
    const hex = normalizeHex(teamSettings.customAccentHex, '#2563EB');
    const textHex = getContrastTextHex(hex);
    const darkHex = darkenHex(hex, 0.34);
    const darkBorderHex = darkenHex(hex, 0.48);

    return {
      isCustom: true,
      name: 'Custom Color',
      hex,
      bg: '',
      btn: 'hover:opacity-90 transition-opacity',
      text: '',
      bar: '',
      soft: '',
      ring: '',
      sidebarTinted: 'text-white',
      bgStyle: { backgroundColor: hex, color: textHex },
      btnStyle: { backgroundColor: hex, color: textHex },
      barStyle: { backgroundColor: hex },
      textStyle: { color: hex },
      sidebarTintedStyle: {
        backgroundColor: darkHex,
        borderColor: darkBorderHex,
        color: '#F4F4F5',
      },
    };
  }

  const preset = ACCENT_THEMES[accentKey] || ACCENT_THEMES.charcoal;
  return {
    isCustom: false,
    ...preset,
    bgStyle: undefined,
    btnStyle: undefined,
    barStyle: undefined,
    textStyle: undefined,
    sidebarTintedStyle: undefined,
  };
}

// Crisp 1:1 monochrome analog film grain tile (visible on both dark shadows & light glows)
const FILM_GRAIN_TILE_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140' viewBox='0 0 140 140'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.88' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='matrix' values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.22 -0.04'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23g)'/%3E%3C/svg%3E\")";

function mixHexColor(hexA, hexB, weight = 0.5) {
  const a = normalizeHex(hexA, '#1d4ed8').replace('#', '');
  const b = normalizeHex(hexB, '#ffffff').replace('#', '');
  const ar = parseInt(a.slice(0, 2), 16);
  const ag = parseInt(a.slice(2, 4), 16);
  const ab = parseInt(a.slice(4, 6), 16);
  const br = parseInt(b.slice(0, 2), 16);
  const bg = parseInt(b.slice(2, 4), 16);
  const bb = parseInt(b.slice(4, 6), 16);
  const r = Math.round(ar * (1 - weight) + br * weight);
  const g = Math.round(ag * (1 - weight) + bg * weight);
  const bl = Math.round(ab * (1 - weight) + bb * weight);
  return `#${[r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function buildPanoramicMeshSvgUri({ deep, mid, vibrant, glow, mist }) {
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 320" preserveAspectRatio="xMidYMid slice">`,
    `<defs>`,
    `<linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">`,
    `<stop offset="0%" stop-color="${deep}"/>`,
    `<stop offset="48%" stop-color="${mid}"/>`,
    `<stop offset="100%" stop-color="${deep}"/>`,
    `</linearGradient>`,
    `<linearGradient id="ribbon" x1="0%" y1="100%" x2="100%" y2="0%">`,
    `<stop offset="0%" stop-color="${glow}" stop-opacity="0.72"/>`,
    `<stop offset="38%" stop-color="${vibrant}" stop-opacity="0.92"/>`,
    `<stop offset="72%" stop-color="${mid}" stop-opacity="0.85"/>`,
    `<stop offset="100%" stop-color="${glow}" stop-opacity="0.65"/>`,
    `</linearGradient>`,
    `<filter id="bxl" x="-25%" y="-40%" width="150%" height="180%"><feGaussianBlur stdDeviation="52"/></filter>`,
    `<filter id="bmd" x="-25%" y="-40%" width="150%" height="180%"><feGaussianBlur stdDeviation="30"/></filter>`,
    `<filter id="bsm" x="-25%" y="-40%" width="150%" height="180%"><feGaussianBlur stdDeviation="16"/></filter>`,
    `</defs>`,
    // Panoramic base
    `<rect width="1600" height="320" fill="url(#bg)"/>`,
    // Sweeping organic diagonal aurora band across the full 1600px width
    `<path d="M-120,340 C220,250 420,40 760,130 C1060,210 1280,20 1720,-20 L1720,220 C1380,290 1120,110 820,230 C520,350 240,320 -120,360 Z" fill="url(#ribbon)" filter="url(#bxl)"/>`,
    // Sculpted color pools distributed across left, center, and right (never stretched)
    `<ellipse cx="320" cy="275" rx="310" ry="135" transform="rotate(-11 320 275)" fill="${vibrant}" opacity="0.85" filter="url(#bxl)"/>`,
    `<ellipse cx="790" cy="68" rx="340" ry="140" transform="rotate(9 790 68)" fill="${vibrant}" opacity="0.78" filter="url(#bxl)"/>`,
    `<ellipse cx="1260" cy="185" rx="320" ry="145" transform="rotate(-14 1260 185)" fill="${mid}" opacity="0.9" filter="url(#bxl)"/>`,
    `<ellipse cx="1490" cy="30" rx="260" ry="115" transform="rotate(16 1490 30)" fill="${vibrant}" opacity="0.75" filter="url(#bmd)"/>`,
    // Deep velvety shadow pools for high-contrast depth & crisp white text legibility on left
    `<ellipse cx="195" cy="92" rx="320" ry="150" transform="rotate(14 195 92)" fill="#02040b" opacity="0.90" filter="url(#bxl)"/>`,
    `<ellipse cx="640" cy="245" rx="280" ry="120" transform="rotate(-8 640 245)" fill="#02040b" opacity="0.72" filter="url(#bxl)"/>`,
    `<ellipse cx="1095" cy="275" rx="310" ry="135" transform="rotate(10 1095 275)" fill="#02040b" opacity="0.84" filter="url(#bxl)"/>`,
    `<ellipse cx="1475" cy="255" rx="290" ry="145" transform="rotate(-16 1475 255)" fill="#02040b" opacity="0.92" filter="url(#bxl)"/>`,
    // Luminous silk highlights & atmospheric edge mist (like editorial analog gradient prints)
    `<ellipse cx="52" cy="312" rx="250" ry="88" transform="rotate(-18 52 312)" fill="${mist}" opacity="0.76" filter="url(#bmd)"/>`,
    `<ellipse cx="560" cy="12" rx="240" ry="72" transform="rotate(6 560 12)" fill="${glow}" opacity="0.46" filter="url(#bmd)"/>`,
    `<ellipse cx="1010" cy="112" rx="210" ry="62" transform="rotate(-12 1010 112)" fill="${glow}" opacity="0.34" filter="url(#bmd)"/>`,
    `<ellipse cx="1555" cy="10" rx="240" ry="82" transform="rotate(18 1555 10)" fill="${mist}" opacity="0.62" filter="url(#bmd)"/>`,
    // Fine luminous crease detail
    `<path d="M-40,290 Q360,195 760,155 T1640,35" fill="none" stroke="${mist}" stroke-width="14" stroke-opacity="0.16" filter="url(#bsm)"/>`,
    `</svg>`,
  ].join('');
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export function buildGrainyMeshStyle(palette) {
  const deep = palette.deep || '#030712';
  const mid = palette.mid || '#0e329c';
  const vibrant = palette.vibrant || mixHexColor(mid, '#3b82f6', 0.35);
  const glow = palette.glow || mixHexColor(vibrant, '#dbeafe', 0.55);
  const mist = palette.mist || mixHexColor(glow, '#f8fbff', 0.72);
  const meshUri = buildPanoramicMeshSvgUri({ deep, mid, vibrant, glow, mist });

  return {
    backgroundColor: deep,
    backgroundImage: `${FILM_GRAIN_TILE_URI}, ${meshUri}`,
    backgroundSize: '140px 140px, cover',
    backgroundPosition: '0 0, center center',
    backgroundRepeat: 'repeat, no-repeat',
  };
}

export function resolveCoverStyle(coverObj, accentHex = '#2563EB') {
  if (!coverObj || !coverObj.isDark) return undefined;
  if (coverObj.dynamicAccent) {
    const base = normalizeHex(accentHex, '#2563EB');
    return buildGrainyMeshStyle({
      deep: mixHexColor(base, '#02040a', 0.86),
      mid: mixHexColor(base, '#070b16', 0.32),
      vibrant: base,
      glow: mixHexColor(base, '#dbeafe', 0.58),
      mist: mixHexColor(base, '#f8fbff', 0.82),
    });
  }
  if (coverObj.meshPalette) {
    return buildGrainyMeshStyle(coverObj.meshPalette);
  }
  return undefined;
}

export const COVER_PRESETS = [
  {
    id: 'slate',
    name: 'Minimal Mist',
    tone: 'light',
    className:
      'bg-gradient-to-r from-slate-50 via-zinc-50 to-slate-100/80 border-zinc-200',
    isDark: false,
  },
  {
    id: 'polaris-ice',
    name: 'Polaris Ice',
    tone: 'light',
    className:
      'bg-gradient-to-r from-sky-50 via-blue-50/75 to-indigo-50/50 border-blue-200/70',
    isDark: false,
  },
  {
    id: 'mint',
    name: 'Alpaka Sage',
    tone: 'light',
    className:
      'bg-gradient-to-r from-emerald-50/85 via-teal-50/55 to-white border-emerald-200/70',
    isDark: false,
  },
  {
    id: 'lavender',
    name: 'Kaleido Lavender',
    tone: 'light',
    className:
      'bg-gradient-to-r from-violet-50/85 via-purple-50/50 to-fuchsia-50/40 border-violet-200/70',
    isDark: false,
  },
  {
    id: 'team-aura',
    name: 'Team Aura',
    tone: 'dark',
    className: 'text-white border-transparent',
    isDark: true,
    dynamicAccent: true,
  },
  {
    id: 'ocean',
    name: 'Polaris Night',
    tone: 'dark',
    className: 'text-white border-transparent',
    isDark: true,
    meshPalette: {
      deep: '#030714',
      mid: '#0c2c84',
      vibrant: '#1d4ed8',
      glow: '#93c5fd',
      mist: '#eff6ff',
    },
  },
  {
    id: 'alpaka-forest',
    name: 'Alpaka Forest',
    tone: 'dark',
    className: 'text-white border-transparent',
    isDark: true,
    meshPalette: {
      deep: '#02100b',
      mid: '#065f46',
      vibrant: '#059669',
      glow: '#6ee7b7',
      mist: '#ecfdf5',
    },
  },
  {
    id: 'kaleido-velvet',
    name: 'Kaleido Velvet',
    tone: 'dark',
    className: 'text-white border-transparent',
    isDark: true,
    meshPalette: {
      deep: '#090314',
      mid: '#5b21b6',
      vibrant: '#7c3aed',
      glow: '#d8b4fe',
      mist: '#f5f3ff',
    },
  },
  {
    id: 'obsidian',
    name: 'Obsidian Charcoal',
    tone: 'dark',
    className: 'text-white border-transparent',
    isDark: true,
    meshPalette: {
      deep: '#050507',
      mid: '#27272a',
      vibrant: '#52525b',
      glow: '#d4d4d8',
      mist: '#f4f4f5',
    },
  },
];

export const QUICK_THEME_PRESETS = [
  {
    id: 'polaris-ocean',
    label: 'Polaris Night',
    accentKey: 'blue',
    coverPreset: 'ocean',
    sidebarStyle: 'tinted',
    swatch: ['bg-blue-950', 'bg-blue-600'],
  },
  {
    id: 'alpaka-sage',
    label: 'Alpaka Forest',
    accentKey: 'emerald',
    coverPreset: 'alpaka-forest',
    sidebarStyle: 'tinted',
    swatch: ['bg-emerald-950', 'bg-emerald-600'],
  },
  {
    id: 'kaleido-studio',
    label: 'Kaleido Velvet',
    accentKey: 'violet',
    coverPreset: 'kaleido-velvet',
    sidebarStyle: 'tinted',
    swatch: ['bg-violet-950', 'bg-violet-600'],
  },
  {
    id: 'obsidian-pro',
    label: 'Obsidian Pro',
    accentKey: 'charcoal',
    coverPreset: 'obsidian',
    sidebarStyle: 'dark',
    swatch: ['bg-zinc-950', 'bg-zinc-600'],
  },
  {
    id: 'minimal-clean',
    label: 'Minimal Clean',
    accentKey: 'charcoal',
    coverPreset: 'slate',
    sidebarStyle: 'light',
    swatch: ['bg-zinc-200', 'bg-zinc-900'],
  },
];

function countWeekdaysInMonth(year, monthIndex) {
  let count = 0;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(year, monthIndex, d).getDay();
    if (dow !== 0 && dow !== 6) count += 1;
  }
  return count;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function buildMonthsCatalog(
  years = [2026, 2027],
  minMonthKey = '2026-12'
) {
  const list = [];
  years.forEach((year) => {
    MONTH_NAMES.forEach((name, idx) => {
      const mm = String(idx + 1).padStart(2, '0');
      const key = `${year}-${mm}`;
      if (minMonthKey && key < minMonthKey) return;
      list.push({
        key,
        label: `${name} ${year}`,
        shortLabel: name.slice(0, 3),
        workdays: countWeekdaysInMonth(year, idx),
      });
    });
  });
  return list;
}

export const MONTHS_CATALOG = buildMonthsCatalog([2026, 2027], '2026-12');

export const DEMO_LINKS = [
  {
    label: '354912 · Dan Bobby (18 sld)',
    url: 'https://platform.company.com/orders/354912-18-dan-bobby',
  },
  {
    label: '354940 · Jodi (12 sld)',
    url: 'https://platform.company.com/orders/354940-12-jodi-high-value',
  },
  {
    label: '354955 · Sophie Lutz (26 sld)',
    url: 'https://platform.company.com/orders/354955-26-sophie-lutz',
  },
];
