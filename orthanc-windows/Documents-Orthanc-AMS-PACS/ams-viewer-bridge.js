/**
 * AMS PACS — Orthanc Explorer → visualizador AMS
 */
(function () {
  'use strict';

  var DEFAULT_VIEWER = '/ams/index.html';

  function getViewerBase() {
    try {
      return localStorage.getItem('ams.pacs.viewerUrl') || DEFAULT_VIEWER;
    } catch (e) {
      return DEFAULT_VIEWER;
    }
  }

  function getDicomwebBase() {
    try {
      var saved = localStorage.getItem('ams.pacs.dicomwebBase');
      if (saved) return saved.replace(/\/$/, '');
    } catch (e) {}
    return window.location.origin.replace(/\/$/, '') + '/dicom-web';
  }

  function pageUuid() {
    if (typeof currentUuid === 'string' && currentUuid.length) return currentUuid;
    if ($.mobile && $.mobile.pageData && $.mobile.pageData.uuid) return $.mobile.pageData.uuid;
    return '';
  }

  function tagValue(mainTags, tag) {
    if (!mainTags) return '';
    if (typeof GetMainDicomTag === 'function') {
      var v = GetMainDicomTag(mainTags, tag);
      return v == null ? '' : String(v);
    }
    return mainTags[tag] == null ? '' : String(mainTags[tag]);
  }

  function buildViewerUrl(studyUid, seriesUid) {
    var url = new URL(getViewerBase(), window.location.href);
    url.searchParams.set('orthancStudy', studyUid);
    if (seriesUid) url.searchParams.set('orthancSeries', seriesUid);
    url.searchParams.set('dicomweb', getDicomwebBase());
    url.searchParams.set('amsApp', '1');
    return url.toString();
  }

  function openApp(httpUrl) {
    var blurred = false;
    function onBlur() {
      blurred = true;
    }
    window.addEventListener('blur', onBlur);
    var link = document.createElement('a');
    link.href = 'amspac://open/?url=' + encodeURIComponent(httpUrl);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () {
      window.removeEventListener('blur', onBlur);
      if (blurred) return;
      alert(
        'O Windows ainda não abre o AMS como aplicação.\n\n' +
          '1) Abre este endereço no Edge:\n' +
          window.location.origin +
          '/app/INSTALAR-AMS-APP.vbs\n' +
          '2) Executa o ficheiro (Mais informações → Executar mesmo assim)\n' +
          '3) Quando aparecer Pronto, clica outra vez em Abrir no AMS PACS.',
      );
    }, 1200);
  }

  function viewerHttp(query) {
    return new URL('/ams/index.html?' + query, window.location.origin).toString();
  }

  function ensureButton(listId, buttonId, beforeSelector) {
    var $list = $('#' + listId);
    if (!$list.length) return;
    if ($('#' + buttonId).length) return;
    var $li = $(
      '<li data-icon="arrow-r" data-theme="b">' +
        '<a href="#" id="' + buttonId + '">Abrir no AMS PACS</a>' +
      '</li>'
    );
    var $before = beforeSelector ? $list.find(beforeSelector).closest('li') : $();
    if ($before.length) $li.insertBefore($before);
    else $list.append($li);
    try { $list.listview('refresh'); } catch (e) {}
  }

  function injectButtons() {
    ensureButton('study-access', 'study-ams-viewer', '#study-archive');
    ensureButton('series-access', 'series-ams-viewer', '#series-archive');
  }

  $(document).on('pageinit pageshow pagechange', injectButtons);
  $(injectButtons);
  setTimeout(injectButtons, 500);
  setTimeout(injectButtons, 1500);

  $(document).on('click', '#study-ams-viewer', function (e) {
    e.preventDefault();
    var studyId = pageUuid();
    if (!studyId) {
      alert('Abre um estudo e tenta outra vez.');
      return;
    }
    var q = new URLSearchParams();
    q.set('orthancId', studyId);
    q.set('dicomweb', getDicomwebBase());
    q.set('amsApp', '1');
    openApp(viewerHttp(q.toString()));
  });

  $(document).on('click', '#series-ams-viewer', function (e) {
    e.preventDefault();
    var seriesId = pageUuid();
    if (!seriesId) {
      alert('Abre uma série e tenta outra vez.');
      return;
    }
    var q = new URLSearchParams();
    q.set('orthancSeriesId', seriesId);
    q.set('dicomweb', getDicomwebBase());
    q.set('amsApp', '1');
    openApp(viewerHttp(q.toString()));
  });

  console.log('[AMS PACS] Bridge: /ams/index.html');
})();
