const BACKEND_URL = window.BACKEND_URL;

// --------- CAPAS BASE ---------
const osm = new ol.layer.Tile({
  source: new ol.source.OSM(),
  visible: false,
  title: "Mapa OSM"
});

const pnoaOrto = new ol.layer.Tile({
  source: new ol.source.XYZ({
    attributions: '© Instituto Geográfico Nacional (IGN)',
    url: "https://www.ign.es/wmts/pnoa-ma?layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/jpeg&TileMatrix={z}&TileCol={x}&TileRow={y}",
    maxZoom: 19
  }),
  visible: true,
  title: "PNOA Ortofoto"
});

const baseGroup = new ol.layer.Group({ layers: [pnoaOrto, osm] });

// --------- CAPAS VECTORIALES ---------
const schoolsSource = new ol.source.Vector();
const schoolsLayer = new ol.layer.Vector({
  source: schoolsSource,
  style: new ol.style.Style({
    fill: new ol.style.Fill({ color: 'rgba(0, 153, 255, 0.2)' }),
    stroke: new ol.style.Stroke({ color: '#0099ff', width: 2 })
  })
});

const sectorsSource = new ol.source.Vector();
const sectorsLayer = new ol.layer.Vector({
  source: sectorsSource,
  style: new ol.style.Style({
    fill: new ol.style.Fill({ color: 'rgba(255, 153, 0, 0.2)' }),
    stroke: new ol.style.Stroke({ color: '#ff9900', width: 2 })
  })
});

const blocksSource = new ol.source.Vector();
const blocksLayer = new ol.layer.Vector({
  source: blocksSource,
  style: new ol.style.Style({
    image: new ol.style.Circle({
      radius: 5,
      fill: new ol.style.Fill({ color: '#ff0000' }),
      stroke: new ol.style.Stroke({ color: '#ffffff', width: 1 })
    })
  })
});

// --------- MAPA ---------
const map = new ol.Map({
  target: 'map',
  layers: [baseGroup, schoolsLayer, sectorsLayer, blocksLayer],
  view: new ol.View({
    center: ol.proj.fromLonLat([-8.8, 43.2]),
    zoom: 11
  }),
  controls: []
});


// --------- SINCRONIZAR SELECT CON CAPA VISIBLE ---------
const basemapSelect = document.getElementById("basemap-select");
baseGroup.getLayers().forEach(layer => {
  if (layer.getVisible()) {
    basemapSelect.value = layer.get("title"); // Actualiza el <select> al cargar
  }
});

// Cambiar fondo al seleccionar
basemapSelect.addEventListener("change", function() {
  const selected = this.value;
  baseGroup.getLayers().forEach(layer => {
    layer.setVisible(layer.get("title") === selected);
  });
});

// ---------- PANEL DERECHO ----------
function showInfo(html) {
  document.getElementById("info-panel").innerHTML = html;
}

// ---------- ZOOM ADAPTATIVO ----------
function zoomToFeature(feature) {
  const geom = feature.getGeometry();
  if (geom.getType() === "Point") {
    map.getView().animate({ center: geom.getCoordinates(), zoom: 20, duration: 500 });
  } else {
    map.getView().fit(geom.getExtent(), { padding: [50, 50, 50, 50], duration: 500 });
  }
}

// ---------- PANEL IZQUIERDO (ESCUELAS) ----------
function updateSidebarList(schools) {
  const listEl = document.getElementById("elements-list");
  listEl.innerHTML = "";

  schools.forEach(school => {
    const schoolLi = document.createElement("li");
    schoolLi.innerHTML = `<b>${school.get("name")}</b>`;
    schoolLi.style.cursor = "pointer";

    schoolLi.onclick = () => {
      // Simular click sobre la geometría de la escuela
      zoomToFeature(school);

      // Limpiar y cargar sectores de la escuela
      sectorsSource.clear();
      blocksSource.clear();
      fetch(`${BACKEND_URL}/api/v1/${school.get("id")}/sectors/geojson`)
        .then(r => r.json())
        .then(geojson => {
          const features = new ol.format.GeoJSON().readFeatures(geojson, { featureProjection: 'EPSG:3857' });
          sectorsSource.addFeatures(features);
        });

      showInfo(`
        <b>Escuela:</b> ${school.get("name")}<br>
      `);

      // Guardar como último seleccionado
      lastSelectedFeature = school;
    };

    listEl.appendChild(schoolLi);
  });
}

// ---------- CARGAR ESCUELAS ----------
fetch(`${BACKEND_URL}/api/v1/schools/geojson`)
  .then(r => r.json())
  .then(geojson => {
    const features = new ol.format.GeoJSON().readFeatures(geojson, { featureProjection: 'EPSG:3857' });
    schoolsSource.addFeatures(features);
    updateSidebarList(features, [], []);
  })
  .catch(err => console.error("Error cargando escuelas:", err));

// ---------- CLICK MAPA ----------
let lastSelectedFeature = null;

function getFeatureByProperty(source, property, value) {
  return source.getFeatures().find(f => f.get(property) === value);
}

map.on('singleclick', function(evt) {
  let featureClicked = false;

  const getFeatureByLayer = (layer) =>
    map.forEachFeatureAtPixel(evt.pixel, f => f, { layerFilter: l => l === layer });

  const blockFeature = getFeatureByLayer(blocksLayer);
  const sectorFeature = getFeatureByLayer(sectorsLayer);
  const schoolFeature = getFeatureByLayer(schoolsLayer);

  // Bloque
  if (blockFeature) {
  const sectorFeature = getFeatureByProperty(sectorsSource, "id", blockFeature.get("sector_id"));
  const schoolFeature = getFeatureByProperty(schoolsSource, "id", sectorFeature.get("school_id"));
    showInfo(`
      <b>Escuela:</b> ${schoolFeature.get("name")}<br>
      <b>Sector:</b> ${sectorFeature.get("name")}<br>
      <b>Bloque:</b> ${blockFeature.get("name")}<br>
      <a href="/${schoolFeature.get("name")}/${sectorFeature.get("name")}/${blockFeature.get("name")}" target="_blank">Ver modelo 3D</a>
              `);
    zoomToFeature(blockFeature);
    lastSelectedFeature = blockFeature;
    featureClicked = true;
  }

  // Sector
  if (!featureClicked && sectorFeature) {
    blocksSource.clear();
    const schoolFeature = getFeatureByProperty(schoolsSource, "id", sectorFeature.get("school_id"));
    fetch(`${BACKEND_URL}/api/v1/${sectorFeature.get("id")}/blocks/geojson`)
      .then(r => r.json())
      .then(geojson => {
        const features = new ol.format.GeoJSON().readFeatures(geojson, { featureProjection: 'EPSG:3857' });
        blocksSource.addFeatures(features);
        updateSidebarList(schoolsSource.getFeatures(), sectorsSource.getFeatures(), features);
      });
    showInfo(`
      <b>Escuela:</b> ${schoolFeature.get("name")}<br>
      <b>Sector:</b> ${sectorFeature.get("name")}<br>
      `);
    zoomToFeature(sectorFeature);
    lastSelectedFeature = sectorFeature;
    featureClicked = true;
  }

  // Escuela
  if (!featureClicked && schoolFeature) {
    sectorsSource.clear();
    blocksSource.clear();
    fetch(`${BACKEND_URL}/api/v1/${schoolFeature.get("id")}/sectors/geojson`)
      .then(r => r.json())
      .then(geojson => {
        const features = new ol.format.GeoJSON().readFeatures(geojson, { featureProjection: 'EPSG:3857' });
        sectorsSource.addFeatures(features);
        updateSidebarList(schoolsSource.getFeatures(), features, []);
      });
    showInfo(`
      <b>Escuela:</b> ${schoolFeature.get("name")}<br>
      `);
    zoomToFeature(schoolFeature);
    lastSelectedFeature = schoolFeature;
    featureClicked = true;
  }

  // Click vacío → re-centrar último seleccionado
  if (!featureClicked) {
    blocksSource.clear();
    sectorsSource.clear();
    if (lastSelectedFeature) {
      zoomToFeature(lastSelectedFeature);
      const props = lastSelectedFeature.getProperties();
      const type = lastSelectedFeature.getGeometry().getType();
      if (type === "Point") {
        showInfo(`
          <b>Bloque:</b> ${props.name || "Sin nombre"}
          <br><a href="/${props.school_name || ''}/${props.sector_name || ''}/${props.name}" target="_blank">Ver modelo 3D</a>
        `);
      } else if (props.school_id) {
        showInfo(`<b>Sector:</b> ${props.name}`);
      } else {
        showInfo(`<b>Escuela:</b> ${props.name}`);
      }
    }
  }
});
