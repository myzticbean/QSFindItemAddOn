# Shop Search AddOn for QuickShop

An unofficial add-on for [QuickShop-Hikari](https://modrinth.com/plugin/quickshop-hikari). It gives your players a `/finditem` command that searches every shop on the server at once, so nobody has to walk around hoping to spot the right sign.

![ModrinthAvailableFor](https://img.shields.io/badge/dynamic/json?label=Minecraft%20Java%20Edition:&color=4bab62&query=version&url=https://api.blueish.dev/api/minecraft/version?id=asp13ugE)
![Ver](https://img.shields.io/spiget/version/95104?label=Latest%20Spigot%20Version)
![Build Status](https://github.com/myzticbean/QSFindItemAddOn/actions/workflows/maven.yml/badge.svg?branch=master)

## Where to look

- **[Commands](Commands)**: everything you and your players can type
- **[Permissions](Permissions)**: who can do what, and how to change it
- **[Sample config.yml](Sample-config.yml)**: every setting, explained
- **Changelogs**: what changed in each version, in the sidebar

## What it does

A player types `/finditem TO_BUY diamond`, and a menu opens with every shop that sells diamonds: price, stock, owner and location, with a click to teleport there if you allow it. `/finditem TO_SELL diamond` does the same for shops that buy them.

## Getting started

1. Install [QuickShop-Hikari](https://modrinth.com/plugin/quickshop-hikari) and [Vault](https://www.spigotmc.org/resources/34315/) with an economy plugin.
2. Drop the plugin jar into your server's `plugins` folder.
3. Restart the server. Your `config.yml` is created for you.
4. Join and try `/finditem TO_BUY *` to see every shop that sells something.

That's all you need. When you feel like tuning things, the [sample config](Sample-config.yml) walks you through every setting.

## Requirements

- [QuickShop-Hikari](https://modrinth.com/plugin/quickshop-hikari) 6.3.0.0 or newer
- [Vault](https://www.spigotmc.org/resources/34315/) with an economy plugin
- Paper 26.1 or newer (Folia works too). Still on an older Minecraft version? Stay on 2.0.9.0
- Java 25

Still on QuickShop Reremake? Sorry, it's no longer supported. You'd need to move to QuickShop-Hikari first.

## Features

**Search**
- By item type or by part of an item's name, with tab completion
- Custom items are told apart by their custom model data, not lumped in with the plain item
- Enchantments, potion effects and custom potion colours show up right in the results
- Shops that are out of stock are skipped, so nobody makes the trip for nothing
- On a big server you can limit results to shops nearby (`shop-search-max-distance`)
- You can search loaded chunks only, which is lighter on the server (`search-loaded-shops-only`)

**Privacy**
- Shop owners can take their own shop out of the results with `/finditem hideshop` and bring it back with `/finditem revealshop`

**Getting to the shop**
- Teleport straight to the shop, with an optional delay and a check that the landing spot is safe
- Or send players to the nearest PlayerWarps, EssentialsX or Residence spot instead
- Or run your own commands on click, if you use another teleport plugin

**Make it yours**
- Messages, menu title, buttons, item lore and command aliases are all in `config.yml`, and hex colours work everywhere
- Big prices can be shortened: `$10,210,100` becomes `$10.21M`
- Show how often a shop was visited with the `{SHOP_VISITS}` placeholder

**Keep things tidy**
- Leave out whole worlds, or items nobody should be selling, like command blocks

## Works well with

You don't need any of these. If you have them, the plugin finds them by itself, and you choose which one to use in `config.yml`.

- **[PlayerWarps](https://www.spigotmc.org/resources/66692/)** and **EssentialsX warps**: show the warp nearest to each shop. Essentials warps are refreshed every 15 minutes to keep searches fast, so run `/finditemadmin reload` if you just added one and don't want to wait.
- **WorldGuard**: shows the region a shop is in. If regions overlap, the one with the highest priority wins.
- **Residence**: shows the residence a shop is in, subzones included if you like.
- **BentoBox**: leaves out shops on locked islands.

## Something not working?

Please [open an issue](https://github.com/myzticbean/QSFindItemAddOn/issues) and write down what you did, what you expected and what happened instead. Your server log helps a lot. You can also see there what's being worked on.

Want to help build it? [Here's how](https://github.com/myzticbean/QSFindItemAddOn/blob/master/CONTRIBUTING.md).

## What it looks like

**Searching for an item**

![Typing /finditem](https://cdn.modrinth.com/data/asp13ugE/images/bb37966809c9d7ab3201988ef58b2060688584f3.png)
![The search results](https://cdn.modrinth.com/data/asp13ugE/images/878e9b703343a65c963d790d875ad5dbe6ac309d.png)

**Several pages of results**

![Search results with page buttons](https://cdn.modrinth.com/data/asp13ugE/images/33cb7d96cabb709bc630685c9e6fdc1b9cd7b3bb.png)

**Enchantments**

![An enchanted item in the results](https://cdn.modrinth.com/data/asp13ugE/images/8ac5643bc042b897e549400e29186d87024b3a71.png)

**Potion colours and effects**

![Potions in the results](https://cdn.modrinth.com/data/asp13ugE/images/786ce10d42c5e92cbbd12b7f1ee81011796acbe0.png)

**Custom names and lore**

![A renamed item in the results](https://cdn.modrinth.com/data/asp13ugE/images/0c30b767bfc9df1f4a79afef677c0fc262fa62c5.png)

## Who uses it

The plugin counts servers with bStats, which shows which versions are worth supporting. Nothing personal is collected.

[![bStats](https://bstats.org/signatures/bukkit/QSFindItemAddOn.svg)](https://bstats.org/plugin/bukkit/QSFindItemAddOn/12382)
