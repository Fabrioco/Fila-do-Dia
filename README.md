# Fila do Dia

App Android de prospecção do **Order Flow**: fila diária de leads, abertura manual do WhatsApp com
mensagem pronta, follow-ups com data marcada e lista **Não contatar**.

> **Regra de ouro:** o app nunca envia mensagem. Ele abre o WhatsApp (`wa.me`) com o texto pronto;
> o envio é sempre manual.

## Stack

- Expo SDK 58 + Expo Router + TypeScript
- NativeWind 4 (Tailwind CSS 3)
- `expo-sqlite` — fonte da verdade offline
- `expo-notifications` — lembretes locais da rotina
- Supabase — autenticação e sincronização (opcional na v1)
- `date-fns` — cadência e datas

## Rodando

```bash
npm install
npx expo start
```

Abra no **Expo Go** (Android) lendo o QR code. Não é necessário Android SDK local.

### Supabase (opcional)

1. Copie `.env.example` para `.env.local` e preencha:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY`
2. Rode `supabase/migrations/0001_fila_do_dia.sql` no SQL Editor do projeto.
3. Crie o usuário em **Authentication → Users** (e-mail/senha).
   O login via GitHub no dashboard do Supabase é só do painel; ele não cria usuário para o app.
4. Reinicie o Expo e entre em **Ajustes → Sincronização**.

Sem essas variáveis o app funciona 100% offline no SQLite.

### Importar leads

Em **Leads → Importar CSV** ou **Ajustes → Dados → Importar leads (CSV)**. É possível colar o
conteúdo ou escolher um arquivo `.csv`; nada é salvo antes da prévia.
- Cabeçalho obrigatório: `nome` e `telefone`.
- Opcionais: `cidade`, `bairro`, `email`, `instagram`, `site`, `endereco`, `maps_url`, `nota`,
  `avaliacoes`, `origem` e `place_id`.
- Separadores `,`, `;` e tabulação são detectados automaticamente.
- Telefones são validados (DDD + 9º dígito) e normalizados para `55...`.
- Duplicados por telefone ou `place_id` aparecem na prévia e não são importados.

### Buscar leads no Google Maps (Apify)

Duas formas de buscar lanchonetes/restaurantes, ambas descartam fixos e mantêm só
**celulares (DDD + 9)** — os que dá para abrir no WhatsApp. Custo no plano FREE do Apify:
~US$ 1,50 por 1.000 lugares; todo run tem teto de lugares e de gasto.

**No app (recomendado):** **Leads → Buscar no Google Maps** (ou Ajustes → Dados). Cole o token
do Apify uma vez — ele fica no armazenamento seguro do aparelho (Keychain/Keystore), não vai
para o bundle. Escolha a cidade, os termos e quantos lugares por termo; o app mostra a prévia,
importa para o banco local e, se você estiver logado, já sincroniza com o Supabase.

**Pelo terminal:** o script `scripts/apify-leads.mjs` faz o mesmo e ainda grava CSV.

1. Crie um token em **Apify → Settings → Integrations → API tokens** e coloque no `.env.local`:
   ```bash
   APIFY_TOKEN=apify_api_...
   SUPABASE_SERVICE_ROLE_KEY=...   # só se for gravar direto no Supabase
   SUPABASE_OWNER_ID=...           # UUID do usuário em auth.users
   ```
2. Rode uma região:
   ```bash
   npm run leads:apify -- \
     --location "Campinas, São Paulo, Brazil" \
     --max-per-search 100 --budget 0.60 \
     --out leads/campinas.csv
   ```
3. Importe o CSV em **Leads → Importar CSV** (prévia antes de salvar).

Opções úteis:

- `--push` grava direto em `fila_leads` no Supabase (pula telefones já existentes).
- `--terms "lanchonete,restaurante,hamburgueria,pizzaria"` troca os termos de busca.
- `--dataset <id>` reprocessa um dataset que já existe, **sem gastar crédito**.
- `--include-landline` mantém telefones fixos.
- `--location` pode ser repetido para varrer várias cidades na mesma execução.
- `--budget` limita **cada** cidade (o Apify aborta o run no teto); `--budget-total`
  para tudo antes de estourar o saldo da conta.

Regra prática: US$ 1,50 = 1.000 lugares = ~590 celulares (medido em Campinas).
Com US$ 7 dá para ~4.600 lugares (≈ 2.700 leads chamáveis).

As planilhas geradas ficam em `leads/` (gitignored, porque contêm telefone de terceiros).

### Mensagens personalizadas

Ao tocar em **Preparar M1**, **Preparar FU1** ou **Preparar FU2**, o app monta variações locais
usando os dados públicos do lead (nome, bairro/cidade, nota e avaliações). A primeira opção da M1
é a variação **Conversa**:

> Oi, tudo bem? Aqui é o Fabrício, aqui da região. Vi a Thanks Burger no Cambuí, com 4,8 de
> avaliação. Pergunta rápida: vocês recebem os pedidos pelo WhatsApp? Montei o OrderFlow, um
> cardápio digital com link próprio: o cliente monta o pedido e chega organizado na cozinha, sem
> comissão por pedido. Posso te mostrar como ficaria o de vocês? Se não for o momento, é só me
> avisar.

Regras das mensagens:

- **"de Monte Mor"** só aparece quando o lead é de Monte Mor; nos outros casos, "aqui da região".
- **Preço só no FU2 (dia 7)**. M1 e FU1 não falam de valor.
- Nada de prometer Pix online, citar iFood ou percentual de comissão. O fato é "sem comissão por
  pedido".
- A variação **Prévia** pede confirmação: só envie se você já montou a prévia do cardápio.
- Toda mensagem tem uma saída educada ("se não for o momento, é só me avisar").

A variação escolhida fica gravada na interação (`variacao`), então dá para comparar a taxa de
resposta de cada texto depois.

Quando o dono responde, use **Respostas rápidas** no detalhe do lead:

- **Quanto custa?** → preço, sem taxa por pedido e sem fidelidade.
- **Já uso iFood** → link próprio e sem comissão, sem atacar o iFood.
- **Manda mais informações** → print da cozinha e prévia do cardápio.
- **Sem interesse** → despedida educada e o lead vira **Não contatar** automaticamente.

Você escolhe uma variação, edita o texto se quiser e só então abre o WhatsApp. Nenhuma mensagem é
enviada automaticamente.

Também há a opção **Abrir Meta AI** (opcional):

1. O app copia e abre um prompt com os dados do lead e as regras do kit na conversa da Meta AI
   dentro do WhatsApp (`wa.me/13135550002`).
2. A Meta AI responde com a mensagem e um link `wa.me`.
3. Toque em **Colar resposta da IA** no app. Ele extrai a mensagem e refaz o link usando o
   telefone validado do lead, evitando número inventado.

Revise sempre o texto da IA antes de enviar. Esse contato da Meta AI não é uma API oficial e pode
variar por país. Se não abrir, use as variações locais.

### Rotina e lembretes

Em **Ajustes → Lembrete diário**, ative as notificações locais e escolha o horário. O app agenda:

- Um aviso diário com a fila de hoje e, quando houver, os follow-ups pendentes.
- Um segundo aviso para follow-ups vencidos, em horário próprio e com opção de desligar.

Toque na notificação para abrir **Hoje** ou **Follow-ups**. As notificações são locais, agendadas no
próprio aparelho; nada é enviado automaticamente. Na primeira ativação o Android pede permissão.
As notificações funcionam no Expo Go; para o canal próprio `fila-do-dia`, use um development build
(`npx expo run:android`) ou um build EAS.

A **meta semanal** fica em **Ajustes → Meta semanal** e o progresso/sequência aparece em **Hoje**.
A sequência considera os dias em que a meta diária foi batida e ainda não é quebrada pelo dia atual
antes de ele terminar.

## Estrutura

```
src/app/          rotas (Hoje, Follow-ups, Leads, Ajustes, importação e detalhe do lead)
src/components/   UI reutilizável
src/data/         seed dos 15 leads da Fase 0
src/db/           schema, seed, repositórios e provider SQLite
src/lib/          mensagens, WhatsApp, telefone, datas, Supabase, sync
docs/             planejamento versionado
supabase/         SQL do banco remoto com RLS
```

## Comandos

```bash
npx tsc --noEmit                              # typecheck
npx expo export --platform android            # valida o bundle
npx expo start                                # dev
npx expo-doctor                               # diagnóstico
```

## Build Android (sem Android SDK local)

```bash
npx eas-cli@latest login
npx eas-cli@latest build:configure
npx eas-cli@latest build --profile preview --platform android   # APK para testar
npx eas-cli@latest build --profile production --platform android
```

Os perfis estão em `eas.json`. O primeiro build cria o projeto no EAS e vincula ao `app.json`.

## Documentação

- [docs/PLANEJAMENTO.md](docs/PLANEJAMENTO.md) — princípios, arquitetura, escopo da v1,
  critérios de aceite e roadmap (v1.1, v1.2, v1.3, v2, v3).
- [CHANGELOG.md](CHANGELOG.md) — o que mudou em cada versão.
