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
package io.myzticbean.finditemaddon;

import org.bukkit.plugin.Plugin;
import org.bukkit.plugin.PluginDescriptionFile;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** A missing or outdated QuickShop should be named in plain words, and a good one should never be turned away. */
class QuickShopProblemTest {

    private static String problemWith(String version) {
        Plugin quickShop = mock(Plugin.class);
        when(quickShop.getPluginMeta()).thenReturn(new PluginDescriptionFile("QuickShop-Hikari", version, "a.Main"));
        return FindItemAddOn.quickShopProblem(quickShop);
    }

    @Test
    void missingQuickShop() {
        String problem = FindItemAddOn.quickShopProblem(null);
        assertTrue(problem.contains("is not installed"), problem);
    }

    @ParameterizedTest
    @ValueSource(strings = {"6.2.0.11", "6.2.0.9-RELEASE-1"})
    void tooOld(String version) {
        String problem = problemWith(version);
        assertTrue(problem.contains("QuickShop-Hikari " + version + " is too old"), problem);
    }

    @ParameterizedTest
    @ValueSource(strings = {"6.3.0.0", "6.3.0.6-SNAPSHOT-3", "6.10.0.0", "7.0", "custom-build"})
    void goodEnough(String version) {
        assertNull(problemWith(version));
    }
}
