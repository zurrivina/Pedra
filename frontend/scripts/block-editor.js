import { 
    createViewer, 
    loadTileset, 
    loadLinesFromDb, 
    addLabels, 
    loadConfig, 
    getColorByGrade, 
    getLineWidthByGrade,
    enableLabelSeparation
} from './block-utils.js';

const BACKEND_URL = window.BACKEND_URL;

let tileset;
let allPositions = [];
let labelData = [];
let lineEntities = [];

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

    // Cargar configuración inicial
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


    // Variables de estado globales
    let mode = 'edit';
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
    // FUNCIONES AUXILIARES
    // =========================

    // Crear un punto en el viewer
    function createPoint(position, color = Cesium.Color.YELLOW) {
        return viewer.entities.add({
            position,
            point: { color, pixelSize: 8 },
            customAttributes: { type: 'point' }
        });
    }

    // Dibujar línea dinámica mientras se hace click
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

    // Desplazar ligeramente un punto hacia la cámara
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

    // Proyectar posición de pantalla a superficie del globo o tileset
    function projectScreenToSurface(screenPos) {
        if (!screenPos) return undefined;
        const win = new Cesium.Cartesian2(screenPos.x, screenPos.y);
        const pos = viewer.scene.pickPosition(win);
        if (Cesium.defined(pos)) return offsetTowardCamera(pos);

        const ray = viewer.camera.getPickRay(win);
        if (!ray) return undefined;
        const hit = viewer.scene.pickFromRay(ray, [tileset]);
        if (Cesium.defined(hit) && Cesium.defined(hit.position)) return offsetTowardCamera(hit.position);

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

    // Interpolar línea en puntos para ajuste sobre mesh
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

    // =========================
    // TERMINAR DIBUJO Y POPUP DE ATRIBUTOS
    // =========================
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

            const lineColor = getColorByGrade(pendingLineAttrs.grado);
            const lineWidth = getLineWidthByGrade(pendingLineAttrs.grado);

            viewer.entities.add({
                polyline: {
                    positions: activeLinePoints.slice(),
                    width: lineWidth,
                    clampToGround: false,
                    material: new Cesium.ColorMaterialProperty(lineColor.withAlpha(0.4)),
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

            const problem_attributes = JSON.stringify({
                    grado: pendingLineAttrs.grado,
                    nombre: pendingLineAttrs.nombre,
                    sitstart: pendingLineAttrs.sitstart,
                    longitud,
                    altura,
                    positions: activeLinePoints.map(p => {
                        const c = Cesium.Cartographic.fromCartesian(p);
                        return {
                            lat: Cesium.Math.toDegrees(c.latitude),
                            lon: Cesium.Math.toDegrees(c.longitude),
                            height: c.height
                        };
                    })
                })
            console.log(problem_attributes);

            fetch(`${BACKEND_URL}/api/v1/${school}/${sector}/${block}/new-problem`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: problem_attributes
            });
        }

    if (activeLine) viewer.entities.remove(activeLine);
    activeLinePoints = [];
    isDrawing = false;
    pendingLineAttrs = null;
    }

    function showLineAttrsPopup(onConfirm, onCancel) {
        if (popup) popup.remove();
        popup = document.createElement('div');
        popup.style = `
            position: fixed;
            right: 50%;
            top: 50%;
            transform: translate(-50%, -50%);
            background: #fff;
            border: 2px solid #333;
            padding: 20px;
            z-index: 9999;
        `;
        popup.innerHTML = `
            <h3>Completa los atributos del problema</h3>
            <label>Grado:<br><input id="popupGrado" type="text"></label><br><br>
            <label>Nombre:<br><input id="popupNombre" type="text"></label><br><br>
            <label>SitStart:<br><input id="popupSitStart" type="checkbox"></label><br><br>
            <button id="popupOk">Aceptar</button>
            <button id="popupCancel">Cancelar</button>
        `;
        document.body.appendChild(popup);

        document.getElementById('popupOk').onclick = () => {
            const attrs = {
                grado: document.getElementById('popupGrado').value,
                nombre: document.getElementById('popupNombre').value,
                sitstart: document.getElementById('popupSitStart').checked
            };
            pendingLineAttrs = attrs;
            onConfirm(attrs);
        };

        document.getElementById('popupCancel').onclick = () => {
            onCancel();
        };
    }

    // =========================
    // SELECCIÓN Y EDICIÓN
    // =========================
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
                <b>Problema seleccionado</b><br><br>
                <label>Grado:<br><input id="attrGrado" type="text" value="${attrs.grado}"></label><br><br>
                <label>Nombre:<br><input id="attrNombre" type="text" value="${attrs.nombre}"></label><br><br>
                <label>SitStart:<br><input id="attrSitStart" type="checkbox" ${attrs.sitstart ? 'checked' : ''}></label><br><br>
                <label>Longitud (m):<br><input type="text" value="${attrs.longitud.toFixed(2)}" readonly></label><br><br>
                <label>Altura (m):<br><input type="text" value="${attrs.altura.toFixed(2)}" readonly></label><br><br>
                <button id="updateProblemBtn">Actualizar problema</button>
                <button id="deleteProblemBtn">Eliminar problema</button>
            `;

            // Actualizar atributos
            document.getElementById('attrGrado').addEventListener('input', e => {
                attrs.grado = e.target.value;
                updateLinesData();
            });
            document.getElementById('attrNombre').addEventListener('input', e => {
                attrs.nombre = e.target.value;
                updateLinesData();
            });
            document.getElementById('attrSitStart').addEventListener('change', e => {
                attrs.sitstart = e.target.checked;
                updateLinesData();
            });

            //Actualizar problema
            document.getElementById('updateProblemBtn').addEventListener('click', async () => {
                if (!attrs.id) {
                    alert("No se puede actualizar: id del problema no definido");
                    return;
                }

                try {
                    const response = await fetch(`${BACKEND_URL}/api/v1/problem/${attrs.id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            grado: attrs.grado,
                            nombre: attrs.nombre,
                            sitstart: attrs.sitstart,
                            longitud: attrs.longitud,
                            altura: attrs.altura,
                            positions: entity.polyline.positions.getValue(Cesium.JulianDate.now()).map(p => {
                                const c = Cesium.Cartographic.fromCartesian(p);
                                return {
                                    lat: Cesium.Math.toDegrees(c.latitude),
                                    lon: Cesium.Math.toDegrees(c.longitude),
                                    height: c.height
                                };
                            })
                        })
                    });
                    if (!response.ok) throw new Error(`Error actualizando problema: ${response.status}`);
                    alert("Problema actualizado correctamente");
                } catch (err) {
                    console.error(err);
                    alert(`Error actualizando problema: ${err.message}`);
                }
                await loadLinesFromDb(viewer, school, sector, block);
            });

            // Eliminar problema
            document.getElementById('deleteProblemBtn').addEventListener('click', async () => {
                if (!attrs.id) {
                    alert("No se puede eliminar: id del problema no definido");
                    return;
                }

                if (!confirm(`¿Deseas eliminar el problema "${attrs.nombre}"?`)) return;

                try {
                    const response = await fetch(`${BACKEND_URL}/api/v1/problem/${attrs.id}`, { method: 'DELETE' });
                    if (!response.ok) throw new Error(`Error eliminando problema: ${response.status}`);
                    viewer.entities.remove(entity);
                    clearSelection();
                    alert("Problema eliminado correctamente");
                } catch (err) {
                    console.error(err);
                    alert(`Error eliminando problema: ${err.message}`);
                }
                await loadLinesFromDb(viewer, school, sector, block);
            });
        } 
    }

    function clearSelection() {
        if (selectedEntity) {
            console.log("Resetting entity", selectedEntity);
            const lineColor = getColorByGrade(selectedEntity.customAttributes.grado);
            const lineWidth = getLineWidthByGrade(selectedEntity.customAttributes.grado);
            if (selectedEntity.point) selectedEntity.point.color = Cesium.Color.YELLOW;
            if (selectedEntity.polyline) selectedEntity.polyline.material = new Cesium.ColorMaterialProperty(lineColor.withAlpha(0.4));
            if (selectedEntity.polyline) selectedEntity.polyline.width = lineWidth;
        }

        selectedEntity = null;
        showInfo(null);
    }

    function selectEntity(entity) {
        clearSelection();
        selectedEntity = entity;
        if (selectedEntity.point) selectedEntity.point.color = Cesium.Color.RED;
        if (selectedEntity.polyline) selectedEntity.polyline.material = new Cesium.PolylineGlowMaterialProperty({ glowPower: 0.5, color: Cesium.Color.RED });
        showInfo(selectedEntity);
    }

    function updateLinesData() {
        linesData = viewer.entities.values
            .filter(e => e.polyline && e.customAttributes?.type === 'line')
            .map(entity => {
                const positions = entity.polyline.positions.getValue(Cesium.JulianDate.now());
                let longitud = 0, minHeight = Infinity, maxHeight = -Infinity;
                for (let i = 1; i < positions.length; i++) longitud += Cesium.Cartesian3.distance(positions[i - 1], positions[i]);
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
                        return { lat: Cesium.Math.toDegrees(c.latitude), lon: Cesium.Math.toDegrees(c.longitude), height: c.height };
                    }),
                };
            });
    }

    function enableVertexEditing() {
        viewer.screenSpaceEventHandler.setInputAction((click) => {
            const picked = viewer.scene.pick(click.position);
            if (Cesium.defined(picked) && picked.id?.customAttributes?.type === 'point') {
                const pointEntity = picked.id;
                const relatedLine = viewer.entities.values.find(e =>
                    e.customAttributes?.type === 'line' &&
                    e.polyline.positions.getValue(Cesium.JulianDate.now()).some(pos =>
                        Cesium.Cartesian3.equals(pos, pointEntity.position.getValue(Cesium.JulianDate.now()))
                    )
                );
                if (relatedLine) {
                    const positions = relatedLine.polyline.positions.getValue(Cesium.JulianDate.now())
                        .filter(pos => !Cesium.Cartesian3.equals(pos, pointEntity.position.getValue(Cesium.JulianDate.now())));
                    relatedLine.polyline.positions = positions;
                    viewer.entities.remove(pointEntity);
                    updateLinesData();
                }
            }
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
    }

    // =========================
    // EVENTOS DE MOUSE PARA DIBUJO Y SELECCIÓN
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

        drawDynamicLine();
    });

    viewer.canvas.addEventListener('click', (event) => {
        const pos = projectScreenToSurface({ x: event.clientX, y: event.clientY });
        if (!pos) return;

        if (mode === 'draw') {
            isDrawing = true;
            if (activeLinePoints.length) {
                const lastPoint = activeLinePoints[activeLinePoints.length - 1];
                const interpolated = sampleLineToMesh(lastPoint, pos, 10);
                activeLinePoints.push(...interpolated.slice(1));
            } else {
                activeLinePoints.push(pos);
            }
            drawDynamicLine();
        } else if (mode === 'edit') {
            const picked = viewer.scene.pick(new Cesium.Cartesian2(event.clientX, event.clientY));
            if (Cesium.defined(picked) && picked.id && picked.id.customAttributes?.type === 'line') {
                selectEntity(picked.id);
            } else {
                clearSelection();
            }
        }
    });

    viewer.canvas.addEventListener('contextmenu', (event) => {
        if (mode === 'draw' && isDrawing && activeLinePoints.length > 1) {
            event.preventDefault();
            showLineAttrsPopup(() => {
                terminateDrawing();
                if (popup) { popup.remove(); popup = null; }
            }, () => {
                if (popup) { popup.remove(); popup = null; }
            });
        }
    });

    // =========================
    // BOTONES Y UI
    // =========================
    const toolbar = document.getElementById('toolbar');

    // Indicador de modo
    const modeIndicator = document.createElement('div');
    modeIndicator.id = 'modeIndicator';
    modeIndicator.className = 'mode-edit';
    modeIndicator.textContent = 'Modo: Edición';
    modeIndicator.onclick = () => {
        mode = mode === 'edit' ? 'draw' : 'edit';
        modeIndicator.className = mode === 'edit' ? 'mode-edit' : 'mode-draw';
        modeIndicator.textContent = mode === 'edit' ? 'Modo: Edición' : 'Modo: Dibujo';

        if (mode === 'draw') clearSelection();
    };
    toolbar.appendChild(modeIndicator);

    // Centrar vista
    const centerBtn = document.createElement('button');
    centerBtn.id = 'center-btn';
    centerBtn.textContent = 'Centrar';
    centerBtn.onclick = () => {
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
        } else if (tileset) {
            viewer.zoomTo(tileset);
        } else {
            console.warn('No hay elementos para centrar');
        }
    };
    toolbar.appendChild(centerBtn);

    // Exportar JSON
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

    // Reiniciar línea activa
    const resetButton = document.createElement('button');
    resetButton.textContent = "Cancelar dibujo";
    resetButton.onclick = () => {
        if (activeLine) viewer.entities.remove(activeLine);
        if (floatingPoint) viewer.entities.remove(floatingPoint);
        activeLinePoints = [];
        isDrawing = false;
        pendingLineAttrs = null;
    };
    toolbar.appendChild(resetButton);

    // =========================
    // CARGA INICIAL DE LÍNEAS DESDE DB
    // =========================
    const savedLines = await loadLinesFromDb(viewer, school, sector, block);
    if (!savedLines?.lineEntities || !Array.isArray(savedLines.lineEntities)) {
        console.error("No hay líneas guardadas en lineEntities:", savedLines);
        return;
    }

    if (linesData.length > 0) {
        selectEntity(linesData[linesData.length - 1]);
        updateLinesData();
    }

    enableVertexEditing();
    });

