# Changelog

Todas as mudanças relevantes do Fila do Dia. O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/)
e o projeto usa [SemVer](https://semver.org/lang/pt-BR/).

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
