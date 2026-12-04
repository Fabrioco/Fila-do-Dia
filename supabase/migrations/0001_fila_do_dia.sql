-- Fila do Dia — schema Supabase v1
-- Rode no SQL Editor do projeto Supabase do Order Flow.
-- Cada usuário só vê os próprios leads (RLS por owner_id = auth.uid()).

create extension if not exists "pgcrypto";

create table if not exists public.fila_leads (
  id text primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  place_id text,
  nome text not null,
  cidade text not null default '',
  bairro text not null default '',
  telefone text not null,
  email text,
  instagram text,
  site text,
  endereco text,
  maps_url text,
  nota numeric,
  avaliacoes integer not null default 0,
  origem text not null default '',
  status text not null default 'novo'
    check (status in (
      'novo', 'm1_enviada', 'fu1_enviada', 'fu2_enviada',
      'respondeu', 'sem_interesse', 'nao_contatar', 'cliente'
    )),
  proxima_acao_em date,
  ultima_interacao_em timestamptz,
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create index if not exists fila_leads_owner_updated_idx
  on public.fila_leads (owner_id, updated_at);

create index if not exists fila_leads_owner_status_idx
  on public.fila_leads (owner_id, status);

create unique index if not exists fila_leads_owner_telefone_idx
  on public.fila_leads (owner_id, telefone)
  where deleted = false;

create table if not exists public.fila_interactions (
  id text primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  lead_id text not null,
  tipo text not null,
  texto text,
  resultado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create index if not exists fila_interactions_owner_updated_idx
  on public.fila_interactions (owner_id, updated_at);

create index if not exists fila_interactions_lead_idx
  on public.fila_interactions (lead_id);

alter table public.fila_leads enable row level security;
alter table public.fila_interactions enable row level security;

drop policy if exists "fila_leads_select_own" on public.fila_leads;
create policy "fila_leads_select_own"
  on public.fila_leads for select
  using (owner_id = auth.uid());

drop policy if exists "fila_leads_insert_own" on public.fila_leads;
create policy "fila_leads_insert_own"
  on public.fila_leads for insert
  with check (owner_id = auth.uid());

drop policy if exists "fila_leads_update_own" on public.fila_leads;
create policy "fila_leads_update_own"
  on public.fila_leads for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "fila_leads_delete_own" on public.fila_leads;
create policy "fila_leads_delete_own"
  on public.fila_leads for delete
  using (owner_id = auth.uid());

drop policy if exists "fila_interactions_select_own" on public.fila_interactions;
create policy "fila_interactions_select_own"
  on public.fila_interactions for select
  using (owner_id = auth.uid());

drop policy if exists "fila_interactions_insert_own" on public.fila_interactions;
create policy "fila_interactions_insert_own"
  on public.fila_interactions for insert
  with check (owner_id = auth.uid());

drop policy if exists "fila_interactions_update_own" on public.fila_interactions;
create policy "fila_interactions_update_own"
  on public.fila_interactions for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "fila_interactions_delete_own" on public.fila_interactions;
create policy "fila_interactions_delete_own"
  on public.fila_interactions for delete
  using (owner_id = auth.uid());
