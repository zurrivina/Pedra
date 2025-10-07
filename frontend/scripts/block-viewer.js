import { 
  createViewer, 
  loadTileset, 
  loadLinesFromDb, 
  enableLabelSeparation, 
  addLabels, 
  loadConfig, 
  getColorByGrade, 
  getLineWidthByGrade 
} from './block-utils.js';

let tileset;
let allPositions = [];
let labelData = [];
let lineEntities = [];
let labelEntities = [];

// =========================
// Inicialización del viewer
// =========================
document.addEventListener('DOMContentLoaded', async () => {
  if (typeof Cesium === 'undefined') {
    console.error('Cesium no se ha cargado correctamente');
    return;
  }

  const config = window.viewerConfig || {};
  const { school, sector, block } = config;
  if (!school || !sector || !block) {
    console.error('Faltan parámetros en viewerConfig:', config);
    return;
  }

  try {
      await loadConfig();
      console.log('Configuración cargada correctamente');
  } catch (err) {
    console.error('Error cargando configuración:', err);
    return;
  }

  const viewer = createViewer("cesiumContainer");

  try {
    tileset = await loadTileset(viewer, school, sector, block);
    const linesResult = await loadLinesFromDb(viewer, school, sector, block);
    allPositions = linesResult.allPositions;
    lineEntities = linesResult.lineEntities;
    labelData = linesResult.labelData;
    
  } catch (err) {
    console.error("Error cargando datos:", err);
  }

  enableLabelSeparation(viewer);

  if (allPositions.length > 0) {
    const boundingSphere = Cesium.BoundingSphere.fromPoints(allPositions);
    viewer.camera.flyToBoundingSphere(boundingSphere, {
      duration: 1,
      offset: new Cesium.HeadingPitchRange(
        Cesium.Math.toRadians(0),
        Cesium.Math.toRadians(-35),
        boundingSphere.radius * 5
      ),
      complete: () => addLabels(viewer, labelData)
    });
  } else {
    addLabels(viewer, labelData);
  }

// Panel de información
const infoPanel = document.createElement('div');
infoPanel.id = 'infoPanel';
document.body.appendChild(infoPanel);

// Contenedor de botones
const controls = document.createElement('div');
controls.id = 'viewerControls';
document.body.appendChild(controls);

// Función para crear botones con clases CSS
const createButton = (text, className, onClick) => {
  const btn = document.createElement('button');
  btn.textContent = text;
  btn.className = className;
  btn.onclick = onClick;
  controls.appendChild(btn);
  return btn;
};

let labelsVisible = true;
let linesVisible = true;
let selectedEntity = null;

// Botón de etiquetas
const labelBtn = createButton('Ocultar etiquetas', 'label-btn', () => {
  labelsVisible = !labelsVisible;
  labelBtn.textContent = labelsVisible ? 'Ocultar etiquetas' : 'Mostrar etiquetas';
  
  // Método 1: Usar el array de labelEntities si está disponible
  if (labelEntities.length > 0) {
    labelEntities.forEach(entity => {
      if (entity.label) {
        entity.label.show = labelsVisible;
      }
    });
  } 
  // Método 2: Buscar por el tipo en customAttributes
  else {
    let foundLabels = 0;
    viewer.entities.values.forEach(entity => {
      if (entity.label && entity.customAttributes && entity.customAttributes.type === 'label') {
        entity.label.show = labelsVisible;
        foundLabels++;
      }
    });
    console.log(`Se ${labelsVisible ? 'mostraron' : 'ocultaron'} ${foundLabels} etiquetas`);
    
    // Si no encontramos etiquetas, intentar buscarlas de otra forma
    if (foundLabels === 0) {
      viewer.entities.values.forEach(entity => {
        if (entity.label) {
          entity.label.show = labelsVisible;
          foundLabels++;
        }
      });
      console.log(`Método alternativo: ${foundLabels} etiquetas afectadas`);
    }
  }
});
// Botón de líneas
const lineBtn = createButton('Ocultar líneas', 'line-btn', () => {
  linesVisible = !linesVisible;
  lineBtn.textContent = linesVisible ? 'Ocultar líneas' : 'Mostrar líneas';
  
  viewer.entities.values.forEach(e => {
    if (e.polyline && e.customAttributes?.type === 'line') {
      e.polyline.show = linesVisible;
    }
  });
});

// Botón de centrar
const centerBtn = createButton('Centrar', 'center-btn', () => {
  // Intentar usar las líneas primero, luego el tileset
  if (allPositions.length > 0) {
    const boundingSphere = Cesium.BoundingSphere.fromPoints(allPositions);
    viewer.camera.flyToBoundingSphere(boundingSphere, {
      duration: 0.5,
      offset: new Cesium.HeadingPitchRange(
        Cesium.Math.toRadians(0),
        Cesium.Math.toRadians(-35),
        boundingSphere.radius * 5.0
      )
    });
  } else if (tileset) {
    // Si no hay líneas, centrar en el tileset
    viewer.zoomTo(tileset);
  } else {
    console.warn('No hay elementos para centrar');
  }
});

  // Selección de líneas
  const handler = new Cesium.ScreenSpaceEventHandler(viewer.canvas);
  handler.setInputAction(event => {
    const mousePos = event.position;
    let closestEntity = null;
    let minDist = 25; // píxeles de sensibilidad

    viewer.entities.values.forEach(e => {
      if (e.polyline && e.customAttributes?.type === 'line') {
        const positions = e.polyline.positions.getValue(Cesium.JulianDate.now());
        for (let i = 0; i < positions.length - 1; i++) {
          const p0 = positions[i];
          const p1 = positions[i + 1];
          const win0 = Cesium.SceneTransforms.wgs84ToWindowCoordinates(viewer.scene, p0);
          const win1 = Cesium.SceneTransforms.wgs84ToWindowCoordinates(viewer.scene, p1);
          if (win0 && win1) {
            const dist = pointToSegmentDistance(mousePos, win0, win1);
            if (dist < minDist) { minDist = dist; closestEntity = e; }
          }
        }
      }
    });

    if (closestEntity) {
      if (selectedEntity && selectedEntity !== closestEntity) resetEntity(selectedEntity);
      selectedEntity = closestEntity;
      highlightEntity(selectedEntity);
      showInfo(selectedEntity.customAttributes);
    } else {
      if (selectedEntity) resetEntity(selectedEntity);
      selectedEntity = null;
      infoPanel.style.display = 'none';
    }
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

  function highlightEntity(e) {
    const grades = [e.customAttributes?.grade, e.customAttributes?.grade_ss]
                   .filter(g => g && g.trim() !== "")
    const minGrade =  grades.length ? grades.sort().at(-1) : ""
    const lineColor = getColorByGrade(minGrade);
    e.polyline.material = new Cesium.ColorMaterialProperty(lineColor.withAlpha(0.6));

    const positions = e.polyline.positions.getValue(Cesium.JulianDate.now());
    const { heading, pitch } = calculateDirectionToTileset(positions, tileset);

    //zoom to the polyline
    if (e.polyline.positions) {
        const positions = e.polyline.positions.getValue(Cesium.JulianDate.now());
        const boundingSphere = Cesium.BoundingSphere.fromPoints(positions);
        viewer.camera.flyToBoundingSphere(boundingSphere, {
        offset: new Cesium.HeadingPitchRange(heading, pitch, boundingSphere.radius * 5)
        });
    }
  }

  function resetEntity(e) {
    const grades = [e.customAttributes?.grade, e.customAttributes?.grade_ss]
                   .filter(g => g && g.trim() !== "")
    const minGrade =  grades.length ? grades.sort().at(-1) : ""
    const lineColor = getColorByGrade(minGrade);
    const lineWidth = getLineWidthByGrade(minGrade);
    e.polyline.material = new Cesium.ColorMaterialProperty(lineColor.withAlpha(0.4));
    e.polyline.width = lineWidth;
  }

  function showInfo(attrs) {
    infoPanel.style.display = 'block';

    let html = `<b>Nombre:</b> ${attrs.name ?? ''}<br>`;
    if (attrs.grade && attrs.grade.trim() !== '') {
      html += `<b>Grado:</b> ${attrs.grade}<br>`;
    }
    if (attrs.grade_ss && attrs.grade_ss.trim() !== '') {
      html += `<b>Grado(ss):</b> ${attrs.grade_ss}<br>`;
    }
    html += `
      <b>Longitud (m):</b> ${attrs.length?.toFixed?.(2) ?? ''}<br>
      <b>Altura (m):</b> ${attrs.height?.toFixed?.(2) ?? ''}
    `;

  infoPanel.innerHTML = html;
}

  function pointToSegmentDistance(mouse, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    if (dx === 0 && dy === 0) return Math.hypot(mouse.x - a.x, mouse.y - a.y);
    const t = ((mouse.x - a.x) * dx + (mouse.y - a.y) * dy) / (dx*dx + dy*dy);
    const projX = a.x + Math.max(0, Math.min(1, t)) * dx;
    const projY = a.y + Math.max(0, Math.min(1, t)) * dy;
    return Math.hypot(mouse.x - projX, mouse.y - projY);
  }

  function calculateDirectionToTileset(positions, tileset) {
    if (positions.length < 2) return { heading: 0, pitch: -Cesium.Math.PI_OVER_FOUR };

    // Punto medio entre inicio y fin
    const start = positions[0];
    const end = positions[positions.length - 1];
    const midpoint = Cesium.Cartesian3.midpoint(start, end, new Cesium.Cartesian3());

    // Centro del tileset
    const tilesetCenter = tileset.boundingSphere.center;

    // Convertir ambos a cartográficas
    const midCarto = Cesium.Cartographic.fromCartesian(midpoint);
    const targetCarto = Cesium.Cartographic.fromCartesian(tilesetCenter);

    // Diferencias
    const deltaLon = targetCarto.longitude - midCarto.longitude;
    const deltaLat = targetCarto.latitude - midCarto.latitude;

    // Heading (dirección horizontal)
    let heading = Math.atan2(deltaLon, deltaLat);
    if (heading < 0) heading += Cesium.Math.TWO_PI;

    // Diferencia de altura
    const deltaHeight = targetCarto.height - midCarto.height;

    // Distancia horizontal en el plano
    const horizontalDistance = Cesium.Cartesian3.distance(
        Cesium.Cartesian3.fromRadians(midCarto.longitude, midCarto.latitude, 0),
        Cesium.Cartesian3.fromRadians(targetCarto.longitude, targetCarto.latitude, 0)
    );

    // Pitch (inclinación vertical)
    const pitch = -Math.atan2(deltaHeight, horizontalDistance);

    return {
        heading,
        pitch
    };
}

});


