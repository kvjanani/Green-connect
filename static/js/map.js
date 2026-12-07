/* Leaflet / OpenStreetMap helper utilities for GreenConnect */
window.GreenConnectMaps = {
  priorityColor: function (priorityKey) {
    const map = {
      urgent: "#dc2626",
      high: "#f59e0b",
      medium: "#0284c7",
      low: "#15803d",
    };
    return map[priorityKey] || "#15803d";
  },

  renderReportMarkers: function (containerId, items, options) {
    const el = document.getElementById(containerId);
    if (!el || typeof L === "undefined") return null;

    const opts = options || {};
    const defaultCenter = opts.center || [37.7749, -122.4194];
    const zoom = opts.zoom || 13;

    const map = L.map(containerId).setView(defaultCenter, zoom);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const bounds = [];
    (items || []).forEach((item) => {
      if (typeof item.lat !== "number" || typeof item.lng !== "number") return;
      const color = this.priorityColor(item.priority_key);
      const marker = L.circleMarker([item.lat, item.lng], {
        radius: 9,
        fillColor: color,
        color: "#ffffff",
        weight: 2,
        opacity: 1,
        fillOpacity: 0.9,
      }).addTo(map);

      const popupHtml = `
        <div style="min-width: 200px;">
          <div class="fw-bold mb-1">${item.code || ""} ${item.title}</div>
          <div class="small text-muted mb-1">${item.category} &bull; ${item.priority}</div>
          <div class="small mb-2">${item.address || ""}</div>
          <a href="${item.url}" class="btn btn-sm btn-success text-white w-100">View Report</a>
        </div>
      `;
      marker.bindPopup(popupHtml);
      bounds.push([item.lat, item.lng]);
    });

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [30, 30] });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 15);
    }

    return map;
  },
};
