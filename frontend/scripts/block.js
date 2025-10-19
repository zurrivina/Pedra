import { 
  createViewer, 
  loadTileset, 
  loadLinesFromDb, 
  enableLabelSeparation, 
  addLabels, 
  loadConfig, 
  getColorByGrade, 
  getLineWidthByGrade,
  createTimeControls, 
  removeTimeControls, 
  updateSunTime, 
  timeLabel, 
  timeSlider
} from './block-utils.js';

let tileset;
let allPositions = [];
let labelData = [];
let lineEntities = [];
let labelEntities = [];
let shadowsVisible = false;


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

  const viewer = createViewer("cesium-container");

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

  // Panel lateral
  const leftPanel = document.createElement('div');
  leftPanel.id = 'left-panel';
  document.body.appendChild(leftPanel);

  const infoContainer = document.createElement('div');
  infoContainer.id = 'infoContainer';
  leftPanel.appendChild(infoContainer);

  const createButton = (text, className, onClick) => {
    const btn = document.createElement('button');
    btn.textContent = text;
    btn.className = className;
    btn.onclick = onClick;
    leftPanel.appendChild(btn);
    return btn;
  };

  let labelsVisible = true;
  let linesVisible = true;
  let selectedEntity = null;

  const labelBtn = createButton('Ocultar grados', 'label-btn', () => {
    labelsVisible = !labelsVisible;
    labelBtn.textContent = labelsVisible ? 'Ocultar grados' : 'Mostrar grados';
    
    if (labelEntities.length > 0) {
      labelEntities.forEach(entity => {
        if (entity.label) entity.label.show = labelsVisible;
      });
    } else {
      let foundLabels = 0;
      viewer.entities.values.forEach(entity => {
        if (entity.label && entity.customAttributes?.type === 'label') {
          entity.label.show = labelsVisible;
          foundLabels++;
        }
      });
      console.log(`Se ${labelsVisible ? 'mostraron' : 'ocultaron'} ${foundLabels} etiquetas`);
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

  // Botón líneas
  const lineBtn = createButton('Ocultar líneas', 'line-btn', () => {
    linesVisible = !linesVisible;
    lineBtn.textContent = linesVisible ? 'Ocultar líneas' : 'Mostrar líneas';
    viewer.entities.values.forEach(e => {
      if (e.polyline && e.customAttributes?.type === 'line') {
        e.polyline.show = linesVisible;
      }
    });
  });

  // Botón centrar
  createButton('Centrar', 'center-btn', () => {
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
      viewer.zoomTo(tileset);
    } else {
      console.warn('No hay elementos para centrar');
    }
  });

// Botón sombras
const shadowBtn = createButton('Activar sombras', 'shadow-btn', () => {
  shadowsVisible = !shadowsVisible;
  shadowBtn.textContent = shadowsVisible ? 'Desactivar sombras' : 'Activar sombras';

  viewer.scene.shadowMap.enabled = shadowsVisible;
  viewer.shadows = shadowsVisible;

  if (tileset) tileset.shadows = shadowsVisible ? Cesium.ShadowMode.ENABLED : Cesium.ShadowMode.DISABLED;
  if (lineEntities) {
    lineEntities.forEach(line => {
      if (line.polyline) {
        line.polyline.shadows = shadowsVisible ? Cesium.ShadowMode.ENABLED : Cesium.ShadowMode.DISABLED;
      }
    });
  }

  if (shadowsVisible) {
    createTimeControls(leftPanel);
    updateSunTime(parseFloat(timeSlider.value));
  } else {
    removeTimeControls();
  }
});

  // === HANDLER UNIFICADO ===
  const handler = new Cesium.ScreenSpaceEventHandler(viewer.canvas);
  let popupElement = null;
  let popupTrackedEntity = null;

  handler.setInputAction(event => {
    const mousePos = event.position;
    let closestEntity = null;
    let minDist = 25;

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
      showFloatingInfo(viewer, selectedEntity);
    } else {
      if (selectedEntity) resetEntity(selectedEntity);
      selectedEntity = null;
      hideFloatingInfo(viewer);
    }
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

  // === FUNCIONES DE RESALTADO ===
  function highlightEntity(e) {
    const grades = [e.customAttributes?.grade, e.customAttributes?.grade_ss]
                    .filter(g => g && g.trim() !== "");
    const minGrade = grades.length ? grades.sort().at(-1) : "";
    const lineColor = getColorByGrade(minGrade);
    e.polyline.material = new Cesium.ColorMaterialProperty(lineColor.withAlpha(0.6));

    const positions = e.polyline.positions.getValue(Cesium.JulianDate.now());
    const { heading, pitch } = calculateDirectionToTileset(positions, tileset);

    if (positions?.length) {
      const boundingSphere = Cesium.BoundingSphere.fromPoints(positions);
      viewer.camera.flyToBoundingSphere(boundingSphere, {
        offset: new Cesium.HeadingPitchRange(heading, pitch, boundingSphere.radius * 5)
      });
    }
  }

  function resetEntity(e) {
    const grades = [e.customAttributes?.grade, e.customAttributes?.grade_ss]
                    .filter(g => g && g.trim() !== "");
    const minGrade = grades.length ? grades.sort().at(-1) : "";
    const lineColor = getColorByGrade(minGrade);
    const lineWidth = getLineWidthByGrade(minGrade);
    e.polyline.material = new Cesium.ColorMaterialProperty(lineColor.withAlpha(0.4));
    e.polyline.width = lineWidth;
  }

  // === POPUP FLOTANTE ===
  function showFloatingInfo(viewer, entity) {
    hideFloatingInfo(viewer);
    popupTrackedEntity = entity;
    const attrs = entity.customAttributes;

    popupElement = document.createElement('div');
    popupElement.className = 'floating-info';
    popupElement.innerHTML = `
      <div class="info-header"><strong>${attrs.name || 'Sin nombre'}</strong></div>
      <div class="info-content">
        ${attrs.grade ? `<div><b>Grado:</b> ${attrs.grade}</div>` : ''}
        ${attrs.grade_ss ? `<div><b>Grado(ss):</b> ${attrs.grade_ss}</div>` : ''}
        <div><b>Longitud:</b> ${attrs.length?.toFixed?.(2) ?? '0'} m</div>
        <div><b>Altura:</b> ${attrs.height?.toFixed?.(2) ?? '0'} m</div>
      </div>`;
    document.body.appendChild(popupElement);
    viewer.scene.postRender.addEventListener(updatePopupPosition);
  }

  function hideFloatingInfo(viewer) {
    if (popupElement) popupElement.remove();
    popupElement = null;
    popupTrackedEntity = null;
    viewer.scene.postRender.removeEventListener(updatePopupPosition);
  }

  function updatePopupPosition() {
    if (!popupTrackedEntity || !popupElement) return;
    const positions = popupTrackedEntity.polyline.positions.getValue(Cesium.JulianDate.now());
    if (!positions || positions.length < 2) return;

    const midIndex = Math.floor(positions.length / 2);
    const midpoint = Cesium.Cartesian3.midpoint(
      positions[midIndex],
      positions[midIndex + 1] || positions[midIndex],
      new Cesium.Cartesian3()
    );
    const windowPos = Cesium.SceneTransforms.wgs84ToWindowCoordinates(viewer.scene, midpoint);
    if (!windowPos) return;

    const cameraDir = viewer.camera.directionWC;
    const pitchDeg = Cesium.Math.toDegrees(Math.asin(cameraDir.z));
    let offsetY = -25;
    if (pitchDeg < -30) offsetY -= 20;
    if (pitchDeg > -5) offsetY += 15;

    popupElement.style.left = `${windowPos.x + 50}px`;
    popupElement.style.top = `${windowPos.y + offsetY}px`;
  }
});

// === UTILIDADES ===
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
  const start = positions[0];
  const end = positions[positions.length - 1];
  const midpoint = Cesium.Cartesian3.midpoint(start, end, new Cesium.Cartesian3());
  const tilesetCenter = tileset.boundingSphere.center;
  const midCarto = Cesium.Cartographic.fromCartesian(midpoint);
  const targetCarto = Cesium.Cartographic.fromCartesian(tilesetCenter);
  const deltaLon = targetCarto.longitude - midCarto.longitude;
  const deltaLat = targetCarto.latitude - midCarto.latitude;
  let heading = Math.atan2(deltaLon, deltaLat);
  if (heading < 0) heading += Cesium.Math.TWO_PI;
  const deltaHeight = targetCarto.height - midCarto.height;
  const horizontalDistance = Cesium.Cartesian3.distance(
    Cesium.Cartesian3.fromRadians(midCarto.longitude, midCarto.latitude, 0),
    Cesium.Cartesian3.fromRadians(targetCarto.longitude, targetCarto.latitude, 0)
  );
  const pitch = -Math.atan2(deltaHeight, horizontalDistance);
  return { heading, pitch };
}
