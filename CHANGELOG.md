## Release 2.0.10.0

**You need Minecraft 26.1 or newer for this one.** On anything older, stay on 2.0.9.0: it keeps working, and it doesn't nag you about updates your server can't load.

### What's new for server owners
- An item in `blacklisted-materials` that doesn't exist is now named in the log. Until now it was skipped without a word, so a typo meant the item wasn't blocked. If you still have a name from before Minecraft 1.20.5 in there, like `GRASS_PATH`, change it to today's name (`DIRT_PATH`).
- **Renaming `TO_BUY`, `TO_SELL`, `hideshop` or `revealshop` no longer needs a restart.** `/finditemadmin reload` is enough, and the same goes for `remove-hideshop-revealshop-subcommands`. Only the aliases of `/finditem` still need a restart.
- **Autocomplete only offers what works:** no more blocks that aren't items, and nothing from `blacklisted-materials`, also right after a reload.
- `/finditem` lists only the commands a player has the permission for. The admin commands don't exist for players without a staff permission: they get Minecraft's own "unknown command".
- `/qs finditem` is now exactly the same as `/finditem`, help and messages included. It used to have English messages you couldn't change (#13).
- **Folia: custom commands (`run-custom-commands`) now run.** Until now they only left an error in the log.
- **On a beta, the update message now also tells you when the finished version is out,** not only about newer betas. On a full release you still only hear about full releases.

### For developers
- **Internal classes were renamed or removed.** If your plugin reaches into `io.myzticbean.finditemaddon`, check it against this version. A supported API is planned, so you won't have to do that for good.

### Changes (technical)
- `api-version` is `26.1`
- Removed what was left of QuickShop Reremake (which hasn't worked for a long time), the stock cache for QuickShop-Hikari before v6, the trial period, the Spigot fallbacks and other unused code
- The commands use Paper's own command API. SimpAPI is gone, and with it the JitPack repository
- Releases publish themselves: full releases on Sunday, betas on Thursday and on Sundays without a full release, all from one workflow (`release.yml`). The version is the top heading of this file, and `pom.xml` holds none. A local build is called `QSFindItemAddOn-dev-snapshot.jar`
- The whole regression suite now runs on Folia too, on pull requests and before every release. Only the BentoBox tests can't, because BentoBox has no Folia build
- Chat, the log and command help use Paper's text components instead of colour codes. The log looks the same as before

## Release 2.0.9.0

**The next version, 2.0.10.0, will need Minecraft 26.1 or newer.** If your server runs an older Minecraft version, use 2.0.9.x. It supports the same Minecraft versions as 2.0.8.x.

### What's new for server owners
- **Hidden shops and visit counts are much harder to lose.** They're now saved every 15 minutes instead of only at shutdown, so a crash costs you a few minutes at most. A crash while saving no longer damages `shops.json`.
- **A damaged `shops.json` no longer stops the plugin from starting.** The damaged file is kept as `shops.json.broken`, in case you want to rescue something from it.
- Fixed hidden shops and visits being forgotten when QuickShop couldn't load its shops, or when a world was loaded after the plugin (Multiverse, BentoBox).
- **A missing or too old QuickShop-Hikari now gets you one clear line in the log** that says which version you have and which one you need, instead of a cryptic error (#112). You need 6.3.0.0 or newer.
- Fixed the help for `TO_BUY` and `TO_SELL`, which said the opposite of what the commands do. `TO_BUY` finds shops that sell an item, so you can buy it. `TO_SELL` finds shops that buy it. The commands themselves work as before.
- The update message only tells you about versions made for your Minecraft version, and each admin sees it once per restart instead of on every join.
- `sample-config.yml` explains every setting better, and the [wiki](https://github.com/myzticbean/QSFindItemAddOn/wiki) has been rewritten and now has a changelog.

### Changes (technical)
- QuickShop-Hikari's version is checked first in `onEnable`; removed `PluginEnableEventListener`
- `shops.json` is written to `shops.json.tmp` first and then swapped in. If it can't be read, nothing is saved in that session. The migration of `hiddenShops.json` waits for a start with shops
- `ShopSearchActivityModel.playerVisitList` is a `CopyOnWriteArrayList`, so visits can come in during a save
- The wiki lives in `docs/wiki/` and is published with every full release
- The Sunday releases are started by a Cloudflare Worker (`.github/release-timer/`) instead of GitHub's own timer, which can be hours late
- `smoke-test/`: new suite `outdated`, new option `--qs`, and `showcase`, a server for taking pictures

## Release 2.0.8.3

### What's new for server owners
- **Admins can now hide/reveal any player's shop**: players with `finditem.admin` can use `/finditem hideshop` and `/finditem revealshop` on shops they don't own.
- **Much less server lag when running `/finditem` on servers with many shops**: every search used to check each shop's hidden status by scanning the full list of shops, so the cost grew with the square of your shop count and landed on the main thread in a single tick. That check is now an instant lookup, and shops that don't sell the searched item are filtered out before the more expensive permission checks run.
- Fixed the "last page" button opening an empty page when the number of results was an exact multiple of 45 (e.g. 90 or 450 shops).
- **Fixed hidden shops reappearing and visit counts resetting after a restart**: this hit shops that were hidden or visited in the same session they were created in. Shops saved by older versions are recognised too, so nothing needs to be redone.
- Fixed `/finditem hideshop` and `/finditem revealshop` not recognising the shop when you look at its sign instead of the chest.
- Fixed shops missing from the results GUI when their entries looked exactly the same: they were stacked into one slot, now each shop gets its own.
- Fixed clicks on a shop without a sign doing nothing: the player now gets the `unsafe-shop-area-message`.
- Fixed players without `finditem.shoptp.own` getting the general "no permission" message when clicking their own shop, instead of your `tp-to-own-shop-no-permission-message`.
- Fixed the nearest EssentialsX warp being picked from another world.
- Fixed clicks in nearest-warp mode trying to teleport to the "no warp near shop" text when a shop has no warp nearby.
- Fixed a changed `nearest-warp-mode` needing two reloads to take effect.

### Changes (technical)
- `ShopSearchActivityStorageUtil` keeps a location index alongside `globalShopsList`; `isShopHidden`, `getPlayerVisitCount`, `getShopOwnerUUID`, visit tracking and hide/reveal now use O(1) lookups instead of linear scans
- Search match phase now runs as one region task over all shops instead of one scheduler task, future and timeout per shop, with the match checks reordered cheapest/most selective first
- `ShopSearchActivityStorageUtil.addShop` stores the owner's UUID instead of their name, and `syncShopsListForStorage` keeps the first of several entries for the same shop (QuickShop fires `ShopCreateEvent` more than once). Old entries with a name are matched by location
- `LocationUtils.findSafeLocationAroundShop` now always completes its future, also when no side of the shop has a sign
- `shops.json` and `hiddenShops.json` are closed after reading
- Added automated smoke tests (Paper and Folia) and a regression suite (Paper) in `smoke-test/`, which run the built jar on a real server with bot players
- Releases are tagged on Modrinth with every Minecraft version in `.github/minecraft-versions.txt`, each tested with the smoke suite
- Full releases go out on Sundays through `modrinth-release.yml`, after the server tests have passed on the newest Paper and QuickShop
- Dependency maintenance pass (see `docs/MAINTENANCE.md` for the new runbook):
  - Paper API 26.2.build.111 → 26.3.build.277, QuickShop-Hikari API 6.3.0.2 → 6.3.0.6, WorldGuard 7.0.16 → 7.0.22, PlayerWarps API 7.10.0 → 7.11.1, BentoBox 3.16.0 → 3.26.0
  - FoliaLib 0.5.1 → 0.5.2, bStats 3.1.0 → 3.2.1, Jackson 2.21.0 → 2.23.1, Gson 2.10 → 2.15.0, commons-lang3 3.18.0 → 3.22.0, Lombok 1.18.46 → 1.18.48, jetbrains annotations 24.1.0 → 26.1.0, jspecify 1.0.0 → 1.0.1
  - Tests: JUnit 5.13.4 → 6.1.3, Mockito 5.20.0 → 5.25.0
  - Maven plugins: compiler 3.13.0 → 3.16.0, dependency 3.8.1 → 3.11.0, surefire 3.5.4 → 3.6.1, jar 2.3.1 → 3.5.1, resources 3.2.0 → 3.5.0
  - Removed the unused GriefPrevention dependency (nothing in the code referenced it)
  - Held back: EssentialsX 2.22.0 (not yet in its Maven repo), Residence 6.x (system-scope jar, needs a manual swap and testing), Jackson 3 (package rename), Maven 4-only plugin betas

## Release 2.0.8.2

### What's new for server owners
- **Noticeably faster searches on large servers** — the shop list sync that runs every 15 minutes (and on startup) has been rewritten to scale linearly instead of getting slower the more shops your server has. Servers with thousands of shops will see a significant drop in that sync time.
- **Search results now always respect your configured sorting method** — previously, browsing all shops (`/finditem TO_BUY *`) ignored your `shop-sorting-method` setting and always sorted by a fixed method. It now behaves the same as all other searches.
- **Snappier GUI clicks** — shop teleportation and custom command execution on GUI click are now faster under the hood, with less redundant work per click.
- **Java 25 & Paper API 26.x support** — ready for the latest server versions out of the box.
- **New: limit search results by distance** ([#107](https://github.com/myzticbean/QSFindItemAddOn/issues/107)): a new `shop-search-max-distance` config option lets you hide shops that are too far away from the searching player. Set it to a block radius (e.g. `1000`) to keep results local. Disabled by default (set to `0`).
- **Fixed `/finditem` silently doing nothing when searching enchanted books** ([#110](https://github.com/myzticbean/QSFindItemAddOn/issues/110)), most noticeable with custom-enchantment plugins installed — a per-shop item check was running off the main thread and any error there was being swallowed instead of shown to the player.
- **Fixed shops in unloaded chunks showing 0 stock/space and dropping out of search results** ([#111](https://github.com/myzticbean/QSFindItemAddOn/issues/111)): with `search-loaded-shops-only: false`, a matched shop whose chunk wasn't currently loaded could report as out of stock even when it wasn't, and get silently filtered out. FindItem now double-checks with a live read before discarding a shop like that.
- **Faster stock/space checks on servers with lots of unloaded shops**: instead of force-loading a shop's chunk just to count what's inside it, FindItem now asks QuickShop-Hikari for its own stored stock/space figure first. Chunk loading is now a last resort, used only when QuickShop has no stored figure yet. This should also resolve reports of `/finditem` only listing a handful of shops after updating QuickShop-Hikari to 6.3.x — its stock/space check changed to return `0` for any shop in an unloaded chunk, which `ignore-empty-chests: true` (the default) then silently dropped from results.
- Fixed a typo in the sample `custom-commands` list in `config.yml`: `{PLAYER}` is not a valid placeholder, `{PLAYER_NAME}` is.

### Changes (technical)
- Upgraded to Paper API 26.x / Java 25
- Added `PlatformBridge` abstraction (`BukkitPlatformBridge`) to decouple platform-specific calls from core logic
- Refactored `QSHikariAPIHandler`: consolidated three duplicate shop-search methods into a single `searchShops(Predicate, boolean, Player)` method, removing ~70 lines of duplication
- Optimized `syncShopsListForStorage` from O(n²) nested loop to O(n) `HashMap` lookup — significant speedup on servers with large shop counts
- `fetchAllItemsFromAllShops` now respects the configured `shop-sorting-method` (previously hardcoded to method 1)
- Eliminated per-shop QS version string parse in stock/space cache lookup — replaced with boolean flag computed once at startup
- MC version regex in GUI compiled once as `static final` instead of on every menu open
- Tab-completion material list in `BuySubCmd` / `SellSubCmd` built once statically instead of per instance
- Shop location string parsed once per GUI click and passed to all handlers, instead of being re-parsed by each handler independently
- Cleaned up `ShopSearchActivityStorageUtil`: `loadShopsFromFile` now calls `syncShops()` consistently; marked Reremake-era `addShop` overload and `getShopOwner` as `@Deprecated`
- Added `shop-search-max-distance` config option ([#107](https://github.com/myzticbean/QSFindItemAddOn/issues/107)): filters out shops beyond a configurable block radius from the searching player; `0` disables (default); cross-world shops are always included; bumped config version to 22
- `QSHikariAPIHandler.searchShops`: merged the per-shop permission check and item-match filtering into a single scheduler hop (`processShopMatchFuture`) so item/meta reads always happen on the entity's region thread instead of `ForkJoinPool.commonPool()`; per-shop failures are now logged and skipped instead of failing the whole search ([#110](https://github.com/myzticbean/QSFindItemAddOn/issues/110))
- `CmdExecutorHandler.handleShopSearch`: added `.exceptionally` handling to all three search futures so an unexpected failure logs and notifies the player instead of the command silently doing nothing ([#110](https://github.com/myzticbean/QSFindItemAddOn/issues/110))
- Fixed a thread-safety violation introduced by the #110 fix: QuickShop-Hikari's cache-backed stock/space read (`Util.ensureThread(true)`) requires running off the main thread, but #110 moved the entire per-shop check — including that stock read — onto the region thread, which would throw on any QuickShop-Hikari v6+ install. `QSHikariAPIHandler.processShopMatchFuture` now splits into two phases: permission/item-meta matching stays on the region thread (preserving #110's fix), while stock/space reads and list insertion (`finalizeMatchedShop`) move to a virtual thread so QuickShop-Hikari's threading contract is satisfied ([#111](https://github.com/myzticbean/QSFindItemAddOn/issues/111))
- Matched shops with a cached/DB stock reading of `0` are now re-verified live if their chunk isn't loaded: `QSHikariAPIHandler` hops to the shop's own region (`FoliaLib#runAtLocation`), force-loads the chunk, re-reads stock/space, then unloads the chunk again if it was the one that loaded it ([#111](https://github.com/myzticbean/QSFindItemAddOn/issues/111))
- `shopsFoundList` changed from `ArrayList` to `CopyOnWriteArrayList` since matched shops are now added concurrently from multiple virtual threads
- Bumped QuickShop-Hikari to `6.3.0.0-SNAPSHOT-12` and Paper API to `26.2.build.111-stable`; migrated all `Shop#getLocation()` calls to `Shop#bukkitLocation()` (QuickShop-Hikari made `Shop` generic, so the raw-typed `getLocation()` call now erases to `Object` instead of `org.bukkit.Location`)
- Bumped QuickShop-Hikari to the released `6.3.0.2` and migrated to its new CodeMC repository (`repo.codemc.io/repository/ghost-chu/`); the split `quickshop-api` / `quickshop-bukkit:shaded` artifacts were replaced by a single `com.ghostchu:quickshop-hikari` dependency, which QuickShop now publishes there
- Stock/space resolution now follows a ladder: unlimited shop → live read if the chunk is loaded → QuickShop's persisted inventory count cache (`ShopManager#queryShopInventoryCacheInDatabase`) → chunk force-load as a last resort
- Search stock reads use QuickShop-Hikari 6.3.0.0's `ShopInventory#getRemainingStockAsync()` and are composed into the existing `CompletableFuture` chain, removing the per-shop 5-second blocking `join()`
- Fixed a thread-safety violation: QuickShop-Hikari's `ShopManager#queryShopInventoryCacheInDatabase` asserts its caller is already off the main/region thread and throws otherwise. `QSHikariAPIHandler.processShopMatchFuture`'s dispatch into `finalizeMatchedShop` is now pinned to the virtual-thread executor so it never runs on the region thread
- Removed the `Util.ensureThread(true)` assertion from the stock/space cache read — QuickShop-Hikari's own getters no longer require an off-main caller as of 6.3.0.0, and the explicit virtual-thread dispatch above now guarantees it regardless
- Migrated off `Shop#getPrice()` (deprecated for removal in 6.3.0.0) to `ShopPrice#price()`


## Release 2.0.8.0
### Changes
- QS-Reremake support has been dropped completely
- GUI click is now async
- Changed logger statements to show Main/Async thread state
- Changed materials list in `LocationUtils` from `ArrayList` to `HashSet` to improve performance
- Added debug mode control via command: `/finditemadmin debug-mode {enable | disable}`
- Bumped Paper API version to `1.21.11-R0.1-SNAPSHOT`
- Bumped Kyori's `adventure-api` to 4.26.1
- Bumped `worldguard-bukkit` to 7.0.16
- Bumped `playerwarps-api` to 7.10.0
- Removed Spigot API dependency
- Bumped `Quickshop-Hikari` to 6.2.0.11
- Folia support [#91] by Jsinco
- Bumped `essentialsX` to 2.21.2

### Known issues
- Teleportation is broken on Folia servers

### Bug fixes
- Fixed a bug during loadShopsFromFile if one of the loaded shops was null by adding a null check
- Bug fix for update checker, notify snapshot version availability for snapshot users only (#102)

## Release 2.0.7.7
### Changes
- Changed comma delimiter to triple pipe (PR #83 by @MattDeWeerd)
- Added initial classes for Modrinth API integration and a VirtualThreadScheduler for handling asynchronous tasks.
- Relocated all enum classes from the `utils.enums` package to `models.enums` to improve project structure and organization.
- Bumped Spigot dependency to `1.21.8-R0.1-SNAPSHOT`
- Bumped QS-Hikari dependency to `6.2.0.10`
- Bumped Bentobox dependency to `3.7.3`

## Release 2.0.7.6
### Bug fixes
- Fixed `/finditem hideshop`/`/finditem revealshop` not working for newly created shop
- Added support for custom-model-data to the GUI filler item
- Added support for `{SHOP_WORLD}` placeholder in custom commands

### Changes
- Optimized the size of the `shops.json` file
- Updated config version to `21`

## Release 2.0.7.5
### Changes
- Updated dependencies to latest version
- Fixed a bug teleporting to a shop without essentials (PR #77)

## Release 2.0.7.4
### Bug fixes
- Fix for /finditem shows only 'searching...' but no GUI (PR #69)

## Release 2.0.7.3
### Changes
- JDK version upgraded from 17 to 21
- Added check to exclude shops of `buying` shops for owners who don't have enough money.
- Bentobox integration to ignore shops in locked islands

### Bug fixes
- Hideshop/revealshop should work with double chests also

## Release 2.0.7.2
### Bug fixes
- Fixed item meta not showing correctly in Search GUI

## Release 2.0.7.1
### Changes
- Added config option to suppress update notifications in chat
  ```yaml
  suppress-update-notifications: false
  ```
- Added config option to configure blacklisted materials
  ```yaml
  blacklisted-materials:
  - "BARRIER"
  - "STRUCTURE_BLOCK"
  - "COMMAND_BLOCK"
  ```

## Release 2.0.7.0
### Changes
- Added runnable custom commands on GUI item click. New related config options added.
- Added a new permission to bypass safety check for shop tp.
- MAJOR code refactoring in FoundShopsMenu.java to make it human readable.. finally!
- Added publish-release.yml github action 

## Release 2.0.6.4
### Changes
- Residence support for fetching the residence the shop is in (including subzones) ([#45](https://github.com/myzticbean/QSFindItemAddOn/pull/45)) [Contribution by SengyEU]
- Configurable "No ... near shop" messages ([#45](https://github.com/myzticbean/QSFindItemAddOn/pull/45)) [Contribution by SengyEU]
- Spigot API updated to 1.21.

### Bug fixes
- Fixed NPE when putting AIR as a filler item ([#46](https://github.com/myzticbean/QSFindItemAddOn/pull/46)) [Contribution by SengyEU]
- Fixed bug where exception was thrown when trying to render player heads in GUI buttons (Broke in 1.21 update)

## Release 2.0.6.3
### Changes
- Added stack size placeholder to shop lore ([#37](https://github.com/myzticbean/QSFindItemAddOn/issues/37))
- Added a 500 block limit for searching nearby PlayerWarp (@TODO: to be made configurable in a future version)

## Release 2.0.6.2
### Changes
- Added option to show only player owned warps in GUI ([#38](https://github.com/myzticbean/QSFindItemAddOn/issues/38)) [Contribution by lukemango]

## Release 2.0.6.1
### Bug fixes
- Changed scheduled task loggers to debug-mode only ([#29](https://github.com/myzticbean/QSFindItemAddOn/issues/29))
- Fix for players not getting teleported ([#30](https://github.com/myzticbean/QSFindItemAddOn/issues/30))

## Release 2.0.6.0
### Changes (Feature request [#23](https://github.com/myzticbean/QSFindItemAddOn/issues/23))
- Plugin updated for Minecraft version 1.20.5.
- Changed 15Min Scheduled Task to run in async thread (should help with lag).
- Deprecated QSReremakeAPIHandler. Reremake implementation will no longer be updated. Last support is for QS-Reremake v5.1.2.5.
- Changed logger statements to show Main/Async thread state.
- Structural changes in the config.yml, specifically for shop-gui related options.
- Fixed an issue with showing large numbers in currency.
- Added new feature to format currency format. For example: $10,210,100 will be shown as $10.21M. New config option to toggle it:
```yaml
shop-gui:
  use-shorter-currency-format: true
```
- New config option added as below to toggle if players should be allowed to warp to locked warps (Only for PlayerWarps).
```yaml
player-shop-teleportation:
  nearest-warp-tp-mode:
    do-not-tp-if-warp-locked: true
```
- Config version is now 15.

## Release 2.0.5.7
### Bug fixes
- Fixed a bug where disabling hideshop/revealshop will not disable it for `/qs finditem` ([#13](https://github.com/myzticbean/QSFindItemAddOn/issues/13))
- Fixed stock/space not updating properly from QS cache ([#17](https://github.com/myzticbean/QSFindItemAddOn/issues/17))

## Release 2.0.5.6
### Bug fixes
- Fixed a code refactoring bug where search all shops would return no shops for Quickshop Reremake
- Added a INFO level logger to log time taken for a search process
- Fix the lag issue caused due to new QS-Hikari cache feature impl ([#12](https://github.com/myzticbean/QSFindItemAddOn/issues/12))

## Release 2.0.5.5
### Bug fixes
- Fixed /finditem command not working in some cases ([#9](https://github.com/myzticbean/QSFindItemAddOn/issues/9))
- Added a config option to disable the `/finditem {TO_BUY | TO_SELL} *`

## Release 2.0.5.4
### Features
- Added Go to First and Last page GUI buttons ([#3](https://github.com/myzticbean/QSFindItemAddOn/issues/3))
- Added new config option to include empty chests in the search result ([#3](https://github.com/myzticbean/QSFindItemAddOn/issues/3))
- Added compatibility with QS Hikari 6.* shop stock/space fetch from cache feature. This should help prevent massive lag spikes.
### Bug fixes
- Full/out of space chests will be excluded from `/finditem TO-SELL <item_name>` ([#3](https://github.com/myzticbean/QSFindItemAddOn/issues/3))
- Bug fix to prevent lag when during `/finditem TO_BUY *` on large servers (Only for QS Hikari)
- Fix for issue [#5](https://github.com/myzticbean/QSFindItemAddOn/issues/5)

## Release 2.0.5.3
### Features
- Added shop TP delay ([#28](https://gitlab.com/ronsane/QSFindItemAddOn/-/issues/28))
### Bug fixes
- Fix for issue [#31](https://gitlab.com/ronsane/QSFindItemAddOn/-/issues/31)

## Release 2.0.5.2
### Plugin updates
- Updated the addon to make it compatible with the recent QuickShop and other dependency updates.

## Release 2.0.5.1
### Plugin updates
- Updated QuickShop-Hikari dependency to v4.0.0.0
- Updated PlayerWarps dependency to v6.18.1
- Updated QuickShop-Reremake dependency to v5.1.1.2
### Bug fixes
- Fixed issue [#25](https://gitlab.com/ronsane/QSFindItemAddOn/-/issues/25)

## Release 2.0.5.0
### Bug fixes
- Fix for Issue [#24](https://gitlab.com/ronsane/QSFindItemAddOn/-/issues/24)
- Fixed a bug related to nearest warp teleportation algorithm
- Other minor bug fixes

## Snapshot 2.0
### Changes
- **QuickShop-Hikari Support:** It now supports both QuickShop-Reremake and QuickShop-Hikari.
- **Hexcode color support:** All messages in the config.yml now support hexcodes so you can get a lot more creative with colors.
- **Different commands for players and admins**
  - The /finditem command is now split into two:
    - `/finditem` - This will support the usual shop searches and hiding
    - `/finditemadmin` or `/fiadmin` - This will support plugin reloads. For example: `/fiadmin reload`.
- **View all shops on server:** Now you can do `/finditem TO_BUY *` or `/finditem TO_SELL *` to view all shops on the server. As of this version, the sequence is always randomized. Sorting options are a work in progress.
- **New shop visit count:** Now you can choose to display shop visits count in the shop lore in Search GUI. Just add the placeholder {SHOP_VISITS} in the "shop-gui-item-lore" in config.yml. To prevent visit spamming, a new config property "shop-player-visit-cooldown-in-minutes" has been added. Please don't use decimals here LOL.
- **New storage format:** The "hiddenShops.json" will automatically be converted to a new file called "shops.json" which will store data of all shops along with their player visit count and whether they are hidden from searches.
- **New Next/Back buttons:** The default next/back buttons are now fancy playerheads to make more sense. If you don't wish to use them, just specify the material in the config.yml.
- **Customizable command aliases:** Added a new property in config.yml called "command-alias" where you can specify your own list of command aliases for /finditem command. If you don't wish to add any, just make it as:
```yaml
command-alias: []
```
- **Compatibility with QuickShop-Hikari v2.0.0.0:** Added support for Per Shop permission management for "quickshop-hikari.search". If for a shop, the shop owner Steve configures Alex to be in a group that does not have "quickshop-hikari.search" permission, then Alex won't be able to see that shop in GUI when searching.
- **Added finditem sub-command for /qs:** Now you can try the below commands, same functionality. This feature removes the original /qs find sub-command to avoid confusion among players.
- Added a new sample-config.yml file which will be copied over to the plugin folder. This file is just for your reference when editing the fields in the actual config.yml file.

### Bug fixes
- Removed an erroneous config field "warp-player-to-nearest-warp".
- Fixed an issue where it will load up the plugin before QuickShop is done loading causing it to disable itself. Thanks Baran for reporting :)
- Added support for EssentialsX /back.
- Fixed a bug that broke autocompletes for all commands in-game.
- Made minor bug fixes when enabling plugin.
- Made some fixes in the search system for shops that are buying items.
- Some other minor stability fixes.
- Fixed bug in which the new `/qs finditem` sub-command was not showing up in `/qs help`.
- Fixed a NullPointerException bug for PlayerWarps plugin integration.
- Updated PlayerWarps API to latest version and fixed a NPE console error