# Changelog

Todas as mudanças relevantes do Fila do Dia. O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/)
e o projeto usa [SemVer](https://semver.org/lang/pt-BR/).

## [1.2.0] — 2026-12-04

### Adicionado

- Lembrete diário local no horário escolhido, com a contagem de leads novos e follow-ups na fila.
- Segundo lembrete para follow-ups vencidos, com horário próprio e opção de desligar.
- Toque na notificação abre **Hoje** (lembrete diário) ou **Follow-ups** (aviso de follow-up).
- Meta semanal editável, com progresso e sequência de dias batendo a meta diária em **Hoje**.
- Tela **Ajustes → Rotina** para ativar/desativar lembretes e ajustar horários de 30 em 30 minutos.
- Canal Android `fila-do-dia`, com fallback para o canal padrão quando o sistema não permitir criá-lo.
- Versão atualizada para `1.2.0` em `package.json` e `app.json`.

## [1.1.0] — 2026-12-04

### Adicionado

- Tela **Importar leads** com CSV colado ou escolhido do aparelho, prévia antes de salvar e
  detecção de duplicados por telefone e `place_id`.
- Cabeçalhos aceitos em português e inglês (por exemplo `nome`/`name`, `telefone`/`phone`,
  `cidade`/`city`), com separador `,`, `;` ou tabulação detectado automaticamente.
- Validação de telefone com DDD e 9º dígito, normalizando para o formato do WhatsApp (`55...`).
- Cidades dos filtros passam a vir dos leads cadastrados, sem lista fixa.
- Edição manual de nome, cidade, bairro, telefone e Instagram no detalhe do lead, com proteção
  contra telefone duplicado.
- Atalhos para importar em **Leads** e em **Ajustes → Dados**.
- Mensagens M1, FU1 e FU2 com três variações geradas localmente a partir de nome, bairro/cidade,
  nota e avaliações do lead.
- Prévia editável antes de abrir o WhatsApp, com opção de copiar a mensagem.
- Botões **Preparar M1/FU1/FU2** em Hoje, Follow-ups e detalhe do lead.
- Opção **Abrir Meta AI**: envia um prompt com os dados do lead para a conversa da Meta AI no
  WhatsApp e permite colar a resposta de volta no app.
- Modelo de conversa com apresentação local (**Fabrício, de Monte Mor**) e a dor de receber
  pedidos no WhatsApp, usado na variação **Conversa** e no prompt da Meta AI.
- Ao colar a resposta da Meta AI, o app refaz o link `wa.me` com o telefone validado do lead.
- Versão atualizada para `1.1.0` em `package.json` e `app.json`.

## [1.0.1] — 2026-12-04

### Estabilização

- Estados de erro com ação **Tentar novamente** em Hoje, Follow-ups, Leads, detalhe do lead e Ajustes.
- Mensagens de erro centralizadas (`src/lib/errors.ts`), em português e sem stack trace na tela.
- Feedback de login, sincronização e restauração do seed agora diferencia sucesso e erro.
- Validação de e-mail e senha vazios antes de tentar entrar.
- Acessibilidade: botões com papel e estado, rótulos em botões de ícone, filtros com estado
  selecionado e alvos de toque de pelo menos 44dp.
- Identidade visual definitiva: ícone, ícone adaptativo (normal, temático e monocromático),
  splash e favicon na cor da marca (`#208AEF`). Assets padrão do Expo removidos.
- Versão exibida em **Ajustes** passa a vir do `app.json`.
- Versão atualizada para `1.0.1` em `package.json` e `app.json`.

## [1.0.0] — 2026-12-03

### Adicionado

- v1 completa do app Android de prospecção: fila diária, M1/FU1/FU2, follow-ups, busca e
  filtros de leads, detalhe com histórico e observações, lista **Não contatar**, meta diária,
  tema claro/escuro e sincronização manual com Supabase.
- Banco SQLite offline como fonte da verdade e migration remota com RLS.
- Seed com os 15 leads da Fase 0.
