// Proves prefetching changes no data. Run on a dev Kanboard as one user:
//   node Test/no-write.mjs <base-url> <user> <password> <path-to-db.sqlite>
// It signs in, collects the links on the dashboard, board, list, task, and project pages, sends a GET (with X-Prefetch: 1)
// for every link the filter allows, and compares a dump of the database before and after. The sessions table is left out
// (a request refreshes it) and so is the sign-in itself (the "before" snapshot is taken after it).
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const fq = require('../Assets/fetchquest.js');

const [base, user, pass, db] = process.argv.slice(2);
if (!db) { console.error('usage: node Test/no-write.mjs <base-url> <user> <password> <db>'); process.exit(2); }

let cookie = '';
const jar = (res) => {
    for (const c of res.headers.getSetCookie?.() || []) {
        const [kv] = c.split(';');
        const name = kv.split('=')[0];
        cookie = cookie.split('; ').filter((x) => x && !x.startsWith(name + '=')).concat(kv).join('; ');
    }
};
const get = async (path, extra = {}) => {
    const res = await fetch(new URL(path, base), { headers: { cookie, ...extra }, redirect: 'manual' });
    jar(res);
    return res;
};

const snapshot = () => {
    // Dump a copy: the dev database uses a rollback journal, so the file on disk is complete between requests.
    const copy = join(tmpdir(), `fetchquest-snapshot-${process.pid}.sqlite`);
    copyFileSync(db, copy);
    const dump = execFileSync('sqlite3', [copy, '.dump'], { maxBuffer: 256 * 1024 * 1024 }).toString()
        .split('\n').filter((l) => !/^INSERT INTO "?sessions"?/.test(l))
        // Mailmagik re-saves two of its settings with a new timestamp on every request (page loads too), so the
        // timestamp is masked. A changed value still shows.
        .map((l) => l.replace(/^(INSERT INTO settings VALUES\('mailmagik_[^']*','[^']*',\d+,)\d+\);$/, '$1<timestamp>);'))
        .join('\n');
    const tables = {};
    for (const l of dump.split('\n')) {
        const m = /^INSERT INTO "?(\w+)"?/.exec(l);
        if (m) tables[m[1]] = (tables[m[1]] || 0) + 1;
    }
    return { hash: createHash('sha256').update(dump).digest('hex'), tables, dump };
};

const linksOf = (html, here) => {
    const out = [];
    for (const m of html.matchAll(/<a\b([^>]*)>/gi)) {
        const tag = m[1];
        const attr = (n) => { const r = new RegExp('\\s' + n + '\\s*=\\s*("([^"]*)"|\'([^\']*)\')', 'i').exec(' ' + tag); return r ? (r[2] ?? r[3]) : null; };
        const href = attr('href');
        if (href === null) continue;
        out.push({ href: href.replace(/&amp;/g, '&'), attrs: { target: attr('target'), rel: attr('rel'), className: attr('class'),
            download: /\sdownload(\s|=|$)/i.test(' ' + tag) ? '' : null, hasDataHref: /\sdata-(href|url)=/i.test(tag) } });
    }
    return out;
};

// Sign in.
let res = await get('/login');
const form = await res.text();
const csrf = /name="csrf_token"\s+value="([^"]+)"/.exec(form)?.[1];
const body = new URLSearchParams({ csrf_token: csrf, username: user, password: pass });
res = await fetch(new URL('/login/check', base), { method: 'POST', headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' }, body, redirect: 'manual' });
jar(res);
if (res.status !== 302) { console.error('login failed', res.status); process.exit(2); }

// Collect pages to crawl.
const pages = new Set(['/dashboard', '/projects']);
const seed = async (p) => (await (await get(p)).text());
const home = await seed('/dashboard') + await seed('/projects');
const projects = [...new Set([...home.matchAll(/\/(?:board|list|project)\/(\d+)/g)].map((m) => m[1]))].slice(0, 6);
for (const p of projects) { pages.add(`/board/${p}`); pages.add(`/list/${p}`); pages.add(`/project/${p}/overview`); }
const tasks = new Set();
for (const p of projects.slice(0, 3)) for (const m of (await seed(`/board/${p}`)).matchAll(/\/task\/(\d+)/g)) tasks.add(m[1]);
for (const t of [...tasks].slice(0, 4)) pages.add(`/task/${t}`);

const allowed = new Set();
const blocked = new Map();
let seen = 0;
for (const page of pages) {
    const r = await get(page);
    if (r.status !== 200) continue;
    const html = await r.text();
    const here = new URL(page, base).href;
    for (const { href, attrs } of linksOf(html, here)) {
        seen++;
        const abs = new URL(href, here).href;
        if (fq.isPrefetchable(abs, here, attrs)) allowed.add(abs);
        else if (new URL(abs).origin === new URL(base).origin) blocked.set(abs.replace(/csrf_token=[^&]+/, 'csrf_token=…'), true);
    }
}

const before = snapshot();
let sent = 0, failed = 0;
for (const url of [...allowed].slice(0, 500)) {
    const r = await get(url, { 'X-Prefetch': '1' });
    await r.arrayBuffer();
    sent++;
    if (r.status >= 500) failed++;
}
// A GET that signs the user out leaves no row in the dump (sessions are masked), so check the session too.
const stillIn = (await get('/dashboard')).status === 200;
if (!stillIn) failed++;
const after = snapshot();

const changed = Object.keys({ ...before.tables, ...after.tables }).filter((t) => before.tables[t] !== after.tables[t]);
const same = before.hash === after.hash;
const bad = [...blocked.keys()].filter((u) => /action=(remove|close|open|disable|enable|duplicate|logout)|\/(remove|close|open|disable|enable|duplicate|logout)(\/|\?|$)/.test(u));
console.log(`${user}: ${pages.size} pages, ${seen} links seen, ${allowed.size} allowed (${sent} sent, ${failed} server errors), ${blocked.size} same-origin links blocked (${bad.length} of them mutating actions)`);
console.log(`${user}: still signed in after the prefetches: ${stillIn ? 'yes' : 'NO'}`);
console.log(`${user}: tables with a changed row count: ${changed.length ? changed.join(', ') : 'none'}`);
console.log(`${user}: database dump ${same ? 'identical' : 'DIFFERENT'} (${Object.values(before.tables).reduce((a, b) => a + b, 0)} rows)`);
if (!same) {
    const a = before.dump.split('\n'), b = new Set(after.dump.split('\n'));
    const diff = a.filter((l) => !b.has(l)).slice(0, 5);
    console.log('first differing lines before:', diff.map((l) => l.slice(0, 200)));
}
process.exit(same && !failed ? 0 : 1);
