-- Guarda qual variação de mensagem foi enviada em cada interação, para medir
-- taxa de resposta por variação (M1 Conversa, Abertura curta, Prévia, etc.).
alter table public.fila_interactions
  add column if not exists variacao text;
