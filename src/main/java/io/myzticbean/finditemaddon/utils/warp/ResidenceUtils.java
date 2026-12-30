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
package io.myzticbean.finditemaddon.utils.warp;

import com.bekvon.bukkit.residence.protection.ClaimedResidence;
import io.myzticbean.finditemaddon.FindItemAddOn;
import io.myzticbean.finditemaddon.dependencies.ResidencePlugin;
import lombok.experimental.UtilityClass;
import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.entity.Player;

import org.jetbrains.annotations.Nullable;

/**
 * @author SengyEU
 */
@UtilityClass
public class ResidenceUtils {

    @Nullable
    public static ClaimedResidence findNearestResidence(Location shopLocation) {
        return ResidencePlugin.getResidenceManager().getByLoc(shopLocation);
    }

    public static String getResidenceName(ClaimedResidence residence){
        if(!FindItemAddOn.getConfigProvider().USE_RESIDENCE_SUBZONES) {
            return residence.getParent() == null ? residence.getResidenceName() : residence.getTopParentName();
        }
        return residence.getName();
    }

    public static void residenceTp(Player player, String warpName) {
        Bukkit.dispatchCommand(player, "residence tp " + warpName);
    }

}
