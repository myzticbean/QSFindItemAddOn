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
package io.myzticbean.finditemaddon.utils.json;

import com.ghostchu.quickshop.api.shop.Shop;
import com.google.gson.Gson;
import io.myzticbean.finditemaddon.FakeBukkit;
import io.myzticbean.finditemaddon.FindItemAddOn;
import io.myzticbean.finditemaddon.models.PlayerShopVisitModel;
import io.myzticbean.finditemaddon.models.ShopSearchActivityModel;
import io.myzticbean.finditemaddon.quickshop.QSApi;
import io.myzticbean.finditemaddon.utils.log.Logger;
import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.plugin.Plugin;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.MockedStatic;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.when;

/**
 * Two promises: shops are found by location exactly like the linear {@code compareWith} scans did (case-insensitive
 * world name, exact coordinates, first entry wins, gone once the shop is removed), and whatever goes wrong,
 * players keep the hidden shops and visits that are in {@code shops.json}.
 */
class ShopSearchActivityStorageUtilTest {

    @BeforeAll
    static void installServer() {
        FakeBukkit.install();
    }

    /** Location only weakly references its World, so mocks must be held here or GC makes getWorld() throw "World unloaded". */
    private static final Map<String, World> WORLDS = new HashMap<>();

    private static Location location(String worldName, double x, double y, double z) {
        World world = WORLDS.computeIfAbsent(worldName, name -> {
            World w = mock(World.class);
            when(w.getName()).thenReturn(name);
            return w;
        });
        return new Location(world, x, y, z);
    }

    private static Shop shopAt(Location location) {
        Shop shop = mock(Shop.class, RETURNS_DEEP_STUBS);
        when(shop.bukkitLocation()).thenReturn(location);
        return shop;
    }

    @Test
    void indexMatchesCompareWithSemanticsAndTracksAddRemove() {
        Shop shop = shopAt(location("Survival", 10, 64, 0.0));
        ShopSearchActivityStorageUtil.addShop(shop);
        try {
            // Different world-name case and -0.0 vs 0.0 still match, as with compareWith()
            Location lookup = location("survival", 10, 64, -0.0);
            assertNotNull(ShopSearchActivityStorageUtil.findShop(lookup));
            assertNull(ShopSearchActivityStorageUtil.findShop(location("survival", 10, 65, 0)));
            assertNull(ShopSearchActivityStorageUtil.findShop(location("nether", 10, 64, 0)));

            // First entry at a location wins, like the old first-match scan
            var first = ShopSearchActivityStorageUtil.findShop(lookup);
            ShopSearchActivityStorageUtil.addShop(shopAt(location("SURVIVAL", 10, 64, 0)));
            assertSame(first, ShopSearchActivityStorageUtil.findShop(lookup));

            assertFalse(HiddenShopStorageUtil.isShopHidden(shop));
            first.setHiddenFromSearch(true);
            assertTrue(HiddenShopStorageUtil.isShopHidden(shop));
            assertTrue(ShopSearchActivityStorageUtil.getPlayerVisitCount(lookup) == 0);
        } finally {
            ShopSearchActivityStorageUtil.removeShop(shop);
        }
        assertNull(ShopSearchActivityStorageUtil.findShop(location("survival", 10, 64, 0)));
        assertTrue(ShopSearchActivityStorageUtil.getGlobalShopsList().isEmpty());
    }

    // ---------- shops.json ----------

    private static final String VISIT = "{\"playerUUID\":\"8d1a3f5e-7c2b-4e6f-9a0d-1b2c3d4e5f60\",\"visitDateTime\":\"2026-12-01T10:00:00Z\"}";

    @TempDir
    private Path dataFolder;
    private Path shopsJson;
    private QSApi<?, ?> quickShop;
    private MockedStatic<FindItemAddOn> addOn;
    private MockedStatic<Logger> logger;

    /** Every test starts like a server start: nothing loaded yet, and QuickShop knows all the saved shops. */
    @BeforeEach
    void startServer() {
        shopsJson = dataFolder.resolve("shops.json");
        Plugin plugin = mock(Plugin.class);
        when(plugin.getDataFolder()).thenReturn(dataFolder.toFile());
        quickShop = mock(QSApi.class);
        when(quickShop.syncShopsListForStorage(any())).thenAnswer(call -> call.getArgument(0));
        addOn = mockStatic(FindItemAddOn.class);
        addOn.when(FindItemAddOn::getInstance).thenReturn(plugin);
        addOn.when(FindItemAddOn::getQsApiInstance).thenAnswer(_ -> quickShop);
        logger = mockStatic(Logger.class);
        ShopSearchActivityStorageUtil.loaded = false;
    }

    @AfterEach
    void stopServer() throws IOException {
        try {
            doReturn(List.of()).when(quickShop).syncShopsListForStorage(any());
            load("[]"); // the list is static, so don't hand these shops to the next test
        } finally {
            addOn.close();
            logger.close();
        }
    }

    private void load(String json) throws IOException {
        Files.writeString(shopsJson, json);
        ShopSearchActivityStorageUtil.loadShopsFromFile();
    }

    /** A hidden shop with one visit, as it looks in {@code shops.json}. */
    private static String hiddenShop(String world, int x) {
        return "{\"worldName\":\"" + world + "\",\"x\":" + x + ".0,\"y\":64.0,\"z\":0.0,\"pitch\":0.0,\"yaw\":0.0,"
                + "\"shopOwnerUUID\":\"8d1a3f5e-7c2b-4e6f-9a0d-1b2c3d4e5f60\",\"playerVisitList\":[" + VISIT + "],\"isHiddenFromSearch\":true}";
    }

    private static void assertStillHiddenAndVisited(String world, int x) {
        ShopSearchActivityModel shop = ShopSearchActivityStorageUtil.findShop(location(world, x, 64, 0));
        assertNotNull(shop);
        assertTrue(shop.isHiddenFromSearch());
        assertEquals(1, shop.getPlayerVisitList().size());
    }

    private static ShopSearchActivityModel[] parse(Path file) throws IOException {
        return new Gson().fromJson(Files.readString(file), ShopSearchActivityModel[].class);
    }

    @Test
    void syncKeepsSavedShopsWhenQuickShopReportsNone() throws IOException {
        when(quickShop.syncShopsListForStorage(any())).thenReturn(List.of());
        load("[" + hiddenShop("world", 1) + "]");
        ShopSearchActivityStorageUtil.syncShops();
        assertStillHiddenAndVisited("world", 1);
    }

    @Test
    void syncKeepsShopsOfWorldsThatAreNotLoaded() throws IOException {
        when(Bukkit.getServer().getWorld("later")).thenReturn(null);
        // QuickShop knows the shop at 1, and no longer has the one at 2
        when(quickShop.syncShopsListForStorage(any())).thenAnswer(call -> List.of(call.<List<ShopSearchActivityModel>>getArgument(0).getFirst()));
        load("[" + hiddenShop("world", 1) + "," + hiddenShop("world", 2) + "," + hiddenShop("later", 3) + "]");
        assertStillHiddenAndVisited("world", 1);
        assertNull(ShopSearchActivityStorageUtil.findShop(location("world", 2, 64, 0)));
        assertStillHiddenAndVisited("later", 3);
    }

    @Test
    void savingBeforeLoadingLeavesTheFileAlone() throws IOException {
        Files.writeString(shopsJson, "[" + hiddenShop("world", 1) + "]");
        ShopSearchActivityStorageUtil.saveShopsToFile();
        assertEquals("[" + hiddenShop("world", 1) + "]", Files.readString(shopsJson));
    }

    @Test
    void aFileThatCannotBeReadIsNeverOverwritten() throws IOException {
        Files.createDirectory(shopsJson); // reading a folder fails, on every system
        ShopSearchActivityStorageUtil.loadShopsFromFile();
        ShopSearchActivityStorageUtil.saveShopsToFile();
        assertTrue(Files.isDirectory(shopsJson));
        Files.delete(shopsJson);
    }

    @Test
    void failedSaveKeepsTheOldFile() throws IOException {
        load("[" + hiddenShop("world", 1) + "]");
        Files.writeString(Files.createDirectory(shopsJson.resolveSibling("shops.json.tmp")).resolve("something"), "");
        ShopSearchActivityStorageUtil.findShop(location("world", 1, 64, 0)).setHiddenFromSearch(false);
        ShopSearchActivityStorageUtil.saveShopsToFile();
        assertEquals("[" + hiddenShop("world", 1) + "]", Files.readString(shopsJson));
    }

    @Test
    void brokenFileIsSetAside() throws IOException {
        load("[{\"worldName\":\"wor");
        assertEquals("[{\"worldName\":\"wor", Files.readString(shopsJson.resolveSibling("shops.json.broken")));
        ShopSearchActivityStorageUtil.saveShopsToFile();
        assertEquals("[]", Files.readString(shopsJson));
    }

    @Test
    void savingWhileVisitsAreAdded() throws Exception {
        load("[" + hiddenShop("world", 1) + "]");
        List<PlayerShopVisitModel> visits = ShopSearchActivityStorageUtil.findShop(location("world", 1, 64, 0)).getPlayerVisitList();
        Thread visitors = Thread.ofPlatform().start(() -> {
            for (int i = 0; i < 5_000; i++) {
                visits.add(new PlayerShopVisitModel("8d1a3f5e-7c2b-4e6f-9a0d-1b2c3d4e5f60", "2026-12-01T10:00:00Z"));
                // Spread them over about 100 ms, or they are all in before the first save has begun
                for (long next = System.nanoTime() + 20_000; System.nanoTime() < next; ) Thread.onSpinWait();
            }
        });
        while (visitors.isAlive()) {
            ShopSearchActivityStorageUtil.saveShopsToFile();
        }
        ShopSearchActivityStorageUtil.saveShopsToFile();
        assertEquals(5_001, parse(shopsJson)[0].getPlayerVisitList().size());
    }

    @Test
    void hiddenShopsFromBefore2_0WaitUntilQuickShopHasItsShops() throws IOException {
        Path hiddenShopsJson = dataFolder.resolve("hiddenShops.json");
        Files.writeString(hiddenShopsJson, "[" + hiddenShop("world", 1) + "]");
        load("[]");
        ShopSearchActivityStorageUtil.migrateHiddenShopsToShopsJson();
        assertTrue(Files.exists(hiddenShopsJson));
    }
}
