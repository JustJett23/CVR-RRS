const WALL_HEIGHT = 3;
const WALL_THICKNESS = 0.12;
const DOOR_HEIGHT = 2.1;
const WINDOW_SILL_HEIGHT = 0.9;
const WINDOW_HEIGHT = 1.2;
const STAIR_TOTAL_RISE = 2.7;
const STAIR_TREAD_DEPTH = 0.3;

const FLOOR_COLORS = {
    room: '#e4eefb',
    restroom: '#e8f4ec',
    office: '#fff0d8',
    hallway: '#e6f5f4',
    court: '#dcebd9',
    'basketball-court': '#f4dfb7',
    'volleyball-badminton-court': '#83bd82',
    stairs: '#eee8fb',
    elevator: '#f2e8ed',
    blank: '#f8f9fa',
};

const FLOOR_TYPE_LABELS = {
    room: 'Room / classroom / lab',
    restroom: 'Comfort room / restroom',
    office: 'Office',
    hallway: 'Hallway',
    court: 'Court',
    'basketball-court': 'Basketball Court',
    'volleyball-badminton-court': 'Volleyball/Badminton Court',
    stairs: 'Stairs',
    elevator: 'Elevator / lift',
    blank: 'Blank block / open space',
};

const ROOM_BLOCK_TYPES = new Set(['room', 'office', 'restroom']);
const SELECTABLE_ROOM_TYPES = new Set([
    ...ROOM_BLOCK_TYPES,
    'court',
    'basketball-court',
    'volleyball-badminton-court',
]);

export const ROOM_STATUS_PRESENTATION = Object.freeze({
    available: { label: 'Available', icon: '✓', color: '#23845d' },
    occupied: { label: 'Occupied', icon: '●', color: '#bd3d36' },
    reserved: { label: 'Reserved', icon: '◷', color: '#a76a08' },
    maintenance: { label: 'In maintenance', icon: '⚒', color: '#b4532a' },
    unavailable: { label: 'Unavailable', icon: '×', color: '#66727b' },
    restricted: { label: 'Restricted', icon: '🔒', color: '#7251a2' },
});

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

function sum(values) {
    return values.reduce((total, value) => total + Number(value || 0), 0);
}

function sumBefore(values, index) {
    return sum(values.slice(0, index));
}

function list(value) {
    return Array.isArray(value) ? value : [];
}

function normalizeFloorBlock(block) {
    const name = String(block.name || '');
    let type = block.type;

    if (/\bbasketball\s+court\b/i.test(name)) {
        type = 'basketball-court';
    } else if (/\b(?:volleyball|badminton)\b.*\bcourt\b/i.test(name)) {
        type = 'volleyball-badminton-court';
    }

    return type === block.type ? block : { ...block, type };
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
            const floorBlock = normalizeFloorBlock(part);
            const x0 = blockX + (isPart ? Number(part.x || 0) * blockWidth : 0);
            const z0 = blockZ + (isPart ? Number(part.y || 0) * blockDepth : 0);
            const width = blockWidth * (isPart ? Number(part.width || 0) : 1);
            const depth = blockDepth * (isPart ? Number(part.height || 0) : 1);

            if (width <= 0 || depth <= 0) {
                return;
            }

            regions.push({
                block: floorBlock,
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

function createMaterials(THREE) {
    const floorMaterial = (color) => new THREE.MeshStandardMaterial({
        color,
        roughness: 0.92,
        side: THREE.DoubleSide,
    });
    const floor = Object.fromEntries(Object.entries(FLOOR_COLORS).map(([type, color]) => [
        type,
        floorMaterial(color),
    ]));

    floor.restroomFemale = floorMaterial('#f2bed1');
    floor.restroomMale = floorMaterial('#b8d6f2');

    return {
        floor,
        wall: new THREE.MeshStandardMaterial({
            color: '#ffffff',
            roughness: 0.9,
            side: THREE.DoubleSide,
        }),
        stair: new THREE.MeshStandardMaterial({
            color: '#817894',
            roughness: 0.88,
        }),
        door: new THREE.MeshStandardMaterial({
            color: '#936b50',
            roughness: 0.8,
            side: THREE.DoubleSide,
        }),
        window: new THREE.MeshStandardMaterial({
            color: '#55aeca',
            transparent: true,
            opacity: 0.48,
            depthWrite: false,
            side: THREE.DoubleSide,
        }),
        basketballLine: new THREE.LineBasicMaterial({ color: '#8a5632' }),
        volleyballLine: new THREE.LineBasicMaterial({ color: '#ffffff' }),
        basketballSupport: new THREE.MeshStandardMaterial({
            color: '#515960',
            roughness: 0.82,
        }),
        basketballBackboard: new THREE.MeshStandardMaterial({
            color: '#ffffff',
            roughness: 0.7,
        }),
        basketballRim: new THREE.MeshStandardMaterial({
            color: '#d45b26',
            roughness: 0.72,
        }),
        anchor: new THREE.MeshStandardMaterial({
            color: '#59636c',
            roughness: 0.72,
            metalness: 0.18,
        }),
    };
}

function createFloorTile(THREE, group, materials, region) {
    if (isStairRegion(region)) {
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

function createFloorAnchorPoints(THREE, group, floor, materials) {
    const width = sum(floor.colWidths);
    const depth = sum(floor.rowHeights);
    const supportHeight = 1.5;
    const floorBottom = -0.035;
    const anchorPoints = [
        { x: width / 2, z: -0.2 },
        { x: width + 0.2, z: depth / 2 },
        { x: width / 2, z: depth + 0.2 },
        { x: -0.2, z: depth / 2 },
    ];
    const supports = new THREE.Group();
    supports.name = 'Four side anchor supports';

    anchorPoints.forEach(({ x, z }) => {
        const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.16, supportHeight, 8),
            materials.anchor,
        );
        post.position.set(x, floorBottom - supportHeight / 2, z);
        supports.add(post);

        const foot = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.24, 0.1, 8),
            materials.anchor,
        );
        foot.position.set(x, floorBottom - supportHeight - 0.05, z);
        supports.add(foot);
    });

    supports.userData.anchorPointCount = anchorPoints.length;
    group.add(supports);
}

function blockDisplayName(block) {
    return String(block.name || FLOOR_TYPE_LABELS[block.type] || 'Floor area').trim();
}

function wrapBlockName(name, maximumCharacters, maximumLines) {
    const lines = [];
    let line = '';

    String(name).split(/\s+/).forEach((word) => {
        const next = line ? line + ' ' + word : word;
        if (next.length > maximumCharacters && line) {
            lines.push(line);
            line = word;
        } else {
            line = next;
        }
    });
    if (line) {
        lines.push(line);
    }

    return lines.slice(0, maximumLines);
}

function createFloorLabel(THREE, group, region) {
    if (region.block.type === 'blank' && !region.block.name) {
        return;
    }

    const width = region.x1 - region.x0;
    const depth = region.z1 - region.z0;
    const labelHeight = Math.min(depth * 0.88, Math.max(0.24, Math.min(1.1, Math.min(width, depth) * 0.22)));
    const labelWidth = Math.min(width * 0.92, Math.max(0.2, labelHeight * 5.5));
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    if (!context) {
        return;
    }

    const lines = wrapBlockName(blockDisplayName(region.block), 20, 3);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#20252b';
    context.font = '700 92px Arial, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const lineHeight = 96;
    const firstLineY = canvas.height / 2 - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, index) => context.fillText(line, canvas.width / 2, firstLineY + index * lineHeight, canvas.width - 28));

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Mesh(
        new THREE.PlaneGeometry(labelWidth, labelHeight),
        new THREE.MeshBasicMaterial({
            map: texture,
            transparent: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            side: THREE.DoubleSide,
            toneMapped: false,
        }),
    );
    label.rotation.x = -Math.PI / 2;
    label.position.set(region.centerX ?? (region.x0 + region.x1) / 2, 0.025, region.centerZ ?? (region.z0 + region.z1) / 2);
    label.renderOrder = 2;
    label.userData.floorLabel = group.userData.floorLabel;
    label.userData.roomName = blockDisplayName(region.block);
    group.add(label);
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

function addCourtLine(THREE, group, materials, x1, z1, x2, z2, material) {
    const geometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x1, 0.012, z1),
        new THREE.Vector3(x2, 0.012, z2),
    ]);
    const line = new THREE.Line(geometry, material);
    line.userData.floorLabel = group.userData.floorLabel;
    group.add(line);
}

function addCourtRectangle(THREE, group, materials, x0, x1, z0, z1, material) {
    addCourtLine(THREE, group, materials, x0, z0, x1, z0, material);
    addCourtLine(THREE, group, materials, x1, z0, x1, z1, material);
    addCourtLine(THREE, group, materials, x1, z1, x0, z1, material);
    addCourtLine(THREE, group, materials, x0, z1, x0, z0, material);
}

function addCourtCircle(THREE, group, materials, centerX, centerZ, radius, material, lineWidth) {
    const circle = new THREE.Mesh(new THREE.TorusGeometry(radius, lineWidth, 5, 32), material);
    circle.rotation.x = Math.PI / 2;
    circle.position.set(centerX, 0.018, centerZ);
    group.add(circle);
}

function addBasketballArc(THREE, group, materials, region, alongX, startAtMinimum, left, right, near, far, centerX, centerZ) {
    const length = alongX ? region.x1 - region.x0 : region.z1 - region.z0;
    const crossLength = alongX ? region.z1 - region.z0 : region.x1 - region.x0;
    const hoopOffset = Math.min(crossLength * 0.12, length * 0.07);
    const radius = Math.min(crossLength * 0.42, crossLength / 2 - Math.min(length, crossLength) * 0.07);
    const inward = startAtMinimum ? 1 : -1;
    const hoopX = alongX ? (startAtMinimum ? region.x0 + hoopOffset : region.x1 - hoopOffset) : centerX;
    const hoopZ = alongX ? centerZ : (startAtMinimum ? region.z0 + hoopOffset : region.z1 - hoopOffset);
    const points = [];

    for (let index = 0; index <= 24; index += 1) {
        const angle = Math.PI * index / 24;
        if (alongX) {
            points.push({ x: hoopX + inward * radius * Math.sin(angle), z: centerZ - radius * Math.cos(angle) });
        } else {
            points.push({ x: centerX - radius * Math.cos(angle), z: hoopZ + inward * radius * Math.sin(angle) });
        }
    }

    for (let index = 0; index < points.length - 1; index += 1) {
        addCourtLine(THREE, group, materials, points[index].x, points[index].z, points[index + 1].x, points[index + 1].z, materials.basketballLine);
    }

    if (alongX) {
        const boundaryX = startAtMinimum ? left : right;
        addCourtLine(THREE, group, materials, startAtMinimum ? boundaryX : hoopX, centerZ - radius, startAtMinimum ? hoopX : boundaryX, centerZ - radius, materials.basketballLine);
        addCourtLine(THREE, group, materials, startAtMinimum ? boundaryX : hoopX, centerZ + radius, startAtMinimum ? hoopX : boundaryX, centerZ + radius, materials.basketballLine);
    } else {
        const boundaryZ = startAtMinimum ? near : far;
        addCourtLine(THREE, group, materials, centerX - radius, startAtMinimum ? boundaryZ : hoopZ, centerX - radius, startAtMinimum ? hoopZ : boundaryZ, materials.basketballLine);
        addCourtLine(THREE, group, materials, centerX + radius, startAtMinimum ? boundaryZ : hoopZ, centerX + radius, startAtMinimum ? hoopZ : boundaryZ, materials.basketballLine);
    }
}

function createBasketballHoop(THREE, group, materials, region, alongX, startAtMinimum) {
    const length = alongX ? region.x1 - region.x0 : region.z1 - region.z0;
    const crossLength = alongX ? region.z1 - region.z0 : region.x1 - region.x0;
    const minimum = alongX ? region.x0 : region.z0;
    const poleOffset = Math.min(0.25, length * 0.025);
    const boardOffset = Math.min(crossLength * 0.06, length * 0.035);
    const rimOffset = Math.min(crossLength * 0.12, length * 0.07);
    const poleCoordinate = startAtMinimum ? minimum + poleOffset : minimum + length - poleOffset;
    const boardCoordinate = startAtMinimum ? minimum + boardOffset : minimum + length - boardOffset;
    const rimCoordinate = startAtMinimum ? minimum + rimOffset : minimum + length - rimOffset;
    const crossCenter = alongX ? (region.z0 + region.z1) / 2 : (region.x0 + region.x1) / 2;
    const boardWidth = Math.min(1.8, crossLength * 0.42);
    const boardHeight = 1.05;
    const rimRadius = Math.min(0.23, crossLength * 0.075);
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.2, 0.1), materials.basketballSupport);
    const board = new THREE.Mesh(
        alongX ? new THREE.BoxGeometry(0.06, boardHeight, boardWidth) : new THREE.BoxGeometry(boardWidth, boardHeight, 0.06),
        materials.basketballBackboard,
    );
    const armLength = Math.max(0.05, Math.abs(boardCoordinate - poleCoordinate));
    const arm = new THREE.Mesh(
        alongX ? new THREE.BoxGeometry(armLength, 0.08, 0.08) : new THREE.BoxGeometry(0.08, 0.08, armLength),
        materials.basketballSupport,
    );
    const rim = new THREE.Mesh(new THREE.TorusGeometry(rimRadius, 0.035, 6, 32), materials.basketballRim);
    const polePosition = alongX ? { x: poleCoordinate, z: crossCenter } : { x: crossCenter, z: poleCoordinate };
    const boardPosition = alongX ? { x: boardCoordinate, z: crossCenter } : { x: crossCenter, z: boardCoordinate };
    const rimPosition = alongX ? { x: rimCoordinate, z: crossCenter } : { x: crossCenter, z: rimCoordinate };

    pole.position.set(polePosition.x, 1.6, polePosition.z);
    board.position.set(boardPosition.x, 3.4, boardPosition.z);
    arm.position.set((polePosition.x + boardPosition.x) / 2, 2.9, (polePosition.z + boardPosition.z) / 2);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(rimPosition.x, 3.05, rimPosition.z);
    group.add(pole, board, arm, rim);
}

function createCourtMarkings(THREE, group, materials, region) {
    const type = region.block.type;
    if (type === 'court') {
        return;
    }

    const alongX = region.x1 - region.x0 >= region.z1 - region.z0;
    const length = alongX ? region.x1 - region.x0 : region.z1 - region.z0;
    const crossLength = alongX ? region.z1 - region.z0 : region.x1 - region.x0;
    const inset = Math.min(length, crossLength) * 0.07;
    const left = region.x0 + inset;
    const right = region.x1 - inset;
    const near = region.z0 + inset;
    const far = region.z1 - inset;
    const centerX = (left + right) / 2;
    const centerZ = (near + far) / 2;

    if (type === 'volleyball-badminton-court') {
        addCourtRectangle(THREE, group, materials, left, right, near, far, materials.volleyballLine);
        addCourtLine(THREE, group, materials, centerX, near, centerX, far, materials.volleyballLine);
        addCourtLine(THREE, group, materials, left, centerZ, right, centerZ, materials.volleyballLine);
        if (alongX) {
            addCourtLine(THREE, group, materials, left + (right - left) * 0.25, near, left + (right - left) * 0.25, far, materials.volleyballLine);
            addCourtLine(THREE, group, materials, left + (right - left) * 0.75, near, left + (right - left) * 0.75, far, materials.volleyballLine);
        } else {
            addCourtLine(THREE, group, materials, left, near + (far - near) * 0.25, right, near + (far - near) * 0.25, materials.volleyballLine);
            addCourtLine(THREE, group, materials, left, near + (far - near) * 0.75, right, near + (far - near) * 0.75, materials.volleyballLine);
        }
        return;
    }

    if (type !== 'basketball-court') {
        return;
    }

    addCourtRectangle(THREE, group, materials, left, right, near, far, materials.basketballLine);
    if (alongX) {
        addCourtLine(THREE, group, materials, centerX, near, centerX, far, materials.basketballLine);
    } else {
        addCourtLine(THREE, group, materials, left, centerZ, right, centerZ, materials.basketballLine);
    }
    addCourtCircle(THREE, group, materials, centerX, centerZ, crossLength * 0.14, materials.basketballLine, 0.025);

    [true, false].forEach((startAtMinimum) => {
        const keyDepth = length * 0.19;
        const keyWidth = crossLength * 0.42;
        if (alongX) {
            const keyX0 = startAtMinimum ? left : right - keyDepth;
            const keyX1 = startAtMinimum ? left + keyDepth : right;
            addCourtRectangle(THREE, group, materials, keyX0, keyX1, centerZ - keyWidth / 2, centerZ + keyWidth / 2, materials.basketballLine);
            addCourtCircle(THREE, group, materials, startAtMinimum ? keyX1 : keyX0, centerZ, crossLength * 0.1, materials.basketballLine, 0.02);
        } else {
            const keyZ0 = startAtMinimum ? near : far - keyDepth;
            const keyZ1 = startAtMinimum ? near + keyDepth : far;
            addCourtRectangle(THREE, group, materials, centerX - keyWidth / 2, centerX + keyWidth / 2, keyZ0, keyZ1, materials.basketballLine);
            addCourtCircle(THREE, group, materials, centerX, startAtMinimum ? keyZ1 : keyZ0, crossLength * 0.1, materials.basketballLine, 0.02);
        }
        addBasketballArc(THREE, group, materials, region, alongX, startAtMinimum, left, right, near, far, centerX, centerZ);
        createBasketballHoop(THREE, group, materials, region, alongX, startAtMinimum);
    });
}

function courtRegionsTouch(first, second, epsilon = 0.001) {
    const verticalOverlap = Math.min(first.z1, second.z1) - Math.max(first.z0, second.z0);
    const horizontalOverlap = Math.min(first.x1, second.x1) - Math.max(first.x0, second.x0);
    const shareVerticalEdge = (Math.abs(first.x1 - second.x0) <= epsilon || Math.abs(second.x1 - first.x0) <= epsilon) && verticalOverlap > epsilon;
    const shareHorizontalEdge = (Math.abs(first.z1 - second.z0) <= epsilon || Math.abs(second.z1 - first.z0) <= epsilon) && horizontalOverlap > epsilon;

    return shareVerticalEdge || shareHorizontalEdge;
}

function groupBasketballCourtRegions(regions) {
    const remaining = regions.filter((region) => region.block.type === 'basketball-court');
    const groups = [];

    while (remaining.length > 0) {
        const group = [remaining.shift()];
        for (let groupIndex = 0; groupIndex < group.length; groupIndex += 1) {
            for (let remainingIndex = remaining.length - 1; remainingIndex >= 0; remainingIndex -= 1) {
                if (group.some((region) => courtRegionsTouch(region, remaining[remainingIndex]))) {
                    group.push(remaining.splice(remainingIndex, 1)[0]);
                }
            }
        }

        const bounds = {
            x0: Math.min(...group.map((region) => region.x0)),
            z0: Math.min(...group.map((region) => region.z0)),
            x1: Math.max(...group.map((region) => region.x1)),
            z1: Math.max(...group.map((region) => region.z1)),
        };
        const groupArea = group.reduce((total, region) => total + (region.x1 - region.x0) * (region.z1 - region.z0), 0);
        const boundsArea = (bounds.x1 - bounds.x0) * (bounds.z1 - bounds.z0);

        if (Math.abs(groupArea - boundsArea) <= Math.max(0.000001, boundsArea * 0.001)) {
            const center = group.reduce((point, region) => {
                const regionArea = (region.x1 - region.x0) * (region.z1 - region.z0);
                point.x += (region.x0 + region.x1) / 2 * regionArea;
                point.z += (region.z0 + region.z1) / 2 * regionArea;
                return point;
            }, { x: 0, z: 0 });
            groups.push({
                ...bounds,
                centerX: center.x / groupArea,
                centerZ: center.z / groupArea,
                name: group.find((region) => region.block.name)?.block.name || '',
                regions: group,
            });
        }
    }

    return groups;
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

function groupFloorLabelRegions(regions) {
    const groups = [];
    const groupsById = new Map();

    regions.forEach((region) => {
        const mergeGroupId = region.block.mergeGroupId;
        if (!mergeGroupId) {
            groups.push([region]);
            return;
        }

        const matchingGroups = groupsById.get(mergeGroupId) || [];
        let group = matchingGroups.find((candidate) => sameMergeIdentity(candidate[0].block, region.block));
        if (!group) {
            group = [];
            matchingGroups.push(group);
            groupsById.set(mergeGroupId, matchingGroups);
            groups.push(group);
        }
        group.push(region);
    });

    return groups.map((group) => {
        const first = group[0].block;
        const x0 = Math.min(...group.map((region) => region.x0));
        const z0 = Math.min(...group.map((region) => region.z0));
        const x1 = Math.max(...group.map((region) => region.x1));
        const z1 = Math.max(...group.map((region) => region.z1));
        const area = group.reduce((total, region) => total + (region.x1 - region.x0) * (region.z1 - region.z0), 0);
        const center = group.reduce((point, region) => {
            const regionArea = (region.x1 - region.x0) * (region.z1 - region.z0);
            point.x += (region.x0 + region.x1) / 2 * regionArea;
            point.z += (region.z0 + region.z1) / 2 * regionArea;
            return point;
        }, { x: 0, z: 0 });
        const name = first.mergeGroupName || mergeBaseName(first.name);

        return {
            block: { ...first, name },
            regions: group,
            x0,
            z0,
            x1,
            z1,
            centerX: center.x / area,
            centerZ: center.z / area,
        };
    });
}

function countRooms(regions) {
    return groupFloorLabelRegions(regions.filter((region) => ROOM_BLOCK_TYPES.has(region.block.type))).length;
}

function selectableRoomKey(block, regionIndex) {
    const normalizedName = mergeBaseName(block.mergeGroupName || block.name).toLocaleLowerCase();
    if (block.mergeGroupId) {
        return block.type + ':merge:' + block.mergeGroupId + ':' + normalizedName;
    }

    return block.type + ':block:' + (block.id || regionIndex);
}

function roomCodeFromRegions(regions) {
    const roomCodePattern = /\b((?:\d+[A-Z]?F|RD)-[A-Z0-9]+)\b/i;

    for (const region of regions) {
        for (const name of [region.block.name, region.block.mergeGroupName]) {
            const match = String(name || '').match(roomCodePattern);
            if (match) {
                return match[1].toUpperCase();
            }
        }
    }

    return '';
}

function roomNameFromGroup(block) {
    const name = String(block.mergeGroupName || block.name || FLOOR_TYPE_LABELS[block.type] || 'Room').trim();

    return name.replace(/\s*[·|]\s*(?:\d+[A-Z]?F|RD)-[A-Z0-9]+\b.*$/i, '').trim() || 'Room';
}

function getSelectableRoomGroups(regions) {
    const roomGroups = groupFloorLabelRegions(regions.filter((region) => (
        SELECTABLE_ROOM_TYPES.has(region.block.type) && region.block.type !== 'basketball-court'
    )));
    const remainingCourtRegions = regions.filter((region) => region.block.type === 'basketball-court');
    const courtGroups = [];

    while (remainingCourtRegions.length > 0) {
        const courtRegions = [remainingCourtRegions.shift()];
        for (let regionIndex = 0; regionIndex < courtRegions.length; regionIndex += 1) {
            for (let remainingIndex = remainingCourtRegions.length - 1; remainingIndex >= 0; remainingIndex -= 1) {
                if (courtRegions.some((region) => courtRegionsTouch(region, remainingCourtRegions[remainingIndex]))) {
                    courtRegions.push(remainingCourtRegions.splice(remainingIndex, 1)[0]);
                }
            }
        }

        const x0 = Math.min(...courtRegions.map((region) => region.x0));
        const z0 = Math.min(...courtRegions.map((region) => region.z0));
        const x1 = Math.max(...courtRegions.map((region) => region.x1));
        const z1 = Math.max(...courtRegions.map((region) => region.z1));
        const area = courtRegions.reduce((total, region) => total + (region.x1 - region.x0) * (region.z1 - region.z0), 0);
        const center = courtRegions.reduce((point, region) => {
            const regionArea = (region.x1 - region.x0) * (region.z1 - region.z0);
            point.x += (region.x0 + region.x1) / 2 * regionArea;
            point.z += (region.z0 + region.z1) / 2 * regionArea;
            return point;
        }, { x: 0, z: 0 });
        const index = regions.length + courtGroups.length;
        const name = courtRegions.find((region) => region.block.name)?.block.name || FLOOR_TYPE_LABELS['basketball-court'];

        courtGroups.push({
            block: { type: 'basketball-court', name },
            key: 'basketball-court:' + courtRegions.map((region) => region.block.id || regions.indexOf(region)).sort().join(':'),
            regionIndex: index,
            x0,
            z0,
            x1,
            z1,
            centerX: center.x / area,
            centerZ: center.z / area,
            regions: courtRegions,
        });
    }

    return roomGroups.concat(courtGroups).map((room, index) => {
        const roomRegions = room.regions || [room];

        return {
            key: room.key || selectableRoomKey(room.block, room.regionIndex ?? index),
            name: roomNameFromGroup(room.block),
            roomCode: roomCodeFromRegions(roomRegions),
            type: room.block.type,
            centerX: room.centerX ?? (room.x0 + room.x1) / 2,
            centerZ: room.centerZ ?? (room.z0 + room.z1) / 2,
            regions: roomRegions.map(({ x0, z0, x1, z1 }) => ({ x0, z0, x1, z1 })),
        };
    });
}

function createRoomSelectionTargets(THREE, group, selectableRooms) {
    const targetMaterial = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        colorWrite: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        transparent: true,
    });
    const targets = [];

    selectableRooms.forEach((room) => {
        room.regions.forEach((region) => {
            const target = new THREE.Mesh(
                new THREE.PlaneGeometry(region.x1 - region.x0, region.z1 - region.z0),
                targetMaterial,
            );
            target.rotation.x = -Math.PI / 2;
            target.position.set((region.x0 + region.x1) / 2, 0.025, (region.z0 + region.z1) / 2);
            target.userData.roomKey = room.key;
            target.userData.room = room;
            targets.push(target);
            group.add(target);
        });
    });

    return targets;
}

function createRoomStatusBadge(THREE, status) {
    const presentation = ROOM_STATUS_PRESENTATION[status] || ROOM_STATUS_PRESENTATION.restricted;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    if (!context) {
        return null;
    }

    context.fillStyle = 'rgba(255, 255, 255, 0.96)';
    context.strokeStyle = presentation.color;
    context.lineWidth = 8;
    context.beginPath();
    if (typeof context.roundRect === 'function') {
        context.roundRect(4, 4, 504, 120, 28);
    } else {
        context.rect(4, 4, 504, 120);
    }
    context.fill();
    context.stroke();
    context.fillStyle = presentation.color;
    context.beginPath();
    context.arc(66, 64, 42, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#ffffff';
    context.font = '700 52px Arial, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(presentation.icon, 66, 65, 72);
    context.fillStyle = '#26333a';
    context.font = '700 38px Arial, sans-serif';
    context.textAlign = 'left';
    context.fillText(presentation.label, 128, 67, 350);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
    });
}

function clearRoomStatusOverlay(overlay) {
    overlay.traverse((object) => {
        object.geometry?.dispose();
        if (Array.isArray(object.material)) {
            object.material.forEach((material) => {
                material.map?.dispose();
                material.dispose();
            });
        } else if (object.material) {
            object.material.map?.dispose();
            object.material.dispose();
        }
    });
    overlay.clear();
}

export function updateNpcFloorRoomSelection(THREE, floorGroup, roomKey, status) {
    const overlay = floorGroup?.userData.roomStatusOverlay;
    if (!overlay) {
        return;
    }

    clearRoomStatusOverlay(overlay);
    const room = floorGroup.userData.selectableRooms.find((candidate) => candidate.key === roomKey);
    if (!room) {
        return;
    }

    const presentation = ROOM_STATUS_PRESENTATION[status] || ROOM_STATUS_PRESENTATION.restricted;
    room.regions.forEach((region) => {
        const roof = new THREE.Mesh(
            new THREE.PlaneGeometry(region.x1 - region.x0, region.z1 - region.z0),
            new THREE.MeshBasicMaterial({
                color: presentation.color,
                transparent: true,
                opacity: 0.28,
                depthWrite: false,
                side: THREE.DoubleSide,
            }),
        );
        roof.rotation.x = -Math.PI / 2;
        roof.position.set((region.x0 + region.x1) / 2, WALL_HEIGHT + 0.035, (region.z0 + region.z1) / 2);
        roof.renderOrder = 1000;
        overlay.add(roof);
    });

    const badgeMaterial = createRoomStatusBadge(THREE, status);
    if (badgeMaterial) {
        const badge = new THREE.Sprite(badgeMaterial);
        const roomWidth = Math.max(...room.regions.map((region) => region.x1))
            - Math.min(...room.regions.map((region) => region.x0));
        const badgeWidth = Math.min(6, Math.max(2.6, roomWidth * 0.58));
        badge.position.set(room.centerX, WALL_HEIGHT + 0.16, room.centerZ);
        badge.scale.set(badgeWidth, badgeWidth * 0.25, 1);
        badge.renderOrder = 1001;
        overlay.add(badge);
    }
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

function collectBasketballCourtSeams(regions) {
    const seams = new Map();
    const courts = regions.filter((region) => region.block.type === 'basketball-court');

    for (let firstIndex = 0; firstIndex < courts.length; firstIndex += 1) {
        for (let secondIndex = firstIndex + 1; secondIndex < courts.length; secondIndex += 1) {
            const edge = sharedRegionEdge(courts[firstIndex], courts[secondIndex]);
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
    const basketballCourtSeams = collectBasketballCourtSeams(regions);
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
            ...(basketballCourtSeams.get(key) || []),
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

export function collectFloorWallSegments(floor) {
    return collectWalls(makeRegions(floor));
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
    const panel = new THREE.Mesh(
        wall.orientation === 'horizontal'
            ? new THREE.BoxGeometry(width, DOOR_HEIGHT, 0.045)
            : new THREE.BoxGeometry(0.045, DOOR_HEIGHT, width),
        materials.door,
    );
    const alongCenter = wall.start + (opening.start + opening.end) / 2;
    if (wall.orientation === 'horizontal') {
        panel.position.set(alongCenter, DOOR_HEIGHT / 2, wall.coordinate);
    } else {
        panel.position.set(wall.coordinate, DOOR_HEIGHT / 2, alongCenter);
    }
    group.add(panel);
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

export function createNpcFloor(THREE, floor, floorLabel) {
    if (!floor || !Array.isArray(floor.blocks) || !Array.isArray(floor.colWidths) || !Array.isArray(floor.rowHeights)) {
        throw new Error('The ' + floorLabel + ' floor plan data is incomplete.');
    }

    const group = new THREE.Group();
    group.name = 'NPC ' + floorLabel + ' floor plan';
    group.userData.floorLabel = floorLabel;
    const materials = createMaterials(THREE);
    const regions = makeRegions(floor);

    regions.forEach((region) => {
        if (isStairRegion(region)) {
            createStaircase(THREE, group, materials, region);
        } else {
            createFloorTile(THREE, group, materials, region);
            if (region.block.type === 'volleyball-badminton-court') {
                createCourtMarkings(THREE, group, materials, region);
            }
        }
    });
    const basketballCourts = groupBasketballCourtRegions(regions);
    basketballCourts.forEach((court) => {
        createCourtMarkings(THREE, group, materials, {
            block: { type: 'basketball-court' },
            ...court,
        });
        createFloorLabel(THREE, group, {
            block: { type: 'basketball-court' },
            ...court,
        });
    });
    groupFloorLabelRegions(regions.filter((region) => region.block.type !== 'basketball-court'))
        .forEach((region) => createFloorLabel(THREE, group, region));
    basketballCourts.forEach((court) => {
        createFloorLabel(THREE, group, {
            block: { type: 'basketball-court' },
            ...court,
        });
    });
    collectWalls(regions).forEach((wall) => createWall(THREE, group, materials, wall));
    createFloorAnchorPoints(THREE, group, floor, materials);
    const selectableRooms = getSelectableRoomGroups(regions);
    const roomStatusOverlay = new THREE.Group();
    roomStatusOverlay.name = 'Selected room status roof';
    group.userData.selectableRooms = selectableRooms;
    group.userData.roomTargets = createRoomSelectionTargets(THREE, group, selectableRooms);
    group.userData.roomStatusOverlay = roomStatusOverlay;
    group.add(roomStatusOverlay);

    group.userData.roomCount = countRooms(regions);
    group.userData.anchorPointCount = 4;

    return group;
}

function createPlanSvgElement(tagName, attributes = {}) {
    const element = document.createElementNS(SVG_NAMESPACE, tagName);
    Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, String(value)));
    return element;
}

function appendPlanText(parent, x, y, value, className, fontSize = 10) {
    const text = createPlanSvgElement('text', {
        x,
        y,
        class: className,
        'font-size': fontSize,
        'text-anchor': 'middle',
        'dominant-baseline': 'middle',
    });
    text.textContent = value;
    parent.append(text);
    return text;
}

function planColor(block) {
    const variant = block.type === 'restroom' ? restroomVariant(block.name) : null;
    if (variant === 'female') {
        return '#f2bed1';
    }
    if (variant === 'male') {
        return '#b8d6f2';
    }
    return FLOOR_COLORS[block.type] || FLOOR_COLORS.room;
}

function drawPlanName(parent, block, x, y, width, height, centerX = x + width / 2, centerY = y + height / 2) {
    if (width < 34 || height < 25) {
        return;
    }

    const label = blockDisplayName(block);
    const fontSize = block.type === 'blank' ? 12 : 14;
    const lineHeight = fontSize + 3;
    const maximumCharacters = Math.max(6, Math.floor(width / (fontSize * 0.58)));
    const lines = wrapBlockName(label, maximumCharacters, Math.max(1, Math.min(4, Math.floor((height - 12) / lineHeight))));
    if (lines.length === 0) {
        return;
    }

    const text = createPlanSvgElement('text', {
        x: centerX,
        y: centerY - (lines.length - 1) * lineHeight / 2,
        class: block.type === 'blank' ? 'floor-plan-2d-blank-label' : 'floor-plan-2d-block-label',
        'font-size': fontSize,
        'font-weight': block.type === 'blank' ? 400 : 600,
        'text-anchor': 'middle',
        'dominant-baseline': 'middle',
    });
    lines.forEach((line, index) => {
        const span = createPlanSvgElement('tspan', { x: centerX, dy: index === 0 ? 0 : lineHeight });
        span.textContent = line;
        text.append(span);
    });
    parent.append(text);
}

function drawPlanStairs(parent, region, scale) {
    const { block } = region;
    const startSide = block.stairStartSide || 'south';
    const endSide = block.stairEndSide || 'north';
    const sameSide = startSide === endSide;
    const start = stairPoint(region, startSide, sameSide ? 0.32 : 0.5);
    const end = stairPoint(region, endSide, sameSide ? 0.68 : 0.5);
    const x = region.x0;
    const y = region.z0;
    const width = region.x1 - region.x0;
    const height = region.z1 - region.z0;
    const horizontalRun = Math.abs(end.x - start.x) > Math.abs(end.z - start.z);

    for (let index = 0; index < 5; index += 1) {
        const amount = 0.25 + index * 0.125;
        const tread = horizontalRun
            ? createPlanSvgElement('line', { x1: x + width * amount, y1: y + height * 0.27, x2: x + width * amount, y2: y + height * 0.73, class: 'floor-plan-2d-stair-tread' })
            : createPlanSvgElement('line', { x1: x + width * 0.27, y1: y + height * amount, x2: x + width * 0.73, y2: y + height * amount, class: 'floor-plan-2d-stair-tread' });
        parent.append(tread);
    }

    const startMarker = createPlanSvgElement('circle', { cx: start.x, cy: start.z, r: 7, class: 'floor-plan-2d-stair-start' });
    const endMarker = createPlanSvgElement('circle', { cx: end.x, cy: end.z, r: 7, class: 'floor-plan-2d-stair-end' });
    parent.append(startMarker, endMarker);
    appendPlanText(parent, start.x, start.z + 0.5, 'S', 'floor-plan-2d-marker-label', 7);
    appendPlanText(parent, end.x, end.z + 0.5, 'E', 'floor-plan-2d-marker-label', 7);

    const midpointX = (start.x + end.x) / 2;
    const midpointZ = (start.z + end.z) / 2;
    const direction = block.stairDirection === 'down' ? 'DOWN' : 'UP';
    appendPlanText(parent, midpointX + (horizontalRun ? 0 : 8 / scale), midpointZ - (horizontalRun ? 8 / scale : 0), direction, 'floor-plan-2d-stair-direction', Math.max(7, 8 / scale));
}

function drawPlanBasketballCourt(parent, region) {
    const width = region.x1 - region.x0;
    const height = region.z1 - region.z0;
    const alongX = width >= height;
    const shortSide = Math.min(width, height);
    const inset = Math.max(3, shortSide * 0.07);
    const left = region.x0 + inset;
    const right = region.x1 - inset;
    const top = region.z0 + inset;
    const bottom = region.z1 - inset;
    const centerX = (left + right) / 2;
    const centerY = (top + bottom) / 2;
    const keyDepth = (alongX ? right - left : bottom - top) * 0.19;
    const keyWidth = (alongX ? bottom - top : right - left) * 0.42;
    const arcRadius = Math.max(0, Math.min(shortSide * 0.42, shortSide / 2 - inset));
    const addLine = (x1, y1, x2, y2, className = 'floor-plan-2d-basketball-line') => parent.append(createPlanSvgElement('line', { x1, y1, x2, y2, class: className }));
    const addRect = (x, y, rectWidth, rectHeight) => parent.append(createPlanSvgElement('rect', { x, y, width: rectWidth, height: rectHeight, class: 'floor-plan-2d-basketball-line' }));
    const addCircle = (cx, cy, radius, className = 'floor-plan-2d-basketball-line') => parent.append(createPlanSvgElement('circle', { cx, cy, r: radius, class: className }));

    addRect(left, top, right - left, bottom - top);
    if (alongX) {
        addLine(centerX, top, centerX, bottom);
    } else {
        addLine(left, centerY, right, centerY);
    }
    addCircle(centerX, centerY, shortSide * 0.14);

    [true, false].forEach((startAtMinimum) => {
        const inward = startAtMinimum ? 1 : -1;
        const hoopOffset = Math.min(shortSide * 0.12, (alongX ? width : height) * 0.07);
        const hoopX = alongX ? (startAtMinimum ? left + hoopOffset - inset : right - hoopOffset + inset) : centerX;
        const hoopY = alongX ? centerY : (startAtMinimum ? top + hoopOffset - inset : bottom - hoopOffset + inset);
        const points = [];
        for (let index = 0; index <= 24; index += 1) {
            const angle = Math.PI * index / 24;
            points.push(alongX
                ? { x: hoopX + inward * arcRadius * Math.sin(angle), y: centerY - arcRadius * Math.cos(angle) }
                : { x: centerX - arcRadius * Math.cos(angle), y: hoopY + inward * arcRadius * Math.sin(angle) });
        }
        parent.append(createPlanSvgElement('polyline', {
            points: points.map((point) => point.x + ',' + point.y).join(' '),
            class: 'floor-plan-2d-basketball-line',
        }));

        if (alongX) {
            const keyX = startAtMinimum ? left : right - keyDepth;
            addRect(keyX, centerY - keyWidth / 2, keyDepth, keyWidth);
            addCircle(startAtMinimum ? left + keyDepth : right - keyDepth, centerY, shortSide * 0.1);
            const boundaryX = startAtMinimum ? left : right;
            addLine(startAtMinimum ? boundaryX : hoopX, centerY - arcRadius, startAtMinimum ? hoopX : boundaryX, centerY - arcRadius);
            addLine(startAtMinimum ? boundaryX : hoopX, centerY + arcRadius, startAtMinimum ? hoopX : boundaryX, centerY + arcRadius);
            addLine(hoopX, centerY - shortSide * 0.17, hoopX, centerY + shortSide * 0.17, 'floor-plan-2d-backboard');
            addCircle(hoopX, centerY, shortSide * 0.045, 'floor-plan-2d-hoop');
        } else {
            const keyY = startAtMinimum ? top : bottom - keyDepth;
            addRect(centerX - keyWidth / 2, keyY, keyWidth, keyDepth);
            addCircle(centerX, startAtMinimum ? top + keyDepth : bottom - keyDepth, shortSide * 0.1);
            const boundaryY = startAtMinimum ? top : bottom;
            addLine(centerX - arcRadius, startAtMinimum ? boundaryY : hoopY, centerX - arcRadius, startAtMinimum ? hoopY : boundaryY);
            addLine(centerX + arcRadius, startAtMinimum ? boundaryY : hoopY, centerX + arcRadius, startAtMinimum ? hoopY : boundaryY);
            addLine(centerX - shortSide * 0.17, hoopY, centerX + shortSide * 0.17, hoopY, 'floor-plan-2d-backboard');
            addCircle(centerX, hoopY, shortSide * 0.045, 'floor-plan-2d-hoop');
        }
    });
}

function drawPlanVolleyballCourt(parent, region) {
    const width = region.x1 - region.x0;
    const height = region.z1 - region.z0;
    const alongX = width >= height;
    const inset = Math.max(3, Math.min(width, height) * 0.07);
    const left = region.x0 + inset;
    const right = region.x1 - inset;
    const top = region.z0 + inset;
    const bottom = region.z1 - inset;
    const centerX = (left + right) / 2;
    const centerY = (top + bottom) / 2;
    const addLine = (x1, y1, x2, y2) => parent.append(createPlanSvgElement('line', { x1, y1, x2, y2, class: 'floor-plan-2d-volleyball-line' }));

    parent.append(createPlanSvgElement('rect', { x: left, y: top, width: right - left, height: bottom - top, class: 'floor-plan-2d-volleyball-line' }));
    addLine(centerX, top, centerX, bottom);
    addLine(left, centerY, right, centerY);
    if (alongX) {
        addLine(left + (right - left) * 0.25, top, left + (right - left) * 0.25, bottom);
        addLine(left + (right - left) * 0.75, top, left + (right - left) * 0.75, bottom);
    } else {
        addLine(left, top + (bottom - top) * 0.25, right, top + (bottom - top) * 0.25);
        addLine(left, top + (bottom - top) * 0.75, right, top + (bottom - top) * 0.75);
    }
}

function drawPlanOpening(parent, region, side, opening, scale) {
    const horizontal = side === 'north' || side === 'south';
    const edgeStart = horizontal ? region.x0 : region.z0;
    const edgeEnd = horizontal ? region.x1 : region.z1;
    const edgeLength = edgeEnd - edgeStart;
    const position = Number.isFinite(Number(opening.position)) ? Math.max(0, Math.min(1, Number(opening.position))) : 0.5;
    const rawWidth = Number(opening.width);
    const openingWidth = Math.min(edgeLength, Math.max(0.2 * scale, (Number.isFinite(rawWidth) ? rawWidth : 0.9) * scale));
    const center = edgeStart + edgeLength * position;
    const halfWidth = openingWidth / 2;
    const x1 = horizontal ? center - halfWidth : (side === 'west' ? region.x0 : region.x1);
    const x2 = horizontal ? center + halfWidth : x1;
    const y1 = horizontal ? (side === 'north' ? region.z0 : region.z1) : center - halfWidth;
    const y2 = horizontal ? y1 : center + halfWidth;
    const isDoor = opening.kind === 'door';

    parent.append(createPlanSvgElement('line', {
        x1,
        y1,
        x2,
        y2,
        class: 'floor-plan-2d-opening-mask',
        'stroke-width': 6,
    }));
    parent.append(createPlanSvgElement('line', {
        x1,
        y1,
        x2,
        y2,
        class: isDoor ? 'floor-plan-2d-door' : 'floor-plan-2d-window',
        'stroke-width': 4,
    }));
    const marker = createPlanSvgElement('circle', {
        cx: horizontal ? center : x1,
        cy: horizontal ? y1 : center,
        r: 5.5,
        class: isDoor ? 'floor-plan-2d-door-marker' : 'floor-plan-2d-window-marker',
    });
    parent.append(marker);
    appendPlanText(parent, horizontal ? center : x1, horizontal ? y1 + 0.4 : center + 0.4, isDoor ? 'D' : 'W', 'floor-plan-2d-opening-label', 7);
}

export function createNpcFloor2D(floor, floorLabel) {
    if (!floor || !Array.isArray(floor.blocks) || !Array.isArray(floor.colWidths) || !Array.isArray(floor.rowHeights)) {
        throw new Error('The ' + floorLabel + ' floor plan data is incomplete.');
    }

    const totalWidth = sum(floor.colWidths);
    const totalDepth = sum(floor.rowHeights);
    if (totalWidth <= 0 || totalDepth <= 0) {
        throw new Error('The ' + floorLabel + ' floor plan dimensions are invalid.');
    }

    const svg = createPlanSvgElement('svg', {
        class: 'floor-plan-2d-view',
        viewBox: '0 0 1000 760',
        preserveAspectRatio: 'xMidYMid meet',
        role: 'group',
        'aria-label': 'NPC ' + floorLabel + ' 2D floor plan with room names, dimensions, walls, doors, and windows',
    });
    const title = createPlanSvgElement('title');
    title.textContent = 'NPC ' + floorLabel + ' 2D floor plan';
    svg.append(title);

    const scale = Math.min(820 / totalWidth, 585 / totalDepth);
    const planWidth = totalWidth * scale;
    const planDepth = totalDepth * scale;
    const left = 110 + (820 - planWidth) / 2;
    const top = 92 + (585 - planDepth) / 2;
    const regions = makeRegions(floor);
    const mergedSeams = collectMergedSeams(regions);
    const basketballSeams = collectBasketballCourtSeams(regions);
    const removedWalls = collectWallSideSegments(regions, 'openWalls');
    const addedWalls = collectWallSideSegments(regions, 'addedWalls');
    const grid = createPlanSvgElement('g', { class: 'floor-plan-2d-content' });
    svg.append(grid);

    grid.append(createPlanSvgElement('rect', { x: left, y: top, width: planWidth, height: planDepth, class: 'floor-plan-2d-ground' }));
    regions.forEach((region) => {
        grid.append(createPlanSvgElement('rect', {
            x: region.x0 * scale + left,
            y: region.z0 * scale + top,
            width: (region.x1 - region.x0) * scale,
            height: (region.z1 - region.z0) * scale,
            fill: planColor(region.block),
            class: 'floor-plan-2d-cell floor-plan-2d-cell-' + region.block.type.replace(/[^a-z0-9-]/gi, ''),
        }));
    });

    function appendGridLine(orientation, coordinate, start, end) {
        const key = edgeKey(orientation, coordinate);
        const hiddenSegments = [...(mergedSeams.get(key) || []), ...(basketballSeams.get(key) || [])];
        subtractSegments(start, end, hiddenSegments).forEach((segment) => {
            const line = orientation === 'vertical'
                ? { x1: coordinate * scale + left, y1: segment.start * scale + top, x2: coordinate * scale + left, y2: segment.end * scale + top }
                : { x1: segment.start * scale + left, y1: coordinate * scale + top, x2: segment.end * scale + left, y2: coordinate * scale + top };
            grid.append(createPlanSvgElement('line', { ...line, class: 'floor-plan-2d-grid-line' }));
        });
    }

    const columnLabels = Array.isArray(floor.columns) ? floor.columns : [];
    let columnOffset = 0;
    for (let index = 0; index < floor.colWidths.length; index += 1) {
        const x = left + columnOffset * scale;
        appendGridLine('vertical', columnOffset, 0, totalDepth);
        appendPlanText(grid, x, top - 29, columnLabels[index] || String(index + 1), 'floor-plan-2d-axis-label', 10);
        appendPlanText(grid, x + floor.colWidths[index] * scale / 2, top - 11, Number(floor.colWidths[index]).toFixed(2).replace(/\.00$/, '') + ' m', 'floor-plan-2d-measurement', 8);
        columnOffset += Number(floor.colWidths[index]);
    }
    appendGridLine('vertical', totalWidth, 0, totalDepth);
    appendPlanText(grid, left + planWidth, top - 29, columnLabels[floor.colWidths.length] || String(floor.colWidths.length + 1), 'floor-plan-2d-axis-label', 10);

    const rowLabels = Array.isArray(floor.rows) ? floor.rows : [];
    let rowOffset = 0;
    for (let index = 0; index < floor.rowHeights.length; index += 1) {
        const y = top + rowOffset * scale;
        appendGridLine('horizontal', rowOffset, 0, totalWidth);
        appendPlanText(grid, left - 65, y, rowLabels[index] || String(index + 1), 'floor-plan-2d-axis-label', 10);
        appendPlanText(grid, left - 25, y + floor.rowHeights[index] * scale / 2, Number(floor.rowHeights[index]).toFixed(2).replace(/\.00$/, '') + ' m', 'floor-plan-2d-measurement', 8);
        rowOffset += Number(floor.rowHeights[index]);
    }
    appendGridLine('horizontal', totalDepth, 0, totalWidth);
    appendPlanText(grid, left - 65, top + planDepth, rowLabels[floor.rowHeights.length] || String(floor.rowHeights.length + 1), 'floor-plan-2d-axis-label', 10);
    appendPlanText(
        grid,
        500,
        733,
        floor.colWidths.length + ' columns · ' + floor.rowHeights.length + ' rows · ' + totalWidth.toFixed(3) + ' m wide × ' + totalDepth.toFixed(3) + ' m deep',
        'floor-plan-2d-dimensions',
        11,
    );

    const edgeDefinitions = [
        { side: 'north', orientation: 'horizontal', coordinate: (region) => region.z0, start: (region) => region.x0, end: (region) => region.x1 },
        { side: 'south', orientation: 'horizontal', coordinate: (region) => region.z1, start: (region) => region.x0, end: (region) => region.x1 },
        { side: 'west', orientation: 'vertical', coordinate: (region) => region.x0, start: (region) => region.z0, end: (region) => region.z1 },
        { side: 'east', orientation: 'vertical', coordinate: (region) => region.x1, start: (region) => region.z0, end: (region) => region.z1 },
    ];
    regions.forEach((region) => {
        if (region.block.type === 'blank') {
            return;
        }
        const openWallSides = new Set(list(region.block.openWalls));
        edgeDefinitions.forEach((edge) => {
            const start = edge.start(region);
            const end = edge.end(region);
            const key = edgeKey(edge.orientation, edge.coordinate(region));
            const openingList = edgeOpenings(region.block, edge.side, start, end);
            const hidden = [
                ...(mergedSeams.get(key) || []),
                ...(basketballSeams.get(key) || []),
                ...(removedWalls.get(key) || []),
            ];
            if (openWallSides.has(edge.side)) {
                hidden.push({ start, end });
            }
            const openingSegments = openingList.map((opening) => ({
                start: Math.max(start, opening.center - opening.width / 2),
                end: Math.min(end, opening.center + opening.width / 2),
            }));
            const visibleSegments = subtractSegments(start, end, excludeAddedWalls(hidden, addedWalls.get(key) || []).concat(openingSegments));
            visibleSegments.forEach((segment) => {
                const line = edge.orientation === 'horizontal'
                    ? { x1: segment.start * scale + left, y1: edge.coordinate(region) * scale + top, x2: segment.end * scale + left, y2: edge.coordinate(region) * scale + top }
                    : { x1: edge.coordinate(region) * scale + left, y1: segment.start * scale + top, x2: edge.coordinate(region) * scale + left, y2: segment.end * scale + top };
                grid.append(createPlanSvgElement('line', { ...line, class: 'floor-plan-2d-wall' }));
            });
            openingList.forEach((opening) => {
                const scaledRegion = {
                    ...region,
                    x0: region.x0 * scale + left,
                    x1: region.x1 * scale + left,
                    z0: region.z0 * scale + top,
                    z1: region.z1 * scale + top,
                    block: region.block,
                };
                const edgeStart = edge.start(region);
                const edgeLength = edge.end(region) - edgeStart;
                const position = edgeLength > 0 ? (opening.center - edgeStart) / edgeLength : 0.5;
                drawPlanOpening(grid, scaledRegion, edge.side, { ...opening, position }, scale);
            });
        });
    });

    groupBasketballCourtRegions(regions).forEach((court) => {
        const scaledCourt = {
            x0: court.x0 * scale + left,
            x1: court.x1 * scale + left,
            z0: court.z0 * scale + top,
            z1: court.z1 * scale + top,
        };
        drawPlanBasketballCourt(grid, scaledCourt);
        drawPlanName(grid, { type: 'basketball-court', name: court.name || FLOOR_TYPE_LABELS['basketball-court'] }, scaledCourt.x0, scaledCourt.z0, scaledCourt.x1 - scaledCourt.x0, scaledCourt.z1 - scaledCourt.z0);
    });

    regions.forEach((region) => {
        const scaledRegion = {
            ...region,
            x0: region.x0 * scale + left,
            x1: region.x1 * scale + left,
            z0: region.z0 * scale + top,
            z1: region.z1 * scale + top,
        };
        if (region.block.type === 'stairs') {
            drawPlanStairs(grid, scaledRegion, scale);
        } else if (region.block.type === 'volleyball-badminton-court') {
            drawPlanVolleyballCourt(grid, scaledRegion);
        }
    });
    groupFloorLabelRegions(regions.filter((region) => region.block.type !== 'basketball-court'))
        .forEach((region) => drawPlanName(
            grid,
            region.block,
            region.x0 * scale + left,
            region.z0 * scale + top,
            (region.x1 - region.x0) * scale,
            (region.z1 - region.z0) * scale,
            region.centerX * scale + left,
            region.centerZ * scale + top,
        ));

    getSelectableRoomGroups(regions).forEach((room) => {
        room.regions.forEach((region, regionIndex) => {
            grid.append(createPlanSvgElement('rect', {
                x: region.x0 * scale + left,
                y: region.z0 * scale + top,
                width: (region.x1 - region.x0) * scale,
                height: (region.z1 - region.z0) * scale,
                class: 'floor-plan-2d-room-hitbox',
                'data-room-key': room.key,
                'data-room-name': room.name,
                'data-room-code': room.roomCode,
                'data-room-type': room.type,
                'aria-label': regionIndex === 0 ? 'Select ' + room.name : '',
                'aria-hidden': regionIndex === 0 ? 'false' : 'true',
                role: regionIndex === 0 ? 'button' : 'presentation',
                tabindex: regionIndex === 0 ? '0' : '-1',
                'pointer-events': 'all',
            }));
        });
    });

    return svg;
}
