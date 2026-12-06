import assert from 'node:assert/strict';

import { selectLeads, toCsv, toLead } from '../apify-leads.mjs';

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

function place(overrides = {}) {
  return {
    title: 'Lanchonete Teste',
    city: 'Campinas',
    neighborhood: 'Cambuí',
    phone: '+55 19 99999-0000',
    phoneUnformatted: '+5519999990000',
    placeId: 'ChIJteste',
    url: 'https://www.google.com/maps/place/teste',
    totalScore: 4.5,
    reviewsCount: 10,
    ...overrides,
  };
}

console.log('apify-leads');

test('celular vira telefone normalizado 55DDD9...', () => {
  const lead = toLead(place());
  assert.equal(lead.telefone, '5519999990000');
  assert.equal(lead.fixo, false);
  assert.equal(lead.origem, 'google-maps');
});

test('fixo é aceito com flag e marcado como fixo', () => {
  const lead = toLead(place({ phone: '+55 19 3232-1010', phoneUnformatted: '+551932321010' }));
  assert.equal(lead.fixo, true);
  assert.equal(lead.telefone, '551932321010');
});

test('lugar sem telefone é descartado', () => {
  assert.equal(toLead(place({ phone: '', phoneUnformatted: '' })), null);
});

test('telefone inválido é descartado', () => {
  assert.equal(
    toLead(place({ phone: '+55 19 1234-5678', phoneUnformatted: '+551912345678' })),
    null,
  );
});

test('lugar sem nome é descartado', () => {
  assert.equal(toLead(place({ title: '   ' })), null);
});

test('fixos e fechados ficam de fora por padrão', () => {
  const items = [
    place(),
    place({ phoneUnformatted: '+551932321010', phone: '+55 19 3232-1010' }),
    place({ permanentlyClosed: true }),
    place({ title: 'Sem telefone', phoneUnformatted: '', phone: '' }),
  ];
  const { leads, descartados } = selectLeads(items, { includeLandline: false });
  assert.equal(leads.length, 1);
  assert.equal(descartados.fixo, 1);
  assert.equal(descartados.fechado, 1);
  assert.equal(descartados.semTelefone, 1);
});

test('duplicado por telefone mantém o com mais avaliações', () => {
  const items = [
    place({ title: 'Filial A', reviewsCount: 5 }),
    place({ title: 'Filial B', reviewsCount: 500 }),
  ];
  const { leads } = selectLeads(items, { includeLandline: false });
  assert.equal(leads.length, 1);
  assert.equal(leads[0].nome, 'Filial B');
});

test('CSV escapa vírgula e aspas', () => {
  const csv = toCsv([{ nome: 'Bar, "do Zé"', telefone: '5519999990000' }]);
  const line = csv.split('\n')[1];
  assert.ok(line.startsWith('"Bar, ""do Zé"""'));
});

console.log(`\n${passed} ok, ${failed} falharam`);
if (failed > 0) process.exit(1);
