const rooftopColors = {
    concrete: '#c8d2d5',
    concreteLight: '#d5dee0',
    corridor: '#aebdc1',
    eventSpace: '#b9c8ca',
    court: '#47736d',
    courtLine: '#eef5f2',
    parapet: '#839297',
    mechanical: '#62747a',
    mechanicalDark: '#354a52',
    equipment: '#74858a',
    void: '#263943',
    accent: '#a43d43',
};

const rooftopCellKinds = {
    concrete: 'concrete',
    corridor: 'corridor',
    court: 'court',
    eventSpace: 'eventSpace',
    void: 'void',
};

export function createRooftopFloor(THREE, layout, roofBounds) {
    const columnWidths = layout?.colWidths?.map(Number) ?? [];
    const rowHeights = layout?.rowHeights?.map(Number) ?? [];

    if (
        layout?.floor !== 'RD'
        || !Array.isArray(layout.blocks)
        || columnWidths.length !== layout.columns?.length - 1
        || rowHeights.length !== layout.rows?.length - 1
        || columnWidths.some((width) => !Number.isFinite(width) || width <= 0)
        || rowHeights.some((height) => !Number.isFinite(height) || height <= 0)
    ) {
        throw new Error('The rooftop plan is incomplete or has invalid grid dimensions.');
    }

    const roofSize = roofBounds.getSize(new THREE.Vector3());
    const roofCenter = roofBounds.getCenter(new THREE.Vector3());
    if (roofSize.x <= 0 || roofSize.z <= 0) {
        throw new Error('The existing roof model has no usable footprint.');
    }

    const planWidth = columnWidths.reduce((total, width) => total + width, 0);
    const planDepth = rowHeights.reduce((total, height) => total + height, 0);
    const modelWidth = roofSize.x * 0.985;
    const modelDepth = roofSize.z * 0.985;
    const scaleX = modelWidth / planWidth;
    const scaleZ = modelDepth / planDepth;
    const gridStartX = -modelWidth / 2;
    const gridStartZ = -modelDepth / 2;
    const surfaceY = 0.42;
    const deckThickness = 0.28;
    const edgeGap = 0.045;
    const columnEdges = [gridStartX];
    const rowEdges = [gridStartZ];

    columnWidths.forEach((width) => columnEdges.push(columnEdges[columnEdges.length - 1] + width * scaleX));
    rowHeights.forEach((height) => rowEdges.push(rowEdges[rowEdges.length - 1] + height * scaleZ));

    const group = new THREE.Group();
    group.name = 'NPC rooftop · RD';
    group.position.set(roofCenter.x, roofBounds.min.y, roofCenter.z);
    group.userData.floor = 'RD';
    group.userData.source = 'NPC rooftop floor plan';

    const materials = Object.fromEntries(Object.entries(rooftopColors).map(([name, color]) => [
        name,
        new THREE.MeshStandardMaterial({
            color,
            roughness: name === 'equipment' ? 0.55 : 0.86,
            metalness: name === 'equipment' ? 0.24 : 0.04,
        }),
    ]));
    const cellGrid = Array.from({ length: rowHeights.length }, () => Array(columnWidths.length).fill(null));

    const addBox = (name, material, width, height, depth, x, y, z) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
        mesh.name = name;
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);

        return mesh;
    };

    const getBlockBounds = (block) => {
        const x1 = columnEdges[block.col];
        const x2 = columnEdges[block.col + block.spanCols];
        const z1 = rowEdges[block.row];
        const z2 = rowEdges[block.row + block.spanRows];

        if ([x1, x2, z1, z2].some((edge) => !Number.isFinite(edge))) {
            return null;
        }

        return {
            x1,
            x2,
            z1,
            z2,
            centerX: (x1 + x2) / 2,
            centerZ: (z1 + z2) / 2,
            width: x2 - x1,
            depth: z2 - z1,
        };
    };

    const getCellKind = (block) => {
        const name = String(block?.name ?? '').toLowerCase();
        if (name.includes('open to below')) {
            return rooftopCellKinds.void;
        }
        if (/volleyball|badminton|court/.test(name)) {
            return rooftopCellKinds.court;
        }
        if (/open space|special events|activities/.test(name)) {
            return rooftopCellKinds.eventSpace;
        }
        if (block?.type === 'hallway') {
            return rooftopCellKinds.corridor;
        }

        return rooftopCellKinds.concrete;
    };

    const addCourtMarking = (name, width, depth, x, z, lineThickness = 0.11) => {
        addBox(name, materials.courtLine, width, 0.025, lineThickness, x, surfaceY + 0.04, z);
    };

    const addCourt = (name, bounds) => {
        const insetX = bounds.width * 0.09;
        const insetZ = bounds.depth * 0.06;
        const left = bounds.x1 + insetX;
        const right = bounds.x2 - insetX;
        const near = bounds.z1 + insetZ;
        const far = bounds.z2 - insetZ;
        const courtWidth = right - left;
        const courtDepth = far - near;
        const centerX = (left + right) / 2;
        const centerZ = (near + far) / 2;
        const line = Math.max(0.075, Math.min(0.16, Math.min(courtWidth, courtDepth) * 0.012));

        addCourtMarking(`${name} · near boundary`, courtWidth, line, centerX, near);
        addCourtMarking(`${name} · far boundary`, courtWidth, line, centerX, far);
        addCourtMarking(`${name} · left boundary`, line, courtDepth, left, centerZ);
        addCourtMarking(`${name} · right boundary`, line, courtDepth, right, centerZ);
        addCourtMarking(`${name} · center line`, courtWidth, line, centerX, centerZ);
        addCourtMarking(`${name} · near service line`, courtWidth, line * 0.7, centerX, centerZ - courtDepth * 0.24, line * 0.7);
        addCourtMarking(`${name} · far service line`, courtWidth, line * 0.7, centerX, centerZ + courtDepth * 0.24, line * 0.7);
    };

    const addVoid = (name, bounds) => {
        const width = Math.max(0.5, bounds.width - edgeGap * 2);
        const depth = Math.max(0.5, bounds.depth - edgeGap * 2);
        const wall = 0.12;
        const shaftDepth = 3.1;
        const shaftCenterY = surfaceY - shaftDepth / 2;
        const bottomY = surfaceY - shaftDepth;

        addBox(`${name} · open shaft`, materials.void, width - wall, 0.08, depth - wall, bounds.centerX, bottomY, bounds.centerZ);
        addBox(`${name} · left shaft wall`, materials.mechanicalDark, wall, shaftDepth, depth, bounds.x1 + wall / 2, shaftCenterY, bounds.centerZ);
        addBox(`${name} · right shaft wall`, materials.mechanicalDark, wall, shaftDepth, depth, bounds.x2 - wall / 2, shaftCenterY, bounds.centerZ);
        addBox(`${name} · near shaft wall`, materials.mechanicalDark, width, shaftDepth, wall, bounds.centerX, shaftCenterY, bounds.z1 + wall / 2);
        addBox(`${name} · far shaft wall`, materials.mechanicalDark, width, shaftDepth, wall, bounds.centerX, shaftCenterY, bounds.z2 - wall / 2);

        const railY = surfaceY + 0.2;
        const railHeight = 0.4;
        const railInset = 0.18;
        const railMaterial = materials.parapet;
        addBox(`${name} · near guard`, railMaterial, width, railHeight, railInset, bounds.centerX, railY, bounds.z1 + railInset / 2);
        addBox(`${name} · far guard`, railMaterial, width, railHeight, railInset, bounds.centerX, railY, bounds.z2 - railInset / 2);
        addBox(`${name} · left guard`, railMaterial, railInset, railHeight, depth, bounds.x1 + railInset / 2, railY, bounds.centerZ);
        addBox(`${name} · right guard`, railMaterial, railInset, railHeight, depth, bounds.x2 - railInset / 2, railY, bounds.centerZ);
    };

    const addServiceStructure = (name, bounds, height, material = materials.mechanical) => {
        const width = bounds.width * 0.66;
        const depth = bounds.depth * 0.66;
        const baseHeight = 0.12;
        const bodyHeight = height - baseHeight;
        const bodyY = surfaceY + baseHeight + bodyHeight / 2;
        const roofY = surfaceY + height + 0.06;

        addBox(`${name} · plinth`, materials.mechanicalDark, width + 0.22, baseHeight, depth + 0.22, bounds.centerX, surfaceY + baseHeight / 2, bounds.centerZ);
        addBox(`${name} · enclosure`, material, width, bodyHeight, depth, bounds.centerX, bodyY, bounds.centerZ);
        addBox(`${name} · roof`, materials.concreteLight, width + 0.12, 0.12, depth + 0.12, bounds.centerX, roofY, bounds.centerZ);
        addBox(`${name} · service door`, materials.accent, Math.min(0.8, width * 0.28), Math.min(1.0, bodyHeight * 0.72), 0.04, bounds.centerX, surfaceY + baseHeight + Math.min(1.0, bodyHeight * 0.72) / 2, bounds.z2 - depth * 0.17);
    };

    const addAirConditioner = (name, bounds) => {
        const width = bounds.width * 0.76;
        const depth = bounds.depth * 0.7;
        const height = 0.85;
        const bodyY = surfaceY + height / 2;

        addBox(`${name} · base frame`, materials.mechanicalDark, width + 0.18, 0.14, depth + 0.18, bounds.centerX, surfaceY + 0.07, bounds.centerZ);
        addBox(`${name} · condenser body`, materials.equipment, width, height, depth, bounds.centerX, bodyY, bounds.centerZ);

        const fanCount = Math.max(1, Math.min(3, Math.floor(width / 1.8)));
        const fanRadius = Math.min(0.34, Math.max(0.18, Math.min(width / (fanCount * 3.2), depth / 3.2)));
        for (let index = 0; index < fanCount; index += 1) {
            const spacing = width / fanCount;
            const x = bounds.centerX - width / 2 + spacing * (index + 0.5);
            const fan = new THREE.Mesh(new THREE.CylinderGeometry(fanRadius, fanRadius, 0.08, 12), materials.mechanicalDark);
            fan.name = `${name} · condenser fan ${index + 1}`;
            fan.position.set(x, surfaceY + height + 0.05, bounds.centerZ);
            group.add(fan);
        }

        const louverCount = 3;
        for (let index = 0; index < louverCount; index += 1) {
            const y = surfaceY + 0.24 + index * 0.2;
            addBox(`${name} · front louver ${index + 1}`, materials.mechanicalDark, width * 0.72, 0.055, 0.045, bounds.centerX, y, bounds.centerZ + depth / 2 + 0.025);
        }
    };

    const addStairCore = (name, bounds) => {
        const width = bounds.width * 0.76;
        const depth = bounds.depth * 0.64;
        const towerHeight = 2.45;
        const wallThickness = 0.16;
        const centerX = bounds.centerX;
        const centerZ = bounds.centerZ - depth * 0.08;
        const frontZ = centerZ + depth / 2;
        const wallY = surfaceY + towerHeight / 2;
        const halfWidth = width / 2;
        const halfDepth = depth / 2;

        addBox(`${name} · left wall`, materials.mechanical, wallThickness, towerHeight, depth, centerX - halfWidth + wallThickness / 2, wallY, centerZ);
        addBox(`${name} · right wall`, materials.mechanical, wallThickness, towerHeight, depth, centerX + halfWidth - wallThickness / 2, wallY, centerZ);
        addBox(`${name} · rear wall`, materials.mechanical, width, towerHeight, wallThickness, centerX, wallY, centerZ - halfDepth + wallThickness / 2);
        addBox(`${name} · front lintel`, materials.mechanical, width, towerHeight * 0.42, wallThickness, centerX, surfaceY + towerHeight * 0.79, frontZ - wallThickness / 2);
        addBox(`${name} · roof`, materials.concreteLight, width + 0.2, 0.16, depth + 0.2, centerX, surfaceY + towerHeight + 0.08, centerZ);

        const stepCount = 5;
        const stepWidth = width * 0.7;
        const stepDepth = Math.min(0.72, depth * 0.13);
        for (let index = 0; index < stepCount; index += 1) {
            const fraction = (index + 1) / stepCount;
            const stepHeight = 0.11 + fraction * 0.55;
            const stepZ = frontZ + stepDepth * (index + 0.5);
            addBox(`${name} · entry step ${index + 1}`, materials.concreteLight, stepWidth, stepHeight, stepDepth, centerX, surfaceY + stepHeight / 2, stepZ);
        }
    };

    layout.blocks.forEach((block) => {
        const startColumn = Number(block.col);
        const startRow = Number(block.row);
        const spanColumns = Number(block.spanCols);
        const spanRows = Number(block.spanRows);

        if (![startColumn, startRow, spanColumns, spanRows].every(Number.isInteger) || spanColumns < 1 || spanRows < 1) {
            return;
        }

        for (let row = startRow; row < startRow + spanRows; row += 1) {
            for (let column = startColumn; column < startColumn + spanColumns; column += 1) {
                if (cellGrid[row] && column >= 0 && column < columnWidths.length) {
                    cellGrid[row][column] = block;
                }
            }
        }
    });

    for (let row = 0; row < rowHeights.length; row += 1) {
        for (let column = 0; column < columnWidths.length; column += 1) {
            const block = cellGrid[row][column];
            const kind = getCellKind(block);
            const bounds = getBlockBounds({ col: column, row, spanCols: 1, spanRows: 1 });

            if (kind === rooftopCellKinds.void) {
                continue;
            }

            let materialName = kind;
            if (kind === rooftopCellKinds.concrete && (column + row) % 2 === 0) {
                materialName = 'concreteLight';
            }
            const tileWidth = Math.max(0.3, bounds.width - edgeGap);
            const tileDepth = Math.max(0.3, bounds.depth - edgeGap);
            addBox(
                block?.name || `Rooftop deck tile ${column + 1}-${row + 1}`,
                materials[materialName] ?? materials.concrete,
                tileWidth,
                deckThickness,
                tileDepth,
                bounds.centerX,
                surfaceY - deckThickness / 2,
                bounds.centerZ,
            );
        }
    }

    layout.blocks.forEach((block) => {
        const bounds = getBlockBounds(block);
        if (!bounds || !block.name) {
            return;
        }

        const name = String(block.name).trim();
        const normalizedName = name.toLowerCase();
        if (normalizedName.includes('open to below')) {
            addVoid(name, bounds);
        } else if (/volleyball|badminton|court/.test(normalizedName)) {
            addCourt(name, bounds);
        } else if (/\bacu\b/.test(normalizedName)) {
            addAirConditioner(name, bounds);
        } else if (/stairs?/.test(normalizedName) || block.type === 'stairs') {
            addStairCore(name, bounds);
        } else if (/mechanical|storage/.test(normalizedName)) {
            addServiceStructure(name, bounds, normalizedName.includes('mechanical') ? 1.55 : 1.2);
        }
    });

    const railHeight = 0.92;
    const railThickness = 0.28;
    const halfWidth = modelWidth / 2;
    const halfDepth = modelDepth / 2;
    const railY = surfaceY + railHeight / 2;

    addBox('Rooftop perimeter · north parapet', materials.parapet, modelWidth, railHeight, railThickness, 0, railY, -halfDepth + railThickness / 2);
    addBox('Rooftop perimeter · south parapet', materials.parapet, modelWidth, railHeight, railThickness, 0, railY, halfDepth - railThickness / 2);
    addBox('Rooftop perimeter · west parapet', materials.parapet, railThickness, railHeight, modelDepth, -halfWidth + railThickness / 2, railY, 0);
    addBox('Rooftop perimeter · east parapet', materials.parapet, railThickness, railHeight, modelDepth, halfWidth - railThickness / 2, railY, 0);

    return group;
}
