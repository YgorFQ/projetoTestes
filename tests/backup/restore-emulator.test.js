const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { Timestamp, getFirestore } = require('firebase-admin/firestore');

const projectId = process.env.SENKO_FIREBASE_PROJECT_ID || 'senkolibtestes';
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
process.env.FIRESTORE_EMULATOR_HOST = firestoreHost;
const workspaceId = `restore-test-${Date.now()}`;
const sourceWorkspaceId = 'senkolib';
const snapshotRoot = 'backup/data';
const timestamp = '2026-08-15T12:00:00.000Z';
const scriptPath = path.resolve(__dirname, '../../scripts/backup/restore-github-snapshot.js');
const dryRunOnly = process.env.SENKO_DRY_RUN_ONLY === '1';

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function namedData(id, name, extra = {}) {
  return {
    id,
    workspaceId: sourceWorkspaceId,
    name,
    nameKey: name.toLowerCase(),
    version: 1,
    createdAt: timestamp,
    createdBy: 'restore-fixture',
    updatedAt: timestamp,
    updatedBy: 'restore-fixture',
    updatedByName: 'Fixture',
    ...extra
  };
}

function revisionData(resourceId, revisionId, kind, name) {
  return {
    ...(kind === 'collectionLayout' ? {} : { calver: '2026.08.15', historyDay: 20260815,
      historySequence: 0, description: 'Criação da seção',
      descriptionCorrection: 'Seção de exemplo', descriptionCorrectionVersion: 1,
      descriptionCorrectedAt: timestamp, descriptionCorrectedBy: 'owner-fixture' }),
    revisionId,
    resourceId,
    workspaceId: sourceWorkspaceId,
    kind,
    name,
    tags: [],
    html: `<main>${name}</main>`,
    css: 'main { display: block; }',
    baseRevisionId: null,
    createdAt: timestamp,
    createdBy: 'restore-fixture',
    createdByName: 'Fixture'
  };
}

function buildFixture(root) {
  const files = new Map([
    [`${snapshotRoot}/workspaces/${sourceWorkspaceId}/groups/interface.json`,
      namedData('interface', 'Interface', { color: '#336699' })],
    [`${snapshotRoot}/workspaces/${sourceWorkspaceId}/settings/copyBase.json`, {
      id: 'copyBase',
      workspaceId: sourceWorkspaceId,
      kind: 'copyBaseTemplate',
      html: '<div>HTML básico restaurado</div>',
      version: 2,
      createdAt: timestamp,
      createdBy: 'restore-fixture',
      updatedAt: timestamp,
      updatedBy: 'restore-fixture',
      updatedByName: 'Fixture'
    }],
    [`${snapshotRoot}/workspaces/${sourceWorkspaceId}/bibliotecaLayouts/layout-a.json`,
      namedData('layout-a', 'Layout A', {
        kind: 'libraryLayout',
        calver: '2026.08.15', historyDay: 20260815, historySequence: 0,
        parentId: null,
        tags: ['teste'],
        html: '<main>Layout A</main>',
        css: '',
        currentRevisionId: 'revision-1'
      })],
    [`${snapshotRoot}/workspaces/${sourceWorkspaceId}/bibliotecaLayouts/layout-a/revisions/revision-1.json`,
      revisionData('layout-a', 'revision-1', 'libraryLayout', 'Layout A')],
    [`${snapshotRoot}/workspaces/${sourceWorkspaceId}/bibliotecaLayouts/layout-a/analysis/current.json`, {
      id: 'current', kind: 'libraryAnalysis', workspaceId: sourceWorkspaceId,
      layoutId: 'layout-a', descriptiveName: 'Layout A explicado',
      mainStructure: 'Grid', whatIsIt: 'Uma seção.', purpose: 'Mostrar conteúdo.',
      rationale: 'Organização visual.', whenToUse: 'Na página inicial.',
      limitations: 'Textos curtos.', tags: ['Grid'], version: 1,
      createdAt: timestamp, createdBy: 'restore-fixture', updatedAt: timestamp,
      updatedBy: 'restore-fixture', updatedByName: 'Fixture'
    }],
    [`${snapshotRoot}/workspaces/${sourceWorkspaceId}/bibliotecaLayouts/layout-a/variants/variant-a.json`,
      namedData('variant-a', 'Variant A', {
        kind: 'libraryVariant',
        calver: '2026.08.15', historyDay: 20260815, historySequence: 0,
        parentId: 'layout-a',
        tags: [],
        html: '<main>Variant A</main>',
        css: '',
        currentRevisionId: 'revision-1'
      })],
    [`${snapshotRoot}/workspaces/${sourceWorkspaceId}/bibliotecaLayouts/layout-a/variants/variant-a/revisions/revision-1.json`,
      revisionData('variant-a', 'revision-1', 'libraryVariant', 'Variant A')],
    [`${snapshotRoot}/workspaces/${sourceWorkspaceId}/collections/collection-a.json`,
      namedData('collection-a', 'Collection A', {
        groupId: 'interface',
        tags: ['teste']
      })],
    [`${snapshotRoot}/workspaces/${sourceWorkspaceId}/collections/collection-a/layouts/internal-a.json`,
      namedData('internal-a', 'Internal A', {
        kind: 'collectionLayout',
        parentId: 'collection-a',
        collectionId: 'collection-a',
        tags: [],
        html: '<main>Internal A</main>',
        css: '',
        currentRevisionId: 'revision-1'
      })],
    [`${snapshotRoot}/workspaces/${sourceWorkspaceId}/collections/collection-a/layouts/internal-a/revisions/revision-1.json`,
      revisionData('internal-a', 'revision-1', 'collectionLayout', 'Internal A')],
    [`${snapshotRoot}/workspaces/${sourceWorkspaceId}/teamNoteSections/processos.json`,
      namedData('processos', 'Processos', { order: 10 })],
    [`${snapshotRoot}/workspaces/${sourceWorkspaceId}/teamNoteSections/processos/pages/checklist.json`,
      namedData('checklist', 'Checklist', {
        sectionId: 'processos',
        content: 'Revisar antes de publicar.'
      })]
  ]);

  for (const [relativePath, data] of files) {
    const absolutePath = path.join(root, ...relativePath.split('/'));
    fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
    fs.writeFileSync(absolutePath, `${JSON.stringify(data, null, 2)}\n`);
  }

  const manifest = {
    schemaVersion: 1,
    workspaceId: sourceWorkspaceId,
    exportedAt: timestamp,
    dataVersion: 42,
    files: [...files.keys()].sort()
  };
  const manifestPath = path.join(root, ...snapshotRoot.split('/'), 'manifest.json');
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}

function runRestore(source, args, expectedStatus) {
  const result = spawnSync(
    process.execPath,
    [scriptPath, '--source', source, '--workspace', workspaceId, ...args],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        SENKO_FIREBASE_PROJECT_ID: projectId,
        FIRESTORE_EMULATOR_HOST: firestoreHost
      }
    }
  );
  assert(
    result.status === expectedStatus,
    `Restore retornou ${result.status}; esperado ${expectedStatus}.\n` +
    `${result.stdout}\n${result.stderr}`
  );
  return `${result.stdout}\n${result.stderr}`;
}

function runGit(root, args) {
  const result = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  assert(result.status === 0, `Git falhou: ${result.stderr || result.stdout}`);
}

async function main() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'senkolib-restore-'));
  const app = initializeApp({ projectId }, `restore-test-${Date.now()}`);
  const db = getFirestore(app);
  const workspace = db.doc(`workspaces/${workspaceId}`);

  try {
    buildFixture(tempRoot);
    const dryRun = runRestore(tempRoot, ['--dry-run'], 0);
    assert(dryRun.includes('Dry-run aprovado'), 'O dry-run nao foi confirmado.');

    runGit(tempRoot, ['init', '--quiet']);
    runGit(tempRoot, ['config', 'user.name', 'SenkoLib Test']);
    runGit(tempRoot, ['config', 'user.email', 'senkolib-test@example.invalid']);
    runGit(tempRoot, ['add', 'backup/data']);
    runGit(tempRoot, ['commit', '--quiet', '-m', 'Snapshot fixture']);
    const commitDryRun = runRestore(tempRoot, ['--commit', 'HEAD', '--dry-run'], 0);
    assert(commitDryRun.includes('@ HEAD'), 'O snapshot nao foi lido pelo commit Git.');
    if (dryRunOnly) {
      console.log('Validacao de snapshot e HTML basico em dry-run: OK');
      return;
    }

    await workspace.collection('members').doc('member-1').set({
      uid: 'member-1',
      displayName: 'Membro preservado'
    });

    runRestore(tempRoot, [], 0);
    const [workspaceSnapshot, group, copyBase, layout, analysis, variant, collection, internal, noteSection, notePage, reservations] =
      await Promise.all([
        workspace.get(),
        workspace.collection('groups').doc('interface').get(),
        workspace.collection('settings').doc('copyBase').get(),
        workspace.collection('bibliotecaLayouts').doc('layout-a').get(),
        workspace.collection('bibliotecaLayouts').doc('layout-a')
          .collection('analysis').doc('current').get(),
        workspace.collection('bibliotecaLayouts').doc('layout-a')
          .collection('variants').doc('variant-a').get(),
        workspace.collection('collections').doc('collection-a').get(),
        workspace.collection('collections').doc('collection-a')
          .collection('layouts').doc('internal-a').get(),
        workspace.collection('teamNoteSections').doc('processos').get(),
        workspace.collection('teamNoteSections').doc('processos')
          .collection('pages').doc('checklist').get(),
        workspace.collection('nameReservations').get()
      ]);

    assert(workspaceSnapshot.data().restoreStatus === 'completed',
      'O workspace nao registrou restauracao concluida.');
    assert(workspaceSnapshot.data().dataVersion === 42, 'dataVersion incorreta.');
    const history = await layout.ref.collection('revisions').doc('revision-1').get();
    assert(history.data().description === 'Criação da seção' && history.data().calver === '2026.08.15',
      'O historico CalVer nao foi restaurado.');
    assert(layout.data().historySequence === 0, 'O contador CalVer nao foi restaurado.');
    assert(history.data().descriptionCorrection === 'Seção de exemplo' &&
      history.data().descriptionCorrectedAt instanceof Timestamp,
      'A correcao e seu horario nao foram restaurados.');
    assert(group.exists && copyBase.exists && layout.exists && analysis.exists && variant.exists && collection.exists && internal.exists &&
      noteSection.exists && notePage.exists,
      'Um recurso esperado nao foi restaurado.');
    assert(copyBase.data().html === '<div>HTML básico restaurado</div>',
      'O HTML basico nao foi restaurado corretamente.');
    assert(analysis.data().layoutId === 'layout-a' && analysis.data().descriptiveName === 'Layout A explicado',
      'A analise nao foi restaurada com seu layout.');
    assert(layout.data().createdAt instanceof Timestamp,
      'createdAt nao voltou a ser Timestamp.');
    assert(reservations.size === 7, 'Quantidade de reservas incorreta.');

    const refused = runRestore(tempRoot, [], 1);
    assert(refused.includes('ja possui conteudo'),
      'A restauracao sem --force nao foi recusada corretamente.');

    runRestore(tempRoot, ['--force'], 0);
    const member = await workspace.collection('members').doc('member-1').get();
    assert(member.exists, 'O --force removeu um membro, o que nao e permitido.');

    console.log(
      'Teste de restauracao concluido: dry-run, importacao, protecao e force aprovados.'
    );
  } finally {
    if (!dryRunOnly) await db.recursiveDelete(workspace).catch(() => {});
    await deleteApp(app);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.stack || error.message || error);
  process.exitCode = 1;
});
