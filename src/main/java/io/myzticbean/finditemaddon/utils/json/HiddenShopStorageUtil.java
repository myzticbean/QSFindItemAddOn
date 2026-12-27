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
package io.myzticbean.finditemaddon.utils.json;

import com.ghostchu.quickshop.api.shop.Shop;
import com.google.gson.Gson;
import io.myzticbean.finditemaddon.FindItemAddOn;
import io.myzticbean.finditemaddon.models.HiddenShopModel;
import io.myzticbean.finditemaddon.models.ShopSearchActivityModel;
import io.myzticbean.finditemaddon.utils.async.VirtualThreadScheduler;
import io.myzticbean.finditemaddon.utils.log.Logger;
import lombok.experimental.UtilityClass;

import java.io.File;
import java.io.FileReader;
import java.io.IOException;
import java.io.Reader;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * @author myzticbean
 */
@UtilityClass
public class HiddenShopStorageUtil {

    static List<HiddenShopModel> hiddenShopsList = new ArrayList<>();
    static final String HIDDEN_SHOP_STORAGE_JSON_FILE_NAME = "hiddenShops.json";

    /** Takes a shop out of the search results, or puts it back. */
    public static void handleShopSearchVisibilityAsync(Shop shop, boolean hideShop) {
        VirtualThreadScheduler.runTaskAsync(() -> {
            ShopSearchActivityModel shopSearchActivity = ShopSearchActivityStorageUtil.findShop(shop.bukkitLocation());
            if (shopSearchActivity != null) {
                shopSearchActivity.setHiddenFromSearch(hideShop);
            }
        });
    }

    public static boolean isShopHidden(Shop shop) {
        ShopSearchActivityModel shopSearchActivity = ShopSearchActivityStorageUtil.findShop(shop.bukkitLocation());
        return shopSearchActivity != null && shopSearchActivity.isHiddenFromSearch();
    }

    public static void loadHiddenShopsFromFile() {
        Gson gson = new Gson();
        File file = new File(FindItemAddOn.getInstance().getDataFolder().getAbsolutePath() + "/" + HIDDEN_SHOP_STORAGE_JSON_FILE_NAME);
        if(file.exists()) {
            try (Reader reader = new FileReader(file)) {
                HiddenShopModel[] h = gson.fromJson(reader, HiddenShopModel[].class);
                if(h != null) {
                    hiddenShopsList = new ArrayList<>(Arrays.asList(h));
                }
                else {
                    hiddenShopsList = new ArrayList<>();
                }
                Logger.logInfo("Loaded hidden shops from file");
            } catch (IOException e) {
                Logger.logError("Failed to load hidden shops from file", e);
            }
        }
    }


}
