import * as THREE from 'three';
import { createNpcFloor, createNpcFloor2D } from './npc-floor-plan.js';

const viewer = document.querySelector('#wayfinding-map');

if (viewer) {
    const stage = document.querySelector('#wayfinding-stage');
    const status = document.querySelector('#wayfinding-status');
    const stepsList = document.querySelector('[data-wayfinding-steps]');
    const distanceLabel = document.querySelector('[data-wayfinding-distance]');
    const entranceSelect = document.querySelector('[data-wayfinding-start]');
    const note = document.querySelector('[data-wayfinding-note]');
    const viewButtons = document.querySelectorAll('[data-wayfinding-view]');
    const helpLabel = document.querySelector('#wayfinding-map-help');
    const normalized = (value) => String(value || '')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
    const createSvgElement = (name, attributes = {}) => {
        const element = document.createElementNS('http://www.w3.org/2000/svg', name);
        Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
        return element;
    };
    const sum = (values) => values.reduce((total, value) => total + Number(value || 0), 0);

    function setStatus(message, isError = false) {
        status.textContent = message;
        status.dataset.state = isError ? 'error' : 'loaded';
    }

    function collectRegions(floor) {
        const regions = [];
        let rowStart = 0;

        floor.rowHeights.forEach((rowHeight, rowIndex) => {
            const rowTop = rowStart;
            rowStart += Number(rowHeight || 0);
            let columnStart = 0;

            floor.colWidths.forEach((columnWidth, columnIndex) => {
                const columnLeft = columnStart;
                columnStart += Number(columnWidth || 0);
                const block = floor.blocks.find((candidate) => (
                    Number(candidate.col) === columnIndex
                    && Number(candidate.row) === rowIndex
                ));

                if (!block) return;

                const width = sum(floor.colWidths.slice(columnIndex, columnIndex + Number(block.spanCols || 1)));
                const height = sum(floor.rowHeights.slice(rowIndex, rowIndex + Number(block.spanRows || 1)));
                const parts = Array.isArray(block.parts) && block.parts.length ? block.parts : [block];

                parts.forEach((part) => {
                    const isPart = part !== block;
                    const partWidth = width * (isPart ? Number(part.width || 0) : 1);
                    const partHeight = height * (isPart ? Number(part.height || 0) : 1);
                    const region = {
                        type: String(part.type || block.type || 'blank').toLowerCase(),
                        name: String(part.name || block.name || '').trim(),
                        x0: columnLeft + (isPart ? Number(part.x || 0) * width : 0),
                        z0: rowTop + (isPart ? Number(part.y || 0) * height : 0),
                    };
                    region.x1 = region.x0 + partWidth;
                    region.z1 = region.z0 + partHeight;
                    region.center = { x: (region.x0 + region.x1) / 2, z: (region.z0 + region.z1) / 2 };

                    if (partWidth > 0 && partHeight > 0) regions.push(region);
                });
            });
        });

        return regions;
    }

    function isWalkable(region) {
        return region.type === 'hallway'
            || region.type === 'elevator'
            || region.type === 'stairs'
            || /\b(?:stairs?|staircase|elevator|lift)\b/i.test(region.name);
    }

    function sharedPortal(first, second) {
        const tolerance = 0.035;
        const horizontalOverlap = Math.min(first.z1, second.z1) - Math.max(first.z0, second.z0);
        const verticalOverlap = Math.min(first.x1, second.x1) - Math.max(first.x0, second.x0);

        if (Math.abs(first.x1 - second.x0) <= tolerance && horizontalOverlap > 0.04) {
            return { x: (first.x1 + second.x0) / 2, z: (Math.max(first.z0, second.z0) + Math.min(first.z1, second.z1)) / 2 };
        }
        if (Math.abs(first.x0 - second.x1) <= tolerance && horizontalOverlap > 0.04) {
            return { x: (first.x0 + second.x1) / 2, z: (Math.max(first.z0, second.z0) + Math.min(first.z1, second.z1)) / 2 };
        }
        if (Math.abs(first.z1 - second.z0) <= tolerance && verticalOverlap > 0.04) {
            return { x: (Math.max(first.x0, second.x0) + Math.min(first.x1, second.x1)) / 2, z: (first.z1 + second.z0) / 2 };
        }
        if (Math.abs(first.z0 - second.z1) <= tolerance && verticalOverlap > 0.04) {
            return { x: (Math.max(first.x0, second.x0) + Math.min(first.x1, second.x1)) / 2, z: (first.z0 + second.z1) / 2 };
        }

        return null;
    }

    function buildEntranceOptions(regions) {
        const entrances = new Map();

        regions.filter((region) => isWalkable(region) && (region.type === 'elevator' || region.type === 'stairs' || /\b(?:stairs?|staircase|elevator|lift)\b/i.test(region.name)))
            .forEach((region) => {
                const type = region.type === 'elevator' || /\b(?:elevator|lift)\b/i.test(region.name) ? 'Elevator' : 'Stairs';
                const label = type === 'Elevator' ? 'Elevator' : (region.name || 'Stairs');
                const key = `${type}:${normalized(label)}`;
                if (!entrances.has(key)) entrances.set(key, { key, label, regions: [] });
                entrances.get(key).regions.push(region);
            });

        return [...entrances.values()];
    }

    function buildRoute(regions, entrance, destinationRegions) {
        const corridors = regions.filter(isWalkable);
        const adjacency = corridors.map(() => []);
        const destinationLinks = corridors.map(() => []);

        corridors.forEach((first, firstIndex) => {
            corridors.forEach((second, secondIndex) => {
                if (secondIndex <= firstIndex) return;
                const portal = sharedPortal(first, second);
                if (!portal) return;
                const cost = Math.hypot(first.center.x - second.center.x, first.center.z - second.center.z);
                adjacency[firstIndex].push({ index: secondIndex, portal, cost });
                adjacency[secondIndex].push({ index: firstIndex, portal, cost });
            });
        });

        corridors.forEach((corridor, corridorIndex) => {
            destinationRegions.forEach((destination) => {
                const portal = sharedPortal(corridor, destination);
                if (!portal) return;
                destinationLinks[corridorIndex].push({
                    portal,
                    cost: Math.hypot(corridor.center.x - portal.x, corridor.center.z - portal.z),
                });
            });
        });

        let bestRoute = null;
        entrance.regions.forEach((entryRegion) => {
            const startIndex = corridors.indexOf(entryRegion);
            if (startIndex < 0) return;

            const distances = corridors.map(() => Number.POSITIVE_INFINITY);
            const previous = corridors.map(() => null);
            const visited = new Set();
            distances[startIndex] = 0;

            while (visited.size < corridors.length) {
                let currentIndex = -1;
                let currentDistance = Number.POSITIVE_INFINITY;
                distances.forEach((distance, index) => {
                    if (!visited.has(index) && distance < currentDistance) {
                        currentIndex = index;
                        currentDistance = distance;
                    }
                });

                if (currentIndex < 0) break;
                visited.add(currentIndex);

                for (const destinationLink of destinationLinks[currentIndex]) {
                    const cost = currentDistance + destinationLink.cost;
                    if (bestRoute && cost >= bestRoute.cost) continue;
                    const indexPath = [currentIndex];
                    while (previous[indexPath[0]]) indexPath.unshift(previous[indexPath[0]].index);
                    const points = [corridors[indexPath[0]].center];
                    for (let index = 1; index < indexPath.length; index += 1) {
                        const edge = previous[indexPath[index]];
                        points.push(edge.portal, corridors[indexPath[index]].center);
                    }
                    points.push(destinationLink.portal);
                    bestRoute = { cost, points, entrance: entrance.label };
                }

                adjacency[currentIndex].forEach((edge) => {
                    if (visited.has(edge.index)) return;
                    const nextDistance = currentDistance + edge.cost;
                    if (nextDistance >= distances[edge.index]) return;
                    distances[edge.index] = nextDistance;
                    previous[edge.index] = { index: currentIndex, portal: edge.portal };
                });
            }
        });

        if (!bestRoute) return null;

        bestRoute.points = bestRoute.points.filter((point, index, points) => (
            index === 0 || Math.hypot(point.x - points[index - 1].x, point.z - points[index - 1].z) > 0.05
        ));

        return bestRoute;
    }

    function simplifyRoute(points) {
        if (points.length < 3) return points;
        const simplified = [points[0]];

        for (let index = 1; index < points.length - 1; index += 1) {
            const previous = simplified[simplified.length - 1];
            const current = points[index];
            const next = points[index + 1];
            const firstX = current.x - previous.x;
            const firstZ = current.z - previous.z;
            const secondX = next.x - current.x;
            const secondZ = next.z - current.z;
            const cross = firstX * secondZ - firstZ * secondX;
            const dot = firstX * secondX + firstZ * secondZ;
            if (Math.abs(cross) > 0.06 || dot < 0) simplified.push(current);
        }

        simplified.push(points[points.length - 1]);
        return simplified;
    }

    function renderDirections(route, roomCode) {
        stepsList.replaceChildren();
        const points = simplifyRoute(route.points);
        const instructions = [{ title: `Start at the ${route.entrance.toLocaleLowerCase()}.`, direction: null }];

        for (let index = 1; index < points.length - 1; index += 1) {
            const previous = points[index - 1];
            const current = points[index];
            const next = points[index + 1];
            const deltaX = next.x - current.x;
            const deltaZ = next.z - current.z;
            const direction = Math.abs(deltaX) >= Math.abs(deltaZ)
                ? (deltaX >= 0 ? 'right' : 'left')
                : (deltaZ >= 0 ? 'bottom' : 'top');
            const previousDirection = instructions[instructions.length - 1].direction;
            const turn = previousDirection && previousDirection !== direction ? 'Turn and continue' : 'Continue';
            const distance = Math.hypot(current.x - previous.x, current.z - previous.z);
            if (distance < 0.25) continue;
            instructions.push({
                title: `${turn} toward the ${direction} side of the map along the highlighted corridor.`,
                direction,
            });
        }
        instructions.push({ title: `Arrive at ${roomCode}. The room is highlighted on the map.`, direction: 'arrive' });

        instructions.forEach((instruction, index) => {
            const item = document.createElement('li');
            const number = document.createElement('span');
            number.textContent = String(index + 1).padStart(2, '0');
            const text = document.createElement('p');
            text.textContent = instruction.title;
            item.append(number, text);
            stepsList.append(item);
        });

        const distance = route.points.slice(1).reduce((total, point, index) => (
            total + Math.hypot(point.x - route.points[index].x, point.z - route.points[index].z)
        ), 0);
        distanceLabel.textContent = `${Math.round(distance)} m · ${Math.max(1, Math.ceil(distance / 75))} min walk`;
    }

    function appendSvgRoute(svg, points, floor, isFallback) {
        const totalWidth = sum(floor.colWidths);
        const totalDepth = sum(floor.rowHeights);
        const scale = Math.min(820 / totalWidth, 585 / totalDepth);
        const left = 110 + (820 - totalWidth * scale) / 2;
        const top = 92 + (585 - totalDepth * scale) / 2;
        const mapped = points.map((point) => ({ x: point.x * scale + left, y: point.z * scale + top }));
        const group = createSvgElement('g', { class: `wayfinding-svg-route${isFallback ? ' is-fallback' : ''}`, 'aria-hidden': 'true' });
        const line = mapped.map((point) => `${point.x},${point.y}`).join(' ');
        group.append(createSvgElement('polyline', { points: line, class: 'wayfinding-route-shadow' }));
        group.append(createSvgElement('polyline', { points: line, class: 'wayfinding-route-line' }));
        group.append(createSvgElement('circle', { cx: mapped[0].x, cy: mapped[0].y, r: 10, class: 'wayfinding-svg-start' }));
        group.append(createSvgElement('circle', { cx: mapped[mapped.length - 1].x, cy: mapped[mapped.length - 1].y, r: 12, class: 'wayfinding-svg-room' }));
        group.append(createSvgElement('circle', { cx: mapped[mapped.length - 1].x, cy: mapped[mapped.length - 1].y, r: 4, class: 'wayfinding-svg-room-core' }));
        svg.append(group);
        return group;
    }

    async function start() {
        try {
            const response = await fetch(viewer.dataset.planUrl, { headers: { Accept: 'application/json' } });
            if (!response.ok) throw new Error('The NPC floor plan could not be loaded.');
            const planData = await response.json();
            const floor = planData.floors?.[viewer.dataset.planKey];
            if (!floor) throw new Error('The floor plan data for this room is unavailable.');
            const regions = collectRegions(floor);
            const code = normalized(viewer.dataset.roomCode);
            const roomName = normalized(viewer.dataset.roomName);
            let destinationRegions = regions.filter((region) => region.type !== 'blank' && code && normalized(region.name).includes(code));
            if (!destinationRegions.length && roomName) {
                destinationRegions = regions.filter((region) => region.type !== 'blank' && normalized(region.name).includes(roomName));
            }
            const entrances = buildEntranceOptions(regions);

            if (!destinationRegions.length) {
                throw new Error(`The floor plan does not contain a location for ${viewer.dataset.roomCode}.`);
            }
            if (!entrances.length) throw new Error('No elevator or stair entrance is marked on this floor plan.');

            const routes = new Map();
            entrances.forEach((entrance) => routes.set(entrance.key, buildRoute(regions, entrance, destinationRegions)));
            const usableEntrances = entrances.filter((entrance) => routes.get(entrance.key));
            if (!usableEntrances.length) throw new Error('A corridor route to this room could not be found.');

            entranceSelect.replaceChildren();
            usableEntrances.forEach((entrance) => {
                const option = document.createElement('option');
                option.value = entrance.key;
                option.textContent = entrance.label;
                entranceSelect.append(option);
            });
            entranceSelect.disabled = false;
            const preferredEntrance = usableEntrances.find((entrance) => entrance.label === 'Elevator') || usableEntrances[0];
            entranceSelect.value = preferredEntrance.key;

            const totalWidth = sum(floor.colWidths);
            const totalDepth = sum(floor.rowHeights);
            const scene = new THREE.Scene();
            scene.background = new THREE.Color('#e8eef2');
            const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 5000);
            let azimuth = Math.PI / 4;
            let polar = 0.92;
            let distance = Math.hypot(totalWidth, totalDepth) * 1.6;
            const target = new THREE.Vector3(0, 1.1, 0);
            let renderer;
            try {
                renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
            } catch {
                const fallbackSvg = createNpcFloor2D(floor, viewer.dataset.planKey);
                viewer.replaceChildren(fallbackSvg);
                viewButtons.forEach((button) => {
                    const isTwoDimensional = button.dataset.wayfindingView === '2d';
                    button.setAttribute('aria-pressed', String(isTwoDimensional));
                    button.disabled = !isTwoDimensional;
                });
                helpLabel.textContent = 'Drag to pan · Scroll to zoom';
                let fallbackRoute = null;
                const displayFallbackRoute = () => {
                    const route = routes.get(entranceSelect.value);
                    if (!route) return;
                    fallbackRoute?.remove();
                    fallbackRoute = appendSvgRoute(fallbackSvg, route.points, floor, false);
                    renderDirections(route, viewer.dataset.roomCode);
                    note.textContent = '3D view is unavailable in this browser. Follow the highlighted route in the 2D plan.';
                    note.hidden = false;
                    setStatus(`${viewer.dataset.planKey} floor · Route from ${route.entrance} to ${viewer.dataset.roomCode}`);
                };
                entranceSelect.addEventListener('change', displayFallbackRoute);
                displayFallbackRoute();
                return;
            }
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            renderer.setClearColor(0x000000, 0);
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            renderer.domElement.setAttribute('aria-hidden', 'true');
            viewer.replaceChildren(renderer.domElement);
            scene.add(new THREE.HemisphereLight(0xffffff, 0x737b85, 2));
            const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
            keyLight.position.set(-35, 55, 40);
            scene.add(keyLight);

            const modelRoot = new THREE.Group();
            scene.add(modelRoot);
            const floorGroup = createNpcFloor(THREE, floor, viewer.dataset.planKey);
            floorGroup.position.set(-totalWidth / 2, 0, -totalDepth / 2);
            modelRoot.add(floorGroup);
            const selectableRoom = floorGroup.userData.selectableRooms.find((room) => (
                (code && normalized(room.roomCode).includes(code))
                || (roomName && normalized(room.name).includes(roomName))
            ));
            if (selectableRoom) {
                const targetOverlay = floorGroup.userData.roomStatusOverlay;
                selectableRoom.regions.forEach((region) => {
                    const roof = new THREE.Mesh(
                        new THREE.PlaneGeometry(region.x1 - region.x0, region.z1 - region.z0),
                        new THREE.MeshBasicMaterial({ color: '#bd3d36', transparent: true, opacity: 0.52, side: THREE.DoubleSide, depthWrite: false }),
                    );
                    roof.rotation.x = -Math.PI / 2;
                    roof.position.set((region.x0 + region.x1) / 2, 3.08, (region.z0 + region.z1) / 2);
                    roof.renderOrder = 1000;
                    targetOverlay.add(roof);
                });
            }

            let routeGroup = new THREE.Group();
            modelRoot.add(routeGroup);
            let svg = createNpcFloor2D(floor, viewer.dataset.planKey);
            svg.hidden = true;
            svg.style.display = 'none';
            viewer.append(svg);
            viewer.dataset.viewMode = '3d';
            let svgRoute = null;
            let viewMode = '3d';
            let zoom = 1;
            let dragging = false;
            let dragMode = 'pan';
            let lastPointer = null;
            let planOffset = { x: 0, y: 0 };

            function setViewMode(mode) {
                viewMode = mode === '2d' ? '2d' : '3d';
                const isTwoDimensional = viewMode === '2d';
                viewer.dataset.viewMode = viewMode;
                renderer.domElement.hidden = isTwoDimensional;
                renderer.domElement.style.display = isTwoDimensional ? 'none' : 'block';
                svg.hidden = !isTwoDimensional;
                svg.style.display = isTwoDimensional ? 'block' : 'none';
                viewButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.wayfindingView === viewMode)));
                helpLabel.textContent = isTwoDimensional
                    ? 'Drag to pan · Scroll to zoom · Switch to 3D to rotate the model'
                    : 'Drag to pan · Right-drag to rotate · Scroll to zoom';
            }

            function updateCamera() {
                camera.position.set(
                    target.x + Math.sin(polar) * Math.sin(azimuth) * distance / zoom,
                    target.y + Math.cos(polar) * distance / zoom,
                    target.z + Math.sin(polar) * Math.cos(azimuth) * distance / zoom,
                );
                camera.lookAt(target);
            }

            function resize() {
                const bounds = viewer.getBoundingClientRect();
                camera.aspect = Math.max(bounds.width, 1) / Math.max(bounds.height, 1);
                camera.updateProjectionMatrix();
                renderer.setSize(Math.max(bounds.width, 1), Math.max(bounds.height, 1), false);
                updateCamera();
            }

            function displayRoute(route) {
                routeGroup.traverse((object) => {
                    object.geometry?.dispose();
                    object.material?.dispose?.();
                });
                modelRoot.remove(routeGroup);
                routeGroup = new THREE.Group();
                modelRoot.add(routeGroup);
                const points = route.points.map((point) => new THREE.Vector3(point.x - totalWidth / 2, 0.12, point.z - totalDepth / 2));
                if (points.length > 1) {
                    const routeMaterial = new THREE.MeshBasicMaterial({ color: '#0b8091', transparent: true, opacity: 0.96, depthTest: false });
                    const routeRadius = 0.045;
                    const up = new THREE.Vector3(0, 1, 0);

                    for (let index = 1; index < points.length; index += 1) {
                        const start = points[index - 1];
                        const end = points[index];
                        const direction = new THREE.Vector3().subVectors(end, start);
                        const length = direction.length();
                        if (length <= 0.001) continue;

                        const segment = new THREE.Mesh(
                            new THREE.CylinderGeometry(routeRadius, routeRadius, length, 7, 1),
                            routeMaterial,
                        );
                        segment.position.copy(start).add(end).multiplyScalar(0.5);
                        segment.quaternion.setFromUnitVectors(up, direction.normalize());
                        routeGroup.add(segment);
                    }

                    points.slice(1, -1).forEach((point) => {
                        const corner = new THREE.Mesh(new THREE.SphereGeometry(routeRadius, 8, 8), routeMaterial);
                        corner.position.copy(point);
                        routeGroup.add(corner);
                    });
                }
                const startMarker = new THREE.Mesh(
                    new THREE.SphereGeometry(0.14, 16, 12),
                    new THREE.MeshBasicMaterial({ color: '#27323b', depthTest: false }),
                );
                startMarker.position.copy(points[0]);
                startMarker.position.y = 0.22;
                routeGroup.add(startMarker);
                const destinationMarker = new THREE.Mesh(
                    new THREE.SphereGeometry(0.18, 16, 12),
                    new THREE.MeshBasicMaterial({ color: '#bd3d36', depthTest: false }),
                );
                destinationMarker.position.copy(points[points.length - 1]);
                destinationMarker.position.y = 0.24;
                routeGroup.add(destinationMarker);
                svgRoute?.remove();
                svgRoute = appendSvgRoute(svg, route.points, floor, false);
                renderDirections(route, viewer.dataset.roomCode);
                note.textContent = 'Follow the highlighted route. In 2D view, the top of the floor plan is the top of the map.';
                note.hidden = false;
                setStatus(`${viewer.dataset.planKey} floor · Route from ${route.entrance} to ${viewer.dataset.roomCode}`);
            }

            function animate() {
                requestAnimationFrame(animate);
                updateCamera();
                renderer.render(scene, camera);
            }

            viewButtons.forEach((button) => button.addEventListener('click', () => setViewMode(button.dataset.wayfindingView)));

            entranceSelect.addEventListener('change', () => {
                const route = routes.get(entranceSelect.value);
                if (route) displayRoute(route);
            });

            viewer.addEventListener('pointerdown', (event) => {
                dragging = true;
                dragMode = event.button === 2 && !event.shiftKey && !event.ctrlKey ? 'rotate' : 'pan';
                lastPointer = { x: event.clientX, y: event.clientY };
                viewer.setPointerCapture(event.pointerId);
            });
            viewer.addEventListener('pointermove', (event) => {
                if (viewMode === '2d') {
                    if (!lastPointer || !dragging) return;
                    planOffset.x += event.clientX - lastPointer.x;
                    planOffset.y += event.clientY - lastPointer.y;
                    svg.style.transform = `translate(${planOffset.x}px, ${planOffset.y}px) scale(${zoom})`;
                    lastPointer = { x: event.clientX, y: event.clientY };
                    return;
                }
                if (!dragging || !lastPointer) return;
                const deltaX = event.clientX - lastPointer.x;
                const deltaY = event.clientY - lastPointer.y;
                if (dragMode === 'rotate') {
                    azimuth -= deltaX * 0.008;
                    polar = Math.max(0.25, Math.min(1.45, polar + deltaY * 0.006));
                } else {
                    const panScale = distance / Math.max(viewer.clientHeight, 1) / zoom;
                    target.x -= deltaX * panScale;
                    target.z += deltaY * panScale;
                }
                lastPointer = { x: event.clientX, y: event.clientY };
            });
            viewer.addEventListener('pointerup', (event) => {
                dragging = false;
                lastPointer = null;
                if (viewer.hasPointerCapture(event.pointerId)) viewer.releasePointerCapture(event.pointerId);
            });
            viewer.addEventListener('pointercancel', () => {
                dragging = false;
                lastPointer = null;
            });
            viewer.addEventListener('contextmenu', (event) => event.preventDefault());
            viewer.addEventListener('wheel', (event) => {
                event.preventDefault();
                zoom = Math.max(0.6, Math.min(3.5, zoom * (event.deltaY < 0 ? 1.12 : 0.9)));
                svg.style.transform = `translate(${planOffset.x}px, ${planOffset.y}px) scale(${zoom})`;
            }, { passive: false });
            new ResizeObserver(resize).observe(viewer);
            resize();
            displayRoute(routes.get(entranceSelect.value));
            animate();
        } catch (error) {
            const message = error instanceof Error ? error.message : 'The room directions could not be loaded.';
            setStatus(message, true);
            distanceLabel.textContent = 'Route unavailable';
            stepsList.replaceChildren();
            const item = document.createElement('li');
            const index = document.createElement('span');
            index.textContent = '01';
            const text = document.createElement('p');
            text.textContent = 'Ask NPC staff for directions to this room.';
            item.append(index, text);
            stepsList.append(item);
            note.textContent = 'The room information is valid, but a route could not be matched to the current floor plan.';
            note.hidden = false;
            console.error('The NPC room directions could not be rendered.', error);
        }
    }

    start();
}
