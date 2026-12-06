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

    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (!root || !root.document) return;

    root.FetchQuest = api;
    if (!connectionAllows(root.navigator)) return;

    var held = new Map();      // url -> {html, at}
    api.held = held;
    var inFlight = new Set();
    var timer = null;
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
            className: a.getAttribute('class'), hasDataHref: a.hasAttribute('data-href') || a.hasAttribute('data-url')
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

    // Adds the sheets the new page has and this one lacks, drops the ones it does not use, and resolves once the
    // added ones load (or after 1.5 s, so a slow sheet never holds the click).
    function syncSheets(next) {
        var have = {}, want = {}, waits = [];
        sheetsOf(document).forEach(function (n) { have[sheetKey(n)] = n; });
        sheetsOf(next).forEach(function (n) {
            var key = sheetKey(n);
            want[key] = true;
            if (have[key]) return;
            var copy = document.importNode(n, true);
            if (copy.tagName === 'LINK') waits.push(new Promise(function (done) { copy.addEventListener('load', done); copy.addEventListener('error', done); }));
            document.head.appendChild(copy);
        });
        Object.keys(have).forEach(function (key) { if (!want[key]) have[key].remove(); });
        if (!waits.length) return Promise.resolve();
        return Promise.race([Promise.all(waits), new Promise(function (done) { setTimeout(done, 1500); })]);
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
        api.lastSwap = 'swapped';
        syncSheets(next).then(function () {
            if (swappable) root.LoveTheme.teardown();
            document.title = next.title;
            document.body.className = next.body.className;
            document.body.replaceChildren.apply(document.body, Array.from(next.body.childNodes).map(function (n) { return document.importNode(n, true); }));
            root.history.pushState({ fetchquest: true }, '', url);
            root.scrollTo(0, 0);
            if (swappable) root.LoveTheme.restart();
            else if (root.KB && typeof root.KB.render === 'function') root.KB.render();
        });
        return true;
    }

    // pointerenter does not bubble, so listen for pointerover (capture) and ignore touch, which has its own path.
    document.addEventListener('pointerover', function (e) { if (e.pointerType !== 'touch') schedule(e); }, true);
    document.addEventListener('pointerout', cancel, true);
    document.addEventListener('touchstart', function (e) { schedule(e); }, { passive: true, capture: true });

    document.addEventListener('click', function (e) {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (skinned()) return;
        var a = linkOf(e);
        if (!a) return;
        prune();
        var entry = held.get(a.href);
        if (!entry) return;
        held.delete(a.href);
        if (swap(entry, a.href)) e.preventDefault();
    }, true);

    root.addEventListener('popstate', function (e) {
        if (e.state && e.state.fetchquest) root.location.reload();
    });
})(typeof window !== 'undefined' ? window : this);
