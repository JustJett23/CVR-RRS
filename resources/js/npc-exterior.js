const FRONT_X = 21.6;
const ROOF_PLAN_WIDTHS = [5.5, 7, 5.5, 6.667, 6.667, 6.667, 5.5, 7, 5.5, 5.5, 5.5, 5.5];
const ROOF_PLAN_DEPTHS = [9, 9, 9, 9, 9, 7.2, 6.8, 1.5];
const ROOF_PLAN_REAR_X = FRONT_X - ROOF_PLAN_DEPTHS.reduce((total, depth) => total + depth, 0);
const ROOF_PLAN_LEFT_Z = -31.35;

function roofPlanBlock(col, row, spanCols = 1, spanRows = 1) {
    const widthStart = ROOF_PLAN_WIDTHS.slice(0, col).reduce((total, width) => total + width, 0);
    const depthStart = ROOF_PLAN_DEPTHS.slice(0, row).reduce((total, depth) => total + depth, 0);
    const width = ROOF_PLAN_WIDTHS.slice(col, col + spanCols).reduce((total, value) => total + value, 0);
    const depth = ROOF_PLAN_DEPTHS.slice(row, row + spanRows).reduce((total, value) => total + value, 0);

    return {
        x: ROOF_PLAN_REAR_X + depthStart + depth / 2,
        z: ROOF_PLAN_LEFT_Z + widthStart + width / 2,
        depth,
        width,
    };
}

function material(THREE, color, options = {}) {
    return new THREE.MeshStandardMaterial({
        color,
        roughness: 0.82,
        metalness: 0.02,
        ...options,
    });
}

function box(THREE, parent, dimensions, surface, position, name = '') {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...dimensions), surface);
    mesh.position.set(...position);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);

    return mesh;
}

function frontProfile(THREE, parent, points, frontX, depth, surface, name) {
    const shape = new THREE.Shape();
    points.forEach(([z, y], index) => {
        if (index === 0) {
            shape.moveTo(-z, y);
        } else {
            shape.lineTo(-z, y);
        }
    });
    shape.closePath();

    const geometry = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: false,
        curveSegments: 8,
    });
    geometry.rotateY(Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, surface);
    mesh.position.x = frontX - depth;
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);

    return mesh;
}

function frontTextTexture(THREE, text, { fontSize = 108, color = '#f7f6ee', weight = 700 } = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 256;
    const context = canvas.getContext('2d');

    if (!context) {
        return null;
    }

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `${weight} ${fontSize}px Arial, sans-serif`;
    context.lineJoin = 'round';
    context.lineWidth = 13;
    context.strokeStyle = 'rgba(51, 61, 64, .82)';
    context.strokeText(text, canvas.width / 2, canvas.height / 2, canvas.width - 120);
    context.fillStyle = color;
    context.shadowColor = 'rgba(255, 255, 255, .5)';
    context.shadowBlur = 5;
    context.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 120);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    return texture;
}

function addFrontText(THREE, parent, text, position, size, options = {}) {
    const map = frontTextTexture(THREE, text, options);

    if (!map) {
        return;
    }

    const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(size[0], size[1]),
        new THREE.MeshBasicMaterial({
            map,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false,
        }),
    );
    sign.rotation.y = Math.PI / 2;
    sign.position.set(...position);
    sign.renderOrder = 4;
    sign.name = text;
    parent.add(sign);
}

function createSkyTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 1024;
    const context = canvas.getContext('2d');

    if (!context) {
        return null;
    }

    const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, '#66bde0');
    gradient.addColorStop(0.52, '#8fd1eb');
    gradient.addColorStop(1, '#d1edf4');
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);

    const clouds = [
        [260, 360, 160, 46], [410, 345, 190, 67], [580, 365, 142, 44],
        [890, 250, 130, 38], [1040, 235, 165, 52], [1195, 260, 122, 40],
        [1540, 390, 185, 58], [1710, 360, 165, 47], [1860, 382, 132, 36],
        [680, 520, 96, 27], [1390, 560, 110, 32], [220, 600, 82, 24],
    ];

    clouds.forEach(([x, y, width, height], index) => {
        context.save();
        context.globalAlpha = index % 3 === 0 ? 0.52 : 0.72;
        context.fillStyle = '#effaff';
        context.beginPath();
        context.ellipse(x, y, width * 0.42, height * 0.48, 0, 0, Math.PI * 2);
        context.ellipse(x - width * 0.24, y + height * 0.12, width * 0.25, height * 0.35, 0, 0, Math.PI * 2);
        context.ellipse(x + width * 0.2, y + height * 0.1, width * 0.32, height * 0.4, 0, 0, Math.PI * 2);
        context.ellipse(x + width * 0.42, y + height * 0.2, width * 0.2, height * 0.28, 0, 0, Math.PI * 2);
        context.fill();
        context.restore();
    });

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;

    return texture;
}

function addLouverScreen(THREE, parent, zStart, zEnd, lowerY, upperY, frontX, surface) {
    const screen = new THREE.Group();
    screen.name = 'Horizontal timber sunshade louvers';
    const length = Math.abs(zEnd - zStart);
    const centerZ = (zStart + zEnd) / 2;
    const slatHeight = 0.105;
    const pitch = 0.205;
    const slatCount = Math.floor((upperY - lowerY) / pitch);

    for (let index = 0; index <= slatCount; index += 1) {
        const y = lowerY + index * pitch;
        const slatSurface = index % 7 === 0
            ? material(THREE, '#806044', { roughness: 0.76 })
            : surface;
        box(THREE, screen, [0.32, slatHeight, length], slatSurface, [frontX, y, centerZ], `Timber louver ${index + 1}`);
    }

    [-0.22, 0, 0.22].forEach((offset, index) => {
        box(THREE, screen, [0.18, upperY - lowerY + 0.3, 0.16], material(THREE, '#403a32'), [frontX - 0.1, (lowerY + upperY) / 2, centerZ + offset * length], `Louver support ${index + 1}`);
    });
    parent.add(screen);

    return screen;
}

function addWindowBand(THREE, parent, zStart, zEnd, bottom, top, frontX, frame, glass, mullionCount) {
    const centerZ = (zStart + zEnd) / 2;
    const length = Math.abs(zEnd - zStart);
    const height = top - bottom;
    box(THREE, parent, [0.16, height, length], glass, [frontX - 0.06, (bottom + top) / 2, centerZ], 'Blue glass curtain wall');
    box(THREE, parent, [0.22, 0.11, length + 0.12], frame, [frontX, bottom, centerZ], 'Curtain wall sill');
    box(THREE, parent, [0.22, 0.12, length + 0.12], frame, [frontX, top, centerZ], 'Curtain wall head');

    for (let index = 0; index <= mullionCount; index += 1) {
        const z = zStart + ((zEnd - zStart) * index) / mullionCount;
        box(THREE, parent, [0.2, height + 0.08, 0.13], frame, [frontX + 0.035, (bottom + top) / 2, z], `Vertical glass mullion ${index + 1}`);
    }
}

function addPortal(THREE, parent, centerZ, label, materials) {
    const openingWidth = 5.2;
    const openingHeight = 3.3;
    const sill = 0.2;
    const portalX = FRONT_X + 0.15;
    const tunnelDepth = 4.2;
    const portal = new THREE.Group();
    portal.name = `${label} parking tunnel`;

    box(THREE, portal, [tunnelDepth, openingHeight, openingWidth], materials.tunnel, [FRONT_X - tunnelDepth / 2 + 0.06, sill + openingHeight / 2, centerZ], `${label} tunnel interior`);
    box(THREE, portal, [tunnelDepth, 0.14, openingWidth - 0.3], materials.asphalt, [FRONT_X - tunnelDepth / 2, sill + 0.06, centerZ], `${label} tunnel roadway`);
    box(THREE, portal, [tunnelDepth, 0.18, 0.16], materials.tunnelWall, [FRONT_X - tunnelDepth / 2, sill + openingHeight - 0.06, centerZ - openingWidth / 2 + 0.08], `${label} tunnel wall`);
    box(THREE, portal, [tunnelDepth, 0.18, 0.16], materials.tunnelWall, [FRONT_X - tunnelDepth / 2, sill + openingHeight - 0.06, centerZ + openingWidth / 2 - 0.08], `${label} tunnel wall`);

    [-1, 1].forEach((direction) => {
        const z = centerZ + direction * (openingWidth / 2 + 0.3);
        box(THREE, portal, [0.58, 4.12, 0.58], materials.concrete, [portalX, 2.16, z], `${label} portal pier`);
    });
    box(THREE, portal, [0.58, 0.68, openingWidth + 1.18], materials.concrete, [portalX, sill + openingHeight + 0.35, centerZ], `${label} portal lintel`);
    box(THREE, portal, [0.12, 3.45, openingWidth], materials.tunnelDark, [FRONT_X - 0.02, sill + openingHeight / 2, centerZ], `${label} tunnel shadow`);

    for (let index = 0; index < 3; index += 1) {
        box(THREE, portal, [0.12, 0.045, 0.78], materials.lamp, [FRONT_X - 1.0 - index * 1.15, 3.15, centerZ], `${label} ceiling light ${index + 1}`);
    }

    const arrowShape = new THREE.Shape();
    const direction = label === 'Entry' ? -1 : 1;
    arrowShape.moveTo(direction * 0.42, 0);
    arrowShape.lineTo(-direction * 0.34, -0.34);
    arrowShape.lineTo(-direction * 0.34, 0.34);
    arrowShape.closePath();
    const arrow = new THREE.Mesh(new THREE.ShapeGeometry(arrowShape), materials.roadMarking);
    arrow.rotation.x = -Math.PI / 2;
    arrow.position.set(FRONT_X + 4.4, 0.018, centerZ);
    arrow.name = `${label} directional pavement arrow`;
    portal.add(arrow);
    parent.add(portal);

    return portal;
}

function addTree(THREE, parent, x, z, scale, materials, name) {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);
    tree.name = name;

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 3.2, 8), materials.treeTrunk);
    trunk.position.y = 1.6;
    trunk.castShadow = true;
    tree.add(trunk);

    [
        { position: [0, 4.15, 0], scale: [1.35, 1.35, 1.3] },
        { position: [0.9, 3.8, 0.2], scale: [0.92, 0.9, 1.0] },
        { position: [-0.82, 3.85, -0.35], scale: [0.92, 1.0, 0.95] },
        { position: [0.1, 4.45, -0.88], scale: [0.9, 0.9, 0.88] },
    ].forEach((crown, index) => {
        const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 2), index % 2 ? materials.foliage : materials.foliageLight);
        leaves.position.set(...crown.position);
        leaves.scale.set(...crown.scale);
        leaves.castShadow = true;
        leaves.name = `${name} crown ${index + 1}`;
        tree.add(leaves);
    });

    parent.add(tree);

    return tree;
}

function addCar(THREE, parent, x, z, color, rotation, index, materials) {
    const car = new THREE.Group();
    car.position.set(x, 0, z);
    car.rotation.y = rotation;
    car.name = `Campus parking vehicle ${index}`;
    const bodySurface = material(THREE, color, { metalness: 0.22, roughness: 0.42 });
    const windowSurface = material(THREE, '#8caeb4', { metalness: 0.2, roughness: 0.22, transparent: true, opacity: 0.9 });

    box(THREE, car, [4.35, 0.82, 1.92], bodySurface, [0, 0.72, 0], `Car ${index} body`);
    box(THREE, car, [2.2, 0.78, 1.62], bodySurface, [-0.12, 1.4, 0], `Car ${index} cabin`);
    box(THREE, car, [1.82, 0.57, 1.48], windowSurface, [-0.1, 1.44, 0], `Car ${index} windows`);
    box(THREE, car, [0.1, 0.28, 1.65], materials.darkMetal, [-0.78, 1.43, 0], `Car ${index} center pillar`);
    [-1.5, 1.5].forEach((wheelX) => {
        [-0.92, 0.92].forEach((wheelZ) => {
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.22, 12), materials.tire);
            wheel.rotation.x = Math.PI / 2;
            wheel.position.set(wheelX, 0.42, wheelZ);
            wheel.castShadow = true;
            wheel.name = `Car ${index} wheel`;
            car.add(wheel);
        });
    });
    [-0.62, 0.62].forEach((offset) => {
        box(THREE, car, [0.12, 0.2, 0.3], materials.headlamp, [2.2, 0.84, offset], `Car ${index} headlamp`);
        box(THREE, car, [0.12, 0.18, 0.3], materials.tailLamp, [-2.2, 0.82, offset], `Car ${index} tail lamp`);
    });

    parent.add(car);

    return car;
}

function createPhilippineFlagTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    const context = canvas.getContext('2d');

    if (!context) {
        return null;
    }

    context.fillStyle = '#0755a0';
    context.fillRect(0, 0, canvas.width, canvas.height / 2);
    context.fillStyle = '#c72232';
    context.fillRect(0, canvas.height / 2, canvas.width, canvas.height / 2);
    context.fillStyle = '#fff8e7';
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(190, canvas.height / 2);
    context.lineTo(0, canvas.height);
    context.closePath();
    context.fill();
    context.fillStyle = '#e7ba39';
    context.beginPath();
    context.arc(62, 160, 25, 0, Math.PI * 2);
    context.fill();
    [
        [20, 50], [145, 160], [20, 270],
    ].forEach(([x, y]) => {
        context.beginPath();
        context.arc(x, y, 9, 0, Math.PI * 2);
        context.fill();
    });

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    return texture;
}

function addFlagpole(THREE, parent, x, z, materials) {
    const island = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, 0.28, 28), materials.island);
    island.position.set(x, 0.02, z);
    island.name = 'Flagpole landscaped island';
    parent.add(island);

    const grass = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.08, 28), materials.lawn);
    grass.position.set(x, 0.2, z);
    grass.name = 'Flagpole island turf';
    parent.add(grass);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.1, 9.5, 12), materials.flagpole);
    pole.position.set(x, 4.95, z);
    pole.castShadow = true;
    pole.name = 'NPC flag pole';
    parent.add(pole);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), materials.flagpoleCap);
    cap.position.set(x, 9.78, z);
    parent.add(cap);

    const flagTexture = createPhilippineFlagTexture(THREE);
    if (flagTexture) {
        const flag = new THREE.Mesh(
            new THREE.PlaneGeometry(2.5, 1.55),
            new THREE.MeshBasicMaterial({ map: flagTexture, side: THREE.DoubleSide, toneMapped: false }),
        );
        flag.rotation.y = Math.PI / 2;
        flag.position.set(x + 1.3, 8.95, z);
        flag.name = 'Philippine flag';
        parent.add(flag);
    }
}

function addStudyPergola(THREE, parent, materials) {
    const centerX = 8.2;
    const centerZ = 16.2;
    const length = 12.4;
    const width = 7.8;
    const height = 2.65;

    [-1, 1].forEach((xSide) => {
        [-1, 1].forEach((zSide) => {
            box(THREE, parent, [0.18, height, 0.18], materials.darkMetal, [centerX + xSide * (width / 2 - 0.2), 17.55 + height / 2, centerZ + zSide * (length / 2 - 0.2)], 'Roof deck study pergola post');
        });
    });
    box(THREE, parent, [width, 0.22, 0.24], materials.woodDark, [centerX, 20.3, centerZ - length / 2 + 0.12], 'Study pergola beam');
    box(THREE, parent, [width, 0.22, 0.24], materials.woodDark, [centerX, 20.3, centerZ + length / 2 - 0.12], 'Study pergola beam');
    for (let slat = 0; slat < 17; slat += 1) {
        const z = centerZ - length / 2 + 0.35 + slat * 0.72;
        box(THREE, parent, [width, 0.11, 0.22], slat % 3 === 0 ? materials.wood : materials.woodDark, [centerX, 20.38, z], `Study pergola sunshade slat ${slat + 1}`);
    }
    for (let table = 0; table < 3; table += 1) {
        const z = centerZ - 3.2 + table * 3.2;
        box(THREE, parent, [1.35, 0.14, 2.0], materials.wood, [centerX, 18.05, z], `Roof study table ${table + 1}`);
        [-1, 1].forEach((side) => {
            box(THREE, parent, [0.45, 0.12, 1.8], materials.woodDark, [centerX + side * 1.35, 17.65, z], `Roof study bench ${table + 1}`);
        });
    }
}

function addCampusGate(THREE, parent, materials) {
    const gateX = 52.5;
    const fenceZStart = -36;
    const fenceZEnd = 36;
    const openingStart = -7.0;
    const openingEnd = 7.0;
    const fenceSpan = (start, end, label) => {
        if (end <= start) {
            return;
        }

        box(THREE, parent, [0.3, 1.65, end - start], materials.fence, [gateX, 1.0, (start + end) / 2], label);
        for (let z = start; z <= end; z += 0.65) {
            box(THREE, parent, [0.16, 1.65, 0.08], materials.fencePost, [gateX, 1.0, z], `${label} vertical bar`);
        }
        box(THREE, parent, [0.22, 0.12, end - start], materials.fencePost, [gateX, 1.78, (start + end) / 2], `${label} top rail`);
    };

    fenceSpan(fenceZStart, openingStart, 'Main gate west fence');
    fenceSpan(openingEnd, fenceZEnd, 'Main gate east fence');

    [-1, 1].forEach((direction) => {
        const z = direction * 7.3;
        box(THREE, parent, [1.0, 3.3, 0.9], materials.paleConcrete, [gateX, 1.65, z], 'Main gate pier');
        box(THREE, parent, [1.1, 0.26, 1.0], materials.roof, [gateX, 3.4, z], 'Main gate pier cap');
    });

    [-4.6, 4.6].forEach((z, index) => {
        box(THREE, parent, [0.22, 1.55, 4.65], materials.fence, [gateX - 0.55, 1.0, z], `Sliding gate leaf ${index + 1}`);
        for (let bar = -2; bar <= 2; bar += 1) {
            box(THREE, parent, [0.18, 1.55, 0.08], materials.fencePost, [gateX - 0.55, 1.0, z + bar * 0.9], `Gate leaf ${index + 1} bar`);
        }
    });

    addFrontText(THREE, parent, 'NPC · MAIN GATE', [gateX + 0.6, 3.0, 0], [10.5, 0.85], { fontSize: 74, color: '#f7f6ee' });
}

export function createNpcExterior(THREE, sealUrl) {
    const exterior = new THREE.Group();
    exterior.name = 'NPC outside look · 3D exterior';
    exterior.userData.cameraDistance = 150;
    exterior.userData.cameraTarget = { x: 25.0, y: 8.2, z: 4.5 };
    exterior.visible = false;

    const sky = createSkyTexture(THREE);
    if (sky) {
        const skyMesh = new THREE.Mesh(
            new THREE.SphereGeometry(260, 48, 32),
            new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, depthWrite: false, toneMapped: false }),
        );
        skyMesh.name = 'Daylight sky and clouds';
        skyMesh.renderOrder = -10;
        exterior.add(skyMesh);
    }

    const materials = {
        concrete: material(THREE, '#d9d9d2'),
        paleConcrete: material(THREE, '#ecebe4'),
        roof: material(THREE, '#d2d5d2'),
        structure: material(THREE, '#676f70'),
        darkMetal: material(THREE, '#3d4749', { metalness: 0.28, roughness: 0.58 }),
        glass: material(THREE, '#9ccbd8', { metalness: 0.08, roughness: 0.28, transparent: true, opacity: 0.9 }),
        glassLight: material(THREE, '#c4e1e7', { metalness: 0.04, roughness: 0.2, transparent: true, opacity: 0.88 }),
        wood: material(THREE, '#65482f', { roughness: 0.88 }),
        woodDark: material(THREE, '#382f26', { roughness: 0.94 }),
        tunnel: material(THREE, '#1d2628', { roughness: 0.95 }),
        tunnelDark: material(THREE, '#101719', { roughness: 1 }),
        tunnelWall: material(THREE, '#5c6260'),
        asphalt: material(THREE, '#555b5a', { roughness: 0.97 }),
        roadMarking: material(THREE, '#f6f0d5', { roughness: 0.75 }),
        lamp: material(THREE, '#f6edc8', { emissive: '#ebdc9f', emissiveIntensity: 0.35 }),
        planter: material(THREE, '#a8a99d'),
        foliage: material(THREE, '#577956', { roughness: 0.9 }),
        foliageLight: material(THREE, '#719565', { roughness: 0.9 }),
        treeTrunk: material(THREE, '#6e5038', { roughness: 0.94 }),
        rooftopMetal: material(THREE, '#8c9694', { metalness: 0.25, roughness: 0.68 }),
        tire: material(THREE, '#202627', { roughness: 1 }),
        headlamp: material(THREE, '#f5e8b6', { emissive: '#b5a875', emissiveIntensity: 0.12 }),
        tailLamp: material(THREE, '#9f3431', { emissive: '#42110d', emissiveIntensity: 0.12 }),
        island: material(THREE, '#d5d6cc', { roughness: 1 }),
        lawn: material(THREE, '#71946a', { roughness: 1 }),
        flagpole: material(THREE, '#c5c9c6', { metalness: 0.68, roughness: 0.36 }),
        flagpoleCap: material(THREE, '#d3b456', { metalness: 0.5, roughness: 0.3 }),
        fence: material(THREE, '#586265', { metalness: 0.42, roughness: 0.64 }),
        fencePost: material(THREE, '#414a4c', { metalness: 0.52, roughness: 0.58 }),
        parkingLine: material(THREE, '#eee8cf', { roughness: 0.96 }),
        lawnBase: material(THREE, '#78966b', { roughness: 1 }),
    };

    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(240, 240),
        material(THREE, '#d4d6d1', { roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.25;
    ground.receiveShadow = true;
    ground.name = 'Paved campus apron';
    exterior.add(ground);

    box(THREE, exterior, [30, 0.14, 72], materials.asphalt, [36.4, -0.1, 0], 'NPC visitor parking lot');
    box(THREE, exterior, [13.5, 0.18, 120], materials.asphalt, [62.5, -0.08, 0], 'Street in front of NPC');
    box(THREE, exterior, [86, 0.18, 13.5], materials.asphalt, [58.0, -0.08, -48.5], 'Side street and road junction');
    box(THREE, exterior, [31, 0.12, 15.0], materials.asphalt, [36.4, -0.02, 0], 'Campus entry driveway');
    box(THREE, exterior, [1.2, 0.22, 74], materials.planter, [21.9, -0.02, 0], 'Front sidewalk curb');
    box(THREE, exterior, [1.0, 0.22, 120], materials.planter, [54.2, -0.02, 0], 'Campus gate curb');
    box(THREE, exterior, [1.6, 0.2, 65], materials.structure, [0, -0.05, 0], 'Building foundation plinth');

    // Parking markings, road markings, and the pedestrian path to the entrance.
    for (let stall = 0; stall <= 12; stall += 1) {
        const z = -33 + stall * 5.5;
        box(THREE, exterior, [18.5, 0.025, 0.075], materials.parkingLine, [36.0, 0.0, z], `Parking stall divider ${stall + 1}`);
    }
    [-25, -14, 14, 25].forEach((z, index) => {
        box(THREE, exterior, [13.0, 0.03, 0.08], materials.parkingLine, [61.8, 0.02, z], `Road lane marking ${index + 1}`);
    });
    box(THREE, exterior, [0.12, 0.03, 108], materials.parkingLine, [62.5, 0.025, 0], 'Road center line');
    box(THREE, exterior, [29, 0.1, 4.5], materials.roof, [36.2, 0.06, 0], 'Walkway to the main entrance');

    // Grass islands and low planting beds around the lot.
    [
        { x: 23.2, z: -31, width: 2.8, length: 10.5 },
        { x: 23.2, z: 31, width: 2.8, length: 10.5 },
        { x: 49.4, z: -32, width: 3.2, length: 10.2 },
        { x: 49.4, z: 32, width: 3.2, length: 10.2 },
        { x: 26.5, z: -18, width: 2.4, length: 3.8 },
        { x: 26.5, z: 18, width: 2.4, length: 3.8 },
    ].forEach((bed, index) => {
        box(THREE, exterior, [bed.width, 0.12, bed.length], materials.lawnBase, [bed.x, -0.005, bed.z], `Campus planting bed ${index + 1}`);
    });

    // Small street context, planted edges, and the main vehicle entrance.
    addCampusGate(THREE, exterior, materials);
    [
        [24, -38, 0.9], [24, 38, 1.0], [32, -37, 0.82], [32, 37, 0.92],
        [45, -38, 0.82], [45, 38, 0.9], [51, -28, 0.76], [51, 28, 0.8],
        [55, -43, 0.78], [58, 42, 0.78], [31, -47, 0.72], [43, -49, 0.76],
    ].forEach(([x, z, scale], index) => addTree(THREE, exterior, x, z, scale, materials, `Campus tree ${index + 1}`));
    [
        [31, -24, '#f1f0e8', 0], [37, -17, '#416d8e', Math.PI], [31, -8, '#b7c3c5', 0],
        [38, 7, '#e8e7dd', Math.PI], [31, 17, '#78887f', 0], [39, 27, '#35525e', Math.PI],
        [45, -24, '#c4c3bb', 0], [45, 18, '#e9e4d8', Math.PI],
    ].forEach(([x, z, color, rotation], index) => addCar(THREE, exterior, x, z, color, rotation, index + 1, materials));
    addFlagpole(THREE, exterior, 36.7, 11.0, materials);

    // Main building body and upper-floor slabs.
    box(THREE, exterior, [60.5, 14.6, 57.5], materials.concrete, [FRONT_X - 30.25, 7.35, -2.6], 'Three-storey main building shell');
    [4.8, 9.55, 14.25].forEach((y, index) => {
        box(THREE, exterior, [60.9, 0.32, 58.0], materials.roof, [FRONT_X - 30.25, y, -2.6], `Concrete floor band ${index + 1}`);
    });

    // Tall pale end tower, with the vertical panel rhythm seen on the left end.
    box(THREE, exterior, [60.5, 19.2, 9.2], materials.paleConcrete, [FRONT_X - 30.25, 9.5, 25.2], 'Tall left facade tower');
    for (let index = 0; index <= 7; index += 1) {
        const z = 20.7 + index * 1.28;
        box(THREE, exterior, [0.12, 18.9, 0.07], materials.concrete, [21.77, 9.55, z], `Tower vertical joint ${index + 1}`);
    }
    [4.8, 9.65, 14.4].forEach((y, index) => {
        box(THREE, exterior, [0.14, 0.1, 9.3], materials.concrete, [21.78, y, 25.2], `Tower horizontal joint ${index + 1}`);
    });

    // The exposed end wall has narrow dark windows divided by concrete piers.
    box(THREE, exterior, [58.6, 18.4, 0.18], materials.concrete, [FRONT_X - 30.25, 9.3, 30.0], 'Tower left end wall');
    for (let level = 0; level < 3; level += 1) {
        const y = 3.4 + level * 4.9;
        for (let bay = 0; bay < 11; bay += 1) {
            const x = -34.8 + bay * 4.9;
            box(THREE, exterior, [2.65, 1.0, 0.08], materials.darkMetal, [x, y, 30.12], `Tower side window ${level + 1}-${bay + 1}`);
            box(THREE, exterior, [2.42, 0.77, 0.035], materials.glass, [x, y, 30.18], `Tower side glazing ${level + 1}-${bay + 1}`);
        }
    }

    // Main curtain wall, with a narrow ribbon of blue glazing below the roof edge.
    addWindowBand(THREE, exterior, -29.5, 20.2, 13.35, 16.1, FRONT_X + 0.14, materials.darkMetal, materials.glassLight, 19);
    box(THREE, exterior, [0.32, 0.16, 51.5], materials.structure, [FRONT_X + 0.05, 12.95, -4.65], 'Curtain wall transom');

    // The central glazed stair hall is framed in charcoal metal.
    addWindowBand(THREE, exterior, 5.4, 10.9, 4.95, 13.2, FRONT_X + 0.2, materials.darkMetal, materials.glass, 3);
    [7.65, 10.2].forEach((y, index) => {
        box(THREE, exterior, [0.26, 0.15, 5.65], materials.darkMetal, [FRONT_X + 0.28, y, 8.15], `Stair hall transom ${index + 1}`);
    });

    // Warm horizontal timber screens and their dark backing panels.
    box(THREE, exterior, [0.3, 9.0, 10.5], materials.woodDark, [FRONT_X - 0.12, 9.6, 15.95], 'Emblem wall backing');
    addLouverScreen(THREE, exterior, 10.8, 21.0, 5.25, 14.05, FRONT_X + 0.12, materials.wood);
    box(THREE, exterior, [0.24, 7.55, 29.2], materials.woodDark, [FRONT_X - 0.1, 9.3, -15.0], 'Long louver backing');
    addWindowBand(THREE, exterior, -29.6, -0.4, 5.45, 12.9, FRONT_X - 0.18, materials.darkMetal, materials.glass, 13);
    addLouverScreen(THREE, exterior, -29.7, -0.25, 5.75, 12.7, FRONT_X + 0.18, materials.wood);

    // Ground-level lobby glazing, glazed side lights, and public entry doors.
    addWindowBand(THREE, exterior, -28.8, -2.3, 0.75, 4.35, FRONT_X + 0.2, materials.darkMetal, materials.glass, 12);
    addWindowBand(THREE, exterior, 5.2, 10.9, 0.75, 4.35, FRONT_X + 0.22, materials.darkMetal, materials.glassLight, 3);
    box(THREE, exterior, [0.28, 3.2, 2.0], materials.glass, [FRONT_X + 0.31, 2.35, 2.7], 'Main entrance glass doors');
    box(THREE, exterior, [0.36, 3.55, 0.14], materials.darkMetal, [FRONT_X + 0.48, 2.35, 2.7], 'Main entry door mullion');
    box(THREE, exterior, [0.3, 0.16, 3.2], materials.roof, [FRONT_X + 0.5, 4.55, 2.5], 'Entry canopy');
    box(THREE, exterior, [0.32, 3.4, 0.32], materials.structure, [FRONT_X + 0.8, 2.55, 0.95], 'Canopy support');
    box(THREE, exterior, [0.32, 3.4, 0.32], materials.structure, [FRONT_X + 0.8, 2.55, 4.05], 'Canopy support');

    // Two separate vehicle portals open into the parking tunnel under the emblem wall.
    addPortal(THREE, exterior, 13.8, 'Entry', materials);
    addPortal(THREE, exterior, 6.8, 'Exit', materials);

    // Main white roof fascia, the sloping transition, and the long parapet.
    frontProfile(THREE, exterior, [
        [21.0, 14.35], [21.0, 18.45], [-8.0, 17.25], [-18.0, 13.55], [-29.8, 13.55], [-29.8, 12.1], [-16.6, 12.1], [-6.9, 15.55],
    ], FRONT_X + 0.46, 2.1, materials.paleConcrete, 'Stepped white roof fascia');
    box(THREE, exterior, [43.5, 0.45, 59], materials.roof, [-0.35, 17.15, -1.4], 'Flat roof deck slab');
    box(THREE, exterior, [0.8, 0.82, 59], materials.paleConcrete, [-21.7, 17.72, -1.4], 'Rear roof parapet');
    box(THREE, exterior, [0.8, 0.72, 59], materials.paleConcrete, [21.0, 17.67, -1.4], 'Front roof parapet');
    box(THREE, exterior, [42.8, 0.82, 0.8], materials.paleConcrete, [-0.35, 17.72, 28.1], 'Left roof parapet');
    box(THREE, exterior, [42.8, 0.82, 0.8], materials.paleConcrete, [-0.35, 17.72, -30.9], 'Right roof parapet');
    box(THREE, exterior, [5.2, 1.0, 5.4], materials.paleConcrete, [-15.8, 18.05, -24.4], 'Roof service enclosure');

    // Raised gym volume at the back of the roof deck.
    box(THREE, exterior, [16.0, 3.35, 18.0], materials.paleConcrete, [-9.0, 19.2, 7.0], 'Rooftop gymnasium');
    addWindowBand(THREE, exterior, -0.5, 14.5, 18.0, 20.1, -0.72, materials.darkMetal, materials.glass, 8);
    box(THREE, exterior, [18.0, 0.42, 20.0], materials.roof, [-9.0, 21.08, 7.0], 'Gymnasium roof');
    box(THREE, exterior, [12.5, 0.34, 14.8], materials.rooftopMetal, [-9.0, 21.46, 7.0], 'Gymnasium roof plant screen');
    addFrontText(THREE, exterior, 'GYMNASIUM', [-0.55, 20.48, 7.0], [8.0, 0.7], { fontSize: 80, color: '#f7f6ee' });

    const roofCourt = material(THREE, '#43a9df', { roughness: 0.95 });
    const roofCourtInset = material(THREE, '#e7c64f', { roughness: 0.95 });
    box(THREE, exterior, [20.5, 0.07, 25.5], roofCourt, [-9.2, 17.42, 17.0], 'Rooftop volleyball and badminton court');
    box(THREE, exterior, [15.5, 0.085, 15.0], roofCourtInset, [-9.2, 17.47, 17.0], 'Volleyball court playing surface');
    const courtLine = material(THREE, '#f4f1df', { roughness: 0.82 });
    [
        { width: 0.06, length: 24.8, x: -19.15, z: 17.0 },
        { width: 0.06, length: 24.8, x: 0.75, z: 17.0 },
        { width: 20.0, length: 0.06, x: -9.2, z: 4.6 },
        { width: 20.0, length: 0.06, x: -9.2, z: 29.4 },
        { width: 0.06, length: 24.8, x: -9.2, z: 17.0 },
        { width: 20.0, length: 0.06, x: -9.2, z: 17.0 },
    ].forEach((line, index) => {
        box(THREE, exterior, [line.width, 0.025, line.length], courtLine, [line.x, 17.47, line.z], `Roof court line ${index + 1}`);
    });
    [-19.15, 0.75].forEach((x, index) => {
        box(THREE, exterior, [0.09, 2.4, 0.09], materials.darkMetal, [x, 18.7, 17.0], `Roof court net post ${index + 1}`);
    });
    box(THREE, exterior, [0.04, 1.35, 19.9], materials.glassLight, [-9.2, 18.0, 17.0], 'Roof court net');
    addFrontText(THREE, exterior, 'VOLLEYBALL COURT', [1.0, 17.9, 17.0], [7.5, 0.7], { fontSize: 75, color: '#f9f8ec' });

    // The roof plan includes a large atrium opening with seating and open event space.
    box(THREE, exterior, [13.4, 0.06, 20.8], materials.tunnel, [4.2, 17.43, -4.3], 'Open-to-below atrium');
    const railSurface = material(THREE, '#566264', { metalness: 0.35, roughness: 0.58 });
    [
        { dimensions: [0.09, 1.0, 20.8], position: [-2.55, 17.95, -4.3] },
        { dimensions: [0.09, 1.0, 20.8], position: [10.95, 17.95, -4.3] },
        { dimensions: [13.4, 1.0, 0.09], position: [4.2, 17.95, -14.7] },
        { dimensions: [13.4, 1.0, 0.09], position: [4.2, 17.95, 6.1] },
    ].forEach((edge, index) => {
        box(THREE, exterior, edge.dimensions, railSurface, edge.position, `Atrium guardrail ${index + 1}`);
    });
    for (let row = 0; row < 4; row += 1) {
        box(THREE, exterior, [0.75, 0.38, 8.8], materials.structure, [5.9 + row * 0.95, 17.68 + row * 0.12, -4.3], `Atrium seating row ${row + 1}`);
    }
    box(THREE, exterior, [12.5, 0.08, 9.0], materials.roof, [-8.2, 17.48, -14.0], 'Open roof-deck event space');
    box(THREE, exterior, [5.4, 1.0, 6.0], materials.paleConcrete, [15.0, 18.05, -22.0], 'Roof mechanical room');
    box(THREE, exterior, [5.2, 1.0, 6.2], materials.paleConcrete, [-15.5, 18.05, 26.0], 'Roof stair and service lobby');
    addFrontText(THREE, exterior, 'ATRIUM', [11.25, 18.35, -4.3], [4.0, 0.55], { fontSize: 68, color: '#e9ece7' });
    addStudyPergola(THREE, exterior, materials);

    // Rooftop plant follows the supplied roof-deck plan: existing and additional ACUs.
    const roofUnits = [
        { x: 14.0, z: 11.0, width: 2.2, depth: 2.1, label: 'Additional 7.5 TR ACU' },
        { x: 14.0, z: 2.0, width: 2.2, depth: 2.1, label: 'Additional 7.5 TR ACU' },
        { x: 14.0, z: -7.0, width: 2.2, depth: 2.1, label: 'Additional 7.5 TR ACU' },
        { x: 17.0, z: -12.0, width: 2.2, depth: 2.1, label: 'Existing 6 HP ACU' },
        { x: 17.0, z: -5.0, width: 2.2, depth: 2.1, label: 'Existing 6 HP ACU' },
        { x: 17.0, z: -16.0, width: 2.2, depth: 2.1, label: 'Additional 7.5 TR ACU' },
    ];
    roofUnits.forEach((unit, index) => {
        box(THREE, exterior, [unit.width, 1.35, unit.depth], materials.rooftopMetal, [unit.x, 18.05, unit.z], `${unit.label} ${index + 1}`);
        for (let vent = 0; vent < 5; vent += 1) {
            box(THREE, exterior, [0.05, 0.78, unit.depth * 0.72], materials.darkMetal, [unit.x + unit.width * 0.52, 18.08, unit.z - unit.depth * 0.32 + vent * unit.depth * 0.16], `Roof unit ${index + 1} vent ${vent + 1}`);
        }
    });
    [-25, -10, 7, 17].forEach((z, index) => {
        box(THREE, exterior, [0.65, 0.7, 0.65], materials.rooftopMetal, [-0.1, 18.0, z], `Roof vent ${index + 1}`);
    });

    // Recessed entrance stair, narrow nosings, and a pair of low planters.
    for (let step = 0; step < 6; step += 1) {
        box(THREE, exterior, [0.32, 0.14, 4.0], materials.roof, [FRONT_X + 1.0 + step * 0.32, 0.16 + step * 0.14, 2.55], `Entry stair tread ${step + 1}`);
    }
    [-1.1, 6.3].forEach((z, index) => {
        box(THREE, exterior, [1.25, 0.56, 1.4], materials.planter, [FRONT_X + 1.1, 0.2, z], `Entry planter ${index + 1}`);
        const shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(0.52, 1), materials.foliage);
        shrub.position.set(FRONT_X + 1.1, 0.72, z);
        shrub.scale.set(1, 0.75, 1.1);
        shrub.name = `Entry shrub ${index + 1}`;
        exterior.add(shrub);
    });

    addFrontText(THREE, exterior, 'NAVOTAS POLYTECHNIC COLLEGE', [FRONT_X + 0.56, 16.2, 7.0], [25.6, 1.8]);
    addFrontText(THREE, exterior, 'MAIN ENTRANCE', [FRONT_X + 0.78, 4.9, 2.5], [5.2, 0.48], { fontSize: 60, color: '#f7f6ee' });

    const sealCanvas = document.createElement('canvas');
    sealCanvas.width = 512;
    sealCanvas.height = 512;
    const sealContext = sealCanvas.getContext('2d');
    const sealTexture = new THREE.CanvasTexture(sealCanvas);
    sealTexture.colorSpace = THREE.SRGBColorSpace;
    const sealImage = new Image();
    sealImage.onload = () => {
        sealContext.clearRect(0, 0, sealCanvas.width, sealCanvas.height);
        sealContext.save();
        sealContext.beginPath();
        sealContext.arc(256, 256, 251, 0, Math.PI * 2);
        sealContext.clip();
        sealContext.drawImage(sealImage, 0, 0, sealCanvas.width, sealCanvas.height);
        sealContext.restore();
        sealTexture.needsUpdate = true;
    };
    sealImage.src = sealUrl;
    const seal = new THREE.Mesh(
        new THREE.PlaneGeometry(3.7, 3.7),
        new THREE.MeshBasicMaterial({ map: sealTexture, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    );
    seal.rotation.y = Math.PI / 2;
    seal.position.set(FRONT_X + 0.5, 11.4, 16.0);
    seal.name = 'Navotas Polytechnic College seal';
    seal.renderOrder = 5;
    exterior.add(seal);

    return exterior;
}
