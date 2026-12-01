const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const context = { window: {}, document: { addEventListener() {} }, Intl, Date };
vm.runInNewContext(fs.readFileSync('app/features/biblioteca/controllers/history.js', 'utf8'), context);
const entries = [
  { id: 'old', createdAt: '2026-11-30T12:00:00Z', calver: '' },
  { id: 'two', createdAt: '2026-12-01T12:00:00Z', calver: '2026.12.01.2' },
  { id: 'ten', createdAt: '2026-12-01T12:00:00Z', calver: '2026.12.01.10' },
  { id: 'next', createdAt: { seconds: Date.parse('2026-12-01T12:00:01Z') / 1000, nanoseconds: 25 }, calver: '2026.12.01.11' }
];
const ordered = context.window.SenkoLibraryHistory.orderedEntries(entries);
assert.deepEqual(Array.from(ordered, e => e.id), ['next', 'ten', 'two', 'old']);
assert.equal(entries[0].id, 'old', 'Ordenar a tela nao deve alterar o snapshot recebido.');
assert.equal(context.window.SenkoLibraryHistory.datePrefix('2026-12-01T02:59:59Z'), '2026-11-30 - ');
assert.equal(context.window.SenkoLibraryHistory.datePrefix('2026-12-01T03:00:00Z'), '2026-12-01 - ');

const repositoryContext = { window: { SenkoStaticBackup: { features: { biblioteca: {
  history: { '["a"]': [{ id: 'one', description: 'Original' }], '["a","v"]': [{ id: 'variant' }] }
} } } } };
vm.runInNewContext(fs.readFileSync('app/features/biblioteca/repositories/static-repository.js', 'utf8'), repositoryContext);
const repository = repositoryContext.window.SenkoBibliotecaStatic;
const rows = repository.getHistory('a');
rows[0].description = 'Rascunho';
assert.equal(repository.getHistory('a')[0].description, 'Original');
assert.equal(repository.getHistory('a', 'v')[0].id, 'variant');
assert.equal(repository.getHistory('missing').length, 0);
console.log('Library history: ordenacao, isolamento do snapshot e escopos OK');
