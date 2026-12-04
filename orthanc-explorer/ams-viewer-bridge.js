/**
 * AMS PACS — Orthanc Explorer → visualizador AMS (preferir app instalada)
 */
(function () {
  'use strict';

  // Mesma origem do Orthanc = a app instalada a partir de /ams/ captura o link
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
    // hint for installed PWA / Edge link capturing
    url.searchParams.set('amsApp', '1');
    return url.toString();
  }

  function buildProtocolUrl(studyUid, seriesUid) {
    var q = new URLSearchParams();
    q.set('orthancStudy', studyUid);
    if (seriesUid) q.set('orthancSeries', seriesUid);
    q.set('dicomweb', getDicomwebBase());
    return 'web+amspac://open/?' + q.toString();
  }

  /** Abre a app instalada (protocolo) e, se falhar, o /ams/ no mesmo perfil Edge. */
  function openInAms(studyUid, seriesUid) {
    var httpUrl = buildViewerUrl(studyUid, seriesUid);
    var protoUrl = buildProtocolUrl(studyUid, seriesUid);

    // 1) Protocolo custom → Edge/Chrome devem lançar a PWA AMS se estiver instalada
    try {
      var iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      iframe.src = protoUrl;
      document.body.appendChild(iframe);
      setTimeout(function () {
        try {
          iframe.remove();
        } catch (e) {}
      }, 1500);
    } catch (e) {}

    // 2) Fallback HTTP directo (sem about:blank) — permite "abrir na app"
    setTimeout(function () {
      // janela com nome fixo: reutiliza a app/janela AMS se o browser permitir
      var w = window.open(httpUrl, 'ams-pacs-app');
      if (!w) {
        // último recurso: navegação via <a>
        var a = document.createElement('a');
        a.href = httpUrl;
        a.target = 'ams-pacs-app';
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    }, 250);
  }

  function ensureButton(listId, buttonId, beforeSelector) {
    var $list = $('#' + listId);
    if (!$list.length) return;
    if ($('#' + buttonId).length) return;
    var $li = $(
      '<li data-icon="arrow-r" data-theme="b">' +
        '<a href="#" id="' + buttonId + '">Abrir no AMS PACS</a>' +
      '</li>',
    );
    var $before = beforeSelector ? $list.find(beforeSelector).closest('li') : $();
    if ($before.length) $li.insertBefore($before);
    else $list.append($li);
    try {
      $list.listview('refresh');
    } catch (e) {}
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
    GetResource('/studies/' + studyId + '?full', function (study) {
      var studyUid = tagValue(study.MainDicomTags, STUDY_INSTANCE_UID);
      GetResource('/studies/' + studyId + '/series?full', function (seriesList) {
        var seriesUid = '';
        if (seriesList && seriesList.length) {
          seriesUid = tagValue(seriesList[0].MainDicomTags, SERIES_INSTANCE_UID);
        }
        if (!studyUid) {
          alert('Study UID em falta.');
          return;
        }
        openInAms(studyUid, seriesUid);
      });
    });
  });

  $(document).on('click', '#series-ams-viewer', function (e) {
    e.preventDefault();
    var seriesId = pageUuid();
    if (!seriesId) {
      alert('Abre uma série e tenta outra vez.');
      return;
    }
    GetResource('/series/' + seriesId + '?full', function (series) {
      GetResource('/studies/' + series.ParentStudy + '?full', function (study) {
        var studyUid = tagValue(study.MainDicomTags, STUDY_INSTANCE_UID);
        var seriesUid = tagValue(series.MainDicomTags, SERIES_INSTANCE_UID);
        if (!studyUid) {
          alert('Study UID em falta.');
          return;
        }
        openInAms(studyUid, seriesUid);
      });
    });
  });

  console.log('[AMS PACS] Orthanc bridge pronto (abre app se instalada a partir de /ams/)');
})();
