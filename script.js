      const radarGroups = [
        {
          label: "Level 2",
          items: [
            "Reflectivity",
            "Velocity",
            "Storm-Relative Velocity",
            "Correlation Coefficient",
            "Spectrum Width",
          ],
        },
        {
          label: "Level 3",
          items: ["Reflectivity", "Velocity", "Echo Tops", "VIL"],
        },
        {
          label: "Overlays",
          overlays: ["Storm Tracks", "MDA", "TVS", "Hail"],
        },
        { label: "mPING", mping: true },
      ];

      const mpingAlertsUrl = "https://mping-proxy.elliotsimovieproductions.workers.dev/";
      const mpingRefreshInterval = 60_000;
      const viewContent = {
        radar: {
          eyebrow: "Radar products",
          title: "Radar",
          description: "Choose a product to display on the map.",
        },
        forecast: {
          eyebrow: "Forecast",
          title: "Forecast",
          description: "Forecast products will be added here.",
        },
        satellite: {
          eyebrow: "Satellite",
          title: "Satellite",
          description: "Satellite products will be added here.",
        },
      };

      const menu = document.querySelector("#product-menu");
      const navButtons = [...document.querySelectorAll(".nav-button")];
      const mapStatus = document.querySelector("#map-status");
      const mapLegend = document.querySelector("#map-legend");
      const selectedOverlays = new Set();
      let mpingAlertsEnabled = true;
      let mpingFetchInProgress = false;
      let activeProduct = null;
      let activeView = "radar";

      const radarMap =
        typeof maplibregl === "undefined"
          ? null
          : new maplibregl.Map({
              container: "map",
              style: "https://api.maptiler.com/maps/019dbc12-0bc9-7374-98f3-08e0e1478805/style.json?key=HOuBQ5o0qGYV9cvjYx4w",
              center: [-98.5, 39.5],
              zoom: 3.6,
              minZoom: 2,
              maxZoom: 16,
              attributionControl: true,
            });

      if (radarMap) {
        radarMap.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
      } else {
        document.querySelector("#map-unavailable").hidden = false;
      }

      function createProductGroup(group) {
        const section = document.createElement("section");
        section.className = "menu-group";
        const heading = document.createElement("h2");
        heading.className = "menu-label";
        heading.textContent = group.label;
        section.append(heading);

        for (const product of group.items ?? []) {
          const button = document.createElement("button");
          button.className = "product-button";
          button.type = "button";
          button.dataset.product = `${group.label}: ${product}`;
          button.setAttribute("aria-pressed", "false");
          button.innerHTML = '<span class="product-mark" aria-hidden="true"></span>';
          button.append(document.createTextNode(product));
          button.addEventListener("click", () => selectProduct(button));
          section.append(button);
        }

        for (const overlay of group.overlays ?? []) {
          const button = document.createElement("button");
          button.className = "overlay-button";
          button.type = "button";
          button.dataset.overlay = overlay;
          button.setAttribute("aria-pressed", "false");
          button.innerHTML =
            '<span><span class="product-mark" aria-hidden="true"></span>' +
            `${overlay}</span><span class="overlay-check" aria-hidden="true">✓</span>`;
          button.addEventListener("click", () => toggleOverlay(button));
          section.append(button);
        }

        if (group.mping) {
          const button = document.createElement("button");
          button.className = "overlay-button";
          button.type = "button";
          button.dataset.mpingAlerts = "";
          button.setAttribute("aria-pressed", String(mpingAlertsEnabled));
          button.innerHTML =
            '<span><span class="product-mark" aria-hidden="true"></span>' +
            'mPING Alerts</span><span class="overlay-check" aria-hidden="true">✓</span>';
          button.addEventListener("click", () => toggleMpingAlerts(button));
          section.append(button);
        }

        return section;
      }

      function renderMenu() {
        menu.replaceChildren();
        if (activeView !== "radar") {
          const empty = document.createElement("div");
          empty.className = "empty-state";
          empty.textContent = `${viewContent[activeView].title} menu is coming soon.`;
          menu.append(empty);
          return;
        }

        for (const group of radarGroups) menu.append(createProductGroup(group));
        const buttons = menu.querySelectorAll(".product-button");
        for (const button of buttons) {
          button.setAttribute("aria-pressed", String(button.dataset.product === activeProduct));
        }
        for (const button of menu.querySelectorAll(".overlay-button")) {
          button.setAttribute("aria-pressed", String(selectedOverlays.has(button.dataset.overlay)));
        }
        const mpingButton = menu.querySelector("[data-mping-alerts]");
        if (mpingButton) {
          mpingButton.setAttribute("aria-pressed", String(mpingAlertsEnabled));
        }
      }

      function selectProduct(button) {
        activeProduct = button.dataset.product;
        for (const other of menu.querySelectorAll(".product-button")) {
          other.setAttribute("aria-pressed", String(other === button));
        }
        document.querySelector("#status-title").textContent = button.textContent.trim();
        document.querySelector("#status-detail").textContent =
          "Illustrative product preview · not live radar data";
        mapStatus.classList.add("has-product");
        mapLegend.classList.add("visible");
        document.querySelector("#legend-heading").textContent =
          `${button.textContent.trim()} · illustrative preview`;
        setWeatherLayerVisibility(true);
      }

      function toggleOverlay(button) {
        const overlay = button.dataset.overlay;
        if (selectedOverlays.has(overlay)) selectedOverlays.delete(overlay);
        else selectedOverlays.add(overlay);
        button.setAttribute("aria-pressed", String(selectedOverlays.has(overlay)));

        const activeNames = [...selectedOverlays];
        document.querySelector("#status-detail").textContent = activeNames.length
          ? `Illustrative overlay${activeNames.length > 1 ? "s" : ""}: ${activeNames.join(", ")}`
          : activeProduct
            ? "Illustrative product preview · not live radar data"
            : "Select a radar product to preview its layer";
        updateOverlayLayer();
      }

      function toggleMpingAlerts(button) {
        mpingAlertsEnabled = !mpingAlertsEnabled;
        button.setAttribute("aria-pressed", String(mpingAlertsEnabled));
        setMpingLayerVisibility(mpingAlertsEnabled);
      }

      function switchView(view) {
        activeView = view;
        for (const button of navButtons) {
          button.setAttribute("aria-pressed", String(button.dataset.view === view));
        }
        const content = viewContent[view];
        document.querySelector("#view-eyebrow").textContent = content.eyebrow;
        document.querySelector("#sidebar-title").textContent = content.title;
        document.querySelector("#sidebar-description").textContent = content.description;
        renderMenu();

        if (view !== "radar") {
          document.querySelector("#status-title").textContent = `${content.title} map`;
          document.querySelector("#status-detail").textContent = "Products coming soon";
          mapStatus.classList.remove("has-product");
          mapLegend.classList.remove("visible");
          setWeatherLayerVisibility(false);
          setOverlayVisibility(false);
          setMpingLayerVisibility(false);
        } else {
          document.querySelector("#status-title").textContent = activeProduct
            ? activeProduct.split(": ").at(-1)
            : "Radar map";
          document.querySelector("#status-detail").textContent = activeProduct
            ? "Illustrative product preview · not live radar data"
            : "Select a radar product to preview its layer";
          mapStatus.classList.toggle("has-product", Boolean(activeProduct));
          mapLegend.classList.toggle("visible", Boolean(activeProduct));
          setWeatherLayerVisibility(Boolean(activeProduct));
          setOverlayVisibility(true);
          setMpingLayerVisibility(mpingAlertsEnabled);
        }
      }

      function setWeatherLayerVisibility(visible) {
        if (!radarMap?.getLayer("sample-weather")) return;
        radarMap.setLayoutProperty("sample-weather", "visibility", visible ? "visible" : "none");
      }

      function setOverlayVisibility(visible) {
        if (!radarMap?.getLayer("sample-overlays")) return;
        radarMap.setLayoutProperty("sample-overlays", "visibility", visible ? "visible" : "none");
      }

      function updateOverlayLayer() {
        if (!radarMap?.getLayer("sample-overlays")) return;
        radarMap.setLayoutProperty(
          "sample-overlays",
          "visibility",
          selectedOverlays.size && activeView === "radar" ? "visible" : "none",
        );
        radarMap.setPaintProperty("sample-overlays", "circle-opacity", selectedOverlays.size ? 0.85 : 0);
      }

      function setMpingLayerVisibility(visible) {
        if (!radarMap?.getLayer("mping-alerts-layer")) return;
        radarMap.setLayoutProperty("mping-alerts-layer", "visibility", visible ? "visible" : "none");
      }

      async function refreshMpingAlerts() {
        if (mpingFetchInProgress) return;
        mpingFetchInProgress = true;
        const status = document.querySelector("#mping-status");
        status.textContent = "mPING: loading reports…";

        try {
          const response = await fetch(mpingAlertsUrl);
          if (!response.ok) {
            throw new Error(`Request failed (${response.status})`);
          }

          const geojson = await response.json();
          if (
            !geojson ||
            geojson.type !== "FeatureCollection" ||
            !Array.isArray(geojson.features)
          ) {
            throw new TypeError("The proxy response is not a GeoJSON FeatureCollection");
          }

          const source = radarMap.getSource("mping-alerts");
          if (!source) throw new Error("The mPING map source is unavailable");
          source.setData(geojson);
          const count = geojson.features.length;
          const updated = new Date().toLocaleTimeString([], {
            hour: "numeric",
            minute: "2-digit",
          });
          status.textContent = `mPING: ${count} ${count === 1 ? "report" : "reports"} · updated ${updated}`;
        } catch (error) {
          console.error("Unable to refresh mPING alerts:", error);
          status.textContent = "mPING: alerts unavailable; retrying in 1 minute";
        } finally {
          mpingFetchInProgress = false;
        }
      }

      function showMpingPopup(feature, coordinates) {
        const content = document.createElement("div");
        content.className = "mping-popup";
        const heading = document.createElement("strong");
        heading.textContent = "mPING report";
        content.append(heading);

        for (const [key, value] of Object.entries(feature.properties ?? {})) {
          if (value === null || value === undefined || value === "") continue;
          const row = document.createElement("p");
          const label = document.createElement("span");
          label.textContent = `${key.replaceAll("_", " ")}: `;
          const detail = document.createElement("span");
          detail.textContent =
            typeof value === "object" ? JSON.stringify(value) : String(value);
          row.append(label, detail);
          content.append(row);
        }

        new maplibregl.Popup({ closeButton: true, maxWidth: "320px" })
          .setLngLat(coordinates)
          .setDOMContent(content)
          .addTo(radarMap);
      }

      navButtons.forEach((button) => {
        button.addEventListener("click", () => switchView(button.dataset.view));
      });

      if (radarMap) radarMap.on("load", () => {
        radarMap.addSource("mping-alerts", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
        radarMap.addLayer({
          id: "mping-alerts-layer",
          type: "circle",
          source: "mping-alerts",
          layout: { visibility: mpingAlertsEnabled ? "visible" : "none" },
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 3, 5, 10, 9],
            "circle-color": "#ff8b4d",
            "circle-stroke-color": "#fff3dc",
            "circle-stroke-width": 1.5,
            "circle-opacity": 0.9,
          },
        });
        radarMap.on("click", "mping-alerts-layer", (event) => {
          const feature = event.features?.[0];
          if (feature) showMpingPopup(feature, event.lngLat);
        });
        radarMap.on("mouseenter", "mping-alerts-layer", () => {
          radarMap.getCanvas().style.cursor = "pointer";
        });
        radarMap.on("mouseleave", "mping-alerts-layer", () => {
          radarMap.getCanvas().style.cursor = "";
        });

        radarMap.addSource("sample-weather", {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                properties: {},
                geometry: {
                  type: "Polygon",
                  coordinates: [[
                    [-105.2, 36.1], [-103.3, 37.2], [-101.5, 36.7], [-100.8, 38.2],
                    [-98.6, 39.3], [-97.4, 38.6], [-96.3, 40.1], [-94.5, 39.8],
                    [-94.2, 41.6], [-96.1, 42.2], [-97.9, 41.3], [-99.1, 42.2],
                    [-101.4, 41.2], [-103.7, 40.2], [-105.2, 36.1],
                  ]],
                },
              },
              {
                type: "Feature",
                properties: {},
                geometry: {
                  type: "Polygon",
                  coordinates: [[
                    [-92.4, 32.4], [-90.8, 33.2], [-89.6, 32.8], [-88.6, 34.2],
                    [-87.4, 35.1], [-88.1, 36.2], [-89.8, 35.7], [-91.1, 36.5],
                    [-92.7, 35.3], [-93.2, 33.8], [-92.4, 32.4],
                  ]],
                },
              },
            ],
          },
        });
        radarMap.addLayer({
          id: "sample-weather",
          type: "fill",
          source: "sample-weather",
          layout: { visibility: "none" },
          paint: {
            "fill-color": [
              "interpolate",
              ["linear"],
              ["zoom"],
              2, "#41bdff",
              4, "#4fe173",
              6, "#ffdb4d",
              8, "#ff5b56",
            ],
            "fill-opacity": 0.43,
            "fill-outline-color": "#d9f5ff",
          },
        });

        radarMap.addSource("sample-overlay-points", {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: [
              [-99.1, 39.4], [-97.9, 40.1], [-96.8, 38.9], [-91.2, 34.7],
            ].map((coordinates, index) => ({
              type: "Feature",
              properties: { index },
              geometry: { type: "Point", coordinates },
            })),
          },
        });
        radarMap.addLayer({
          id: "sample-overlays",
          type: "circle",
          source: "sample-overlay-points",
          layout: { visibility: "none" },
          paint: {
            "circle-radius": 8,
            "circle-color": "#f8d45c",
            "circle-stroke-color": "#fff2b0",
            "circle-stroke-width": 1.5,
            "circle-opacity": 0,
          },
        });
        setWeatherLayerVisibility(Boolean(activeProduct) && activeView === "radar");
        updateOverlayLayer();
        refreshMpingAlerts();
        window.setInterval(refreshMpingAlerts, mpingRefreshInterval);
      });

      renderMenu();
