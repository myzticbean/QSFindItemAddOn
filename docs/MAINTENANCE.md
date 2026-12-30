# Maintenance runbook

How to do a dependency-maintenance pass on QSFindItemAddOn, and how releases go out (section 4). Last pass: 2026-12-22 (2.0.8.3). Update the table's "current" column every time you do a pass.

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
curl -s https://api.github.com/repos/Zrips/Residence/releases?per_page=3 | grep tag_name
```

`maven-metadata.xml` lists versions in publish order and its `<latest>`/`<release>` tags can be stale (FoliaLib's said 0.5.1 when 0.5.2 was out), so the script sorts the versions itself. Then cross-check each one against the human-facing page in the table below. A Maven repo can lag behind a release; EssentialsX 2.22.0 was on GitHub but not yet in `repo.essentialsx.net/releases` on 2026-12-07. Only bump to versions that actually resolve from the repo.

## 2. Dependency reference

All versions are in `pom.xml`, either as a `<properties>` entry (named below) or inline in the `<dependency>`/`<plugin>` block.

| Dependency | pom.xml | Current | Where to check for new versions | Changelog / API diff | Code that touches it | Gotchas |
|---|---|---|---|---|---|---|
| Paper API | `paper-api.version` | 26.3.build.277-stable | https://fill.papermc.io/v3/projects/paper (lists MC versions), https://repo.papermc.io/repository/maven-public/io/papermc/paper/paper-api/maven-metadata.xml | https://docs.papermc.io/paper/dev/ and https://github.com/PaperMC/Paper/releases | everywhere (provided) | Pick the newest **`-stable`** build of the newest released MC version; skip `-alpha` (RCs). `plugin.yml` `api-version: '26.1'` is the oldest supported server, not the compile target: don't raise it unless you deliberately drop old servers. Don't use anything 26.1.2 doesn't have. |
| QuickShop-Hikari | `qs-hikari.version` | 6.3.0.6 | https://modrinth.com/plugin/quickshop-hikari/versions, https://repo.codemc.io/#/ghost-chu/com/ghostchu/quickshop-hikari/ | Modrinth version pages; https://github.com/QuickShop-Community/QuickShop-Hikari/commits | `quickshop/impl/QSHikariAPIHandler`, `commands/quickshop/subcommands/FindItemCmdHikariImpl`, `listeners/ShopCreateEventListener`, `listeners/ShopDeleteEventListener` | Hard dependency. Watch threading changes (`Util.ensureThread`): 6.3.x made the cached stock/space read off-main-only and return 0 for unloaded chunks (#111). The `CommandHandler.onCommand/onTabComplete` overloads we implement are deprecated upstream, so check whether they've been removed. |
| EssentialsX | `essentialsx.version` | 2.21.2 | https://essentialsx.net/downloads, https://github.com/EssentialsX/Essentials/releases, https://repo.essentialsx.net/releases/net/essentialsx/EssentialsX/maven-metadata.xml | GitHub release notes | `dependencies/EssentialsXPlugin`, `utils/warp/EssentialWarpsUtil`, `scheduledtasks/Task15MinInterval` | The Maven repo lags behind GitHub releases. All transitive deps are excluded. |
| WorldGuard | `worldguard-bukkit.version` | 7.0.22 | https://modrinth.com/plugin/worldguard/versions, https://maven.enginehub.org/repo/com/sk89q/worldguard/worldguard-bukkit/maven-metadata.xml | https://github.com/EngineHub/WorldGuard/releases | `dependencies/WGPlugin`, `utils/warp/WGRegionUtils` | Newer WG builds only *run* on the newest MC, but the region API we use is stable, so compiling against the latest is fine. Ignore `7.1.0-SNAPSHOT`. Keep the long exclusion list. |
| PlayerWarps | `playerwarps-api.version` | 7.11.1 | https://www.spigotmc.org/resources/115286/history, https://repo.olziedev.com/com/olziedev/playerwarps-api/maven-metadata.xml | SpigotMC update tab | `dependencies/PlayerWarpsPlugin`, `listeners/PWPlayerWarp*EventListener`, `utils/warp/PlayerWarpsUtil`, `FoundShopsMenu` | The repo's `<latest>` is a stale `6.24.0-pre30`, so read the version list. |
| Residence | inline system-scope, `lib/Residence5.1.5.1.jar` | 5.1.5.1 | https://github.com/Zrips/Residence/releases, https://www.spigotmc.org/resources/residence.11480/ | GitHub releases | `dependencies/ResidencePlugin`, `utils/warp/ResidenceUtils`, `FoundShopsMenu` | It isn't on any Maven repo. Bumping means downloading the jar, replacing the file in `lib/`, and renaming `<systemPath>`/`<version>`. **Never delete `lib/`.** 6.x exists but was held back (see CHANGELOG). Only `ClaimedResidence` is used. |
| BentoBox | `bentobox.version` | 3.26.0 | https://modrinth.com/plugin/bentobox/versions, https://repo.codemc.io/repository/bentoboxworld/world/bentobox/bentobox/maven-metadata.xml | https://github.com/BentoBoxWorld/BentoBox/releases | `dependencies/BentoBoxPlugin` | Ignore `-SNAPSHOT`. |
| FoliaLib | inline | 0.5.2 | https://github.com/TechnicallyCoded/FoliaLib/releases, https://repo.tcoded.com/releases | GitHub releases | `FindItemAddOn` (scheduler), indirectly everything scheduled | It's shaded and relocated to `io.myzticbean.finditemaddon.shaded.folialib`. A bump can rename scheduler methods. |
| bStats | inline `bstats-bukkit` | 3.2.1 | Maven Central | https://github.com/Bastian/bstats-metrics/releases | `FindItemAddOn` | It's shaded and relocated to `...shaded.metrics`. |
| Jackson (2.x) | `jackson.version` (BOM) | 2.23.1 | Maven Central `com.fasterxml.jackson:jackson-bom` | https://github.com/FasterXML/jackson/wiki/Jackson-Releases | `utils/api/modrinth/*` | **Stay on 2.x.** Jackson 3 (`tools.jackson`) renames packages and is a migration, not a bump. |
| Gson | inline | 2.15.0 | Maven Central | https://github.com/google/gson/releases | `utils/json/*StorageUtil`, `PaginatedMenu` | It's shaded unrelocated, and Paper also ships Gson. |
| commons-lang3 | inline | 3.22.0 | Maven Central | https://commons.apache.org/proper/commons-lang/changes.html | many (`StringUtils`) | It's shaded unrelocated. |
| Lombok | inline **twice**: the dependency and `annotationProcessorPaths` | 1.18.48 | Maven Central | https://projectlombok.org/changelog | everywhere | Keep both entries in sync. New Java versions need a new Lombok. |
| JUnit Jupiter | inline | 6.1.3 | Maven Central | https://docs.junit.org/current/release-notes/ | `src/test` | Skip `-M`/`-RC`. |
| Mockito | inline | 5.25.0 | Maven Central | https://github.com/mockito/mockito/releases | `src/test` | It's loaded as a `-javaagent` via `maven-dependency-plugin:properties`. Tests that mock QS types need `FakeBukkit.install()`. |
| jetbrains annotations, jspecify, easysql-api | inline | 26.1.0 / 1.0.1 / 0.4.7 | Maven Central | n/a | annotations only | Low risk. |
| Maven plugins (compiler, dependency, surefire, shade, jar, resources) | inline `<plugin>` | 3.16.0 / 3.11.0 / 3.6.1 / 3.6.2 / 3.5.1 / 3.5.0 | Maven Central `org.apache.maven.plugins` | https://maven.apache.org/plugins/ | build | Skip `4.0.0-beta-*` (needs Maven 4). After a bump, check that `target/` holds exactly one `QSFindItemAddOn-*.jar`, because the release workflow globs `target/QSFindItemAddOn-*.jar`. Keep the jar plugin's `<outputDirectory>` lines **commented**. |

GriefPrevention was removed in this pass because nothing in `src/` imported it. If you add a GriefPrevention integration later, use `com.github.GriefPrevention:GriefPrevention` from JitPack (https://github.com/GriefPrevention/GriefPrevention/releases; its repository isn't in `pom.xml` any more) and add it to `plugin.yml` `softdepend`.

## 3. Checklist

1. **Branch.** Work on the current `snapshot/**` branch.
2. **Check versions** with the step 1 script, then confirm on each human-facing page in the table. Note anything that needs a major/package migration (Jackson 3, Maven 4 plugins) and hold it back.
3. **Read changelogs** for every bumped *runtime* dependency (QS-Hikari, Paper, integrations, FoliaLib). Look for removed or renamed methods, changed events, and threading changes.
4. **Bump** in `pom.xml`, plus the Lombok annotation-processor path and the Residence jar if needed.
5. **Build and test:** `C:\Data\apache-maven-3.9.15\bin\mvn.cmd clean package -Dmaven.compiler.showDeprecation=true`
   - Fix compile errors and test failures.
   - Diff the deprecation warnings against the previous pom (`git show HEAD:pom.xml > pom.base.xml`, build with `-f pom.base.xml`, compare, then delete `pom.base.xml`) so you only chase *new* ones.
   - `ls target/*.jar` should show one `QSFindItemAddOn-dev-snapshot.jar` and one `original-...jar`.
6. **Check `plugin.yml`.** `api-version` stays the minimum MC version supported. `softdepend` has to match the integrations in `dependencies/`.
7. **Smoke-test on a real server.** Do both Paper and Folia if a release targets Folia. Use the latest QS-Hikari, plus EssentialsX, WorldGuard, PlayerWarps, Residence and BentoBox where you can.
   - **Automated:** after the build, run `npm ci` once in `smoke-test/`, then `node run.mjs --accept-eula all` for Paper and `node run.mjs --accept-eula --folia regression` for Folia. Both must exit with 0. They cover the list below except PlayerWarps, which needs your own jar (see `smoke-test/README.md`). Check by hand only what they skip.
   - Startup log: no stack traces; each integration logs as found.
   - `/finditem TO_BUY diamond`, `/finditem TO_SELL diamond`, `/finditem TO_BUY *`: the GUI opens, pagination works, and the last page isn't empty.
   - Click a result: teleport works (and so does the nearest-warp lore when a warp plugin is present).
   - `/finditem hideshop` / `revealshop` on your own shop, and as an admin on someone else's.
   - `/qs finditem TO_BUY diamond` (the QS subcommand).
   - `/fiadmin reload`. Then restart and confirm `shops.json` persisted.
   - Create and delete a shop at runtime, then search again (cache sync).
8. **Update `CHANGELOG.md`.** If the version in the top heading is already out, add a new `## Release` section above it.
9. **Update this file's "current" column** and the "Last pass" date.
10. **Commit and open a pull request** into `snapshot/v2`.

## 4. Releases

**Merging is the approval, a timer does the rest.** Nobody types a version number into a workflow, and there is nothing to click.

| When | What goes out |
|---|---|
| Thursday 15:07 UTC | a beta like `2.1.0.0-snapshot-1`, if `snapshot/v2` has new commits that aren't merged into `master` yet |
| Sunday 15:07 UTC | the full release, like `2.1.0.0-release`, if `master` holds a version that isn't out yet. Otherwise the same beta check as on Thursday |

Nothing new means nothing goes out, and the run ends green and says why.

### What you do
- **Starting a version:** write its heading on top of `CHANGELOG.md`, `## Release 2.1.0.0`. That is the only place with a version number, `pom.xml` stays at `dev-snapshot`. The text below the heading becomes the release notes word for word.
- **Beta:** merge into `snapshot/v2`. That's all.
- **Full release:** merge `snapshot/v2` into `master` before Sunday. One version at a time: the next one can go in once this one is out.
- **Sooner than Sunday:** Actions > Release > Run workflow, with `what` on `release` or `beta`. Tick `dry_run` to only see what would go out.
- **An urgent fix while `snapshot/v2` holds a version that isn't ready:** cut a branch `snapshot/<version>` from `master`, merge it into `master` with a pull request, then run the workflow by hand with `release`.
- **A version that changes workflow files gets no betas.** GitHub doesn't let a workflow tag a commit whose workflow files differ from `master`'s, so the beta stops with an error until that version is merged into `master`. Best keep those changes for small versions.

### What happens then
`.github/workflows/release.yml` is the only place that publishes:
1. `.github/version.mjs` picks the version from `CHANGELOG.md` and the tags. Betas are counted per version, so each one starts again at `-snapshot-1`.
2. The jar is built with that version. If the `plugin.yml` inside says something else, the run stops: the update message in game compares exactly this number with Modrinth's.
3. `run.mjs all` on Paper and `run.mjs --folia regression` play through that same jar, on the newest server and QuickShop. If a test fails, nothing goes out, GitHub emails you, and the next start tries again.
4. It goes to Modrinth (project `asp13ugE`, token in the environment `MODRINTH-AUTO`), for the Minecraft versions in `.github/minecraft-versions.txt`. Add one there only after `node run.mjs --accept-eula --mc=<version> smoke` passes.
5. The GitHub release and its tag come last. The tag means "this one is out", so a run that stopped halfway can simply be started again. What is already on Modrinth isn't uploaded twice.
6. After a full release the wiki is rebuilt from `docs/wiki/`, `CHANGELOG.md` and `sample-config.yml`. Edits made on the GitHub wiki itself are overwritten, so change the pages here.

### The check on pull requests
"Version" (`version.yml`) runs on every pull request into `snapshot/v2` and `master`, also if only text changed, and its message says what to do. It fails if
- the plugin changed (`src/main` or `pom.xml`), but the top heading of `CHANGELOG.md` is already released or lower than the last release,
- someone wrote a version into `pom.xml`,
- `master` still holds another version that waits for Sunday. It would never go out.

Its rules and the picking are tested with `node --test .github/version.test.mjs`.

The build and the server tests (`maven.yml`) are skipped if a pull request only changes text. So never make one of them a required check: GitHub would wait forever for a skipped one.

### The timer
A small Cloudflare Worker in `.github/release-timer/` starts the workflow, because GitHub's own timer can be hours late or skip a run.
- **After a change in that folder has reached `master`,** run `npx wrangler deploy` there. Until then Cloudflare keeps running the old one.
- **Nothing started?** Most likely its GitHub token has expired. `wrangler.toml` explains how to replace it, and Cloudflare's logs show the exact error. Meanwhile, run the workflow by hand with `sunday`.

### Once, for 2.0.10.0
The release process above replaces the one with drafts and approvals (`publish-release.yml` and `modrinth-release.yml`).
1. Before merging 2.0.10.0 into `master`, no draft release may be waiting on GitHub any more: nothing would publish it.
2. **On the day 2.0.10.0 is merged into `master`,** run `npx wrangler deploy` in `.github/release-timer/`. Until then Cloudflare calls a workflow that no longer exists, and nothing goes out on Sunday. The token stays stored.
3. Run Release by hand with `sunday` and `dry_run`: it should show `2.0.10.0-release`.
4. After "Version" has run once, make it a required check in the rules for `master` and `snapshot/v2`.
5. The environment `MODRINTH` isn't used any more and can be deleted. `MODRINTH-AUTO` stays.
