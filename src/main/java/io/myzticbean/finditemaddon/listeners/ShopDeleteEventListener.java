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
package io.myzticbean.finditemaddon.listeners;

import com.ghostchu.quickshop.api.event.management.ShopDeleteEvent;
import io.myzticbean.finditemaddon.utils.json.ShopSearchActivityStorageUtil;
import io.myzticbean.finditemaddon.utils.log.Logger;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;

/**
 * @author myzticbean
 */
public class ShopDeleteEventListener implements Listener {
    @EventHandler
    public void onShopDelete(ShopDeleteEvent event) {
        Logger.logDebugInfo("Shop deleted!");
        event.shop().ifPresent(ShopSearchActivityStorageUtil::removeShop);
    }
}
