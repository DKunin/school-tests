(() => {
  const optOutKey = "school-stats-optout";
  const visitorKey = "school-stats-visitor";
  const day = 86_400_000;
  const openedAt = Date.now();
  const idPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
  if (navigator.globalPrivacyControl || ["1", "yes"].includes(navigator.doNotTrack)) return;

  let visitor;
  try {
    if (localStorage.getItem(optOutKey)) return;
    const stored = JSON.parse(localStorage.getItem(visitorKey) || "null");
    if (idPattern.test(stored?.id) && stored.expires > openedAt) {
      visitor = stored.id;
    } else {
      visitor = crypto.randomUUID();
      localStorage.setItem(visitorKey, JSON.stringify({ id: visitor, expires: openedAt + 30 * day }));
    }
  } catch {
    return;
  }

  const view = crypto.randomUUID();
  const page = location.pathname.replace(/\/index\.html$/, "/").replace(/\/?$/, "/");
  const tablet = /iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const mobile = navigator.userAgentData?.mobile || /Mobi|iPhone|iPod/i.test(navigator.userAgent);
  const device = tablet ? "tablet" : mobile ? "phone" : "desktop";
  let visibleSince = null;
  let elapsed = 0;
  let interval;

  function report() {
    try {
      if (localStorage.getItem(optOutKey) || Date.now() - openedAt >= day) {
        stop(false);
        return;
      }
    } catch {
      stop(false);
      return;
    }
    const currentTime = visibleSince === null ? 0 : performance.now() - visibleSince;
    const body = JSON.stringify({ visitor, view, page, device, ms: Math.min(day, Math.round(elapsed + currentTime)) });
    fetch("/api/stats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
      credentials: "omit",
      referrerPolicy: "no-referrer"
    }).catch(() => {
      // The next sample carries the cumulative total. A failed sample must not interrupt a lesson.
    });
  }

  function start() {
    if (document.visibilityState !== "visible" || visibleSince !== null) return;
    visibleSince = performance.now();
    interval = setInterval(report, 15_000);
    report();
  }

  function stop(sendFinal = true) {
    if (visibleSince === null) return;
    elapsed += performance.now() - visibleSince;
    visibleSince = null;
    clearInterval(interval);
    if (sendFinal) report();
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") start();
    else stop();
  });
  window.addEventListener("pagehide", () => stop());
  window.addEventListener("pageshow", start);
  start();
})();
