/**
 * QSFindItemAddOn: A Minecraft add-on plugin for QuickShop-Hikari on Paper servers.
 * Copyright (C) 2021  myzticbean
 * <p>
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 * <p>
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 * <p>
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */
package io.myzticbean.finditemaddon.commands;

import io.myzticbean.finditemaddon.FindItemAddOn;
import io.myzticbean.finditemaddon.config.ConfigProvider;
import io.myzticbean.finditemaddon.handlers.command.CmdExecutorHandler;
import io.myzticbean.finditemaddon.models.enums.PlayerPermsEnum;
import io.myzticbean.finditemaddon.utils.Text;
import io.papermc.paper.command.brigadier.BasicCommand;
import io.papermc.paper.command.brigadier.CommandSourceStack;
import org.apache.commons.lang3.StringUtils;
import org.bukkit.Material;
import org.bukkit.command.CommandSender;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.function.BiConsumer;
import java.util.function.Supplier;
import java.util.stream.Stream;

/**
 * {@code /finditem} and {@code /finditemadmin}: finds out what was typed, helps with typing it and
 * shows the list of commands. The actual work, and saying no, is up to {@link CmdExecutorHandler}.
 * <p>
 * The subcommands are put together again on every use. That costs next to nothing, and a changed
 * name or blacklist works right after {@code /finditemadmin reload}.
 */
public final class FindItemCommand implements BasicCommand {

    private static final List<String> DEFAULT_ALIASES = List.of("shopsearch", "searchshop", "searchitem");

    private final boolean admin;
    private final List<String> aliases;
    private final Supplier<List<SubCommand>> subCommands;

    private FindItemCommand(boolean admin, List<String> aliases, Supplier<List<SubCommand>> subCommands) {
        this.admin = admin;
        this.aliases = aliases;
        this.subCommands = subCommands;
    }

    /** {@code /finditem}, also reachable as {@code /qs finditem}. */
    public static FindItemCommand player(CmdExecutorHandler executor) {
        return new FindItemCommand(false, aliases(config().FIND_ITEM_COMMAND_ALIAS), () -> playerCommands(executor));
    }

    /** {@code /finditemadmin}. */
    public static FindItemCommand admin(CmdExecutorHandler executor) {
        return new FindItemCommand(true, List.of("fiadmin"), () -> List.of(
                new SubCommand("reload", "", "Reloads config.yml", PlayerPermsEnum.FINDITEM_RELOAD,
                        (sender, args) -> executor.handlePluginReload(sender), Stream::empty),
                new SubCommand("debug-mode", "{enable | disable}", "Enables / disables debug mode", PlayerPermsEnum.FINDITEM_ADMIN,
                        executor::handleDebugMode, () -> Stream.of("enable", "disable"))));
    }

    /**
     * The aliases to register. Empty ones and ones with a space can't be typed as a command, so they are skipped.
     *
     * @param configured {@code command-alias} from the config. Null or empty stands for the default aliases.
     */
    public static List<String> aliases(List<String> configured) {
        if(configured == null || configured.isEmpty()) {
            return DEFAULT_ALIASES;
        }
        return configured.stream()
                .filter(alias -> !StringUtils.isBlank(alias) && !alias.contains(" "))
                .map(alias -> alias.toLowerCase(Locale.ROOT))
                .toList();
    }

    private static List<SubCommand> playerCommands(CmdExecutorHandler executor) {
        ConfigProvider config = config();
        List<SubCommand> commands = new ArrayList<>();
        commands.add(new SubCommand(name(config.FIND_ITEM_TO_SELL_AUTOCOMPLETE, "TO_SELL"), "{item type | item name}",
                "Find shops that buy an item, so you can sell it", PlayerPermsEnum.FINDITEM_USE, search(executor, false), FindItemCommand::items));
        commands.add(new SubCommand(name(config.FIND_ITEM_TO_BUY_AUTOCOMPLETE, "TO_BUY"), "{item type | item name}",
                "Find shops that sell an item, so you can buy it", PlayerPermsEnum.FINDITEM_USE, search(executor, true), FindItemCommand::items));
        if(!config.FIND_ITEM_CMD_REMOVE_HIDE_REVEAL_SUBCMDS) {
            commands.add(new SubCommand(name(config.FIND_ITEM_HIDESHOP_AUTOCOMPLETE, "hideshop"), "",
                    "Run this command while looking at the shop you wish to hide and it will no longer appear in searches",
                    PlayerPermsEnum.FINDITEM_HIDESHOP, (sender, args) -> executor.handleHideShop(sender), Stream::empty));
            commands.add(new SubCommand(name(config.FIND_ITEM_REVEALSHOP_AUTOCOMPLETE, "revealshop"), "",
                    "Run this command while looking at a hidden shop to make it public again",
                    PlayerPermsEnum.FINDITEM_HIDESHOP, (sender, args) -> executor.handleRevealShop(sender), Stream::empty));
        }
        return commands;
    }

    private static BiConsumer<CommandSender, String[]> search(CmdExecutorHandler executor, boolean toBuy) {
        return (sender, args) -> {
            if(args.length == 2) {
                executor.handleShopSearch(toBuy, sender, args[1]);
            } else {
                sendUsage(sender);
            }
        };
    }

    private static String name(String configured, String fallback) {
        return StringUtils.isBlank(configured) || configured.contains(" ") ? fallback : configured;
    }

    /** Legacy materials have to go first: just asking one whether it is an item wakes up Bukkit's slow support for them. */
    private static Stream<String> items() {
        List<Material> blacklist = config().getBlacklistedMaterials();
        return Arrays.stream(Material.values())
                .filter(material -> !material.isLegacy() && material.isItem() && !blacklist.contains(material))
                .map(Material::name);
    }

    private static ConfigProvider config() {
        return FindItemAddOn.getConfigProvider();
    }

    @Override
    public void execute(CommandSourceStack source, String[] args) {
        run(source.getSender(), args);
    }

    @Override
    public List<String> suggest(CommandSourceStack source, String[] args) {
        return complete(source.getSender(), args);
    }

    /** Players without staff permissions don't even see that there is an admin command. */
    @Override
    public boolean canUse(CommandSender sender) {
        return !admin || !visibleTo(sender).isEmpty();
    }

    public void run(CommandSender sender, String... args) {
        SubCommand typed = args.length == 0 ? null : find(subCommands.get(), args[0]);
        if(typed != null) {
            typed.action().accept(sender, args);
        } else if(args.length == 0 || admin) {
            sendHelp(sender);
        } else {
            sendUsage(sender);
        }
    }

    public List<String> complete(CommandSender sender, String... args) {
        List<SubCommand> visible = visibleTo(sender);
        Stream<String> options = Stream.empty();
        if(args.length < 2) {
            options = visible.stream().map(SubCommand::name);
        } else if(args.length == 2 && find(visible, args[0]) instanceof SubCommand typed) {
            options = typed.suggestions().get();
        }
        String start = args.length == 0 ? "" : args[args.length - 1];
        return options.filter(option -> option.regionMatches(true, 0, start, 0, start.length())).toList();
    }

    private static SubCommand find(List<SubCommand> commands, String name) {
        return commands.stream().filter(command -> command.name().equalsIgnoreCase(name)).findFirst().orElse(null);
    }

    private List<SubCommand> visibleTo(CommandSender sender) {
        return subCommands.get().stream()
                .filter(command -> sender.hasPermission(command.permission().value()) || sender.hasPermission(PlayerPermsEnum.FINDITEM_ADMIN.value()))
                .toList();
    }

    private static void sendUsage(CommandSender sender) {
        sender.sendMessage(Text.of(config().PLUGIN_PREFIX + config().FIND_ITEM_CMD_INCORRECT_USAGE_MSG));
    }

    private void sendHelp(CommandSender sender) {
        List<SubCommand> visible = visibleTo(sender);
        if(visible.isEmpty()) {
            sender.sendMessage(Text.of(config().PLUGIN_PREFIX + CmdExecutorHandler.NO_PERMISSION));
            return;
        }
        String line = "&7" + "-".repeat(admin ? 29 : 24);
        List<String> help = new ArrayList<>(List.of("", line, admin ? "&6&lShop Search Admin Commands" : "&6&lShop Search Commands", line));
        for(SubCommand command : visible) {
            help.add((admin ? "&#ff1a1a/finditemadmin " : "&#ff9933/finditem ") + (command.name() + " " + command.arguments()).trim()
                    + " &#a3a3c2" + command.description());
        }
        if(!aliases.isEmpty()) {
            help.addAll(List.of("", admin ? "&#b3b300Command alias:" : "&#b3b300Command aliases:"));
            aliases.forEach(alias -> help.add("&8&l» &#2db300/" + alias));
        }
        help.add("");
        help.forEach(text -> sender.sendMessage(Text.of(text)));
    }
}
