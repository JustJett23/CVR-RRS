import * as THREE from 'three';
import { collectFloorWallSegments, createNpcFloor, createNpcFloor2D } from './npc-floor-plan.js';

const viewer = document.querySelector('#wayfinding-map');

if (viewer) {
    const stage = document.querySelector('#wayfinding-stage');
    const status = document.querySelector('#wayfinding-status');
    const stepsList = document.querySelector('[data-wayfinding-steps]');
    const distanceLabel = document.querySelector('[data-wayfinding-distance]');
    const entranceSelect = document.querySelector('[data-wayfinding-start]');
    const note = document.querySelector('[data-wayfinding-note]');
    const viewButtons = document.querySelectorAll('[data-wayfinding-view]');
    const floorButtons = document.querySelectorAll('[data-wayfinding-floor]');
    const destinationLegend = document.querySelector('[data-wayfinding-legend-destination]');
    const helpLabel = document.querySelector('#wayfinding-map-help');
    const floorLabels = ['2F', '3F', '4F', 'RD'];
    const reservationFloor = viewer.dataset.reservationFloor || '2F';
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
    let activeFloorResizeObserver = null;
    let activeFloorAnimationFrame = 0;
    let activeFloorRenderer = null;

    function clearFloorView() {
        activeFloorResizeObserver?.disconnect();
        activeFloorResizeObserver = null;
        if (activeFloorAnimationFrame) {
            cancelAnimationFrame(activeFloorAnimationFrame);
            activeFloorAnimationFrame = 0;
        }
        activeFloorRenderer?.dispose();
        activeFloorRenderer = null;
        viewer.replaceChildren();
    }
    window.addEventListener('pagehide', clearFloorView, { once: true });
    let onFloorSelect = null;

    function setStatus(message, isError = false) {
        status.textContent = message;
        status.dataset.state = isError ? 'error' : 'loaded';
    }

    function collectRegions(floor) {
        const regions = [];
        floor.blocks.forEach((block) => {
            const column = Number(block.col || 0);
            const row = Number(block.row || 0);
            const blockLeft = sum(floor.colWidths.slice(0, column));
            const blockTop = sum(floor.rowHeights.slice(0, row));
            const width = sum(floor.colWidths.slice(column, column + Number(block.spanCols || 1)));
            const height = sum(floor.rowHeights.slice(row, row + Number(block.spanRows || 1)));
            const parts = Array.isArray(block.parts) && block.parts.length ? block.parts : [block];

            parts.forEach((part) => {
                const isPart = part !== block;
                const partWidth = width * (isPart ? Number(part.width || 0) : 1);
                const partHeight = height * (isPart ? Number(part.height || 0) : 1);
                const region = {
                    type: String(part.type || block.type || 'blank').toLowerCase(),
                    name: String(part.name || block.name || '').trim(),
                    x0: blockLeft + (isPart ? Number(part.x || 0) * width : 0),
                    z0: blockTop + (isPart ? Number(part.y || 0) * height : 0),
                    doors: Array.isArray(part.doors) && part.doors.length ? part.doors : (isPart ? [] : (block.doors || [])),
                };
                region.x1 = region.x0 + partWidth;
                region.z1 = region.z0 + partHeight;
                region.center = { x: (region.x0 + region.x1) / 2, z: (region.z0 + region.z1) / 2 };

                if (partWidth > 0 && partHeight > 0) regions.push(region);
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

    function subtractIntervals(start, end, blockedIntervals) {
        let availableIntervals = [{ start, end }];

        blockedIntervals.forEach((blockedInterval) => {
            const nextIntervals = [];
            availableIntervals.forEach((interval) => {
                const overlapStart = Math.max(interval.start, blockedInterval.start);
                const overlapEnd = Math.min(interval.end, blockedInterval.end);
                if (overlapEnd - overlapStart < 0.001) {
                    nextIntervals.push(interval);
                    return;
                }
                if (overlapStart - interval.start >= 0.001) {
                    nextIntervals.push({ start: interval.start, end: overlapStart });
                }
                if (interval.end - overlapEnd >= 0.001) {
                    nextIntervals.push({ start: overlapEnd, end: interval.end });
                }
            });
            availableIntervals = nextIntervals;
        });

        return availableIntervals;
    }

    function sharedPortal(first, second, wallSegments) {
        const tolerance = 0.035;
        const horizontalOverlap = Math.min(first.z1, second.z1) - Math.max(first.z0, second.z0);
        const verticalOverlap = Math.min(first.x1, second.x1) - Math.max(first.x0, second.x0);
        let orientation = null;
        let coordinate = 0;
        let start = 0;
        let end = 0;

        if (Math.abs(first.x1 - second.x0) <= tolerance && horizontalOverlap > 0.04) {
            orientation = 'vertical';
            coordinate = first.x1;
            start = Math.max(first.z0, second.z0);
            end = Math.min(first.z1, second.z1);
        } else if (Math.abs(first.x0 - second.x1) <= tolerance && horizontalOverlap > 0.04) {
            orientation = 'vertical';
            coordinate = first.x0;
            start = Math.max(first.z0, second.z0);
            end = Math.min(first.z1, second.z1);
        } else if (Math.abs(first.z1 - second.z0) <= tolerance && verticalOverlap > 0.04) {
            orientation = 'horizontal';
            coordinate = first.z1;
            start = Math.max(first.x0, second.x0);
            end = Math.min(first.x1, second.x1);
        } else if (Math.abs(first.z0 - second.z1) <= tolerance && verticalOverlap > 0.04) {
            orientation = 'horizontal';
            coordinate = first.z0;
            start = Math.max(first.x0, second.x0);
            end = Math.min(first.x1, second.x1);
        }

        if (!orientation || end - start <= 0.04) return null;

        const edgeWalls = wallSegments.filter((wall) => (
            wall.orientation === orientation
            && Math.abs(wall.coordinate - coordinate) <= tolerance
            && wall.end > start
            && wall.start < end
        ));
        const blockedIntervals = edgeWalls.map((wall) => ({
            start: Math.max(start, wall.start),
            end: Math.min(end, wall.end),
        }));
        const openIntervals = subtractIntervals(start, end, blockedIntervals);
        const doorIntervals = edgeWalls.flatMap((wall) => wall.openings
            .filter((opening) => opening.kind === 'door')
            .map((opening) => {
                const halfWidth = Math.min(wall.end - wall.start, opening.width) / 2;
                return {
                    start: Math.max(start, opening.center - halfWidth),
                    end: Math.min(end, opening.center + halfWidth),
                };
            }));
        const passableIntervals = [...openIntervals, ...doorIntervals]
            .filter((interval) => interval.end - interval.start > 0.05)
            .map((interval) => ({ start: interval.start + 0.02, end: interval.end - 0.02 }));
        if (!passableIntervals.length) return null;

        const target = orientation === 'vertical'
            ? (first.center.z + second.center.z) / 2
            : (first.center.x + second.center.x) / 2;
        const portalPosition = passableIntervals
            .map((interval) => Math.max(interval.start, Math.min(interval.end, target)))
            .sort((firstPosition, secondPosition) => Math.abs(firstPosition - target) - Math.abs(secondPosition - target))[0];

        return orientation === 'vertical'
            ? { x: coordinate, z: portalPosition }
            : { x: portalPosition, z: coordinate };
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

    function buildRoute(regions, entrance, destinationRegions, wallSegments) {
        const corridors = regions.filter(isWalkable);
        const adjacency = corridors.map(() => []);
        const destinationLinks = corridors.map(() => []);

        corridors.forEach((first, firstIndex) => {
            corridors.forEach((second, secondIndex) => {
                if (secondIndex <= firstIndex) return;
                const portal = sharedPortal(first, second, wallSegments);
                if (!portal) return;
                const cost = Math.hypot(first.center.x - second.center.x, first.center.z - second.center.z);
                adjacency[firstIndex].push({ index: secondIndex, portal, cost });
                adjacency[secondIndex].push({ index: firstIndex, portal, cost });
            });
        });

        corridors.forEach((corridor, corridorIndex) => {
            destinationRegions.forEach((destination) => {
                const portal = sharedPortal(corridor, destination, wallSegments);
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

    function routeInstructions(route, destinationLabel, floorLabel, includeStart = true) {
        const points = simplifyRoute(route.points);
        const instructions = includeStart
            ? [{ title: `Start at the ${route.entrance.toLocaleLowerCase()} on ${floorLabel}.`, direction: null }]
            : [];

        for (let index = 1; index < points.length - 1; index += 1) {
            const previous = points[index - 1];
            const current = points[index];
            const next = points[index + 1];
            const deltaX = next.x - current.x;
            const deltaZ = next.z - current.z;
            const direction = Math.abs(deltaX) >= Math.abs(deltaZ)
                ? (deltaX >= 0 ? 'right' : 'left')
                : (deltaZ >= 0 ? 'bottom' : 'top');
            const previousDirection = instructions[instructions.length - 1]?.direction || null;
            const turn = previousDirection && previousDirection !== direction ? 'Turn and continue' : 'Continue';
            const distance = Math.hypot(current.x - previous.x, current.z - previous.z);
            if (distance < 0.25) continue;
            instructions.push({
                title: `${turn} toward the ${direction} side of the map along the highlighted hallway on ${floorLabel}.`,
                direction,
            });
        }

        instructions.push({ title: destinationLabel, direction: 'arrive' });
        return instructions;
    }

    function routeDistance(route) {
        return route.points.slice(1).reduce((total, point, index) => (
            total + Math.hypot(point.x - route.points[index].x, point.z - route.points[index].z)
        ), 0);
    }

    function renderItinerary(itinerary) {
        stepsList.replaceChildren();
        let stepNumber = 0;

        itinerary.forEach((instruction) => {
            const item = document.createElement('li');
            const number = document.createElement('span');
            stepNumber += 1;
            number.textContent = String(stepNumber).padStart(2, '0');
            const text = document.createElement('p');
            text.textContent = instruction.text || instruction.title || '';
            item.append(number, text);
            if (instruction.floor) {
                const viewFloor = document.createElement('button');
                viewFloor.className = 'wayfinding-step-floor';
                viewFloor.type = 'button';
                viewFloor.dataset.wayfindingFloorLink = instruction.floor;
                viewFloor.textContent = `View ${instruction.floor} route`;
                viewFloor.addEventListener('click', () => onFloorSelect?.(instruction.floor));
                item.append(viewFloor);
            }
            stepsList.append(item);
        });

        const walkingDistance = itinerary.reduce((total, instruction) => (
            total + (instruction.route ? routeDistance(instruction.route) : 0)
        ), 0);
        const floorChanges = itinerary.filter((instruction) => instruction.isFloorChange).length;
        distanceLabel.textContent = floorChanges > 0
            ? `${Math.round(walkingDistance)} m hallway walk · ${floorChanges} floor change${floorChanges === 1 ? '' : 's'}`
            : `${Math.round(walkingDistance)} m · ${Math.max(1, Math.ceil(walkingDistance / 75))} min walk`;
    }

    function renderDirections(route, roomCode, floorLabel) {
        const instructions = routeInstructions(
            route,
            `Arrive at ${roomCode}. The room is highlighted on the map.`,
            floorLabel,
        );
        renderItinerary(instructions);
        distanceLabel.textContent = `${Math.round(routeDistance(route))} m · ${Math.max(1, Math.ceil(routeDistance(route) / 75))} min walk`;
    }

    function renderFloorNotice(floorLabel) {
        const item = document.createElement('li');
        const index = document.createElement('span');
        index.textContent = '01';
        const text = document.createElement('p');
        text.textContent = `The recommended route does not pass through ${floorLabel}. This reservation is on ${reservationFloor}; select ${reservationFloor} to view the highlighted route to ${viewer.dataset.roomCode}.`;
        item.append(index, text);
        stepsList.replaceChildren(item);
        distanceLabel.textContent = `Destination on ${reservationFloor}`;
        note.textContent = `Showing the ${floorLabel} floor for orientation. The approved room and route are on ${reservationFloor}.`;
        note.hidden = false;
    }

    function appendSvgRoute(svg, points, floor, isFallback, reachesRoom = true) {
        const totalWidth = sum(floor.colWidths);
        const totalDepth = sum(floor.rowHeights);
        const scale = Math.min(820 / totalWidth, 585 / totalDepth);
        const left = 110 + (820 - totalWidth * scale) / 2;
        const top = 92 + (585 - totalDepth * scale) / 2;
        const mapped = points.map((point) => ({ x: point.x * scale + left, y: point.z * scale + top }));
        const group = createSvgElement('g', { class: `wayfinding-svg-route${isFallback ? ' is-fallback' : ''}`, 'aria-hidden': 'true' });
        const firstWall = svg.querySelector('.floor-plan-2d-wall');
        const appendBelowWalls = () => {
            if (firstWall) firstWall.parentElement.insertBefore(group, firstWall);
            else svg.append(group);
        };
        if (mapped.length === 1) {
            group.append(createSvgElement('circle', { cx: mapped[0].x, cy: mapped[0].y, r: 10, class: reachesRoom ? 'wayfinding-svg-start' : 'wayfinding-svg-transfer' }));
            appendBelowWalls();
            return group;
        }
        const line = mapped.map((point) => `${point.x},${point.y}`).join(' ');
        group.append(createSvgElement('polyline', { points: line, class: 'wayfinding-route-shadow' }));
        group.append(createSvgElement('polyline', { points: line, class: 'wayfinding-route-line' }));
        group.append(createSvgElement('circle', { cx: mapped[0].x, cy: mapped[0].y, r: 10, class: 'wayfinding-svg-start' }));
        const destinationClass = reachesRoom ? 'wayfinding-svg-room' : 'wayfinding-svg-transfer-target';
        group.append(createSvgElement('circle', { cx: mapped[mapped.length - 1].x, cy: mapped[mapped.length - 1].y, r: 12, class: destinationClass }));
        if (reachesRoom) group.append(createSvgElement('circle', { cx: mapped[mapped.length - 1].x, cy: mapped[mapped.length - 1].y, r: 4, class: 'wayfinding-svg-room-core' }));
        appendBelowWalls();
        return group;
    }

    async function start() {
        try {
            const floorSources = [
                { label: '2F', url: viewer.getAttribute('data-floor-2f-url') },
                { label: '3F', url: viewer.getAttribute('data-floor-3f-url') },
                { label: '4F', url: viewer.getAttribute('data-floor-4f-url') },
                { label: 'RD', url: viewer.getAttribute('data-floor-rd-url') },
            ];
            const loadedPlans = await Promise.all(floorSources.map(async ({ label, url }) => {
                if (!url) throw new Error(`The ${label} floor-plan URL is missing.`);
                const response = await fetch(url, { headers: { Accept: 'application/json' } });
                if (!response.ok) throw new Error(`The ${label} floor plan could not be loaded.`);
                const planData = await response.json();
                const floor = planData.floors?.['2F'];
                if (!floor) throw new Error(`The dashboard ${label} floor plan is unavailable.`);
                const regions = collectRegions(floor);
                return {
                    label,
                    floor,
                    regions,
                    wallSegments: collectFloorWallSegments(floor),
                    entrances: buildEntranceOptions(regions),
                };
            }));
            const plans = new Map(loadedPlans.map((plan) => [plan.label, plan]));
            const destinationIndex = floorLabels.indexOf(reservationFloor);
            if (destinationIndex < 0) throw new Error('The reserved floor could not be identified.');
            const destinationPlan = plans.get(reservationFloor);
            const roomCode = normalized(viewer.dataset.roomCode);
            const roomName = normalized(viewer.dataset.roomName);
            let destinationRegions = destinationPlan.regions.filter((region) => region.type !== 'blank' && roomCode && normalized(region.name).includes(roomCode));
            if (!destinationRegions.length && roomName) {
                destinationRegions = destinationPlan.regions.filter((region) => region.type !== 'blank' && normalized(region.name).includes(roomName));
            }
            if (!destinationRegions.length) throw new Error(`The dashboard floor plan does not contain ${viewer.dataset.roomCode}.`);

            const startPlan = plans.get('2F');
            const starts = startPlan.entrances;
            if (!starts.length) throw new Error('No elevator or stair entrance is marked on 2F.');
            const requiredPlans = floorLabels.slice(0, destinationIndex + 1).map((label) => plans.get(label));
            const transferCandidates = destinationIndex === 0
                ? []
                : startPlan.entrances.filter((entrance) => requiredPlans.every((plan) => (
                    plan.entrances.some((candidate) => candidate.key === entrance.key)
                ))).sort((first, second) => (
                    Number(second.label === 'Elevator') - Number(first.label === 'Elevator')
                ));

            if (destinationIndex > 0 && !transferCandidates.length) {
                throw new Error('A matching elevator or stair route could not be found across the required floors.');
            }

            const availableStarts = destinationIndex === 0
                ? starts.filter((entrance) => Boolean(buildRoute(startPlan.regions, entrance, destinationRegions, startPlan.wallSegments)))
                : starts.filter((startEntrance) => transferCandidates.some((transferEntrance) => (
                    startEntrance.key === transferEntrance.key
                    || Boolean(buildRoute(startPlan.regions, startEntrance, transferEntrance.regions, startPlan.wallSegments))
                )));
            if (!availableStarts.length) throw new Error('No 2F entrance connects to the reservation floor.');

            entranceSelect.replaceChildren();
            availableStarts.forEach((entrance) => {
                const option = document.createElement('option');
                option.value = entrance.key;
                option.textContent = entrance.label;
                entranceSelect.append(option);
            });
            entranceSelect.disabled = false;
            const preferredStart = availableStarts.find((entrance) => entrance.label === 'Elevator') || availableStarts[0];
            entranceSelect.value = preferredStart.key;

            const centerOfEntrance = (entrance) => {
                const centers = entrance.regions.map((region) => region.center);
                return {
                    x: centers.reduce((total, point) => total + point.x, 0) / centers.length,
                    z: centers.reduce((total, point) => total + point.z, 0) / centers.length,
                };
            };
            const markerRoute = (entrance) => ({
                cost: 0,
                points: [centerOfEntrance(entrance)],
                entrance: entrance.label,
            });
            const destinationOptions = destinationIndex === 0
                ? []
                : transferCandidates.map((entrance) => {
                    const destinationEntrance = destinationPlan.entrances.find((candidate) => candidate.key === entrance.key);
                    const destinationRoute = buildRoute(destinationPlan.regions, destinationEntrance, destinationRegions, destinationPlan.wallSegments);
                    return destinationRoute ? { key: entrance.key, label: entrance.label, destinationRoute } : null;
                }).filter(Boolean);

            if (destinationIndex > 0 && !destinationOptions.length) {
                throw new Error('A hallway route from the elevator or stairs to this room could not be found.');
            }

            function createItinerary(startKey) {
                const startEntrance = availableStarts.find((entrance) => entrance.key === startKey) || preferredStart;
                if (destinationIndex === 0) {
                    const route = buildRoute(startPlan.regions, startEntrance, destinationRegions, startPlan.wallSegments);
                    if (!route) return null;
                    return {
                        routes: new Map([['2F', route]]),
                        steps: routeInstructions(route, `Arrive at ${viewer.dataset.roomCode}. The room entrance is marked.`, '2F').map((instruction, index) => ({
                            text: instruction.title,
                            floor: index === 0 ? '2F' : null,
                            route: index === 0 ? route : null,
                        })),
                        transferLabel: null,
                    };
                }

                let bestItinerary = null;
                destinationOptions.forEach((candidate) => {
                    const startRoute = startEntrance.key === candidate.key
                        ? markerRoute(startEntrance)
                        : buildRoute(startPlan.regions, startEntrance, (startPlan.entrances.find((entrance) => entrance.key === candidate.key) || { regions: [] }).regions, startPlan.wallSegments);
                    if (!startRoute) return;
                    const score = startRoute.cost + candidate.destinationRoute.cost;
                    if (bestItinerary && score >= bestItinerary.score) return;

                    const routes = new Map([['2F', startRoute]]);
                    for (let index = 1; index < destinationIndex; index += 1) {
                        const plan = plans.get(floorLabels[index]);
                        const entrance = plan.entrances.find((item) => item.key === candidate.key);
                        routes.set(plan.label, markerRoute(entrance));
                    }
                    routes.set(reservationFloor, candidate.destinationRoute);

                    const steps = routeInstructions(startRoute, `Reach the ${candidate.label.toLocaleLowerCase()} on 2F.`, '2F').map((instruction, index) => ({
                        text: instruction.title,
                        floor: index === 0 ? '2F' : null,
                        route: index === 0 ? startRoute : null,
                    }));
                    for (let index = 1; index <= destinationIndex; index += 1) {
                        const fromFloor = floorLabels[index - 1];
                        const toFloor = floorLabels[index];
                        steps.push({
                            text: `Take the ${candidate.label.toLocaleLowerCase()} from ${fromFloor} to ${toFloor}.`,
                            floor: toFloor,
                            isFloorChange: true,
                        });
                    }
                    routeInstructions(candidate.destinationRoute, `Arrive at ${viewer.dataset.roomCode}. The room entrance is marked.`, reservationFloor, false)
                        .forEach((instruction, index) => {
                            steps.push({
                                text: instruction.title,
                                floor: index === 0 ? reservationFloor : null,
                                route: index === 0 ? candidate.destinationRoute : null,
                            });
                        });

                    bestItinerary = { score, routes, steps, transferLabel: candidate.label };
                });

                return bestItinerary;
            }

            let itinerary = createItinerary(entranceSelect.value);
            if (!itinerary) throw new Error('A corridor route from 2F to this room could not be found.');
            floorButtons.forEach((button) => {
                const floorLabel = button.dataset.wayfindingFloor;
                button.disabled = !plans.has(floorLabel);
                button.setAttribute('aria-label', `Show ${floorLabel} floor plan`);
            });

            let selectedFloor = '2F';
            let routesByFloor = itinerary.routes;
            let currentPlan = null;
            let currentFloor = null;
            let currentFloorGroup = null;
            let currentRouteGroup = null;
            let currentSvg = null;
            let currentSvgRoute = null;
            let renderer;
            let svgFallback = false;
            let azimuth = Math.PI / 4;
            let polar = 0.92;
            let distance = 0;
            let zoom = 1;
            let dragging = false;
            let dragMode = 'pan';
            let lastPointer = null;
            let planOffset = { x: 0, y: 0 };
            const scene = new THREE.Scene();
            scene.background = new THREE.Color('#e8eef2');
            const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 5000);
            const target = new THREE.Vector3(0, 1.1, 0);
            try {
                renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
            } catch {
                svgFallback = true;
                viewButtons.forEach((button) => {
                    const isTwoDimensional = button.dataset.wayfindingView === '2d';
                    button.setAttribute('aria-pressed', String(isTwoDimensional));
                    button.disabled = !isTwoDimensional;
                });
                viewer.dataset.viewMode = '2d';
                helpLabel.textContent = 'Drag to pan · Scroll to zoom';
            }
            if (renderer) {
                activeFloorRenderer = renderer;
                renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
                renderer.setClearColor(0x000000, 0);
                renderer.outputColorSpace = THREE.SRGBColorSpace;
                renderer.domElement.setAttribute('aria-hidden', 'true');
                viewer.append(renderer.domElement);
                scene.add(new THREE.HemisphereLight(0xffffff, 0x737b85, 2));
                const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
                keyLight.position.set(-35, 55, 40);
                scene.add(keyLight);
            }
            const modelRoot = new THREE.Group();
            scene.add(modelRoot);
            let viewMode = svgFallback ? '2d' : '3d';
            viewer.dataset.viewMode = viewMode;

            function setViewMode(mode) {
                viewMode = mode === '2d' ? '2d' : '3d';
                const isTwoDimensional = viewMode === '2d';
                viewer.dataset.viewMode = viewMode;
                if (renderer) {
                    renderer.domElement.hidden = isTwoDimensional;
                    renderer.domElement.style.display = isTwoDimensional ? 'none' : 'block';
                }
                if (currentSvg) {
                    currentSvg.hidden = !isTwoDimensional;
                    currentSvg.style.display = isTwoDimensional ? 'block' : 'none';
                }
                viewButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.wayfindingView === viewMode)));
                helpLabel.textContent = isTwoDimensional
                    ? 'Drag to pan · Scroll to zoom · Switch to 3D to rotate the model'
                    : 'Drag to pan · Right-drag to rotate · Scroll to zoom';
                resize();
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
                if (!renderer) return;
                const bounds = viewer.getBoundingClientRect();
                camera.aspect = Math.max(bounds.width, 1) / Math.max(bounds.height, 1);
                camera.updateProjectionMatrix();
                renderer.setSize(Math.max(bounds.width, 1), Math.max(bounds.height, 1), false);
                updateCamera();
            }

            function displayRoute(route) {
                if (currentRouteGroup) currentRouteGroup.traverse((object) => {
                    object.geometry?.dispose();
                    object.material?.dispose?.();
                });
                if (currentRouteGroup) modelRoot.remove(currentRouteGroup);
                currentRouteGroup = new THREE.Group();
                modelRoot.add(currentRouteGroup);
                currentSvgRoute?.remove();
                currentSvgRoute = null;
                if (!route || !currentPlan || !currentFloor) return;

                const points = route.points.map((point) => new THREE.Vector3(point.x - sum(currentFloor.colWidths) / 2, 0.12, point.z - sum(currentFloor.rowHeights) / 2));
                if (renderer && points.length > 1) {
                    const routeMaterial = new THREE.MeshBasicMaterial({ color: '#0b8091', transparent: true, opacity: 0.96, depthTest: true });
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
                        currentRouteGroup.add(segment);
                    }

                    points.slice(1, -1).forEach((point) => {
                        const corner = new THREE.Mesh(new THREE.SphereGeometry(routeRadius, 8, 8), routeMaterial);
                        corner.position.copy(point);
                        currentRouteGroup.add(corner);
                    });
                }
                if (renderer && points.length) {
                    const startMarker = new THREE.Mesh(
                        new THREE.SphereGeometry(0.14, 16, 12),
                        new THREE.MeshBasicMaterial({ color: '#27323b', depthTest: false }),
                    );
                    startMarker.position.copy(points[0]);
                    startMarker.position.y = 0.22;
                    currentRouteGroup.add(startMarker);
                    if (points.length > 1) {
                        const reachesRoom = selectedFloor === reservationFloor;
                        const destinationMarker = new THREE.Mesh(
                            new THREE.SphereGeometry(0.18, 16, 12),
                            new THREE.MeshBasicMaterial({ color: reachesRoom ? '#bd3d36' : '#0b8091', depthTest: false }),
                        );
                        destinationMarker.position.copy(points[points.length - 1]);
                        destinationMarker.position.y = 0.24;
                        currentRouteGroup.add(destinationMarker);
                    }
                }
                const reachesRoom = selectedFloor === reservationFloor;
                currentSvgRoute = appendSvgRoute(currentSvg, route.points, currentFloor, false, reachesRoom);
                if (destinationLegend) destinationLegend.textContent = reachesRoom ? 'Room' : itinerary.transferLabel || 'Elevator / stairs';
                if (selectedFloor === reservationFloor) {
                    note.textContent = `Follow the highlighted hallway to ${viewer.dataset.roomCode}. The route stops at the room entrance.`;
                } else if (selectedFloor === '2F') {
                    note.textContent = itinerary.transferLabel
                        ? `Follow the hallways to the ${itinerary.transferLabel.toLocaleLowerCase()}, then continue through the required floors.`
                        : `Follow the highlighted hallway to ${viewer.dataset.roomCode}.`;
                } else {
                    note.textContent = `Continue by ${itinerary.transferLabel?.toLocaleLowerCase() || 'stairs'} from ${selectedFloor} to the next floor.`;
                }
                note.hidden = false;
                setStatus(`${selectedFloor} · ${route.points.length > 1 ? `Hallway route to ${selectedFloor === reservationFloor ? viewer.dataset.roomCode : itinerary.transferLabel}` : `Continue via ${itinerary.transferLabel || 'the marked entrance'}`}`);
            }

            function animate() {
                if (!renderer) return;
                activeFloorAnimationFrame = requestAnimationFrame(animate);
                updateCamera();
                renderer.render(scene, camera);
            }

            function renderFloorPlan(label) {
                currentPlan = plans.get(label);
                if (!currentPlan) return;
                currentFloor = currentPlan.floor;

                modelRoot.traverse((object) => {
                    object.geometry?.dispose();
                    if (Array.isArray(object.material)) {
                        object.material.forEach((material) => {
                            material.map?.dispose();
                            material.dispose();
                        });
                    } else {
                        object.material?.map?.dispose();
                        object.material?.dispose?.();
                    }
                });
                modelRoot.clear();
                const totalWidth = sum(currentFloor.colWidths);
                const totalDepth = sum(currentFloor.rowHeights);
                currentFloorGroup = createNpcFloor(THREE, currentFloor, label);
                currentFloorGroup.position.set(-totalWidth / 2, 0, -totalDepth / 2);
                modelRoot.add(currentFloorGroup);

                if (label === reservationFloor) {
                    const selectableRoom = currentFloorGroup.userData.selectableRooms.find((room) => (
                        (roomCode && normalized(room.roomCode).includes(roomCode))
                        || (roomName && normalized(room.name).includes(roomName))
                    ));
                    selectableRoom?.regions.forEach((region) => {
                        const roof = new THREE.Mesh(
                            new THREE.PlaneGeometry(region.x1 - region.x0, region.z1 - region.z0),
                            new THREE.MeshBasicMaterial({ color: '#bd3d36', transparent: true, opacity: 0.52, side: THREE.DoubleSide, depthWrite: false }),
                        );
                        roof.rotation.x = -Math.PI / 2;
                        roof.position.set((region.x0 + region.x1) / 2, 3.08, (region.z0 + region.z1) / 2);
                        roof.renderOrder = 1000;
                        currentFloorGroup.userData.roomStatusOverlay.add(roof);
                    });
                }

                currentSvg?.remove();
                currentSvg = createNpcFloor2D(currentFloor, label);
                currentSvg.hidden = viewMode !== '2d';
                currentSvg.style.display = viewMode === '2d' ? 'block' : 'none';
                viewer.append(currentSvg);
                planOffset = { x: 0, y: 0 };
                zoom = 1;
                azimuth = Math.PI / 4;
                polar = 0.92;
                distance = Math.hypot(totalWidth, totalDepth) * 1.6;
                target.set(0, 1.1, 0);
                camera.position.set(0, 0, 0);
                renderer?.domElement.style.setProperty('display', viewMode === '2d' ? 'none' : 'block');
                if (renderer) renderer.domElement.hidden = viewMode === '2d';
                updateCamera();
                resize();
                const route = routesByFloor.get(label);
                if (route) {
                    displayRoute(route);
                } else {
                    currentRouteGroup = null;
                    currentSvgRoute?.remove();
                    currentSvgRoute = null;
                    renderFloorNotice(label);
                    setStatus(`${label} floor plan · No route on this floor`);
                }
            }

            function selectFloor(label) {
                if (!plans.has(label)) return;
                selectedFloor = label;
                floorButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.wayfindingFloor === label)));
                renderFloorPlan(label);
            }
            onFloorSelect = selectFloor;

            function updateRouteSelection() {
                itinerary = createItinerary(entranceSelect.value);
                if (!itinerary) {
                    routesByFloor = new Map();
                    renderFloorPlan(selectedFloor);
                    renderItinerary([{ text: 'No hallway route from this 2F entrance reaches the reserved room.' }]);
                    setStatus('A hallway route from 2F could not be found.', true);
                    return;
                }
                routesByFloor = itinerary.routes;
                renderItinerary(itinerary.steps);
                renderFloorPlan(selectedFloor);
            }

            viewButtons.forEach((button) => button.addEventListener('click', () => setViewMode(button.dataset.wayfindingView)));
            floorButtons.forEach((button) => button.addEventListener('click', () => selectFloor(button.dataset.wayfindingFloor)));
            entranceSelect.addEventListener('change', updateRouteSelection);

            viewer.addEventListener('pointerdown', (event) => {
                if (event.target.closest?.('canvas[hidden]')) return;
                dragging = true;
                dragMode = event.button === 2 && !event.shiftKey && !event.ctrlKey ? 'rotate' : 'pan';
                lastPointer = { x: event.clientX, y: event.clientY };
                viewer.setPointerCapture(event.pointerId);
            });
            viewer.addEventListener('pointermove', (event) => {
                if (!dragging || !lastPointer) return;
                const deltaX = event.clientX - lastPointer.x;
                const deltaY = event.clientY - lastPointer.y;
                if (viewMode === '2d') {
                    planOffset.x += deltaX;
                    planOffset.y += deltaY;
                    if (currentSvg) currentSvg.style.transform = `translate(${planOffset.x}px, ${planOffset.y}px) scale(${zoom})`;
                } else if (dragMode === 'rotate') {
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
                if (currentSvg) currentSvg.style.transform = `translate(${planOffset.x}px, ${planOffset.y}px) scale(${zoom})`;
            }, { passive: false });
            activeFloorResizeObserver = new ResizeObserver(resize);
            activeFloorResizeObserver.observe(viewer);
            resize();
            renderItinerary(itinerary.steps);
            selectFloor('2F');
            if (renderer) animate();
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
