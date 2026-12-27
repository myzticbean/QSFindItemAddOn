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
package io.myzticbean.finditemaddon.commands;

import io.myzticbean.finditemaddon.models.enums.PlayerPermsEnum;
import org.bukkit.command.CommandSender;

import java.util.function.BiConsumer;
import java.util.function.Supplier;
import java.util.stream.Stream;

/**
 * One line of {@code /finditem} or {@code /finditemadmin}.
 *
 * @param arguments   what the help shows after the name, empty if there is nothing to add
 * @param permission  who gets to see it in the help and in autocomplete ({@code finditem.admin} always does)
 * @param action      gets the sender and everything they typed, name included
 * @param suggestions what autocomplete offers after the name
 */
record SubCommand(String name, String arguments, String description, PlayerPermsEnum permission,
                  BiConsumer<CommandSender, String[]> action, Supplier<Stream<String>> suggestions) {}
