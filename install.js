/* Helps someone put a web app on the home screen. Nothing here is about Lamplight, so any app can use this file:
   load it in <head> (Chrome can make its offer early), then ask Install.state() and listen with Install.onChange.
     installed  running from its icon, or just installed
     ready      Chrome has offered: Install.now() opens its Install box (must be called from a tap)
     elsewhere  Android, but not in Chrome itself: Install.chromeLink(address) reopens it there
     waiting    Chrome makes no offer until the page has been open 30 seconds with one tap: Install.wait() is what's left
     menu       no offer came: use Chrome's own menu */
window.Install = (() => {
  const ua = navigator.userAgent, opened = Date.now(), WAIT = 35000;
  // Asked once, now: going full screen later would look the same as running from an icon.
  let done = matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || navigator.standalone === true;
  let offer = null, tapped = false; const fns = [], tell = () => fns.forEach(f => f());
  // Big Android tablets call themselves a Linux computer ("desktop site"), but still have a touch screen.
  const android = /Android/.test(ua) || (/Linux x86_64|Linux aarch64/.test(ua) && navigator.maxTouchPoints > 0);
  const notChrome = !/Chrome\//.test(ua) || /; wv\)|SamsungBrowser|EdgA?\/|OPR\/|Firefox/.test(ua) || /^android-app:\/\/(?!com\.android\.chrome)/.test(document.referrer);
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); offer = e; tell(); });
  addEventListener("appinstalled", () => { offer = null; done = true; tell(); });
  addEventListener("pointerdown", () => { tapped = true; }, { passive: true, capture: true });
  const wait = () => tapped ? Math.max(0, Math.ceil((WAIT - (Date.now() - opened)) / 1000)) : Math.ceil(WAIT / 1000);
  return {
    android, wait, onChange: f => fns.push(f),
    state: () => done ? "installed" : offer ? "ready" : android && notChrome ? "elsewhere" : wait() ? "waiting" : "menu",
    async now(){ if (!offer) return false; const o = offer; offer = null; await o.prompt(); const c = await o.userChoice; tell(); return c.outcome === "accepted"; },
    chromeLink: url => `intent://${url.replace(/^https?:\/\//, "")}#Intent;scheme=https;package=com.android.chrome;end`
  };
})();
