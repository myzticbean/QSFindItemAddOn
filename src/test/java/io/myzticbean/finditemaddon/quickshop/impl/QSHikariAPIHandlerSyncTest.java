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
package io.myzticbean.finditemaddon.quickshop.impl;

import com.ghostchu.quickshop.api.obj.QUser;
import com.ghostchu.quickshop.api.shop.Shop;
import io.myzticbean.finditemaddon.FakeBukkit;
import io.myzticbean.finditemaddon.models.PlayerShopVisitModel;
import io.myzticbean.finditemaddon.models.ShopSearchActivityModel;
import io.myzticbean.finditemaddon.utils.log.Logger;
import org.bukkit.Location;
import org.bukkit.World;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.when;

/** Hidden state and visits must survive the sync that runs on startup and every 15 minutes. */
class QSHikariAPIHandlerSyncTest {

    private static final UUID OWNER = UUID.randomUUID();
    private final World world = mock(World.class);

    @BeforeAll
    static void installServer() {
        FakeBukkit.install();
    }

    private ShopSearchActivityModel saved(String owner, boolean hidden) {
        return new ShopSearchActivityModel("world", 1, 64, 1, 0, 0, owner,
                new CopyOnWriteArrayList<>(List.of(new PlayerShopVisitModel())), hidden);
    }

    private ShopSearchActivityModel sync(ShopSearchActivityModel... saved) {
        when(world.getName()).thenReturn("world");
        QUser owner = mock(QUser.class);
        when(owner.getUniqueIdOptional()).thenReturn(Optional.of(OWNER));
        Shop shop = mock(Shop.class);
        when(shop.bukkitLocation()).thenReturn(new Location(world, 1, 64, 1));
        when(shop.getOwner()).thenReturn(owner);

        QSHikariAPIHandler handler = mock(QSHikariAPIHandler.class);
        doReturn(List.of(shop)).when(handler).getAllShops();
        when(handler.syncShopsListForStorage(any())).thenCallRealMethod();
        try (MockedStatic<Logger> _ = mockStatic(Logger.class)) {
            List<ShopSearchActivityModel> synced = handler.syncShopsListForStorage(List.of(saved));
            assertEquals(1, synced.size());
            return synced.getFirst();
        }
    }

    private static void assertState(ShopSearchActivityModel shop, boolean hidden, int visits) {
        assertEquals(OWNER.toString(), shop.getShopOwnerUUID());
        assertEquals(hidden, shop.isHiddenFromSearch());
        assertEquals(visits, shop.getPlayerVisitList().size());
    }

    @Test
    void keepsStateSavedWithOwnerUuid() {
        assertState(sync(saved(OWNER.toString(), true)), true, 1);
    }

    @Test
    void keepsStateSavedWithOwnerNameByOlderVersions() {
        assertState(sync(saved("Seller", true)), true, 1);
    }

    @Test
    void firstOfDuplicateEntriesWins() {
        assertState(sync(saved(OWNER.toString(), true), saved(OWNER.toString(), false)), true, 1);
    }

    @Test
    void dropsStateOfAPreviousOwner() {
        assertState(sync(saved(UUID.randomUUID().toString(), true)), false, 0);
    }
}
