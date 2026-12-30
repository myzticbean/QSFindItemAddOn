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
import io.myzticbean.finditemaddon.utils.Text;
import lombok.experimental.UtilityClass;
import net.kyori.adventure.text.logger.slf4j.ComponentLogger;
import org.bukkit.Bukkit;
import org.jetbrains.annotations.NotNull;

/**
 * Everything the plugin writes to the server log. Colour codes work here too.
 * @author myzticbean
 */
@UtilityClass
public class Logger {

    // Paper puts the logger's name in front of every line, so there is no need to add a prefix here
    private static final ComponentLogger LOGGER = ComponentLogger.logger("QuickShop-FindItemAddOn");
    private static final ComponentLogger DEBUG_LOGGER = ComponentLogger.logger("QuickShop-FindItemAddOn-DEBUG");

    public static void logDebugInfo(String text) {
        if(FindItemAddOn.getConfigProvider().isDebugModeEnabled()) {
            // As a warning, because servers don't show real debug messages unless you reconfigure their logging
            DEBUG_LOGGER.warn(Text.of(getMainOrAsyncThreadLogText() + text));
        }
    }

    public static void logInfo(String text) {
        LOGGER.info(Text.of(getMainOrAsyncThreadLogText() + text));
    }

    public static void logError(String text) {
        LOGGER.error(Text.of(text));
    }

    public static void logError(Exception e) {
        LOGGER.error(Text.of(String.valueOf(e.getMessage())), e);
    }

    public static void logError(String errorMessage, Exception e) {
        LOGGER.error(Text.of(errorMessage + ": " + e.getMessage()), e);
    }

    public static void logWarning(String text) {
        LOGGER.warn(Text.of(text));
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
