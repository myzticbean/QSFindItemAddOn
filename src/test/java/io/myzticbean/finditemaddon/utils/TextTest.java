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

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextColor;
import net.kyori.adventure.text.format.TextDecoration;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static net.kyori.adventure.text.Component.text;
import static org.junit.jupiter.api.Assertions.assertEquals;

/** Whatever an admin typed into the config years ago has to look the same today. */
class TextTest {

    private static void assertText(Component expected, String typed) {
        assertEquals(expected.compact(), Text.of(typed).compact(), typed);
    }

    @ParameterizedTest
    @ValueSource(strings = {"&cHi", "&CHi", "§cHi", "§CHi"})
    void everyWayToWriteAColour(String typed) {
        assertText(text("Hi", NamedTextColor.RED), typed);
    }

    @ParameterizedTest
    @ValueSource(strings = {"&#ff9933Hi", "&#FF9933Hi", "§#ff9933Hi", "&x&f&f&9&9&3&3Hi", "§x§F§F§9§9§3§3Hi"})
    void everyWayToWriteAHexColour(String typed) {
        assertText(text("Hi", TextColor.color(0xff9933)), typed);
    }

    @ParameterizedTest
    @ValueSource(strings = {"Fish & Chips", "&#12 no", "100&", "&x marks the spot", "Price: $12.50 \\o/", ""})
    void leavesEverythingElseAsTyped(String typed) {
        assertText(text(typed), typed);
    }

    @Test
    void colourChangesInOneLine() {
        assertEquals("[Shop] Hi", PlainTextComponentSerializer.plainText().serialize(Text.of("&8[&aShop&8] &rHi")));
        assertText(text().append(text("[", NamedTextColor.DARK_GRAY), text("Shop", NamedTextColor.GREEN),
                text("] ", NamedTextColor.DARK_GRAY), text("Hi")).build(), "&8[&aShop&8] &rHi");
    }

    /** Bukkit made links in messages clickable by itself, so nobody should lose that. */
    @Test
    void linksStayClickable() {
        assertText(text("https://example.com/a", NamedTextColor.RED).clickEvent(ClickEvent.openUrl("https://example.com/a")),
                "&chttps://example.com/a");
        assertText(text("Visit ").append(text("shop.example.com").clickEvent(ClickEvent.openUrl("http://shop.example.com"))).append(text("!")),
                "Visit shop.example.com!");
    }

    /** Minecraft slants item names and lore unless told otherwise. */
    @Test
    void itemTextIsOnlySlantedOnRequest() {
        assertEquals(TextDecoration.State.FALSE, Text.item("&6Price").decoration(TextDecoration.ITALIC));
        assertEquals(text("Price", null, TextDecoration.ITALIC), Text.item("&oPrice").compact());
    }

    @Test
    void legacyForTheGui() {
        assertEquals("§6§lClick §rFish & Chips", Text.legacy("&6&LClick &rFish & Chips"));
        assertEquals("§x§f§f§9§9§3§3Hi $5", Text.legacy("&#FF9933Hi $5"));
    }
}
