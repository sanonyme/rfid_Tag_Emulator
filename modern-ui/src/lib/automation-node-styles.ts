import {
  Clock,
  ScanLine,
  Radio,
  Smartphone,
  Terminal,
  Box,
  Workflow,
  Variable,
  Database,
  Server,
  FileCode2,
  Globe,
  Network,
  Code2,
  GitBranch,
  FileText,
  ShieldCheck,
  Timer,
  Repeat,
  Ban,
  Sparkles,
  StickyNote,
  Wand2,
  Bell,
  Repeat2,
  Split,
  Shuffle,
  FolderOpen,
  Save,
  ListOrdered,
  Activity,
  Wifi,
  Send,
  Table,
  Lock,
  Calendar,
  Clipboard,
  ExternalLink,
  MessageSquare,
  Share2,
  Bot,
  KeyRound,
  Hourglass,
  Volume2,
  GitCompare,
  FileText as ReportIcon,
  Pause,
  Cpu,
  Container,
  Camera,
  FileSpreadsheet,
  Archive,
  Mail,
  Layers,
  Zap,
  Webhook,
  FolderSearch,
  Scissors,
  Filter,
  ArrowUpDown,
  Sigma,
  Fingerprint,
  GitMerge,
  HardDriveUpload,
  Cloud,
  type LucideIcon,
} from 'lucide-react'
import {
  CONDITION_OPS,
  CODE_LANGUAGE_OPTIONS,
  type ActionType,
  type AutomationStep,
  type CodeLanguage,
} from './automation-types'
import { catalogEntry, type NodeCategory } from './automation-node-catalog'

export interface NodeVisualStyle {
  Icon: LucideIcon
  /** Short uppercase badge label (e.g. "HTTP", "RFID", "IF") */
  badge: string
  /** Top accent bar gradient / color class */
  accentBar: string
  /** Icon chip background + ring + text */
  iconBg: string
  iconText: string
  /** Hover/selected subtle ring tint */
  borderTint: string
  /** MiniMap hex color */
  hex: string
  category: NodeCategory
}

export const NODE_VISUAL_STYLES: Record<ActionType, NodeVisualStyle> = {
  FIXED_TAG: {
    Icon: Radio,
    badge: 'FIXED RFID',
    accentBar: 'from-blue-500 to-indigo-500',
    iconBg: 'bg-blue-500/15 ring-blue-500/30',
    iconText: 'text-blue-500 dark:text-blue-400',
    borderTint: 'border-blue-500/30 hover:border-blue-500/60',
    hex: '#3b82f6',
    category: 'devices',
  },
  HANDHELD_TAG: {
    Icon: Smartphone,
    badge: 'HANDHELD',
    accentBar: 'from-emerald-500 to-teal-500',
    iconBg: 'bg-emerald-500/15 ring-emerald-500/30',
    iconText: 'text-emerald-500 dark:text-emerald-400',
    borderTint: 'border-emerald-500/30 hover:border-emerald-500/60',
    hex: '#10b981',
    category: 'devices',
  },
  OCR: {
    Icon: ScanLine,
    badge: 'OCR',
    accentBar: 'from-pink-500 to-rose-500',
    iconBg: 'bg-pink-500/15 ring-pink-500/30',
    iconText: 'text-pink-500 dark:text-pink-400',
    borderTint: 'border-pink-500/30 hover:border-pink-500/60',
    hex: '#ec4899',
    category: 'devices',
  },
  CUSTOM_MESSAGE: {
    Icon: Terminal,
    badge: 'TCP',
    accentBar: 'from-violet-500 to-purple-500',
    iconBg: 'bg-violet-500/15 ring-violet-500/30',
    iconText: 'text-violet-500 dark:text-violet-400',
    borderTint: 'border-violet-500/30 hover:border-violet-500/60',
    hex: '#8b5cf6',
    category: 'devices',
  },
  EDGE_BLOCK: {
    Icon: Box,
    badge: 'EDGE BLOCK',
    accentBar: 'from-cyan-500 to-sky-500',
    iconBg: 'bg-cyan-500/15 ring-cyan-500/30',
    iconText: 'text-cyan-500 dark:text-cyan-400',
    borderTint: 'border-cyan-500/30 hover:border-cyan-500/60',
    hex: '#06b6d4',
    category: 'edge',
  },
  EDGE_PROCESS: {
    Icon: Workflow,
    badge: 'EDGE PROC',
    accentBar: 'from-teal-500 to-emerald-500',
    iconBg: 'bg-teal-500/15 ring-teal-500/30',
    iconText: 'text-teal-500 dark:text-teal-400',
    borderTint: 'border-teal-500/30 hover:border-teal-500/60',
    hex: '#14b8a6',
    category: 'edge',
  },
  SET_VARIABLE: {
    Icon: Variable,
    badge: 'SET VAR',
    accentBar: 'from-orange-500 to-amber-500',
    iconBg: 'bg-orange-500/15 ring-orange-500/30',
    iconText: 'text-orange-500 dark:text-orange-400',
    borderTint: 'border-orange-500/30 hover:border-orange-500/60',
    hex: '#f97316',
    category: 'data',
  },
  TRANSFORM: {
    Icon: Wand2,
    badge: 'TRANSFORM',
    accentBar: 'from-teal-500 to-cyan-500',
    iconBg: 'bg-teal-500/15 ring-teal-500/30',
    iconText: 'text-teal-500 dark:text-teal-400',
    borderTint: 'border-teal-500/30 hover:border-teal-500/60',
    hex: '#14b8a6',
    category: 'data',
  },
  GENERATE: {
    Icon: Sparkles,
    badge: 'GENERATE',
    accentBar: 'from-amber-500 to-yellow-500',
    iconBg: 'bg-amber-500/15 ring-amber-500/30',
    iconText: 'text-amber-500 dark:text-amber-400',
    borderTint: 'border-amber-500/30 hover:border-amber-500/60',
    hex: '#f59e0b',
    category: 'data',
  },
  DB_QUERY: {
    Icon: Database,
    badge: 'DB QUERY',
    accentBar: 'from-indigo-500 to-blue-600',
    iconBg: 'bg-indigo-500/15 ring-indigo-500/30',
    iconText: 'text-indigo-500 dark:text-indigo-400',
    borderTint: 'border-indigo-500/30 hover:border-indigo-500/60',
    hex: '#6366f1',
    category: 'integrations',
  },
  DB_EXEC: {
    Icon: Server,
    badge: 'SQL EXEC',
    accentBar: 'from-indigo-500 to-violet-600',
    iconBg: 'bg-indigo-500/15 ring-indigo-500/30',
    iconText: 'text-indigo-500 dark:text-indigo-400',
    borderTint: 'border-indigo-500/30 hover:border-indigo-500/60',
    hex: '#6366f1',
    category: 'integrations',
  },
  HTTP_REQUEST: {
    Icon: Globe,
    badge: 'HTTP',
    accentBar: 'from-rose-500 to-pink-600',
    iconBg: 'bg-rose-500/15 ring-rose-500/30',
    iconText: 'text-rose-500 dark:text-rose-400',
    borderTint: 'border-rose-500/30 hover:border-rose-500/60',
    hex: '#f43f5e',
    category: 'integrations',
  },
  SSH_EXEC: {
    Icon: Terminal,
    badge: 'SSH',
    accentBar: 'from-emerald-600 to-teal-600',
    iconBg: 'bg-emerald-500/15 ring-emerald-500/30',
    iconText: 'text-emerald-600 dark:text-emerald-400',
    borderTint: 'border-emerald-500/30 hover:border-emerald-500/60',
    hex: '#059669',
    category: 'integrations',
  },
  PING_PORT: {
    Icon: Activity,
    badge: 'PROBE',
    accentBar: 'from-cyan-500 to-blue-500',
    iconBg: 'bg-cyan-500/15 ring-cyan-500/30',
    iconText: 'text-cyan-500 dark:text-cyan-400',
    borderTint: 'border-cyan-500/30 hover:border-cyan-500/60',
    hex: '#06b6d4',
    category: 'integrations',
  },
  WEBSOCKET: {
    Icon: Wifi,
    badge: 'WS',
    accentBar: 'from-violet-500 to-indigo-500',
    iconBg: 'bg-violet-500/15 ring-violet-500/30',
    iconText: 'text-violet-500 dark:text-violet-400',
    borderTint: 'border-violet-500/30 hover:border-violet-500/60',
    hex: '#7c3aed',
    category: 'integrations',
  },
  WEBHOOK_SEND: {
    Icon: Send,
    badge: 'ALERT',
    accentBar: 'from-pink-500 to-fuchsia-600',
    iconBg: 'bg-pink-500/15 ring-pink-500/30',
    iconText: 'text-pink-500 dark:text-pink-400',
    borderTint: 'border-pink-500/30 hover:border-pink-500/60',
    hex: '#ec4899',
    category: 'integrations',
  },
  CSV_JSON: {
    Icon: Table,
    badge: 'CSV/JSON',
    accentBar: 'from-teal-500 to-emerald-600',
    iconBg: 'bg-teal-500/15 ring-teal-500/30',
    iconText: 'text-teal-500 dark:text-teal-400',
    borderTint: 'border-teal-500/30 hover:border-teal-500/60',
    hex: '#0d9488',
    category: 'data',
  },
  CRYPTO_HASH: {
    Icon: Lock,
    badge: 'CRYPTO',
    accentBar: 'from-amber-500 to-red-500',
    iconBg: 'bg-amber-500/15 ring-amber-500/30',
    iconText: 'text-amber-600 dark:text-amber-400',
    borderTint: 'border-amber-500/30 hover:border-amber-500/60',
    hex: '#d97706',
    category: 'data',
  },
  DATETIME: {
    Icon: Calendar,
    badge: 'DATE/TIME',
    accentBar: 'from-sky-500 to-indigo-500',
    iconBg: 'bg-sky-500/15 ring-sky-500/30',
    iconText: 'text-sky-500 dark:text-sky-400',
    borderTint: 'border-sky-500/30 hover:border-sky-500/60',
    hex: '#0284c7',
    category: 'data',
  },
  CLIPBOARD: {
    Icon: Clipboard,
    badge: 'CLIPBOARD',
    accentBar: 'from-slate-500 to-zinc-500',
    iconBg: 'bg-slate-500/15 ring-slate-500/30',
    iconText: 'text-slate-600 dark:text-slate-300',
    borderTint: 'border-slate-500/30 hover:border-slate-500/60',
    hex: '#64748b',
    category: 'utility',
  },
  OPEN_APP: {
    Icon: ExternalLink,
    badge: 'OPEN',
    accentBar: 'from-blue-500 to-cyan-500',
    iconBg: 'bg-blue-500/15 ring-blue-500/30',
    iconText: 'text-blue-500 dark:text-blue-400',
    borderTint: 'border-blue-500/30 hover:border-blue-500/60',
    hex: '#2563eb',
    category: 'utility',
  },
  PROMPT_INPUT: {
    Icon: MessageSquare,
    badge: 'PROMPT',
    accentBar: 'from-amber-500 to-orange-500',
    iconBg: 'bg-amber-500/15 ring-amber-500/30',
    iconText: 'text-amber-600 dark:text-amber-400',
    borderTint: 'border-amber-500/30 hover:border-amber-500/60',
    hex: '#f59e0b',
    category: 'utility',
  },
  PARALLEL_BRANCH: {
    Icon: Share2,
    badge: 'PARALLEL',
    accentBar: 'from-cyan-500 to-indigo-500',
    iconBg: 'bg-cyan-500/15 ring-cyan-500/30',
    iconText: 'text-cyan-500 dark:text-cyan-400',
    borderTint: 'border-cyan-500/30 hover:border-cyan-500/60',
    hex: '#06b6d4',
    category: 'flow',
  },
  CODE: {
    Icon: Code2,
    badge: 'JS CODE',
    accentBar: 'from-yellow-500 to-amber-500',
    iconBg: 'bg-yellow-500/15 ring-yellow-500/30',
    iconText: 'text-yellow-600 dark:text-yellow-400',
    borderTint: 'border-yellow-500/30 hover:border-yellow-500/60',
    hex: '#eab308',
    category: 'data',
  },
  RUN_SCRIPT: {
    Icon: FileCode2,
    badge: 'SCRIPT',
    accentBar: 'from-lime-500 to-emerald-500',
    iconBg: 'bg-lime-500/15 ring-lime-500/30',
    iconText: 'text-lime-600 dark:text-lime-400',
    borderTint: 'border-lime-500/30 hover:border-lime-500/60',
    hex: '#84cc16',
    category: 'data',
  },
  FILE_READ: {
    Icon: FolderOpen,
    badge: 'FILE READ',
    accentBar: 'from-emerald-500 to-green-500',
    iconBg: 'bg-emerald-500/15 ring-emerald-500/30',
    iconText: 'text-emerald-600 dark:text-emerald-400',
    borderTint: 'border-emerald-500/30 hover:border-emerald-500/60',
    hex: '#10b981',
    category: 'data',
  },
  FILE_WRITE: {
    Icon: Save,
    badge: 'FILE WRITE',
    accentBar: 'from-blue-500 to-cyan-500',
    iconBg: 'bg-blue-500/15 ring-blue-500/30',
    iconText: 'text-blue-500 dark:text-blue-400',
    borderTint: 'border-blue-500/30 hover:border-blue-500/60',
    hex: '#3b82f6',
    category: 'data',
  },
  FILE_LIST: {
    Icon: ListOrdered,
    badge: 'FILE LIST',
    accentBar: 'from-cyan-500 to-teal-500',
    iconBg: 'bg-cyan-500/15 ring-cyan-500/30',
    iconText: 'text-cyan-500 dark:text-cyan-400',
    borderTint: 'border-cyan-500/30 hover:border-cyan-500/60',
    hex: '#06b6d4',
    category: 'data',
  },
  DELAY: {
    Icon: Clock,
    badge: 'DELAY',
    accentBar: 'from-amber-400 to-orange-500',
    iconBg: 'bg-amber-500/15 ring-amber-500/30',
    iconText: 'text-amber-500 dark:text-amber-400',
    borderTint: 'border-amber-500/30 hover:border-amber-500/60',
    hex: '#f59e0b',
    category: 'flow',
  },
  CONDITION: {
    Icon: GitBranch,
    badge: 'IF / ELSE',
    accentBar: 'from-fuchsia-500 to-purple-500',
    iconBg: 'bg-fuchsia-500/15 ring-fuchsia-500/30',
    iconText: 'text-fuchsia-500 dark:text-fuchsia-400',
    borderTint: 'border-fuchsia-500/30 hover:border-fuchsia-500/60',
    hex: '#d946ef',
    category: 'flow',
  },
  SWITCH: {
    Icon: Split,
    badge: 'SWITCH',
    accentBar: 'from-sky-500 to-blue-500',
    iconBg: 'bg-sky-500/15 ring-sky-500/30',
    iconText: 'text-sky-500 dark:text-sky-400',
    borderTint: 'border-sky-500/30 hover:border-sky-500/60',
    hex: '#0ea5e9',
    category: 'flow',
  },
  RANDOM: {
    Icon: Shuffle,
    badge: 'RANDOM',
    accentBar: 'from-purple-500 to-fuchsia-500',
    iconBg: 'bg-purple-500/15 ring-purple-500/30',
    iconText: 'text-purple-500 dark:text-purple-400',
    borderTint: 'border-purple-500/30 hover:border-purple-500/60',
    hex: '#a855f7',
    category: 'flow',
  },
  FOR_EACH: {
    Icon: Repeat,
    badge: 'FOR EACH',
    accentBar: 'from-purple-500 to-indigo-500',
    iconBg: 'bg-purple-500/15 ring-purple-500/30',
    iconText: 'text-purple-500 dark:text-purple-400',
    borderTint: 'border-purple-500/30 hover:border-purple-500/60',
    hex: '#a855f7',
    category: 'flow',
  },
  LOOP_N: {
    Icon: Repeat2,
    badge: 'LOOP ×N',
    accentBar: 'from-violet-500 to-indigo-500',
    iconBg: 'bg-violet-500/15 ring-violet-500/30',
    iconText: 'text-violet-500 dark:text-violet-400',
    borderTint: 'border-violet-500/30 hover:border-violet-500/60',
    hex: '#8b5cf6',
    category: 'flow',
  },
  CALL_SEQUENCE: {
    Icon: Network,
    badge: 'CALL SEQ',
    accentBar: 'from-purple-500 to-pink-500',
    iconBg: 'bg-purple-500/15 ring-purple-500/30',
    iconText: 'text-purple-500 dark:text-purple-400',
    borderTint: 'border-purple-500/30 hover:border-purple-500/60',
    hex: '#a855f7',
    category: 'flow',
  },
  WAIT_UNTIL: {
    Icon: Timer,
    badge: 'WAIT UNTIL',
    accentBar: 'from-cyan-500 to-blue-500',
    iconBg: 'bg-cyan-500/15 ring-cyan-500/30',
    iconText: 'text-cyan-500 dark:text-cyan-400',
    borderTint: 'border-cyan-500/30 hover:border-cyan-500/60',
    hex: '#06b6d4',
    category: 'flow',
  },
  ASSERT: {
    Icon: ShieldCheck,
    badge: 'ASSERT',
    accentBar: 'from-red-500 to-rose-600',
    iconBg: 'bg-red-500/15 ring-red-500/30',
    iconText: 'text-red-500 dark:text-red-400',
    borderTint: 'border-red-500/30 hover:border-red-500/60',
    hex: '#ef4444',
    category: 'flow',
  },
  STOP: {
    Icon: Ban,
    badge: 'STOP',
    accentBar: 'from-stone-500 to-zinc-600',
    iconBg: 'bg-stone-500/15 ring-stone-500/30',
    iconText: 'text-stone-500 dark:text-stone-400',
    borderTint: 'border-stone-500/30 hover:border-stone-500/60',
    hex: '#78716c',
    category: 'flow',
  },
  LOG: {
    Icon: FileText,
    badge: 'LOG',
    accentBar: 'from-sky-400 to-blue-500',
    iconBg: 'bg-sky-500/15 ring-sky-500/30',
    iconText: 'text-sky-500 dark:text-sky-400',
    borderTint: 'border-sky-500/30 hover:border-sky-500/60',
    hex: '#38bdf8',
    category: 'utility',
  },
  NOTIFY: {
    Icon: Bell,
    badge: 'NOTIFY',
    accentBar: 'from-sky-500 to-indigo-500',
    iconBg: 'bg-sky-500/15 ring-sky-500/30',
    iconText: 'text-sky-500 dark:text-sky-400',
    borderTint: 'border-sky-500/30 hover:border-sky-500/60',
    hex: '#0ea5e9',
    category: 'utility',
  },
  COMMENT: {
    Icon: StickyNote,
    badge: 'NOTE',
    accentBar: 'from-amber-300 to-yellow-400',
    iconBg: 'bg-amber-500/15 ring-amber-500/30',
    iconText: 'text-amber-600 dark:text-amber-300',
    borderTint: 'border-amber-400/40 hover:border-amber-400/70',
    hex: '#fbbf24',
    category: 'utility',
  },
  KV_STORE: {
    Icon: KeyRound,
    badge: 'KV',
    accentBar: 'from-amber-500 to-orange-500',
    iconBg: 'bg-amber-500/15 ring-amber-500/30',
    iconText: 'text-amber-500 dark:text-amber-400',
    borderTint: 'border-amber-500/30 hover:border-amber-500/60',
    hex: '#f59e0b',
    category: 'data',
  },
  RATE_LIMIT: {
    Icon: Hourglass,
    badge: 'LIMIT',
    accentBar: 'from-orange-500 to-rose-500',
    iconBg: 'bg-orange-500/15 ring-orange-500/30',
    iconText: 'text-orange-500 dark:text-orange-400',
    borderTint: 'border-orange-500/30 hover:border-orange-500/60',
    hex: '#f97316',
    category: 'flow',
  },
  WAIT_EVENT: {
    Icon: Pause,
    badge: 'WAIT',
    accentBar: 'from-yellow-500 to-amber-500',
    iconBg: 'bg-yellow-500/15 ring-yellow-500/30',
    iconText: 'text-yellow-600 dark:text-yellow-400',
    borderTint: 'border-yellow-500/30 hover:border-yellow-500/60',
    hex: '#eab308',
    category: 'flow',
  },
  SPEAK: {
    Icon: Volume2,
    badge: 'TTS',
    accentBar: 'from-sky-500 to-cyan-500',
    iconBg: 'bg-sky-500/15 ring-sky-500/30',
    iconText: 'text-sky-500 dark:text-sky-400',
    borderTint: 'border-sky-500/30 hover:border-sky-500/60',
    hex: '#0ea5e9',
    category: 'utility',
  },
  COMPARE: {
    Icon: GitCompare,
    badge: 'DIFF',
    accentBar: 'from-teal-500 to-emerald-500',
    iconBg: 'bg-teal-500/15 ring-teal-500/30',
    iconText: 'text-teal-500 dark:text-teal-400',
    borderTint: 'border-teal-500/30 hover:border-teal-500/60',
    hex: '#14b8a6',
    category: 'data',
  },
  AI_PROMPT: {
    Icon: Bot,
    badge: 'AI',
    accentBar: 'from-violet-500 to-fuchsia-500',
    iconBg: 'bg-violet-500/15 ring-violet-500/30',
    iconText: 'text-violet-500 dark:text-violet-400',
    borderTint: 'border-violet-500/30 hover:border-violet-500/60',
    hex: '#8b5cf6',
    category: 'integrations',
  },
  REPORT: {
    Icon: ReportIcon,
    badge: 'REPORT',
    accentBar: 'from-indigo-500 to-blue-500',
    iconBg: 'bg-indigo-500/15 ring-indigo-500/30',
    iconText: 'text-indigo-500 dark:text-indigo-400',
    borderTint: 'border-indigo-500/30 hover:border-indigo-500/60',
    hex: '#6366f1',
    category: 'data',
  },
  SYSTEM_INFO: {
    Icon: Cpu,
    badge: 'SYSINFO',
    accentBar: 'from-cyan-500 to-blue-500',
    iconBg: 'bg-cyan-500/15 ring-cyan-500/30',
    iconText: 'text-cyan-500 dark:text-cyan-400',
    borderTint: 'border-cyan-500/30 hover:border-cyan-500/60',
    hex: '#06b6d4',
    category: 'system',
  },
  GIT: {
    Icon: GitBranch,
    badge: 'GIT',
    accentBar: 'from-orange-500 to-red-500',
    iconBg: 'bg-orange-500/15 ring-orange-500/30',
    iconText: 'text-orange-500 dark:text-orange-400',
    borderTint: 'border-orange-500/30 hover:border-orange-500/60',
    hex: '#f97316',
    category: 'system',
  },
  DOCKER: {
    Icon: Container,
    badge: 'DOCKER',
    accentBar: 'from-sky-500 to-blue-600',
    iconBg: 'bg-sky-500/15 ring-sky-500/30',
    iconText: 'text-sky-500 dark:text-sky-400',
    borderTint: 'border-sky-500/30 hover:border-sky-500/60',
    hex: '#0284c7',
    category: 'system',
  },
  SCREENSHOT: {
    Icon: Camera,
    badge: 'SCREEN',
    accentBar: 'from-rose-500 to-pink-500',
    iconBg: 'bg-rose-500/15 ring-rose-500/30',
    iconText: 'text-rose-500 dark:text-rose-400',
    borderTint: 'border-rose-500/30 hover:border-rose-500/60',
    hex: '#f43f5e',
    category: 'utility',
  },
  BROWSER: {
    Icon: Globe,
    badge: 'BROWSER',
    accentBar: 'from-blue-500 to-indigo-500',
    iconBg: 'bg-blue-500/15 ring-blue-500/30',
    iconText: 'text-blue-500 dark:text-blue-400',
    borderTint: 'border-blue-500/30 hover:border-blue-500/60',
    hex: '#3b82f6',
    category: 'utility',
  },
  SPREADSHEET: {
    Icon: FileSpreadsheet,
    badge: 'SHEET',
    accentBar: 'from-emerald-500 to-green-600',
    iconBg: 'bg-emerald-500/15 ring-emerald-500/30',
    iconText: 'text-emerald-600 dark:text-emerald-400',
    borderTint: 'border-emerald-500/30 hover:border-emerald-500/60',
    hex: '#10b981',
    category: 'data',
  },
  ARCHIVE: {
    Icon: Archive,
    badge: 'ZIP',
    accentBar: 'from-amber-500 to-yellow-500',
    iconBg: 'bg-amber-500/15 ring-amber-500/30',
    iconText: 'text-amber-600 dark:text-amber-400',
    borderTint: 'border-amber-500/30 hover:border-amber-500/60',
    hex: '#d97706',
    category: 'data',
  },
  EMAIL: {
    Icon: Mail,
    badge: 'EMAIL',
    accentBar: 'from-rose-500 to-orange-500',
    iconBg: 'bg-rose-500/15 ring-rose-500/30',
    iconText: 'text-rose-500 dark:text-rose-400',
    borderTint: 'border-rose-500/30 hover:border-rose-500/60',
    hex: '#e11d48',
    category: 'integrations',
  },
  MQTT: {
    Icon: Radio,
    badge: 'MQTT',
    accentBar: 'from-purple-500 to-indigo-500',
    iconBg: 'bg-purple-500/15 ring-purple-500/30',
    iconText: 'text-purple-500 dark:text-purple-400',
    borderTint: 'border-purple-500/30 hover:border-purple-500/60',
    hex: '#9333ea',
    category: 'integrations',
  },
  REDIS: {
    Icon: Database,
    badge: 'REDIS',
    accentBar: 'from-red-500 to-rose-600',
    iconBg: 'bg-red-500/15 ring-red-500/30',
    iconText: 'text-red-500 dark:text-red-400',
    borderTint: 'border-red-500/30 hover:border-red-500/60',
    hex: '#dc2626',
    category: 'integrations',
  },
  KAFKA: {
    Icon: Layers,
    badge: 'KAFKA',
    accentBar: 'from-slate-600 to-zinc-800',
    iconBg: 'bg-slate-500/15 ring-slate-500/30',
    iconText: 'text-slate-600 dark:text-slate-300',
    borderTint: 'border-slate-500/30 hover:border-slate-500/60',
    hex: '#475569',
    category: 'integrations',
  },
  TRIGGER_MANUAL: {
    Icon: Zap,
    badge: 'TRIGGER',
    accentBar: 'from-amber-500 to-orange-500',
    iconBg: 'bg-amber-500/15 ring-amber-500/35',
    iconText: 'text-amber-600 dark:text-amber-400',
    borderTint: 'border-amber-500/40 hover:border-amber-500/75',
    hex: '#f59e0b',
    category: 'triggers',
  },
  TRIGGER_CRON: {
    Icon: Clock,
    badge: 'CRON',
    accentBar: 'from-emerald-500 to-teal-500',
    iconBg: 'bg-emerald-500/15 ring-emerald-500/35',
    iconText: 'text-emerald-600 dark:text-emerald-400',
    borderTint: 'border-emerald-500/40 hover:border-emerald-500/75',
    hex: '#10b981',
    category: 'triggers',
  },
  TRIGGER_WEBHOOK: {
    Icon: Webhook,
    badge: 'WEBHOOK',
    accentBar: 'from-violet-500 to-fuchsia-500',
    iconBg: 'bg-violet-500/15 ring-violet-500/35',
    iconText: 'text-violet-600 dark:text-violet-400',
    borderTint: 'border-violet-500/40 hover:border-violet-500/75',
    hex: '#8b5cf6',
    category: 'triggers',
  },
  TRIGGER_FILE_WATCH: {
    Icon: FolderSearch,
    badge: 'WATCH',
    accentBar: 'from-sky-500 to-blue-500',
    iconBg: 'bg-sky-500/15 ring-sky-500/35',
    iconText: 'text-sky-600 dark:text-sky-400',
    borderTint: 'border-sky-500/40 hover:border-sky-500/75',
    hex: '#0ea5e9',
    category: 'triggers',
  },
  DATA_SPLIT: {
    Icon: Scissors,
    badge: 'SPLIT',
    accentBar: 'from-teal-500 to-emerald-500',
    iconBg: 'bg-teal-500/15 ring-teal-500/30',
    iconText: 'text-teal-600 dark:text-teal-400',
    borderTint: 'border-teal-500/30 hover:border-teal-500/60',
    hex: '#14b8a6',
    category: 'data',
  },
  DATA_FILTER: {
    Icon: Filter,
    badge: 'FILTER',
    accentBar: 'from-cyan-500 to-sky-500',
    iconBg: 'bg-cyan-500/15 ring-cyan-500/30',
    iconText: 'text-cyan-600 dark:text-cyan-400',
    borderTint: 'border-cyan-500/30 hover:border-cyan-500/60',
    hex: '#06b6d4',
    category: 'data',
  },
  DATA_SORT: {
    Icon: ArrowUpDown,
    badge: 'SORT',
    accentBar: 'from-sky-500 to-indigo-500',
    iconBg: 'bg-sky-500/15 ring-sky-500/30',
    iconText: 'text-sky-600 dark:text-sky-400',
    borderTint: 'border-sky-500/30 hover:border-sky-500/60',
    hex: '#0ea5e9',
    category: 'data',
  },
  DATA_AGGREGATE: {
    Icon: Sigma,
    badge: 'AGGREGATE',
    accentBar: 'from-indigo-500 to-violet-500',
    iconBg: 'bg-indigo-500/15 ring-indigo-500/30',
    iconText: 'text-indigo-600 dark:text-indigo-400',
    borderTint: 'border-indigo-500/30 hover:border-indigo-500/60',
    hex: '#6366f1',
    category: 'data',
  },
  DATA_DEDUPLICATE: {
    Icon: Fingerprint,
    badge: 'DEDUPE',
    accentBar: 'from-amber-500 to-orange-500',
    iconBg: 'bg-amber-500/15 ring-amber-500/30',
    iconText: 'text-amber-600 dark:text-amber-400',
    borderTint: 'border-amber-500/30 hover:border-amber-500/60',
    hex: '#f59e0b',
    category: 'data',
  },
  DATA_MERGE: {
    Icon: GitMerge,
    badge: 'MERGE',
    accentBar: 'from-fuchsia-500 to-purple-500',
    iconBg: 'bg-fuchsia-500/15 ring-fuchsia-500/30',
    iconText: 'text-fuchsia-600 dark:text-fuchsia-400',
    borderTint: 'border-fuchsia-500/30 hover:border-fuchsia-500/60',
    hex: '#d946ef',
    category: 'data',
  },
  SFTP_TRANSFER: {
    Icon: HardDriveUpload,
    badge: 'SFTP',
    accentBar: 'from-emerald-500 to-cyan-600',
    iconBg: 'bg-emerald-500/15 ring-emerald-500/30',
    iconText: 'text-emerald-600 dark:text-emerald-400',
    borderTint: 'border-emerald-500/30 hover:border-emerald-500/60',
    hex: '#10b981',
    category: 'integrations',
  },
  S3_OBJECT: {
    Icon: Cloud,
    badge: 'S3',
    accentBar: 'from-orange-500 to-amber-600',
    iconBg: 'bg-orange-500/15 ring-orange-500/30',
    iconText: 'text-orange-600 dark:text-orange-400',
    borderTint: 'border-orange-500/30 hover:border-orange-500/60',
    hex: '#f97316',
    category: 'integrations',
  },
}

export interface NodeSummary {
  /** Optional small colored pill prefix (e.g., "GET", "POST", "SFTP", "1500ms") */
  chip?: string
  chipTone?: 'neutral' | 'emerald' | 'blue' | 'amber' | 'rose' | 'violet'
  /** Main one-line configuration detail */
  text: string
  /** Optional target variable arrow badge, e.g. `→ myVar` */
  outputVar?: string
}

/** Rich structured summary displayed inside the upgraded canvas node card. */
export function getStepSummary(step: AutomationStep, sequenceNameById?: Map<string, string>): NodeSummary {
  const p = step.params
  switch (step.type) {
    case 'DELAY': {
      const ms = p.duration ?? 1000
      const formatted = ms >= 1000 && ms % 1000 === 0 ? `${ms / 1000}s` : `${ms}ms`
      return { chip: formatted, chipTone: 'amber', text: 'Pause execution' }
    }
    case 'OCR':
      return {
        chip: p.ocrHost?.trim() ? p.ocrHost.trim() : `${(p.message || '').length}ch`,
        chipTone: 'rose',
        text: p.message?.trim() || 'Configure payload',
        outputVar: p.ocrSaveAs?.trim() || undefined,
      }
    case 'FIXED_TAG': {
      const upcLines = (p.upcList || '').split('\n').filter((l) => l.trim()).length
      const epcLines = (p.epcList || '').split('\n').filter((l) => l.trim()).length
      const parts: string[] = []
      if (upcLines > 0) parts.push(`${upcLines} UPC`)
      if (epcLines > 0) parts.push(`${epcLines} EPC`)
      if (parts.length === 0 && (p.upc || p.epc)) parts.push(p.upc || p.epc || '')
      return {
        chip: (p.driver || 'llrp').toUpperCase(),
        chipTone: 'blue',
        text: parts.length > 0 ? parts.join(' + ') : 'Configure tags',
        outputVar: 'epcs',
      }
    }
    case 'HANDHELD_TAG': {
      const upcLines = (p.upcList || '').split('\n').filter((l) => l.trim()).length
      const epcLines = (p.epcList || '').split('\n').filter((l) => l.trim()).length
      const parts: string[] = []
      if (upcLines > 0) parts.push(`${upcLines} UPC`)
      if (epcLines > 0) parts.push(`${epcLines} EPC`)
      return {
        chip: p.handheldPort && p.handheldPort !== '10472' ? `:${p.handheldPort}` : 'HH',
        chipTone: 'emerald',
        text: parts.length > 0 ? parts.join(' + ') : 'Configure tags',
        outputVar: 'epcs',
      }
    }
    case 'CUSTOM_MESSAGE': {
      const mode = p.tcpMode ?? 'oneshot'
      const hostPort = `${p.tcpHost?.trim() || '{{host}}'}:${p.port || '12345'}`
      if (mode === 'client_connect') {
        return { chip: 'CONNECT', chipTone: 'emerald', text: hostPort }
      }
      if (mode === 'client_disconnect') {
        return { chip: 'CLOSE', chipTone: 'neutral', text: 'Disconnect TCP client' }
      }
      if (mode === 'client_send') {
        return {
          chip: p.tcpHex ? 'CLI HEX' : 'CLI SEND',
          chipTone: 'violet',
          text: p.message?.trim() || 'Configure payload',
          outputVar: p.tcpSaveResponseAs?.trim() || undefined,
        }
      }
      if (mode === 'server_start') {
        return {
          chip: 'LISTEN',
          chipTone: 'emerald',
          text: `${p.tcpHost?.trim() || '0.0.0.0'}:${p.port || '9000'}`,
        }
      }
      if (mode === 'server_stop') {
        return { chip: 'STOP SRV', chipTone: 'rose', text: 'Stop TCP server' }
      }
      if (mode === 'server_send') {
        return {
          chip: p.tcpHex ? 'SRV HEX' : 'BROADCAST',
          chipTone: 'blue',
          text: p.message?.trim() || 'Configure broadcast payload',
        }
      }
      if (mode === 'server_wait') {
        return {
          chip: 'WAIT RX',
          chipTone: 'amber',
          text: `Timeout ${p.tcpTimeoutMs ?? 10000}ms`,
          outputVar: p.tcpSaveResponseAs?.trim() || 'tcpRx',
        }
      }
      return {
        chip: p.tcpHex ? 'HEX' : p.port ? `:${p.port}` : 'TCP',
        chipTone: 'violet',
        text: p.message?.trim() || hostPort,
        outputVar: p.tcpSaveResponseAs?.trim() || undefined,
      }
    }
    case 'EDGE_BLOCK':
      return {
        chip: 'INVOKE',
        chipTone: 'blue',
        text: p.edgeBlockName || 'Select Edge block',
      }
    case 'EDGE_PROCESS': {
      const action = p.edgeProcessAction === 'stop' ? 'STOP' : 'START'
      return {
        chip: action,
        chipTone: action === 'STOP' ? 'rose' : 'emerald',
        text: p.edgeProcessName || 'Select process',
      }
    }
    case 'SET_VARIABLE':
      return {
        chip: (p.varType || 'string').toUpperCase(),
        chipTone: 'amber',
        text: p.varValue ? `= ${p.varValue}` : '(empty)',
        outputVar: p.varName || undefined,
      }
    case 'DB_QUERY':
      return {
        chip: 'SELECT',
        chipTone: 'violet',
        text: p.dbSql?.trim() || 'Configure SQL query',
        outputVar: p.dbSaveAs || undefined,
      }
    case 'DB_EXEC':
      return {
        chip: 'SQL',
        chipTone: 'violet',
        text: p.dbSql?.trim() || 'Configure SQL statement',
        outputVar: p.dbSaveAffectedAs || p.dbSaveInsertIdAs || undefined,
      }
    case 'HTTP_REQUEST': {
      const m = (p.httpMethod || 'GET').toUpperCase()
      const tone =
        m === 'GET' ? 'emerald' : m === 'POST' ? 'blue' : m === 'DELETE' ? 'rose' : 'amber'
      return {
        chip: m,
        chipTone: tone,
        text: p.httpUrl?.trim() || 'Configure URL',
        outputVar: p.httpSaveJsonAs || p.httpSaveBodyAs || p.httpSaveStatusAs || undefined,
      }
    }
    case 'RUN_SCRIPT':
      return {
        chip: p.scriptInline
          ? (p.scriptLang && p.scriptLang !== 'auto' ? p.scriptLang.toUpperCase() : 'INLINE')
          : 'FILE',
        chipTone: 'emerald',
        text: p.scriptInline
          ? (p.scriptInlineText?.split('\n')[0] || 'Inline script')
          : (p.scriptPath || 'Select script'),
        outputVar: p.scriptSaveStdoutAs || undefined,
      }
    case 'CODE': {
      const lang: CodeLanguage = p.codeLanguage ?? 'javascript'
      const meta = CODE_LANGUAGE_OPTIONS.find((o) => o.value === lang)
      const firstLine = p.codeSource
        ?.split('\n')
        .map((l) => l.trim())
        .find((l) => l && !l.startsWith('//') && !l.startsWith('#') && !l.startsWith('REM ') && !l.startsWith('::'))
      return {
        chip: meta?.badge ?? 'CODE',
        chipTone: meta?.builtIn ? 'amber' : 'violet',
        text: firstLine || `${meta?.label ?? lang} snippet`,
        outputVar: p.codeSaveStdoutAs?.trim() || undefined,
      }
    }
    case 'CALL_SEQUENCE': {
      const name = p.callSequenceId ? sequenceNameById?.get(p.callSequenceId) : undefined
      return {
        chip: 'SUB',
        chipTone: 'violet',
        text: name ? `"${name}"` : p.callSequenceId ? 'Linked sequence' : 'Select sequence',
      }
    }
    case 'CONDITION': {
      const opMeta = CONDITION_OPS.find((o) => o.value === (p.condOp ?? 'eq'))
      const left = p.condLeft || '?'
      return {
        chip: 'IF',
        chipTone: 'violet',
        text:
          opMeta?.needsRight === false
            ? `${left} ${opMeta.label}`
            : `${left} ${opMeta?.label ?? '='} ${p.condRight ?? ''}`,
      }
    }
    case 'ASSERT': {
      const opMeta = CONDITION_OPS.find((o) => o.value === (p.condOp ?? 'eq'))
      return {
        chip: 'CHECK',
        chipTone: 'rose',
        text: `${p.condLeft || '?'} ${opMeta?.label ?? '='} ${opMeta?.needsRight === false ? '' : p.condRight ?? ''}`.trim(),
      }
    }
    case 'WAIT_UNTIL':
      return {
        chip: `≤${p.waitTimeoutMs ?? 10000}ms`,
        chipTone: 'blue',
        text: `${p.condLeft || '?'} (poll ${p.waitPollMs ?? 500}ms)`,
      }
    case 'FOR_EACH': {
      const name = p.forEachSequenceId ? sequenceNameById?.get(p.forEachSequenceId) : undefined
      return {
        chip: 'EACH',
        chipTone: 'violet',
        text: name ? `${p.forEachSource || '?'} → "${name}"` : p.forEachSource || 'Configure source',
        outputVar: p.forEachItemAs || 'item',
      }
    }
    case 'LOOP_N': {
      const name = p.loopSequenceId ? sequenceNameById?.get(p.loopSequenceId) : undefined
      return {
        chip: `×${p.loopCount || '?'}`,
        chipTone: 'violet',
        text: name ? `Run "${name}"` : 'Select target sequence',
        outputVar: p.loopIndexAs || 'i',
      }
    }
    case 'STOP':
      return {
        chip: p.stopScope === 'run' ? 'HALT RUN' : 'END SEQ',
        chipTone: 'neutral',
        text: p.stopMessage || (p.stopScope === 'run' ? 'End whole run' : 'End sequence'),
      }
    case 'GENERATE':
      return {
        chip: (p.generateKind ?? 'uuid').toUpperCase(),
        chipTone: 'amber',
        text: 'Generate value',
        outputVar: p.generateSaveAs || undefined,
      }
    case 'COMMENT':
      return {
        text: p.commentText?.trim() || 'Double-click to write a note…',
      }
    case 'LOG':
      return {
        chip: (p.logLevel || 'info').toUpperCase(),
        chipTone: p.logLevel === 'error' ? 'rose' : p.logLevel === 'warn' ? 'amber' : 'blue',
        text: p.logMessage?.trim() || 'Configure log message',
      }
    case 'TRANSFORM':
      return {
        chip: (p.transformOp ?? 'trim').toUpperCase(),
        chipTone: 'emerald',
        text: p.transformInput || 'Input value',
        outputVar: p.transformSaveAs || undefined,
      }
    case 'NOTIFY':
      return {
        chip: p.notifyDesktop ? 'OS' : (p.notifyLevel || 'info').toUpperCase(),
        chipTone: p.notifyLevel === 'error' ? 'rose' : p.notifyLevel === 'success' ? 'emerald' : 'blue',
        text: p.notifyMessage?.trim() || 'Notification message',
      }
    case 'SSH_EXEC':
      return {
        chip: p.sshPort && p.sshPort !== '22' ? `:${p.sshPort}` : 'SSH',
        chipTone: 'emerald',
        text: p.sshCommand?.trim() || `${p.sshUser || 'user'}@${p.sshHost || 'host'}`,
        outputVar: p.sshSaveStdoutAs || undefined,
      }
    case 'PING_PORT': {
      const m = (p.probeMode || 'tcp').toUpperCase()
      return {
        chip: m,
        chipTone: 'blue',
        text:
          m === 'HTTP'
            ? p.probeUrl?.trim() || 'Configure URL'
            : `${p.probeHost?.trim() || '{{host}}'}${m === 'TCP' && p.probePort ? `:${p.probePort}` : ''}`,
        outputVar: p.probeSaveAliveAs || p.probeSaveLatencyAs || undefined,
      }
    }
    case 'WEBSOCKET':
      return {
        chip: p.wsWaitForMessage ? 'WS RX' : 'WS TX',
        chipTone: 'violet',
        text: p.wsUrl?.trim() || 'Configure ws:// URL',
        outputVar: p.wsSaveAs || undefined,
      }
    case 'WEBHOOK_SEND':
      return {
        chip: (p.webhookPreset || 'slack').toUpperCase(),
        chipTone: 'rose',
        text: p.webhookMessage?.trim() || p.webhookUrl?.trim() || 'Configure webhook',
        outputVar: p.webhookSaveStatusAs || undefined,
      }
    case 'CSV_JSON':
      return {
        chip: (p.csvJsonOp || 'csvToJson').toUpperCase(),
        chipTone: 'emerald',
        text: p.csvJsonInput || 'Configure data input',
        outputVar: p.csvJsonSaveAs || undefined,
      }
    case 'CRYPTO_HASH':
      return {
        chip: (p.cryptoOp || 'sha256').toUpperCase(),
        chipTone: 'amber',
        text: p.cryptoOp === 'randomToken' ? `${p.cryptoByteLength ?? 24} bytes` : p.cryptoInput || 'Configure input',
        outputVar: p.cryptoSaveAs || undefined,
      }
    case 'DATETIME':
      return {
        chip: (p.dtOp || 'now').toUpperCase(),
        chipTone: 'blue',
        text: p.dtFormat || 'ISO',
        outputVar: p.dtSaveAs || undefined,
      }
    case 'CLIPBOARD':
      return {
        chip: (p.clipboardMode || 'write').toUpperCase(),
        chipTone: 'neutral',
        text: p.clipboardMode === 'read' ? 'Read OS clipboard' : p.clipboardText || 'Copy text',
        outputVar: p.clipboardMode === 'read' ? p.clipboardSaveAs || 'clipboardText' : undefined,
      }
    case 'OPEN_APP':
      return {
        chip: (p.openMode || 'url').toUpperCase(),
        chipTone: 'blue',
        text: p.openTarget?.trim() || 'Configure URL or path',
      }
    case 'PROMPT_INPUT':
      return {
        chip: (p.promptMode || 'text').toUpperCase(),
        chipTone: 'amber',
        text: p.promptMessage?.trim() || 'Ask user input',
        outputVar: p.promptSaveAs || 'userInput',
      }
    case 'PARALLEL_BRANCH': {
      const n = p.parallelBranches?.length ?? 2
      return {
        chip: `${n}× PAR`,
        chipTone: 'blue',
        text: `Wait: ${p.parallelWaitMode || 'all'} → After All`,
      }
    }
    case 'SWITCH': {
      const n = p.switchCases?.length ?? 0
      return {
        chip: `${n} CASES`,
        chipTone: 'blue',
        text: p.switchValue || 'Switch value',
      }
    }
    case 'RANDOM': {
      const n = p.randomBranches?.length ?? 0
      return {
        chip: `${n} PATHS`,
        chipTone: 'violet',
        text: 'Weighted random router',
        outputVar: p.randomSaveAs || undefined,
      }
    }
    case 'FILE_READ':
    case 'FILE_WRITE':
    case 'FILE_LIST': {
      const prov = (p.fileLocation || p.fileStorageProvider || 'local').toUpperCase()
      return {
        chip: prov,
        chipTone: prov === 'S3' ? 'amber' : prov === 'SFTP' || prov === 'FTP' ? 'violet' : 'emerald',
        text: p.filePath?.trim() || 'Configure path',
        outputVar: p.fileSaveAs || p.fileSaveListAs || undefined,
      }
    }
    case 'KV_STORE':
      return {
        chip: (p.kvOp || 'get').toUpperCase(),
        chipTone: 'amber',
        text: `${p.kvNamespace || 'default'}:${p.kvKey || '*'}`,
        outputVar: p.kvSaveAs || 'kvValue',
      }
    case 'RATE_LIMIT':
      return {
        chip: (p.rlMode || 'rateLimit').toUpperCase(),
        chipTone: 'amber',
        text: `${p.rlKey || 'default'} (${p.rlMaxHits ?? 1}/${p.rlWindowSec ?? 600}s)`,
        outputVar: p.rlSaveAs || undefined,
      }
    case 'WAIT_EVENT':
      return {
        chip: (p.waitEventMode || 'manual').toUpperCase(),
        chipTone: 'blue',
        text: p.waitEventMode === 'webhook' ? p.waitWebhookPath || '/wait/resume' : p.waitEventMode === 'file' ? p.waitFileDir || 'Watch folder' : p.waitManualMessage || 'Manual resume',
        outputVar: p.waitSavePrefix || 'event',
      }
    case 'SPEAK':
      return {
        chip: 'TTS',
        chipTone: 'violet',
        text: p.speakText?.trim() || 'Speak text',
      }
    case 'COMPARE':
      return {
        chip: (p.compareMode || 'text').toUpperCase(),
        chipTone: 'emerald',
        text: `${(p.compareLeft || '').slice(0, 14)} vs ${(p.compareRight || '').slice(0, 14)}`,
        outputVar: p.compareSaveAs || 'diffResult',
      }
    case 'AI_PROMPT':
      return {
        chip: (p.aiProvider || 'gemini').toUpperCase(),
        chipTone: 'violet',
        text: p.aiModel || p.aiPrompt?.slice(0, 36) || 'Configure AI prompt',
        outputVar: p.aiSaveAs || 'aiResponse',
      }
    case 'REPORT':
      return {
        chip: (p.reportFormat || 'html').toUpperCase(),
        chipTone: 'emerald',
        text: p.reportTitle || 'Automation Report',
        outputVar: p.reportSavePathAs || 'reportPath',
      }
    case 'SYSTEM_INFO':
      return {
        chip: (p.sysInfoMetric || 'summary').toUpperCase(),
        chipTone: 'blue',
        text: p.sysInfoDiskPath || `Collect ${p.sysInfoMetric || 'summary'} metrics`,
        outputVar: p.sysInfoSaveAs || 'sysInfo',
      }
    case 'GIT':
      return {
        chip: (p.gitOp || 'status').toUpperCase(),
        chipTone: 'amber',
        text: p.gitRepoPath?.trim() || 'Configure repo path',
        outputVar: p.gitSaveAs || 'gitOutput',
      }
    case 'DOCKER':
      return {
        chip: (p.dockerOp || 'ps').toUpperCase(),
        chipTone: 'blue',
        text: p.dockerContainer?.trim() || (p.dockerOp === 'ps' ? 'All containers' : 'Configure container'),
        outputVar: p.dockerSaveAs || 'dockerOutput',
      }
    case 'SCREENSHOT':
      return {
        chip: (p.screenshotMode || 'screenshot').toUpperCase(),
        chipTone: 'rose',
        text: p.screenshotOutputPath?.trim() || `Display #${p.screenshotDisplayIndex ?? 0}`,
        outputVar: p.screenshotSaveAs || 'screenshotPath',
      }
    case 'BROWSER':
      return {
        chip: p.browserHeadless === false ? 'VISIBLE' : 'HEADLESS',
        chipTone: 'blue',
        text: p.browserUrl?.trim() || 'Scripted browser actions',
        outputVar: p.browserSaveAs || 'browser',
      }
    case 'SPREADSHEET':
      return {
        chip: p.sheetBackend === 'gsheets' ? 'GSHEETS' : 'EXCEL',
        chipTone: 'emerald',
        text: p.sheetBackend === 'gsheets' ? (p.gsheetsRange || 'Google Sheet') : (p.sheetPath?.trim() || 'Configure .xlsx'),
        outputVar: p.sheetSaveAs || 'sheetData',
      }
    case 'ARCHIVE':
      return {
        chip: (p.archiveOp || 'zip').toUpperCase(),
        chipTone: 'amber',
        text: p.archiveSourcePath?.trim() || 'Configure archive path',
        outputVar: p.archiveSaveAs || 'archiveResult',
      }
    case 'EMAIL':
      return {
        chip: p.emailMode === 'imap_fetch' ? 'IMAP' : 'SMTP',
        chipTone: 'rose',
        text: p.emailMode === 'imap_fetch' ? (p.emailHost || 'Fetch inbox') : (p.emailTo || p.emailSubject || 'Send email'),
        outputVar: p.emailSaveAs || 'emailResult',
      }
    case 'MQTT':
      return {
        chip: (p.mqttOp || 'publish').toUpperCase(),
        chipTone: 'violet',
        text: p.mqttTopic?.trim() || p.mqttUrl || 'Configure MQTT',
        outputVar: p.mqttOp === 'publish' ? undefined : p.mqttSaveAs || 'mqttMsg',
      }
    case 'REDIS':
      return {
        chip: (p.redisOp || 'get').toUpperCase(),
        chipTone: 'rose',
        text: p.redisKey?.trim() || p.redisCommand || 'Configure Redis',
        outputVar: p.redisSaveAs || 'redisValue',
      }
    case 'KAFKA':
      return {
        chip: p.kafkaOp === 'consume_batch' ? 'CONSUME' : 'PRODUCE',
        chipTone: 'neutral',
        text: p.kafkaTopic?.trim() || p.kafkaBrokers || 'Configure Kafka',
        outputVar: p.kafkaSaveAs || 'kafkaResult',
      }
    case 'TRIGGER_MANUAL':
      return {
        chip: 'MANUAL',
        chipTone: 'amber',
        text: p.triggerSamplePayload?.trim() ? 'With sample payload' : 'Click Run to trigger',
        outputVar: p.triggerSaveAs || 'triggerData',
      }
    case 'TRIGGER_CRON':
      return {
        chip: 'CRON',
        chipTone: 'emerald',
        text: p.triggerCronExpr?.trim() || '*/5 * * * *',
        outputVar: p.triggerSaveAs || 'triggerData',
      }
    case 'TRIGGER_WEBHOOK':
      return {
        chip: p.triggerWebhookMethod || 'POST',
        chipTone: 'violet',
        text: `:${p.triggerWebhookPort || 8989}${p.triggerWebhookPath || '/hook/start'}`,
        outputVar: p.triggerSaveAs || 'webhookPayload',
      }
    case 'TRIGGER_FILE_WATCH':
      return {
        chip: (p.triggerWatchEvents || 'add').toUpperCase(),
        chipTone: 'blue',
        text: p.triggerWatchPath?.trim() || p.triggerWatchPattern || 'Configure watch folder',
        outputVar: p.triggerSaveAs || 'fileEvent',
      }
    case 'DATA_SPLIT':
      return {
        chip: 'SPLIT',
        chipTone: 'emerald',
        text: p.dataField ? `${p.dataInput || 'items'} → .${p.dataField}` : (p.dataInput || 'Split array'),
        outputVar: p.dataSaveAs || 'splitItems',
      }
    case 'DATA_FILTER':
      return {
        chip: (p.dataOperator || 'eq').toUpperCase(),
        chipTone: 'blue',
        text: `${p.dataField || 'item'} ${p.dataOperator || 'eq'} ${p.dataValue ?? ''}`.trim(),
        outputVar: p.dataSaveAs || 'filteredItems',
      }
    case 'DATA_SORT':
      return {
        chip: (p.dataSortDir || 'asc').toUpperCase(),
        chipTone: 'blue',
        text: `By ${p.dataField || 'value'}${p.dataSortNumeric ? ' (num)' : ''}`,
        outputVar: p.dataSaveAs || 'sortedItems',
      }
    case 'DATA_AGGREGATE':
      return {
        chip: (p.dataAggOp || 'sum').toUpperCase(),
        chipTone: 'violet',
        text: p.dataGroupBy ? `${p.dataField || '*'} grouped by ${p.dataGroupBy}` : (p.dataField || 'All items'),
        outputVar: p.dataSaveAs || 'aggResult',
      }
    case 'DATA_DEDUPLICATE':
      return {
        chip: 'UNIQUE',
        chipTone: 'amber',
        text: p.dataField ? `By key: ${p.dataField}` : 'By exact value',
        outputVar: p.dataSaveAs || 'uniqueItems',
      }
    case 'DATA_MERGE':
      return {
        chip: (p.dataMergeMode || 'append').toUpperCase(),
        chipTone: 'violet',
        text: `${p.dataInput || 'A'} + ${p.dataInputB || 'B'}`,
        outputVar: p.dataSaveAs || 'mergedItems',
      }
    case 'SFTP_TRANSFER':
      return {
        chip: (p.sftpOp || 'download').toUpperCase(),
        chipTone: 'emerald',
        text: p.sftpRemotePath?.trim() || p.sftpHost || 'Configure SFTP',
        outputVar: p.sftpSaveAs || 'sftpResult',
      }
    case 'S3_OBJECT':
      return {
        chip: (p.s3Op || 'get').toUpperCase(),
        chipTone: 'amber',
        text: p.s3Bucket ? `s3://${p.s3Bucket}/${p.s3Key || ''}` : (p.s3Key || 'Configure S3'),
        outputVar: p.s3SaveAs || 's3Result',
      }
    default: {
      const entry = catalogEntry(step.type)
      return { text: entry?.description ?? '' }
    }
  }
}
