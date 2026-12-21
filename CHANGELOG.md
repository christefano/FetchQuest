# Changelog

## 1.0.1

- Added an admin-only badge (bottom-right corner, "FQ hits/misses") for debugging so you can tell at a glance whether prefetch is working. Resets on a full page load since it's kept in memory rather than stored.
- Added a *Settings -> FetchQuest* page (admins only) with two fields: how many pages the prefetch cache holds (1 to 20, default 5) and how many seconds a held page stays usable (5 to 300, default 30). Prefetching stays always-on; only the cache's size and duration became adjustable.
- Added a per-link prefetch opt-out: a link marked `data-no-prefetch` is never hovered-prefetched, even if it matches the allow list. It's never counted as a "miss" in the debug badge either — it's treated the same as any other link `isPrefetchable` already says no to (no third counter added; this was already the existing behavior for a non-prefetchable link).
- A click or the Back button during a page swap that was still loading could leave the wrong styles applied, or lose track of where you were. A swap now stages its stylesheets without applying them until it commits, and starting a new navigation cancels one still in flight cleanly.

## 1.0.0

- Added INSTALL.md and rewrote the README. The README's *Other plugins* section lists every plugin by the same author.

## 0.2.0

- Page swaps now work in all eight LoveTheme skins (needs the LoveTheme runtime with `teardown()` and `restart()`).
- Stylesheets that differ between pages are added and dropped instead of forcing a full load.

## 0.1.0

- First version: hover and touch prefetch, an in-memory page cache, and page swaps on Classic.
- A link filter with a deny list and an allow list (63 unit cases).
- A no-write test for admin, manager, and member.
