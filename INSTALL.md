# Installation

## Requirements

- Kanboard 1.2.55 or later.
- A browser with JavaScript turned on.
- Nothing else. *FetchQuest* works with or without other plugins.
- No tables and no database changes.


## Install

1. Put the `FetchQuest` folder into `/path/to/kanboard/plugins/`. Check that `plugins/FetchQuest/Plugin.php` exists.
2. Reload PHP-FPM if OPcache is on and the plugin doesn't show up, since OPcache can serve the old copy for a few minutes. A first install has no old copy, so it loads right away.
3. Open a board and reload the page.
4. Rest the pointer on a link for a moment, then open your browser's network panel. A request with an `X-Prefetch: 1` header should show up.
5. Click the link. The page should swap in with no full reload.


## Remove

Delete `plugins/FetchQuest`. There are no tables or settings to clean up. Pages go back to loading in full on every click.


## Update

Copy the new `FetchQuest` folder over the old one. Nothing is saved, so there's nothing to keep.


## Compatibility

- It uses the `template:layout:js` hook and nothing else.
- A [LoveTheme](https://github.com/christefano/LoveTheme) skin swaps only when the LoveTheme runtime offers `teardown()` and `restart()`. Without them, skin pages load in full.
- A plugin that adds its own script to a page (Calendar and Gantt do) makes that page load in full.
- A reverse proxy or CDN that caches pages for logged-in users can serve a prefetched page to the wrong person. Kanboard sends `no-store`, so keep it that way.
