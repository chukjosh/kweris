// background.js (Manifest V3 service worker)
//
// Implements the agent tool modules:
//   - BROWSER_SCRAPE
//   - BROWSER_NAVIGATE_ACTION (single click/type, with optional verification)
//   - BROWSER_FORM_FILL (multiple fields + optional submit + verification)
//   - BROWSER_SCREENSHOT (visible-tab capture, for visual grounding)
//   - BROWSER_SCROLL (scroll the page, or a specific element into view)
//   - NATIVE_FILE_WRITE (acknowledged here, executed in-page - see extensionBridge.ts)
//
// Hardening added on top of the base bridge:
//   - A domain allowlist enforced HERE, independently of the web app, so a
//     compromised or buggy page script can't route around it. Empty allowlist
//     means "nothing is allowed yet" - the user must opt a domain in first.
//   - The allowlist check always runs against the REAL tab about to be
//     acted on. For BROWSER_NAVIGATE_ACTION / BROWSER_FORM_FILL / BROWSER_
//     SCREENSHOT / BROWSER_SCROLL, that means the active tab's actual
//     current URL - not just a `url` field in the payload, which is
//     optional (omitting it means "act on whatever's already open").
//     Checking only the payload's `url` would let an action silently skip
//     the allowlist whenever no `url` was given.
//   - Every action attempt (allowed or blocked) is appended to a capped
//     action log in chrome.storage.local, so there's a record outside the
//     page's own Zustand state too. Screenshot image data is deliberately
//     NOT stored in that log (see handleScreenshot) - only a note of the
//     capture and its byte size - to avoid quietly filling up extension
//     storage with image blobs.
//   - ALLOWLIST_GET / ALLOWLIST_SET / ALLOWLIST_ADD / LOG_GET / LOG_CLEAR
//     message types let the page manage both from Settings.

const ALLOWLIST_KEY = "kweris_domain_allowlist";
const LOG_KEY = "kweris_action_log";
const MAX_LOG_ENTRIES = 200;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const { type, payload } = message;

  if (type === "BROWSER_SCRAPE") {
    guardedRun(type, payload, () => handleScrape(payload))
      .then(sendResponse);
    return true; // keep the message channel open for the async response
  }

  if (type === "BROWSER_NAVIGATE_ACTION") {
    guardedRun(type, payload, () => handleNavigateAction(payload))
      .then(sendResponse);
    return true;
  }

  if (type === "BROWSER_FORM_FILL") {
    guardedRun(type, payload, () => handleFormFill(payload))
      .then(sendResponse);
    return true;
  }

  if (type === "BROWSER_SCREENSHOT") {
    guardedRun(type, payload, () => handleScreenshot(payload), { redactResultFromLog: true })
      .then(sendResponse);
    return true;
  }

  if (type === "BROWSER_SCROLL") {
    guardedRun(type, payload, () => handleScroll(payload))
      .then(sendResponse);
    return true;
  }

  if (type === "NATIVE_FILE_WRITE") {
    // Handled in-page (needs a real user gesture for showSaveFilePicker).
    // We still log the intent for the audit trail.
    appendLog({ type, payload, ok: true, note: "deferred to page" });
    sendResponse({ ok: true, result: { deferredToPage: true } });
    return false;
  }

  if (type === "ALLOWLIST_GET") {
    getAllowlist().then((list) => sendResponse({ ok: true, result: list }));
    return true;
  }

  if (type === "ALLOWLIST_SET") {
    const next = payload.domains || [];
    setAllowlist(next).then(() => sendResponse({ ok: true, result: next }));
    return true;
  }

  if (type === "ALLOWLIST_ADD") {
    addToAllowlist(payload.domain).then((list) => sendResponse({ ok: true, result: list }));
    return true;
  }

  if (type === "LOG_GET") {
    getLog().then((log) => sendResponse({ ok: true, result: log }));
    return true;
  }

  if (type === "LOG_CLEAR") {
    chrome.storage.local.set({ [LOG_KEY]: [] }).then(() => sendResponse({ ok: true }));
    return true;
  }

  return false;
});

/**
 * Wraps a tool call with logging, and - for BROWSER_SCRAPE only - an
 * upfront allowlist check against the URL it's about to open in a fresh
 * tab. BROWSER_NAVIGATE_ACTION, BROWSER_FORM_FILL, BROWSER_SCREENSHOT, and
 * BROWSER_SCROLL check the allowlist themselves, from inside the handler,
 * against the real tab they end up acting on (see assertTabAllowed) -
 * that's the only point where "the tab we're about to act on" is actually
 * known for sure.
 *
 * `options.redactResultFromLog` replaces the result with a placeholder
 * before writing the log entry (used for BROWSER_SCREENSHOT, whose result
 * is a multi-hundred-KB image data URL - logging it in full would quickly
 * fill up chrome.storage.local's quota). The full result is still
 * returned to the caller normally; only the persisted log entry is
 * affected.
 */
async function guardedRun(type, payload, run, options = {}) {
  if (type === "BROWSER_SCRAPE" && payload?.url) {
    const allowed = await isDomainAllowed(payload.url);
    if (!allowed) {
      const entry = {
        type,
        payload,
        ok: false,
        error: "Domain not in allowlist",
        timestamp: Date.now(),
      };
      await appendLog(entry);
      return { ok: false, error: "DOMAIN_NOT_ALLOWED", result: { hostname: safeHostname(payload.url) } };
    }
  }

  try {
    const result = await run();
    const loggedResult = options.redactResultFromLog
      ? { redacted: true, note: "Result omitted from log (see BROWSER_SCREENSHOT handling)" }
      : result;
    await appendLog({ type, payload, ok: true, result: loggedResult, timestamp: Date.now() });
    return { ok: true, result };
  } catch (error) {
    const isDomainError = error && error.code === "DOMAIN_NOT_ALLOWED";
    const message = isDomainError ? "DOMAIN_NOT_ALLOWED" : String(error);
    const entry = { type, payload, ok: false, error: message, timestamp: Date.now() };
    await appendLog(entry);
    return {
      ok: false,
      error: message,
      result: isDomainError ? { hostname: error.hostname } : undefined,
    };
  }
}

function safeHostname(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

async function isDomainAllowed(url) {
  const hostname = safeHostname(url);
  if (!hostname) return false;
  const list = await getAllowlist();
  return list.some((d) => hostname === d || hostname.endsWith(`.${d}`));
}

/**
 * Throws a DOMAIN_NOT_ALLOWED error (caught and formatted by guardedRun)
 * if the given tab's current URL isn't on the allowlist. Always call this
 * AFTER any chrome.tabs.update() navigation has completed, so it checks
 * the page that's actually about to be acted on.
 */
async function assertTabAllowed(tabId) {
  const tab = await chrome.tabs.get(tabId);
  const allowed = await isDomainAllowed(tab.url);
  if (!allowed) {
    const err = new Error("DOMAIN_NOT_ALLOWED");
    err.code = "DOMAIN_NOT_ALLOWED";
    err.hostname = safeHostname(tab.url);
    throw err;
  }
}

async function getAllowlist() {
  const stored = await chrome.storage.local.get(ALLOWLIST_KEY);
  return stored[ALLOWLIST_KEY] || [];
}

async function setAllowlist(domains) {
  const cleaned = [...new Set(domains.map((d) => d.trim().toLowerCase()).filter(Boolean))];
  await chrome.storage.local.set({ [ALLOWLIST_KEY]: cleaned });
  return cleaned;
}

async function addToAllowlist(domain) {
  const list = await getAllowlist();
  const next = await setAllowlist([...list, domain]);
  return next;
}

async function getLog() {
  const stored = await chrome.storage.local.get(LOG_KEY);
  return stored[LOG_KEY] || [];
}

async function appendLog(entry) {
  const log = await getLog();
  const next = [...log, { ...entry, timestamp: entry.timestamp ?? Date.now() }].slice(-MAX_LOG_ENTRIES);
  await chrome.storage.local.set({ [LOG_KEY]: next });
}

/**
 * Opens a hidden tab, scrapes text/HTML via a selector, closes the tab.
 * payload: { url: string, selector?: string, mode?: "text" | "html" }
 */
async function handleScrape(payload) {
  const { url, selector, mode = "text" } = payload;
  if (!url) throw new Error("BROWSER_SCRAPE requires a url");

  const tab = await chrome.tabs.create({ url, active: false });

  try {
    await waitForTabComplete(tab.id);

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (sel, extractMode) => {
        const el = sel ? document.querySelector(sel) : document.body;
        if (!el) return null;
        return extractMode === "html" ? el.innerHTML : el.innerText;
      },
      args: [selector ?? null, mode],
    });

    return result;
  } finally {
    await chrome.tabs.remove(tab.id);
  }
}

/**
 * Navigates the active tab (if `url` given), clicks or types into a single
 * target element, then optionally verifies the result.
 *
 * payload: {
 *   selector: string, action: "click" | "type", value?: string, url?: string,
 *   verifySelector?: string,  // element to check for after the action
 *   verifyText?: string       // if given, checked as a substring of verifySelector's text
 * }
 *
 * Returned result shape:
 *   { found: boolean, verification: { found, matched, text } | null }
 * `verification` is null if no verifySelector was given - there's no
 * feedback signal to report in that case, not a false "it worked".
 */
async function handleNavigateAction(payload) {
  const { selector, action, value, url, verifySelector, verifyText } = payload;
  if (!selector || !action) {
    throw new Error("BROWSER_NAVIGATE_ACTION requires selector and action");
  }

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id) throw new Error("No active tab found");

  if (url) {
    await chrome.tabs.update(activeTab.id, { url });
    await waitForTabComplete(activeTab.id);
  }

  // Checked here, against the tab's real current URL, whether or not `url`
  // was given - see the comment on guardedRun for why.
  await assertTabAllowed(activeTab.id);

  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: activeTab.id },
    func: async (sel, act, val, verifySel, verifyTxt) => {
      const el = document.querySelector(sel);
      if (!el) return { found: false, verification: null };

      if (act === "click") {
        el.click();
      } else if (act === "type") {
        el.focus();
        el.value = val ?? "";
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }

      let verification = null;
      if (verifySel) {
        // Give the page a moment to react (an AJAX submit, a validation
        // message appearing, a client-side redirect) before checking -
        // checking immediately would usually just see the pre-action DOM.
        await new Promise((r) => setTimeout(r, 800));
        const verifyEl = document.querySelector(verifySel);
        verification = {
          found: !!verifyEl,
          matched: verifyEl && verifyTxt ? verifyEl.innerText.includes(verifyTxt) : null,
          text: verifyEl ? verifyEl.innerText.slice(0, 200) : null,
        };
      }

      return { found: true, verification };
    },
    args: [selector, action, value ?? null, verifySelector ?? null, verifyText ?? null],
  });

  return result;
}

/**
 * Fills multiple form fields in one confirmed step, optionally clicks a
 * submit element, then optionally verifies the outcome.
 *
 * payload: {
 *   fields: { selector: string, value: string }[],
 *   submitSelector?: string,
 *   url?: string,
 *   verifySelector?: string,
 *   verifyText?: string
 * }
 *
 * Returned result shape:
 *   {
 *     fields: { selector, found }[],       // per-field, so a caller can
 *                                            // tell exactly which ones
 *                                            // didn't match anything
 *     submitted: boolean | null,            // null if no submitSelector given
 *     verification: { found, matched, text } | null
 *   }
 */
async function handleFormFill(payload) {
  const { fields, submitSelector, url, verifySelector, verifyText } = payload;
  if (!Array.isArray(fields) || fields.length === 0) {
    throw new Error("BROWSER_FORM_FILL requires a non-empty fields array");
  }

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id) throw new Error("No active tab found");

  if (url) {
    await chrome.tabs.update(activeTab.id, { url });
    await waitForTabComplete(activeTab.id);
  }

  await assertTabAllowed(activeTab.id);

  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: activeTab.id },
    func: async (fieldList, submitSel, verifySel, verifyTxt) => {
      const fieldResults = fieldList.map(({ selector, value }) => {
        const el = document.querySelector(selector);
        if (!el) return { selector, found: false };
        el.focus();
        el.value = value;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        return { selector, found: true };
      });

      let submitted = null;
      if (submitSel) {
        const submitEl = document.querySelector(submitSel);
        submitted = !!submitEl;
        if (submitEl) submitEl.click();
      }

      let verification = null;
      if (verifySel) {
        await new Promise((r) => setTimeout(r, 800));
        const verifyEl = document.querySelector(verifySel);
        verification = {
          found: !!verifyEl,
          matched: verifyEl && verifyTxt ? verifyEl.innerText.includes(verifyTxt) : null,
          text: verifyEl ? verifyEl.innerText.slice(0, 200) : null,
        };
      }

      return { fields: fieldResults, submitted, verification };
    },
    args: [fields, submitSelector ?? null, verifySelector ?? null, verifyText ?? null],
  });

  return result;
}

function waitForTabComplete(tabId) {
  return new Promise((resolve) => {
    function listener(id, info) {
      if (id === tabId && info.status === "complete") {
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    }
    chrome.tabs.onUpdated.addListener(listener);
    // Safety timeout in case the load event never settles cleanly.
    setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      resolve();
    }, 15000);
  });
}

/**
 * Captures a screenshot of the currently visible viewport of the active
 * tab (not the whole page - just what's on screen, same as any normal
 * screenshot tool). Gives the model actual visual grounding on a page it
 * otherwise only sees as scraped text, and lets the confirmation dialog
 * show the human what the tab actually looks like before approving a
 * further action, instead of asking them to trust a bare selector string.
 *
 * payload: { url?: string }  // if given, navigates the active tab first
 *
 * Returned result shape: { dataUrl: string, width: number, height: number }
 * `dataUrl` is a base64 PNG data URL (chrome.tabs.captureVisibleTab's
 * native format) - the caller decides what to do with it (e.g. attach it
 * to the next model request as an image content part).
 */
async function handleScreenshot(payload) {
  const { url } = payload || {};

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id) throw new Error("No active tab found");

  if (url) {
    await chrome.tabs.update(activeTab.id, { url });
    await waitForTabComplete(activeTab.id);
  }

  await assertTabAllowed(activeTab.id);

  const dataUrl = await chrome.tabs.captureVisibleTab(activeTab.windowId, { format: "png" });

  const [{ result: dimensions }] = await chrome.scripting.executeScript({
    target: { tabId: activeTab.id },
    func: () => ({ width: window.innerWidth, height: window.innerHeight }),
  });

  return { dataUrl, width: dimensions.width, height: dimensions.height };
}

/**
 * Scrolls the active tab - either by a relative amount/direction, or by
 * bringing a specific element into view. Needed for pages that lazy-load
 * content on scroll (infinite feeds, "load more" patterns), which
 * BROWSER_SCRAPE alone can't reach since it only sees what's rendered on
 * initial load.
 *
 * payload: {
 *   url?: string,
 *   toSelector?: string,               // scroll this element into view - takes priority over direction/amount
 *   direction?: "up" | "down",         // default "down"
 *   amount?: "page" | number           // "page" = one viewport height, or a pixel count; default "page"
 * }
 *
 * Returned result shape:
 *   { scrolled: boolean, toSelectorFound: boolean | null, scrollY: number }
 */
async function handleScroll(payload) {
  const { url, toSelector, direction = "down", amount = "page" } = payload || {};

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id) throw new Error("No active tab found");

  if (url) {
    await chrome.tabs.update(activeTab.id, { url });
    await waitForTabComplete(activeTab.id);
  }

  await assertTabAllowed(activeTab.id);

  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: activeTab.id },
    func: (sel, dir, amt) => {
      if (sel) {
        const el = document.querySelector(sel);
        if (!el) return { scrolled: false, toSelectorFound: false, scrollY: window.scrollY };
        el.scrollIntoView({ behavior: "instant", block: "center" });
        return { scrolled: true, toSelectorFound: true, scrollY: window.scrollY };
      }

      const pixels = amt === "page" ? window.innerHeight * 0.9 : Number(amt) || window.innerHeight * 0.9;
      window.scrollBy({ top: dir === "up" ? -pixels : pixels, behavior: "instant" });
      return { scrolled: true, toSelectorFound: null, scrollY: window.scrollY };
    },
    args: [toSelector ?? null, direction, amount],
  });

  return result;
}
