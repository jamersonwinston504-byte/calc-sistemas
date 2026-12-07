const test = require('node:test');
const assert = require('node:assert/strict');
const dayjs = require('dayjs');

const {
  buildInstanciaId,
  calculateDatasComFeriados,
  getCompetenciaPreGeracao,
  getSubPeriodos,
  shouldGenerateForCompetencia,
} = require('../lib/obrigacoes');

test('recorrencia mensal gera a partir da competencia inicial', () => {
  const vinculo = {
    clienteId: 'cliente-1',
    modeloId: 'modelo-1',
    userId: 'user-1',
    startMonth: '2026-01',
  };

  assert.equal(
    shouldGenerateForCompetencia(vinculo, { recorrencia: 'mensal' }, '2026-01'),
    true,
  );
  assert.equal(
    shouldGenerateForCompetencia(vinculo, { recorrencia: 'mensal' }, '2026-04'),
    true,
  );
});

test('recorrencia anual respeita o mes base do vinculo', () => {
  const vinculo = {
    clienteId: 'cliente-1',
    modeloId: 'modelo-1',
    userId: 'user-1',
    startMonth: '2026-03',
  };

  assert.equal(
    shouldGenerateForCompetencia(vinculo, { recorrencia: 'anual' }, '2027-03'),
    true,
  );
  assert.equal(
    shouldGenerateForCompetencia(vinculo, { recorrencia: 'anual' }, '2026-04'),
    false,
  );
});

test('competencia anterior ao startMonth nao gera instancias', () => {
  const vinculo = {
    clienteId: 'cliente-1',
    modeloId: 'modelo-1',
    userId: 'user-1',
    startMonth: '2026-05',
  };

  assert.equal(
    shouldGenerateForCompetencia(vinculo, { recorrencia: 'mensal' }, '2026-04'),
    false,
  );
});

test('quinzenal e decendial expandem os subperiodos esperados', () => {
  assert.deepEqual(getSubPeriodos('quinzenal'), [1, 2]);
  assert.deepEqual(getSubPeriodos('decendial'), [1, 2, 3]);
  assert.deepEqual(getSubPeriodos('mensal'), [null]);
});

test('ids de instancia permanecem estaveis e distinguem subperiodos', () => {
  assert.equal(buildInstanciaId('v1', '2026-08', null), 'v1_2026-08');
  assert.equal(buildInstanciaId('v1', '2026-08', 1), 'v1_2026-08_1');
  assert.equal(buildInstanciaId('v1', '2026-08', 2), 'v1_2026-08_2');
});

test('calcula vencimento e meta antecipando fim de semana', () => {
  const modelo = {
    configVencimento: {
      diaBase: 21,
      marginDays: 2,
      regraDiaNaoUtil: 'corridos_antecipa',
    },
  };

  const resultado = calculateDatasComFeriados(modelo, '2026-02', new Set());

  assert.deepEqual(resultado, {
    dataVencimento: '2026-02-20',
    dataMeta: '2026-02-18',
  });
});

test('calcula vencimento com postergacao por feriado e meta em dia util', () => {
  const modelo = {
    configVencimento: {
      diaBase: 2,
      marginDays: 1,
      regraDiaNaoUtil: 'corridos_atrasa',
    },
  };

  const resultado = calculateDatasComFeriados(
    modelo,
    '2026-11',
    new Set(['2026-11-02']),
  );

  assert.deepEqual(resultado, {
    dataVencimento: '2026-11-03',
    dataMeta: '2026-10-30',
  });
});

test('calcula vencimento por posicao de dia util no mes', () => {
  const modelo = {
    configVencimento: {
      diaBase: 4,
      marginDays: 0,
      regraDiaNaoUtil: 'dias_uteis',
    },
  };

  const resultado = calculateDatasComFeriados(
    modelo,
    '2026-05',
    new Set(['2026-05-01']),
  );

  assert.deepEqual(resultado, {
    dataVencimento: '2026-05-07',
    dataMeta: '2026-05-07',
  });
});

test('pre-geracao global aponta para o proximo mes dentro da janela de 10 dias', () => {
  assert.equal(getCompetenciaPreGeracao(dayjs('2026-04-21T12:00:00Z')), '2026-05');
  assert.equal(getCompetenciaPreGeracao(dayjs('2026-12-22T12:00:00Z')), '2027-01');
});

test('pre-geracao global nao roda fora da janela de 10 dias', () => {
  assert.equal(getCompetenciaPreGeracao(dayjs('2026-04-10T12:00:00Z')), null);
});
