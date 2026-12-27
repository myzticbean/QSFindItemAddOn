# Dependency maintenance runbook

How to do a dependency-maintenance pass on QSFindItemAddOn. Last run: 2026-12-22 (2.0.8.3-SNAPSHOT). Update the table's "current" column every time you do a pass.

## 1. Check for new versions

Most dependencies publish a `maven-metadata.xml`, so one script checks them all. Run it from Git Bash:

```bash
v(){ curl -s "$1/$(echo $2|cut -d: -f1|tr . /)/$(echo $2|cut -d: -f2)/maven-metadata.xml" \
  | grep -oE "<version>[^<]+" | sed 's/<version>//' | grep -Ev "${3:-^$}" | sort -V | tail -5 | tr '\n' ' '; echo " <- $2"; }
C=https://repo.maven.apache.org/maven2
NOPRE="alpha|beta|rc|-M[0-9]|RC|SNAPSHOT|pre"
v https://repo.papermc.io/repository/maven-public io.papermc.paper:paper-api "$NOPRE"
v https://repo.codemc.io/repository/ghost-chu com.ghostchu:quickshop-hikari "$NOPRE"
v https://repo.essentialsx.net/releases net.essentialsx:EssentialsX "$NOPRE"
v https://maven.enginehub.org/repo com.sk89q.worldguard:worldguard-bukkit "$NOPRE"
v https://repo.olziedev.com com.olziedev:playerwarps-api "$NOPRE"
v https://repo.codemc.io/repository/bentoboxworld world.bentobox:bentobox "$NOPRE"
v https://repo.tcoded.com/releases com.tcoded:FoliaLib "$NOPRE"
for d in org.bstats:bstats-bukkit com.fasterxml.jackson:jackson-bom org.projectlombok:lombok \
  org.junit.jupiter:junit-jupiter org.mockito:mockito-core com.google.code.gson:gson \
  org.jetbrains:annotations org.apache.commons:commons-lang3 org.jspecify:jspecify \
  org.apache.maven.plugins:maven-{compiler,dependency,surefire,shade,jar,resources}-plugin; do v $C $d "$NOPRE"; done
curl -s https://jitpack.io/api/builds/com.github.KodySimpson/SimpAPI/latest | grep '"version"'
curl -s https://api.github.com/repos/Zrips/Residence/releases?per_page=3 | grep tag_name
```

`maven-metadata.xml` lists versions in publish order and its `<latest>`/`<release>` tags can be stale (FoliaLib's said 0.5.1 when 0.5.2 was out), so the script sorts the versions itself. Then cross-check each one against the human-facing page in the table below. A Maven repo can lag behind a release; EssentialsX 2.22.0 was on GitHub but not yet in `repo.essentialsx.net/releases` on 2026-12-07. Only bump to versions that actually resolve from the repo.

## 2. Dependency reference

All versions are in `pom.xml`, either as a `<properties>` entry (named below) or inline in the `<dependency>`/`<plugin>` block.

| Dependency | pom.xml | Current | Where to check for new versions | Changelog / API diff | Code that touches it | Gotchas |
|---|---|---|---|---|---|---|
| Paper API | `paper-api.version` | 26.3.build.277-stable | https://fill.papermc.io/v3/projects/paper (lists MC versions), https://repo.papermc.io/repository/maven-public/io/papermc/paper/paper-api/maven-metadata.xml | https://docs.papermc.io/paper/dev/ and https://github.com/PaperMC/Paper/releases | everywhere (provided) | Pick the newest **`-stable`** build of the newest released MC version; skip `-alpha` (RCs). `plugin.yml` `api-version: 1.20` is the minimum supported server, not the compile target: don't raise it unless you deliberately drop old servers. |
| QuickShop-Hikari | `qs-hikari.version` | 6.3.0.6 | https://modrinth.com/plugin/quickshop-hikari/versions, https://repo.codemc.io/#/ghost-chu/com/ghostchu/quickshop-hikari/ | Modrinth version pages; https://github.com/QuickShop-Community/QuickShop-Hikari/commits | `quickshop/impl/QSHikariAPIHandler`, `commands/quickshop/subcommands/FindItemCmdHikariImpl`, `listeners/ShopCreateEventListener`, `listeners/ShopDeleteEventListener` | Hard dependency. Watch threading changes (`Util.ensureThread`): 6.3.x made the cached stock/space read off-main-only and return 0 for unloaded chunks (#111). The `CommandHandler.onCommand/onTabComplete` overloads we implement are deprecated upstream, so check whether they've been removed. |
| QuickShop (Reremake) | inline `org.maxgamer:QuickShop` 5.1.2.5 | 5.1.2.5 | n/a, abandoned | n/a | `QSReremakeAPIHandler`, `FindItemCmdReremakeImpl`, `utils/json/HiddenShopStorageUtil` (pre-2.0 migration) | Don't bump. It's kept only for the legacy migration and the dead Reremake handler. |
| EssentialsX | `essentialsx.version` | 2.21.2 | https://essentialsx.net/downloads, https://github.com/EssentialsX/Essentials/releases, https://repo.essentialsx.net/releases/net/essentialsx/EssentialsX/maven-metadata.xml | GitHub release notes | `dependencies/EssentialsXPlugin`, `utils/warp/EssentialWarpsUtil`, `scheduledtasks/Task15MinInterval` | The Maven repo lags behind GitHub releases. All transitive deps are excluded. |
| WorldGuard | `worldguard-bukkit.version` | 7.0.22 | https://modrinth.com/plugin/worldguard/versions, https://maven.enginehub.org/repo/com/sk89q/worldguard/worldguard-bukkit/maven-metadata.xml | https://github.com/EngineHub/WorldGuard/releases | `dependencies/WGPlugin`, `utils/warp/WGRegionUtils` | Newer WG builds only *run* on the newest MC, but the region API we use is stable, so compiling against the latest is fine. Ignore `7.1.0-SNAPSHOT`. Keep the long exclusion list. |
| PlayerWarps | `playerwarps-api-new` | 7.11.1 | https://www.spigotmc.org/resources/115286/history, https://repo.olziedev.com/com/olziedev/playerwarps-api/maven-metadata.xml | SpigotMC update tab | `dependencies/PlayerWarpsPlugin`, `dependencies/PWarpPlugin`, `listeners/PWPlayerWarp*EventListener`, `utils/warp/PlayerWarpsUtil`, `FoundShopsMenu` | The repo's `<latest>` is a stale `6.24.0-pre30`, so read the version list. `playerwarps-api-old` (6.30.0) is commented out, so leave it. |
| Residence | inline system-scope, `lib/Residence5.1.5.1.jar` | 5.1.5.1 | https://github.com/Zrips/Residence/releases, https://www.spigotmc.org/resources/residence.11480/ | GitHub releases | `dependencies/ResidencePlugin`, `utils/warp/ResidenceUtils`, `FoundShopsMenu` | It isn't on any Maven repo. Bumping means downloading the jar, replacing the file in `lib/`, and renaming `<systemPath>`/`<version>`. **Never delete `lib/`.** 6.x exists but was held back (see CHANGELOG). Only `ClaimedResidence` is used. |
| BentoBox | `bentobox.version` | 3.26.0 | https://modrinth.com/plugin/bentobox/versions, https://repo.codemc.io/repository/bentoboxworld/world/bentobox/bentobox/maven-metadata.xml | https://github.com/BentoBoxWorld/BentoBox/releases | `dependencies/BentoBoxPlugin` | Ignore `-SNAPSHOT`. |
| FoliaLib | inline | 0.5.2 | https://github.com/TechnicallyCoded/FoliaLib/releases, https://repo.tcoded.com/releases | GitHub releases | `FindItemAddOn` (scheduler), indirectly everything scheduled | It's shaded and relocated to `io.myzticbean.finditemaddon.shaded.folialib`. A bump can rename scheduler methods. |
| bStats | inline `bstats-bukkit` | 3.2.1 | Maven Central | https://github.com/Bastian/bstats-metrics/releases | `FindItemAddOn` | It's shaded and relocated to `...shaded.metrics`. |
| SimpAPI | inline `com.github.KodySimpson:SimpAPI` | 4.6.1 | https://jitpack.io/#KodySimpson/SimpAPI | upstream repo (moved; follow the JitPack link) | `commands/simpapi/*`, menus, `ColorTranslator` users | It's shaded but not relocated. It hasn't changed in years. |
| Jackson (2.x) | `jackson.version` (BOM) | 2.23.1 | Maven Central `com.fasterxml.jackson:jackson-bom` | https://github.com/FasterXML/jackson/wiki/Jackson-Releases | `utils/api/modrinth/*` | **Stay on 2.x.** Jackson 3 (`tools.jackson`) renames packages and is a migration, not a bump. |
| Gson | inline | 2.15.0 | Maven Central | https://github.com/google/gson/releases | `utils/json/*StorageUtil`, `PaginatedMenu` | It's shaded unrelocated, and Paper also ships Gson. |
| commons-lang3 | inline | 3.22.0 | Maven Central | https://commons.apache.org/proper/commons-lang/changes.html | many (`StringUtils`) | `StringUtils.containsIgnoreCase` has been deprecated since 3.18 (switch to `Strings.CI.contains`). It's shaded unrelocated. |
| Lombok | inline **twice**: the dependency and `annotationProcessorPaths` | 1.18.48 | Maven Central | https://projectlombok.org/changelog | everywhere | Keep both entries in sync. New Java versions need a new Lombok. |
| JUnit Jupiter | inline | 6.1.3 | Maven Central | https://docs.junit.org/current/release-notes/ | `src/test` | Skip `-M`/`-RC`. |
| Mockito | inline | 5.25.0 | Maven Central | https://github.com/mockito/mockito/releases | `src/test` | It's loaded as a `-javaagent` via `maven-dependency-plugin:properties`. Tests that mock QS types need `FakeBukkit.install()`. |
| jetbrains annotations, jspecify, easysql-api | inline | 26.1.0 / 1.0.1 / 0.4.7 | Maven Central | n/a | annotations only | Low risk. |
| Maven plugins (compiler, dependency, surefire, shade, jar, resources) | inline `<plugin>` | 3.16.0 / 3.11.0 / 3.6.1 / 3.6.2 / 3.5.1 / 3.5.0 | Maven Central `org.apache.maven.plugins` | https://maven.apache.org/plugins/ | build | Skip `4.0.0-beta-*` (needs Maven 4). After a bump, check that `target/` holds exactly one `QSFindItemAddOn-*.jar`, because the release workflow globs `target/QSFindItemAddOn-*.jar`. Keep the jar plugin's `<outputDirectory>` lines **commented**. |

GriefPrevention was removed in this pass because nothing in `src/` imported it. If you add a GriefPrevention integration later, use `com.github.GriefPrevention:GriefPrevention` from JitPack (https://github.com/GriefPrevention/GriefPrevention/releases) and add it to `plugin.yml` `softdepend`.

## 3. Checklist

1. **Branch.** Work on the current `snapshot/**` branch.
2. **Check versions** with the step 1 script, then confirm on each human-facing page in the table. Note anything that needs a major/package migration (Jackson 3, Maven 4 plugins) and hold it back.
3. **Read changelogs** for every bumped *runtime* dependency (QS-Hikari, Paper, integrations, FoliaLib). Look for removed or renamed methods, changed events, and threading changes.
4. **Bump** in `pom.xml`, plus the Lombok annotation-processor path and the Residence jar if needed.
5. **Build and test:** `C:\Data\apache-maven-3.9.15\bin\mvn.cmd clean package -Dmaven.compiler.showDeprecation=true`
   - Fix compile errors and test failures.
   - Diff the deprecation warnings against the previous pom (`git show HEAD:pom.xml > pom.base.xml`, build with `-f pom.base.xml`, compare, then delete `pom.base.xml`) so you only chase *new* ones.
   - `ls target/*.jar` should show one `QSFindItemAddOn-<ver>.jar` and one `original-...jar`.
6. **Check `plugin.yml`.** `api-version` stays the minimum MC version supported. `softdepend` has to match the integrations in `dependencies/`.
7. **Smoke-test on a real server.** Do both Paper and Folia if a release targets Folia. Use the latest QS-Hikari, plus EssentialsX, WorldGuard, PlayerWarps, Residence and BentoBox where you can.
   - **Automated:** after the build, run `npm ci` once in `smoke-test/`, then `node run.mjs --accept-eula all` (Paper smoke and regression) and `node run.mjs --accept-eula --folia smoke`. Both must exit with 0. They cover the list below except PlayerWarps, which needs your own jar (see `smoke-test/README.md`). Check by hand only what they skip.
   - Startup log: no stack traces; each integration logs as found.
   - `/finditem TO_BUY diamond`, `/finditem TO_SELL diamond`, `/finditem TO_BUY *`: the GUI opens, pagination works, and the last page isn't empty.
   - Click a result: teleport works (and so does the nearest-warp lore when a warp plugin is present).
   - `/finditem hideshop` / `revealshop` on your own shop, and as an admin on someone else's.
   - `/qs finditem TO_BUY diamond` (the QS subcommand).
   - `/fiadmin reload`. Then restart and confirm `shops.json` persisted.
   - Create and delete a shop at runtime, then search again (cache sync).
8. **Update `CHANGELOG.md`** with a new or extended top `## ` section. Its text becomes the GitHub and Modrinth release notes verbatim.
9. **Update this file's "current" column** and the "Last run" date.
10. **Commit, then release.** Both kinds run the `publish-release` workflow, which tags the commit it ran on.
    - **Beta:** run it from the `snapshot/**` branch with `release_type: snapshot`.
    - **Full release:** change the `pom.xml` version to `-RELEASE` on the `snapshot/**` branch, merge that branch into `master` with a pull request, then run it from `master` with `release_type: release`. `master` only ever holds full releases.

    Then approve the `MODRINTH` step. From here `modrinth-release.yml` takes over:
    - A **full release** waits as a draft on GitHub. On Sunday at 15:07 UTC the oldest one waiting is tested on the newest Paper and QuickShop and goes out. If a test fails, nothing is published, it stays in line, and GitHub emails you.
    - Can't wait for Sunday, for example with a fix for something broken? Write `now` in the approval comment.
    - A **beta** goes out as soon as you approve it.
    - After a full release the wiki is rebuilt from `docs/wiki/`, `CHANGELOG.md` and `sample-config.yml`. Edits made on the GitHub wiki itself are overwritten, so change the pages here.
    - To see what is next without publishing anything: Actions > Modrinth Release > Run workflow, with `dry_run` ticked.
    - The Sunday start comes from a small Cloudflare Worker in `.github/release-timer/`. Nothing started? Most likely its GitHub token has expired: `wrangler.toml` there explains how to replace it, and Cloudflare's logs show the exact error. Meanwhile, run Modrinth Release by hand and leave the tag empty.
    - Changed your mind? Delete the draft on GitHub, and its tag too if you want to use the same version number again.

    Check that the GitHub release and Modrinth version both show up with the right version string.
