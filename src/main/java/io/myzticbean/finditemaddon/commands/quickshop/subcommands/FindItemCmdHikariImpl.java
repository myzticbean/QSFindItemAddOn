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
package io.myzticbean.finditemaddon.commands.quickshop.subcommands;

import com.ghostchu.quickshop.api.command.CommandHandler;
import io.myzticbean.finditemaddon.commands.FindItemCommand;
import io.myzticbean.finditemaddon.handlers.command.CmdExecutorHandler;
import org.bukkit.entity.Player;
import org.jetbrains.annotations.NotNull;

import java.util.List;

/**
 * {@code /qs finditem}: the same command as {@code /finditem}, just reached through QuickShop.
 * @author myzticbean
 */
public class FindItemCmdHikariImpl implements CommandHandler<Player> {

    private final FindItemCommand command = FindItemCommand.player(new CmdExecutorHandler());

    @Override
    public void onCommand(Player sender, @NotNull String label, @NotNull String[] args) {
        command.run(sender, args);
    }

    @Override
    public List<String> onTabComplete(@NotNull Player sender, @NotNull String label, @NotNull String[] args) {
        return command.complete(sender, args);
    }
}
