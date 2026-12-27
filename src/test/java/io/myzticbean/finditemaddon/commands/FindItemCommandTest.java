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

import com.tcoded.folialib.FoliaLib;
import io.myzticbean.finditemaddon.FakeBukkit;
import io.myzticbean.finditemaddon.FindItemAddOn;
import io.myzticbean.finditemaddon.config.ConfigProvider;
import io.myzticbean.finditemaddon.config.ConfigSetup;
import io.myzticbean.finditemaddon.handlers.command.CmdExecutorHandler;
import io.myzticbean.finditemaddon.models.enums.PlayerPermsEnum;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.bukkit.command.CommandSender;
import org.bukkit.command.ConsoleCommandSender;
import org.bukkit.configuration.file.YamlConfiguration;
import org.bukkit.entity.Player;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.MockedStatic;

import java.io.File;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

import static io.myzticbean.finditemaddon.models.enums.PlayerPermsEnum.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Runs on the {@code config.yml} that ships with the plugin, so a renamed key shows up here too. */
class FindItemCommandTest {

    private static final String USAGE = "Incorrect usage!";

    private final YamlConfiguration config = YamlConfiguration.loadConfiguration(new File("src/main/resources/config.yml"));
    private final CmdExecutorHandler executor = mock(CmdExecutorHandler.class);
    private final Player player = sender(Player.class, FINDITEM_USE, FINDITEM_HIDESHOP);
    private MockedStatic<ConfigSetup> configFile;
    private MockedStatic<FindItemAddOn> plugin;
    private FindItemCommand command;

    @BeforeAll
    static void installServer() {
        FakeBukkit.install();
    }

    @BeforeEach
    void setUp() {
        configFile = mockStatic(ConfigSetup.class);
        configFile.when(ConfigSetup::get).thenReturn(config);
        plugin = mockStatic(FindItemAddOn.class);
        plugin.when(FindItemAddOn::getFoliaLib).thenReturn(mock(FoliaLib.class)); // the logger asks it
        reload();
        command = FindItemCommand.player(executor);
    }

    @AfterEach
    void tearDown() {
        plugin.close();
        configFile.close();
    }

    private void reload() {
        ConfigProvider reloaded = new ConfigProvider();
        plugin.when(FindItemAddOn::getConfigProvider).thenReturn(reloaded);
    }

    private void configure(String key, Object value) {
        config.set("find-item-command." + key, value);
        reload();
    }

    private static <T extends CommandSender> T sender(Class<T> type, PlayerPermsEnum... perms) {
        T sender = mock(type);
        for (PlayerPermsEnum perm : perms) {
            when(sender.hasPermission(perm.value())).thenReturn(true);
        }
        return sender;
    }

    /** Everything this sender got to read, one message per line. */
    private static String chat(CommandSender sender) {
        ArgumentCaptor<Component> messages = ArgumentCaptor.forClass(Component.class);
        verify(sender, atLeast(0)).sendMessage(messages.capture());
        return messages.getAllValues().stream().map(PlainTextComponentSerializer.plainText()::serialize).collect(Collectors.joining("\n"));
    }

    @Test
    void searchesReachTheExecutor() {
        command.run(player, "TO_BUY", "diamond");
        verify(executor).handleShopSearch(true, player, "diamond");
        command.run(player, "to_sell", "*");
        verify(executor).handleShopSearch(false, player, "*");
    }

    @Test
    void badUsageIsExplainedAndGoesNoFurther() {
        for (String[] typed : new String[][]{{"TO_BUY"}, {"nonsense", "diamond"}, {"diamond"}, {"TO_BUY", "iron", "sword"}}) {
            Player confused = sender(Player.class, FINDITEM_USE);
            command.run(confused, typed);
            assertTrue(chat(confused).contains(USAGE), String.join(" ", typed));
        }
        verifyNoInteractions(executor);
    }

    @Test
    void completesSubcommandNames() {
        assertEquals(List.of("TO_SELL", "TO_BUY", "hideshop", "revealshop"), command.complete(player));
        assertEquals(List.of("TO_SELL", "TO_BUY", "hideshop", "revealshop"), command.complete(player, ""));
        assertEquals(List.of("TO_SELL", "TO_BUY"), command.complete(player, "to_"));
        assertEquals(List.of(), command.complete(player, "hideshop", ""));
        assertEquals(List.of(), command.complete(player, "nonsense", ""));
    }

    @Test
    void whatYouMayNotDoIsNotOfferedButStillAnswered() {
        Player visitor = sender(Player.class, FINDITEM_USE);
        assertEquals(List.of(), command.complete(visitor, "hide"));
        command.run(visitor);
        assertFalse(chat(visitor).contains("hideshop"));
        command.run(visitor, "hideshop");
        verify(executor).handleHideShop(visitor);
    }

    @Test
    void helpListsTheCommandsAndAliases() {
        command.run(player);
        String help = chat(player);
        for (String line : List.of("Shop Search Commands",
                "/finditem TO_BUY {item type | item name} Find shops that sell an item, so you can buy it",
                "/finditem TO_SELL {item type | item name} Find shops that buy an item, so you can sell it",
                "/finditem hideshop Run this command", "/finditem revealshop Run this command", "» /shopsearch")) {
            assertTrue(help.contains(line), line + " is missing in:\n" + help);
        }
    }

    @Test
    void emptyHelpSaysNoPermission() {
        Player nobody = sender(Player.class);
        command.run(nobody);
        assertTrue(chat(nobody).endsWith("No permission!"));
    }

    @Test
    void namesFollowTheConfigWithoutRestart() {
        configure("to-buy-autocomplete", "KAUFEN");
        command.run(player, "kaufen", "diamond");
        verify(executor).handleShopSearch(true, player, "diamond");
        command.run(player, "TO_BUY", "diamond");
        assertTrue(chat(player).contains(USAGE));
        verifyNoMoreInteractions(executor);
    }

    @Test
    void unusableNamesFallBackToTheDefault() {
        for (String name : Arrays.asList("", "  ", "two words", null)) {
            for (String key : List.of("to-buy", "to-sell", "hideshop", "revealshop")) {
                config.set("find-item-command." + key + "-autocomplete", name);
            }
            reload();
            assertEquals(List.of("TO_SELL", "TO_BUY", "hideshop", "revealshop"), command.complete(player), "name: " + name);
        }
    }

    @Test
    void hideAndRevealCanBeSwitchedOff() {
        configure("remove-hideshop-revealshop-subcommands", true);
        assertEquals(List.of("TO_SELL", "TO_BUY"), command.complete(player));
        command.run(player, "hideshop");
        assertTrue(chat(player).contains(USAGE));
        verifyNoInteractions(executor);
    }

    @Test
    void adminCommand() {
        FindItemCommand admin = FindItemCommand.admin(executor);
        CommandSender console = sender(ConsoleCommandSender.class, FINDITEM_RELOAD, FINDITEM_ADMIN);
        assertEquals(List.of("enable"), admin.complete(console, "debug-mode", "e"));
        admin.run(console, "debug-mode", "enable");
        verify(executor).handleDebugMode(console, new String[]{"debug-mode", "enable"});
        admin.run(console, "RELOAD");
        verify(executor).handlePluginReload(console);
        admin.run(console, "nonsense");
        assertTrue(chat(console).contains("/finditemadmin debug-mode {enable | disable} Enables / disables debug mode"));
        assertFalse(chat(console).contains(USAGE), "that message explains /finditem");
    }

    @Test
    void onlyTheAdminCommandIsInvisibleToPlayers() {
        FindItemCommand admin = FindItemCommand.admin(executor);
        assertFalse(admin.canUse(player));
        assertTrue(admin.canUse(sender(Player.class, FINDITEM_RELOAD)));
        assertTrue(admin.canUse(sender(Player.class, FINDITEM_ADMIN)));
        assertTrue(command.canUse(sender(Player.class)));
        assertEquals(List.of("reload"), admin.complete(sender(Player.class, FINDITEM_RELOAD)));
        assertEquals(List.of("reload", "debug-mode"), admin.complete(sender(Player.class, FINDITEM_ADMIN)));
    }

    @Test
    void aliases() {
        assertEquals(List.of("findshop"), FindItemCommand.aliases(Arrays.asList("FindShop", "", "two words", null)));
        for (List<String> nothing : Arrays.asList(null, List.<String>of())) {
            assertEquals(List.of("shopsearch", "searchshop", "searchitem"), FindItemCommand.aliases(nothing));
        }
    }
}
