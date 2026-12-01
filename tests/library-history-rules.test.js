const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { initializeTestEnvironment, assertFails } = require('@firebase/rules-unit-testing');
const sdk = require('firebase/firestore');

async function main() {
  const env = await initializeTestEnvironment({ projectId: 'senkolib-history-test',
    firestore: { host: '127.0.0.1', port: 8080, rules: fs.readFileSync('firebase/firestore.rules', 'utf8') } });
  const workspace = 'history-test';
  const root = `workspaces/${workspace}`;
  try {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async c => {
      await sdk.setDoc(sdk.doc(c.firestore(), root), { dataVersion: 0 });
      for (const role of ['editor', 'owner', 'admin']) {
        await sdk.setDoc(sdk.doc(c.firestore(), `${root}/members/${role}`), { uid: role, role });
      }
    });
    const db = env.authenticatedContext('editor').firestore();
    global.window = { crypto: crypto.webcrypto, SenkoFirebase: {
      whenAuthorized: () => Promise.resolve(), getClientContext: () => ({ db, firestore: sdk,
        user: { uid: 'editor', displayName: 'Teste' }, workspaceId: workspace })
    } };
    require('../app/infrastructure/firebase/senko-firestore-writes.js');
    const writes = window.SenkoFirestoreWrites;
    const read = async p => (await sdk.getDoc(sdk.doc(db, p))).data();
    const revisions = async p => (await sdk.getDocs(sdk.collection(db, p + '/revisions'))).docs;
    const initial = { kind: 'libraryLayout', name: 'Seção teste', tags: [], html: '<section>Original</section>', css: '', baseRevisionId: null };
    const first = await writes.saveVersionedContent(initial);
    const path = `${root}/bibliotecaLayouts/${first.id}`;
    let document = await read(path);
    const creation = await read(`${path}/revisions/${first.revisionId}`);
    assert.match(creation.calver, /^\d{4}\.\d{2}\.\d{2}$/);
    assert.equal(creation.description, 'Criação da seção');
    assert.equal(creation.createdBy, 'editor');
    assert.equal(creation.historySequence, 0);
    const baseVersion = (await read(root)).dataVersion;
    const update = { ...initial, resourceId: first.id, baseRevisionId: first.revisionId };
    assert.equal((await writes.saveVersionedContent(update)).unchanged, true);
    assert.equal((await read(root)).dataVersion, baseVersion);
    await assert.rejects(writes.saveVersionedContent({ ...update, html: 'Novo', updateDescription: '  \n ' }), /Descreva/);
    assert.equal((await revisions(path)).length, 1);
    const second = await writes.saveVersionedContent({ ...update, html: 'Novo', updateDescription: '  Corrigir estrutura  ' });
    const revision = await read(`${path}/revisions/${second.revisionId}`);
    assert.equal(revision.calver, creation.calver + '.1');
    assert.equal(revision.description, 'Corrigir estrutura');
    assert.equal((await read(path)).currentRevisionId, second.revisionId);
    assert.equal((await read(root)).dataVersion, baseVersion + 1);
    const concurrent = await Promise.allSettled(['A', 'B'].map(html => writes.saveVersionedContent({
      ...update, html, baseRevisionId: second.revisionId, updateDescription: html
    })));
    assert.equal(concurrent.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(concurrent.find(r => r.status === 'rejected').reason.code, 'functions/aborted');
    assert.equal((await revisions(path)).length, 3);
    assert.equal((await read(path)).historySequence, 2);

    // Escritas adulteradas devem falhar mesmo sem passar pelo writer oficial.
    for (const mode of ['empty', 'calver', 'sequence', 'date', 'actor', 'missing', 'mismatch', 'unchanged']) {
      document = await read(path);
      const rev = sdk.doc(sdk.collection(db, path + '/revisions'));
      const parent = { ...document, html: mode === 'unchanged' ? document.html : mode, version: document.version + 1,
        currentRevisionId: rev.id, updatedAt: sdk.serverTimestamp(), historySequence: document.historySequence + 1,
        calver: creation.calver + '.' + (document.historySequence + 1) };
      if (mode === 'calver') parent.calver = '2099.01.01';
      if (mode === 'sequence') parent.historySequence += 7;
      if (mode === 'date') parent.historyDay = 20000101;
      const entry = { revisionId: rev.id, resourceId: first.id, workspaceId: workspace, kind: 'libraryLayout',
        name: parent.name, tags: parent.tags, html: mode === 'mismatch' ? 'Outra coisa' : parent.html, css: parent.css,
        baseRevisionId: document.currentRevisionId, createdAt: sdk.serverTimestamp(),
        createdBy: mode === 'actor' ? 'owner' : 'editor', createdByName: 'Teste',
        historyDay: parent.historyDay, historySequence: parent.historySequence, calver: parent.calver,
        description: mode === 'empty' ? '  ' : 'Registro adulterado' };
      const before = (await read(root)).dataVersion;
      const batch = sdk.writeBatch(db);
      batch.set(sdk.doc(db, path), parent);
      if (mode !== 'missing') batch.set(rev, entry);
      batch.update(sdk.doc(db, root), { dataVersion: sdk.increment(1) });
      await assertFails(batch.commit());
      assert.equal((await read(root)).dataVersion, before);
      assert.equal((await read(path)).currentRevisionId, document.currentRevisionId);
    }
    for (const role of ['editor', 'owner', 'admin']) {
      const roleDb = env.authenticatedContext(role).firestore();
      const ref = sdk.doc(roleDb, `${path}/revisions/${first.revisionId}`);
      await assertFails(sdk.updateDoc(ref, { description: 'Alterado' }));
      await assertFails(sdk.deleteDoc(ref));
    }
    const outsider = env.unauthenticatedContext().firestore();
    await assertFails(sdk.getDocs(sdk.collection(outsider, path + '/revisions')));
    const variant = await writes.saveVersionedContent({ ...initial, kind: 'libraryVariant', parentId: first.id, name: 'Variante' });
    const variantPath = `${path}/variants/${variant.id}`;
    assert.equal((await read(variantPath)).historySequence, 0);
    assert.equal((await read(variantPath)).calver, creation.calver);
    await writes.saveVersionedContent({ ...initial, kind: 'libraryVariant', parentId: first.id, resourceId: variant.id,
      name: 'Variante alterada', baseRevisionId: variant.revisionId, updateDescription: 'Renomear variante' });
    assert.equal((await read(variantPath)).historySequence, 1);
    assert.equal((await read(path)).historySequence, 2);

    // Recurso criado no dia anterior: o novo dia deve comecar em zero.
    const dayResource = await writes.saveVersionedContent({ ...initial, name: 'Seção de outro dia' });
    const dayPath = `${root}/bibliotecaLayouts/${dayResource.id}`;
    const yesterday = new Date(creation.createdAt.toMillis() - 86400000 - 10800000);
    const dayText = yesterday.toISOString().slice(0, 10).replaceAll('-', '.');
    const previousDay = Number(dayText.replaceAll('.', ''));
    await env.withSecurityRulesDisabled(async c => {
      const meta = { historyDay: previousDay, historySequence: 0, calver: dayText };
      await sdk.updateDoc(sdk.doc(c.firestore(), dayPath), meta);
      await sdk.updateDoc(sdk.doc(c.firestore(), `${dayPath}/revisions/${dayResource.revisionId}`), {
        ...meta, createdAt: sdk.Timestamp.fromMillis(creation.createdAt.toMillis() - 86400000)
      });
    });
    await writes.saveVersionedContent({ ...initial, resourceId: dayResource.id, name: 'Seção de outro dia',
      html: 'Novo dia', baseRevisionId: dayResource.revisionId, updateDescription: 'Reinício diário' });
    assert.equal((await read(dayPath)).historySequence, 0);
    assert.equal(new Set((await revisions(dayPath)).map(d => d.data().calver)).size, 2);

    // Layout legado: a primeira atualizacao nao altera revisoes antigas.
    await env.withSecurityRulesDisabled(async c => {
      await sdk.updateDoc(sdk.doc(c.firestore(), variantPath), { historyDay: sdk.deleteField(), historySequence: sdk.deleteField(), calver: sdk.deleteField() });
    });
    const old = await read(variantPath);
    await writes.saveVersionedContent({ ...initial, kind: 'libraryVariant', parentId: first.id, resourceId: variant.id,
      name: 'Variante legada', baseRevisionId: old.currentRevisionId, updateDescription: 'Atualização do legado' });
    assert.equal((await read(variantPath)).historySequence, 0);
    assert.equal((await read(`${path}/revisions/${first.revisionId}`)).description, 'Criação da seção');
    function setActor(role) {
      window.SenkoFirebase.getClientContext = () => ({ db: env.authenticatedContext(role).firestore(),
        firestore: sdk, user: { uid: role, displayName: role }, workspaceId: workspace });
    }
    for (const role of ['owner', 'admin', 'editor']) {
      setActor(role);
      const created = await writes.saveVersionedContent({ ...initial, name: 'Seção de ' + role,
        updateDescription: 'Nova seção personalizada por ' + role });
      const rolePath = `${root}/bibliotecaLayouts/${created.id}`;
      assert.equal((await read(`${rolePath}/revisions/${created.revisionId}`)).description, 'Nova seção personalizada por ' + role);
      const saved = await writes.saveVersionedContent({ ...initial, resourceId: created.id, name: 'Seção de ' + role,
        html: 'Alterado por ' + role, baseRevisionId: created.revisionId, updateDescription: 'Alteração por ' + role });
      assert.equal(saved.version, 2, role + ' precisa conseguir salvar atualizações');
    }
    setActor('owner');
    const corrected = await writes.correctLibraryHistory({ layoutId: first.id, revisionId: first.revisionId,
      description: 'Descrição corrigida', expectedCorrectionVersion: 0 });
    assert.equal(corrected.correctionVersion, 1);
    const originalAfterCorrection = await read(`${path}/revisions/${first.revisionId}`);
    assert.equal(originalAfterCorrection.description, 'Criação da seção');
    assert.equal(originalAfterCorrection.descriptionCorrection, 'Descrição corrigida');
    assert.equal(originalAfterCorrection.createdAt.toMillis(), creation.createdAt.toMillis());
    assert.equal(originalAfterCorrection.calver, creation.calver);
    const correctionDataVersion = (await read(root)).dataVersion;
    assert.equal((await writes.correctLibraryHistory({ layoutId: first.id, revisionId: first.revisionId,
      description: 'Descrição corrigida', expectedCorrectionVersion: 1 })).unchanged, true);
    assert.equal((await read(root)).dataVersion, correctionDataVersion);
    await assert.rejects(writes.correctLibraryHistory({ layoutId: first.id, revisionId: first.revisionId,
      description: 'Texto atrasado', expectedCorrectionVersion: 0 }), error => error.code === 'functions/aborted');
    for (const role of ['admin', 'editor']) {
      setActor(role);
      await assert.rejects(writes.correctLibraryHistory({ layoutId: first.id, revisionId: first.revisionId,
        description: 'Sem permissão', expectedCorrectionVersion: 1 }), error => error.code === 'functions/permission-denied');
      const roleDb = env.authenticatedContext(role).firestore();
      const batch = sdk.writeBatch(roleDb);
      batch.update(sdk.doc(roleDb, `${path}/revisions/${first.revisionId}`), {
        descriptionCorrection: 'Tentativa direta', descriptionCorrectionVersion: 2,
        descriptionCorrectedAt: sdk.serverTimestamp(), descriptionCorrectedBy: role
      });
      batch.update(sdk.doc(roleDb, root), { dataVersion: sdk.increment(1) });
      await assertFails(batch.commit());
    }
    setActor('owner');
    await writes.correctLibraryHistory({ layoutId: first.id, variantId: variant.id,
      revisionId: variant.revisionId, description: 'Correção da variante', expectedCorrectionVersion: 0 });
    assert.equal((await read(`${variantPath}/revisions/${variant.revisionId}`)).descriptionCorrectionVersion, 1);
    console.log('Library history rules: atomicidade, CalVer, concorrência, legado e permissões OK');
  } finally { await env.cleanup(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
