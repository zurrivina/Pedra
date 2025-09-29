let modelsdir = null;
let cesiumToken = null;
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
    cesiumToken = config.cesiumToken;
    Cesium.Ion.defaultAccessToken = cesiumToken;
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
    baseLayerPicker: true,  // Actualizado: usar baseLayer en lugar de imageryProvider
    navigationHelpButton: false,
    sceneModePicker: false,
    homeButton: false,
    geocoder: false,
    fullscreenButton: false,
    timeline: false,
    selectionIndicator: false,
    infoBox: false,
    terrain: Cesium.Terrain.fromWorldTerrain(),
    sceneMode: Cesium.SceneMode.SCENE3D
  });

  viewer.scene.globe.depthTestAgainstTerrain = false;
  viewer.scene.skyAtmosphere.show = false;
  viewer.scene.fog.enabled = false;
  viewer.scene.globe.enableLighting = false;
  viewer.shadows = false;

  if (!viewer.scene.pickPositionSupported) {
    console.warn("pickPosition no soportado");
  }

  return viewer;
}

/**
 * Carga un 3D Tileset
 */
export async function loadTileset(viewer, school, sector, block) {
  if (!modelsdir) throw new Error('Config no cargada. Llama a loadConfig() primero.');
  const url = `${modelsdir}/${school}/${sector}/${block}/tileset.json`;

  try {
    const tileset = await Cesium.Cesium3DTileset.fromUrl(url);
    viewer.scene.primitives.add(tileset);
    viewer._mainTileset = tileset;

    // Zoom inicial
    try {
      await viewer.zoomTo(tileset, new Cesium.HeadingPitchRange(0, -1.57, 0));
    } catch (e) {
      console.warn('Zoom al tileset falló, continuando sin bloquear:', e);
    }

    console.log(`Tileset cargado correctamente: ${url}`);
    return tileset;
  } catch (error) {
    console.warn(`No se pudo cargar el tileset 3D: ${url}`, error);
    return null; // Retorna null si falla
  }
}


/**
 * Determina el color según el grado de dificultad (versión mejorada)
 */
export function getColorByGrade(grado) {
  if (!grado) return Cesium.Color.WHITE;
  
  const grade = grado.toString().toLowerCase().trim();
  
  // 2-4 Azul (#1E88E5 - Azul moderno)
  if (grade.startsWith('2') || grade.startsWith('3') || grade.startsWith('4')) {
    return Cesium.Color.fromCssColorString('#1E88E5');
  }
  // 5-6a Verde (#43A047 - Verde material design)
  else if (grade.startsWith('5') || grade === '6a') {
    return Cesium.Color.fromCssColorString('#43A047');
  }
  // 6a+ - 6b+ Amarillo (#FFD600 - Amarillo vibrante)
  else if (grade.includes('6a+') || grade.includes('6b') || grade === '6a') {
    return Cesium.Color.fromCssColorString('#FFD600');
  }
  // 6c-7a+ Naranja (#FB8C00 - Naranja cálido)
  else if (grade.includes('6c') || grade.includes('7a')) {
    return Cesium.Color.fromCssColorString('#FB8C00');
  }
  // 7b-7c+ Rojo (#E53935 - Rojo intenso)
  else if (grade.includes('7b') || grade.includes('7c')) {
    return Cesium.Color.fromCssColorString('#E53935');
  }
  // 8a-8c+ Morado (#8E24AA - Púrpura elegante)
  else if (grade.includes('8a') || grade.includes('8b') || grade.includes('8c')) {
    return Cesium.Color.fromCssColorString('#8E24AA');
  }
  // 9a para arriba Negro (#212121 - Negro mate)
  else if (grade.startsWith('9')) {
    return Cesium.Color.fromCssColorString('#212121');
  }
  // Por defecto (Blanco suave)
  else {
    return Cesium.Color.fromCssColorString('#F5F5F5');
  }
}

/**
 * Carga líneas desde la API de problemas del backend
 * Evita errores si las posiciones no están disponibles
 */
export async function loadLinesFromDb(viewer, school, sector, block) {
  const allPositions = [];
  const lineEntities = [];
  const labelData = [];
  const allLinePositions = [];
  const apiUrl = `${BACKEND_URL}/api/v1/${school}/${sector}/${block}/problems`;

  try {
    const response = await fetch(apiUrl);
    if (!response.ok) throw new Error(`Error HTTP: ${response.status}`);
    const linesData = await response.json();

    linesData.forEach((line, lineIndex) => {
      if (!line.positions || !line.positions.length) {
        console.warn(`Línea sin posiciones: ${line.nombre ?? 'Sin nombre'}`);
        return; // Saltar líneas vacías
      }

      const positions = line.positions
        .map(p => Cesium.Cartesian3.fromDegrees(p.lon, p.lat, p.height))
        .filter(p => !!p); // Filtrar posiciones inválidas

      if (!positions.length) {
        console.warn(`Línea ${line.nombre ?? 'Sin nombre'} tiene posiciones inválidas`);
        return;
      }

      allPositions.push(...positions);
      allLinePositions.push(positions);

      // Color y ancho según grado
      const lineColor = getColorByGrade(line.grado);
      const lineWidth = getLineWidthByGrade(line.grado);

      // Crear entidad solo si positions es válido
      try {
        const entity = viewer.entities.add({
          polyline: {
            positions,
            width: lineWidth,
            material: lineColor.withAlpha(0.7),
            clampToGround: false,
            arcType: Cesium.ArcType.NONE,
            shadows: Cesium.ShadowMode.ENABLED
          },
          customAttributes: { 
            ...line, 
            type: 'line',
            originalColor: lineColor
          }
        });
        lineEntities.push(entity);
      } catch (e) {
        console.error(`Error creando entidad para línea ${line.nombre ?? 'Sin nombre'}:`, e);
      }

      // Calcular posición óptima para label solo si hay positions
      const labelPos = calculateLabelPosition(positions, allLinePositions, lineIndex);
      labelData.push({
        position: labelPos,
        nombre: line.nombre,
        grado: line.grado,
        color: lineColor,
        lineLength: calculateLineLength(positions),
        linePositions: positions
      });
    });

    return { allPositions, lineEntities, labelData, allLinePositions };
  } catch (error) {
    console.error('Error loading lines:', error);
    return { allPositions, lineEntities, labelData, allLinePositions: [] };
  }
}


/**
 * Calcula el ancho de línea según el grado
 */
export function getLineWidthByGrade(grado) {
  if (!grado) return 4;
  
  const grade = grado.toString().toLowerCase().trim();
  
  // Grados más difíciles = líneas más gruesas
  if (grade.startsWith('2') || grade.startsWith('3') || grade.startsWith('4')) return 3;
  if (grade.startsWith('5') || grade === '6a') return 3.5;
  if (grade.includes('6a+') || grade.includes('6b')) return 4;
  if (grade.includes('6c') || grade.includes('7a')) return 4.5;
  if (grade.includes('7b') || grade.includes('7c')) return 5;
  if (grade.includes('8a') || grade.includes('8b') || grade.includes('8c')) return 5.5;
  if (grade.startsWith('9')) return 6;
  
  return 4;
}

/**
 * Calcula la longitud aproximada de la línea
 */
function calculateLineLength(positions) {
  let length = 0;
  for (let i = 1; i < positions.length; i++) {
    length += Cesium.Cartesian3.distance(positions[i-1], positions[i]);
  }
  return length;
}

/**
 * Agrega labels al viewer (versión mejorada y elegante)
 */
export function addLabels(viewer, labelData) {
  const createdLabels = [];
  
  labelData.forEach(data => {
    const labelColor = data.color || getColorByGrade(data.grado);
    
    const entity = viewer.entities.add({
      position: data.position,
      label: {
        text: `${data.nombre ?? 'Sin nombre'}\n${data.grado ?? ''}`,
        font: '600 13px "Montserrat", "Helvetica Neue", Arial, sans-serif',
        fillColor: labelColor.withAlpha(0.9),
        outlineColor: Cesium.Color.BLACK,
        outlineWidth: 6,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        verticalOrigin: Cesium.VerticalOrigin.CENTER,
        horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
        pixelOffset: new Cesium.Cartesian2(0, 0),
        scale: 1.0,
        showBackground: false, // Sin fondo
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        show: true,
        scaleByDistance: new Cesium.NearFarScalar(500, 1.0, 5000, 0.7),
        heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
        translucencyByDistance: new Cesium.NearFarScalar(500, 1.0, 3000, 0.8),
        pixelOffsetScaleByDistance: new Cesium.NearFarScalar(500, 1.0, 5000, 0.5)
      },
      customAttributes: { 
        type: 'label',
        originalData: data,
        linePositions: data.linePositions // Guardar posiciones de la línea para verificar visibilidad
      }
    });
    createdLabels.push(entity);
  });

  enableLabelSeparation(viewer);
  return createdLabels;
}

/**
 * Calcula la posición óptima para colocar el label de una línea
 * Simple: punto medio de la línea, puede mejorarse más tarde con heurísticas.
 */
export function calculateLabelPosition(positions, allLinePositions, lineIndex) {
  if (!positions || !positions.length) return null;

  // Tomamos el punto medio de la línea
  const midIndex = Math.floor(positions.length / 2);
  return positions[midIndex];
}

/**
 * Ajusta los labels para evitar que se superpongan.
 * Usa un algoritmo simple: separa verticalmente si están muy cerca.
 */
export function enableLabelSeparation(viewer) {
  if (!viewer || !viewer.entities) return;

  const labels = viewer.entities.values.filter(e => e.label);
  if (!labels.length) return;

  const minPixelDistance = 20; // distancia mínima en píxeles para separar

  viewer.scene.preRender.addEventListener(() => {
    const camera = viewer.scene.camera;

    for (let i = 0; i < labels.length; i++) {
      const labelA = labels[i];
      if (!labelA.position) continue;

      const screenPosA = Cesium.SceneTransforms.wgs84ToWindowCoordinates(
        viewer.scene,
        labelA.position.getValue(Cesium.JulianDate.now())
      );

      if (!screenPosA) continue;

      for (let j = i + 1; j < labels.length; j++) {
        const labelB = labels[j];
        if (!labelB.position) continue;

        const screenPosB = Cesium.SceneTransforms.wgs84ToWindowCoordinates(
          viewer.scene,
          labelB.position.getValue(Cesium.JulianDate.now())
        );

        if (!screenPosB) continue;

        const dx = screenPosA.x - screenPosB.x;
        const dy = screenPosA.y - screenPosB.y;
        const dist = Math.sqrt(dx*dx + dy*dy);

        if (dist < minPixelDistance) {
          // Separar verticalmente
          labelB.label.pixelOffset = new Cesium.Cartesian2(0, -minPixelDistance);
        } else {
          labelB.label.pixelOffset = new Cesium.Cartesian2(0, 0);
        }
      }
    }
  });
}