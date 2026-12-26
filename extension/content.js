// content.js
// Runs inside the AI Workspace web app tab. Bridges window.postMessage
// (from the page's React app) to the background service worker, which has
// the elevated chrome.* permissions needed to actually act on tabs/files.
//
// Message shape from the page -> extension:
//   { source: "kweris", type: "BROWSER_SCRAPE" | "BROWSER_NAVIGATE_ACTION" | "NATIVE_FILE_WRITE",
//     requestId: string, payload: {...} }
//
// Message shape from extension -> page:
//   { source: "kweris-extension", requestId: string, ok: boolean, result?: any, error?: string }

window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (!data || data.source !== "kweris") return;

  const { type, requestId, payload } = data;

  // Answered immediately, entirely at the content-script level, without
  // touching the background worker. Lets the page actively verify the
  // bridge is alive on demand instead of relying only on the one-time
  // BRIDGE_READY broadcast below, which the page can miss if it was not
  // listening yet when this script first ran.
  if (type === "PING") {
    window.postMessage({ source: "kweris-extension", requestId, type: "PONG" }, "*");
    return;
  }

  // NOTE: this used to filter `type` against a hardcoded list of three
  // message names. That list drifted out of sync as soon as new tools were
  // added elsewhere (BROWSER_FORM_FILL, BROWSER_SCREENSHOT, BROWSER_SCROLL
  // and every ALLOWLIST_* and LOG_* message were silently dropped here,
  // timing out 20 seconds later on the page side with no visible error).
  // background.js's own onMessage listener already validates `type` and
  // ignores anything it does not recognize, so that is the single correct
  // place for the check. content.js just relays.
  chrome.runtime.sendMessage({ type, payload }, (response) => {
    if (chrome.runtime.lastError) {
      window.postMessage(
        {
          source: "kweris-extension",
          requestId,
          ok: false,
          error: chrome.runtime.lastError.message,
        },
        "*"
      );
      return;
    }
    window.postMessage(
      {
        source: "kweris-extension",
        requestId,
        ok: response?.ok ?? false,
        result: response?.result,
        error: response?.error,
      },
      "*"
    );
  });
});

// Let the page know the bridge is present (used for a "connected" indicator).
window.postMessage({ source: "kweris-extension", type: "BRIDGE_READY" }, "*");
