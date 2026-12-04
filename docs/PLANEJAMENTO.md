# Fila do Dia — Planejamento versionado

App Android (Expo/React Native) de prospecção do **Order Flow**: uma fila diária de leads,
abertura manual do WhatsApp com mensagem pronta, follow-ups com data marcada e lista
"Não contatar".

Este documento é a fonte da verdade do produto. Cada versão tem escopo fechado e critérios de
aceite. O que não estiver na versão atual entra na próxima — sem aumentar o escopo no meio.

---

## 1. Princípios que não mudam

1. **Envio sempre manual.** O app nunca dispara mensagem. Ele apenas abre `wa.me` com o texto
   pronto; quem aperta "enviar" é a pessoa. Isso mantém o número principal fora de risco de
   banimento e respeita a regra 9 do documento original.
2. **Offline primeiro.** A fila do dia funciona sem internet. O Supabase é sincronização, não
   dependência de operação.
3. **IA só com fatos do kit.** Qualquer texto gerado (variações locais, Meta AI ou versões
   futuras) só pode usar os fatos da seção 8. Nada de promessa de posição no Google, número de
   clientes, desconto ou prazo que não esteja no kit.
4. **Opt-out é definitivo.** "Sem interesse" e "Não contatar" saem da fila e dos follow-ups.
   O bloqueio só é revertido por ação manual explícita.
5. **Uma decisão por tela.** A pessoa está na rua, com uma mão. Cada tela responde "o que eu
   faço agora?".

---

## 2. Fluxo diário (v1)

1. Abre o app em **Hoje**: vê a meta (15–20), quantos já enviou e a fila priorizada.
2. Toca em **Abrir M1** → WhatsApp abre com a mensagem personalizada.
3. Envia manualmente e volta ao app; confirma "Sim, enviei".
4. O lead vira `m1_enviada` e recebe próxima ação em **3 dias**.
5. Em **Follow-ups**, quem venceu recebe FU1 (mais 4 dias) e depois FU2 (fecha a cadência).
6. Se respondeu, vira `respondeu`; se pediu para parar, vira `nao_contatar`.
7. Ao bater a meta, a fila do dia zera e o app sugere parar.

Cadência padrão:

| Toque | Quando          | Próxima ação       |
| ----- | --------------- | ------------------ |
| M1    | lead novo       | +3 dias            |
| FU1   | 3 dias após M1  | +4 dias            |
| FU2   | 4 dias após FU1 | encerra a cadência |

---

## 3. Arquitetura

```
Expo (Android)                        Supabase                     n8n (externo)
┌────────────────────────┐      ┌────────────────────────┐      ┌────────────────────┐
│ Expo Router + NativeWind│      │ auth.users             │      │ enriquece leads    │
│ SQLite local (fonte)   │ ───► │ fila_leads             │ ◄─── │ grava novos leads  │
│ sync manual (pull/push)│      │ fila_interactions      │      │ rotinas de apoio   │
└────────────────────────┘      └────────────────────────┘      └────────────────────┘
```

- **App**: Expo SDK 58, Expo Router, TypeScript, NativeWind 4 (Tailwind 3).
- **Banco local**: `expo-sqlite`, fonte da verdade enquanto offline.
- **Banco remoto**: Supabase (Postgres + Auth + RLS). O app autentica com e-mail/senha.
- **n8n**: pode criar/atualizar leads no Supabase. O app puxa na sincronização seguinte.
- **Sem servidor próprio na v1.**

### Estrutura de pastas

```
src/
  app/            rotas (Expo Router)
    (tabs)/       Hoje, Follow-ups, Leads, Ajustes
    lead/[id].tsx detalhe do lead
  components/     UI (botão, card, badge, stat, lead-card)
  data/           seed da Fase 0
  db/             schema SQLite, repositórios, seed, provider
  lib/            datas, telefone, mensagens, WhatsApp, Supabase, sync
  types/          tipos e rótulos
supabase/
  migrations/     SQL versionado do projeto Supabase
docs/
  PLANEJAMENTO.md este documento
```

---

## 4. Modelo de dados

### `leads` (SQLite e `fila_leads` no Supabase)

Campos principais: `id`, `owner_id` (só remoto), `place_id`, `nome`, `cidade`, `bairro`,
`telefone`, `email`, `instagram`, `site`, `endereco`, `maps_url`, `nota`, `avaliacoes`,
`origem`, `status`, `proxima_acao_em`, `ultima_interacao_em`, `observacoes`, `created_at`,
`updated_at`, `dirty` (só local), `deleted`.

### `interactions` (SQLite e `fila_interactions` no Supabase)

`id`, `lead_id`, `tipo` (`m1`, `fu1`, `fu2`, `status`, `nota`), `texto`, `resultado`,
`created_at`, `updated_at`, `deleted`.

### `settings` e `sync_state` (só local)

- `daily_goal` (padrão 20).
- `weekly_goal` (padrão `daily_goal × 5`, arredondado para dezena).
- `routine_enabled`, `routine_time`, `routine_followup_enabled` e `routine_followup_time`.
- `last_pull_at` e `last_sync_at`.

### Máquina de estados

```
novo ──M1──► m1_enviada ──FU1──► fu1_enviada ──FU2──► fu2_enviada
  │              │                    │
  └──────────────┴────────────────────┴──► respondeu / sem_interesse / nao_contatar / cliente
```

- `sem_interesse` e `nao_contatar` são bloqueios: não aparecem em Hoje nem em Follow-ups.
- `respondeu` e `cliente` também saem das filas ativas.
- Status é sempre alterável no detalhe do lead (com confirmação para "Não contatar").

---

## 5. Sincronização v1

- **Manual**: botão "Sincronizar agora" em Ajustes. Sem background sync na v1.
- **Autenticação**: e-mail/senha via Supabase Auth; sessão persistida no AsyncStorage.
- **Push**: envia linhas com `dirty = 1`; zera a flag só se `updated_at` não mudou durante o envio.
- **Pull**: busca linhas com `updated_at > last_pull_at`, ordenadas; aplica se a remota for mais
  nova que a local (last-write-wins).
- **Exclusão**: soft delete (`deleted = true`) para propagar a remoção.
- **RLS**: cada usuário só acessa `owner_id = auth.uid()`.

Limitações conhecidas da v1 (endereçadas depois):

- LWW depende do relógio do aparelho; com um único device é suficiente.
- Sem resolução de conflito por campo.
- Sem sincronização automática nem fila de retry.
- Settings não sincronizam (ficam por aparelho).
- O banco local não é separado por usuário: use uma conta por aparelho na v1.

### Contrato com o n8n

O n8n pode inserir/atualizar leads direto em `public.fila_leads`. Regras:

- `id` estável (use o `place_id` do Google ou um UUID).
- `owner_id` = id do usuário em `auth.users` que usa o app.
- `status = 'novo'` para entrar na fila.
- `updated_at = now()` em toda escrita (é o que o pull usa como cursor).
- Telefone normalizado com `55` + DDD + número, só dígitos.
- Não criar duplicado com o mesmo telefone para o mesmo `owner_id`.

```sql
insert into public.fila_leads
  (id, owner_id, nome, cidade, bairro, telefone, status, origem, updated_at)
values
  ('places/ChIJ...', '00000000-0000-0000-0000-000000000000',
   'Lanchonete Exemplo', 'Sumaré', 'Centro', '5519999999999',
   'novo', 'n8n / Google Maps', now())
on conflict (id) do update set
  nome = excluded.nome,
  bairro = excluded.bairro,
  telefone = excluded.telefone,
  updated_at = now();
```

O app só vê o lead depois de **Ajustes → Sincronizar agora**.

---

## 6. v1 — Escopo fechado

**Objetivo:** permitir operar a Fase 0 inteira pelo celular, offline, sem planilha no meio.

### Entregue

- [x] Seed com os 15 leads da Fase 0 (Sumaré, Hortolândia, Campinas).
- [x] Banco SQLite com migrations por `user_version` e seed idempotente.
- [x] Aba **Hoje** com meta diária, progresso, estatísticas e fila priorizada por nota.
- [x] Mensagens M1, FU1 e FU2 do kit, personalizadas com nome e bairro.
- [x] Abertura do WhatsApp via `wa.me` e confirmação de envio.
- [x] Cadência automática de datas (3 e 4 dias) e aba **Follow-ups**.
- [x] Aba **Leads** com busca, filtros de status e cidade.
- [x] Detalhe do lead: contato, Maps, Instagram, site, histórico, observações.
- [x] Mudança de status, incluindo **Não contatar** com confirmação.
- [x] Ajustes: meta diária, restaurar seed, login e sincronização Supabase.
- [x] Tema claro/escuro, layout mobile com Tailwind (NativeWind).
- [x] SQL de `fila_leads` / `fila_interactions` com RLS.

### Critérios de aceite

1. Instalar via Expo Go/EAS, abrir e ver os 15 leads sem internet.
2. Enviar M1 para um lead e vê-lo sair de Hoje e entrar em Follow-ups com data correta.
3. Fechar e reabrir o app mantendo status, datas, observações e histórico.
4. Marcar "Não contatar" e confirmar que o lead não volta a nenhuma fila.
5. Com `.env` configurado, entrar, sincronizar e ver os dados no Supabase.
6. `npx tsc --noEmit` e `npx expo export` sem erros.

### Fora da v1 (de propósito)

- Importação de CSV/planilha pelo app.
- Notificações e lembretes.
- IA de resposta.
- Envio automático.
- Multiusuário/equipe.
- Relatórios e funil.

---

## 7. Roadmap

### v1.0.1 — Estabilização (entregue)

- [x] Estados de erro com **Tentar novamente** e mensagens em português nas telas principais.
- [x] Feedback de login, sincronização e seed diferenciando sucesso e erro.
- [x] Acessibilidade: papéis, rótulos, estado selecionado e alvos de toque ≥ 44dp.
- [x] Identidade visual: ícone, ícone adaptativo, splash, favicon e nome definitivos.
- [ ] Corrigir bugs do uso real da Fase 0 (depende do teste de aceite em aparelho).
- [ ] Ajustar textos das mensagens conforme resposta dos leads (depende de feedback de campo).

> Os dois itens abertos acima só podem ser fechados com dados do uso real; o restante da
> estabilização está implementado em `CHANGELOG.md`.

### v1.1 — Entrada de leads sem planilha (entregue)

- [x] Importar CSV colado ou arquivo, com prévia e detecção de duplicados por telefone/`place_id`.
- [x] Cidades dinâmicas nos filtros, calculadas a partir dos leads cadastrados.
- [x] Validação de telefone (DDD, 9º dígito) e normalização para `55...`.
- [x] Edição manual de lead (nome, cidade, bairro, telefone e Instagram), com bloqueio de
      telefone duplicado.
- [x] Cabeçalhos em português ou inglês e separadores `,`, `;` ou tabulação.
- [x] Mensagens M1/FU1/FU2 com variações locais (prova social, direta e prévia) e prévia
      editável antes do WhatsApp.
- [x] Opção de pedir a mensagem à Meta AI pelo WhatsApp e colar a resposta de volta no app,
      refazendo o link `wa.me` com o telefone validado.
- [ ] Teste de campo com uma planilha real de leads (depende de uso no aparelho).

### v1.2 — Rotina e lembretes (entregue)

- [x] Notificação local no horário escolhido ("sua fila está pronta"), com contagem de leads e
      follow-ups.
- [x] Lembrete de follow-ups vencidos, com horário próprio e opção de desligar.
- [x] Meta semanal além da diária; sequência de dias batendo meta.
- [x] Atalho por notificação para abrir Hoje ou Follow-ups.
- [ ] Widget de tela inicial (depende de biblioteca nativa e build de desenvolvimento; adiado até
      validar a rotina no aparelho).

### v1.3 — IA assistiva (somente fatos do kit)

- Sugestão de resposta a partir da mensagem recebida, limitada aos fatos do kit.
- Classificador de intenção: interesse, dúvida, preço, opt-out.
- Resumo do histórico do lead.
- **Sempre** revisão humana antes de abrir o WhatsApp; nenhum envio automático.
- Guardrails: lista de fatos permitidos, bloqueio de preço/prazo fora do kit, log de saída da IA.

### v2 — Operação em equipe

- Multiusuário com atribuição de leads e fila por vendedor.
- Painel web de acompanhamento (reaproveitando o OrderFlow-Web).
- Sincronização automática em background e resolução de conflitos por campo.
- Histórico de auditoria e relatório de conversão por cidade/origem.
- Integração n8n: enriquecimento, tarefas e alertas — nunca envio de mensagem pelo app.

### v3 — Otimização

- A/B de variações de M1/FU1/FU2 com métrica de resposta.
- Base de objeções e respostas aprovadas.
- Score de priorização (nota, avaliações, bairro, histórico).
- Exportação de resultados e integração com CRM.

---

## 8. Regras de comunicação (kit)

Fatos permitidos:

- R$ 29,90/mês.
- 14 dias grátis, sem cartão.
- Sem fidelidade.
- Sem taxa por pedido.
- Link próprio por cliente.
- Cliente monta o pedido, paga via PIX e o pedido chega organizado para a cozinha.
- Sem a comissão de 30% do iFood (confirmar a taxa vigente antes de usar o número).
- Sem erro de anotação.
- Cardápio pronto em até 10 minutos.

Proibido inventar: número de clientes, posição no Google, garantia de vendas, descontos,
prazos de contrato, funcionalidades que o produto não tem.

Boas práticas:

- Usar o nome do estabelecimento e o bairro.
- Mensagem curta, uma pergunta clara, sem anexo na primeira abordagem.
- Respeitar horário comercial (evitar madrugada e domingo à noite).
- Parar imediatamente após pedido de não contato.

---

## 9. LGPD e reputação do número

- Base de leads vem de fontes públicas (Google Maps/Instagram), uso B2B.
- Guardar apenas o necessário: contato comercial, endereço e histórico de abordagem.
- "Não contatar" é registro de opt-out e deve ser mantido.
- Sem disparo em massa; volume de 15–20/dia e envio manual reduzem risco.
- Se um dia houver API não oficial (ex.: Z-API), usar número dedicado, delay, opt-out e revisão
  jurídica. A v1 não usa.

---

## 10. Processo de versão

- **SemVer** no `package.json` e no `app.json` (`expo.version`).
- Cada versão: atualizar este documento, testar aceite, gerar build EAS.
- `CHANGELOG.md` curto por versão (a criar na v1.0.1).
- Builds: `eas build --profile preview --platform android` para teste; `production` para uso real.
- Nada de segredo no repositório: usar `.env.local` (ignorado) e EAS Secrets.

### Checklist de release

1. `npx tsc --noEmit`
2. `npx expo export --platform android`
3. Teste manual: seed, M1, follow-up, não contatar, sync.
4. Atualizar versão e este roadmap.
5. Build EAS e instalação em aparelho real.

---

## 11. Backlog priorizado (fora das versões acima)

- Suporte a iOS.
- Backup/exportação local.
- Múltiplos kits de mensagem por cidade.
- Detecção de número sem WhatsApp.
- Modo "não perturbe" por horário.
- Integração com Google Sheets como fonte além do Supabase.
- Telemetria anônima de uso (opt-in).
