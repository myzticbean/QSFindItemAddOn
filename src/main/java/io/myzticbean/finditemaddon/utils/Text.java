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
package io.myzticbean.finditemaddon.utils;

import lombok.experimental.UtilityClass;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.TextDecoration;
import net.kyori.adventure.text.serializer.legacy.LegacyComponentSerializer;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Turns the colour codes people write in {@code config.yml} into Paper's text components.
 * Understands {@code &c}, {@code &#ff9933} and {@code §c}, in capitals too, because configs out there have all of them.
 */
@UtilityClass
public class Text {

    /** Only real codes. "Fish & Chips" is a shop name, not a formatting request. */
    private static final Pattern CODE = Pattern.compile("[&§](#[0-9a-f]{6}|[0-9a-fk-or]|x(?=([&§][0-9a-f]){6}))", Pattern.CASE_INSENSITIVE);
    /** What Bukkit makes clickable in plain messages. Components don't get that for free. */
    private static final Pattern LINK = Pattern.compile("(?:https?://)?[-\\w.]{2,}\\.[a-z]{2,4}.*?(?=[.?!,;:]?(?:[ \\n]|$))", Pattern.CASE_INSENSITIVE);
    private static final LegacyComponentSerializer SERIALIZER = LegacyComponentSerializer.builder().hexColors().extractUrls(LINK).build();

    /** For chat, the log and titles. */
    public static Component of(String text) {
        return SERIALIZER.deserialize(CODE.matcher(text).replaceAll(code -> "§" + code.group(1).toLowerCase(Locale.ROOT)));
    }

    /** For item names and lore. Minecraft slants those by default, so this straightens them, unless the text asks for {@code &o}. */
    public static Component item(String text) {
        return of(text).decorationIfAbsent(TextDecoration.ITALIC, TextDecoration.State.FALSE);
    }

    /** For the GUI, which still speaks § codes. Goes away once it uses components as well. */
    public static String legacy(String text) {
        return CODE.matcher(text).replaceAll(code -> code.group(1).startsWith("#")
                ? "§x" + code.group(1).substring(1).replaceAll(".", "§$0").toLowerCase(Locale.ROOT)
                : "§" + code.group(1).toLowerCase(Locale.ROOT));
    }
}
