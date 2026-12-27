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
import io.myzticbean.finditemaddon.models.enums.PlayerPermsEnum;
import io.myzticbean.finditemaddon.utils.api.modrinth.ModrinthService;
import io.myzticbean.finditemaddon.utils.api.modrinth.model.ProjectDetailsResponse;
import io.myzticbean.finditemaddon.utils.async.VirtualThreadScheduler;
import io.myzticbean.finditemaddon.utils.log.Logger;
import org.bukkit.Bukkit;
import org.bukkit.entity.Player;
import org.bukkit.event.player.PlayerJoinEvent;

import java.lang.module.ModuleDescriptor.Version;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;

/**
 * @author myzticbean
 */
public class UpdateChecker {

    private static final String MODRINTH_DOWNLOAD_LINK = "https://modrinth.com/plugin/shop-search/versions/";
    /** Admins who already heard about the update. One message until the next restart is plenty. */
    private static final Set<UUID> NOTIFIED_ADMINS = ConcurrentHashMap.newKeySet();
    private final boolean suppressUpdateNotifications;
    private final ModrinthService modrinthService;

    public UpdateChecker() {
        this.suppressUpdateNotifications = FindItemAddOn.getConfigProvider().SUPPRESS_UPDATE_NOTIFICATIONS;
        this.modrinthService = new ModrinthService();
    }

    /**
     * Checks if there is an update available for the plugin.
     * @param updateAvailabilityConsumer Consumer to accept the update availability result. {@code True} if an update is available, {@code False} otherwise.
     */
    public void isUpdateAvailable(Consumer<Boolean> updateAvailabilityConsumer) {
        VirtualThreadScheduler.runTaskAsync(() -> {
            var projectVersions = modrinthService.getProjectVersions(FindItemAddOn.getModrinthProjectSlug());
            if (projectVersions == null || projectVersions.isEmpty()) {
                Logger.logWarning("Could not fetch version information from Modrinth");
                updateAvailabilityConsumer.accept(false);
                return;
            }
            var currentVersion = FindItemAddOn.getInstance().getPluginMeta().getVersion();
            var newer = newerVersion(projectVersions, currentVersion, Bukkit.getMinecraftVersion());
            updateAvailabilityConsumer.accept(newer.isPresent());
            newer.map(ProjectDetailsResponse::getVersionNumber).ifPresent(version -> {
                Logger.logWarning("Plugin has a new " + (isSnapshotVersion(version) ? "snapshot version" : "update")
                        + " available! (Version: " + version + ")");
                Logger.logWarning("Download here: https://modrinth.com/plugin/shop-search/version/" + version);
            });
        });
    }

    /**
     * Tells a beta from a full release: {@code 2.1.0.0-snapshot-52} or {@code 2.1.0.0-release}.
     * Versions up to 2.0.8.3 wrote that part in capitals.
     */
    private static boolean isSnapshotVersion(String version) {
        return version != null && version.toUpperCase().contains("-SNAPSHOT");
    }

    /**
     * Picks the version worth telling an admin about, if there is one: newer than theirs, and made for the
     * Minecraft version they run. Otherwise people on older servers would be sent to a jar that doesn't load there.
     * <p>
     * Whoever tests a beta hears about the finished version and about newer betas. Everybody else only hears
     * about full releases. "Newer" means published later and with a number that isn't lower: a small
     * 2.0.11.0 may well come out after the first beta of 2.1.0.0.
     *
     * @param newestFirst      the plugin's versions in the order Modrinth lists them
     * @param current          the version that is running. If Modrinth doesn't know it, there is no telling what is newer, so nothing is said
     * @param minecraftVersion the server's Minecraft version, like {@code 26.3}
     */
    static Optional<ProjectDetailsResponse> newerVersion(List<ProjectDetailsResponse> newestFirst, String current, String minecraftVersion) {
        List<ProjectDetailsResponse> newer = newestFirst.stream()
                .takeWhile(v -> !current.equalsIgnoreCase(v.getVersionNumber()))
                .toList();
        if (newer.size() == newestFirst.size()) {
            return Optional.empty();
        }
        return newer.stream()
                .filter(v -> v.getVersionNumber() != null && v.getGameVersions() != null)
                .filter(v -> isSnapshotVersion(current) || !isSnapshotVersion(v.getVersionNumber()))
                .filter(v -> !isLower(v.getVersionNumber(), current))
                .filter(v -> v.getGameVersions().contains(minecraftVersion))
                .findFirst();
    }

    /** Compares only the numbers, so a beta and the full release it turns into count as equal. */
    private static boolean isLower(String version, String than) {
        try {
            return number(version).compareTo(number(than)) < 0;
        } catch (IllegalArgumentException _) {
            return true; // not a version anyone can compare, so better not recommend it
        }
    }

    private static Version number(String version) {
        return Version.parse(version.replaceFirst("(?i)-(snapshot|release).*", ""));
    }

    public void notifyPlayerAboutUpdateOnJoin(PlayerJoinEvent event) {
        if(suppressUpdateNotifications) {
            return;
        }
        Player player = event.getPlayer();
        if ((player.isOp() || player.hasPermission(PlayerPermsEnum.FINDITEM_ADMIN.value()))
                && FindItemAddOn.isPluginOutdated()
                && NOTIFIED_ADMINS.add(player.getUniqueId())) {
            String prefix = "&8["
                    + "&#55a800Q"
                    + "&#5ea800S"
                    + "&#66a800F"
                    + "&#6ea900i"
                    + "&#76a900n"
                    + "&#7da900d"
                    + "&#84a900I"
                    + "&#8ba900t"
                    + "&#92a900e"
                    + "&#98a900m"
                    + "&#9ea900A"
                    + "&#a4a900d"
                    + "&#aaa800d"
                    + "&#b0a800O"
                    + "&#b6a800n"
                    + "&8] ";
            player.sendMessage(Text.of(
                    prefix
                            + "&#59b300Hey &#73e600" + player.getName()
                            + "&#59b300! Plugin has an update... You are still on v"
                            + FindItemAddOn.getInstance().getPluginMeta().getVersion()));
            player.sendMessage(Text.of(prefix + "&#59b300Download here: &#a3a3c2&n" + MODRINTH_DOWNLOAD_LINK));
        }
    }

}
