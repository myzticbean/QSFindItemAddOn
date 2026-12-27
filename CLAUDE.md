# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Bukkit/Paper plugin that adds a `/finditem` command for searching items across all QuickShop-Hikari shops on a Minecraft server. Also exposes `/finditemadmin` (alias `/fiadmin`) for reload/debug. Java 25, built with Maven, shaded into a single jar. Needs Paper 26.1 or newer, with Folia support via FoliaLib.

## Build & Run

- Build: `mvn clean package` — produces the shaded jar in `target/`.
- Dependency upgrades: follow `docs/MAINTENANCE.md` (version-check script, per-dependency sources and gotchas, smoke-test and release checklist).
- Tests: JUnit 5 + Mockito under `src/test/java`, run by `mvn test` (and therefore by `mvn package` and CI). Plugin statics (`FindItemAddOn.getQsApiInstance()`, `getConfigProvider()`, `getPlatformBridge()`, `HiddenShopStorageUtil`) are faked with `mockStatic`; Surefire loads Mockito as a `-javaagent` for this. Any test that mocks a QuickShop-Hikari API type must call `FakeBukkit.install()` first — `Shop`'s static initializer looks up the QS plugin through `Bukkit.getServicesManager()`. Coverage is still thin, so real verification remains dropping the jar into a Paper/Folia server with QuickShop-Hikari installed.
- `maven-shade-plugin` relocates `com.tcoded.folialib` → `io.myzticbean.finditemaddon.shaded.folialib` and `org.bstats` → `...shaded.metrics`. Never reference unshaded packages in new code.
- `pom.xml` has commented-out `<outputDirectory>` entries in `maven-jar-plugin` intended to auto-copy the jar into a local test server's `plugins/` folder — uncomment the relevant one for your OS when iterating locally, but **never commit it uncommented**; the pull request build fails immediately if it's active (a real incident: this shipped active once and broke CI by placing the jar outside `target/`).
- One system-scope dependency lives in `lib/Residence5.1.5.1.jar` (not on any Maven repo) — keep that file in place.
- **The version is the top heading of `CHANGELOG.md`** (`## Release 2.1.0.0`), and that is the only place it is written. `pom.xml` holds none: `<version>` is `${revision}`, which says `dev-snapshot`, so a local build is called `QSFindItemAddOn-dev-snapshot.jar`. The release workflow passes the real one to Maven, and `plugin.yml` picks it up via resource filtering. The text below that heading, up to the next `## `, becomes the release notes word for word.
- Open pull requests from a fork into `master`, the latest full release. They are moved to the `contributions` branch by themselves (`contributions.yml`). Inside this repository work goes by pull request into `snapshot/v2`, which is merged into `master` only for a full release.
- The "Version" check on pull requests (`.github/version.mjs`, tests in `version.test.mjs`) fails if the plugin changed but the top heading of `CHANGELOG.md` is already released. How releases go out: `docs/MAINTENANCE.md`, section 4.

## Architecture

### Entry point
`io.myzticbean.finditemaddon.FindItemAddOn` (extends `JavaPlugin`) orchestrates the lifecycle:
1. `onLoad` — initializes `FoliaLib` (all scheduling must go through `FindItemAddOn.getScheduler()`, never `Bukkit.getScheduler()` directly, or Folia will crash).
2. `onEnable` — registers Bukkit listeners, loads config (`ConfigSetup` + `ConfigProvider`), registers the commands, then defers the rest to `runPluginStartupTasks()` on the next tick so dependencies have finished enabling.
3. `runPluginStartupTasks` — hard-requires QuickShop-Hikari, instantiates the `QSApi` impl, loads `shops.json`, sets up optional integrations, registers the 15-min async task, bStats, and the update checker.

### QuickShop abstraction
`quickshop/QSApi.java` is a generic interface (`QSApi<QS_INSTANCE, SHOP>`) over the shop plugin, implemented by `QSHikariAPIHandler`. All shop queries (search-to-buy, search-to-sell, material filters, stock checks, enchantment/potion metadata) go through this interface. When touching shop logic, add methods on `QSApi` and implement in `QSHikariAPIHandler` — do **not** call QuickShop APIs from command/GUI code directly.

### Commands
`commands/FindItemCommand` is both `/finditem` (`player(...)`) and `/finditemadmin` (`admin(...)`), on Paper's `BasicCommand`. It is registered with `registerCommand` in `onEnable`. Every subcommand is one `SubCommand` record: name, help text, the permission that makes it show up in help and autocomplete, the action, and what autocomplete offers after it. They are put together again on every use, so a reload is enough after a changed name or blacklist; only the aliases need a restart. The actions call `handlers/command/CmdExecutorHandler`, which does the work and checks permissions itself. `/qs finditem` (`commands/quickshop/`, registered via `QSApi.registerSubCommand()`) runs the same `FindItemCommand`.

### GUI
`handlers/gui/Menu.java` + `PaginatedMenu.java` are the inventory-based GUI base classes; concrete menus live in `handlers/gui/menus/`. Per-player state is stored in a `PlayerMenuUtility` retrieved via `FindItemAddOn.getPlayerMenuUtility(Player)` — this is the channel for passing search results between the command handler, menus, and click handlers. `MenuListener` dispatches `InventoryClickEvent` to the active menu.

### Persistence
Hidden/visited-shop state is serialized to JSON under the plugin data folder by `utils/json/ShopSearchActivityStorageUtil` (Jackson with `jsr310`). On startup, `migrateHiddenShopsToShopsJson()` migrates the pre-2.0 `hiddenShops.json` format — keep this migration intact. `onDisable` saves the file.

### Optional integrations
Each lives in `dependencies/` as a static setup-and-check class: `PlayerWarpsPlugin`, `EssentialsXPlugin`, `WGPlugin` (WorldGuard), `ResidencePlugin`, `BentoBoxPlugin`. The pattern is: `setup()` checks `Bukkit.getPluginManager()`, caches the API handle, and sets an `isEnabled` flag. Always gate integration code behind that flag. EssentialsX warps are refreshed on a 15-minute schedule (`scheduledtasks/Task15MinInterval`) because per-query lookups are too expensive.

### Concurrency
- Scheduling: always via `FindItemAddOn.getScheduler()` (FoliaLib `PlatformScheduler`) — `runNextTick`, `runTimerAsync`, region-aware variants. Never use raw Bukkit scheduler.
- Heavy, non-Bukkit work (search aggregation, HTTP) goes through `utils/async/VirtualThreadScheduler` (shut down in `onDisable`).
- Any call that touches a shop's block / chunk / location on Folia must be wrapped in the scheduler's region task.

### Config
`config/ConfigSetup` handles file creation, missing-key backfill, and writing out `sample-config.yml`. `config/ConfigProvider` is the typed accessor used throughout the code (`FindItemAddOn.getConfigProvider().SOME_KEY`). When adding a config option: add the field + parse logic in `ConfigProvider`, add the default to `resources/config.yml`, update `ConfigSetup.checkForMissingProperties()` so existing installs get the new key, and **increment `config-version`** (currently 22) in the default config.

### Permissions
All permission nodes are declared in `models/enums/PlayerPermsEnum`. Use `PlayerPermsEnum.PERMISSION_NAME.value()` for checks — never hardcode permission strings. The nodes are: `finditem.use`, `finditem.hideshop`, `finditem.reload`, `finditem.admin`, `finditem.shoptp`, `finditem.shoptp.own`, `finditem.shoptp-delay.bypass`, `finditem.shoptp.bypass-safetycheck`.

### Shop cache sync
`handlers/events/ShopCreateEventListener` and `ShopDeleteEventListener` keep the in-memory shop list in sync when shops are created or removed at runtime. Any feature that modifies the cached shop list must go through these listeners, not inline in command handlers.

### Enums
`models/enums/` holds cross-cutting enums: `PlayerPermsEnum` (permissions), `ShopLorePlaceholdersEnum` (GUI lore placeholders like `{ITEM_PRICE}`, `{SHOP_OWNER}`, `{NEAREST_WARP}`), `CustomCmdPlaceholdersEnum` (placeholders for custom TP commands), and `NearestWarpModeEnum`.

### MenuListener threading
As of v2.0.8.0, `MenuListener` handles `InventoryClickEvent` asynchronously. Any GUI click logic that touches Bukkit APIs must be dispatched back to the main/region thread via `FindItemAddOn.getScheduler()`.

## Conventions

- PascalCase classes, camelCase methods/variables, ALL_CAPS constants.
- Lombok is available and used (`@Getter`, `@UtilityClass`) — prefer it over hand-written boilerplate.
- Logging goes through `utils/log/Logger` (`logInfo`, `logWarning`, `logError`), not `System.out` or raw `getLogger()`.
- Permissions checks always use `PlayerPermsEnum`, never hardcoded strings.
- A change that players or admins notice isn't finished until its page in `docs/wiki/` is updated in the same PR. Never edit the wiki on GitHub, the next full release overwrites it. `docs/wiki/build.mjs` adds the sample config and the changelog pages.
