(function () {
  /*
   * Adaptador somente leitura do snapshot publico para a Biblioteca.
   * Clones impedem que filtros, editores ou previews alterem o objeto global
   * que tambem pode ser consumido por outras montagens da feature.
   */
  function source() {
    return ((window.SenkoStaticBackup || {}).features || {}).biblioteca || null;
  }

  function cloneLayout(item) {
    return {
      id: item.id,
      name: item.name || '',
      tags: Array.isArray(item.tags) ? item.tags.slice() : [],
      html: item.html || '',
      css: item.css || '',
      _firebaseRevisionId: item.revisionId || null,
      _firebaseVersion: Number(item.version || 0),
      _senkoStatic: true
    };
  }

  function getLayouts() {
    var data = source();
    return data ? data.layouts.map(cloneLayout) : [];
  }

  function getVariants() {
    var data = source();
    return data ? data.variants.map(function (item) {
      return Object.assign(cloneLayout(item), { layoutId: item.layoutId });
    }) : [];
  }

  function getCopyBase() {
    var data = source();
    if (!data || !data.copyBase || typeof data.copyBase.html !== 'string' ||
        !data.copyBase.html.trim()) return null;
    return {
      id: 'copyBase',
      html: data.copyBase.html,
      version: Number(data.copyBase.version || 0),
      _senkoStatic: true
    };
  }

  function getAnalysis(layoutId) {
    var data = source();
    var layout = data && data.layouts.find(function (item) { return item.id === layoutId; });
    if (!layout || !layout.analysis) return null;
    return Object.assign({}, layout.analysis, {
      tags: Array.isArray(layout.analysis.tags) ? layout.analysis.tags.slice() : []
    });
  }

  window.SenkoBibliotecaStatic = {
    isAvailable: function () {
      var data = source();
      var manifests = (window.SenkoStaticBackup || {}).featureManifests || {};
      return Boolean(manifests.biblioteca && data &&
        Array.isArray(data.layouts) && Array.isArray(data.variants));
    },
    getLayouts: getLayouts,
    getVariants: getVariants,
    getCopyBase: getCopyBase,
    getAnalysis: getAnalysis,
    getHistory: function (layoutId, variantId) {
      var data = source();
      var key = variantId ? JSON.stringify([layoutId, variantId]) : JSON.stringify([layoutId]);
      return data && data.history && data.history[key]
        ? data.history[key].map(function (entry) { return Object.assign({}, entry); }) : [];
    }
  };
})();
