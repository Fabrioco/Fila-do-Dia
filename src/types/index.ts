export type LeadStatus =
  | 'novo'
  | 'm1_enviada'
  | 'fu1_enviada'
  | 'fu2_enviada'
  | 'respondeu'
  | 'sem_interesse'
  | 'nao_contatar'
  | 'cliente';

export type TouchType = 'm1' | 'fu1' | 'fu2';

export type LeadFilter = 'todos' | 'novo' | 'enviados' | 'respondeu' | 'nao_contatar';

export type Lead = {
  id: string;
  place_id: string | null;
  nome: string;
  cidade: string;
  bairro: string;
  telefone: string;
  email: string | null;
  instagram: string | null;
  site: string | null;
  endereco: string | null;
  maps_url: string | null;
  nota: number | null;
  avaliacoes: number;
  origem: string;
  status: LeadStatus;
  proxima_acao_em: string | null;
  ultima_interacao_em: string | null;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
  dirty: number;
  deleted: number;
};

export type Interaction = {
  id: string;
  lead_id: string;
  tipo: string;
  texto: string | null;
  variacao: string | null;
  resultado: string | null;
  created_at: string;
  updated_at: string;
  dirty: number;
  deleted: number;
};

export type Dashboard = {
  sentToday: number;
  sentThisWeek: number;
  dailyGoal: number;
  weeklyGoal: number;
  streak: number;
  novos: number;
  followUps: number;
  respondeu: number;
  naoContatar: number;
  total: number;
};

export type SyncResult = {
  pushed: number;
  pulled: number;
  at: string;
};

export type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

export const STATUS_LABEL: Record<LeadStatus, string> = {
  novo: 'Novo',
  m1_enviada: 'M1 enviada',
  fu1_enviada: 'FU1 enviada',
  fu2_enviada: 'FU2 enviada',
  respondeu: 'Respondeu',
  sem_interesse: 'Sem interesse',
  nao_contatar: 'Não contatar',
  cliente: 'Cliente',
};

export const STATUS_TONE: Record<LeadStatus, Tone> = {
  novo: 'brand',
  m1_enviada: 'neutral',
  fu1_enviada: 'warning',
  fu2_enviada: 'warning',
  respondeu: 'success',
  sem_interesse: 'danger',
  nao_contatar: 'danger',
  cliente: 'success',
};

export const TOUCH_LABEL: Record<TouchType, string> = {
  m1: 'Mensagem 1',
  fu1: 'Follow-up 1',
  fu2: 'Follow-up 2',
};

export const TOUCH_TITLE: Record<TouchType, string> = {
  m1: 'Abrir WhatsApp — Mensagem 1',
  fu1: 'Abrir WhatsApp — Follow-up 1',
  fu2: 'Abrir WhatsApp — Follow-up 2',
};
