import 'https://cdn.jsdelivr.net/npm/ol@v7.4.0/Overlay.js';

// Capa base OSM
const osm = new ol.layer.Tile({
  source: new ol.source.OSM()
});

// Capa vectorial para escuelas
const schoolsSource = new ol.source.Vector();
const schoolsLayer = new ol.layer.Vector({
  source: schoolsSource,
  style: new ol.style.Style({
    fill: new ol.style.Fill({ color: 'rgba(0, 153, 255, 0.2)' }),
    stroke: new ol.style.Stroke({ color: '#0099ff', width: 2 })
  })
});

// Capa vectorial para sectores
const sectorsSource = new ol.source.Vector();
const sectorsLayer = new ol.layer.Vector({
  source: sectorsSource,
  style: new ol.style.Style({
    fill: new ol.style.Fill({ color: 'rgba(255, 153, 0, 0.2)' }),
    stroke: new ol.style.Stroke({ color: '#ff9900', width: 2 })
  })
});

// Mapa
const map = new ol.Map({
  target: 'map',
  layers: [osm, schoolsLayer, sectorsLayer],
  view: new ol.View({
    center: ol.proj.fromLonLat([-8.8, 43.2]),
    zoom: 11
  })
});

// Popup para info al hacer click
const popup = document.createElement('div');
popup.className = 'ol-popup';
const overlay = new ol.Overlay({
  element: popup,
  autoPan: true,
  autoPanAnimation: { duration: 250 }
});
map.addOverlay(overlay);

// Cargar escuelas al iniciar
fetch('/api/v1/schools/geojson')
  .then(r => r.json())
  .then(geojson => {
    const features = new ol.format.GeoJSON().readFeatures(geojson, {
      featureProjection: 'EPSG:3857'
    });
    schoolsSource.addFeatures(features);
  });

// Al hacer click en una escuela, cargar sectores
map.on('singleclick', function(evt) {
  overlay.setPosition(undefined);
  const feature = map.forEachFeatureAtPixel(evt.pixel, f => f, {layerFilter: l => l === schoolsLayer});
  if (feature) {
    const props = feature.getProperties();
    popup.innerHTML = `<b>Escuela:</b> ${props.name || ''}<br>ID: ${props.id || ''}`;
    overlay.setPosition(evt.coordinate);
    // Cargar sectores de la escuela seleccionada
    sectorsSource.clear();
    fetch(`/api/v1/schools/${props.id}/sectors/geojson`)
      .then(r => r.json())
      .then(geojson => {
        const features = new ol.format.GeoJSON().readFeatures(geojson, {
          featureProjection: 'EPSG:3857'
        });
        sectorsSource.addFeatures(features);
      });
  // TODO: añadir puntos en los bloques
  // TODO: click en bloque, abrir popup con info del bloque
  // TODO: en el popup, añadir boton con enlace a la página del bloque
  } else {
    // Si se hace click fuera de una escuela, limpiar sectores
    sectorsSource.clear();
  }
});
