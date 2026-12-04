/* Redirects /ams and /ams/ to /ams/index.html.
 * ServeFolders only serves the file URL, so a bare /ams/ was Orthanc 404.
 */
#include <orthanc/OrthancCPlugin.h>

static OrthancPluginContext* context = NULL;

static OrthancPluginErrorCode RedirectAms(
    OrthancPluginRestOutput* output,
    const char* url,
    const OrthancPluginHttpRequest* request) {
  (void)url;
  (void)request;
  OrthancPluginRedirect(context, output, "/ams/index.html");
  return OrthancPluginErrorCode_Success;
}

OrthancPluginErrorCode OrthancPluginInitialize(OrthancPluginContext* c) {
  context = c;
  OrthancPluginRegisterRestCallback(context, "/ams", RedirectAms);
  OrthancPluginRegisterRestCallback(context, "/ams/", RedirectAms);
  return OrthancPluginErrorCode_Success;
}

void OrthancPluginFinalize(void) {}

const char* OrthancPluginGetName(void) { return "ams-redirect"; }

const char* OrthancPluginGetVersion(void) { return "1.0.0"; }
