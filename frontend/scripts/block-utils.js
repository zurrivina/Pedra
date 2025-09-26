let modelsdir = null;
const BACKEND_URL = window.BACKEND_URL;

/**
 * Carga la configuración pública desde el backend.
 * Solo devuelve lo necesario para el frontend.
 */
export async function loadConfig() {
  try {
    const response = await fetch(`${BACKEND_URL}/api/config`);
    if (!response.ok) throw new Error(`Error HTTP: ${response.status}`);
    const config = await response.json();
    modelsdir = config.modelsdir;
    console.log('Config cargada:', config);
    return config;
  } catch (error) {
    console.error('Error cargando configuración:', error);
    throw error;
  }
}

/**
 * Crea un viewer de Cesium minimalista
 */
export function createViewer(containerId) {
  const viewer = new Cesium.Viewer(containerId, {
    animation: false,
    baseLayerPicker: false,
    navigationHelpButton: false,
    sceneModePicker: false,
    homeButton: false,
    geocoder: false,
    fullscreenButton: false,
    timeline: false,
    selectionIndicator: false,
    infoBox: false,
    terrainProvider: new Cesium.EllipsoidTerrainProvider(),
    sceneMode: Cesium.SceneMode.SCENE3D
  });

  viewer.scene.globe.depthTestAgainstTerrain = false;
  viewer.scene.skyAtmosphere.show = false;
  viewer.scene.fog.enabled = false;

  if (!viewer.scene.pickPositionSupported) {
    console.warn("pickPosition no soportado");
  }

  return viewer;
}

/**
 * Carga un 3D Tileset desde el servidor
 */
export async function loadTileset(viewer, school, sector, block) {
  if (!modelsdir) throw new Error('Config no cargada. Llama a loadConfig() primero.');
  const url = `${modelsdir}/${school}/${sector}/${block}/tileset.json`;
  console.log('Loading tileset from:', url);

  try {
    const tileset = await Cesium.Cesium3DTileset.fromUrl(url);
    viewer.scene.primitives.add(tileset);
    viewer._mainTileset = tileset;
    await viewer.zoomTo(tileset, new Cesium.HeadingPitchRange(0, -1.57, 0));
    return tileset;
  } catch (error) {
    console.error('Error loading tileset:', error);
    throw error;
  }
}

/**
 * Carga líneas desde la API de problemas del backend
 */
export async function loadLinesFromDb(viewer, school, sector, block) {
  const allPositions = [];
  const lineEntities = [];
  const labelData = [];
  const apiUrl = `${BACKEND_URL}/api/v1/${school}/${sector}/${block}/problems`;  // URL de tu endpoint
  console.log('Loading lines from API:', apiUrl);

  try {
    const response = await fetch(apiUrl);
    if (!response.ok) throw new Error(`Error HTTP: ${response.status}`);
    const linesData = await response.json();

    linesData.forEach(line => {
      if (!line.positions || !line.positions.length) return;

      const positions = line.positions.map(p =>
        Cesium.Cartesian3.fromDegrees(p.lon, p.lat, p.height)
      );
      allPositions.push(...positions);

      const entity = viewer.entities.add({
        polyline: {
          positions,
          width: 5,
          material: new Cesium.PolylineGlowMaterialProperty({
            glowPower: 0.3,
            color: Cesium.Color.GREEN
          }),
          clampToGround: false,
          arcType: Cesium.ArcType.NONE
        },
        customAttributes: { ...line, type: 'line' }
      });
      lineEntities.push(entity);

      const labelPos = positions[Math.floor(positions.length / 2)];
      labelData.push({
        position: labelPos,
        nombre: line.nombre,
        grado: line.grado
      });
    });

    return { allPositions, lineEntities, labelData };
  } catch (error) {
    console.error('Error loading lines:', error);
    return { allPositions, lineEntities, labelData };
  }
}

/**
 * Agrega labels al viewer
 */
export function addLabels(viewer, labelData) {
  labelData.forEach(data => {
    viewer.entities.add({
      position: data.position,
      label: {
        text: `${data.nombre ?? ''} (${data.grado ?? ''})`,
        font: '16px sans-serif',
        fillColor: Cesium.Color.WHITE,
        outlineColor: Cesium.Color.BLACK,
        outlineWidth: 2,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        pixelOffset: new Cesium.Cartesian2(0, -20),
        scale: 1.2,
        showBackground: true,
        backgroundColor: new Cesium.Color(0,0,0,0.6),
        disableDepthTestDistance: Number.POSITIVE_INFINITY
      },
      customAttributes: { type: 'label' }
    });
  });

  enableLabelVisibilityCheck(viewer);
}

/**
 * Separación de labels para que no se monten
 */
export function enableLabelSeparation(viewer) {
  viewer.scene.postRender.addEventListener(() => {
    const camera = viewer.camera;
    const labels = viewer.entities.values.filter(e => e.label && e.customAttributes?.type === 'label');

    labels.forEach(l => {
      l._offsetY = 0;
      l.label.pixelOffset = new Cesium.Cartesian2(0, -20);
    });

    const positions3D = labels.map(entity => {
      const pos = entity.position?.getValue(Cesium.JulianDate.now());
      return pos ? { entity, pos } : null;
    }).filter(Boolean);

    for (let i = 0; i < positions3D.length; i++) {
      for (let j = i + 1; j < positions3D.length; j++) {
        const a = positions3D[i];
        const b = positions3D[j];
        const aRel = Cesium.Matrix4.multiplyByPoint(camera.viewMatrix, a.pos, new Cesium.Cartesian3());
        const bRel = Cesium.Matrix4.multiplyByPoint(camera.viewMatrix, b.pos, new Cesium.Cartesian3());

        const dx = bRel.x - aRel.x;
        const dy = bRel.y - aRel.y;
        const distXY = Math.sqrt(dx*dx + dy*dy);
        const dz = Math.abs(bRel.z - aRel.z);

        if (distXY < 0.5 && dz < 0.5) {
          const separationPixels = 30;
          a.entity._offsetY = (a.entity._offsetY || 0) - separationPixels;
          b.entity._offsetY = (b.entity._offsetY || 0) + separationPixels;
        }
      }
    }

    labels.forEach(label => {
      if (label._offsetY) label.label.pixelOffset = new Cesium.Cartesian2(0, -20 + label._offsetY);
    });
  });
}

/**
 * Control de visibilidad dinámica de labels
 */
function enableLabelVisibilityCheck(viewer) {
  viewer.scene.postRender.addEventListener(() => {
    const labels = viewer.entities.values.filter(e => e.label && e.customAttributes?.type === 'label');

    labels.forEach(labelEntity => {
      const pos = labelEntity.position?.getValue(Cesium.JulianDate.now());
      if (!pos) return;

      const winPos = Cesium.SceneTransforms.wgs84ToWindowCoordinates(viewer.scene, pos);
      if (!winPos) {
        labelEntity.label.show = false;
        return;
      }

      const picked = viewer.scene.pick(winPos);
      labelEntity.label.show = picked ? picked.primitive !== viewer._mainTileset : false;
    });
  });
}
