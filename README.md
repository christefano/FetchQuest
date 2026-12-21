# FetchQuest

*FetchQuest* is a [Kanboard](https://kanboard.org) plugin that makes Kanboard pages load faster using prefetch. Hover over a link to invisibly fetch the page in the background, and click the link to swap it in without a full reload. It's one script that's loaded through the `template:layout:js` hook.


## Quick start

1. Copy the `FetchQuest` folder into Kanboard's `plugins/` directory.
2. Reload PHP-FPM if OPcache is on and the plugin doesn't show up since OPcache can serve the old copy for a few minutes.
3. Open any board and hover over a link. Clicking it swaps the page in without a full reload.

There's nothing to configure beyond the cache window below. [INSTALL.md](INSTALL.md) covers the requirements, removal, updating, and conflicts.

An admin sees a small "FQ hits/misses" badge in the bottom-right corner of every page. It counts clicks that used a held prefetched page against clicks that didn't, so you can tell at a glance whether prefetch is actually swapping pages on a given install. The count resets on a full page load and is never shown to anyone but an admin.


## Settings

*Settings -> FetchQuest* (admins only) has two fields: how many hovered pages the cache holds at once (1 to 20, default 5) and how many seconds a held page stays usable before it needs a fresh fetch (5 to 300, default 30). Prefetching itself can't be turned off here — it's always on. "Configurable" means the cache's size and duration are adjustable, not that prefetching has a switch; the README called this "nothing to configure" before this page existed, and that's what's changed.


## Speed tests

Click-to-paint from a board to a list page, median of 10 on a local test install (Kanboard 1.2.58):

| Theme | Without FetchQuest | With FetchQuest | Faster by |
|---|---|---|---|
| Kanboard core | 85 ms (68 to 120 ms) | 29 ms (21 to 38 ms) | 2.9 times faster |
| Gitano theme (from [LoveTheme](https://github.com/christefano/LoveTheme)) | 124 ms (113 to 156 ms) | 23 ms (17 to 27 ms) | 5.4 times faster |

"Without" is a click with no hover, a full page load, and the first contentful paint. "With" is a hover, a 400 ms wait, a click, and the second animation frame after the swap. All 10 "with" clicks swapped the page in without a reload.

The "with" time is mostly frame timing (two frames at 60 Hz is about 33 ms). The gain also depends on how slow a full load is on your server. A fast server with a warm OPcache gains less. Another test install paged in 106 ms without and 26 ms with.


## Under the hood

- Waits 65 ms of rest on a link (pointer) or a `touchstart` on mobile. It never prefetches on scroll, focus, or page load.
- Sends a GET with `credentials: same-origin` and an `X-Prefetch: 1` header. At most 2 requests run at once.
- Holds at most 5 pages in memory for 30 seconds. Kanboard sends `no-store`, so the browser cache can't hold them.
- On click, swaps the held page in and updates the history. Without a held page, the click navigates as usual.
- Does nothing when `saveData` is on or the connection is `2g` or `slow-2g`.


## What it doesn't fetch

The filter is a deny list followed by an allow list (`isPrefetchable` in `Assets/fetchquest.js`).

- Any URL with a `csrf_token`, `token`, `force`, `confirm`, or `redirect` parameter.
- Any action that starts with `remove`, `close`, `open`, `disable`, `enable`, `duplicate`, `logout`, `delete`, `confirm`, `move`, and similar.
- Links with `target`, `download`, `rel=nofollow`, a `js-*` class (modals, submit buttons, dropdowns), or `data-href`.
- Links marked `data-no-prefetch`. Add this attribute to a link that's expensive to load server-side and shouldn't be hovered-prefetched even though it matches the allow list. A link like this is never counted as a "miss" in the debug badge — it's skipped the same way any other non-prefetchable link is.
- Other origins, other ports, and non-GET forms.
- Any controller or path not on the allow list (boards, lists, task pages, dashboards, overviews, search, and user pages).


## LoveTheme support

*FetchQuest* swaps pages in every [LoveTheme](https://github.com/christefano/LoveTheme) theme (Cabana, Campsite, Gitano, Jericho, Lineup, Mondrian, Redshift, and Trellis) and on Classic.

A theme builds its page in JavaScript from a boot block (`#lovetheme-boot`). *FetchQuest* calls `LoveTheme.teardown()`, swaps the page, then calls `LoveTheme.restart()`, which mounts the theme again from the new boot block. If the LoveTheme runtime is older and lacks them, themed pages navigate in full.

A page swaps only when its scripts match the current page. Stylesheets may differ. *FetchQuest* adds the ones the new page needs (waiting up to 1.5 seconds) and drops the ones it doesn't use. A page with an extra script (Calendar, Gantt) or a runnable inline script loads in full.


## Tests

Run these from the plugin folder:

```bash
node Test/filter.test.mjs
node Test/no-write.mjs http://localhost:8080 your-user your-password /path/to/db.sqlite
```

The first checks 63 cases (57 URLs and 6 connection settings). The second signs in, collects every link on the dashboard, board, list, task, and project pages, sends a GET for each link the filter allows, and compares a dump of the database before and after. Run it against a test install and never against live data.

On a test install it sent 173, 62, and 119 requests as an admin, a manager, and a member. There were no server errors and no row changes, and the session stayed valid. Planting a filter that allows `logout` makes the second test fail, so the check can catch a mutating GET.

A swapped page doesn't use up flash messages early. A flash shows on the page that follows the redirect, and that page is the one that was fetched.


## Limitations

- Kanboard 1.2.55 or later only.
- Pages with an extra script or a runnable inline script load in full.
- Touch is difficult to test. In the iOS Simulator, a tap opened the next page with one request and none for stylesheets or scripts. This fits a swap.
- It needs JavaScript and a browser with `fetch` and `URL`.


## Other plugins

*FetchQuest* works with several other plugins by the same author:

- [BusyBee](https://github.com/christefano/BusyBee) adds one-click questions about your projects and tasks like "What is late?" and "Who's overloaded?" to the top of Kanboard's dashboard pages. [KanDo](https://github.com/christefano/KanDo) adds BusyBee's actions to its command modal.
- [CommentTater](https://github.com/christefano/CommentTater) lets you update a task's fields while posting a comment and allow comments with task changes but without any text. [HmmYeah](https://github.com/christefano/HmmYeah) converts its *Update task* form's task time and estimates, too.
- [DraftPunk](https://github.com/christefano/DraftPunk) is a Kanboard CMS that adds a home page and nested pages. Pages can be public or limited to logged-in users, groups, and projects, have their own URLs and revision histories, and can be locked from edits or archived (unpublished).
- [HmmYeah](https://github.com/christefano/HmmYeah) lets you enter task time and estimates as hours and minutes. By default, Kanboard uses decimal hours, and *HmmYeah* converts time entries entered as `1h 25m` or `1:25` into `1.42` on the fly.
- [KanDo](https://github.com/christefano/KanDo) adds a command modal to Kanboard. Press Cmd-K / Ctrl-K to open KanDo, type a few letters to find tasks, projects, and pages. Other plugins (like [SortaFolders](https://github.com/christefano/SortaFolders) and [TimeLord](https://github.com/christefano/TimeLord)) can add their own commands.
- [LoveTheme](https://github.com/christefano/LoveTheme) is an appearance switcher that brings a variety of modern layouts and themes to Kanboard. It also adds support for custom favicons, site logos, and login page styling, and it has a [Customizer](https://github.com/creecros/Customizer) import option, too.
- [NotifyMe](https://github.com/christefano/NotifyMe) emails you about your own actions in a project, adds a vacation mode, notifies users of failed login attempts, and gives admins control of how many notifications are shown in the Notifications menu.
- [NotKanboard](https://github.com/christefano/NotKanboard) helps whitelabel Kanboard with your own product name. It replaces “Kanboard” in page titles, outgoing emails, and a few other places with whatever custom string you set in NotKanboard’s config.php file.
- [SortaFolders](https://github.com/christefano/SortaFolders) lets admins and project managers sort projects into folders, add folder notes and descriptions, set a global folder icon, change the term used for "Folders" to Portfolios, Project groups, Spaces, etc., and grant access to users and groups who are in a project to other projects in the same folder.
- [TagAlong](https://github.com/christefano/TagAlong) extends [Mailmagik](https://github.com/creecros/Mailmagik) and groups every email about one task into one email thread, points Reply-To to the reply-by-email address, allows Kanboard admins to customize the email subject format, and can filter autoreplies (like out-of-office messages), email signatures, and quoted text out of incoming emails.
- [TimeLord](https://github.com/christefano/TimeLord) lets you log time on tasks without leaving the current page. Use its modal dialog to find a task and enter time and estimates. You can also undo an entry and see what you logged lately. [KanDo](https://github.com/christefano/KanDo) adds TimeLord's actions to its command modal.


## License

GPL-2.0-or-later. See [LICENSE](LICENSE).
