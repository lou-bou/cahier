/* Cahier home: Download everything. Puts every page and every PDF on this device, so the whole site
 * opens without a connection. Pages go in the service worker's current cache (it precaches them on
 * install; this fills any it missed), PDFs in "cahier-pinned", the same never-trimmed cache as the
 * ribbon toggles, so their ribbons show as kept. The list of PDFs is read again from the server, so
 * an old copy of this page still gets the newest uploads. Files already here are skipped unless their
 * size changed (a file replaced under the same name); copies of files the site no longer has go. */
(function () {
  "use strict";
  var box = document.getElementById("offline"), list = document.getElementById("offline-pdfs");
  if (!box || !list || !("caches" in window) || !("serviceWorker" in navigator)) return;
  var PINNED = "cahier-pinned", FILES = "cahier-files", WORKERS = 3, MAX_FAILS_IN_A_ROW = 5;
  var pdfs = JSON.parse(list.textContent);
  function setList(l) { pdfs = l; total = l.reduce(function (a, p) { return a + p[1]; }, 0); }
  var btn = document.getElementById("off-btn"), txt = document.getElementById("off-txt");
  var pg = document.getElementById("off-pg"), fill = document.getElementById("off-fill"), num = document.getElementById("off-n");
  var label = btn.lastChild, total = 0, running = false;
  setList(pdfs);
  box.hidden = false;

  function mb(b) { return (b / 1e6).toFixed(b < 1e7 ? 1 : 0) + " MB"; }
  function path(u) { return new URL(u, location.href).pathname; }
  function say(s) { txt.textContent = s; }

  function keptSet() {
    return caches.open(PINNED).then(function (c) { return c.keys(); }).then(function (keys) {
      var s = {};
      keys.forEach(function (k) { s[path(k.url)] = true; });
      return s;
    });
  }

  function status() {
    return keptSet().then(function (kept) {
      var have = pdfs.filter(function (p) { return kept[p[0]]; }).length;
      if (have === pdfs.length) {
        say("Everything is on this device: every lesson and sheet, and all " + pdfs.length + " PDFs (" + mb(total) + ").");
        label.textContent = "Check again";
      } else if (have) {
        say(have + " of " + pdfs.length + " PDFs are on this device. Download the rest (" + mb(total) + " in all) so everything opens without a connection.");
        label.textContent = "Download the rest";
      } else {
        say("Every lesson, sheet and PDF (" + pdfs.length + " PDFs, " + mb(total) + ") on this device, so it all opens without a connection.");
        label.textContent = "Download everything";
      }
    }).catch(function () {});
  }

  // The newest list, from the server's home page; this page may be an old copy.
  function freshList() {
    return fetch("/", { credentials: "same-origin", cache: "no-cache" }).then(function (r) {
      if (!r.ok || r.redirected) throw new Error("HTTP " + r.status);
      return r.text();
    }).then(function (html) {
      var el = new DOMParser().parseFromString(html, "text/html").getElementById("offline-pdfs");
      if (!el) return false;
      setList(JSON.parse(el.textContent));
      return true;
    }).catch(function () { return false; });
  }

  // A kept copy whose size differs from the server's file was replaced under the same name.
  function stale(cache, p) {
    return cache.match(p[0]).then(function (r) { return r ? r.blob() : null; })
      .then(function (b) { return !!b && b.size !== p[1]; }).catch(function () { return false; });
  }

  // The service worker knows this version's pages and the cache they belong in.
  function precacheList() {
    var ask = navigator.serviceWorker.ready.then(function (reg) {
      return new Promise(function (resolve) {
        var ch = new MessageChannel();
        ch.port1.onmessage = function (e) { resolve(e.data); };
        reg.active.postMessage({ type: "cahier-precache" }, [ch.port2]);
      });
    });
    return Promise.race([ask, new Promise(function (r) { setTimeout(function () { r(null); }, 4000); })]);
  }

  function get(url, fresh) {
    return fetch(url, { credentials: "same-origin", cache: fresh ? "no-cache" : "default" }).then(function (r) {
      // a redirect is the Cloudflare Access login: not the file
      if (!r.ok || r.redirected || r.type !== "basic") throw new Error("HTTP " + r.status);
      return r;
    });
  }

  function run() {
    if (running) return;
    if (!navigator.onLine) { say("You're offline. Connect, then try again."); return; }
    running = true;
    btn.disabled = true;
    say("Getting ready…");
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    var jobs = [], done = 0, bytes = 0, fails = 0, inRow = 0, stop = null, pinned, filesCache;
    var changed = [];
    Promise.all([precacheList(), freshList(), keptSet(), caches.open(PINNED), caches.open(FILES)]).then(function (r) {
      var info = r[0], current = r[1], kept = r[2];
      pinned = r[3]; filesCache = r[4];
      var listed = {};
      pdfs.forEach(function (p) { listed[p[0]] = true; });
      // copies of PDFs the site no longer has; only with the server's own list, never an old one
      return Promise.all(Object.keys(kept).filter(function (u) { return current && !listed[u]; })
        .map(function (u) { return pinned.delete(u); }))
        .then(function () {
          return Promise.all(pdfs.filter(function (p) { return kept[p[0]]; }).map(function (p) {
            return stale(pinned, p).then(function (s) { if (s) changed.push(p[0]); });
          }));
        }).then(function () { return info; });
    }).then(function (info) {
      var old = {};
      changed.forEach(function (u) { old[u] = true; });
      return keptSet().then(function (kept) {
      var need = pdfs.filter(function (p) { return !kept[p[0]] || old[p[0]]; });
      var needBytes = need.reduce(function (a, p) { return a + p[1]; }, 0);
      need.forEach(function (p) { jobs.push({ url: p[0], size: p[1], pdf: true, old: !!old[p[0]] }); });
      var pages = info && info.pages ? info.pages : [];
      return Promise.all(pages.map(function (u) {
        return caches.match(path(u)).then(function (hit) { if (!hit) jobs.unshift({ url: u, size: 0, cache: info.cache }); });
      })).then(function () {
        if (!navigator.storage || !navigator.storage.estimate) return;
        return navigator.storage.estimate().then(function (est) {
          if (est.quota && est.quota - est.usage < needBytes * 1.1) stop = "Not enough space on this device: it needs about " + mb(needBytes) + ".";
        });
      });
      });
    }).then(function () {
      if (stop || !jobs.length) return;
      pg.hidden = false;
      var queue = jobs.slice();
      function show() {
        fill.style.width = (100 * done / jobs.length) + "%";
        num.textContent = done + " / " + jobs.length;
        say("Saving… " + mb(bytes) + " so far. Keep this page open.");
      }
      show();
      function one(job) {
        var put;
        if (job.pdf) {
          // a PDF opened lately is already in the recent-files cache: copy it, no download (unless
          // it's being replaced, or that copy is the wrong size too)
          put = (job.old ? filesCache.delete(job.url).then(function () { return null; }) : filesCache.match(job.url)).then(function (hit) {
            if (!hit) return get(job.url, job.old);
            return hit.clone().blob().then(function (b) { return b.size === job.size ? hit : get(job.url); });
          }).then(function (r) { return pinned.put(job.url, r); });
        } else {
          put = Promise.all([caches.open(job.cache), get(job.url, true)]).then(function (r) { return r[0].put(path(job.url), r[1]); });
        }
        return put.then(function () { inRow = 0; bytes += job.size; }, function (err) {
          if (err && err.name === "QuotaExceededError") stop = "This device ran out of space.";
          fails++; inRow++;
          if (inRow >= MAX_FAILS_IN_A_ROW && !stop) stop = "Stopped: the server isn't answering, or the login expired. Reload the page and try again.";
        }).then(function () { done++; show(); });
      }
      function worker() {
        if (stop || !queue.length) return Promise.resolve();
        return one(queue.shift()).then(worker);
      }
      var w = [];
      for (var i = 0; i < WORKERS; i++) w.push(worker());
      return Promise.all(w);
    }).catch(function () {
      stop = stop || "Something went wrong. Try again.";
    }).then(function () {
      running = false;
      btn.disabled = false;
      pg.hidden = true;
      return status().then(function () {
        if (stop) say(stop);
        else if (fails) say(fails + " file" + (fails > 1 ? "s" : "") + " didn't download. Tap again to retry; the rest is saved.");
        else if (!jobs.length) say("Already done: everything is on this device (" + pdfs.length + " PDFs, " + mb(total) + ").");
      });
    });
  }

  btn.addEventListener("click", run);
  status();
  freshList().then(function () { if (!running) status(); });
})();
