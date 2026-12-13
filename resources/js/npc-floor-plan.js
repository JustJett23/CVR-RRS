const WALL_HEIGHT = 3;
const WALL_THICKNESS = 0.12;
const DOOR_HEIGHT = 2.1;
const WINDOW_SILL_HEIGHT = 0.9;
const WINDOW_HEIGHT = 1.2;
const STAIR_TOTAL_RISE = 2.7;
const STAIR_TREAD_DEPTH = 0.3;
const FLOOR_STACK_GAP = 0.2;

export const NPC_FLOOR_TO_FLOOR_HEIGHT = WALL_HEIGHT + FLOOR_STACK_GAP;

const FLOOR_COLORS = {
    room: '#b9d6f1',
    restroom: '#bee1cb',
    office: '#f2d3a0',
    hallway: '#a9ded9',
    stairs: '#d1c5f0',
    elevator: '#e7bfce',
    blank: '#f8f9fa',
};

function sum(values) {
    return values.reduce((total, value) => total + Number(value || 0), 0);
}

function sumBefore(values, index) {
    return sum(values.slice(0, index));
}

function list(value) {
    return Array.isArray(value) ? value : [];
}

function restroomVariant(name) {
    const title = String(name || '');
    const isFemale = /\b(f|female|women|woman|girls?)\b/i.test(title);
    const isMale = /\b(m|male|men|man|boys?)\b/i.test(title);

    return isFemale && !isMale ? 'female' : isMale && !isFemale ? 'male' : null;
}

function makeRegions(floor) {
    const regions = [];

    floor.blocks.forEach((block) => {
        const blockX = sumBefore(floor.colWidths, block.col);
        const blockZ = sumBefore(floor.rowHeights, block.row);
        const blockWidth = sum(floor.colWidths.slice(block.col, block.col + Number(block.spanCols || 1)));
        const blockDepth = sum(floor.rowHeights.slice(block.row, block.row + Number(block.spanRows || 1)));
        const parts = list(block.parts).length ? block.parts : [block];

        parts.forEach((part) => {
            const isPart = part !== block;
            const x0 = blockX + (isPart ? Number(part.x || 0) * blockWidth : 0);
            const z0 = blockZ + (isPart ? Number(part.y || 0) * blockDepth : 0);
            const width = blockWidth * (isPart ? Number(part.width || 0) : 1);
            const depth = blockDepth * (isPart ? Number(part.height || 0) : 1);

            if (width <= 0 || depth <= 0) {
                return;
            }

            regions.push({
                block: part,
                x0,
                z0,
                x1: x0 + width,
                z1: z0 + depth,
            });
        });
    });

    return regions;
}

function isStairRegion(region) {
    const block = region.block;

    return block.type === 'stairs'
        || block.type === 'stair'
        || /\bstair(?:s|case)?\b/i.test(String(block.name || ''));
}

function createMaterials(THREE, floorOpacity = 1) {
    const floorMaterial = (color) => new THREE.MeshStandardMaterial({
        color,
        roughness: 0.92,
        side: THREE.DoubleSide,
        transparent: floorOpacity < 1,
        opacity: floorOpacity,
        depthWrite: floorOpacity >= 1,
    });
    const floor = Object.fromEntries(Object.entries(FLOOR_COLORS).map(([type, color]) => [
        type,
        floorMaterial(color),
    ]));

    floor.restroomFemale = floorMaterial('#f2bed1');
    floor.restroomMale = floorMaterial('#b8d6f2');

    return {
        floor,
        wall: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, side: THREE.DoubleSide }),
        stair: new THREE.MeshStandardMaterial({ color: '#817894', roughness: 0.88 }),
        door: new THREE.MeshStandardMaterial({ color: '#936b50', roughness: 0.8, side: THREE.DoubleSide }),
        window: new THREE.MeshStandardMaterial({
            color: '#55aeca',
            transparent: true,
            opacity: 0.48,
            depthWrite: false,
            side: THREE.DoubleSide,
        }),
        frame: new THREE.MeshStandardMaterial({ color: '#f2f5f7', roughness: 0.55, side: THREE.DoubleSide }),
    };
}

function createFloorTile(THREE, group, materials, region) {
    if (region.block.type === 'blank' || isStairRegion(region)) {
        return;
    }

    const variant = region.block.type === 'restroom' ? restroomVariant(region.block.name) : null;
    const materialKey = variant ? 'restroom' + variant[0].toUpperCase() + variant.slice(1) : region.block.type;
    const tile = new THREE.Mesh(
        new THREE.PlaneGeometry(region.x1 - region.x0, region.z1 - region.z0),
        materials.floor[materialKey] || materials.floor.room,
    );
    tile.rotation.x = -Math.PI / 2;
    tile.position.set((region.x0 + region.x1) / 2, -0.035, (region.z0 + region.z1) / 2);
    tile.name = region.block.name || region.block.type || 'Floor area';
    tile.userData.roomName = region.block.name || '';
    group.add(tile);
}

function stairPoint(region, side, edgePosition) {
    if (side === 'north') {
        return { x: region.x0 + (region.x1 - region.x0) * edgePosition, z: region.z0 };
    }
    if (side === 'east') {
        return { x: region.x1, z: region.z0 + (region.z1 - region.z0) * edgePosition };
    }
    if (side === 'west') {
        return { x: region.x0, z: region.z0 + (region.z1 - region.z0) * edgePosition };
    }

    return { x: region.x0 + (region.x1 - region.x0) * edgePosition, z: region.z1 };
}

function createStaircase(THREE, group, materials, region) {
    const block = region.block;
    const startSide = block.stairStartSide || 'south';
    const endSide = block.stairEndSide || 'north';
    const sameSide = startSide === endSide;
    const start = stairPoint(region, startSide, sameSide ? 0.32 : 0.5);
    const end = stairPoint(region, endSide, sameSide ? 0.68 : 0.5);
    const deltaX = end.x - start.x;
    const deltaZ = end.z - start.z;
    const runLength = Math.hypot(deltaX, deltaZ);

    if (runLength < 0.1) {
        return;
    }

    const stepCount = Math.max(4, Math.min(20, Math.floor(runLength / STAIR_TREAD_DEPTH)));
    const stepRun = runLength / stepCount;
    const stairWidth = Math.min(region.x1 - region.x0, region.z1 - region.z0) * 0.62;
    const rotation = Math.atan2(deltaX, deltaZ);
    const isDescending = block.stairDirection === 'down';

    for (let index = 0; index < stepCount; index += 1) {
        const progress = (index + 0.5) / stepCount;
        const topHeight = STAIR_TOTAL_RISE * (isDescending ? 1 - index / stepCount : (index + 1) / stepCount);
        const step = new THREE.Mesh(
            new THREE.BoxGeometry(stairWidth, topHeight, stepRun + 0.015),
            materials.stair,
        );
        step.position.set(
            start.x + deltaX * progress,
            topHeight / 2,
            start.z + deltaZ * progress,
        );
        step.rotation.y = rotation;
        group.add(step);
    }
}

function edgeOpenings(block, side, start, end) {
    const openings = [];

    [
        { collection: list(block.doors), kind: 'door' },
        { collection: list(block.windows), kind: 'window' },
    ].forEach(({ collection, kind }) => {
        collection.forEach((opening) => {
            if (opening.side !== side) {
                return;
            }

            const length = end - start;
            const rawPosition = Number(opening.position);
            const position = Number.isFinite(rawPosition) ? Math.max(0, Math.min(1, rawPosition)) : 0.5;
            const rawWidth = Number(opening.width);
            const width = Math.min(length, Math.max(0.2, Number.isFinite(rawWidth) ? rawWidth : 0.9));
            openings.push({ kind, center: start + length * position, width });
        });
    });

    return openings;
}

function mergeBaseName(name) {
    return String(name || '').trim().replace(/\s*·\s*(left|right|top|bottom)\s+half\s*$/i, '').trim();
}

function sameMergeIdentity(first, second) {
    if (!first || !second || first.type !== second.type || first.type === 'blank') {
        return false;
    }

    return mergeBaseName(first.name).toLocaleLowerCase() === mergeBaseName(second.name).toLocaleLowerCase();
}

function sharedRegionEdge(first, second) {
    const epsilon = 1e-8;
    let start;
    let end;

    if (Math.abs(first.x1 - second.x0) < epsilon || Math.abs(second.x1 - first.x0) < epsilon) {
        start = Math.max(first.z0, second.z0);
        end = Math.min(first.z1, second.z1);
        if (end > start) {
            return {
                orientation: 'vertical',
                coordinate: Math.abs(first.x1 - second.x0) < epsilon ? first.x1 : second.x1,
                start,
                end,
            };
        }
    }

    if (Math.abs(first.z1 - second.z0) < epsilon || Math.abs(second.z1 - first.z0) < epsilon) {
        start = Math.max(first.x0, second.x0);
        end = Math.min(first.x1, second.x1);
        if (end > start) {
            return {
                orientation: 'horizontal',
                coordinate: Math.abs(first.z1 - second.z0) < epsilon ? first.z1 : second.z1,
                start,
                end,
            };
        }
    }

    return null;
}

function edgeKey(orientation, coordinate) {
    return orientation + ':' + coordinate.toFixed(4);
}

function addSegment(map, key, start, end) {
    if (end - start < 0.001) {
        return;
    }
    if (!map.has(key)) {
        map.set(key, []);
    }
    map.get(key).push({ start, end });
}

function collectWallSideSegments(regions, property) {
    const segmentsByEdge = new Map();
    const sideEdges = {
        north: (region) => ({ orientation: 'horizontal', coordinate: region.z0, start: region.x0, end: region.x1 }),
        east: (region) => ({ orientation: 'vertical', coordinate: region.x1, start: region.z0, end: region.z1 }),
        south: (region) => ({ orientation: 'horizontal', coordinate: region.z1, start: region.x0, end: region.x1 }),
        west: (region) => ({ orientation: 'vertical', coordinate: region.x0, start: region.z0, end: region.z1 }),
    };

    regions.forEach((region) => {
        list(region.block[property]).forEach((side) => {
            const edgeFactory = sideEdges[side];
            if (!edgeFactory) {
                return;
            }
            const edge = edgeFactory(region);
            addSegment(segmentsByEdge, edgeKey(edge.orientation, edge.coordinate), edge.start, edge.end);
        });
    });

    return segmentsByEdge;
}

function collectMergedSeams(regions) {
    const seams = new Map();

    for (let firstIndex = 0; firstIndex < regions.length; firstIndex += 1) {
        const first = regions[firstIndex];
        const groupId = first.block.mergeGroupId;
        if (!groupId) {
            continue;
        }

        for (let secondIndex = firstIndex + 1; secondIndex < regions.length; secondIndex += 1) {
            const second = regions[secondIndex];
            if (second.block.mergeGroupId !== groupId || !sameMergeIdentity(first.block, second.block)) {
                continue;
            }
            const edge = sharedRegionEdge(first, second);
            if (edge) {
                addSegment(seams, edgeKey(edge.orientation, edge.coordinate), edge.start, edge.end);
            }
        }
    }

    return seams;
}

function subtractSegments(start, end, hiddenSegments) {
    let visibleSegments = [{ start, end }];

    hiddenSegments.forEach((hidden) => {
        const nextSegments = [];
        visibleSegments.forEach((segment) => {
            const overlapStart = Math.max(segment.start, hidden.start);
            const overlapEnd = Math.min(segment.end, hidden.end);
            if (overlapEnd - overlapStart < 0.001) {
                nextSegments.push(segment);
                return;
            }
            if (overlapStart - segment.start >= 0.001) {
                nextSegments.push({ start: segment.start, end: overlapStart });
            }
            if (segment.end - overlapEnd >= 0.001) {
                nextSegments.push({ start: overlapEnd, end: segment.end });
            }
        });
        visibleSegments = nextSegments;
    });

    return visibleSegments;
}

function excludeAddedWalls(hiddenSegments, addedSegments) {
    return hiddenSegments.flatMap((hidden) => subtractSegments(hidden.start, hidden.end, addedSegments));
}

function collectWalls(regions) {
    const groups = new Map();
    const mergedSeams = collectMergedSeams(regions);
    const removedWalls = collectWallSideSegments(regions, 'openWalls');
    const addedWalls = collectWallSideSegments(regions, 'addedWalls');
    const stairOpenings = new Map();
    const sideEdges = {
        north: (region) => ({ orientation: 'horizontal', coordinate: region.z0, start: region.x0, end: region.x1 }),
        east: (region) => ({ orientation: 'vertical', coordinate: region.x1, start: region.z0, end: region.z1 }),
        south: (region) => ({ orientation: 'horizontal', coordinate: region.z1, start: region.x0, end: region.x1 }),
        west: (region) => ({ orientation: 'vertical', coordinate: region.x0, start: region.z0, end: region.z1 }),
    };

    regions.forEach((region) => {
        if (!isStairRegion(region)) {
            return;
        }
        addSegment(stairOpenings, edgeKey('horizontal', region.z0), region.x0, region.x1);
        addSegment(stairOpenings, edgeKey('horizontal', region.z1), region.x0, region.x1);
        addSegment(stairOpenings, edgeKey('vertical', region.x0), region.z0, region.z1);
        addSegment(stairOpenings, edgeKey('vertical', region.x1), region.z0, region.z1);
    });

    function addEdge(region, side) {
        const edge = sideEdges[side](region);
        const key = edgeKey(edge.orientation, edge.coordinate);
        const hidden = [
            ...(mergedSeams.get(key) || []),
            ...(stairOpenings.get(key) || []),
            ...(removedWalls.get(key) || []),
        ];
        const visibleSegments = subtractSegments(
            edge.start,
            edge.end,
            excludeAddedWalls(hidden, addedWalls.get(key) || []),
        );

        visibleSegments.forEach((segment) => {
            if (!groups.has(key)) {
                groups.set(key, { orientation: edge.orientation, coordinate: edge.coordinate, segments: [] });
            }
            const openings = edgeOpenings(region.block, side, edge.start, edge.end)
                .filter((opening) => opening.center >= segment.start - 0.0001 && opening.center <= segment.end + 0.0001);
            groups.get(key).segments.push({ ...segment, openings });
        });
    }

    regions.forEach((region) => {
        if (region.block.type === 'blank') {
            return;
        }

        const addedWallsForBlock = new Set(list(region.block.addedWalls));
        ['north', 'south', 'west', 'east'].forEach((side) => {
            if (!isStairRegion(region) || addedWallsForBlock.has(side)) {
                addEdge(region, side);
            }
        });
    });

    const walls = [];
    groups.forEach((group) => {
        group.segments.sort((first, second) => first.start - second.start);
        const merged = [];
        group.segments.forEach((segment) => {
            const last = merged[merged.length - 1];
            if (last && segment.start <= last.end + 0.0001) {
                last.end = Math.max(last.end, segment.end);
                last.openings.push(...segment.openings);
            } else {
                merged.push({ start: segment.start, end: segment.end, openings: segment.openings.slice() });
            }
        });

        merged.forEach((segment) => {
            const seenOpenings = new Set();
            segment.openings = segment.openings.filter((opening) => {
                const key = [opening.kind, opening.center.toFixed(3), opening.width.toFixed(3)].join(':');
                if (seenOpenings.has(key)) {
                    return false;
                }
                seenOpenings.add(key);
                return true;
            });
            walls.push({
                orientation: group.orientation,
                coordinate: group.coordinate,
                start: segment.start,
                end: segment.end,
                openings: segment.openings,
            });
        });
    });

    return walls;
}

function addWallSection(THREE, group, materials, wall, start, end, bottom, top) {
    if (end - start < 0.001 || top - bottom < 0.001) {
        return;
    }

    const length = end - start;
    const height = top - bottom;
    const geometry = wall.orientation === 'horizontal'
        ? new THREE.BoxGeometry(length, height, WALL_THICKNESS)
        : new THREE.BoxGeometry(WALL_THICKNESS, height, length);
    const mesh = new THREE.Mesh(geometry, materials.wall);
    const alongCenter = wall.start + (start + end) / 2;
    if (wall.orientation === 'horizontal') {
        mesh.position.set(alongCenter, (bottom + top) / 2, wall.coordinate);
    } else {
        mesh.position.set(wall.coordinate, (bottom + top) / 2, alongCenter);
    }
    group.add(mesh);
}

function addDoor(THREE, group, materials, wall, opening) {
    const width = Math.max(0.12, opening.end - opening.start);
    const panelWidth = Math.max(0.08, width - 0.08);
    const panelHeight = DOOR_HEIGHT - 0.03;
    const panel = new THREE.Mesh(
        wall.orientation === 'horizontal'
            ? new THREE.BoxGeometry(panelWidth, panelHeight, 0.045)
            : new THREE.BoxGeometry(0.045, panelHeight, panelWidth),
        materials.door,
    );
    const alongCenter = wall.start + (opening.start + opening.end) / 2;
    if (wall.orientation === 'horizontal') {
        panel.position.set(alongCenter, panelHeight / 2, wall.coordinate);
    } else {
        panel.position.set(wall.coordinate, panelHeight / 2, alongCenter);
    }
    group.add(panel);

    const frameWidth = 0.045;
    const jambs = [
        { along: opening.start + frameWidth / 2, bottom: 0, top: DOOR_HEIGHT },
        { along: opening.end - frameWidth / 2, bottom: 0, top: DOOR_HEIGHT },
    ];
    jambs.forEach((jamb) => {
        const frame = new THREE.Mesh(
            wall.orientation === 'horizontal'
                ? new THREE.BoxGeometry(frameWidth, DOOR_HEIGHT, 0.07)
                : new THREE.BoxGeometry(0.07, DOOR_HEIGHT, frameWidth),
            materials.frame,
        );
        if (wall.orientation === 'horizontal') {
            frame.position.set(wall.start + jamb.along, DOOR_HEIGHT / 2, wall.coordinate);
        } else {
            frame.position.set(wall.coordinate, DOOR_HEIGHT / 2, wall.start + jamb.along);
        }
        group.add(frame);
    });
}

function addWindow(THREE, group, materials, wall, opening) {
    const width = Math.max(0.12, opening.end - opening.start);
    const height = WINDOW_HEIGHT;
    const glass = new THREE.Mesh(
        wall.orientation === 'horizontal'
            ? new THREE.BoxGeometry(width, height, 0.035)
            : new THREE.BoxGeometry(0.035, height, width),
        materials.window,
    );
    const alongCenter = wall.start + (opening.start + opening.end) / 2;
    if (wall.orientation === 'horizontal') {
        glass.position.set(alongCenter, WINDOW_SILL_HEIGHT + height / 2, wall.coordinate);
    } else {
        glass.position.set(wall.coordinate, WINDOW_SILL_HEIGHT + height / 2, alongCenter);
    }
    group.add(glass);
}

function createWall(THREE, group, materials, wall) {
    const length = wall.end - wall.start;
    const openings = wall.openings.map((opening) => {
        const width = Math.min(length, opening.width);
        const center = opening.center - wall.start;
        return {
            kind: opening.kind,
            start: Math.max(0, Math.min(length, center - width / 2)),
            end: Math.max(0, Math.min(length, center + width / 2)),
        };
    }).filter((opening) => opening.end - opening.start > 0.05);

    const breakpoints = [0, length];
    openings.forEach((opening) => breakpoints.push(opening.start, opening.end));
    breakpoints.sort((first, second) => first - second);
    const uniqueBreakpoints = breakpoints.filter((value, index) => (
        index === 0 || Math.abs(value - breakpoints[index - 1]) > 0.0001
    ));

    for (let index = 0; index < uniqueBreakpoints.length - 1; index += 1) {
        const start = uniqueBreakpoints[index];
        const end = uniqueBreakpoints[index + 1];
        const midpoint = (start + end) / 2;
        const opening = openings.find((candidate) => midpoint >= candidate.start && midpoint <= candidate.end);
        if (!opening) {
            addWallSection(THREE, group, materials, wall, start, end, 0, WALL_HEIGHT);
        } else if (opening.kind === 'door') {
            addWallSection(THREE, group, materials, wall, start, end, DOOR_HEIGHT, WALL_HEIGHT);
        } else {
            addWallSection(THREE, group, materials, wall, start, end, 0, WINDOW_SILL_HEIGHT);
            addWallSection(THREE, group, materials, wall, start, end, WINDOW_SILL_HEIGHT + WINDOW_HEIGHT, WALL_HEIGHT);
        }
    }

    openings.forEach((opening) => {
        if (opening.kind === 'door') {
            addDoor(THREE, group, materials, wall, opening);
        } else {
            addWindow(THREE, group, materials, wall, opening);
        }
    });
}

export function createNpcFloor(THREE, floor, floorLabel, floorOpacity = 1) {
    if (!floor || !Array.isArray(floor.blocks) || !Array.isArray(floor.colWidths) || !Array.isArray(floor.rowHeights)) {
        throw new Error('The ' + floorLabel + ' floor plan data is incomplete.');
    }

    const group = new THREE.Group();
    group.name = 'NPC ' + floorLabel + ' floor plan';
    const materials = createMaterials(THREE, floorOpacity);
    const regions = makeRegions(floor);

    regions.forEach((region) => {
        if (isStairRegion(region)) {
            createStaircase(THREE, group, materials, region);
        } else {
            createFloorTile(THREE, group, materials, region);
        }
    });
    collectWalls(regions).forEach((wall) => createWall(THREE, group, materials, wall));

    group.userData.floorLabel = floorLabel;
    group.userData.roomRegionCount = regions.filter((region) => region.block.type !== 'blank').length;

    return group;
}
