import assert from 'node:assert/strict';

import {
  KIT_FULL,
  buildMessage,
  buildMessageVariants,
  buildMetaAiPrompt,
  extractMetaAiMessage,
  messageVariantLabel,
  whatsappUrl,
} from '../../src/lib/messages.ts';
import { buildQuickReplies, quickReplyLabel } from '../../src/lib/quick-replies.ts';

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  FAIL ${name}`);
    console.log(`       ${error.message}`);
  }
}

function lead(overrides = {}) {
  return {
    nome: 'Thanks Burger',
    bairro: 'Cambuí',
    cidade: 'Campinas',
    nota: 4.8,
    avaliacoes: 4730,
    telefone: '5519999990000',
    ...overrides,
  };
}

function m1(overrides = {}) {
  return buildMessageVariants(lead(overrides), 'm1');
}

console.log('messages');

test('M1 Conversa usa "aqui da região" fora de Monte Mor', () => {
  const text = m1()[0].text;
  assert.ok(text.includes('aqui da região'));
  assert.ok(!text.includes('de Monte Mor'));
});

test('M1 Conversa usa "de Monte Mor" quando o lead é de lá', () => {
  const text = m1({ cidade: 'Monte Mor' })[0].text;
  assert.ok(text.includes('de Monte Mor'));
  assert.ok(!text.includes('aqui da região'));
});

test('M1 não promete Pix online, iFood nem percentual de comissão', () => {
  for (const variant of m1()) {
    assert.ok(!/pix/i.test(variant.text), `${variant.id} cita Pix`);
    assert.ok(!/ifood/i.test(variant.text), `${variant.id} cita iFood`);
    assert.ok(!/30%/.test(variant.text), `${variant.id} cita 30%`);
  }
});

test('M1 e FU1 não falam de preço; FU2 fala', () => {
  const m1Text = m1()
    .map((variant) => variant.text)
    .join('\n');
  const fu1Text = buildMessageVariants(lead(), 'fu1')
    .map((variant) => variant.text)
    .join('\n');
  const fu2Text = buildMessageVariants(lead(), 'fu2')
    .map((variant) => variant.text)
    .join('\n');

  assert.ok(!/R\$/.test(m1Text));
  assert.ok(!/R\$/.test(fu1Text));
  assert.ok(fu2Text.includes('R$ 29,90/mês'));
  assert.ok(fu2Text.includes('sem problema'));
});

test('todas as mensagens têm saída educada', () => {
  for (const type of ['m1', 'fu1', 'fu2']) {
    for (const variant of buildMessageVariants(lead(), type)) {
      assert.ok(
        /se não for o momento|sem compromisso|sem problema|não vou mais te incomodar/i.test(
          variant.text,
        ),
        `${type}/${variant.id} sem saída educada`,
      );
    }
  }
});

test('variação Prévia exige confirmação', () => {
  const previa = m1().find((variant) => variant.id === 'previa');
  assert.equal(previa.requiresPreview, true);
});

test('rótulo "Elogio à nota" substitui "Prova social"', () => {
  const labels = m1().map((variant) => variant.label);
  assert.ok(labels.includes('Elogio à nota'));
  assert.ok(!labels.includes('Prova social'));
  assert.equal(messageVariantLabel('m1', 'elogio-nota'), 'Elogio à nota');
});

test('buildMessage devolve a variação padrão', () => {
  assert.equal(buildMessage(lead(), 'm1'), m1()[0].text);
});

test('fallback sem nota não menciona avaliação', () => {
  const text = m1({ nota: null, avaliacoes: 0 })[0].text;
  assert.ok(!/avaliação/i.test(text));
  assert.ok(text.includes('Thanks Burger'));
});

test('prompt da Meta AI não ensina promessas falsas', () => {
  const prompt = buildMetaAiPrompt(lead(), 'm1');
  assert.ok(!/30%/.test(prompt));
  assert.ok(!/paga no PIX/i.test(prompt));
  assert.ok(prompt.includes('sem comissão por pedido'));
  assert.ok(prompt.includes('NÃO cite iFood'));
  assert.ok(!prompt.includes(KIT_FULL));
  assert.ok(!/Nesta etapa pode falar do preço/.test(prompt));

  const fu2 = buildMetaAiPrompt(lead(), 'fu2');
  assert.ok(fu2.includes(KIT_FULL));
});

test('extractMetaAiMessage lê o bloco MENSAGEM', () => {
  const raw = 'MENSAGEM:\nOi, tudo bem?\n\nLINK:\nhttps://wa.me/5519999990000?text=oi';
  assert.equal(extractMetaAiMessage(raw), 'Oi, tudo bem?');
});

test('whatsappUrl normaliza o telefone', () => {
  assert.equal(whatsappUrl('+55 19 99999-0000', 'Oi'), 'https://wa.me/5519999990000?text=Oi');
});

test('respostas rápidas incluem preço, iFood, mais informações e sem interesse', () => {
  const replies = buildQuickReplies(lead());
  assert.equal(replies.length, 4);
  assert.deepEqual(
    replies.map((reply) => reply.label),
    ['Quanto custa?', 'Já uso iFood', 'Manda mais informações', 'Sem interesse'],
  );

  const noInterest = replies.find((reply) => reply.id === 'sem-interesse');
  assert.equal(noInterest.status, 'nao_contatar');
  assert.equal(quickReplyLabel('preco'), 'Quanto custa?');
});

test('resposta "Já uso iFood" usa o nome do estabelecimento', () => {
  const reply = buildQuickReplies(lead()).find((item) => item.id === 'ifood');
  assert.ok(reply.text.includes('Thanks Burger'));
});

console.log(`\n${passed} ok, ${failed} falharam`);
if (failed > 0) process.exit(1);
