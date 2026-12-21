/*
 * FetchQuest: hold the next page in memory when the pointer rests on a link, then swap it in on click.
 * Only GET requests are sent, and only for links that pass isPrefetchable() below.
 */
(function (root) {
    'use strict';

    // A request with any of these actions changes data or shows a confirmation for something that does.
    var DENY_ACTIONS = /^(remove|close|open|disable|enable|duplicate|logout|delete|confirm|move|copy|clone|reset|revoke|regenerate|purge|flush|restore|archive|download|export|import|sync|toggle|status)/i;

    // Controllers whose show-style pages only read. Anything else is skipped.
    var ALLOW_CONTROLLERS = [
        'BoardViewController', 'TaskListController', 'TaskViewController', 'ProjectViewController',
        'ProjectOverviewController', 'DashboardController', 'ProjectListController', 'ActivityController',
        'SearchController', 'CalendarController', 'AnalyticController', 'UserViewController', 'ListingController',
        'ProjectCreationController'
    ];
    var ALLOW_ACTIONS = /^(show|index|project|overview|tasks|users|search|list|projects|timetable|calendar|activity|sharing|integrations|notifications|external|time|share|readonly)$/i;

    // Pretty URLs (with URL rewriting on). Each one is a read-only page.
    var ALLOW_PATHS = [
        /^\/?$/, /^\/dashboard(\/\d+)?(\/(projects|tasks|subtasks|activity))?\/?$/, /^\/projects\/?$/,
        /^\/(board|b|list)\/\d+(\/search\/[^\/]*)?\/?$/, /^\/(task|t)\/\d+\/?$/,
        /^\/(project|p)\/\d+(\/(overview|activity)(\/[^\/]*)?)?\/?$/, /^\/calendar\/project\/\d+\/?$/,
        /^\/activity\/project\/\d+\/?$/, /^\/search\/?$/, /^\/user\/(show\/)?\d+\/?$/
    ];

    var DENY_QUERY_KEYS = /^(csrf_token|token|force|confirm|redirect)$/i;

    function isPrefetchable(href, base, attrs) {
        attrs = attrs || {};
        if (!href) return false;
        var url;
        try { url = new URL(href, base); } catch (e) { return false; }
        var here = new URL(base);

        if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
        if (url.origin !== here.origin) return false;
        if (url.hash && url.pathname === here.pathname && url.search === here.search) return false; // same-page anchor
        if (url.pathname === here.pathname && url.search === here.search) return false; // current page

        if (attrs.noPrefetch) return false;
        if (attrs.target && attrs.target !== '_self') return false;
        if (attrs.download !== undefined && attrs.download !== null && attrs.download !== false) return false;
        if (attrs.method && String(attrs.method).toLowerCase() !== 'get') return false;
        if (/\bnofollow\b/i.test(attrs.rel || '')) return false;
        if (/(^|\s)js-/.test(attrs.className || '')) return false; // js-modal-*, js-submit-form, js-dropdown, and so on
        if (attrs.hasDataHref) return false;

        // Deny list first.
        var keys = Array.from(url.searchParams.keys());
        for (var i = 0; i < keys.length; i++) {
            if (DENY_QUERY_KEYS.test(keys[i])) return false;
        }
        if (/csrf_token/i.test(url.search)) return false;
        var action = url.searchParams.get('action');
        if (action !== null && DENY_ACTIONS.test(action)) return false;
        if (/\/(remove|close|open|disable|enable|duplicate|logout|delete|confirm)(\/|$)/i.test(url.pathname)) return false;

        // Then the allow list.
        var controller = url.searchParams.get('controller');
        if (controller !== null) {
            if (ALLOW_CONTROLLERS.indexOf(controller) === -1) return false;
            return action === null || ALLOW_ACTIONS.test(action);
        }
        if (url.search !== '' && url.pathname.replace(/\/+$/, '').split('/').length > 2) return false;
        for (var j = 0; j < ALLOW_PATHS.length; j++) {
            if (ALLOW_PATHS[j].test(url.pathname)) return true;
        }
        return false;
    }

    function connectionAllows(nav) {
        var c = nav && nav.connection;
        if (!c) return true;
        if (c.saveData) return false;
        return !/^(slow-)?2g$/.test(c.effectiveType || '');
    }

    var api = { isPrefetchable: isPrefetchable, connectionAllows: connectionAllows,
        limits: { hoverMs: 65, inFlight: 2, held: 5, lifetimeMs: 30000 } };

    // window.FetchQuestLimits is set by flag.js from the admin-configured held/lifetimeMs settings (see README's
    // Settings section). Only those two fields are adjustable; hoverMs and inFlight stay fixed.
    if (root && root.FetchQuestLimits) {
        if (root.FetchQuestLimits.held > 0) api.limits.held = root.FetchQuestLimits.held;
        if (root.FetchQuestLimits.lifetimeMs > 0) api.limits.lifetimeMs = root.FetchQuestLimits.lifetimeMs;
    }

    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (!root || !root.document) return;

    root.FetchQuest = api;
    if (!connectionAllows(root.navigator)) return;

    // Admin-only debug badge. window.FetchQuestAdmin is set by a head-only inline script the plugin renders for
    // admins; it survives a swap (the head isn't replaced) even though the badge div itself, being appended here
    // rather than server-rendered, is lost with the rest of body and has to be rebuilt after each swap.
    var counts = { hits: 0, misses: 0 };
    api.counts = counts;
    function ensureBadge() {
        if (!root.FetchQuestAdmin || !document.body) return;
        var el = document.getElementById('fetchquest-badge');
        if (!el) {
            el = document.createElement('div');
            el.id = 'fetchquest-badge';
            el.title = 'FetchQuest prefetch hits / misses';
            el.setAttribute('style', 'position:fixed;bottom:4px;right:4px;z-index:9999;font:11px monospace;' +
                'color:#888;background:rgba(0,0,0,.05);padding:2px 6px;border-radius:3px;pointer-events:none;opacity:.6;');
            document.body.appendChild(el);
        }
        el.textContent = 'FQ ' + counts.hits + '/' + counts.misses;
    }
    function bump(kind) {
        counts[kind] += 1;
        ensureBadge();
    }
    if (root.document.body) ensureBadge();
    else document.addEventListener('DOMContentLoaded', ensureBadge);

    var held = new Map();      // url -> {html, at}
    api.held = held;
    var inFlight = new Set();
    var timer = null;
    var pendingSwap = null;
    var renderedUrl = root.location.href;
    // A LoveTheme skin builds the page in JS from a boot block. It can take a swap only when the LoveTheme runtime
    // loaded after this script and offers teardown() and restart() (LoveTheme.swappable). Older runtimes navigate in full.
    var skinned = function () { return !!root.LoveTheme && !root.LoveTheme.swappable; };

    function prune() {
        var now = Date.now();
        held.forEach(function (v, k) { if (now - v.at > api.limits.lifetimeMs) held.delete(k); });
        while (held.size > api.limits.held) held.delete(held.keys().next().value);
    }

    function attrsOf(a) {
        return {
            target: a.getAttribute('target'), download: a.getAttribute('download'), rel: a.getAttribute('rel'),
            className: a.getAttribute('class'), hasDataHref: a.hasAttribute('data-href') || a.hasAttribute('data-url'),
            noPrefetch: a.hasAttribute('data-no-prefetch')
        };
    }

    function linkOf(event) {
        var a = event.target && event.target.closest ? event.target.closest('a[href]') : null;
        if (!a) return null;
        return isPrefetchable(a.href, root.location.href, attrsOf(a)) ? a : null;
    }

    function fetchPage(url) {
        prune();
        if (held.has(url) || inFlight.has(url) || inFlight.size >= api.limits.inFlight) return;
        inFlight.add(url);
        root.fetch(url, { credentials: 'same-origin', headers: { 'X-Prefetch': '1' }, redirect: 'manual' })
            .then(function (res) {
                var type = res.headers.get('content-type') || '';
                if (res.type === 'opaqueredirect' || !res.ok || type.indexOf('text/html') === -1) return null;
                return res.text();
            })
            .then(function (html) { if (html) { held.set(url, { html: html, at: Date.now() }); prune(); } })
            .catch(function () {})
            .then(function () { inFlight.delete(url); });
    }

    function schedule(event) {
        if (skinned()) return; // runtime without swap support; see README
        var a = linkOf(event);
        clearTimeout(timer);
        if (!a) return;
        timer = setTimeout(function () { fetchPage(a.href); }, api.limits.hoverMs);
    }

    function cancel() { clearTimeout(timer); }

    var bare = function (u) { return (u || '').replace(/\?.*$/, ''); };

    // Scripts must match: a page with a script the current page lacks needs a full load to run it.
    function sameScripts(next) {
        var pick = function (doc) {
            return Array.from(doc.querySelectorAll('head script[src], body script[src]')).map(function (n) { return bare(n.src); }).join('|');
        };
        return pick(document) === pick(next);
    }

    // Stylesheets may differ. A LoveTheme page loads some sheets only where they apply (dashboard dark, plugin pages).
    // A sheet is a head link[rel=stylesheet] or a head style that holds an @import (the layered form).
    function sheetKey(n) {
        if (n.tagName === 'LINK') return bare(n.href);
        var m = /@import\s+url\(\s*["']?([^"')]+)/.exec(n.textContent || '');
        return m ? bare(m[1]) : '';
    }

    function sheetsOf(doc) {
        return Array.from(doc.querySelectorAll('head link[rel=stylesheet], head style')).filter(function (n) { return sheetKey(n); });
    }

    // Load new sheets without applying them. Keep the current page's styles until the swap commits.
    function stageSheets(next) {
        var have = {}, want = {}, waits = [], added = [], timeout;
        sheetsOf(document).forEach(function (n) { have[sheetKey(n)] = n; });
        sheetsOf(next).forEach(function (n) {
            var key = sheetKey(n);
            want[key] = true;
            if (have[key]) return;
            var copy = document.importNode(n, true);
            var media = copy.getAttribute('media');
            added.push({ node: copy, media: media });
            copy.setAttribute('media', 'not all');
            if (copy.tagName === 'LINK') waits.push(new Promise(function (done) {
                copy.addEventListener('load', done, { once: true });
                copy.addEventListener('error', done, { once: true });
            }));
            document.head.appendChild(copy);
        });
        return {
            ready: waits.length ? Promise.race([Promise.all(waits), new Promise(function (done) {
                timeout = setTimeout(done, 1500);
            })]) : Promise.resolve(),
            commit: function () {
                clearTimeout(timeout);
                Object.keys(have).forEach(function (key) { if (!want[key]) have[key].remove(); });
                added.forEach(function (sheet) {
                    if (sheet.media === null) sheet.node.removeAttribute('media');
                    else sheet.node.setAttribute('media', sheet.media);
                });
            },
            cancel: function () {
                clearTimeout(timeout);
                added.forEach(function (sheet) { sheet.node.remove(); });
            }
        };
    }

    function cancelSwap() {
        if (!pendingSwap) return;
        pendingSwap.cancel();
        pendingSwap = null;
    }

    function swap(entry, url) {
        var next = new DOMParser().parseFromString(entry.html, 'text/html');
        // Each refusal is recorded in FetchQuest.lastSwap so a test can see why a click fell back to a full load.
        if (!next.body) { api.lastSwap = 'no body'; return false; }
        if (!sameScripts(next)) { api.lastSwap = 'assets differ'; return false; }
        // Inline scripts in the new body would not run after a swap. Navigate normally instead.
        // Data blocks such as type="text/template" never run, so only runnable inline scripts count.
        if (next.body.querySelector('script:not([src]):not([type]), script:not([src])[type="text/javascript"], script:not([src])[type="module"]')) { api.lastSwap = 'inline script'; return false; }
        var swappable = !!(root.LoveTheme && root.LoveTheme.swappable);
        if (next.querySelector('#lovetheme-boot') && !swappable) { api.lastSwap = 'skin boot block'; return false; }
        // A skin's own listeners, timers, and poll stop before its markup goes, and the new page mounts afterward.
        var from = root.location.href;
        var sheets = stageSheets(next);
        pendingSwap = sheets;
        sheets.ready.then(function () {
            if (pendingSwap !== sheets) return;
            if (root.location.href !== from) { cancelSwap(); return; }
            root.history.pushState({ fetchquest: true }, '', url);
            if (swappable) root.LoveTheme.teardown();
            sheets.commit();
            document.title = next.title;
            document.body.className = next.body.className;
            document.body.replaceChildren.apply(document.body, Array.from(next.body.childNodes).map(function (n) { return document.importNode(n, true); }));
            renderedUrl = root.location.href;
            root.scrollTo(0, 0);
            ensureBadge();
            if (swappable) root.LoveTheme.restart();
            else if (root.KB && typeof root.KB.render === 'function') root.KB.render();
            pendingSwap = null;
            api.lastSwap = 'swapped';
        }).catch(function () {
            if (pendingSwap !== sheets) return;
            cancelSwap();
            api.lastSwap = 'swap failed';
            if (root.location.href === from) root.location.assign(url);
            else root.location.reload();
        });
        return true;
    }

    // pointerenter does not bubble, so listen for pointerover (capture) and ignore touch, which has its own path.
    document.addEventListener('pointerover', function (e) { if (e.pointerType !== 'touch') schedule(e); }, true);
    document.addEventListener('pointerout', cancel, true);
    document.addEventListener('touchstart', function (e) { schedule(e); }, { passive: true, capture: true });

    document.addEventListener('click', function (e) {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        var clicked = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!clicked || (clicked.target && clicked.target !== '_self') || clicked.hasAttribute('download')) return;
        cancelSwap();
        if (skinned()) return;
        var a = linkOf(e);
        if (!a) return;
        prune();
        var entry = held.get(a.href);
        if (!entry) { bump('misses'); return; }
        held.delete(a.href);
        if (swap(entry, a.href)) { bump('hits'); e.preventDefault(); }
        else bump('misses');
    }, true);

    document.addEventListener('submit', cancelSwap, true);
    if (root.navigation) {
        root.navigation.addEventListener('navigate', function (e) {
            if (!e.destination.sameDocument) cancelSwap();
        });
    }
    root.addEventListener('pagehide', cancelSwap);
    root.addEventListener('popstate', function () {
        cancelSwap();
        // A skin that draws an in-page window (a card over a table) marks its history entries with ltInplace and handles them itself.
        if (root.history.state && root.history.state.ltInplace) return;
        if (root.location.href.split('#')[0] !== renderedUrl.split('#')[0]) root.location.reload();
    });
})(typeof window !== 'undefined' ? window : this);
