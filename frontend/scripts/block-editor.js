import { createViewer, loadTileset, loadLinesFromDb, loadConfig } from './block-utils.js';

let allPositions;
let tileset;

document.addEventListener('DOMContentLoaded', async () => {
  if (typeof Cesium === 'undefined') {
    console.error('Cesium no se ha cargado correctamente');
    return;
  }

  const config = window.viewerConfig || {};
  const { school, sector, block } = config; // Changed to match your backend
  if (!school || !sector || !block) {
    console.error('Faltan parámetros en viewerConfig:', config);
    return;
  }

  // First load the configuration
  try {
    await loadConfig();
    console.log('Configuración cargada correctamente');
  } catch (err) {
    console.error('Error cargando configuración:', err);
    return;
  }


  const viewer = createViewer("cesiumContainer");

  try {
    // Update loadTileset to use the correct parameters
    tileset = await loadTileset(viewer, school, sector, block);
    allPositions = await loadLinesFromDb(viewer, school, sector, block);
  } catch (err) {
    console.error("Error cargando datos:", err);
  }

  // Variables de estado globales
  let mode = 'draw';
  let isDrawing = false;
  let activeLinePoints = [];
  let activeLine;
  let floatingPoint;
  let floatingPosition;
  let selectedEntity = null;
  let linesData = [];
  let pendingLineAttrs = null;
  let popup = null;

  // =========================
  // Funciones auxiliares
  // =========================

    function createPoint(position, color = Cesium.Color.YELLOW) {
        return viewer.entities.add({
        position,
        point: { color, pixelSize: 8 },
        customAttributes: { type: 'point' }
        });
    }

    function addLineFromData(lineData) {
    const positions = lineData.positions.map(pos =>
        Cesium.Cartesian3.fromDegrees(pos.lon, pos.lat, pos.height)
    );

    const lineEntity = viewer.entities.add({
        polyline: {
        positions,
        width: 5,
        clampToGround: false,
        material: new Cesium.PolylineGlowMaterialProperty({ glowPower: 0.3, color: Cesium.Color.GREEN }),
        arcType: Cesium.ArcType.NONE,
        },
        customAttributes: {
        type: 'line',
        pointCount: positions.length,
        grado: lineData.grado ?? '',
        nombre: lineData.nombre ?? '',
        sitstart: Boolean(lineData.sitstart),
        longitud: lineData.longitud ?? 0,
        altura: lineData.altura ?? 0,
        }
    });

    // Puntos extremos
    createPoint(positions[0]);
    createPoint(positions[positions.length - 1]);

    return lineEntity;  // <-- retorna la entidad creada
    }


    function drawDynamicLine() {
        if (activeLine) viewer.entities.remove(activeLine);
        activeLine = viewer.entities.add({
        polyline: {
            positions: new Cesium.CallbackProperty(() => activeLinePoints.slice(), false),
            width: 5,
            clampToGround: false,
            material: new Cesium.PolylineGlowMaterialProperty({ glowPower: 0.3, color: Cesium.Color.GREEN }),
            arcType: Cesium.ArcType.NONE
        }
        });
    }

    const OFFSET_DISTANCE = 0.05;
    function offsetTowardCamera(pos) {
        const dir = Cesium.Cartesian3.normalize(
        Cesium.Cartesian3.subtract(viewer.camera.position, pos, new Cesium.Cartesian3()),
        new Cesium.Cartesian3()
        );
        return Cesium.Cartesian3.add(
        pos,
        Cesium.Cartesian3.multiplyByScalar(dir, OFFSET_DISTANCE, new Cesium.Cartesian3()),
        new Cesium.Cartesian3()
        );
    }

    function projectScreenToSurface(screenPos) {
        if (!screenPos) return undefined;
        const win = new Cesium.Cartesian2(screenPos.x, screenPos.y);
        const pos = viewer.scene.pickPosition(win);
        if (Cesium.defined(pos)) return offsetTowardCamera(pos);

        const ray = viewer.camera.getPickRay(win);
        if (!ray) return undefined;
        const hit = viewer.scene.pickFromRay(ray, [tileset]);
        if (Cesium.defined(hit) && Cesium.defined(hit.position)) {
        return offsetTowardCamera(hit.position);
        }
        const globePos = viewer.scene.globe.pick(ray, viewer.scene);
        if (Cesium.defined(globePos)) {
        const normal = viewer.scene.globe.ellipsoid.geodeticSurfaceNormal(globePos);
        return Cesium.Cartesian3.add(
            globePos,
            Cesium.Cartesian3.multiplyByScalar(normal, OFFSET_DISTANCE, new Cesium.Cartesian3()),
            new Cesium.Cartesian3()
        );
        }
        return undefined;
    }

    function sampleLineToMesh(start, end, samples = 10) {
        const rawPositions = [];
        for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const interp = Cesium.Cartesian3.lerp(start, end, t, new Cesium.Cartesian3());
        const win3 = Cesium.SceneTransforms.wgs84ToWindowCoordinates(viewer.scene, interp);
        if (Cesium.defined(win3)) {
            const projected = projectScreenToSurface(new Cesium.Cartesian2(win3.x, win3.y));
            if (Cesium.defined(projected)) {
            rawPositions.push(projected);
            continue;
            }
        }
        rawPositions.push(interp);
        }
        return rawPositions;
    }

    function terminateDrawing() {
        if (floatingPoint) viewer.entities.remove(floatingPoint);
        if (activeLinePoints.length > 1 && pendingLineAttrs) {
        let longitud = 0;
        let minHeight = Number.POSITIVE_INFINITY;
        let maxHeight = Number.NEGATIVE_INFINITY;
        for (let i = 1; i < activeLinePoints.length; i++) {
            longitud += Cesium.Cartesian3.distance(activeLinePoints[i - 1], activeLinePoints[i]);
        }
        activeLinePoints.forEach(pos => {
            const carto = Cesium.Cartographic.fromCartesian(pos);
            minHeight = Math.min(minHeight, carto.height);
            maxHeight = Math.max(maxHeight, carto.height);
        });
        const altura = maxHeight - minHeight;
        const finishedLine = viewer.entities.add({
            polyline: {
            positions: activeLinePoints.slice(),
            width: 5,
            clampToGround: false,
            material: new Cesium.PolylineGlowMaterialProperty({ glowPower: 0.3, color: Cesium.Color.GREEN }),
            arcType: Cesium.ArcType.NONE
            },
            customAttributes: {
            type: 'line',
            pointCount: activeLinePoints.length,
            grado: pendingLineAttrs.grado,
            nombre: pendingLineAttrs.nombre,
            sitstart: pendingLineAttrs.sitstart,
            longitud,
            altura
            }
        });
        createPoint(activeLinePoints[0]);
        createPoint(activeLinePoints[activeLinePoints.length - 1]);
        updateLinesData();
        }
        if (activeLine) viewer.entities.remove(activeLine);
        activeLinePoints = [];
        isDrawing = false;
        pendingLineAttrs = null;
        if (popup) {
        popup.remove();
        popup = null;
        }
    }

    function showInfo(entity) {
        const panel = document.getElementById('infoPanel');
        if (!entity) {
        panel.style.display = 'none';
        panel.innerHTML = '';
        return;
        }
        panel.style.display = 'block';
        if (entity.customAttributes?.type === 'line') {
        const attrs = entity.customAttributes;

        panel.innerHTML = `
        <b>Línea seleccionada</b><br><br>
        <label>Grado:<br><input id="attrGrado" type="text" value="${attrs.grado}"></label><br><br>
        <label>Nombre:<br><input id="attrNombre" type="text" value="${attrs.nombre}"></label><br><br>
        <label>SitStart:<br><input id="attrSitStart" type="checkbox" ${attrs.sitstart ? 'checked' : ''}></label><br><br>
        <label>Longitud (m):<br><input type="text" value="${attrs.longitud.toFixed(2)}" readonly></label><br><br>
        <label>Altura (m):<br><input type="text" value="${attrs.altura.toFixed(2)}" readonly></label>
        `;

        document.getElementById('attrGrado').addEventListener('input', e => {
        attrs.grado = e.target.value;
        updateLinesData();
        });
        document.getElementById('attrNombre').addEventListener('input', e => {
        attrs.nombre = e.target.value;
        updateLinesData();
        });
        document.getElementById('attrSitStart').addEventListener('change', e => {
        attrs.sitstart = e.target.checked;  // booleano ahora
        updateLinesData();
        });

        }
    }

    function clearSelection() {
        if (selectedEntity) {
        if (selectedEntity.point) {
            selectedEntity.point.color = Cesium.Color.YELLOW;
        }
        if (selectedEntity.polyline) {
            selectedEntity.polyline.material = new Cesium.PolylineGlowMaterialProperty({ glowPower: 0.3, color: Cesium.Color.GREEN });
        }
        }
        selectedEntity = null;
        showInfo(null);
    }

    function selectEntity(entity) {
        clearSelection();
        selectedEntity = entity;
        if (selectedEntity.point) {
        selectedEntity.point.color = Cesium.Color.RED;
        }
        if (selectedEntity.polyline) {
        selectedEntity.polyline.material = new Cesium.PolylineGlowMaterialProperty({ glowPower: 0.5, color: Cesium.Color.RED });
        }
        showInfo(selectedEntity);
    }

    function updateLinesData() {
        linesData = viewer.entities.values
        .filter(e => e.polyline && e.customAttributes?.type === 'line')
        .map(entity => {
            const positions = entity.polyline.positions.getValue(Cesium.JulianDate.now());
            let longitud = 0;
            let minHeight = Number.POSITIVE_INFINITY;
            let maxHeight = Number.NEGATIVE_INFINITY;

            for (let i = 1; i < positions.length; i++) {
            longitud += Cesium.Cartesian3.distance(positions[i - 1], positions[i]);
            }
            positions.forEach(pos => {
            const carto = Cesium.Cartographic.fromCartesian(pos);
            minHeight = Math.min(minHeight, carto.height);
            maxHeight = Math.max(maxHeight, carto.height);
            });

            return {
            grado: entity.customAttributes.grado,
            nombre: entity.customAttributes.nombre,
            sitstart: entity.customAttributes.sitstart,
            longitud,
            altura: maxHeight - minHeight,
            positions: positions.map(p => {
                const c = Cesium.Cartographic.fromCartesian(p);
                return {
                lat: Cesium.Math.toDegrees(c.latitude),
                lon: Cesium.Math.toDegrees(c.longitude),
                height: c.height,
                };
            }),
            };
        });
    }

    function enableVertexEditing() {
    viewer.screenSpaceEventHandler.setInputAction((click) => {
        const picked = viewer.scene.pick(click.position);

        // Solo reaccionar si el click fue sobre un punto
        if (Cesium.defined(picked) && picked.id?.customAttributes?.type === 'point') {
        const pointEntity = picked.id;

        // Buscar la línea más cercana a este punto
        const relatedLine = viewer.entities.values.find(e =>
            e.customAttributes?.type === 'line' &&
            e.polyline.positions.getValue(Cesium.JulianDate.now()).some(pos =>
            Cesium.Cartesian3.equals(pos, pointEntity.position.getValue(Cesium.JulianDate.now()))
            )
        );

        if (relatedLine) {
            // Filtrar fuera el vértice que queremos borrar
            const positions = relatedLine.polyline.positions.getValue(Cesium.JulianDate.now())
            .filter(pos => !Cesium.Cartesian3.equals(pos, pointEntity.position.getValue(Cesium.JulianDate.now())));

            // Actualizar la línea con las posiciones restantes
            relatedLine.polyline.positions = positions;

            // Eliminar el punto del viewer
            viewer.entities.remove(pointEntity);

            // Actualizar datos globales
            updateLinesData();
        }
        }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
    }

    // =========================
    // Eventos mouse para dibujo y selección
    // =========================

    viewer.canvas.addEventListener('mousemove', (event) => {
        if (!isDrawing) return;
        floatingPosition = projectScreenToSurface({ x: event.clientX, y: event.clientY });
        if (!floatingPosition) return;

        if (!floatingPoint) {
        floatingPoint = createPoint(floatingPosition);
        } else {
        floatingPoint.position = floatingPosition;
        }

        // Solo muestra el punto flotante, no modifica la línea ni añade vértices
        drawDynamicLine();
    });

    viewer.canvas.addEventListener('click', (event) => {
        const pos = projectScreenToSurface({ x: event.clientX, y: event.clientY });
        if (!pos) return;

        if (mode === 'draw') {
        isDrawing = true;
        // Añade el vértice sobre el mesh
        if (activeLinePoints.length) {
            const lastPoint = activeLinePoints[activeLinePoints.length - 1];
            const interpolated = sampleLineToMesh(lastPoint, pos, 10);
            activeLinePoints.push(...interpolated.slice(1));
        } else {
            activeLinePoints.push(pos);
        }
        drawDynamicLine();
        } else if (mode === 'edit') {
        // Solo seleccionar entidades, no dibujar ni registrar vértices
        const picked = viewer.scene.pick(new Cesium.Cartesian2(event.clientX, event.clientY));
        if (Cesium.defined(picked) && picked.id && picked.id.customAttributes?.type === 'line') {
            selectEntity(picked.id);
        } else {
            clearSelection();
        }
        }
    });

    // Evento click derecho para terminar línea y pedir atributos
    viewer.canvas.addEventListener('contextmenu', (event) => {
        if (mode === 'draw' && isDrawing && activeLinePoints.length > 1) {
        event.preventDefault();
        showLineAttrsPopup(attrs => {
            pendingLineAttrs = attrs;
            terminateDrawing();
        }, () => {
            // Cancelar: no termina la línea
            if (popup) { popup.remove(); popup = null; }
        });
        }
    });

    // Popup para atributos de línea
    function showLineAttrsPopup(onSubmit, onCancel) {
        if (popup) popup.remove();
        popup = document.createElement('div');
        popup.style.position = 'fixed';
        popup.style.left = '50%';
        popup.style.top = '50%';
        popup.style.transform = 'translate(-50%, -50%)';
        popup.style.background = '#fff';
        popup.style.border = '2px solid #333';
        popup.style.padding = '20px';
        popup.style.zIndex = '9999';
        popup.innerHTML = `
        <h3>Completa los atributos de la línea</h3>
        <label>Grado:<br><input id="popupGrado" type="text"></label><br><br>
        <label>Nombre:<br><input id="popupNombre" type="text"></label><br><br>
        <label>SitStart:<br><input id="popupSitStart" type="checkbox"></label><br><br>
        <button id="popupOk">Aceptar</button>
        <button id="popupCancel">Cancelar</button>
        `;
        document.body.appendChild(popup);
        document.getElementById('popupOk').onclick = () => {
        const grado = document.getElementById('popupGrado').value;
        const nombre = document.getElementById('popupNombre').value;
        const sitstart = document.getElementById('popupSitStart').checked;  // booleano
        onSubmit({ grado, nombre, sitstart });
        };
        document.getElementById('popupCancel').onclick = () => {
        onCancel();
        };
    }

    // =========================
    // Botones y UI
    // =========================

    const toolbar = document.getElementById('toolbar');

    const exportButton = document.createElement('button');
    exportButton.textContent = "Exportar JSON";
    exportButton.onclick = () => {
        updateLinesData();
        const blob = new Blob([JSON.stringify(linesData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'lineas_actualizadas.json';
        a.click();
        URL.revokeObjectURL(url);
    };
    toolbar.appendChild(exportButton);

    const toggleModeBtn = document.createElement('button');
    toggleModeBtn.textContent = "Modo: Dibujo";
    toggleModeBtn.onclick = () => {
        mode = mode === 'draw' ? 'edit' : 'draw';
        toggleModeBtn.textContent = `Modo: ${mode === 'draw' ? 'Dibujo' : 'Edición'}`;
        if (mode === 'draw') clearSelection();
    };
    toolbar.appendChild(toggleModeBtn);

    const resetButton = document.createElement('button');
    resetButton.textContent = "Reiniciar línea";
    resetButton.onclick = () => {
    if (activeLine) {
        viewer.entities.remove(activeLine);
        activeLine = null;
    }
    if (floatingPoint) {
        viewer.entities.remove(floatingPoint);
        floatingPoint = null;
    }
    activeLinePoints = [];
    isDrawing = false;
    pendingLineAttrs = null;
    console.log("Dibujo reiniciado");
    };
    toolbar.appendChild(resetButton);

    // =========================
    // Carga inicial de líneas
    // =========================
    const savedLines = await loadLinesFromDb(viewer, school, sector, block);
    linesData = [];

    savedLines.forEach(lineData => {
        const entity = addLineFromData(lineData);
        linesData.push(entity);
    });

  // Selecciona la última línea para mostrar su info en el panel
  if (linesData.length > 0) {
    selectEntity(linesData[linesData.length - 1]);
    updateLinesData();
  }

  // Add vertex editing capability
  enableVertexEditing();
});