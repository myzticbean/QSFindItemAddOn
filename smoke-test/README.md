# Smoke and regression tests

Boots a throwaway Minecraft server on your machine, installs **the jar you just built in `target/`**, and lets
[Mineflayer](https://github.com/PrismarineJS/mineflayer) bots play through the plugin's features.

| Suite | Server | Time* |
|---|---|---|
| `smoke` | Paper or Folia, QuickShop-Hikari, EssentialsX (economy) | about 1 min |
| `regression` | Paper or Folia, the above plus WorldGuard, Residence, BentoBox (BSkyBlock) and LuckPerms; switches configs and restarts once | about 3.5 min |
| `outdated` | Paper with QuickShop-Hikari 6.2.0.11, which is too old: the plugin has to say so and switch itself off | under 1 min |
| `all` | all three, side by side | about 3.5 min |

\* On a 24-thread desktop with downloads cached. The first run also downloads the server and plugins.

## Run

Needs Java 25, Node 22+ and about 7 GB of free memory for `all`.

```powershell
mvn clean package
```
```powershell
cd smoke-test
```
```powershell
npm ci
```
```powershell
node run.mjs --accept-eula all
```

| Option | |
|---|---|
| `smoke` / `regression` / `outdated` / `all` | which suite (default `smoke`) |
| `showcase` | a server for taking pictures, see below |
| `--accept-eula` | required: you accept the [Minecraft EULA](https://aka.ms/MinecraftEULA) for the throwaway server |
| `--filter=text` | only run tests whose name contains the text (setup always runs) |
| `--mc=26.3` | pin the Minecraft version (default: newest with a stable build) |
| `--qs=6.3.0.0` | pin the QuickShop-Hikari version (default: newest release for that Minecraft version) |
| `--watch` | see through the bots' eyes in your browser, see below |
| `--keep` | keep the `.server-*` folder for inspection |
| `--folia` | Folia instead of Paper. The BentoBox tests are skipped, because BentoBox has no Folia build |

Exit code: 0 = nothing failed, 1 = something failed, 2 = wrong arguments. The full server output is in `server-<suite>.log`.

## Watch the bots

Want to see what the bots are up to? Install the viewer once (`npm ci` leaves it out, and also removes it again):

```powershell
npm install --no-save https://github.com/myzticbean/prismarine-viewer/releases/download/v1.33.0-qsfinditem.1/prismarine-viewer-1.33.0-qsfinditem.1.tgz
```
```powershell
node run.mjs --accept-eula --watch regression
```

When the bots join, the run prints one link per bot, `http://127.0.0.1:3007` for the first. Open them in your browser and
you look through that bot's eyes. The bots wait up to a minute for you to open one. The pages stay open while the server
restarts, and close when the run ends. To follow both bots, put the pages side by side in two windows: your browser
pauses a tab you can't see.

You see the shops with their signs, the chat, and every menu with the lore of its items next to it. The bots click faster
than you can read, so a menu stays for 3 seconds, or as long as your mouse is on it. If the bots get too far ahead, the
page skips a few menus. Hover over an item to see its lore if it didn't fit next to the menu.

The viewer is [a fork of prismarine-viewer](https://github.com/myzticbean/prismarine-viewer/tree/feature/qsfinditem),
because the original can't draw signs, menus or chat. It only knows Minecraft 26.1, the version the bots speak
(`MC_PROTOCOL` in `harness.mjs`). When the bots move to a newer one, the fork needs a new build too.

## Pictures for the wiki

```powershell
node run.mjs --accept-eula showcase
```

This starts a server with good-looking shops and leaves it open. It prints which command to run for each picture and
what to call the file. Join `127.0.0.1:25569` with your own game, take the pictures, put them in `docs/wiki/images/`
and type `/stop`. It isn't part of `all`, because it waits for you.

## Reading the report

- **PASS / FAIL**: as usual.
- **KNOWN**: a plugin bug we already know about, still there. Does not fail the run.
- **FIXED**: a known bug whose test passes now. Change its `knownBug(...)` to `test(...)` in `regression.mjs`.
- **SKIP**: could not run here, with the reason.

The run also fails if the plugin logs an error or a stack trace goes through its code.

## On GitHub

`.github/workflows/maven.yml` runs `regression` on Paper and on Folia, `outdated`, and `smoke` with the oldest supported
QuickShop-Hikari on every pull request into `master`, `snapshot/v2` and `contributions`,
unless it only changes text. If one fails, its server log is attached to the run. Before a release goes out, `release.yml`
runs `all` on Paper and `regression` on Folia with that exact jar.

To run them by hand: Actions > Maven Build > Run workflow, then pick any branch that contains `smoke-test/`.

## PlayerWarps

It is not downloaded automatically: no public download was found for the Olzie plugin whose API we use. Put your own
jar in `smoke-test/extra-plugins/` (git-ignored) and the PlayerWarps test runs instead of being skipped. That one
test has never been run, so expect to adjust its `/pw set` command.

## Good to know

- `essentialsx` provides the economy QuickShop needs, `vaultunlocked` connects them. `viaversion` and `viabackwards`
  let the bots (Minecraft 26.1) join newer servers. ProtocolLib is not needed.
- EssentialsX itself doesn't run on Folia, so `--folia` uses [Essentials-Folia](https://github.com/Euphillya/Essentials-Folia),
  an unofficial fork. `server.mjs` pins one build with its checksum (`ESSENTIALS_FOLIA`). If it stops working on a newer
  Minecraft, put in a newer build.
- Downloads come from PaperMC and Modrinth and are checked against their published hashes. Residence and CMILib
  come from the author's site (zrips.net), which publishes none.
- Each config variant starts from the shipped `config.yml`, so variants cannot affect each other.
- `/searchitem` is only tested in `smoke`: WorldEdit has a command of the same name that wins over our alias.
- Not covered: the update checker, the 15-minute refresh, custom model data, locked player warps.
- `outdated` ignores one error in the log: the line about QuickShop being too old, because that is the point.
- `.github/minecraft-versions.txt` lists the Minecraft versions a release is offered for on Modrinth. Add one only after
  `node run.mjs --accept-eula --mc=<version> smoke` passes.
- Ports 25578, 25579, 25588, 25589, 25598 and 25599 must be free (`showcase`: 25568 and 25569), and 3007 and up with `--watch`. If you kill the runner from Task Manager, also end its `java` process.
