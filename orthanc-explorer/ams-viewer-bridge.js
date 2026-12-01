/**
 * AMS PACS — bridge Orthanc Explorer → visualizador web.
 * Drop into Orthanc Explorer next to explorer.js / explorer.html.
 *
 * Configure the viewer URL once in the browser console (on Orthanc):
 *   localStorage.setItem('ams.pacs.viewerUrl', 'https://…/index.html')
 * Optional DICOMweb base (defaults to same-origin /dicom-web):
 *   localStorage.setItem('ams.pacs.dicomwebBase', 'https://teu-orthanc/dicom-web')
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
    // Orthanc DICOMweb plugin on the same host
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
      alert('URL do AMS PACS inválida. Configure localStorage ams.pacs.viewerUrl');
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

  $('#study-ams-viewer').live('click', function (e) {
    e.preventDefault();
    if (!$.mobile.pageData || !$.mobile.pageData.uuid) return;
    var studyId = $.mobile.pageData.uuid;
    GetResource('/studies/' + studyId + '?full', function (study) {
      var studyUid = tagValue(study.MainDicomTags, STUDY_INSTANCE_UID);
      // Prefer first series when opening from study page
      GetResource('/studies/' + studyId + '/series?full', function (seriesList) {
        var seriesUid = '';
        if (seriesList && seriesList.length) {
          seriesUid = tagValue(seriesList[0].MainDicomTags, SERIES_INSTANCE_UID);
        }
        openAmsViewer(studyUid, seriesUid);
      });
    });
  });

  $('#series-ams-viewer').live('click', function (e) {
    e.preventDefault();
    if (!$.mobile.pageData || !$.mobile.pageData.uuid) return;
    var seriesId = $.mobile.pageData.uuid;
    GetResource('/series/' + seriesId + '?full', function (series) {
      GetResource('/studies/' + series.ParentStudy + '?full', function (study) {
        var studyUid = tagValue(study.MainDicomTags, STUDY_INSTANCE_UID);
        var seriesUid = tagValue(series.MainDicomTags, SERIES_INSTANCE_UID);
        openAmsViewer(studyUid, seriesUid);
      });
    });
  });
})();
