const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require('node:path').join(__dirname, '..', 'script.js'), 'utf8');
const match = source.match(/function normalizarBloqueioAgenda\(b\)\{[^\n]+\}/);
assert.ok(match, 'normalizarBloqueioAgenda deve existir no script da clínica');
const normalize = vm.runInNewContext(`${match[0]}; normalizarBloqueioAgenda`);

const postgres = normalize({ id: 1, datainicio: '2026-12-24', datafim: '2027-01-03', horainicio: '00:00:00', horafim: '23:59:00' });
assert.equal(postgres.dataInicio, '2026-12-24');
assert.equal(postgres.dataFim, '2027-01-03');
assert.equal(postgres.horaInicio, '00:00:00');
assert.equal(postgres.horaFim, '23:59:00');

const mysql = normalize({ dataInicio: '2026-12-24', dataFim: '2027-01-03', horaInicio: '09:00', horaFim: '10:00' });
assert.equal(mysql.dataInicio, '2026-12-24');
assert.equal(mysql.horaInicio, '09:00');

const snake = normalize({ data_inicio: '2026-12-24', data_fim: '2027-01-03', hora_inicio: '00:00', hora_fim: '23:59' });
assert.equal(snake.dataInicio, '2026-12-24');
assert.equal(snake.dataFim, '2027-01-03');
assert.equal(snake.horaInicio, '00:00');
assert.equal(snake.horaFim, '23:59');

console.log('Agenda block client alias tests: OK');
