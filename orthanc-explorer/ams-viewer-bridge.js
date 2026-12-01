/**
 * AMS PACS — Orthanc Explorer bridge
 *
 * 1) Guardar este ficheiro ao lado do explorer.html
 * 2) No explorer.html, depois de explorer.js:
 *      <script src="ams-viewer-bridge.js"></script>
 * 3) Ctrl+F5 no Orthanc
 */

(function () {
  'use strict';

  var DEFAULT_VIEWER =
    'https://rawcdn.githack.com/klevydrunny100/ams-pacs/74fd7904e2bcb26c9a882db13c8dea436623c128/index.html';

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
    } catch (e) {
      /* ignore */
    }
    return window.location.origin.replace(/\/$/, '') + '/dicom-web';
  }

  function pageUuid() {
    if (typeof currentUuid === 'string' && currentUuid.length) return currentUuid;
    if ($.mobile && $.mobile.pageData && $.mobile.pageData.uuid) {
      return $.mobile.pageData.uuid;
    }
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
    return url.toString();
  }

  /** Open blank tab NOW (user click), then navigate after AJAX — avoids popup block. */
  function openBlankTab() {
    var w = window.open('about:blank', '_blank');
    if (!w) {
      alert('O browser bloqueou a janela. Permite pop-ups para o Orthanc e tenta outra vez.');
      return null;
    }
    try {
      w.document.write('<p style="font-family:sans-serif;padding:1rem">A abrir AMS PACS…</p>');
    } catch (e) {
      /* ignore */
    }
    return w;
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

    try {
      $list.listview('refresh');
    } catch (e) {
      /* ignore */
    }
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
      alert('Não sei qual estudo está aberto. Abre o estudo outra vez e clica de novo.');
      return;
    }
    if (typeof GetResource !== 'function') {
      alert('explorer.js não carregou. Verifica a ordem dos scripts.');
      return;
    }

    var tab = openBlankTab();
    if (!tab) return;

    GetResource('/studies/' + studyId + '?full', function (study) {
      var studyUid = tagValue(study.MainDicomTags, STUDY_INSTANCE_UID);
      GetResource('/studies/' + studyId + '/series?full', function (seriesList) {
        var seriesUid = '';
        if (seriesList && seriesList.length) {
          seriesUid = tagValue(seriesList[0].MainDicomTags, SERIES_INSTANCE_UID);
        }
        if (!studyUid) {
          tab.close();
          alert('Este estudo não tem Study Instance UID.');
          return;
        }
        tab.location = buildViewerUrl(studyUid, seriesUid);
      });
    });
  });

  $(document).on('click', '#series-ams-viewer', function (e) {
    e.preventDefault();
    var seriesId = pageUuid();
    if (!seriesId) {
      alert('Não sei qual série está aberta. Abre a série outra vez e clica de novo.');
      return;
    }
    if (typeof GetResource !== 'function') {
      alert('explorer.js não carregou. Verifica a ordem dos scripts.');
      return;
    }

    var tab = openBlankTab();
    if (!tab) return;

    GetResource('/series/' + seriesId + '?full', function (series) {
      GetResource('/studies/' + series.ParentStudy + '?full', function (study) {
        var studyUid = tagValue(study.MainDicomTags, STUDY_INSTANCE_UID);
        var seriesUid = tagValue(series.MainDicomTags, SERIES_INSTANCE_UID);
        if (!studyUid) {
          tab.close();
          alert('UID do estudo em falta.');
          return;
        }
        tab.location = buildViewerUrl(studyUid, seriesUid);
      });
    });
  });

  // Confirma no console que o ficheiro carregou
  if (window.console && console.log) {
    console.log('[AMS PACS] bridge carregado');
  }
  try {
    alert('AMS PACS bridge OK — o script carregou');
  } catch (e) {
    /* ignore */
  }
})();
