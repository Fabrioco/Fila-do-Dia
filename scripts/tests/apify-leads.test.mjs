import assert from 'node:assert/strict';

import { selectCellphoneLeads, placeToLead } from '../../src/lib/apify-places.ts';
import { toCsv } from '../apify-leads.mjs';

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
  const lead = placeToLead(place());
  assert.equal(lead.telefone, '5519999990000');
  assert.equal(lead.origem, 'google-maps');
});

test('lugar sem telefone é descartado', () => {
  assert.equal(placeToLead(place({ phone: '', phoneUnformatted: '' })), null);
});

test('telefone inválido é descartado', () => {
  assert.equal(
    placeToLead(place({ phone: '+55 19 1234-5678', phoneUnformatted: '+551912345678' })),
    null,
  );
});

test('lugar sem nome é descartado', () => {
  assert.equal(placeToLead(place({ title: '   ' })), null);
});

test('fixos e fechados ficam de fora por padrão', () => {
  const items = [
    place(),
    place({ phoneUnformatted: '+551932321010', phone: '+55 19 3232-1010' }),
    place({ permanentlyClosed: true }),
    place({ title: 'Sem telefone', phoneUnformatted: '', phone: '' }),
  ];
  const found = selectCellphoneLeads(items);
  assert.equal(found.leads.length, 1);
  assert.equal(found.celular, 1);
  assert.equal(found.fixo, 1);
  assert.equal(found.fechados, 1);
  assert.equal(found.semTelefone, 1);
});

test('fixo entra quando includeLandline é true', () => {
  const items = [place({ phoneUnformatted: '+551932321010', phone: '+55 19 3232-1010' })];
  const found = selectCellphoneLeads(items, { includeLandline: true });
  assert.equal(found.leads.length, 1);
  assert.equal(found.leads[0].telefone, '551932321010');
  assert.equal(found.celular, 0);
  assert.equal(found.fixo, 1);
});

test('duplicado por telefone mantém o com mais avaliações', () => {
  const items = [
    place({ title: 'Filial A', reviewsCount: 5 }),
    place({ title: 'Filial B', reviewsCount: 500 }),
  ];
  const found = selectCellphoneLeads(items);
  assert.equal(found.leads.length, 1);
  assert.equal(found.leads[0].nome, 'Filial B');
  assert.equal(found.duplicatedPhones, 1);
});

test('CSV escapa vírgula e aspas', () => {
  const csv = toCsv([{ nome: 'Bar, "do Zé"', telefone: '5519999990000' }]);
  const line = csv.split('\n')[1];
  assert.ok(line.startsWith('"Bar, ""do Zé"""'));
});

console.log(`\n${passed} ok, ${failed} falharam`);
if (failed > 0) process.exit(1);
