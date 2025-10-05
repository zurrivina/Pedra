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

// --------- FUENTES VECTORIALES ---------
const schoolsSource = new ol.source.Vector();
const sectorsSource = new ol.source.Vector();
const blocksSource = new ol.source.Vector();

// --------- ESTILOS ---------
const schoolNormalStyle = new ol.style.Style({
  stroke: new ol.style.Stroke({ color: 'rgba(1,101,165,0.8)' }),
  fill: new ol.style.Fill({ color: 'rgba(1,101,165,0.3)' })
});

const sectorNormalStyle = new ol.style.Style({
  stroke: new ol.style.Stroke({ color: 'rgba(59,32,137,0.8)' }),
  fill: new ol.style.Fill({ color: 'rgba(166,141,235,0.3)' })
});

const blockNormalStyle = new ol.style.Style({
  stroke: new ol.style.Stroke({ color: 'rgba(251,101,38,0.8)' }),
  fill: new ol.style.Fill({ color: 'rgba(249,169,113,0.7)' })
});

// --------- CAPAS VECTORIALES ---------
const schoolsLayer = new ol.layer.Vector({ source: schoolsSource, style: schoolNormalStyle });
const sectorsLayer = new ol.layer.Vector({ source: sectorsSource, style: sectorNormalStyle, visible: false });
const blocksLayer = new ol.layer.Vector({ source: blocksSource, style: blockNormalStyle, visible: false });

// --------- FUNCIÓN AUX: crear estilo punto+label ---------
function createPointLabelStyle(feature, type = 'School', radius = 6) {
  let normalStyle;
  if (type === 'School') normalStyle = schoolNormalStyle;
  else if (type === 'Sector') normalStyle = sectorNormalStyle;
  else if (type === 'Block') normalStyle = blockNormalStyle;

  const stroke = normalStyle.getStroke();
  const fill   = normalStyle.getFill();

  // Si la geometría es un polígono, calcular un punto central
  let pointGeom;
  const geom = feature.getGeometry();
  if (geom.getType() === 'Polygon' || geom.getType() === 'MultiPolygon') {
    pointGeom = geom.getInteriorPoint(); // devuelve un Point dentro del polígono
  } else {
    pointGeom = geom; // si ya es un Point
  }

  return new ol.style.Style({
    geometry: pointGeom, // usamos el punto central
    image: new ol.style.Circle({
      radius: radius,
      stroke: new ol.style.Stroke({
        color: stroke ? stroke.getColor() : '#000',
        width: 1.5
      }),
      fill: new ol.style.Fill({
        color: fill ? fill.getColor() : '#fff'
      })
    }),
    text: new ol.style.Text({
      text: feature.get('name') || '',
      font: '12px Calibri,sans-serif',
      fill: new ol.style.Fill({ color: '#000' }),
      stroke: new ol.style.Stroke({ color: '#fff', width: 3 }),
      offsetX: -radius - 4,
      offsetY: -radius - 4,
      textAlign: 'right',
      textBaseline: 'bottom'
    })
  });
}

// --------- CACHE DE HIJOS CARGADOS ---------
const schoolLoadedSectors = {};
const sectorLoadedBlocks = {};

// --------- FUNCIONES PARA CARGAR HIJOS ---------
function loadSectorsForSchool(school) {
  const schoolId = school.get("id");
  if (schoolLoadedSectors[schoolId]) return;
  schoolLoadedSectors[schoolId] = true;

  fetch(`${BACKEND_URL}/api/v1/${schoolId}/sectors/geojson`)
    .then(r => {
      if (!r.ok) throw new Error(`No se pudo cargar sectores de school ${schoolId}`);
      return r.json();
    })
    .then(geojson => {
      const features = new ol.format.GeoJSON().readFeatures(geojson, { featureProjection: 'EPSG:3857' });
      features.forEach(f => f.set("parentSchool", schoolId));
      sectorsSource.addFeatures(features);
      map.render();
    })
    .catch(err => console.error(err));
}

function loadBlocksForSector(sector) {
  const sectorId = sector.get("id");
  if (sectorLoadedBlocks[sectorId]) return;
  sectorLoadedBlocks[sectorId] = true;

  fetch(`${BACKEND_URL}/api/v1/${sectorId}/blocks/geojson`)
    .then(r => {
      if (!r.ok) throw new Error(`No se pudo cargar blocks de sector ${sectorId}`);
      return r.json();
    })
    .then(geojson => {
      const features = new ol.format.GeoJSON().readFeatures(geojson, { featureProjection: 'EPSG:3857' });
      features.forEach(f => f.set("parentSector", sectorId));
      blocksSource.addFeatures(features);
      map.render();
    })
    .catch(err => console.error(err));
}

// --------- FUNCIÓN DE ESTILO ADAPTATIVA ---------
function makeAdaptiveStyle(map, type = 'School', level = 'school') {
  let normalStyle;
  if (type === 'School') normalStyle = schoolNormalStyle;
  else if (type === 'Sector') normalStyle = sectorNormalStyle;
  else if (type === 'Block') normalStyle = blockNormalStyle;
  else normalStyle = new ol.style.Style();

  return function(feature) {
    try {
      if (!map || !map.getSize) return normalStyle;
      const mapSize = map.getSize();
      if (!mapSize || mapSize[0] === 0 || mapSize[1] === 0) return normalStyle;

      const geom = feature.getGeometry();
      if (!geom) return normalStyle;

      const zoom = map.getView().getZoom();

      if (geom.getType() === 'Point') {
        feature.set(`isPolygon_${level}`, false);
        return createPointLabelStyle(feature, type);
      }

      const extent = geom.getExtent();
      const bottomLeft = map.getPixelFromCoordinate([extent[0], extent[1]]);
      const topRight   = map.getPixelFromCoordinate([extent[2], extent[3]]);
      if (!Array.isArray(bottomLeft) || !Array.isArray(topRight)) {
        feature.set(`isPolygon_${level}`, true);
        return normalStyle;
      }

      const widthPx  = Math.max(1, Math.abs(topRight[0] - bottomLeft[0]));
      const heightPx = Math.max(1, Math.abs(topRight[1] - bottomLeft[1]));
      const areaPx   = widthPx * heightPx;
      const mapAreaPx = Math.max(1, mapSize[0] * mapSize[1]);
      const ratio = areaPx / mapAreaPx;

      const showPolygon = ratio >= 0.01;
      feature.set(`isPolygon_${level}`, showPolygon);

      // Cargar hijos dinámicamente si se expande
      if (showPolygon && type === 'School') loadSectorsForSchool(feature);
      if (showPolygon && type === 'Sector') loadBlocksForSector(feature);

      if (!showPolygon) return createPointLabelStyle(feature, type);
      return normalStyle;

    } catch (err) {
      console.error('Adaptive style error:', err);
      return normalStyle;
    }
  };
}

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

// --------- ASIGNACIÓN DE ESTILOS ADAPTATIVOS ---------
schoolsLayer.setStyle(makeAdaptiveStyle(map, 'School', 'school'));
sectorsLayer.setStyle(feature => {
  const parentSchool = feature.get('parentSchool');
  const schoolFeature = schoolsSource.getFeatures().find(s => s.get('id') === parentSchool);
  if (!schoolFeature?.get('isPolygon_school')) return null;
  return makeAdaptiveStyle(map, 'Sector', 'sector')(feature);
});
blocksLayer.setStyle(feature => {
  const parentSector = feature.get('parentSector');
  const sectorFeature = sectorsSource.getFeatures().find(s => s.get('id') === parentSector);
  if (!sectorFeature?.get('isPolygon_sector')) return null;
  return makeAdaptiveStyle(map, 'Block', 'block')(feature);
});

// --------- CONTROL DE VISIBILIDAD JERÁRQUICA ---------
function updateLayerVisibility() {
  const showSectors = schoolsSource.getFeatures().some(f => f.get('isPolygon_school'));
  const showBlocks  = sectorsSource.getFeatures().some(f => {
    const parentSchool = f.get('parentSchool');
    const schoolFeature = schoolsSource.getFeatures().find(s => s.get('id') === parentSchool);
    return schoolFeature?.get('isPolygon_school') && f.get('isPolygon_sector');
  });

  sectorsLayer.setVisible(showSectors);
  blocksLayer.setVisible(showBlocks);
}

map.getView().on('change:resolution', () => {
  map.render();
  updateLayerVisibility();
});
map.on('postrender', updateLayerVisibility);

function zoomToPolygonFeature(feature, type = 'School') {
  const view = map.getView();
  const geom = feature.getGeometry();
  if (!geom) return;

  const mapSize = map.getSize();
  if (!mapSize) return;

  const extent = geom.getExtent();
  const mapWidth = mapSize[0];
  const mapHeight = mapSize[1];

  // Función auxiliar para calcular ratio en pixels dado un zoom
  function calcRatioAtZoom(zoom) {
    const resolution = view.getResolutionForZoom(zoom);
    const widthPx = (extent[2] - extent[0]) / resolution;
    const heightPx = (extent[3] - extent[1]) / resolution;
    const areaPx = widthPx * heightPx;
    const mapAreaPx = mapWidth * mapHeight;
    return areaPx / mapAreaPx;
  }

  // Simulamos incremento de zoom hasta que el ratio >= 0.01
  let zoom = view.getZoom();
  let targetZoom = zoom;
  const maxZoom = view.getMaxZoom() || 19;
  while (zoom <= maxZoom) {
    const ratio = calcRatioAtZoom(zoom);
    if (ratio >= 0.01) {
      targetZoom = zoom + 0.5; // un poco más para asegurar visibilidad
      break;
    }
    zoom += 0.5;
  }

  // Centro del polígono
  const center = (geom.getType() === 'Polygon' || geom.getType() === 'MultiPolygon') ?
                 geom.getInteriorPoint().getCoordinates() :
                 geom.getCoordinates();

  // Animamos al targetZoom
  view.animate({ center: center, zoom: targetZoom, duration: 700 });
}




// ---------- CARGAR ESCUELAS ----------
fetch(`${BACKEND_URL}/api/v1/schools/geojson`)
  .then(r => r.json())
  .then(geojson => {
    const features = new ol.format.GeoJSON().readFeatures(geojson, { featureProjection: 'EPSG:3857' });
    schoolsSource.addFeatures(features);
    map.render();
  })
  .catch(err => console.error("Error cargando escuelas:", err));

// ---------- CLICK MAPA ----------
map.on('singleclick', function(evt) {
  const feature = map.forEachFeatureAtPixel(evt.pixel, f => f);
  if (!feature) return;

  const props = feature.getProperties();
  let type;
  if (feature.get('isPolygon_school') === false) type = 'School';
  else if (feature.get('isPolygon_sector') === false) type = 'Sector';
  else type = 'Block';

  showInfo(`<b>${type}:</b> ${props.name || 'Sin nombre'}<br>`);

  // Zoom automático a polígono si es School o Sector
  if (type === 'School' || type === 'Sector') {
    zoomToPolygonFeature(feature, type);
  }
});

// ---------- PANEL ----------
function showInfo(html) {
  document.getElementById("info-panel").innerHTML = html;
}

// ---------- SINCRONIZAR SELECT CON CAPA VISIBLE ----------
const basemapSelect = document.getElementById("basemap-select");
baseGroup.getLayers().forEach(layer => {
  if (layer.getVisible()) basemapSelect.value = layer.get("title");
});
basemapSelect.addEventListener("change", function() {
  const selected = this.value;
  baseGroup.getLayers().forEach(layer => {
    layer.setVisible(layer.get("title") === selected);
  });
});