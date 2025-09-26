import 'https://cdn.jsdelivr.net/npm/ol@v7.4.0/Overlay.js';
const BACKEND_URL = window.BACKEND_URL;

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

// Capa vectorial para bloques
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

// Mapa
const map = new ol.Map({
  target: 'map',
  layers: [osm, schoolsLayer, sectorsLayer, blocksLayer],
  view: new ol.View({
    center: ol.proj.fromLonLat([-8.8, 43.2]),
    zoom: 11
  })
});

// Popup para info al hacer click (solo para sectores y bloques)
const popup = document.createElement('div');
popup.className = 'ol-popup';
const closer = document.createElement('a');
closer.className = 'ol-popup-closer';
closer.href = '#';
closer.innerHTML = 'x';
popup.appendChild(closer);

const popupContent = document.createElement('div');
popup.appendChild(popupContent);

const overlay = new ol.Overlay({
  element: popup,
  autoPan: true,
  autoPanAnimation: { duration: 250 }
});
map.addOverlay(overlay);

// Cerrar popup al hacer clic en la 'x'
closer.onclick = function() {
    overlay.setPosition(undefined);
    return false;
};

// Cargar escuelas al iniciar
fetch(`${BACKEND_URL}/api/v1/schools/geojson`)
  .then(r => r.json())
  .then(geojson => {
    const features = new ol.format.GeoJSON().readFeatures(geojson, {
      featureProjection: 'EPSG:3857'
    });
    schoolsSource.addFeatures(features);
  })
  .catch(err => console.error("Error cargando escuelas:", err));

// Al hacer click en una escuela, cargar sectores (sin popup)
map.on('singleclick', function(evt) {
    overlay.setPosition(undefined);
    const feature = map.forEachFeatureAtPixel(evt.pixel, f => f, {layerFilter: l => l === schoolsLayer});
    if (feature) {
        const props = feature.getProperties();
        
        // Mostrar nombre de la escuela como título o en consola (sin popup)
        console.log(`Escuela seleccionada: ${props.name || ''} (ID: ${props.id || ''})`);
        
        // Cargar sectores de la escuela seleccionada
        sectorsSource.clear();
        blocksSource.clear(); 
        
        fetch(`${BACKEND_URL}/api/v1/${props.id}/sectors/geojson`)
            .then(r => r.json())
            .then(geojson => {
                const features = new ol.format.GeoJSON().readFeatures(geojson, {
                    featureProjection: 'EPSG:3857'
                });
                sectorsSource.addFeatures(features);
            });
    } else {
        // Si se hace click fuera de una escuela, limpiar sectores y bloques
        sectorsSource.clear();
        blocksSource.clear();
        overlay.setPosition(undefined);
    }
});

// Al hacer click en un sector, cargar bloques y mostrar popup
map.on('singleclick', function(evt) {
    const sectorFeature = map.forEachFeatureAtPixel(evt.pixel, f => f, {layerFilter: l => l === sectorsLayer});
    if (sectorFeature) {
        const props = sectorFeature.getProperties();
        popupContent.innerHTML = `<b>Sector:</b> ${props.name || ''}<br>ID: ${props.id || ''}`;
        overlay.setPosition(evt.coordinate);
        
        // Cargar bloques del sector seleccionado
        blocksSource.clear();
        
        fetch(`${BACKEND_URL}/api/v1/${props.id}/blocks/geojson`)
            .then(r => r.json())
            .then(geojson => {
                const features = new ol.format.GeoJSON().readFeatures(geojson, {
                    featureProjection: 'EPSG:3857'
                });
                blocksSource.addFeatures(features);
            });
    }
});

// Click en bloque, abrir popup con info del bloque
map.on('singleclick', function(evt) {
  const schoolFeature = map.forEachFeatureAtPixel(evt.pixel, f => f, {layerFilter: l => l === schoolsLayer});
  const sectorFeature = map.forEachFeatureAtPixel(evt.pixel, f => f, {layerFilter: l => l === sectorsLayer});
  const blockFeature = map.forEachFeatureAtPixel(evt.pixel, f => f, {layerFilter: l => l === blocksLayer});

  if (blockFeature) {
    const schoolProps = schoolFeature.getProperties();
    const sectorProps = sectorFeature.getProperties();
    const blockProps = blockFeature.getProperties();
    
    // Construir contenido del popup
    popupContent.innerHTML = `
        <b>Bloque:</b> ${blockProps.name || 'Sin nombre'}<br>
        <b>ID:</b> ${blockProps.id || 'N/A'}
        <a href="/${schoolProps.name}/${sectorProps.name}/${blockProps.name}" class="block-button" target="_blank" rel="noopener noreferrer">Ver modelo 3D</a>
    `;
    overlay.setPosition(evt.coordinate);
  }
});