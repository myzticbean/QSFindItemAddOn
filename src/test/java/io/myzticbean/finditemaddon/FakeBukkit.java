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

import com.ghostchu.quickshop.api.QuickShopProvider;
import org.bukkit.Bukkit;
import org.bukkit.Server;

import java.lang.reflect.Field;

import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Installs a mocked Bukkit {@link Server} for tests. QuickShop-Hikari's API interfaces
 * (e.g. {@code Shop}) look up the plugin via {@code Bukkit.getServicesManager()} in their
 * static initializers, so they can't even be mocked until a server is present.
 */
public final class FakeBukkit {

    private FakeBukkit() {}

    /** Safe to call from every test class. */
    public static synchronized void install() {
        if (Bukkit.getServer() != null) {
            return;
        }
        // Bukkit.setServer() can't be used: Paper's version logging needs real build metadata
        try {
            Field server = Bukkit.class.getDeclaredField("server");
            server.setAccessible(true);
            Server fake = mock(Server.class, RETURNS_DEEP_STUBS);
            // Shop.SHOP_NAMESPACED_KEY is built from the registered QuickShop plugin's namespace
            when(fake.getServicesManager().getRegistration(QuickShopProvider.class).getPlugin().namespace())
                    .thenReturn("quickshop-hikari");
            server.set(null, fake);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException("Could not install fake Bukkit server", e);
        }
    }
}
