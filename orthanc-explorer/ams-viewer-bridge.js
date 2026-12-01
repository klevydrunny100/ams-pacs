/**
 * AMS PACS — Orthanc Explorer bridge
 * 1) Put this file next to explorer.html
 * 2) In explorer.html <head>, after explorer.js, add:
 *      <script src="ams-viewer-bridge.js"></script>
 * 3) Ctrl+F5 on Orthanc
 *
 * Injects "Abrir no AMS PACS" into study/series Access menus automatically.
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

  function openAmsViewer(studyUid, seriesUid) {
    if (!studyUid) {
      alert('Study Instance UID em falta — não é possível abrir no AMS PACS.');
      return;
    }
    var url;
    try {
      url = new URL(getViewerBase(), window.location.href);
    } catch (e) {
      alert('URL do AMS PACS inválida.');
      return;
    }
    url.searchParams.set('orthancStudy', studyUid);
    if (seriesUid) url.searchParams.set('orthancSeries', seriesUid);
    url.searchParams.set('dicomweb', getDicomwebBase());
    window.open(url.toString(), '_blank');
  }

  function tagValue(mainTags, tag) {
    if (!mainTags) return '';
    if (typeof GetMainDicomTag === 'function') {
      var v = GetMainDicomTag(mainTags, tag);
      return v == null ? '' : String(v);
    }
    return mainTags[tag] == null ? '' : String(mainTags[tag]);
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
    if ($before.length) {
      $li.insertBefore($before);
    } else {
      $list.append($li);
    }

    try {
      $list.listview('refresh');
    } catch (e) {
      /* listview may not be ready yet */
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
    if (!$.mobile || !$.mobile.pageData || !$.mobile.pageData.uuid) return;
    var studyId = $.mobile.pageData.uuid;
    GetResource('/studies/' + studyId + '?full', function (study) {
      var studyUid = tagValue(study.MainDicomTags, STUDY_INSTANCE_UID);
      GetResource('/studies/' + studyId + '/series?full', function (seriesList) {
        var seriesUid = '';
        if (seriesList && seriesList.length) {
          seriesUid = tagValue(seriesList[0].MainDicomTags, SERIES_INSTANCE_UID);
        }
        openAmsViewer(studyUid, seriesUid);
      });
    });
  });

  $(document).on('click', '#series-ams-viewer', function (e) {
    e.preventDefault();
    if (!$.mobile || !$.mobile.pageData || !$.mobile.pageData.uuid) return;
    var seriesId = $.mobile.pageData.uuid;
    GetResource('/series/' + seriesId + '?full', function (series) {
      GetResource('/studies/' + series.ParentStudy + '?full', function (study) {
        openAmsViewer(
          tagValue(study.MainDicomTags, STUDY_INSTANCE_UID),
          tagValue(series.MainDicomTags, SERIES_INSTANCE_UID),
        );
      });
    });
  });
})();
