/**
 * QSFindItemAddOn: An Minecraft add-on plugin for the QuickShop Hikari
 * and Reremake Shop plugins for Spigot server platform.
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
import me.kodysimpson.simpapi.colors.ColorTranslator;
import org.bukkit.Bukkit;
import org.bukkit.entity.Player;
import org.bukkit.event.player.PlayerJoinEvent;

import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.util.List;
import java.util.Optional;
import java.util.Scanner;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;

/**
 * @author myzticbean
 */
public class UpdateChecker {

    private static final String SPIGOT_DOWNLOAD_LINK = "https://www.spigotmc.org/resources/" + FindItemAddOn.getPluginID() + "/";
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
            var currentVersion = FindItemAddOn.getInstance().getDescription().getVersion();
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
     * Determines if a version string represents a SNAPSHOT build.
     * Expected formats: {@code 2.0.8.0-SNAPSHOT}, {@code 2.0.8.0-SNAPSHOT-<date>} or {@code 2.0.8.0-RELEASE}.
     */
    private static boolean isSnapshotVersion(String version) {
        return version != null && version.toUpperCase().contains("-SNAPSHOT");
    }

    /**
     * Picks the version worth telling an admin about, if there is one: newer than theirs, of the same kind
     * (release or snapshot), and made for the Minecraft version they run. Otherwise people on
     * older servers would be sent to a jar that doesn't load there.
     *
     * @param newestFirst      the plugin's versions in the order Modrinth lists them
     * @param current          the version that is running. If Modrinth doesn't know it, there is no telling what is newer, so nothing is said
     * @param minecraftVersion the server's Minecraft version, like {@code 26.3}
     */
    static Optional<ProjectDetailsResponse> newerVersion(List<ProjectDetailsResponse> newestFirst, String current, String minecraftVersion) {
        List<ProjectDetailsResponse> newer = newestFirst.stream()
                .takeWhile(v -> !current.equals(v.getVersionNumber()))
                .toList();
        if (newer.size() == newestFirst.size()) {
            return Optional.empty();
        }
        return newer.stream()
                .filter(v -> v.getVersionNumber() != null && v.getGameVersions() != null)
                .filter(v -> isSnapshotVersion(v.getVersionNumber()) == isSnapshotVersion(current))
                .filter(v -> v.getGameVersions().contains(minecraftVersion))
                .findFirst();
    }

    @Deprecated(since = "v2.0.7.7")
    public void getLatestVersion(Consumer<String> consumer) {
        FindItemAddOn.getScheduler().runAsync((t) -> {
            try (
                    InputStream inputStream = new URL("https://api.spigotmc.org/legacy/update.php?resource=" + FindItemAddOn.getPluginID()).openStream();
                    Scanner scanner = new Scanner(inputStream)) {
                if (scanner.hasNext()) {
                    consumer.accept(scanner.next());
                }
            } catch (IOException exception) {
                Logger.logError("Update checker is broken, can't find an update!" + exception.getMessage());
            }
        });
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
            player.sendMessage(ColorTranslator.translateColorCodes(
                    prefix
                            + "&#59b300Hey &#73e600" + player.getName()
                            + "&#59b300! Plugin has an update... You are still on v"
                            + FindItemAddOn.getInstance().getDescription().getVersion()));
//            player.sendMessage(ColorTranslator.translateColorCodes(prefix + "&#59b300Download here: &#a3a3c2&n" + SPIGOT_DOWNLOAD_LINK));
            player.sendMessage(ColorTranslator.translateColorCodes(prefix + "&#59b300Download here: &#a3a3c2&n" + MODRINTH_DOWNLOAD_LINK));
        }
    }

}
