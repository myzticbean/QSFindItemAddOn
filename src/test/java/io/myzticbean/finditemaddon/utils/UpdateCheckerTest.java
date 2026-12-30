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
package io.myzticbean.finditemaddon.utils;

import io.myzticbean.finditemaddon.FindItemAddOn;
import io.myzticbean.finditemaddon.config.ConfigProvider;
import io.myzticbean.finditemaddon.utils.api.modrinth.model.ProjectDetailsResponse;
import net.kyori.adventure.text.Component;
import org.bukkit.entity.Player;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.plugin.Plugin;
import org.bukkit.plugin.PluginDescriptionFile;
import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Nobody should be told to install a version that won't load on their server, or one older than what they have. */
class UpdateCheckerTest {

    /** Newest first, like Modrinth sends them. */
    private static final List<ProjectDetailsResponse> ON_MODRINTH = List.of(
            version("2.0.10.0", "26.3"),
            version("2.0.10.0-SNAPSHOT-41", "26.3"),
            version("2.0.9.0", "1.21.11", "26.3"),
            version("2.0.9.0-SNAPSHOT-40", "1.21.11", "26.3"),
            version("2.0.8.0", "1.21.4"));

    private static ProjectDetailsResponse version(String number, String... minecraftVersions) {
        ProjectDetailsResponse version = new ProjectDetailsResponse();
        version.setVersionNumber(number);
        version.setGameVersions(List.of(minecraftVersions));
        return version;
    }

    private static String newerVersion(String current, String minecraftVersion) {
        return UpdateChecker.newerVersion(ON_MODRINTH, current, minecraftVersion)
                .map(ProjectDetailsResponse::getVersionNumber).orElse("nothing");
    }

    @Test
    void offersOnlyNewerVersionsMadeForThisMinecraftVersion() {
        assertEquals("2.0.10.0", newerVersion("2.0.9.0", "26.3"));
        assertEquals("nothing", newerVersion("2.0.9.0", "1.21.11"));
        assertEquals("nothing", newerVersion("2.0.9.0", "1.21.4"));
        assertEquals("nothing", newerVersion("2.0.10.0", "26.3"));
    }

    /** A beta gets the finished version or a newer beta. A full release only ever gets a full release. */
    @Test
    void betasAlsoHearAboutTheFullRelease() {
        List<String> all = List.of("2.1.0.0", "2.1.0.0-snapshot-52", "2.0.11.0", "2.1.0.0-snapshot-50", "2.0.10.0");
        assertOffers(all, "2.1.0.0", "2.1.0.0-snapshot-50", "2.1.0.0-snapshot-52", "2.0.10.0");
        assertOffers(all, "nothing", "2.1.0.0");

        List<String> beforeTheRelease = all.subList(1, all.size());
        assertOffers(beforeTheRelease, "2.1.0.0-snapshot-52", "2.1.0.0-snapshot-50");
        assertOffers(beforeTheRelease, "nothing", "2.1.0.0-snapshot-52");
        assertOffers(beforeTheRelease, "2.0.11.0", "2.0.10.0");

        List<String> beforeTheSecondBeta = all.subList(2, all.size());
        assertOffers(beforeTheSecondBeta, "nothing", "2.1.0.0-snapshot-50"); // 2.0.11.0 came out later, but it is older
    }

    /** Beta numbers start at 1 again for every version, so 2.1.0.0's first beta is newer than 2.0.8.3's 37th. */
    @Test
    void aLowerBetaNumberCanStillBeNewer() {
        List<String> all = List.of("2.1.0.0-snapshot-2", "2.1.0.0-snapshot-1", "2.0.8.3-RELEASE", "2.0.8.3-SNAPSHOT-37");
        assertOffers(all, "2.1.0.0-snapshot-2", "2.1.0.0-snapshot-1", "2.0.8.3-SNAPSHOT-37");
        assertOffers(all, "nothing", "2.1.0.0-snapshot-2", "2.0.8.3-RELEASE");
        assertOffers(all.subList(1, all.size()), "2.1.0.0-snapshot-1", "2.0.8.3-SNAPSHOT-37");
    }

    @Test
    void capitalsInTheVersionDontMatter() {
        List<String> mixed = List.of("2.1.0.0-release", "2.1.0.0-SNAPSHOT-52", "2.1.0.0-snapshot-50", "2.0.10.0-RELEASE");
        assertOffers(mixed, "2.1.0.0-release", "2.1.0.0-SNAPSHOT-50", "2.1.0.0-snapshot-52", "2.0.10.0-release", "2.0.10.0-RELEASE");
        assertOffers(mixed.subList(1, mixed.size()), "2.1.0.0-SNAPSHOT-52", "2.1.0.0-snapshot-50");
        assertOffers(mixed.subList(1, mixed.size()), "nothing", "2.0.10.0-release");
    }

    private static void assertOffers(List<String> newestFirst, String expected, String... running) {
        List<ProjectDetailsResponse> onModrinth = newestFirst.stream().map(number -> version(number, "26.3")).toList();
        for (String current : running) {
            assertEquals(expected, UpdateChecker.newerVersion(onModrinth, current, "26.3")
                    .map(ProjectDetailsResponse::getVersionNumber).orElse("nothing"), current + " with " + newestFirst);
        }
    }

    @Test
    void staysQuietAboutAVersionThatWasNeverPublished() {
        assertEquals("nothing", newerVersion("2.0.11.0-SNAPSHOT", "26.3"));
    }

    @Test
    void tellsEachAdminOnlyOnce() {
        Plugin plugin = mock(Plugin.class);
        when(plugin.getPluginMeta()).thenReturn(new PluginDescriptionFile("QSFindItemAddOn", "2.0.9.0", "a.Main"));
        try (MockedStatic<FindItemAddOn> addOn = mockStatic(FindItemAddOn.class)) {
            ConfigProvider config = mock(ConfigProvider.class);
            addOn.when(FindItemAddOn::getConfigProvider).thenReturn(config);
            addOn.when(FindItemAddOn::getInstance).thenReturn(plugin);
            addOn.when(FindItemAddOn::isPluginOutdated).thenReturn(true);
            Player first = admin();
            join(first);
            join(first);
            Player second = admin();
            join(second);
            verify(first, times(2)).sendMessage(any(Component.class)); // the news and the link, from the first join only
            verify(second, times(2)).sendMessage(any(Component.class));
        }
    }

    private static Player admin() {
        Player player = mock(Player.class);
        when(player.isOp()).thenReturn(true);
        when(player.getName()).thenReturn("Admin");
        when(player.getUniqueId()).thenReturn(UUID.randomUUID());
        return player;
    }

    private static void join(Player player) {
        PlayerJoinEvent event = mock(PlayerJoinEvent.class);
        when(event.getPlayer()).thenReturn(player);
        // The listener makes a new checker for every join, so the memory has to outlive it
        new UpdateChecker().notifyPlayerAboutUpdateOnJoin(event);
    }
}
