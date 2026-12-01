/* Historico descritivo da Biblioteca. Nao escreve no banco: confirma o save do editor. */
(function () {
  var active = null;
  var descriptionDraft = '';

  function timestamp(value) {
    if (value && typeof value.toMillis === 'function') return value.toMillis();
    if (value && typeof value.toDate === 'function') return value.toDate().getTime();
    if (value && typeof value.seconds === 'number') return value.seconds * 1000 + Number(value.nanoseconds || 0) / 1000000;
    return Date.parse(value) || 0;
  }

  function orderedEntries(entries) {
    return (entries || []).slice().sort(function (a, b) {
      return timestamp(b.createdAt) - timestamp(a.createdAt) ||
        String(b.calver || '').localeCompare(String(a.calver || ''), 'en', { numeric: true }) ||
        String(b.id).localeCompare(String(a.id));
    });
  }

  function icon(path) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="' + path + '"></path></svg>';
  }

  function close() {
    if (!active || active.busy) return;
    var previous = active;
    active = null;
    if (previous.stop) previous.stop();
    previous.inert.forEach(function (item) { item.node.inert = item.value; });
    previous.overlay.remove();
    document.body.style.overflow = previous.overflow;
    if (previous.trigger && previous.trigger.isConnected) previous.trigger.focus();
  }

  function open(kind, title) {
    if (active) return null;
    var trigger = document.activeElement;
    var overlay = document.createElement('div');
    overlay.className = 'library-history-overlay';
    overlay.innerHTML = '<section class="library-history-modal library-history-modal--' + kind + '" role="dialog" aria-modal="true" aria-labelledby="libraryHistoryTitle">'
      + '<header class="library-history-header"><div class="library-history-heading"><h2 id="libraryHistoryTitle"></h2></div>'
      + '<div class="library-history-actions"></div></header><div class="library-history-content"></div></section>';
    overlay.querySelector('h2').textContent = title;
    var inert = Array.from(document.body.children).filter(function (node) {
      return !['SCRIPT', 'STYLE', 'LINK'].includes(node.tagName);
    }).map(function (node) { var item = { node: node, value: node.inert }; node.inert = true; return item; });
    active = { overlay: overlay, trigger: trigger, inert: inert, busy: false,
      overflow: document.body.style.overflow, stop: null };
    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';
    var closeButton = button('Fechar', icon('m6 6 12 12M18 6 6 18'), 'library-history-close');
    overlay.querySelector('.library-history-actions').appendChild(closeButton);
    closeButton.addEventListener('click', close);
    return active;
  }

  function button(label, html, className) {
    var element = document.createElement('button');
    element.type = 'button';
    element.className = 'library-history-icon ' + (className || '');
    element.title = label;
    element.setAttribute('aria-label', label);
    element.innerHTML = html;
    return element;
  }

  // Captura antes dos atalhos do editor inferior. Escape nunca descarta o rascunho.
  document.addEventListener('keydown', function (event) {
    if (!active) return;
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopImmediatePropagation(); close();
    } else if (event.key === 'Tab') {
      var elements = Array.from(active.overlay.querySelectorAll('button:not(:disabled), textarea, [tabindex="0"]'));
      if (!elements.length) return;
      var first = elements[0], last = elements[elements.length - 1];
      if (event.shiftKey && (document.activeElement === first || !active.overlay.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !active.overlay.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
      event.stopImmediatePropagation();
    }
  }, true);

  function renderEntries(content, entries) {
    content.replaceChildren();
    if (!entries.length) {
      content.textContent = 'Nenhum registro disponível neste histórico.';
      return;
    }
    orderedEntries(entries).forEach(function (entry) {
      var article = document.createElement('article');
      article.className = 'library-history-entry';
      var heading = document.createElement('div');
      heading.className = 'library-history-entry-heading';
      var version = document.createElement('strong');
      version.textContent = entry.calver || 'Legado';
      var date = document.createElement('time');
      var millis = timestamp(entry.createdAt);
      if (millis) {
        date.dateTime = new Date(millis).toISOString();
        date.textContent = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo',
          dateStyle: 'short', timeStyle: 'short' }).format(new Date(millis));
      }
      heading.append(version, date);
      var text = document.createElement('p');
      // Descricoes sao texto, nunca HTML executavel fornecido por outro membro.
      text.textContent = entry.description || 'Registro anterior ao histórico descritivo.';
      article.append(heading, text);
      content.appendChild(article);
    });
  }

  function openHistory(layoutId, variantId) {
    var modal = open('read', 'Histórico de atualizações');
    if (!modal) return;
    var content = modal.overlay.querySelector('.library-history-content');
    content.tabIndex = 0;
    content.setAttribute('aria-label', 'Registros do histórico');
    content.textContent = 'Carregando histórico…';
    var state = window.SenkoFirebase && window.SenkoFirebase.getState ? window.SenkoFirebase.getState() : null;
    var owner = state && state.member && state.member.role === 'owner';
    var edit = button(owner ? 'Edição administrativa ainda não disponível' : 'Edição administrativa reservada a proprietários',
      icon('m16 3 5 5M4 20l4-1L21 6l-5-5L3 14l-1 7Z'), 'library-history-edit');
    edit.disabled = true;
    modal.overlay.querySelector('.library-history-header').prepend(edit);
    var note = document.createElement('p');
    note.className = 'library-history-caption';
    note.textContent = 'Registros imutáveis · Horário de São Paulo';
    modal.overlay.querySelector('.library-history-heading').appendChild(note);

    function fallback(error) {
      if (active !== modal) return;
      var repository = window.SenkoBibliotecaStatic;
      renderEntries(content, repository && repository.getHistory ? repository.getHistory(layoutId, variantId) : []);
      note.textContent = error ? 'Falha ao carregar o histórico ao vivo. Exibindo o último backup disponível.'
        : 'Último backup público · Horário de São Paulo';
    }
    if (window.SenkoDataMode && window.SenkoDataMode.isFirebase() && window.SenkoBibliotecaFirebase) {
      try {
        modal.stop = window.SenkoBibliotecaFirebase.watchHistory(layoutId, variantId, function (entries) {
          if (active === modal) renderEntries(content, entries);
        }, fallback);
      } catch (error) { fallback(error); }
    } else fallback();
    modal.overlay.querySelector('.library-history-close').focus();
  }

  function requestUpdate(save, onSuccess) {
    var modal = open('update', 'Registrar atualização');
    if (!modal) return;
    var content = modal.overlay.querySelector('.library-history-content');
    content.innerHTML = '<p id="libraryUpdateHint">Descreva as alterações realizadas. Este registro não poderá ser editado após o salvamento.</p>'
      + '<label class="library-update-label" for="libraryUpdateDescription">Descrição das alterações</label>'
      + '<textarea id="libraryUpdateDescription" maxlength="2000" required aria-describedby="libraryUpdateHint libraryUpdateError" placeholder="Ex.: Correção do espaçamento e melhoria da responsividade."></textarea>'
      + '<p id="libraryUpdateError" class="library-update-error" role="alert"></p>';
    var input = content.querySelector('textarea');
    var errorLabel = content.querySelector('#libraryUpdateError');
    input.value = descriptionDraft;
    input.addEventListener('input', function () { descriptionDraft = input.value; input.removeAttribute('aria-invalid'); errorLabel.textContent = ''; });
    var confirm = button('Confirmar atualização', icon('m5 12 4 4L19 6'), 'library-history-confirm');
    var actions = modal.overlay.querySelector('.library-history-actions');
    actions.prepend(confirm);
    confirm.addEventListener('click', function () {
      if (modal.busy) return;
      var description = input.value.trim();
      if (!description) {
        errorLabel.textContent = 'Descreva as alterações antes de confirmar.';
        input.setAttribute('aria-invalid', 'true'); input.focus(); return;
      }
      modal.busy = true;
      modal.overlay.setAttribute('aria-busy', 'true');
      confirm.disabled = true; actions.querySelector('.library-history-close').disabled = true;
      input.readOnly = true;
      errorLabel.textContent = 'Salvando atualização…';
      Promise.resolve().then(function () { return save(description); }).then(function () {
        modal.busy = false; descriptionDraft = ''; close(); onSuccess();
      }).catch(function (error) {
        modal.busy = false;
        modal.overlay.removeAttribute('aria-busy');
        confirm.disabled = false; actions.querySelector('.library-history-close').disabled = false;
        input.readOnly = false;
        errorLabel.textContent = error && error.message || 'Não foi possível salvar. Seu rascunho foi preservado.';
        input.focus();
      });
    });
    input.focus();
  }

  window.SenkoLibraryHistory = {
    openHistory: openHistory,
    requestUpdate: requestUpdate,
    isActive: function () { return Boolean(active); },
    resetDraft: function () { descriptionDraft = ''; },
    orderedEntries: orderedEntries
  };
})();
