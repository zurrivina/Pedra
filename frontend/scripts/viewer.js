console.log('=== PEDRA VIEWER DEBUG ===');
console.log('Cesium loaded:', typeof Cesium !== 'undefined');
console.log('Viewer config:', window.viewerConfig);
console.log('Cesium Ion token configured:', !!Cesium.Ion?.defaultAccessToken);

import { createViewer, loadTileset, loadLinesFromJSON, enableLabelSeparation, addLabels } from './app.js';

let allPositions;

document.addEventListener('DOMContentLoaded', async () => {
  if (typeof Cesium === 'undefined') {
    console.error('Cesium no se ha cargado correctamente');
    return;
  }

  // Obtener configuración de window.viewerConfig (inyectado por el server)
  const config = window.viewerConfig || {};
  const { school, sector, block } = config;
  
  if (!school || !sector || !block) {
    console.error('Configuración faltante. La URL debe ser: /school/sector/block');
    // Mostrar mensaje de error
    document.getElementById('cesiumContainer').innerHTML = 
      '<div style="color: white; padding: 20px; text-align: center; background: rgba(0,0,0,0.8);">' +
      '<h2>URL incorrecta</h2>' +
      '<p>Formato esperado: http://localhost/nombre-escuela/nombre-sector/nombre-bloque</p>' +
      '<p>Ejemplo: http://localhost/costa-da-morte/mens/placas</p>' +
      '</div>';
    return;
  }
  const viewer = createViewer("cesiumContainer");

  let labelData;
  let boundingSphere;
  try {
    // Usar los parámetros de la URL en lugar de window.viewerConfig
    await loadTileset(viewer, school, sector, block);
    const result = await loadLinesFromJSON(viewer, school, sector, block);
    allPositions = result.allPositions;
    labelData = result.labelData;
  } catch (err) {
    console.error("Error cargando datos:", err);
  }

  enableLabelSeparation(viewer);

  // Inicializar todas las líneas con material verde base y ancho 4
  viewer.entities.values.forEach(e => {
    if (e.polyline && e.customAttributes?.type === 'line') {
      e.polyline.material = new Cesium.PolylineGlowMaterialProperty({
        glowPower: 0.3,
        color: new Cesium.Color(0, 1.0, 0, 1.0) // verde intenso
      });
      e.polyline.width = 4;
    }
  });

  // Hacer zoom a todas las líneas con inclinación y cargar labels después del vuelo
  if (allPositions.length > 0) {
    boundingSphere = Cesium.BoundingSphere.fromPoints(allPositions);
    viewer.camera.flyToBoundingSphere(boundingSphere, {
      duration: 1,
      offset: new Cesium.HeadingPitchRange(
        Cesium.Math.toRadians(0),   // Heading (0 = norte)
        Cesium.Math.toRadians(-35), // Pitch (ángulo hacia abajo)
        boundingSphere.radius * 5.0 // Rango (distancia)
      ),
      complete: function() {
        // Añadir los labels solo cuando el vuelo de la cámara termina
        addLabels(viewer, labelData);
      }
    });
  } else {
    // Si no hay líneas, añadir los labels directamente
    addLabels(viewer, labelData);
  }

  // Panel de información
  const infoPanel = document.createElement('div');
  infoPanel.id = 'infoPanel';
  infoPanel.style = `
    position: absolute;
    top: 10px;
    left: 10px;
    z-index: 999;
    background: rgba(0,0,0,0.8);
    color: white;
    padding: 10px;
    border-radius: 5px;
    max-width: 4400px;
    font-family: sans-serif;
    font-size: 22px;
    display: none;
  `;
  document.body.appendChild(infoPanel);

  const handler = new Cesium.ScreenSpaceEventHandler(viewer.canvas);
  let selectedEntity = null;

  handler.setInputAction(event => {
    const mousePos = event.position;
    let closestEntity = null;
    let minDist = Infinity;
    const pickRadius = 25; // píxeles de sensibilidad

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
            if (dist < pickRadius && dist < minDist) {
              minDist = dist;
              closestEntity = e;
            }
          }
        }
      }
    });

    if (closestEntity) {
      if (selectedEntity && selectedEntity !== closestEntity) {
        // Volver a verde base y ancho 4
        selectedEntity.polyline.material = new Cesium.PolylineGlowMaterialProperty({
          glowPower: 0.3,
          color: new Cesium.Color(0, 1.0, 0, 1.0)
        });
        selectedEntity.polyline.width = 4;
      }
      selectedEntity = closestEntity;

      // Destacado rojo con glow y ancho 6
      selectedEntity.polyline.material = new Cesium.PolylineGlowMaterialProperty({
        glowPower: 0.7,
        color: new Cesium.Color(1.0, 0, 0, 1.0)
      });
      selectedEntity.polyline.width = 6;

      const attrs = selectedEntity.customAttributes;
      infoPanel.style.display = 'block';
      infoPanel.innerHTML = `
        <b>Línea seleccionada</b><br>
        <b>Grado:</b> ${attrs.grado ?? ''}<br>
        <b>Nombre:</b> ${attrs.nombre ?? ''}<br>
        <b>SitStart:</b> ${attrs.sitstart ?? ''}<br>
        <b>Longitud (m):</b> ${attrs.longitud?.toFixed(2) ?? ''}<br>
        <b>Altura (m):</b> ${attrs.altura?.toFixed(2) ?? ''}
      `;
    } else {
      if (selectedEntity) {
        // Volver a verde base y ancho 4 al quitar selección
        selectedEntity.polyline.material = new Cesium.PolylineGlowMaterialProperty({
          glowPower: 0.3,
          color: new Cesium.Color(0, 1.0, 0, 1.0)
        });
        selectedEntity.polyline.width = 4;
        selectedEntity = null;
      }
      infoPanel.style.display = 'none';
    }
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

  function pointToSegmentDistance(mouse, a, b) {
    const x = mouse.x, y = mouse.y;
    const x1 = a.x, y1 = a.y;
    const x2 = b.x, y2 = b.y;
    const dx = x2 - x1;
    const dy = y2 - y1;
    if (dx === 0 && dy === 0) {
      return Math.sqrt((x - x1) ** 2 + (y - y1) ** 2);
    }
    const t = ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy);
    if (t < 0) return Math.sqrt((x - x1) ** 2 + (y - y1) ** 2);
    if (t > 1) return Math.sqrt((x - x2) ** 2 + (y - y2) ** 2);
    const projX = x1 + t * dx;
    const projY = y1 + t * dy;
    return Math.sqrt((x - projX) ** 2 + (y - projY) ** 2);
  }

  let labelsVisible = true;
  let linesVisible = true;

  // Botón para mostrar/ocultar nombres
  const labelToggleBtn = document.createElement('button');
  labelToggleBtn.textContent = 'Ocultar nombres';
  labelToggleBtn.style.position = 'absolute';
  labelToggleBtn.style.top = '10px';
  labelToggleBtn.style.right = '10px';
  labelToggleBtn.style.zIndex = '1000';
  labelToggleBtn.onclick = () => {
    labelsVisible = !labelsVisible;
    labelToggleBtn.textContent = labelsVisible ? 'Ocultar nombres' : 'Mostrar nombres';
    viewer.entities.values.forEach(e => {
      if (e.label && e.customAttributes?.type === 'label') {
        e.label.show = labelsVisible;
      }
    });
  };
  document.body.appendChild(labelToggleBtn);

  // Botón para mostrar/ocultar líneas
  const lineToggleBtn = document.createElement('button');
  lineToggleBtn.textContent = 'Ocultar líneas';
  lineToggleBtn.style.position = 'absolute';
  lineToggleBtn.style.top = '50px';
  lineToggleBtn.style.right = '10px';
  lineToggleBtn.style.zIndex = '1000';
  lineToggleBtn.onclick = () => {
    linesVisible = !linesVisible;
    lineToggleBtn.textContent = linesVisible ? 'Ocultar líneas' : 'Mostrar líneas';
    viewer.entities.values.forEach(e => {
      if (e.polyline && e.customAttributes?.type === 'line') {
        e.polyline.show = linesVisible;
      }
    });
  };
  document.body.appendChild(lineToggleBtn);

  // Botón para centrar la cámara en las líneas
  const centerLinesBtn = document.createElement('button');
  centerLinesBtn.textContent = 'Centrar';
  centerLinesBtn.style.position = 'absolute';
  centerLinesBtn.style.top = '90px';
  centerLinesBtn.style.right = '10px';
  centerLinesBtn.style.zIndex = '1000';
  centerLinesBtn.onclick = () => {
    if (allPositions.length > 0) {
      const boundingSphere = Cesium.BoundingSphere.fromPoints(allPositions);
      viewer.camera.flyToBoundingSphere(boundingSphere, {
        duration: 2.5,
        offset: new Cesium.HeadingPitchRange(
          Cesium.Math.toRadians(0),
          Cesium.Math.toRadians(-35),
          boundingSphere.radius * 5.0
        )
      });
    }
  };
  document.body.appendChild(centerLinesBtn);
});