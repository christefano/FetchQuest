# Installation

## Requirements

- Kanboard 1.2.55 or later.
- A browser with JavaScript turned on.
- No tables and no database changes. *FetchQuest* works with or without other plugins.


## Install

1. Put the `FetchQuest` directory into `plugins/`. 
2. Reload PHP-FPM if OPcache is on and the plugin doesn't show up, since OPcache can serve the old copy for a few minutes. A first install has no old copy, so it loads right away.


## Remove

Delete `plugins/FetchQuest`. There are no tables or settings to clean up. Pages go back to loading in full on every click.


## Update

Copy the new `FetchQuest` directory over the old one. Check that `plugins/FetchQuest/Plugin.php` exists.


## Compatibility

- It uses the `template:layout:js` hook and nothing else.
- A [LoveTheme](https://github.com/christefano/LoveTheme) theme swaps only when the LoveTheme runtime offers `teardown()` and `restart()`. Without them, themed pages load in full.
- A plugin that adds its own script to a page makes that page load in full.
- A reverse proxy or CDN that caches pages for logged-in users can serve a prefetched page to the wrong person. Kanboard sends `no-store` for this situation.
