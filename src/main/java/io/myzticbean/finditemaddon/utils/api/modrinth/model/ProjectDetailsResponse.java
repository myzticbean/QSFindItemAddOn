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
package io.myzticbean.finditemaddon.utils.api.modrinth.model;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

@Data
@JsonIgnoreProperties(ignoreUnknown = true)
public class ProjectDetailsResponse {

    private String id;

    @JsonProperty("project_id")
    private String projectId;

    @JsonProperty("author_id")
    private String authorId;

    private boolean featured;
    private String name;

    @JsonProperty("version_number")
    private String versionNumber;

    private String changelog;

    @JsonProperty("changelog_url")
    private String changelogUrl;

    @JsonProperty("date_published")
    private OffsetDateTime datePublished;

    private int downloads;

    @JsonProperty("version_type")
    private String versionType;

    private String status;

    @JsonProperty("requested_status")
    private String requestedStatus;

    private List<FileInfo> files;
    private List<Dependency> dependencies;

    @JsonProperty("game_versions")
    private List<String> gameVersions;

    private List<String> loaders;

    // 🔹 Nested class: FileInfo
    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class FileInfo {
        private String filename;
        private String url;
        private Map<String, String> hashes;

        @JsonProperty("primary")
        private boolean primary;

        private long size;
    }

    // 🔹 Nested class: Dependency
    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Dependency {
        @JsonProperty("version_id")
        private String versionId;

        @JsonProperty("project_id")
        private String projectId;

        @JsonProperty("dependency_type")
        private String dependencyType;
    }

}
