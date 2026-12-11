const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app/infrastructure/firebase/senko-firestore-writes.js', 'utf8');
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

function harness() {
  let sequence = 0, current = null, waiting = null, callback = null;
  let blockReads = false, readGate, writable = true, authorizationWaits = 0;
  const timers = new Map();
  const revisionRows = [];
  const context = { workspaceId: 'test', db: {}, user: { uid: 'editor', displayName: 'Editor' } };
  const resource = 'workspaces/test/bibliotecaLayouts/layout';
  const sdk = context.firestore = {
    doc(...args) {
      const parts = typeof args[0] === 'object' && args[0].path ? [args[0].path, ...args.slice(1)] : args.slice(1);
      if (args.length === 1) parts.push('revision-' + (++sequence));
      const path = parts.join('/'); return { path, id: path.split('/').pop() };
    },
    collection(...args) { return sdk.doc(...args); },
    serverTimestamp: () => 'server-time', increment: () => 1,
    getDoc: async () => ({ exists: () => Boolean(current), data: () => current }),
    runTransaction(db, operation) {
      callback = operation;
      const writes = [];
      const transaction = {
        async get(ref) {
          if (blockReads) await readGate.promise;
          if (ref.path.includes('/members/')) return { exists: () => true, data: () => ({ role: 'editor' }) };
          return { exists: () => ref.path === resource && Boolean(current), data: () => current };
        },
        set: (ref, value) => writes.push([ref.path, value]), delete() {}
      };
      const task = Promise.resolve().then(() => operation(transaction)).then(async result => {
        if (waiting) await waiting.promise;
        for (const [path, data] of writes) {
          if (path === resource) current = { ...current, ...data };
          if (path.startsWith(resource + '/revisions/')) revisionRows.push(data);
        }
        return result;
      });
      // Keep the guard available to emulate a later SDK retry after expiration.
      callback = () => operation(transaction);
      return task;
    }
  };
  const window = { crypto: { subtle: { digest: async () => new Uint8Array([1,2]).buffer } }, SenkoFirebase: {
    whenAuthorized() { authorizationWaits++; return new Promise(() => {}); },
    getClientContext() { if (!writable) throw new Error('Entre com uma conta autorizada'); return context; }
  } };
  let now = Date.now();
  class ClockDate extends Date { static now() { return now; } }
  vm.runInNewContext(source, { window, Date: ClockDate, TextEncoder,
    setTimeout(fn, delay) { assert.equal(delay, 30000); const id = Symbol(); timers.set(id, fn); return id; },
    clearTimeout(id) { timers.delete(id); }
  });
  return { writer: window.SenkoFirestoreWrites, rows: revisionRows,
    expire() { for (const fn of [...timers.values()]) fn(); },
    loseAuth() { writable = false; }, waits: () => authorizationWaits, timers: () => timers.size,
    advanceFiveMinutes() { now += 300000; },
    hangCommit() { waiting = deferred(); return () => { waiting.resolve(); waiting = null; }; },
    hangReads() { blockReads = true; readGate = deferred(); return () => { blockReads = false; readGate.resolve(); }; },
    retrySDK: () => callback(), current: () => current
  };
}
const initial = { kind: 'libraryLayout', resourceId: 'layout', name: 'Layout teste',
  html: '<section>Teste</section>', css: 'color: red', tags: [], baseRevisionId: null };

// DOM minimo para executar o controller real e conferir a recuperacao do modal.
function modalHarness() {
  let document;
  class Element {
    constructor(tag = 'div', cls = '') {
      this.tagName = tag.toUpperCase(); this.className = cls; this.children = [];
      this.attributes = {}; this.events = {}; this.value = ''; this.inert = false;
      this.style = {}; this.isConnected = true; this.disabled = false;
    }
    append(...items) { this.children.push(...items); }
    appendChild(child) { this.append(child); }
    prepend(child) { this.children.unshift(child); }
    setAttribute(key, value) { this.attributes[key] = value; }
    removeAttribute(key) { delete this.attributes[key]; }
    addEventListener(type, callback) { this.events[type] = callback; }
    focus() { document.activeElement = this; }
    setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
    remove() { this.isConnected = false; }
    querySelector(selector) {
      for (const child of this.children) {
        if (selector.startsWith('.') ? child.className.split(' ').includes(selector.slice(1))
          : selector.startsWith('#') ? child.id === selector.slice(1) : child.tagName.toLowerCase() === selector) return child;
        const found = child.querySelector(selector); if (found) return found;
      }
      return null;
    }
    set innerHTML(value) {
      this.children = [];
      if (value.startsWith('<section')) {
        const section = new Element('section', 'library-history-modal');
        const header = new Element('header', 'library-history-header');
        const heading = new Element('div', 'library-history-heading'); heading.append(new Element('h2'));
        header.append(heading, new Element('div', 'library-history-actions'));
        section.append(header, new Element('div', 'library-history-content')); this.append(section);
      } else if (value.startsWith('<textarea')) {
        const input = new Element('textarea'); input.id = 'libraryUpdateDescription'; input.dataset = {}; this.append(input);
      }
    }
  }
  document = { body: new Element('body'), activeElement: new Element('button'),
    createElement: tag => new Element(tag), addEventListener() {} };
  const editor = new Element(); document.body.append(editor);
  const window = {};
  vm.runInNewContext(fs.readFileSync('app/features/biblioteca/controllers/history.js', 'utf8'), { window, document, Intl, Date });
  return { api: window.SenkoLibraryHistory, document, editor };
}

async function main() {
  const h = harness();
  const first = await h.writer.saveVersionedContent(initial);
  h.advanceFiveMinutes();
  const second = await h.writer.saveVersionedContent({ ...initial, css: 'color: blue',
    baseRevisionId: first.revisionId, updateDescription: 'Atualizar CSS após cinco minutos' });
  assert.equal(second.version, 2);
  assert.equal(h.rows.length, 2);
  assert.equal(h.waits(), 0, 'Saves nao devem aguardar um proximo login');
  assert.equal(h.timers(), 0);
  h.loseAuth();
  await assert.rejects(h.writer.saveVersionedContent(initial), /conta autorizada/);
  assert.equal(h.timers(), 0);

  const stalled = harness();
  const resumeReads = stalled.hangReads();
  const save = stalled.writer.saveVersionedContent(initial);
  const failure = assert.rejects(save, e => e.code === 'functions/save-timeout');
  await flush(); stalled.expire(); await failure;
  resumeReads(); await flush();
  assert.equal(stalled.rows.length, 0, 'Leitura atrasada nao pode gravar depois do prazo');
  assert.throws(() => stalled.retrySDK(), e => e.code === 'functions/save-timeout');
  const recovered = await stalled.writer.saveVersionedContent(initial);
  assert.equal(recovered.version, 1);
  assert.equal(stalled.rows.length, 1);

  const uncertain = harness();
  const unblockCommit = uncertain.hangCommit();
  const pending = uncertain.writer.saveVersionedContent(initial);
  const timedOut = assert.rejects(pending, /operação já enviada pode ter sido concluída/);
  await flush(); uncertain.expire(); await timedOut;
  unblockCommit(); await flush();
  assert.equal(uncertain.rows.length, 1, 'Um commit enviado pode concluir apos o prazo');
  await assert.rejects(uncertain.writer.saveVersionedContent({ ...initial, css: 'outro', updateDescription: 'retry' }),
    e => e.code === 'functions/aborted');
  assert.equal(uncertain.rows.length, 1, 'Tentativa com base antiga nao duplica o registro');

  const ui = modalHarness(), backend = harness();
  const reconnect = backend.hangReads();
  let closedEditor = 0;
  ui.api.requestUpdate(description => backend.writer.saveVersionedContent({ ...initial, updateDescription: description }),
    () => { closedEditor++; });
  let overlay = ui.document.body.children.at(-1);
  const input = overlay.querySelector('textarea');
  input.value += 'Ajustar CSS'; input.events.input();
  const actions = overlay.querySelector('.library-history-actions');
  const confirm = actions.children[0], close = actions.children[1];
  confirm.events.click(); await flush();
  assert.equal(input.readOnly, true); assert.equal(confirm.disabled, true);
  backend.expire(); await flush();
  assert.equal(input.readOnly, false); assert.equal(confirm.disabled, false); assert.equal(close.disabled, false);
  assert.ok(input.value.endsWith('Ajustar CSS'));
  assert.match(overlay.querySelector('#libraryUpdateError').textContent, /30 segundos/);
  assert.equal(closedEditor, 0); assert.equal(ui.api.isActive(), true);
  reconnect(); await flush();
  confirm.events.click(); await flush();
  assert.equal(closedEditor, 1); assert.equal(ui.api.isActive(), false);
  assert.equal(backend.rows.length, 1); assert.equal(ui.editor.inert, false);
  console.log('Library save deadline: segundo save, sessao perdida, rede presa, retry e commit tardio OK');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
