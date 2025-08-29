// import config from './config.json';
// Cesium.Ion.defaultAccessToken = config.cesiumToken;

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
  if (!viewer.scene.pickPositionSupported) {
    console.warn("pickPosition no soportado");
  }
  viewer.scene.skyAtmosphere.show = false;
  viewer.scene.fog.enabled = false;

  return viewer;
}

export async function loadTileset(viewer, school, sector, block) {
    // ✅ CORREGIDO: Usar ruta relativa en lugar de localhost:8000
    const url = `/schools/${school}/${sector}/${block}/tileset.json`;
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

export async function loadLinesFromJSON(viewer, school, sector, block) { // ✅ CORREGIDO: parámetros
    const allPositions = [];
    const lineEntities = [];
    const labelData = [];
    
    // ✅ CORREGIDO: URL correcta para problems.json
    const jsonUrl = `/schools/${school}/${sector}/${block}/problems.json`;
    console.log('Loading lines from:', jsonUrl);
    
    try {
        const response = await fetch(jsonUrl);
        if (!response.ok) throw new Error(`Error HTTP: ${response.status}`);
        const linesData = await response.json();

        linesData.forEach(line => {
            const positions = line.positions.map(p =>
                Cesium.Cartesian3.fromDegrees(p.lon, p.lat, p.height)
            );
            allPositions.push(...positions);

            // Crear la entidad de la línea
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

            // Guardar datos para el label
            let labelPos = positions[Math.floor(positions.length / 2)];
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
  
export function enableLabelSeparation(viewer) {
  viewer.scene.postRender.addEventListener(() => {
    const camera = viewer.camera;
    const scene = viewer.scene;
    const labels = viewer.entities.values.filter(e => e.label && e.customAttributes?.type === 'label');

    // Restablecer pixelOffset inicial (centrado vertical, -20px arriba)
    labels.forEach(l => {
      l._offsetY = 0; // propiedad temporal para acumular offset
      l.label.pixelOffset = new Cesium.Cartesian2(0, -20);
    });

    // Separación de labels
    const positions3D = labels
      .map(entity => {
        const pos = entity.position?.getValue(Cesium.JulianDate.now());
        if (!pos) return null;
        return { entity, pos };
      })
      .filter(Boolean);

    for (let i = 0; i < positions3D.length; i++) {
      for (let j = i + 1; j < positions3D.length; j++) {
        const a = positions3D[i];
        const b = positions3D[j];

        const aRel = Cesium.Matrix4.multiplyByPoint(camera.viewMatrix, a.pos, new Cesium.Cartesian3());
        const bRel = Cesium.Matrix4.multiplyByPoint(camera.viewMatrix, b.pos, new Cesium.Cartesian3());

        const dx = bRel.x - aRel.x;
        const dy = bRel.y - aRel.y;
        const distXY = Math.sqrt(dx * dx + dy * dy);

        const dz = Math.abs(bRel.z - aRel.z);

        if (distXY < 0.5 && dz < 0.5) {
          // Desplazamiento fijo en píxeles para separar bien, sin exagerar
          const separationPixels = 30;

          // Aplicar desplazamientos opuestos para separar verticalmente
          a.entity._offsetY = (a.entity._offsetY || 0) - separationPixels;
          b.entity._offsetY = (b.entity._offsetY || 0) + separationPixels;
        }
      }
    }

    // Aplicar desplazamientos acumulados
    labels.forEach(label => {
      if (label._offsetY) {
        label.label.pixelOffset = new Cesium.Cartesian2(0, -20 + label._offsetY);
      }
    });

    // Ocultar label si no se ven más de un tercio de los vértices de la línea
    // (La lógica de labels ahora debe llamarse solo después de cargar el mesh y las líneas)
  });
}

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

  // Activar control de visibilidad dinámico
  enableLabelVisibilityCheck(viewer);
}

function enableLabelVisibilityCheck(viewer) {
  viewer.scene.postRender.addEventListener(() => {
    const scene = viewer.scene;
    const camera = viewer.camera;
    const labels = viewer.entities.values.filter(e => e.label && e.customAttributes?.type === 'label');

    labels.forEach(labelEntity => {
      const pos = labelEntity.position?.getValue(Cesium.JulianDate.now());
      if (!pos) return;

      // Convertir posición 3D a coordenadas de ventana
      const winPos = Cesium.SceneTransforms.wgs84ToWindowCoordinates(scene, pos);
      if (!winPos) {
        labelEntity.label.show = false;
        return;
      }

      // Hacer un pick para ver qué hay frente a la cámara en esa posición
      const picked = scene.pick(winPos);

      // Si no hay nada o lo que hay es el tileset principal, el label está visible
      if (!picked) {
        labelEntity.label.show = false;
      } else {
        // El label solo se muestra si el primer objeto frente a la cámara NO es el tileset
        labelEntity.label.show = (picked.primitive !== viewer._mainTileset);
      }
    });
  });
}
