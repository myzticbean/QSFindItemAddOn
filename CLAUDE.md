# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Bukkit/Paper plugin that adds a `/finditem` command for searching items across all QuickShop-Hikari shops on a Minecraft server. Also exposes `/finditemadmin` (alias `/fiadmin`) for reload/debug. Java 25, built with Maven, shaded into a single jar. Needs Paper 26.1 or newer, with Folia support via FoliaLib.

## Build & Run

- Build: `mvn clean package` — produces the shaded jar in `target/`.
- Dependency upgrades: follow `docs/MAINTENANCE.md` (version-check script, per-dependency sources and gotchas, smoke-test and release checklist).
- Tests: JUnit 5 + Mockito under `src/test/java`, run by `mvn test` (and therefore by `mvn package` and both CI workflows). Plugin statics (`FindItemAddOn.getQsApiInstance()`, `getConfigProvider()`, `getPlatformBridge()`, `HiddenShopStorageUtil`) are faked with `mockStatic`; Surefire loads Mockito as a `-javaagent` for this. Any test that mocks a QuickShop-Hikari API type must call `FakeBukkit.install()` first — `Shop`'s static initializer looks up the QS plugin through `Bukkit.getServicesManager()`. Coverage is still thin, so real verification remains dropping the jar into a Paper/Folia server with QuickShop-Hikari installed.
- `maven-shade-plugin` relocates `com.tcoded.folialib` → `io.myzticbean.finditemaddon.shaded.folialib` and `org.bstats` → `...shaded.metrics`. Never reference unshaded packages in new code.
- `pom.xml` has commented-out `<outputDirectory>` entries in `maven-jar-plugin` intended to auto-copy the jar into a local test server's `plugins/` folder — uncomment the relevant one for your OS when iterating locally, but **never commit it uncommented**; both `.github/workflows/*.yml` fail the build immediately if it's active (a real incident: this shipped active once and broke CI by placing the jar outside `target/`).
- One system-scope dependency lives in `lib/Residence5.1.5.1.jar` (not on any Maven repo) — keep that file in place.
- `pom.xml`'s `<version>` is a clean channel version with no build-specific suffix (e.g. `2.0.8.1-SNAPSHOT` or `2.0.8.1-RELEASE`) — bump it by hand only when starting new work or cutting a release. Never hand-append a date or build number to it; `plugin.yml` picks up `${project.version}` via resource filtering.
- `CHANGELOG.md` is the single source of truth for release notes: each version's section starts with a `## ` heading, and whatever comes after the first `## ` heading up to the next one is used verbatim as both the GitHub release body and the Modrinth changelog. Keep it current before publishing — there's no separate changelog input anywhere in the release workflow (a manual `workflow_dispatch` text box was tried and dropped: GitHub's dispatch UI renders `string` inputs as single-line fields that silently flatten pasted multi-line markdown).
- The `.github/workflows/publish-release.yml` workflow (manual `workflow_dispatch`, input: `release_type` snapshot/release) is 2 jobs. `build` computes the build version ephemerally via `mvn versions:set` (snapshots get `-${{ github.run_number }}` appended, releases use the pom version as-is), extracts the changelog section described above, and uploads the jar as an artifact. `queue` waits for approval (environment `MODRINTH`), tags the commit and creates a **draft** GitHub release with jar and changelog via `softprops/action-gh-release`: a draft means "approved and waiting". The tag has to be made here, because GitHub doesn't let a workflow tag a commit whose workflow files differ from master's, and by Sunday they may. Betas, and full releases approved with the comment `now`, start `modrinth-release.yml` right away.
- `.github/workflows/modrinth-release.yml` is the only place that publishes to Modrinth (project `asp13ugE`, `Kir-Antipov/mc-publish`, environment `MODRINTH-AUTO` with the token and no reviewers). A Cloudflare Worker (`.github/release-timer/`, setup in its `wrangler.toml`) starts it on `master` every Sunday at 15:07 UTC, because GitHub's own `schedule` trigger can be hours late or skip a run. It takes the oldest waiting full release, runs `all` with that exact jar on the newest Paper and QuickShop, publishes, and makes the draft public. By hand: `tag` publishes that version without the tests, `dry_run` only shows what would go out. The Minecraft versions come from `.github/minecraft-versions.txt`; add one only after `node run.mjs --accept-eula --mc=<version> smoke` passes.
- Both workflows use the version string and changelog from `build`. This guarantees the installed jar's version always matches what's published, which is what `UpdateChecker` compares against. `release_type: snapshot` is only allowed when run from a `snapshot/**` branch, and `release` only from `master` (both enforced in `build`'s "Compute build version" step). Work goes by PR into `snapshot/v2`, which moves on to `master` only for a full release; there is no separate release branch. Fork PRs opened into `master` are moved to `contributions` by `contributions.yml`, which also syncs that branch after every push to `master`; merge `contributions` into `snapshot/v2` by PR to ship them in a beta. Do not reintroduce `Fulminazzo/java-automatic-release` for the GitHub release step — its version-detection regex (`[0-9.]+(-SNAPSHOT)?`) silently truncates our `-<run_number>` suffix, which caused a real release failure.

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
