// Initialize map
const map = L.map("nq-map").setView([51.505, -0.09], 6);

L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
  maxZoom: 12,
  minZoom: 2,
}).addTo(map);

// Shared SVG template for both standalone markers and clusters
function createClusterIcon(count, showZoom = false, extraClass = "") {
  const zoomButtonHtml = showZoom
    ? `<button class="cluster-btn cluster-btn-zoom" title="Zoom to bounds">Zoom</button>`
    : "";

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
        <button class="cluster-btn cluster-btn-url" data-url="https://brown.edu" title="Open Link">See results</button>
      </div>
    `,
    iconSize: [128, 128],
    iconAnchor: [64, 64],
  });
}

const singleMarkerIcon = createClusterIcon(1, false, "cluster-no-zoom");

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
    const hasIdenticalCoords = bounds.getNorthEast().equals(bounds.getSouthWest());
    const canZoomFurther = !isAtMaxZoom && !hasIdenticalCoords;

    return createClusterIcon(
      cluster.getChildCount(),
      canZoomFurther,
      hasIdenticalCoords ? "cluster-no-zoom" : ""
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
    const url = targetBtn.getAttribute("data-url");
    if (url) window.open(url, "_blank");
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
    pointToLayer(_feature, latlng) {
      return L.marker(latlng, { icon: singleMarkerIcon });
    }
  });

  markers.addLayer(geoLayer);
});