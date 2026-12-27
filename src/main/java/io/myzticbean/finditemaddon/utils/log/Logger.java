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
package io.myzticbean.finditemaddon.utils.log;

import io.myzticbean.finditemaddon.FindItemAddOn;
import lombok.experimental.UtilityClass;
import me.kodysimpson.simpapi.colors.ColorTranslator;
import org.bukkit.Bukkit;
import org.jetbrains.annotations.NotNull;

/**
 * @author myzticbean
 */
@UtilityClass
public class Logger {

    public static final String QS_FIND_ITEM_ADD_ON = "[QuickShop-FindItemAddOn] ";
    public static final String QS_FIND_ITEM_ADD_ON_DEBUG_LOG = "[QuickShop-FindItemAddOn-DEBUG] ";

    public static void logDebugInfo(String text) {
        if(FindItemAddOn.getConfigProvider().isDebugModeEnabled()) {
            Bukkit.getLogger().warning(ColorTranslator.translateColorCodes(QS_FIND_ITEM_ADD_ON_DEBUG_LOG + getMainOrAsyncThreadLogText() + text));
        }
    }

    public static void logInfo(String text) {
        Bukkit.getLogger().info(ColorTranslator.translateColorCodes(QS_FIND_ITEM_ADD_ON + getMainOrAsyncThreadLogText() + text));
    }

    public static void logError(String text) {
        Bukkit.getLogger().severe(ColorTranslator.translateColorCodes(QS_FIND_ITEM_ADD_ON + text));
    }

    public static void logError(Exception e) {
        Bukkit.getLogger().severe(ColorTranslator.translateColorCodes(QS_FIND_ITEM_ADD_ON + e.getMessage()));
        e.printStackTrace();
    }

    public static void logError(String errorMessage, Exception e) {
        Bukkit.getLogger().severe(ColorTranslator.translateColorCodes(QS_FIND_ITEM_ADD_ON + errorMessage + ": " + e.getMessage()));
        e.printStackTrace();
    }

    public static void logWarning(String text) {
        Bukkit.getLogger().warning(ColorTranslator.translateColorCodes(QS_FIND_ITEM_ADD_ON + text));
    }

    private static String getMainOrAsyncThreadLogText() {
        if (FindItemAddOn.getFoliaLib().isFolia() && FindItemAddOn.getScheduler().isGlobalTickThread()) {
            return "[global] ";
        }
        return Bukkit.isPrimaryThread() ?
                "[main] "
                : "[" + isThreadVirtual() + Thread.currentThread().threadId() + "] ";
    }

    private static @NotNull String isThreadVirtual() {
        return Thread.currentThread().isVirtual() ? "vt-" : "t-";
    }
}
