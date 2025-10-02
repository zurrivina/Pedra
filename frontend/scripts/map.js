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

// Escuelas (borde verde suave, relleno casi transparente)
const schoolsSource = new ol.source.Vector();
const schoolsLayer = new ol.layer.Vector({
  source: schoolsSource,
  style: new ol.style.Style({
    stroke: new ol.style.Stroke({ color: 'rgba(167, 100, 0, 0.8)', width: 2 }),
    fill: new ol.style.Fill({ color: 'rgba(125, 107, 46, 0.05)' }) // relleno muy tenue
  })
});

// Sectores (borde verde más oscuro, relleno transparente)
const sectorsSource = new ol.source.Vector();
const sectorsLayer = new ol.layer.Vector({
  source: sectorsSource,
  style: new ol.style.Style({
    stroke: new ol.style.Stroke({ color: 'rgba(27, 87, 35, 0.8)', width: 2 }),
    fill: new ol.style.Fill({ color: 'rgba(27, 87, 35, 0.03)' }) // casi transparente
  })
});

// Bloques (círculos opacos con relleno verde intenso)
const blocksSource = new ol.source.Vector();
const blocksLayer = new ol.layer.Vector({
  source: blocksSource,
  style: new ol.style.Style({
    image: new ol.style.Circle({
      radius: 4,
      fill: new ol.style.Fill({ color: 'rgba(255, 123, 0, 0.9)' }), // verde intenso y opaco
      stroke: new ol.style.Stroke({ color: 'rgba(97, 66, 0, 1)', width: 1.5 }) // borde sutil para resaltar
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
    basemapSelect.value = layer.get("title");
  }
});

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

      showInfo(`<b>Escuela:</b> ${school.get("name")}<br>`);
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
    updateSidebarList(features);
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
      });
    showInfo(`<b>Escuela:</b> ${schoolFeature.get("name")}<br>`);
    zoomToFeature(schoolFeature);
    lastSelectedFeature = schoolFeature;
    featureClicked = true;
  }

  // Click vacío → re-centrar último seleccionado
  if (!featureClicked && lastSelectedFeature) {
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
});
