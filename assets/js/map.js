// Initialize map
const map = L.map("nq-map").setView([51.505, -0.09], 5);

L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
  maxZoom: 12,
  minZoom: 2,
}).addTo(map);

/**
 * Resolves the "/contributors/" path relative to the site root (e.g., "/nq-proto/contributors/").
 * @returns {string}
 */
function getContributorsUrl() {
  const basePath = window.location.pathname.replace(/\/map\/?$/, "/");
  return `${basePath}contributors/`;
}

/**
 * Collects unique, non-empty `authorId` values from a cluster or standalone marker.
 * @param {L.Layer} layer
 * @returns {string[]}
 */
function getUniqueAuthorIds(layer) {
  const childMarkers = typeof layer.getAllChildMarkers === "function"
    ? layer.getAllChildMarkers()
    : [layer];

  const ids = new Set();
  childMarkers.forEach((marker) => {
    const authorId = marker.feature?.properties?.authorId;
    if (authorId !== undefined && authorId !== null && String(authorId).trim() !== "") {
      ids.add(String(authorId).trim());
    }
  });

  return Array.from(ids);
}

/**
 * Shared SVG template for both standalone markers and clusters.
 * @param {number} count
 * @param {boolean} [showZoom=false]
 * @param {string} [extraClass=""]
 * @param {string[]} [authorIds=[]]
 * @returns {L.DivIcon}
 */
function createClusterIcon(count, showZoom = false, extraClass = "", authorIds = []) {
  const zoomButtonHtml = showZoom
    ? `<button class="cluster-btn cluster-btn-zoom" title="Zoom to bounds">Zoom</button>`
    : "";

  const encodedIds = authorIds.join(",");

  return L.divIcon({
    className: "custom-cluster-wrapper",
    html: `
      <div class="cluster-body ${extraClass}">
        <svg class="cluster-bg" viewBox="0 0 100 100" width="100" height="100">
          <circle cx="50" cy="50" r="44" fill="#437456"/>
          <text x="50" y="35" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-weight="bold" font-size="20">
            ${count}
          </text>
        </svg>
        ${zoomButtonHtml}
        <button class="cluster-btn cluster-btn-url" data-author-ids="${encodedIds}" title="See matching contributors">See results</button>
      </div>
    `,
    iconSize: [128, 128],
    iconAnchor: [64, 64],
  });
}

// Initialize marker cluster group
const markers = L.markerClusterGroup({
  maxClusterRadius: 200,
  zoomToBoundsOnClick: false,
  showCoverageOnHover: false,
  spiderfyOnMaxZoom: false,
  singleMarkerMode: false,
  iconCreateFunction(cluster) {
    const isAtMaxZoom = map.getZoom() >= map.getMaxZoom();
    const bounds = cluster.getBounds();
    // True if all points in this cluster share identical coordinates
    const hasIdenticalCoords = bounds.getNorthEast().equals(bounds.getSouthWest());
    const canZoomFurther = !isAtMaxZoom && !hasIdenticalCoords;

    // Deduplicated authorIds for every point in this cluster
    const authorIds = getUniqueAuthorIds(cluster);

    return createClusterIcon(
      cluster.getChildCount(),
      canZoomFurther,
      hasIdenticalCoords ? "cluster-no-zoom" : "",
      authorIds
    );
  },
});

// Shared click handler for inner action buttons on both clusters and single markers
function handleMarkerButtonClick(e) {
  const originalEvent = e.originalEvent;
  const targetBtn = originalEvent.target.closest(".cluster-btn");

  if (!targetBtn) return;
  L.DomEvent.stopPropagation(originalEvent);

  if (targetBtn.classList.contains("cluster-btn-zoom") && typeof e.layer.getBounds === "function") {
    map.fitBounds(e.layer.getBounds(), {
      padding: [30, 30],
      maxZoom: map.getMaxZoom(),
    });
  }

  if (targetBtn.classList.contains("cluster-btn-url")) {
    const authorIds = getUniqueAuthorIds(e.layer);
    const targetUrl = new URL(getContributorsUrl(), window.location.origin);

    if (authorIds.length > 0) {
      targetUrl.searchParams.set("ids", authorIds.join(","));
    }

    if (typeof e.layer.getBounds === "function") {
      const b = e.layer.getBounds();
      const sw = b.getSouthWest();
      const ne = b.getNorthEast();
      targetUrl.searchParams.set(
        "bounds",
        `[${sw.lat.toFixed(4)}, ${sw.lng.toFixed(4)}] to [${ne.lat.toFixed(4)}, ${ne.lng.toFixed(4)}]`
      );
    } else if (typeof e.layer.getLatLng === "function") {
      const ll = e.layer.getLatLng();
      targetUrl.searchParams.set("bounds", `[${ll.lat.toFixed(4)}, ${ll.lng.toFixed(4)}]`);
    }

    window.open(targetUrl.toString(), "_blank");
  }
}

markers.on("clusterclick", handleMarkerButtonClick);
markers.on("click", handleMarkerButtonClick);
map.addLayer(markers);

// Render markers whenever SearchApp emits filtered or initial GeoJSON features
document.addEventListener("map:filter", (e) => {
  const { featureCollection } = e.detail;
  markers.clearLayers();

  const geoLayer = L.geoJSON(featureCollection, {
    pointToLayer(feature, latlng) {
      const authorId = feature.properties?.authorId;
      const ids = authorId !== undefined && authorId !== null && String(authorId).trim() !== ""
        ? [String(authorId).trim()]
        : [];

      return L.marker(latlng, {
        icon: createClusterIcon(1, false, "cluster-no-zoom", ids)
      });
    }
  });

  markers.addLayer(geoLayer);
});