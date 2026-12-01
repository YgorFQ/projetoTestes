const assert = require('node:assert/strict');
const vm = require('node:vm');
const builder = require('../app/infrastructure/static-backup/senko-static-backup-builder.js');

const root = 'backup/data/workspaces/senkolib/';
const files = {
  'backup/data/manifest.json': JSON.stringify({
    workspaceId: 'senkolib',
    exportedAt: '2026-08-15T12:00:00.000Z',
    dataVersion: 9
  }),
  [root + 'bibliotecaLayouts/layout-1.json']: JSON.stringify({
    name: 'Layout atual',
    tags: ['publico'],
    html: '<main>atual</main>',
    css: 'main { color: red; }',
    currentRevisionId: 'revision-current',
    version: 3,
    updatedByName: 'Nome privado'
  }),
  [root + 'bibliotecaLayouts/layout-1/revisions/revision-old.json']: JSON.stringify({
    html: '<main>antigo</main>',
    css: 'main { color: blue; }',
    calver: '2026.08.15.1', description: 'Ajustar responsividade', createdAt: '2026-08-15T12:00:00.000Z',
    createdBy: 'uid-privado', createdByName: 'Nome privado',
    descriptionCorrection: 'Responsividade corrigida', descriptionCorrectionVersion: 1,
    descriptionCorrectedAt: '2026-08-16T12:00:00.000Z', descriptionCorrectedBy: 'owner-privado'
  }),
  [root + 'bibliotecaLayouts/layout-1/analysis/current.json']: JSON.stringify({
    id: 'current', kind: 'libraryAnalysis', layoutId: 'layout-1',
    descriptiveName: 'Cards circulares', mainStructure: 'Grid e cards',
    whatIsIt: 'Uma seção de destaque.', purpose: 'Apresentar características.',
    rationale: 'Facilita comparação.', whenToUse: 'Em listas de benefícios.',
    limitations: 'Evite textos longos.', tags: ['Grid', 'Cards'], version: 2,
    updatedByName: 'Nome privado da análise'
  }),
  [root + 'bibliotecaLayouts/layout-1/variants/variant-1.json']: JSON.stringify({
    name: 'Variante atual',
    html: '<aside>variante</aside>',
    css: ''
  }),
  [root + 'collections/collection-1.json']: JSON.stringify({
    name: 'Colecao atual',
    groupId: 'grupo-1',
    tags: ['colecao'],
    version: 2
  }),
  [root + 'collections/collection-1/layouts/item-1.json']: JSON.stringify({
    name: 'Item atual',
    html: '<section>item</section>',
    css: ''
  }),
  [root + 'groups/grupo-1.json']: JSON.stringify({
    name: 'Grupo atual',
    color: '#123456'
  }),
  [root + 'settings/copyBase.json']: JSON.stringify({
    id: 'copyBase',
    kind: 'copyBaseTemplate',
    html: '<div>HTML básico compartilhado</div>',
    version: 4,
    updatedByName: 'Nome privado do editor'
  }),
  [root + 'teamNoteSections/processos.json']: JSON.stringify({
    name: 'Processos',
    order: 10,
    version: 2,
    createdAt: '2026-08-20T12:00:00.000Z',
    updatedAt: '2026-08-27T12:00:00.000Z'
  }),
  [root + 'teamNoteSections/processos/pages/revisao.json']: JSON.stringify({
    name: 'Fluxo de revisão',
    sectionId: 'processos',
    content: 'Revisar antes de publicar.',
    version: 3,
    createdAt: '2026-08-20T12:00:00.000Z',
    updatedAt: '2026-08-27T12:00:00.000Z',
    updatedByName: 'Nome privado das notas'
  }),
  [root + 'members/member-1.json']: JSON.stringify({
    email: 'privado@example.com'
  })
};

const snapshot = builder.buildPublicSnapshot(files);
assert.equal(snapshot.manifest.dataVersion, 9);
assert.deepEqual(snapshot.manifest.counts, {
  bibliotecaLayouts: 1,
  bibliotecaVariants: 1,
  bibliotecaAnalyses: 1,
  collections: 1,
  collectionLayouts: 1,
  groups: 1,
  copyBaseTemplates: 1,
  teamNoteSections: 1,
  teamNotePages: 1
});
assert.equal(snapshot.biblioteca.layouts[0].html, '<main>atual</main>');
assert.equal(snapshot.biblioteca.layouts[0].updatedByName, undefined);
assert.equal(snapshot.biblioteca.layouts[0].revisionId, undefined);
assert.equal(snapshot.biblioteca.layouts[0].version, undefined);
assert.equal(snapshot.biblioteca.layouts[0].analysis.descriptiveName, 'Cards circulares');
assert.deepEqual(snapshot.biblioteca.layouts[0].analysis.tags, ['Grid', 'Cards']);
assert.equal(snapshot.biblioteca.layouts[0].analysis.updatedByName, undefined);
assert.equal(snapshot.biblioteca.variants[0].layoutId, 'layout-1');
assert.equal(snapshot.biblioteca.history['["layout-1"]'][0].description, 'Responsividade corrigida');
assert.equal(snapshot.biblioteca.history['["layout-1"]'][0].corrected, true);
assert.equal(snapshot.biblioteca.history['["layout-1"]'][0].calver, '2026.08.15.1');
assert.equal(snapshot.biblioteca.history['["layout-1"]'][0].createdBy, undefined);
assert.equal(snapshot.biblioteca.history['["layout-1"]'][0].html, undefined);
assert.equal(snapshot.biblioteca.copyBase.html, '<div>HTML básico compartilhado</div>');
assert.equal(snapshot.biblioteca.copyBase.version, 4);
assert.equal(snapshot.biblioteca.copyBase.updatedByName, undefined);
assert.equal(snapshot.colecoes.layouts[0].collectionId, 'collection-1');
assert.equal(snapshot.teamNotes.sections[0].id, 'processos');
assert.equal(snapshot.teamNotes.pages[0].content, 'Revisar antes de publicar.');
assert.equal(snapshot.teamNotes.pages[0].updatedByName, undefined);

const generated = builder.buildPublicFiles(files);
const generatedText = Object.values(generated).join('\n');
assert.ok(generatedText.includes('<main>atual</main>'));
assert.ok(!generatedText.includes('<main>antigo</main>'));
assert.ok(!generatedText.includes('privado@example.com'));
assert.ok(!generatedText.includes('Nome privado'));
assert.ok(!generatedText.includes('uid-privado'));
assert.ok(!generatedText.includes('owner-privado'));
assert.ok(!generatedText.includes('Nome privado do editor'));
assert.ok(!generatedText.includes('Nome privado das notas'));
assert.ok(!generatedText.includes('Nome privado da análise'));
assert.deepEqual(Object.keys(generated).sort(), [
  'backup/latest/biblioteca/data.js',
  'backup/latest/biblioteca/manifest.js',
  'backup/latest/colecoes/data.js',
  'backup/latest/colecoes/manifest.js',
  'backup/latest/manifest.js',
  'backup/latest/team-notes/data.js',
  'backup/latest/team-notes/manifest.js'
]);

const isolated = { window: {} };
vm.runInNewContext(generated['backup/latest/manifest.js'], isolated);
vm.runInNewContext(generated['backup/latest/team-notes/manifest.js'], isolated);
vm.runInNewContext(generated['backup/latest/team-notes/data.js'], isolated);
assert.deepEqual(
  Array.from(isolated.window.SenkoStaticBackup.manifest.features),
  ['biblioteca', 'colecoes', 'team-notes']
);
assert.equal(isolated.window.SenkoStaticBackup.featureManifests['team-notes'].featureId, 'team-notes');
assert.equal(isolated.window.SenkoStaticBackup.features['team-notes'].pages.length, 1);
assert.equal(isolated.window.SenkoStaticBackup.features.biblioteca, undefined);

console.log('Static backup builder: OK');
