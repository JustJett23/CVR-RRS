import {
    buildCampusEmail,
    cropStudentCardPortrait,
    extractStudentCardBackDetails,
    extractStudentCardFrontDetails,
    initStudentIdScanner,
    setStudentIdScannerStatus,
} from './student-id-scanner.js';
import { qrCodeSvg } from './qr-code.js';

async function parseJsonResponse(response, { allowAuthenticationErrors = false } = {}) {
    const body = await response.text();

    try {
        const payload = body ? JSON.parse(body) : {};
        if (!allowAuthenticationErrors && (response.status === 401 || response.status === 419)) {
            throw new Error('Your session may have expired. Refresh the page and sign in again.');
        }

        return payload;
    } catch {
        if (response.redirected || response.status === 401 || response.status === 419) {
            throw new Error('Your session may have expired. Refresh the page and sign in again.');
        }

        if (/^\s*<(?:!doctype\s+html|html|\?xml)/i.test(body)) {
            throw new Error(`The server returned a web page instead of data (HTTP ${response.status}). Refresh the page and try again.`);
        }

        throw new Error(`The server returned unreadable data (HTTP ${response.status}). Try again in a moment.`);
    }
}

function routeWithRecordId(routeTemplate, recordId) {
    return routeTemplate.replace('__record__', encodeURIComponent(String(recordId)));
}

async function shareDirectionsLink(url, title, onCopied = () => {}) {
    if (!url) return;

    if (navigator.share) {
        try {
            await navigator.share({ title, text: 'Directions to an approved NPC room reservation.', url });
            return;
        } catch (error) {
            if (error.name === 'AbortError') return;
        }
    }

    try {
        await navigator.clipboard.writeText(url);
        onCopied();
    } catch {
        window.prompt('Copy this directions link to share it:', url);
    }
}

function createShareDirectionsButton(url, title, className) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = 'Share directions';
    button.addEventListener('click', () => shareDirectionsLink(url, title));

    return button;
}

const viewer = document.querySelector('#floor-plan');
const mapStage = document.querySelector('#map-stage');
const floorPlanStatus = document.querySelector('#floor-plan-status');
const shouldRenderFloorPlan = Boolean(viewer && mapStage);
const cveLoader = document.querySelector('[data-cve-loader]');
const cveLoaderMessage = cveLoader?.querySelector('[data-cve-loader-message]');
const landingOrbit = document.querySelector('.landing-orbit');

function setFloorPlanStatus(state, message) {
    if (!floorPlanStatus) return;
    floorPlanStatus.dataset.state = state;
    floorPlanStatus.textContent = message;
}

const signInQr = document.querySelector('[data-sign-in-qr]');
const signInQrDownload = document.querySelector('[data-sign-in-qr-download]');
if (signInQr && signInQrDownload) {
    try {
        const svgMarkup = qrCodeSvg(signInQr.dataset.value);
        signInQr.innerHTML = svgMarkup;
        signInQrDownload.addEventListener('click', () => {
            const image = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
            const imageUrl = URL.createObjectURL(image);
            const link = document.createElement('a');
            link.href = imageUrl;
            link.download = 'campus-venue-engine-sign-in-qr.svg';
            document.body.append(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(imageUrl), 1000);
        });
    } catch {
        signInQr.textContent = 'The sign-in QR could not be created. Reload the page and try again.';
        signInQrDownload.disabled = true;
    }
}

const profilePhotoDialog = document.querySelector('[data-profile-photo-dialog]');
const profilePhotoOpen = document.querySelector('[data-profile-photo-open]');
const profilePhotoClose = document.querySelector('[data-profile-photo-close]');
const profilePhotoChoose = document.querySelector('[data-profile-photo-choose]');
const profilePhotoInput = document.querySelector('[data-profile-photo-input]');
const profilePhotoSave = document.querySelector('[data-profile-photo-save]');

profilePhotoOpen?.addEventListener('click', () => profilePhotoDialog?.showModal());
profilePhotoClose?.addEventListener('click', () => profilePhotoDialog?.close());
profilePhotoChoose?.addEventListener('click', () => profilePhotoInput?.click());
profilePhotoInput?.addEventListener('change', () => {
    if (profilePhotoInput.files?.length) {
        profilePhotoSave.hidden = false;
    }
});

if (landingOrbit) {
    [
        ['.orbit-track-people', 20],
        ['.orbit-track-rooms', 36],
        ['.orbit-track-time', 60],
    ].forEach(([selector, seconds]) => {
        const track = landingOrbit.querySelector(selector);
        const node = track?.querySelector('.orbit-node');
        const delay = `${-(Math.random() * seconds)}s`;
        track?.style.setProperty('animation-delay', delay);
        node?.style.setProperty('animation-delay', delay);
    });
}

const chatbotForm = document.querySelector('[data-chatbot-form]');
const chatbotMessages = document.querySelector('.chatbot-messages');
const chatbotWelcome = chatbotMessages?.querySelector('[data-chatbot-welcome]');
const chatbotGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'Good morning';
    if (hour >= 12 && hour < 17) return 'Good afternoon';
    return 'Good evening';
};

const chatbotIntroduction = () => `${chatbotGreeting()}, ${chatbotMessages?.dataset.greetingName || 'there'}! I can answer general questions about room reservations, availability, equipment requests, profiles, settings, and notifications. I can also take you to the right page. I can’t access private account records.`;
const chatbotGreetingReply = () => `${chatbotGreeting()}, ${chatbotMessages?.dataset.greetingName || 'there'}! What can I help you with?`;

if (chatbotWelcome) chatbotWelcome.textContent = chatbotIntroduction();

chatbotForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = chatbotForm.elements.question;
    const question = input.value.trim();
    if (!question || !chatbotMessages) return;
    const prompt = document.createElement('p');
    prompt.className = 'chatbot-message is-user';
    prompt.textContent = question;
    const answer = document.createElement('div');
    answer.className = 'chatbot-message chatbot-answer';
    const answerCopy = document.createElement('p');
    answerCopy.className = 'chatbot-answer-copy';
    answerCopy.textContent = 'Preparing a safe answer…';
    answer.append(answerCopy);
    chatbotMessages.append(prompt, answer);
    input.value = '';
    const submitButton = chatbotForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;

    if (/^(hello|hi|hey|good morning|good afternoon|good evening)[!.?\s]*$/i.test(question)) {
        answerCopy.textContent = chatbotGreetingReply();
        submitButton.disabled = false;
        input.focus();
        return;
    }

    try {
        const response = await fetch(chatbotForm.dataset.endpoint, {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.content ?? '',
            },
            body: JSON.stringify({ question }),
        });
        const result = await parseJsonResponse(response);
        if (!response.ok) throw new Error(result.message || 'The help service is unavailable. Try again.');

        answerCopy.textContent = result.answer;
        if (Array.isArray(result.links) && result.links.length) {
            const links = document.createElement('div');
            links.className = 'chatbot-links';
            links.setAttribute('role', 'group');
            links.setAttribute('aria-label', 'Related pages');
            result.links.forEach(({ label, url }) => {
                const link = document.createElement('a');
                link.href = url;
                link.className = 'chatbot-route-link';
                link.textContent = `Open ${label}`;
                links.append(link);
            });
            answer.append(links);
        }
    } catch (error) {
        answerCopy.textContent = error instanceof Error ? error.message : 'The help service is unavailable. Try again.';
        answer.classList.add('is-error');
    } finally {
        submitButton.disabled = false;
        input.focus();
    }
});

function startStudentFloorPlan() {
    if (!viewer || !mapStage) return;

    setFloorPlanStatus('loading', 'Loading the 2F model…');
    showCveLoader('Preparing the interactive floor plan…');
    Promise.all([
        import('three'),
        import('./npc-floor-plan.js'),
        import('./npc-exterior.js'),
    ]).then(([THREE, { createNpcFloor, createNpcFloor2D, ROOM_STATUS_PRESENTATION, updateNpcFloorRoomSelection }, { createNpcExterior }]) => {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f3f5f7');
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 5000);
    const cameraTarget = new THREE.Vector3(0, 0, 0);
    let cameraAzimuthAngle = Math.PI / 4;
    let cameraPolarAngle = 1;
    const cameraDirection = new THREE.Vector3();
    const updateCameraDirection = () => {
        cameraDirection.set(
            Math.sin(cameraPolarAngle) * Math.sin(cameraAzimuthAngle),
            Math.cos(cameraPolarAngle),
            Math.sin(cameraPolarAngle) * Math.cos(cameraAzimuthAngle),
        ).normalize();
    };
    updateCameraDirection();
    const roomRaycaster = new THREE.Raycaster();
    const pointerCoordinates = new THREE.Vector2();
    const cameraPanRight = new THREE.Vector3();
    const cameraPanUp = new THREE.Vector3();
    const cameraViewDirection = new THREE.Vector3();
    let cameraDistance = 15;
    camera.position.copy(cameraDirection).multiplyScalar(cameraDistance).add(cameraTarget);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    viewer.replaceChildren(renderer.domElement);
    renderer.domElement.setAttribute('aria-hidden', 'true');
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x737b85, 2));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(-35, 55, 40);
    scene.add(keyLight);
    const modelRoot = new THREE.Group();
    scene.add(modelRoot);
    const exteriorRoot = createNpcExterior(THREE, viewer.dataset.npcSealUrl);
    scene.add(exteriorRoot);
    const roomList = document.querySelector('#room-status-list');
    const endpoint = roomList?.dataset.endpoint;
    const upcomingList = document.querySelector('#upcoming-list');
    const scheduleDate = document.querySelector('#schedule-date');
    const roomCount = document.querySelector('#room-count');
    const roomLoadMessage = document.querySelector('#room-load-message');
    const floorDataEndpoint = viewer.dataset.floorDataEndpoint || endpoint;
    const roomDetail = document.querySelector('#room-detail');
    const statusLabels = Object.fromEntries(Object.entries(ROOM_STATUS_PRESENTATION).map(([key, status]) => [key, status.label]));
    let dragging = false;
    let lastPointer = null;
    let pointerDownPosition = null;
    let pointerMoved = false;
    let dragMode = 'rotate';
    let zoom = 1;
    let viewpointMode = '3d';
    const mapStageActions = document.querySelectorAll('[data-map-action]');
    const viewpointButton = document.querySelector('[data-map-action="viewpoint"]');
    const floorPlanViewButtons = document.querySelectorAll('[data-floor-plan-view]');
    const floorPlanViewLabel = document.querySelector('#map-floor-label');
    const mapCaptionKicker = document.querySelector('#map-caption-kicker');
    const floorPlanSubtitle = document.querySelector('#floor-plan-subtitle');
    const roomStatusLegend = document.querySelector('#room-status-legend');
    const mapDataNote = document.querySelector('#map-data-note');
    const statusFilter = document.querySelector('.map-filters .select-status');
    const mapCard = document.querySelector('.map-card');
    const mapHelp = mapStage.querySelector('.map-help');
    const databaseFloorByPlan = { '2F': '1', '3F': '2', '4F': '3', RD: '4' };
    let currentFloorView = '2F';
    let currentSceneMode = 'floor';
    let loadedFloorPlans = [];
    let renderFloorView = null;
    let currentFloorGroup = null;
    let selectedRoom = null;
    const roomAvailabilityByPlan = new Map();
    let floorCameraDistance = cameraDistance;
    let floorPlan2DView = null;
    let floorPlan2DOffset = { x: 0, y: 0 };
    let floorPlan2DRotation = 0;

    function updateFloorPlan2DTransform() {
        if (!floorPlan2DView) return;
        floorPlan2DView.style.transform = `translate(${floorPlan2DOffset.x}px, ${floorPlan2DOffset.y}px) scale(${zoom}) rotate(${floorPlan2DRotation}deg)`;
    }

    function setFloorPlan2DVisible(isVisible) {
        if (!floorPlan2DView) return;
        if (isVisible) {
            floorPlan2DView.removeAttribute('hidden');
        } else {
            floorPlan2DView.setAttribute('hidden', '');
        }
    }

    function syncFloorPlanViewMode() {
        const isTwoDimensional = viewpointMode === '2d';
        renderer.domElement.hidden = isTwoDimensional;
        setFloorPlan2DVisible(isTwoDimensional);
        if (mapHelp) mapHelp.textContent = isTwoDimensional
            ? 'Drag to pan · Scroll to zoom · Turn into 3D to rotate the model'
            : 'Drag to pan · Right-drag to rotate · Scroll to zoom';
        updateFloorPlan2DTransform();
    }

    function renderRoomRows(rooms, floor) {
        if (!roomList) return;
        roomList.replaceChildren();
        rooms.forEach((room) => {
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'room-status-row';
            row.dataset.roomId = room.id;
            const floorNumber = floor === null ? room.floor + 1 : floor + 1;
            const suffix = floorNumber === 2 ? 'nd' : (floorNumber === 3 ? 'rd' : (floorNumber === 1 ? 'st' : 'th'));
            row.setAttribute('aria-label', `${room.id}, ${room.name}, ${floorNumber}${suffix} floor, ${room.capacity} seats, ${statusLabels[room.status] || 'Unknown status'}`);

            const number = document.createElement('span');
            number.className = 'room-number';
            number.textContent = room.id;
            number.title = room.id;
            const group = document.createElement('span');
            group.className = 'room-name-group';
            const facts = document.createElement('small');
            facts.textContent = `${floorNumber}${suffix} floor · ${room.capacity} seats`;
            group.append(facts);
            const badge = document.createElement('span');
            badge.className = `status-badge ${room.status}`;
            badge.textContent = statusLabels[room.status] || 'Unknown status';
            row.append(number, group, badge);
            roomList.append(row);
        });
        if (!rooms.length) {
            const empty = document.createElement('p');
            empty.className = 'room-empty-state';
            empty.textContent = 'No rooms are available right now.';
            roomList.append(empty);
        }
        if (roomCount) roomCount.innerHTML = `${rooms.length} <small>rooms</small>`;
    }

    function renderUpcoming(items) {
        if (!upcomingList) return;
        upcomingList.replaceChildren();
        if (!items.length) {
            const empty = document.createElement('li');
            empty.className = 'upcoming-empty';
            empty.textContent = 'No upcoming reservations for this floor.';
            upcomingList.append(empty);
            if (scheduleDate) scheduleDate.textContent = 'No bookings';
            return;
        }

        if (scheduleDate) scheduleDate.textContent = `${items.length} booking${items.length === 1 ? '' : 's'}`;
        items.forEach((item, index) => {
            const starts = new Date(item.starts_at);
            const ends = new Date(item.ends_at);
            const row = document.createElement('li');
            const time = document.createElement('span');
            time.className = 'schedule-time';
            time.textContent = starts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            const track = document.createElement('span');
            track.className = 'schedule-track';
            const dot = document.createElement('i');
            dot.className = `track-dot ${index % 2 ? 'track-amber' : 'track-blue'}`;
            track.append(dot);
            const details = document.createElement('span');
            details.className = 'schedule-details';
            const title = document.createElement('strong');
            title.textContent = item.title;
            const meta = document.createElement('small');
            meta.textContent = `${item.room} · ${starts.toLocaleDateString([], { month: 'short', day: 'numeric' })} · ${starts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}–${ends.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
            details.append(title, meta);
            if (item.status === 'approved' && item.directions_url) {
                details.append(createShareDirectionsButton(item.directions_url, `${item.room} directions`, 'upcoming-share-button'));
            }
            const state = document.createElement('span');
            state.className = `reservation-state ${item.status === 'pending' ? 'is-pending' : ''}`;
            state.textContent = item.status === 'pending' ? 'Pending' : 'Approved';
            row.append(time, track, details, state);
            upcomingList.append(row);
        });

        syncAvailabilityPanelHeight();
    }

    function syncAvailabilityPanelHeight() {
        const availabilityPanel = document.querySelector('.availability-panel');
        const schedulePanel = document.querySelector('.schedule-panel');
        if (!availabilityPanel || !schedulePanel) return;

        if (window.matchMedia('(max-width: 680px)').matches) {
            availabilityPanel.style.removeProperty('--availability-panel-height');
            return;
        }

        const schedulePanelHeight = Math.ceil(schedulePanel.getBoundingClientRect().height);
        if (schedulePanelHeight > 0) {
            availabilityPanel.style.setProperty('--availability-panel-height', `${schedulePanelHeight}px`);
        }
    }

    const schedulePanel = document.querySelector('.schedule-panel');
    if (schedulePanel && 'ResizeObserver' in window) {
        new ResizeObserver(syncAvailabilityPanelHeight).observe(schedulePanel);
    }
    window.addEventListener('resize', syncAvailabilityPanelHeight);
    syncAvailabilityPanelHeight();

    function normalizeRoomMatch(value) {
        return String(value || '')
            .normalize('NFKD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLocaleLowerCase()
            .replace(/[^a-z0-9]+/g, ' ')
            .trim();
    }

    function findRoomRecord(planRoom) {
        const rooms = roomAvailabilityByPlan.get(currentFloorView) || [];
        const roomCode = normalizeRoomMatch(planRoom.roomCode);
        if (roomCode) {
            const roomByCode = rooms.find((room) => normalizeRoomMatch(room.id) === roomCode);
            if (roomByCode) return roomByCode;
        }

        const planName = normalizeRoomMatch(planRoom.name);
        if (!planName) return null;
        const exactNameMatch = rooms.find((room) => normalizeRoomMatch(room.name) === planName);
        if (exactNameMatch) return exactNameMatch;

        const partialMatches = rooms.filter((room) => {
            const databaseName = normalizeRoomMatch(room.name);
            return databaseName.length >= 5 && planName.length >= 5
                && (planName.includes(databaseName) || databaseName.includes(planName));
        });

        return partialMatches.length === 1 ? partialMatches[0] : null;
    }

    function showRoomDetail(room) {
        if (!roomDetail) return;
        document.querySelector('#detail-room-id').textContent = room.id || '—';
        document.querySelector('#detail-room-name').textContent = room.name || 'Room';
        document.querySelector('#detail-capacity').textContent = Number.isFinite(Number(room.capacity)) ? `${room.capacity} seats` : '—';
        document.querySelector('#detail-equipment').textContent = room.equipment || 'Not listed';
        document.querySelector('#detail-next').textContent = room.next || 'Not listed';
        const directionsButton = document.querySelector('#detail-share-directions');
        if (directionsButton) {
            directionsButton.hidden = !room.directionsUrl;
            directionsButton.dataset.shareUrl = room.directionsUrl || '';
            directionsButton.dataset.roomTitle = `${room.id || 'Reserved room'} directions`;
        }
        const statusElement = document.querySelector('#detail-status');
        const statusKey = Object.hasOwn(ROOM_STATUS_PRESENTATION, room.status) ? room.status : 'restricted';
        const presentation = ROOM_STATUS_PRESENTATION[statusKey];
        const icon = document.createElement('span');
        icon.className = 'detail-status-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = presentation.icon;
        const label = document.createElement('span');
        label.textContent = presentation.label;
        statusElement.className = `detail-status ${statusKey}`;
        statusElement.setAttribute('aria-label', `Status: ${presentation.label}`);
        statusElement.replaceChildren(icon, label);
        roomDetail.hidden = false;
    }

    function updateRoomSelection() {
        const statusHits = floorPlan2DView?.querySelectorAll('.floor-plan-2d-room-hitbox') || [];
        statusHits.forEach((hit) => {
            const isSelected = Boolean(selectedRoom?.key && hit.dataset.roomKey === selectedRoom.key);
            const presentation = ROOM_STATUS_PRESENTATION[selectedRoom?.status] || ROOM_STATUS_PRESENTATION.restricted;
            hit.classList.toggle('is-selected', isSelected);
            hit.style.fill = isSelected ? presentation.color : 'transparent';
            hit.style.fillOpacity = isSelected ? '0.2' : '0';
            hit.style.stroke = isSelected ? presentation.color : 'transparent';
        });

        if (!selectedRoom) {
            roomDetail?.setAttribute('hidden', '');
            updateNpcFloorRoomSelection(THREE, currentFloorGroup, null, 'restricted');
            return;
        }

        const record = findRoomRecord(selectedRoom);
        selectedRoom.status = Object.hasOwn(ROOM_STATUS_PRESENTATION, record?.status) ? record.status : 'restricted';
        showRoomDetail({
            id: record?.id || selectedRoom.roomCode || 'Restricted',
            name: record?.name || selectedRoom.name,
            capacity: record?.capacity,
            equipment: record?.equipment || 'No reservation record',
            next: record?.next || 'Not listed',
            status: selectedRoom.status,
            directionsUrl: record?.directions_url || '',
        });
        updateNpcFloorRoomSelection(THREE, currentFloorGroup, selectedRoom.key, selectedRoom.status);
        statusHits.forEach((hit) => {
            if (hit.dataset.roomKey !== selectedRoom.key) return;
            hit.style.fill = ROOM_STATUS_PRESENTATION[selectedRoom.status].color;
            hit.style.stroke = ROOM_STATUS_PRESENTATION[selectedRoom.status].color;
        });
    }

    function selectRoom(room) {
        selectedRoom = room;
        updateRoomSelection();
    }

    function clearRoomSelection() {
        selectedRoom = null;
        updateRoomSelection();
    }

    document.querySelector('#detail-share-directions')?.addEventListener('click', (event) => {
        const button = event.currentTarget;
        shareDirectionsLink(button.dataset.shareUrl, button.dataset.roomTitle || 'NPC room directions');
    });

    function roomAtPointer(event) {
        if (currentSceneMode !== 'floor' || !currentFloorGroup) return null;
        const bounds = renderer.domElement.getBoundingClientRect();
        if (bounds.width <= 0 || bounds.height <= 0) return null;
        pointerCoordinates.set(
            ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
            -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
        );
        roomRaycaster.setFromCamera(pointerCoordinates, camera);
        const intersections = roomRaycaster.intersectObjects(currentFloorGroup.userData.roomTargets || [], false);

        return intersections[0]?.object.userData.room || null;
    }

    function roomFromSvgHit(hit) {
        return {
            key: hit.dataset.roomKey,
            name: hit.dataset.roomName || 'Room',
            roomCode: hit.dataset.roomCode || '',
            type: hit.dataset.roomType || 'room',
        };
    }

    async function loadFloorData(floor, planLabel = currentFloorView) {
        if (!floorDataEndpoint) return;
        const url = new URL(floorDataEndpoint, window.location.origin);
        if (floor && floor !== 'all') url.searchParams.set('floor', floor);
        roomLoadMessage?.removeAttribute('hidden');
        if (roomLoadMessage) roomLoadMessage.textContent = 'Refreshing room availability…';
        showCveLoader('Refreshing room availability…');
        document.querySelector('.availability-panel')?.setAttribute('aria-busy', 'true');
        try {
            const response = await fetch(url, { headers: { Accept: 'application/json' } });
            if (!response.ok) throw new Error(`Floor data request failed with status ${response.status}.`);
            const payload = await parseJsonResponse(response);
            const rooms = payload.data || [];
            roomAvailabilityByPlan.set(planLabel, rooms);
            if (planLabel !== currentFloorView) return;
            renderRoomRows(rooms, floor === 'all' ? null : Number(floor));
            renderUpcoming(payload.upcoming || []);
            if (roomLoadMessage) roomLoadMessage.textContent = `${rooms.length} rooms synchronized from the database.`;
            if (selectedRoom) updateRoomSelection();
        } catch (error) {
            if (roomLoadMessage) roomLoadMessage.textContent = 'Room data could not be refreshed. Showing the last loaded state.';
        } finally {
            document.querySelector('.availability-panel')?.setAttribute('aria-busy', 'false');
            window.setTimeout(() => roomLoadMessage?.setAttribute('hidden', ''), 2400);
            hideCveLoader();
        }
    }

    function resize() {
        const bounds = viewer.getBoundingClientRect();
        camera.aspect = Math.max(bounds.width, 1) / Math.max(bounds.height, 1);
        camera.updateProjectionMatrix();
        renderer.setSize(Math.max(bounds.width, 1), Math.max(bounds.height, 1), false);
    }

    function render() {
        requestAnimationFrame(render);
        if (viewpointMode === '2d') {
            camera.up.set(0, 0, -1);
            camera.position.set(cameraTarget.x, cameraTarget.y + floorCameraDistance / zoom, cameraTarget.z + 0.01);
        } else {
            camera.up.set(0, 1, 0);
            camera.position.copy(cameraDirection).multiplyScalar(cameraDistance / zoom).add(cameraTarget);
        }
        camera.lookAt(cameraTarget);
        renderer.render(scene, camera);
    }

    function setZoom(nextZoom) {
        zoom = Math.max(0.5, Math.min(5, nextZoom));
        updateFloorPlan2DTransform();
    }

    function recenter() {
        const activeRoot = currentSceneMode === 'outside' ? exteriorRoot : modelRoot;
        activeRoot.rotation.set(0, 0, 0);
        activeRoot.scale.setScalar(1);
        cameraPolarAngle = currentSceneMode === 'outside' ? 0.82 : 1;
        cameraAzimuthAngle = currentSceneMode === 'outside' ? 1.3 : Math.PI / 4;
        updateCameraDirection();
        floorPlan2DOffset = { x: 0, y: 0 };
        floorPlan2DRotation = 0;
        setZoom(1);
        if (currentSceneMode === 'outside') {
            cameraTarget.set(
                exteriorRoot.userData.cameraTarget.x,
                exteriorRoot.userData.cameraTarget.y,
                exteriorRoot.userData.cameraTarget.z,
            );
            cameraDistance = exteriorRoot.userData.cameraDistance;
        } else {
            cameraTarget.set(0, 1.25, 0);
            cameraDistance = floorCameraDistance;
        }
    }

    function updateViewpointLabel() {
        if (!viewpointButton) return;
        const label = viewpointMode === '2d' ? 'Turn into 3D' : 'Turn into 2D';
        viewpointButton.setAttribute('aria-label', label);
        viewpointButton.setAttribute('title', label);
        viewpointButton.setAttribute('data-tooltip', label);
        viewpointButton.setAttribute('aria-pressed', String(viewpointMode === '2d'));
    }

    function updateFloorLookChrome() {
        currentSceneMode = 'floor';
        modelRoot.visible = true;
        exteriorRoot.visible = false;
        mapStage.dataset.viewMode = 'floor';
        scene.background = new THREE.Color('#f3f5f7');
        mapCard?.setAttribute('data-view-mode', 'floor');
        statusFilter?.removeAttribute('hidden');
        roomStatusLegend?.removeAttribute('hidden');
        mapDataNote?.removeAttribute('hidden');
        if (mapCaptionKicker) mapCaptionKicker.textContent = 'NPC · MAIN BUILDING · LIVE DATA';
        if (floorPlanSubtitle) floorPlanSubtitle.textContent = 'Editor floor plans · 2F, 3F, 4F, and RD';
        if (mapDataNote) mapDataNote.textContent = 'Floor views follow the NPC floor plan editor, including each floor’s blocks, walls, openings, and stair regions.';
        if (mapHelp) mapHelp.textContent = 'Drag to pan · Right-drag to rotate · Scroll to zoom';
        viewer.setAttribute('aria-label', 'Interactive NPC floor plan, shown in 3D. Choose 2F, 3F, 4F, or RD and switch to 2D from the view toggle.');
        if (viewpointButton) viewpointButton.hidden = false;
        viewpointMode = '3d';
        cameraAzimuthAngle = Math.PI / 4;
        cameraPolarAngle = 1;
        updateCameraDirection();
        updateViewpointLabel();
        syncFloorPlanViewMode();
    }

    function showOutsideLook() {
        currentSceneMode = 'outside';
        modelRoot.visible = false;
        exteriorRoot.visible = true;
        exteriorRoot.rotation.set(0, 0, 0);
        mapStage.dataset.viewMode = 'outside';
        scene.background = new THREE.Color('#83c6e3');
        mapCard?.setAttribute('data-view-mode', 'outside');
        statusFilter?.setAttribute('hidden', '');
        roomStatusLegend?.setAttribute('hidden', '');
        if (mapDataNote) {
            mapDataNote.textContent = '3D campus view: gymnasium, atrium, volleyball court, deck study area, roof deck, sunshade louvers, entrance, flag pole, main gate, paired parking tunnels, and grounds.';
            mapDataNote.removeAttribute('hidden');
        }
        if (mapCaptionKicker) mapCaptionKicker.textContent = 'NPC · MAIN BUILDING · OUTSIDE LOOK';
        if (floorPlanSubtitle) floorPlanSubtitle.textContent = 'Aerial 3D campus model · Roof deck and grounds';
        if (floorPlanViewLabel) floorPlanViewLabel.textContent = 'OUTSIDE LOOK';
        if (mapHelp) mapHelp.textContent = 'Drag to orbit · Scroll to zoom';
        viewer.setAttribute('aria-label', 'Interactive 3D outside look of Navotas Polytechnic College. Drag to orbit and scroll to zoom.');
        if (viewpointButton) viewpointButton.hidden = true;

        viewpointMode = '3d';
        floorPlan2DOffset = { x: 0, y: 0 };
        floorPlan2DRotation = 0;
        setZoom(1);
        cameraAzimuthAngle = 1.3;
        cameraPolarAngle = 0.82;
        updateCameraDirection();
        cameraTarget.set(
            exteriorRoot.userData.cameraTarget.x,
            exteriorRoot.userData.cameraTarget.y,
            exteriorRoot.userData.cameraTarget.z,
        );
        cameraDistance = exteriorRoot.userData.cameraDistance;
        camera.near = 0.1;
        camera.far = 1000;
        camera.updateProjectionMatrix();
        updateViewpointLabel();
        syncFloorPlanViewMode();
        setFloorPlanStatus('loaded', 'Outside look ready · 3D exterior model');
    }

    floorPlanViewButtons.forEach((button) => {
        button.addEventListener('click', () => {
            clearRoomSelection();
            if (button.dataset.floorPlanView === 'outside') {
                floorPlanViewButtons.forEach((floorButton) => {
                    floorButton.setAttribute('aria-pressed', String(floorButton === button));
                });
                showOutsideLook();
                return;
            }

            if (currentSceneMode === 'outside') {
                updateFloorLookChrome();
            }
            currentFloorView = button.dataset.floorPlanView || '2F';
            floorPlanViewButtons.forEach((floorButton) => {
                floorButton.setAttribute('aria-pressed', String(floorButton === button));
            });
            if (floorPlanViewLabel) {
                floorPlanViewLabel.textContent = currentFloorView === '2F'
                    ? '2ND FLOOR · 2F'
                    : `FLOOR ${currentFloorView}`;
            }
            renderFloorView?.(currentFloorView);
            loadFloorData(databaseFloorByPlan[currentFloorView] || '1', currentFloorView);
        });
    });

    async function toggleFullscreen() {
        if (document.fullscreenElement) {
            await document.exitFullscreen();
            return;
        }

        await mapStage.requestFullscreen?.();
    }

    mapStageActions.forEach((button) => {
        button.addEventListener('click', async () => {
            switch (button.dataset.mapAction) {
                case 'zoom-in':
                    setZoom(zoom * 1.35);
                    break;
                case 'zoom-out':
                    setZoom(zoom / 1.35);
                    break;
                case 'center':
                    recenter();
                    break;
                case 'rotate':
                    if (viewpointMode === '2d') {
                        floorPlan2DRotation += 45;
                        updateFloorPlan2DTransform();
                    } else {
                        const activeRoot = currentSceneMode === 'outside' ? exteriorRoot : modelRoot;
                        activeRoot.rotation.y += Math.PI / 4;
                    }
                    break;
                case 'viewpoint':
                    viewpointMode = viewpointMode === '2d' ? '3d' : '2d';
                    if (viewpointMode === '2d') {
                        modelRoot.rotation.set(0, 0, 0);
                        floorPlan2DOffset = { x: 0, y: 0 };
                        floorPlan2DRotation = 0;
                        setZoom(1);
                    } else {
                        camera.up.set(0, 1, 0);
                    }
                    updateViewpointLabel();
                    syncFloorPlanViewMode();
                    setFloorPlanStatus('loaded', (viewpointMode === '2d' ? '2D plan loaded · ' : '3D model loaded · ') + currentFloorView + ' · ' + (modelRoot.children[0]?.userData.roomCount ?? 0) + ' rooms');
                    break;
                case 'fullscreen':
                    await toggleFullscreen();
                    resize();
                    break;
            }
        });
    });
    updateViewpointLabel();
    const floorSources = [
        { label: '2F', floorKey: '2F', url: viewer.dataset.floorPlanJsonUrl },
        { label: '3F', floorKey: '2F', url: viewer.dataset.thirdFloorPlanJsonUrl },
        { label: '4F', floorKey: '2F', url: viewer.dataset.fourthFloorPlanJsonUrl },
        { label: 'RD', floorKey: '2F', url: viewer.dataset.roofDeckPlanJsonUrl },
    ];
    Promise.all(floorSources.map(async (source) => {
        if (!source.url) {
            throw new Error('The ' + source.label + ' floor-plan URL is missing.');
        }
        const response = await fetch(source.url, { headers: { Accept: 'application/json' } });
        if (!response.ok) {
            throw new Error('The ' + source.label + ' floor-plan data could not be loaded (HTTP ' + response.status + ').');
        }
        const planData = await response.json();
        const floor = planData.floors?.[source.floorKey];
        if (!floor) {
            throw new Error('The ' + source.floorKey + ' floor data is missing from the ' + source.label + ' JSON file.');
        }
        return { ...source, plan: { ...planData, floor, floorLabel: source.label } };
    })).then((plans) => {
        loadedFloorPlans = plans;
        renderFloorView = (view) => {
            modelRoot.traverse((object) => {
                object.geometry?.dispose();
                if (Array.isArray(object.material)) {
                    object.material.forEach((material) => {
                        material.map?.dispose();
                        material.dispose();
                    });
                } else {
                    object.material?.map?.dispose();
                    object.material?.dispose();
                }
            });
            modelRoot.clear();

            const selectedPlan = loadedFloorPlans.find(({ label }) => label === view);
            if (!selectedPlan) {
                throw new Error('The ' + view + ' floor-plan data was not found.');
            }
            const { label, plan } = selectedPlan;
            const width = plan.floor.colWidths.reduce((total, value) => total + Number(value || 0), 0);
            const depth = plan.floor.rowHeights.reduce((total, value) => total + Number(value || 0), 0);
            if (width <= 0 || depth <= 0) {
                throw new Error('The ' + label + ' floor-plan grid dimensions are invalid.');
            }

            modelRoot.rotation.set(0, 0, 0);
            modelRoot.scale.setScalar(1);
            const floorGroup = createNpcFloor(THREE, plan.floor, plan.floorLabel || label);
            floorGroup.position.set(-width / 2, 0, -depth / 2);
            modelRoot.add(floorGroup);
            currentFloorGroup = floorGroup;
            floorPlan2DView?.remove();
            floorPlan2DView = createNpcFloor2D(plan.floor, plan.floorLabel || label);
            floorPlan2DView.addEventListener('click', (event) => {
                const hit = event.target.closest?.('.floor-plan-2d-room-hitbox');
                if (hit) selectRoom(roomFromSvgHit(hit));
            });
            floorPlan2DView.addEventListener('keydown', (event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                const hit = event.target.closest?.('.floor-plan-2d-room-hitbox');
                if (!hit) return;
                event.preventDefault();
                selectRoom(roomFromSvgHit(hit));
            });
            setFloorPlan2DVisible(viewpointMode === '2d');
            viewer.append(floorPlan2DView);
            floorPlan2DOffset = { x: 0, y: 0 };
            floorPlan2DRotation = 0;
            cameraTarget.set(0, 1.25, 0);
            floorCameraDistance = Math.hypot(width, depth) * 1.45;
            cameraDistance = floorCameraDistance;
            setZoom(1);
            camera.position.copy(cameraDirection).multiplyScalar(cameraDistance).add(cameraTarget);
            camera.near = 0.1;
            camera.far = Math.max(5000, cameraDistance * 8);
            camera.updateProjectionMatrix();
            updateFloorPlan2DTransform();

            setFloorPlanStatus('loaded', (viewpointMode === '2d' ? '2D plan loaded · ' : '3D model loaded · ') + label + ' · ' + floorGroup.userData.roomCount + ' rooms');
        };
        renderFloorView(currentFloorView);
    }).catch((error) => {
        console.error('The NPC floor plans could not be rendered.', error);
        const message = error instanceof Error ? error.message : 'The NPC floor plans could not be loaded.';
        setFloorPlanStatus('error', 'Model load failed · ' + message);
    }).finally(() => {
        hideCveLoader();
        loadFloorData(databaseFloorByPlan[currentFloorView] || '1');
    });
    viewer.addEventListener('pointerdown', (event) => {
        dragging = true;
        lastPointer = { x: event.clientX, y: event.clientY };
        pointerDownPosition = { x: event.clientX, y: event.clientY };
        pointerMoved = false;
        dragMode = currentSceneMode === 'outside' || (event.button === 2 && !event.shiftKey && !event.ctrlKey) ? 'rotate' : 'pan';
        viewer.setPointerCapture(event.pointerId);
    });
    viewer.addEventListener('pointermove', (event) => {
        if (!dragging || !lastPointer) {
            if (viewpointMode === '3d') viewer.style.cursor = roomAtPointer(event) ? 'pointer' : '';
            return;
        }
        if (pointerDownPosition && Math.hypot(event.clientX - pointerDownPosition.x, event.clientY - pointerDownPosition.y) > 5) {
            pointerMoved = true;
        }
        if (viewpointMode === '2d') {
            floorPlan2DOffset.x += event.clientX - lastPointer.x;
            floorPlan2DOffset.y += event.clientY - lastPointer.y;
            lastPointer = { x: event.clientX, y: event.clientY };
            updateFloorPlan2DTransform();
            return;
        }
        const panGesture = dragMode === 'pan' || event.shiftKey || event.ctrlKey;
        if (panGesture) {
            const deltaX = event.clientX - lastPointer.x;
            const deltaY = event.clientY - lastPointer.y;
            const viewerHeight = Math.max(viewer.getBoundingClientRect().height, 1);
            const viewDistance = camera.position.distanceTo(cameraTarget);
            const worldUnitsPerPixel = 2 * viewDistance * Math.tan(camera.fov * Math.PI / 360) / viewerHeight;
            cameraViewDirection.copy(cameraDirection).negate();
            cameraPanRight.crossVectors(cameraViewDirection, camera.up).normalize();
            cameraPanUp.crossVectors(cameraPanRight, cameraViewDirection).normalize();
            cameraTarget.addScaledVector(cameraPanRight, -deltaX * worldUnitsPerPixel);
            cameraTarget.addScaledVector(cameraPanUp, deltaY * worldUnitsPerPixel);
            lastPointer = { x: event.clientX, y: event.clientY };
            return;
        }
        const activeRoot = currentSceneMode === 'outside' ? exteriorRoot : modelRoot;
        activeRoot.rotation.y += (event.clientX - lastPointer.x) * 0.008;
        cameraPolarAngle = Math.max(0.25, Math.min(1.45, cameraPolarAngle + (event.clientY - lastPointer.y) * 0.006));
        updateCameraDirection();
        lastPointer = { x: event.clientX, y: event.clientY };
    });
    viewer.addEventListener('pointerup', (event) => {
        if (!pointerMoved && currentSceneMode === 'floor' && viewpointMode === '3d' && event.button === 0) {
            const room = roomAtPointer(event);
            if (room) selectRoom(room);
        } else if (!pointerMoved && viewpointMode === '2d') {
            const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest?.('.floor-plan-2d-room-hitbox');
            if (hit) selectRoom(roomFromSvgHit(hit));
        }
        dragging = false;
        lastPointer = null;
        pointerDownPosition = null;
        viewer.style.cursor = '';
        if (viewer.hasPointerCapture(event.pointerId)) viewer.releasePointerCapture(event.pointerId);
    });
    viewer.addEventListener('pointercancel', () => {
        dragging = false;
        lastPointer = null;
        pointerDownPosition = null;
        pointerMoved = false;
        viewer.style.cursor = '';
    });
    viewer.addEventListener('contextmenu', (event) => event.preventDefault());
    viewer.addEventListener('wheel', (event) => { event.preventDefault(); setZoom(zoom * (event.deltaY < 0 ? 1.12 : 0.89)); }, { passive: false });
    roomList?.addEventListener('click', (event) => {
        const row = event.target.closest('[data-room-id]');
        if (!row) return;
        const roomCode = row.dataset.roomId;
        const roomName = row.querySelector('strong')?.textContent || roomCode;
        const selectableRooms = currentFloorGroup?.userData.selectableRooms || [];
        const room = selectableRooms.find((candidate) => (
            normalizeRoomMatch(candidate.roomCode) === normalizeRoomMatch(roomCode)
        )) || (() => {
            const nameMatches = selectableRooms.filter((candidate) => (
                normalizeRoomMatch(candidate.name) === normalizeRoomMatch(roomName)
            ));

            return nameMatches.length === 1 ? nameMatches[0] : null;
        })();
        const roomRecord = (roomAvailabilityByPlan.get(currentFloorView) || []).find((candidate) => (
            normalizeRoomMatch(candidate.id) === normalizeRoomMatch(roomCode)
        ));
        if (room) {
            selectRoom(room);
        } else {
            selectRoom({ key: '', name: roomName, roomCode, status: roomRecord?.status || 'restricted' });
        }
    });
    document.querySelector('#close-room-detail')?.addEventListener('click', clearRoomSelection);
    new ResizeObserver(resize).observe(viewer);
    resize();
    render();
}).catch(() => {
        setFloorPlanStatus('error', 'The interactive floor plan could not be started. Refresh the page and try again.');
        hideCveLoader();
    });
}

if (shouldRenderFloorPlan) {
    if (typeof IntersectionObserver === 'undefined') {
        startStudentFloorPlan();
    } else {
        const floorPlanObserver = new IntersectionObserver((entries, observer) => {
            if (!entries.some((entry) => entry.isIntersecting)) return;

            observer.disconnect();
            startStudentFloorPlan();
        }, { rootMargin: '80px 0px' });

        floorPlanObserver.observe(viewer);
    }
}

const yieldToBrowser = () => new Promise((resolve) => window.requestAnimationFrame(() => resolve()));

function withTimeout(promise, timeoutMs, message) {
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = window.setTimeout(() => reject(new Error(message)), timeoutMs);
    });

    return Promise.race([promise, timeout]).finally(() => window.clearTimeout(timer));
}

function showCveLoader(message = 'Working on it…') {
    if (!cveLoader) return;
    if (cveLoaderMessage) cveLoaderMessage.textContent = message;
    cveLoader.hidden = false;
}

function hideCveLoader() {
    if (cveLoader) cveLoader.hidden = true;
}

document.querySelectorAll('[data-loading-form]').forEach((form) => {
    form.addEventListener('submit', () => {
        showCveLoader(form.dataset.loadingMessage || 'Validating your request…');
        form.querySelector('button[type="submit"]')?.setAttribute('disabled', 'disabled');
    });
});

document.addEventListener('click', (event) => {
    const action = event.target.closest('a, button, summary');
    if (!action || action.disabled || action.getAttribute('aria-disabled') === 'true') return;

    action.classList.add('cve-action-pulse');
    window.setTimeout(() => action.classList.remove('cve-action-pulse'), 180);

    const link = action.closest('a');
    const isNavigation = link
        && link.href
        && link.origin === window.location.origin
        && !link.hasAttribute('download')
        && link.target !== '_blank'
        && !link.href.includes('#')
        && !action.matches('[data-no-loader]');
    const isExplicitAction = action.matches('[data-loading-action]');
    if (isNavigation || isExplicitAction) {
        showCveLoader(action.dataset.loadingMessage || (isNavigation ? 'Opening the next page…' : 'Working on it…'));
    }
});

const reservationForm = document.querySelector('[data-reservation-form]');

reservationForm?.elements.starts_at?.addEventListener('input', (event) => {
    const endsAt = reservationForm.elements.ends_at;
    if (endsAt.dataset.userEdited === 'true' || !event.currentTarget.value) return;

    const durationMinutes = Number.parseInt(reservationForm.dataset.defaultDuration || '120', 10);
    const startsAt = new Date(event.currentTarget.value);
    if (Number.isNaN(startsAt.getTime()) || !Number.isFinite(durationMinutes)) return;

    const proposedEnd = new Date(startsAt.getTime() + durationMinutes * 60_000);
    endsAt.value = new Date(proposedEnd.getTime() - proposedEnd.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
});

reservationForm?.elements.ends_at?.addEventListener('input', () => {
    reservationForm.elements.ends_at.dataset.userEdited = 'true';
});

const studentIdScanner = document.querySelector('[data-student-id-scanner]');
let studentIdScannerController = null;
const registrationPrefillStorageKey = 'npc-registration-prefill';
const registrationRetryDraftStorageKey = 'npc-registration-retry-draft';

if (studentIdScanner) {
    const studentNumberInput = studentIdScanner.querySelector('[data-student-id-number]');
    const studentNumberDisplay = studentIdScanner.querySelector('[data-student-id-number-display]');
    const studentIdStatus = studentIdScanner.querySelector('[data-student-id-status]');
    const studentNumberReadout = studentIdScanner.querySelector('[data-student-id-number-readout]');
    const continueButton = studentIdScanner.querySelector('[data-student-id-continue]');
    const studentIdForm = document.querySelector('#student-id-form');
    const accountResolveForm = studentIdScanner.querySelector('[data-scanner-account-resolve]');
    const passwordlessSendForm = studentIdScanner.querySelector('[data-scanner-passwordless-send]');
    let isResolvingAccount = false;
    let accountResolutionComplete = false;
    let accountResolveFailed = false;
    let registrationNavigationAllowed = false;
    const registrationPrefill = {
        fullName: '',
        course: '',
        email: '',
        contactNumber: '',
        emergencyContact: '',
        portraitData: '',
        frontScanned: false,
        backScanned: false,
    };
    const updateContinueButton = () => {
        studentIdScanner.querySelectorAll('[data-student-id-step]').forEach((step) => {
            const side = step.dataset.studentIdStep;
            const isComplete = registrationPrefill[side === 'front' ? 'frontScanned' : 'backScanned'];
            step.classList.toggle('is-complete', isComplete);
            const index = step.querySelector('[data-student-id-step-index]');
            const state = step.querySelector('[data-student-id-step-state]');
            if (index) {
                index.textContent = isComplete ? '✓' : (side === 'front' ? '1' : '2');
            }
            if (state) {
                state.textContent = isComplete ? 'Complete' : 'Required';
            }
        });

        if (continueButton) {
            continueButton.disabled = !(
                studentNumberInput?.value
                && registrationPrefill.fullName
                && registrationPrefill.frontScanned
                && registrationPrefill.backScanned
                && !isResolvingAccount
                && !accountResolutionComplete
            );
            continueButton.firstChild.textContent = isResolvingAccount
                ? 'Checking account… '
                : accountResolveFailed
                    ? 'Try account check again '
                    : 'Continue securely ';
        }
    };

    const readScannerResponse = async (response) => {
        if (response.redirected) {
            const redirectUrl = new URL(response.url, window.location.href);
            if (redirectUrl.origin === window.location.origin) {
                window.location.assign(redirectUrl.href);
                return null;
            }
        }

        const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
        if (!contentType.includes('json')) {
            throw new Error(`unexpected-response:${response.status}`);
        }

        return response.json();
    };

    const openSignInVerificationPage = (next) => {
        if (typeof next !== 'string') {
            return false;
        }

        const verificationUrl = new URL(next, window.location.href);
        if (verificationUrl.origin !== window.location.origin) {
            return false;
        }

        window.location.assign(verificationUrl.href);
        return true;
    };

    const scannerResponseErrorMessage = (error, networkMessage) => {
        const statusCode = error instanceof Error
            ? error.message.match(/^unexpected-response:(\d{3})$/)?.[1]
            : null;

        if (!statusCode) {
            return networkMessage;
        }
        if (statusCode === '419') {
            return 'Your session expired. Refresh this page and scan again.';
        }
        if (Number(statusCode) >= 500) {
            return `The server returned an error (${statusCode}). Your scans are still here; try again in a moment.`;
        }

        return `The server returned an unexpected response (${statusCode}). Refresh the page and try again.`;
    };

    const sendAccountQrCode = async (accountQrId) => {
        const identifierInput = passwordlessSendForm?.querySelector('[data-scanner-passwordless-identifier]');
        if (!passwordlessSendForm || !identifierInput) {
            setStudentIdScannerStatus(studentIdStatus, 'Account sign-in is unavailable. Use Quick sign-in instead.', 'error');
            return;
        }

        identifierInput.value = accountQrId;
        setStudentIdScannerStatus(studentIdStatus, 'Checking the account QR and sending a one-time code…');

        try {
            const response = await fetch(passwordlessSendForm.action, {
                method: 'POST',
                headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
                body: new FormData(passwordlessSendForm),
                credentials: 'same-origin',
            });
            const result = await readScannerResponse(response);
            if (!result) {
                return;
            }

            if (response.ok && result.action === 'verify') {
                if (!openSignInVerificationPage(result.next)) {
                    setStudentIdScannerStatus(studentIdStatus, 'The secure verification page could not be opened. Try scanning again.', 'error');
                    return;
                }

                accountResolutionComplete = true;
            } else {
                setStudentIdScannerStatus(studentIdStatus, result.message || 'The account QR could not start sign-in. Use Quick sign-in or try another QR.', 'error');
            }
        } catch (error) {
            setStudentIdScannerStatus(
                studentIdStatus,
                scannerResponseErrorMessage(error, 'Account sign-in could not reach the server. Use Quick sign-in or try again.'),
                'error',
            );
        }

        updateContinueButton();
    };

    const resolveScannedAccount = async () => {
        if (isResolvingAccount || accountResolutionComplete || !accountResolveForm) {
            return;
        }

        const scannedStudentNumber = studentNumberInput?.value ?? '';
        const scannedName = registrationPrefill.fullName.trim();
        if (!scannedStudentNumber || !scannedName) {
            setStudentIdScannerStatus(studentIdStatus, 'The front scan must include a readable name and student number. Scan the front again.', 'error');
            registrationPrefill.backScanned = false;
            updateContinueButton();
            studentIdScannerController?.setSide('front');
            return;
        }

        const studentNumberField = accountResolveForm.querySelector('[data-scanned-student-number]');
        const studentNameField = accountResolveForm.querySelector('[data-scanned-student-name]');
        if (!studentNumberField || !studentNameField) {
            setStudentIdScannerStatus(studentIdStatus, 'Account verification is unavailable. Please try again later.', 'error');
            return;
        }

        isResolvingAccount = true;
        accountResolveFailed = false;
        updateContinueButton();
        setStudentIdScannerStatus(studentIdStatus, 'Checking the scanned name and student number against existing accounts…');
        studentNumberField.value = scannedStudentNumber;
        studentNameField.value = scannedName;

        try {
            const response = await fetch(accountResolveForm.action, {
                method: 'POST',
                headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
                body: new FormData(accountResolveForm),
                credentials: 'same-origin',
            });
            const result = await readScannerResponse(response);
            if (!result) {
                return;
            }

            if (result.action === 'register' && response.ok) {
                accountResolutionComplete = true;
                registrationNavigationAllowed = true;
                setStudentIdScannerStatus(studentIdStatus, 'No existing account matched. Opening the verification form for a new account.', 'success');
                studentIdForm?.requestSubmit();
                return;
            }

            if (result.action === 'verify' && response.ok) {
                if (!openSignInVerificationPage(result.next)) {
                    accountResolveFailed = true;
                    setStudentIdScannerStatus(studentIdStatus, 'The secure verification page could not be opened. Scan the back again to retry.', 'error');
                    return;
                }

                accountResolutionComplete = true;
                return;
            }

            if (result.action === 'rescan') {
                registrationPrefill.frontScanned = false;
                registrationPrefill.backScanned = false;
                updateContinueButton();
                studentIdScannerController?.setSide('front');
                setStudentIdScannerStatus(studentIdStatus, result.message, 'error');
                return;
            }

            if (result.action === 'quick_sign_in' || result.action === 'support') {
                accountResolutionComplete = true;
                setStudentIdScannerStatus(studentIdStatus, result.message, result.action === 'support' ? 'error' : 'info');
                return;
            }

            accountResolveFailed = true;
            setStudentIdScannerStatus(studentIdStatus, result.message || 'Account verification could not finish. Scan the back again to retry.', 'error');
        } catch (error) {
            accountResolveFailed = true;
            setStudentIdScannerStatus(
                studentIdStatus,
                scannerResponseErrorMessage(error, 'Account verification could not reach the server. Scan the back again to retry.'),
                'error',
            );
        } finally {
            isResolvingAccount = false;
            updateContinueButton();
        }
    };

    continueButton?.addEventListener('click', () => { void resolveScannedAccount(); });

    studentIdScannerController = initStudentIdScanner(studentIdScanner, async (studentNumber) => {
        studentNumberInput.value = studentNumber;
        studentNumberDisplay.textContent = studentNumber || 'Not scanned';
        if (studentNumber.startsWith('CVRLOGIN:')) {
            accountResolutionComplete = false;
            await sendAccountQrCode(studentNumber);
            return;
        }

        updateContinueButton();
        setStudentIdScannerStatus(studentIdStatus, 'Student number detected. Capture the front to confirm it and read your details.');
    }, async ({ text, image, side }) => {
        if (/^CVRLOGIN:/i.test(String(text ?? '').trim())) {
            return;
        }

        if (side === 'front') {
            accountResolutionComplete = false;
            accountResolveFailed = false;
            const details = extractStudentCardFrontDetails(text);
            registrationPrefill.fullName = details.fullName || registrationPrefill.fullName;
            registrationPrefill.course = details.course || registrationPrefill.course;

            if (details.studentNumber && !details.studentNumber.startsWith('CVRLOGIN:')) {
                studentNumberInput.value = details.studentNumber;
                studentNumberDisplay.textContent = details.studentNumber;
            }

            const campusEmail = buildCampusEmail(registrationPrefill.fullName, studentNumberInput?.value);
            if (campusEmail) {
                registrationPrefill.email = campusEmail;
            }

            registrationPrefill.portraitData = '';
            try {
                const portrait = cropStudentCardPortrait(image);
                if (portrait) {
                    const photoBlob = await new Promise((resolve) => portrait.toBlob(resolve, 'image/jpeg', 0.88));
                    if (photoBlob && photoBlob.size <= 2 * 1024 * 1024) {
                        registrationPrefill.portraitData = portrait.toDataURL('image/jpeg', 0.88);
                    }
                }
            } catch {
                registrationPrefill.portraitData = '';
            }

            registrationPrefill.frontScanned = Boolean(studentNumberInput?.value && !studentNumberInput.value.startsWith('CVRLOGIN:'));
            if (registrationPrefill.frontScanned) {
                studentIdScanner.setAttribute('data-student-id-front-complete', 'true');
                if (studentNumberReadout) {
                    studentNumberReadout.hidden = true;
                }
                studentIdScannerController?.setSide('back');
                setStudentIdScannerStatus(
                    studentIdStatus,
                    registrationPrefill.portraitData
                        ? 'Front scan complete. Scan the back side next.'
                        : 'Front scan complete. Scan the back side next; choose a profile photo on the next screen.',
                    'success',
                );
            } else {
                setStudentIdScannerStatus(studentIdStatus, 'Student number not found on the front. Try a clearer front scan; both sides are required.', 'error');
            }
            updateContinueButton();
            return;
        }

        const details = extractStudentCardBackDetails(text);
        if (details.contactNumber) {
            registrationPrefill.contactNumber = details.contactNumber;
        }
        if (details.emergencyContact) {
            registrationPrefill.emergencyContact = details.emergencyContact;
        }
        registrationPrefill.backScanned = true;
        updateContinueButton();
        await resolveScannedAccount();
    });

    studentIdForm?.addEventListener('submit', (event) => {
        if (!registrationNavigationAllowed) {
            event.preventDefault();
            return;
        }

        registrationNavigationAllowed = false;

        try {
            sessionStorage.setItem(registrationPrefillStorageKey, JSON.stringify({
                studentNumber: studentNumberInput?.value ?? '',
                fullName: registrationPrefill.fullName,
                course: registrationPrefill.course,
                email: registrationPrefill.email,
                contactNumber: registrationPrefill.contactNumber,
                emergencyContact: registrationPrefill.emergencyContact,
                portraitData: registrationPrefill.portraitData,
            }));
        } catch {
            event.preventDefault();
            setStudentIdScannerStatus(studentIdStatus, 'The scan could not be passed to registration. Allow site storage, then try again.', 'error');
        }
    });
}

const registrationForm = document.querySelector('[data-student-registration-form]');
if (registrationForm) {
    let registrationPrefill = null;
    let registrationRetryDraft = null;
    try {
        const storedPrefill = sessionStorage.getItem(registrationPrefillStorageKey);
        if (storedPrefill) {
            registrationPrefill = JSON.parse(storedPrefill);
            sessionStorage.removeItem(registrationPrefillStorageKey);
        }
    } catch {
        try {
            sessionStorage.removeItem(registrationPrefillStorageKey);
        } catch {
            // Site storage can be disabled by the browser.
        }
    }

    try {
        const retryDraft = sessionStorage.getItem(registrationRetryDraftStorageKey);
        if (registrationForm.dataset.registrationRetry === 'true' && retryDraft) {
            registrationRetryDraft = JSON.parse(retryDraft);
        }
        sessionStorage.removeItem(registrationRetryDraftStorageKey);
    } catch {
        try {
            sessionStorage.removeItem(registrationRetryDraftStorageKey);
        } catch {
            // Site storage can be disabled by the browser.
        }
    }

    const setFieldValue = (name, value) => {
        const field = registrationForm.querySelector(`[name="${name}"]`);
        if (field && typeof value === 'string' && value.trim()) {
            field.value = value;
        }
    };

    if (registrationRetryDraft && typeof registrationRetryDraft === 'object') {
        setFieldValue('student_number', registrationRetryDraft.student_number);
        setFieldValue('full_name', registrationRetryDraft.full_name);
        setFieldValue('course', registrationRetryDraft.course);
        setFieldValue('email', registrationRetryDraft.email);
        setFieldValue('contact_number', registrationRetryDraft.contact_number);
        setFieldValue('emergency_contact', registrationRetryDraft.emergency_contact);
    }

    if (registrationPrefill && typeof registrationPrefill === 'object') {
        setFieldValue('student_number', registrationPrefill.studentNumber);
        setFieldValue('full_name', registrationPrefill.fullName);
        setFieldValue('course', registrationPrefill.course);
        setFieldValue('email', registrationPrefill.email);
        setFieldValue('contact_number', registrationPrefill.contactNumber);
        setFieldValue('emergency_contact', registrationPrefill.emergencyContact);
    }

    const fullNameInput = registrationForm.querySelector('[data-registration-name]');
    const firstNameInput = registrationForm.querySelector('[data-registration-first-name]');
    const middleNameInput = registrationForm.querySelector('[data-registration-middle-name]');
    const lastNameInput = registrationForm.querySelector('[data-registration-last-name]');
    const studentNumberField = registrationForm.querySelector('[name="student_number"]');
    const emailField = registrationForm.querySelector('[name="email"]');
    const namePartFields = [firstNameInput, middleNameInput, lastNameInput].filter(Boolean);
    const setNameParts = (fullName) => {
        const parts = String(fullName ?? '').trim().split(/\s+/).filter(Boolean);
        const middleInitialIndex = parts.findIndex((part, index) => (
            index > 0
            && index < parts.length - 1
            && /^\p{L}\.?$/u.test(part)
        ));

        if (middleInitialIndex >= 0) {
            if (firstNameInput) {
                firstNameInput.value = parts.slice(0, middleInitialIndex).join(' ');
            }
            if (middleNameInput) {
                middleNameInput.value = parts[middleInitialIndex];
            }
            if (lastNameInput) {
                lastNameInput.value = parts.slice(middleInitialIndex + 1).join(' ');
            }

            return;
        }

        if (firstNameInput) {
            firstNameInput.value = parts.shift() ?? '';
        }
        if (lastNameInput) {
            lastNameInput.value = parts.length > 0 ? parts.pop() : '';
        }
        if (middleNameInput) {
            middleNameInput.value = parts.join(' ');
        }
    };
    const syncStudentIdentity = () => {
        const fullName = [firstNameInput?.value, middleNameInput?.value, lastNameInput?.value]
            .map((part) => String(part ?? '').trim())
            .filter(Boolean)
            .join(' ');

        if (fullNameInput) {
            fullNameInput.value = fullName;
        }
        if (emailField) {
            emailField.value = buildCampusEmail(fullName, studentNumberField?.value);
        }
    };

    setNameParts(fullNameInput?.value);
    syncStudentIdentity();
    namePartFields.forEach((field) => field.addEventListener('input', syncStudentIdentity));
    studentNumberField?.addEventListener('input', syncStudentIdentity);

    const photoInput = registrationForm.querySelector('[data-registration-photo]');
    const photoStatus = registrationForm.querySelector('[data-registration-photo-status]');
    const restorePhoto = async (photoData, filename) => {
        if (typeof photoData !== 'string' || !photoData.startsWith('data:image/')) {
            return;
        }

        try {
            const [metadata, encodedPhoto] = photoData.split(',', 2);
            const mimeType = metadata.match(/^data:(image\/(?:jpeg|png|webp));base64$/i)?.[1];
            if (!photoInput || !mimeType || !encodedPhoto) {
                throw new Error('The profile photo could not be decoded.');
            }

            const binaryPhoto = window.atob(encodedPhoto);
            const photoBytes = Uint8Array.from(binaryPhoto, (character) => character.charCodeAt(0));
            const photoBlob = new Blob([photoBytes], { type: mimeType });
            if (photoBlob.size > 2 * 1024 * 1024) {
                throw new Error('The profile photo is too large to attach.');
            }

            const photoFile = new File([photoBlob], filename, { type: mimeType });
            const transfer = new DataTransfer();
            transfer.items.add(photoFile);
            photoInput.files = transfer.files;
            if (photoStatus) {
                photoStatus.textContent = filename === 'student-id-portrait.jpg'
                    ? 'Profile photo restored from the front ID scan. You can choose another image here.'
                    : 'Profile photo restored for this retry.';
            }
        } catch {
            if (photoStatus) {
                photoStatus.textContent = 'The photo could not be restored. Choose a profile picture to continue.';
            }
        }
    };

    if (registrationRetryDraft?.photoData) {
        restorePhoto(registrationRetryDraft.photoData, registrationRetryDraft.photoFilename || 'registration-photo.jpg');
    } else if (registrationPrefill && typeof registrationPrefill.portraitData === 'string') {
        restorePhoto(registrationPrefill.portraitData, 'student-id-portrait.jpg');
    }

    registrationForm.addEventListener('submit', (event) => {
        if (registrationForm.dataset.retryDraftSaving === 'true') {
            return;
        }

        event.preventDefault();
        registrationForm.dataset.retryDraftSaving = 'true';
        const submitButton = registrationForm.querySelector('[type="submit"]');
        if (submitButton) {
            submitButton.disabled = true;
        }

        const photoFile = photoInput?.files?.[0];
        const readPhoto = photoFile
            ? new Promise((resolve) => {
                const reader = new FileReader();
                reader.addEventListener('load', () => resolve(typeof reader.result === 'string' ? reader.result : ''));
                reader.addEventListener('error', () => resolve(''));
                reader.readAsDataURL(photoFile);
            })
            : Promise.resolve('');

        void readPhoto.then((photoData) => {
            try {
                sessionStorage.setItem(registrationRetryDraftStorageKey, JSON.stringify({
                    student_number: studentNumberField?.value ?? '',
                    full_name: fullNameInput?.value ?? '',
                    course: registrationForm.querySelector('[name="course"]')?.value ?? '',
                    email: emailField?.value ?? '',
                    contact_number: registrationForm.querySelector('[name="contact_number"]')?.value ?? '',
                    emergency_contact: registrationForm.querySelector('[name="emergency_contact"]')?.value ?? '',
                    photoData,
                    photoFilename: photoFile?.name ?? '',
                }));
            } catch {
                // A failed retry can still be submitted if browser storage is unavailable.
            }

            HTMLFormElement.prototype.submit.call(registrationForm);
        });
    });
}

if (document.querySelector('[data-registration-verification-page]')) {
    try {
        sessionStorage.removeItem(registrationRetryDraftStorageKey);
    } catch {
        // Site storage can be disabled by the browser.
    }
}

const authAudienceButtons = document.querySelectorAll('[data-auth-audience]');
const authAudiencePanels = document.querySelectorAll('[data-auth-audience-panel]');

authAudienceButtons.forEach((button) => {
    button.addEventListener('click', () => {
        const selectedAudience = button.dataset.authAudience;

        authAudienceButtons.forEach((option) => {
            option.setAttribute('aria-pressed', String(option === button));
        });
        authAudiencePanels.forEach((panel) => {
            panel.hidden = panel.dataset.authAudiencePanel !== selectedAudience;
        });

        if (selectedAudience === 'staff') {
            void studentIdScannerController?.stop();
        }
    });
});

const emailLoginToggle = document.querySelector('[data-email-login-toggle]');
const emailLoginPanel = document.querySelector('#email-login-panel');

if (emailLoginToggle && emailLoginPanel) {
    emailLoginToggle.addEventListener('click', () => {
        const willOpen = emailLoginPanel.hidden;
        emailLoginPanel.hidden = !willOpen;
        emailLoginToggle.setAttribute('aria-expanded', String(willOpen));
        emailLoginToggle.querySelector('span:first-child').textContent = willOpen
            ? 'Hide email sign-in'
            : 'Show email sign-in';
        emailLoginToggle.querySelector('span:last-child').textContent = willOpen ? '−' : '＋';

        if (willOpen) {
            emailLoginPanel.querySelector('input[name="email"]')?.focus();
        }
    });
}

const loginForm = document.querySelector('#login-form');

const reportStartDate = document.querySelector('#report-start-date');
const reportEndDate = document.querySelector('#report-end-date');

if (reportStartDate && reportEndDate) {
    reportStartDate.addEventListener('change', () => {
        reportEndDate.min = reportStartDate.value;
        if (reportEndDate.value && reportEndDate.value < reportStartDate.value) {
            reportEndDate.value = reportStartDate.value;
        }
    });
}

if (loginForm) {
    const emailInput = loginForm.querySelector('input[name="email"]');
    const submitButton = loginForm.querySelector('button[type="submit"]');
    const loginMessage = document.querySelector('[data-login-message]');

    loginForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        submitButton.disabled = true;
        loginMessage.hidden = true;
        showCveLoader('Signing in…');

        try {
            const response = await fetch(loginForm.action, {
                method: 'POST',
                body: new FormData(loginForm),
                headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
                credentials: 'same-origin',
                cache: 'no-store',
            });

            if (response.redirected) {
                const destination = new URL(response.url, window.location.href);
                if (destination.origin === window.location.origin) {
                    window.location.assign(`${destination.pathname}${destination.search}${destination.hash}`);
                    return;
                }
                throw new Error('The sign-in response contained an invalid destination.');
            }

            const payload = await parseJsonResponse(response, { allowAuthenticationErrors: true });
            const validationMessage = Object.values(payload?.errors || {}).flat().join(' ');

            if (!response.ok) {
                throw new Error(payload?.message || validationMessage || 'We could not sign you in. Check your details and try again.');
            }

            if (payload?.mfa_setup_required === true || payload?.mfa_required === true) {
                const destination = new URL(payload.next, window.location.origin);
                if (destination.origin !== window.location.origin) {
                    throw new Error('The sign-in response contained an invalid destination.');
                }
                window.location.assign(`${destination.pathname}${destination.search}${destination.hash}`);
                return;
            }

            if (payload?.authenticated !== true) {
                throw new Error(payload?.message || validationMessage || 'We could not sign you in. Check your details and try again.');
            }

            const destination = new URL(loginForm.dataset.dashboardUrl, window.location.origin);
            window.location.assign(destination.pathname);
        } catch (error) {
            loginMessage.textContent = error?.message || 'We could not sign you in. Check your details and try again.';
            loginMessage.hidden = false;
            emailInput?.focus();
            submitButton.disabled = false;
            hideCveLoader();
        }
    });
}

if (reservationForm) {
    const message = reservationForm.querySelector('[data-reservation-message]');
    const formHeading = reservationForm.closest('.reservation-guide')?.querySelector('#reservation-guide-title');
    const submitButton = reservationForm.querySelector('button[type="submit"]');

    function resetReservationEditor() {
        reservationForm.reset();
        reservationForm.dataset.reservationId = '';
        reservationForm.dataset.method = 'POST';
        if (formHeading) formHeading.textContent = 'From schedule to confirmation';
        if (submitButton) submitButton.textContent = 'Submit reservation request';
        reservationForm.querySelector('[data-reservation-cancel-edit]')?.remove();
    }

    reservationForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        submitButton.disabled = true;
        showCveLoader('Checking room availability…');
        message.textContent = 'Checking availability…';
        message.className = 'form-message';

        try {
            const reservationId = reservationForm.dataset.reservationId;
            const response = await fetch(reservationId ? routeWithRecordId(reservationForm.dataset.updateEndpoint, reservationId) : reservationForm.dataset.endpoint, {
                method: reservationForm.dataset.method || 'POST',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': reservationForm.querySelector('input[name="_token"]').value },
                body: JSON.stringify(Object.fromEntries(new FormData(reservationForm))),
            });
            const payload = await parseJsonResponse(response);
            if (!response.ok) {
                const errors = payload.errors ? Object.values(payload.errors).flat().join(' ') : (payload.message || 'Reservation could not be submitted.');
                throw new Error(errors);
            }
            resetReservationEditor();
            message.textContent = reservationId ? 'Reservation changes saved.' : 'Reservation request submitted successfully.';
            message.classList.add('is-success');
            document.querySelector('[data-reservation-list]')?.dispatchEvent(new CustomEvent('reservations:reload'));
        } catch (error) {
            message.textContent = error.message;
            message.classList.add('is-error');
        } finally {
            submitButton.disabled = false;
            hideCveLoader();
        }
    });
}

const reservationList = document.querySelector('[data-reservation-list]');

if (reservationList) {
    const reservationListMessage = document.querySelector('[data-reservation-list-message]');
    const editForm = document.querySelector('[data-reservation-form]');
    const isReviewer = reservationList.dataset.reviewer === 'true';
    let activeListRequest = 0;

    function actionButton(label, action, reservationId, style = '') {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `text-link ${style}`.trim();
        button.dataset.reservationAction = action;
        button.dataset.reservationId = reservationId;
        button.textContent = label;
        return button;
    }

    function renderReservations(reservations, nextPage, append = false) {
        if (!append) reservationList.replaceChildren();

        reservations.forEach((reservation) => {
            const row = document.createElement('article');
            row.className = 'request-row reservation-request-row';
            row.dataset.reservationId = reservation.id;

            const details = document.createElement('div');
            const title = document.createElement('strong');
            title.textContent = `${reservation.room?.code || 'Room'} · Reserved`;
            const schedule = document.createElement('span');
            const location = [reservation.room?.floor?.building?.name, reservation.room?.floor?.name]
                .filter(Boolean)
                .join(' · ');
            schedule.textContent = `${location ? `${location} · ` : ''}${new Date(reservation.starts_at).toLocaleString()} – ${new Date(reservation.ends_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
            const status = document.createElement('span');
            status.className = `reservation-state ${reservation.status === 'pending' ? 'is-pending' : ''}`;
            status.textContent = reservation.status[0].toUpperCase() + reservation.status.slice(1);
            details.append(title, schedule, status);
            if (reservation.faculty_name) {
                const faculty = document.createElement('span');
                faculty.textContent = `For ${reservation.faculty_name}`;
                details.append(faculty);
            }

            const actions = document.createElement('div');
            actions.className = 'reservation-actions';
            const isUpcoming = new Date(reservation.starts_at) > new Date();
            if (isReviewer && reservation.status === 'pending' && isUpcoming) {
                actions.append(
                    actionButton('Approve', 'approve', reservation.id, 'is-primary'),
                    actionButton('Reject', 'reject', reservation.id),
                );
            } else if (!isReviewer && reservation.status === 'pending' && isUpcoming) {
                actions.append(actionButton('Edit', 'edit', reservation.id));
            }

            if (reservation.status === 'approved' && new Date(reservation.ends_at) > new Date() && reservation.directions_url) {
                const directionsButton = actionButton('Share directions', 'share-directions', reservation.id, 'is-primary');
                directionsButton.dataset.shareUrl = reservation.directions_url;
                directionsButton.dataset.roomTitle = `${reservation.room?.code || 'Reserved room'} directions`;
                actions.append(directionsButton);
            }

            if (['pending', 'approved'].includes(reservation.status) && isUpcoming) {
                actions.append(actionButton('Cancel', 'cancel', reservation.id));
            }

            if (isReviewer && reservation.user) {
                const requester = document.createElement('small');
                requester.className = 'reservation-requester';
                requester.textContent = `Requested by ${reservation.user.name}`;
                details.append(requester);
            }

            row.append(details, actions);
            reservationList.append(row);
        });

        if (reservations.length === 0 && !append) {
            const empty = document.createElement('p');
            empty.className = 'directory-message';
            empty.textContent = 'No reservations found.';
            reservationList.append(empty);
        }

        reservationList.querySelector('[data-reservation-action="load-more"]')?.remove();
        if (nextPage) {
            const loadMore = document.createElement('button');
            loadMore.type = 'button';
            loadMore.className = 'text-link';
            loadMore.dataset.reservationAction = 'load-more';
            loadMore.dataset.nextPage = nextPage;
            loadMore.textContent = 'Load more reservations';
            reservationList.append(loadMore);
        }
    }

    async function loadReservations(url = reservationList.dataset.endpoint, append = false) {
        const requestId = ++activeListRequest;
        reservationListMessage.textContent = 'Loading reservations…';
        reservationListMessage.hidden = false;
        reservationListMessage.setAttribute('aria-busy', 'true');

        try {
            const response = await fetch(url, { headers: { Accept: 'application/json' } });
            const payload = await parseJsonResponse(response);
            if (!response.ok) throw new Error(payload.message || 'Could not load reservations.');
            if (requestId !== activeListRequest) return;
            renderReservations(payload.data || [], payload.next_page_url, append);
            reservationListMessage.textContent = '';
            reservationListMessage.hidden = true;
        } catch (error) {
            if (requestId !== activeListRequest) return;
            reservationListMessage.textContent = error.message;
            reservationListMessage.hidden = false;
            if (!append) reservationList.replaceChildren();
        } finally {
            if (requestId === activeListRequest) reservationListMessage.removeAttribute('aria-busy');
        }
    }

    reservationList.addEventListener('reservations:reload', loadReservations);
    reservationList.addEventListener('click', async (event) => {
        const button = event.target.closest('[data-reservation-action]');
        if (!button || button.disabled) return;

        if (button.dataset.reservationAction === 'load-more') {
            button.disabled = true;
            await loadReservations(button.dataset.nextPage, true);
            return;
        }

        const reservationId = button.dataset.reservationId;
        const action = button.dataset.reservationAction;

        if (action === 'share-directions') {
            const shareUrl = button.dataset.shareUrl;
            const shareTitle = button.dataset.roomTitle || 'NPC room directions';

            if (navigator.share) {
                try {
                    await navigator.share({ title: shareTitle, text: 'Directions to my approved NPC room reservation.', url: shareUrl });
                    return;
                } catch (error) {
                    if (error.name === 'AbortError') return;
                }
            }

            try {
                await navigator.clipboard.writeText(shareUrl);
                reservationListMessage.textContent = 'Directions link copied. You can share it with your visitors.';
            } catch {
                window.prompt('Copy this directions link to share it:', shareUrl);
            }
            reservationListMessage.hidden = false;
            return;
        }

        const recordEndpoint = routeWithRecordId(reservationList.dataset.showEndpoint, reservationId);

        if (action === 'edit') {
            const response = await fetch(recordEndpoint, { headers: { Accept: 'application/json' } });
            const payload = await parseJsonResponse(response);
            if (!response.ok) {
                reservationListMessage.textContent = payload.message || 'Could not open this reservation.';
                reservationListMessage.hidden = false;
                return;
            }
            if (!editForm) return;
            const reservation = payload.data;
            editForm.elements.room_id.value = reservation.room_id;
            editForm.elements.purpose.value = reservation.purpose;
            editForm.elements.organization_name.value = reservation.organization_name || '';
            if (editForm.elements.faculty_name) editForm.elements.faculty_name.value = reservation.faculty_name || '';
            editForm.elements.starts_at.value = new Date(new Date(reservation.starts_at).getTime() - new Date(reservation.starts_at).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
            editForm.elements.ends_at.value = new Date(new Date(reservation.ends_at).getTime() - new Date(reservation.ends_at).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
            editForm.elements.notes.value = reservation.notes || '';
            editForm.dataset.reservationId = reservation.id;
            editForm.dataset.method = 'PUT';
            const formHeading = editForm.closest('.reservation-guide')?.querySelector('#reservation-guide-title');
            const formSubmit = editForm.querySelector('button[type="submit"]');
            if (formHeading) formHeading.textContent = `Edit reservation ${reservation.room?.code || ''}`;
            if (formSubmit) formSubmit.textContent = 'Save reservation changes';
            if (formSubmit && !editForm.querySelector('[data-reservation-cancel-edit]')) {
                const cancelEdit = document.createElement('button');
                cancelEdit.type = 'button';
                cancelEdit.className = 'text-link';
                cancelEdit.dataset.reservationCancelEdit = '';
                cancelEdit.textContent = 'Stop editing';
                cancelEdit.addEventListener('click', () => {
                    editForm.reset();
                    editForm.dataset.reservationId = '';
                    editForm.dataset.method = 'POST';
                    if (formHeading) formHeading.textContent = 'From schedule to confirmation';
                    if (formSubmit) formSubmit.textContent = 'Submit reservation request';
                    cancelEdit.remove();
                });
                formSubmit.before(cancelEdit);
            }
            editForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }

        let endpoint = routeWithRecordId(reservationList.dataset.cancelEndpoint, reservationId);
        let body = {};
        if (action === 'approve' || action === 'reject') {
            endpoint = routeWithRecordId(reservationList.dataset.reviewEndpoint, reservationId);
            body.status = action === 'approve' ? 'approved' : 'rejected';
            if (action === 'reject') {
                body.decision_reason = window.prompt('Enter reason for rejecting this request:')?.trim();
                if (!body.decision_reason) return;
            }
        } else if (action === 'cancel') {
            if (!window.confirm('Cancel this reservation?')) return;
            body.cancellation_reason = window.prompt('Cancellation reason (optional):')?.trim() || '';
        }

        button.disabled = true;
        showCveLoader(action === 'approve' ? 'Approving reservation…' : action === 'reject' ? 'Rejecting reservation…' : 'Updating reservation…');

        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.content || '',
                },
                body: JSON.stringify(body),
            });
            const payload = await parseJsonResponse(response);
            if (!response.ok) throw new Error(payload.errors ? Object.values(payload.errors).flat().join(' ') : payload.message || 'Reservation action failed.');
            reservationListMessage.textContent = 'Reservation updated.';
            await loadReservations();
        } catch (error) {
            reservationListMessage.textContent = error.message;
            reservationListMessage.hidden = false;
            button.disabled = false;
        } finally {
            hideCveLoader();
        }
    });

    loadReservations();
}

const inventoryForm = document.querySelector('[data-inventory-form]');
const inventoryList = document.querySelector('[data-inventory-list]');
const equipmentSummary = document.querySelector('[data-equipment-summary]');

function renderEquipmentSummary(items) {
    if (!equipmentSummary) {
        return;
    }

    const template = equipmentSummary.querySelector('[data-equipment-category-template]');
    const activeItems = items.filter((item) => item.status === 'active');
    const groups = new Map();

    activeItems.forEach((item) => {
        const category = item.category || 'Other equipment';
        groups.set(category, [...(groups.get(category) || []), item]);
    });

    equipmentSummary.replaceChildren(template);
    groups.forEach((groupItems, category) => {
        const tile = template.content.firstElementChild.cloneNode(true);
        tile.querySelector('[data-category-name]').textContent = category;
        tile.querySelector('[data-category-count]').textContent = `${groupItems.length} inventory item${groupItems.length === 1 ? '' : 's'}`;
        const itemsContainer = tile.querySelector('[data-category-items]');

        groupItems.forEach((item) => {
            const row = document.createElement('div');
            const name = document.createElement('strong');
            name.textContent = item.name;
            const count = document.createElement('span');
            count.textContent = `${item.available_quantity} of ${item.quantity} available`;
            row.append(name, count);
            itemsContainer.append(row);
        });

        equipmentSummary.append(tile);
    });

    const summaryCount = document.querySelector('[data-inventory-summary-count]');
    if (summaryCount) {
        const availableUnits = activeItems.reduce((total, item) => total + Number(item.available_quantity || 0), 0);
        summaryCount.textContent = `${activeItems.length} active inventory record${activeItems.length === 1 ? '' : 's'} · ${availableUnits.toLocaleString()} unit${availableUnits === 1 ? '' : 's'} currently available.`;
    }
}

if (equipmentSummary) {
    try {
        renderEquipmentSummary(JSON.parse(equipmentSummary.dataset.items || '[]'));
    } catch {
        renderEquipmentSummary([]);
    }
}

if (inventoryForm && inventoryList) {
    const inventoryFormMessage = inventoryForm.querySelector('[data-inventory-form-message]');
    const inventoryListMessage = document.querySelector('[data-inventory-list-message]');
    const inventorySubmit = inventoryForm.querySelector('button[type="submit"]');

    function resetInventoryForm() {
        inventoryForm.reset();
        inventoryForm.dataset.equipmentId = '';
        inventoryForm.dataset.method = 'POST';
        inventorySubmit.textContent = 'Add equipment';
        inventoryForm.querySelector('[data-inventory-cancel-edit]')?.remove();
    }

    function renderInventory(items) {
        inventoryList.replaceChildren();
        items.forEach((item) => {
            const row = document.createElement('article');
            row.className = 'request-row inventory-admin-row';
            const details = document.createElement('div');
            const name = document.createElement('strong');
            name.textContent = `${item.name} · ${item.category || 'Other equipment'}`;
            const count = document.createElement('span');
            count.textContent = `${item.available_quantity} of ${item.quantity} available · ${item.status}`;
            details.append(name, count);
            const edit = document.createElement('button');
            edit.type = 'button';
            edit.className = 'text-link';
            edit.dataset.inventoryEdit = item.id;
            edit.textContent = 'Edit';
            row.append(details, edit);
            inventoryList.append(row);
        });
    }

    async function loadInventory() {
        inventoryListMessage.textContent = 'Loading inventory…';
        inventoryListMessage.hidden = false;
        inventoryListMessage.setAttribute('aria-busy', 'true');
        try {
            const response = await fetch(inventoryList.dataset.endpoint, { headers: { Accept: 'application/json' } });
            const payload = await parseJsonResponse(response);
            if (!response.ok) throw new Error(payload.message || 'Could not load inventory.');
            const items = payload.data || [];
            renderInventory(items);
            renderEquipmentSummary(items);
            inventoryListMessage.textContent = '';
            inventoryListMessage.hidden = true;
        } catch (error) {
            inventoryList.replaceChildren();
            inventoryListMessage.textContent = error.message;
            inventoryListMessage.hidden = false;
        } finally {
            inventoryListMessage.removeAttribute('aria-busy');
        }
    }

    inventoryForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        inventorySubmit.disabled = true;
        showCveLoader('Saving equipment inventory…');
        try {
            const equipmentId = inventoryForm.dataset.equipmentId;
            const response = await fetch(equipmentId ? routeWithRecordId(inventoryList.dataset.updateEndpoint, equipmentId) : inventoryForm.dataset.endpoint, {
                method: equipmentId ? 'PUT' : 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': inventoryForm.querySelector('input[name="_token"]').value,
                },
                body: JSON.stringify(Object.fromEntries(new FormData(inventoryForm))),
            });
            const payload = await parseJsonResponse(response);
            if (!response.ok) throw new Error(payload.errors ? Object.values(payload.errors).flat().join(' ') : payload.message || 'Inventory could not be saved.');
            resetInventoryForm();
            inventoryFormMessage.textContent = equipmentId ? 'Equipment changes saved.' : 'Equipment added.';
            inventoryFormMessage.className = 'form-message is-success';
            await loadInventory();
        } catch (error) {
            inventoryFormMessage.textContent = error.message;
            inventoryFormMessage.className = 'form-message is-error';
        } finally {
            inventorySubmit.disabled = false;
            hideCveLoader();
        }
    });

    inventoryList.addEventListener('click', (event) => {
        const button = event.target.closest('[data-inventory-edit]');
        if (!button) return;
        const equipmentId = button.dataset.inventoryEdit;

        fetch(routeWithRecordId(inventoryList.dataset.showEndpoint, equipmentId), { headers: { Accept: 'application/json' } })
            .then(async (response) => {
                const payload = await parseJsonResponse(response);
                if (!response.ok) throw new Error(payload.message || 'Could not open inventory item.');
                const equipment = payload.data;
                inventoryForm.elements.name.value = equipment.name;
                inventoryForm.elements.category.value = equipment.category || '';
                inventoryForm.elements.quantity.value = equipment.quantity;
                inventoryForm.elements.status.value = equipment.status;
                inventoryForm.elements.description.value = equipment.description || '';
                inventoryForm.dataset.equipmentId = equipment.id;
                inventoryForm.dataset.method = 'PUT';
                inventorySubmit.textContent = 'Save equipment';
                if (!inventoryForm.querySelector('[data-inventory-cancel-edit]')) {
                    const cancelEdit = document.createElement('button');
                    cancelEdit.type = 'button';
                    cancelEdit.className = 'text-link';
                    cancelEdit.dataset.inventoryCancelEdit = '';
                    cancelEdit.textContent = 'Stop editing';
                    cancelEdit.addEventListener('click', resetInventoryForm);
                    inventorySubmit.before(cancelEdit);
                }
                inventoryForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
            })
            .catch((error) => {
                inventoryListMessage.textContent = error.message;
            });
    });

    loadInventory();
}

const assistantActivityList = document.querySelector('[data-assistant-activity-list]');
const assistantActivityMoreButton = document.querySelector('[data-assistant-activity-more]');

if (assistantActivityList && assistantActivityMoreButton) {
    const assistantActivityMessage = document.querySelector('[data-assistant-activity-message]');

    assistantActivityMoreButton.addEventListener('click', async () => {
        assistantActivityMoreButton.disabled = true;
        assistantActivityMessage.hidden = true;

        try {
            const endpoint = new URL(assistantActivityList.dataset.endpoint, window.location.origin);
            if (endpoint.origin !== window.location.origin) {
                throw new Error('The activity endpoint must stay on this campus site.');
            }

            endpoint.searchParams.set('before', assistantActivityList.dataset.before);
            const response = await fetch(endpoint, { headers: { Accept: 'application/json' } });
            const payload = await parseJsonResponse(response);
            if (!response.ok) {
                throw new Error(payload.message || 'Could not load more Help Desk activity.');
            }

            payload.data.forEach((activity) => {
                const row = document.createElement('article');
                row.className = 'assistant-activity-row';
                const time = document.createElement('time');
                time.dateTime = activity.created_at;
                time.textContent = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(activity.created_at));
                const actor = document.createElement('span');
                actor.textContent = activity.actor;
                const action = document.createElement('strong');
                action.textContent = activity.action;
                const metadata = document.createElement('div');
                metadata.className = 'assistant-activity-meta';
                metadata.append(time, actor);
                const conversation = document.createElement('div');
                conversation.className = 'assistant-activity-conversation';
                const legacyMessage = document.createElement('p');
                legacyMessage.className = 'assistant-activity-legacy';
                legacyMessage.textContent = 'Question and answer text isn’t displayed.';
                conversation.append(legacyMessage);
                row.append(metadata, action, conversation);
                assistantActivityList.append(row);
            });

            assistantActivityList.dataset.before = payload.next_cursor || '';
            if (!payload.has_more || !payload.next_cursor) {
                assistantActivityMoreButton.remove();
            }
        } catch (error) {
            assistantActivityMessage.textContent = error.message;
            assistantActivityMessage.hidden = false;
        } finally {
            if (assistantActivityMoreButton.isConnected) {
                assistantActivityMoreButton.disabled = false;
            }
        }
    });
}

const equipmentRequestForm = document.querySelector('[data-equipment-request-form]');
const equipmentRequestList = document.querySelector('[data-equipment-request-list]');
const equipmentRequestFilters = document.querySelector('[data-equipment-status-filters]');

if (equipmentRequestList) {
    const requestListMessage = document.querySelector('[data-equipment-request-list-message]');
    const isEquipmentReviewer = equipmentRequestList.dataset.reviewer === 'true';
    let activeEquipmentRequestListId = 0;
    let activeEquipmentRequestStatus = 'all';

    function equipmentRequestAction(label, action, requestId) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'text-link';
        button.dataset.equipmentRequestAction = action;
        button.dataset.equipmentRequestId = requestId;
        button.textContent = label;
        return button;
    }

    function renderEquipmentRequests(requests, nextPage, append = false, statusFilter = 'all') {
        if (!append) equipmentRequestList.replaceChildren();

        requests.forEach((request) => {
            const row = document.createElement('article');
            row.className = 'request-row equipment-request-row';
            const details = document.createElement('div');
            const title = document.createElement('strong');
            title.textContent = `${request.equipment?.name || 'Equipment'} · ${request.quantity} unit${request.quantity === 1 ? '' : 's'}`;
            const schedule = document.createElement('span');
            const bookingDate = request.reservation?.starts_at ? new Date(request.reservation.starts_at).toLocaleString() : 'Reservation date unavailable';
            const roomCode = request.reservation?.room?.code || 'Room';
            schedule.textContent = `${roomCode} · ${bookingDate}`;
            const status = document.createElement('span');
            status.className = `reservation-state ${request.status === 'pending' ? 'is-pending' : ''}`;
            status.textContent = request.status[0].toUpperCase() + request.status.slice(1);
            details.append(title, schedule, status);

            const actions = document.createElement('div');
            actions.className = 'reservation-actions';
            const isUpcoming = request.reservation?.starts_at && new Date(request.reservation.starts_at) > new Date();
            if (!isEquipmentReviewer && request.status === 'pending' && isUpcoming) {
                actions.append(equipmentRequestAction('Edit', 'edit', request.id));
            }
            if (isEquipmentReviewer && request.status === 'pending' && isUpcoming) {
                actions.append(
                    equipmentRequestAction('Approve', 'approve', request.id),
                    equipmentRequestAction('Reject', 'reject', request.id),
                );
            }
            if (isEquipmentReviewer && request.status === 'approved' && isUpcoming) {
                actions.append(equipmentRequestAction('Release', 'release', request.id));
            }
            if (isEquipmentReviewer && request.status === 'released') {
                actions.append(equipmentRequestAction('Mark returned', 'return', request.id));
            }
            if (['pending', 'approved'].includes(request.status) && isUpcoming) {
                actions.append(equipmentRequestAction('Cancel', 'cancel', request.id));
            }
            if (isEquipmentReviewer && request.requester) {
                const requester = document.createElement('small');
                requester.className = 'reservation-requester';
                requester.textContent = `Requested by ${request.requester.name}`;
                details.append(requester);
            }

            row.append(details, actions);
            equipmentRequestList.append(row);
        });

        if (requests.length === 0 && !append) {
            const empty = document.createElement('p');
            empty.className = 'directory-message';
            const statusLabel = {
                pending: 'pending',
                approved: 'approved',
                released: 'released',
                returned: 'returned',
                rejected: 'rejected',
                cancelled: 'cancelled',
            }[statusFilter];
            empty.textContent = statusLabel ? `No ${statusLabel} equipment requests found.` : 'No equipment requests found.';
            equipmentRequestList.append(empty);
        }

        equipmentRequestList.querySelector('[data-equipment-request-action="load-more"]')?.remove();
        if (nextPage) {
            const loadMore = document.createElement('button');
            loadMore.type = 'button';
            loadMore.className = 'text-link';
            loadMore.dataset.equipmentRequestAction = 'load-more';
            loadMore.dataset.nextPage = nextPage;
            loadMore.textContent = 'Load more requests';
            equipmentRequestList.append(loadMore);
        }
    }

    async function loadEquipmentRequests(url = equipmentRequestList.dataset.endpoint, append = false) {
        const requestId = ++activeEquipmentRequestListId;
        requestListMessage.textContent = 'Loading equipment requests…';
        requestListMessage.hidden = false;
        requestListMessage.setAttribute('aria-busy', 'true');
        try {
            const requestUrl = new URL(url, window.location.href);
            if (requestUrl.origin !== window.location.origin) {
                throw new Error('Equipment requests must be loaded from this site.');
            }
            if (activeEquipmentRequestStatus === 'all') {
                requestUrl.searchParams.delete('status');
            } else {
                requestUrl.searchParams.set('status', activeEquipmentRequestStatus);
            }

            const response = await fetch(requestUrl, { headers: { Accept: 'application/json' } });
            const payload = await parseJsonResponse(response);
            if (!response.ok) throw new Error(payload.message || 'Could not load equipment requests.');
            if (requestId !== activeEquipmentRequestListId) return;
            renderEquipmentRequests(payload.data || [], payload.next_page_url, append, activeEquipmentRequestStatus);
            requestListMessage.textContent = '';
            requestListMessage.hidden = true;
        } catch (error) {
            if (requestId !== activeEquipmentRequestListId) return;
            requestListMessage.textContent = error.message;
            requestListMessage.hidden = false;
            if (!append) equipmentRequestList.replaceChildren();
        } finally {
            if (requestId === activeEquipmentRequestListId) requestListMessage.removeAttribute('aria-busy');
        }
    }

    equipmentRequestFilters?.addEventListener('click', async (event) => {
        const button = event.target.closest('[data-equipment-status-filter]');
        if (!button || !equipmentRequestFilters.contains(button)) {
            return;
        }

        activeEquipmentRequestStatus = button.dataset.equipmentStatusFilter;
        equipmentRequestFilters.querySelectorAll('[data-equipment-status-filter]').forEach((filterButton) => {
            filterButton.setAttribute('aria-pressed', String(filterButton === button));
        });

        await loadEquipmentRequests();
    });

    if (equipmentRequestForm) {
        const formMessage = equipmentRequestForm.querySelector('[data-equipment-request-message]');
        const submitButton = equipmentRequestForm.querySelector('button[type="submit"]');

        function resetEquipmentRequestForm() {
            equipmentRequestForm.reset();
            equipmentRequestForm.dataset.requestId = '';
            equipmentRequestForm.dataset.method = 'POST';
            submitButton.textContent = 'Submit equipment request';
            equipmentRequestForm.querySelector('[data-request-cancel-edit]')?.remove();
        }

        equipmentRequestForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            submitButton.disabled = true;
            showCveLoader('Saving equipment request…');
            try {
                const requestId = equipmentRequestForm.dataset.requestId;
                const response = await fetch(requestId ? routeWithRecordId(equipmentRequestForm.dataset.updateEndpoint, requestId) : equipmentRequestForm.dataset.endpoint, {
                    method: requestId ? 'PUT' : 'POST',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                        'X-CSRF-TOKEN': equipmentRequestForm.querySelector('input[name="_token"]').value,
                    },
                    body: JSON.stringify(Object.fromEntries(new FormData(equipmentRequestForm))),
                });
                const payload = await parseJsonResponse(response);
                if (!response.ok) throw new Error(payload.errors ? Object.values(payload.errors).flat().join(' ') : payload.message || 'Equipment request could not be saved.');
                resetEquipmentRequestForm();
                formMessage.textContent = requestId ? 'Equipment request updated.' : 'Equipment request submitted.';
                formMessage.className = 'form-message is-success';
                await loadEquipmentRequests();
            } catch (error) {
                formMessage.textContent = error.message;
                formMessage.className = 'form-message is-error';
            } finally {
                submitButton.disabled = false;
                hideCveLoader();
            }
        });
    }

    equipmentRequestList.addEventListener('click', async (event) => {
        const button = event.target.closest('[data-equipment-request-action]');
        if (!button || button.disabled) return;
        if (button.dataset.equipmentRequestAction === 'load-more') {
            button.disabled = true;
            await loadEquipmentRequests(button.dataset.nextPage, true);
            return;
        }

        const action = button.dataset.equipmentRequestAction;
        const requestId = button.dataset.equipmentRequestId;
        const recordEndpoint = routeWithRecordId(equipmentRequestList.dataset.showEndpoint, requestId);
        if (action === 'edit') {
            if (!equipmentRequestForm) return;
            const response = await fetch(recordEndpoint, { headers: { Accept: 'application/json' } });
            const payload = await parseJsonResponse(response);
            if (!response.ok) {
                requestListMessage.textContent = payload.message || 'Could not open equipment request.';
                return;
            }
            const request = payload.data;
            equipmentRequestForm.elements.equipment_id.value = request.equipment_id;
            equipmentRequestForm.elements.reservation_id.value = request.reservation_id;
            equipmentRequestForm.elements.quantity.value = request.quantity;
            equipmentRequestForm.elements.notes.value = request.notes || '';
            equipmentRequestForm.dataset.requestId = request.id;
            equipmentRequestForm.dataset.method = 'PUT';
            const submitButton = equipmentRequestForm.querySelector('button[type="submit"]');
            submitButton.textContent = 'Save request changes';
            if (!equipmentRequestForm.querySelector('[data-request-cancel-edit]')) {
                const cancelEdit = document.createElement('button');
                cancelEdit.type = 'button';
                cancelEdit.className = 'text-link';
                cancelEdit.dataset.requestCancelEdit = '';
                cancelEdit.textContent = 'Stop editing';
                cancelEdit.addEventListener('click', () => {
                    equipmentRequestForm.reset();
                    equipmentRequestForm.dataset.requestId = '';
                    equipmentRequestForm.dataset.method = 'POST';
                    submitButton.textContent = 'Submit equipment request';
                    cancelEdit.remove();
                });
                submitButton.before(cancelEdit);
            }
            equipmentRequestForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }

        let target = routeWithRecordId(equipmentRequestList.dataset.cancelEndpoint, requestId);
        const body = {};
        if (action === 'approve' || action === 'reject') {
            target = routeWithRecordId(equipmentRequestList.dataset.reviewEndpoint, requestId);
            body.status = action === 'approve' ? 'approved' : 'rejected';
            if (action === 'reject') {
                body.decision_reason = window.prompt('Enter a reason for rejecting this request:')?.trim();
                if (!body.decision_reason) return;
            }
        } else if (action === 'release') {
            target = routeWithRecordId(equipmentRequestList.dataset.releaseEndpoint, requestId);
            if (!window.confirm('Release the approved equipment to the requester?')) return;
        } else if (action === 'return') {
            target = routeWithRecordId(equipmentRequestList.dataset.returnEndpoint, requestId);
            body.return_notes = window.prompt('Return notes (optional):')?.trim() || '';
        } else if (action === 'cancel') {
            if (!window.confirm('Cancel this equipment request?')) return;
            body.cancellation_reason = window.prompt('Cancellation reason (optional):')?.trim() || '';
        }

        button.disabled = true;
        showCveLoader(action === 'approve' ? 'Approving equipment…' : action === 'release' ? 'Releasing equipment…' : action === 'return' ? 'Recording equipment return…' : 'Updating equipment request…');
        try {
            const response = await fetch(target, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.content || '',
                },
                body: JSON.stringify(body),
            });
            const payload = await parseJsonResponse(response);
            if (!response.ok) throw new Error(payload.errors ? Object.values(payload.errors).flat().join(' ') : payload.message || 'Equipment request action failed.');
            await loadEquipmentRequests();
        } catch (error) {
            requestListMessage.textContent = error.message;
            button.disabled = false;
        } finally {
            hideCveLoader();
        }
    });

    loadEquipmentRequests();
}

const sidebarToggle = document.querySelector('#sidebar-toggle');
const shell = document.querySelector('#app-shell');
const mobileScrim = document.querySelector('#mobile-scrim');

if (sidebarToggle && shell && mobileScrim) {
    function setMobileNavigation(open) {
        shell.classList.toggle('mobile-nav-open', open);
        mobileScrim.hidden = !open;
        sidebarToggle.setAttribute('aria-expanded', String(open));
        sidebarToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
        sidebarToggle.title = open ? 'Close navigation' : 'Open navigation';
    }

    sidebarToggle.addEventListener('click', () => {
        if (window.matchMedia('(max-width: 680px)').matches) {
            setMobileNavigation(!shell.classList.contains('mobile-nav-open'));
        } else {
            const collapsed = shell.classList.toggle('sidebar-collapsed');
            sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
            sidebarToggle.setAttribute('aria-label', collapsed ? 'Expand navigation' : 'Collapse navigation');
            sidebarToggle.title = collapsed ? 'Expand navigation' : 'Collapse navigation';
        }
    });

    mobileScrim.addEventListener('click', () => setMobileNavigation(false));
    document.querySelectorAll('.sidebar a').forEach((link) => {
        link.addEventListener('click', () => {
            if (window.matchMedia('(max-width: 680px)').matches) {
                setMobileNavigation(false);
            }
        });
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            setMobileNavigation(false);
        }
    });

    if (window.matchMedia('(max-width: 680px)').matches) {
        setMobileNavigation(false);
    }
}

const popoverItems = [
    { trigger: document.querySelector('#notification-toggle'), panel: document.querySelector('#notification-popover') },
    { trigger: document.querySelector('#profile-menu-toggle'), panel: document.querySelector('#profile-menu') },
].filter(({ trigger, panel }) => trigger && panel);

function closePopovers(except = null) {
    popoverItems.forEach(({ trigger, panel }) => {
        if (panel === except) {
            return;
        }

        panel.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
    });
}

popoverItems.forEach(({ trigger, panel }) => {
    trigger.addEventListener('click', (event) => {
        event.stopPropagation();
        const willOpen = panel.hidden;
        closePopovers(willOpen ? panel : null);
        panel.hidden = !willOpen;
        trigger.setAttribute('aria-expanded', String(willOpen));
        if (willOpen && trigger.id === 'notification-toggle') {
            trigger.querySelector('.notification-dot')?.setAttribute('hidden', 'hidden');
            panel.querySelectorAll('[data-notification-id].is-unread').forEach((item) => {
                item.classList.remove('is-unread');
                fetch(`/notifications/${item.dataset.notificationId}/read`, {
                    method: 'POST',
                    headers: { 'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.content || document.querySelector('input[name="_token"]')?.value || '', Accept: 'application/json' },
                }).catch(() => {});
            });
        }
    });
});

document.addEventListener('click', (event) => {
    if (!popoverItems.some(({ trigger, panel }) => trigger.contains(event.target) || panel.contains(event.target))) {
        closePopovers();
    }
});

document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        closePopovers();
    }
});

const toast = document.querySelector('#app-toast');
const toastDetail = toast?.querySelector('[data-toast-detail]');
const toastMessage = toast?.querySelector('[data-toast-message]');
const toastToggle = toast?.querySelector('[data-toast-toggle]');
const toastClose = toast?.querySelector('[data-toast-close]');
const toastPause = toast?.querySelector('[data-toast-pause]');
const toastProgress = toast?.querySelector('[data-toast-progress]');
let toastTimer;
let toastTick;
let toastRemaining = 9;
let toastPaused = false;

function hideToast() {
    if (!toast) return;
    toast.hidden = true;
    clearTimeout(toastTimer);
    clearInterval(toastTick);
}

function updateToastCountdown() {
    if (!toastMessage || !toastPause) return;
    if (toastPaused) {
        toastPause.textContent = 'Click to resume.';
        return;
    }
    toastPause.textContent = `This message will close in ${toastRemaining} seconds. Click to keep open.`;
    if (toastProgress) toastProgress.style.transform = `scaleX(${Math.max(toastRemaining, 0) / 9})`;
}

function showToast(message) {
    if (!toast || !message) return;
    toastMessage.textContent = message;
    toast.hidden = false;
    toastRemaining = 9;
    toastPaused = false;
    toastDetail?.setAttribute('hidden', '');
    toastToggle?.setAttribute('aria-expanded', 'false');
    toastToggle?.setAttribute('aria-label', 'Expand notification');
    updateToastCountdown();
    clearTimeout(toastTimer);
    clearInterval(toastTick);
    toastTick = setInterval(() => {
        if (toastPaused) return;
        toastRemaining -= 1;
        updateToastCountdown();
    }, 1000);
    toastTimer = setTimeout(hideToast, 9000);
}

if (toast?.dataset.serverToast) showToast(toast.dataset.serverToast);

toastToggle?.addEventListener('click', () => {
    const willExpand = toastDetail?.hasAttribute('hidden');
    if (willExpand) toastDetail?.removeAttribute('hidden');
    else toastDetail?.setAttribute('hidden', '');
    toastToggle.setAttribute('aria-expanded', String(willExpand));
    toastToggle.setAttribute('aria-label', willExpand ? 'Collapse notification' : 'Expand notification');
});
toastClose?.addEventListener('click', hideToast);
toastPause?.addEventListener('click', () => {
    toastPaused = !toastPaused;
    if (toastPaused) clearTimeout(toastTimer);
    else toastTimer = setTimeout(hideToast, toastRemaining * 1000);
    updateToastCountdown();
});

document.querySelectorAll('[data-toast]').forEach((button) => {
    button.addEventListener('click', () => {
        showToast(button.dataset.toast);
        closePopovers();
    });
});

function formatNotificationTime(createdAt) {
    const elapsed = Math.max(0, Math.floor((Date.now() - Date.parse(createdAt)) / 1000));
    if (elapsed < 60) return `${elapsed} second${elapsed === 1 ? '' : 's'} ago`;
    const minutes = Math.floor(elapsed / 60);
    if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
    const days = Math.floor(hours / 24);
    return `${days} day${days === 1 ? '' : 's'} ago`;
}

function refreshNotificationTimes() {
    document.querySelectorAll('[data-created-at]').forEach((element) => {
        element.textContent = formatNotificationTime(element.dataset.createdAt);
    });
}

refreshNotificationTimes();
window.setInterval(refreshNotificationTimes, 1000);

const availabilityFilters = document.querySelector('#availability-filters');
const availabilityResults = document.querySelector('#availability-results');
const scheduleFilters = document.querySelector('#schedule-filters');
const scheduleList = document.querySelector('#schedule-list');
const pageStatusLabels = { available: 'Available', occupied: 'Occupied', reserved: 'Reserved', maintenance: 'Maintenance', unavailable: 'Unavailable' };

function formatFloor(floor) {
    const number = Number(floor) + 1;
    const suffix = number === 2 ? 'nd' : (number === 3 ? 'rd' : 'th');
    return `${number}${suffix} floor`;
}

function renderAvailabilityResults(rooms) {
    if (!availabilityResults) return;
    availabilityResults.replaceChildren();
    if (!rooms.length) {
        const empty = document.createElement('p');
        empty.className = 'availability-note';
        empty.textContent = 'No rooms match this availability window.';
        availabilityResults.append(empty);
        return;
    }
    rooms.forEach((room) => {
        const card = document.createElement('article');
        card.className = 'room-directory-card availability-room-card';
        card.dataset.status = room.status;
        const top = document.createElement('div');
        top.className = 'room-directory-card-top';
        const heading = document.createElement('div');
        const name = document.createElement('h3');
        name.textContent = room.name;
        const number = document.createElement('p');
        number.className = 'room-directory-number';
        number.textContent = `Room ${room.id}`;
        heading.append(name, number);
        const badge = document.createElement('span');
        badge.className = `status-badge ${room.status}`;
        badge.textContent = pageStatusLabels[room.status] || 'Unknown status';
        top.append(heading, badge);
        const facts = document.createElement('dl');
        facts.className = 'availability-card-facts';
        [
            ['Floor', formatFloor(room.floor)],
            ['Capacity', `${room.capacity} seats`],
            ['Next available', room.next],
        ].forEach(([term, value]) => {
            const item = document.createElement('div');
            const label = document.createElement('dt');
            label.textContent = term;
            const detail = document.createElement('dd');
            detail.textContent = value;
            item.append(label, detail);
            facts.append(item);
        });
        if (Number(room.floor) === 1) {
            const action = document.createElement('a');
            action.className = 'secondary-button';
            action.href = availabilityResults.dataset.floorPlanUrl;
            action.textContent = 'View on floor plan';
            card.append(top, facts, action);
        } else {
            card.append(top, facts);
        }
        availabilityResults.append(card);
    });
}

function renderScheduleItems(items, target) {
    if (!target) return;
    target.replaceChildren();
    if (!items.length) {
        const empty = document.createElement('li');
        empty.className = 'upcoming-empty';
        empty.textContent = target.dataset.emptyMessage || 'No reservations scheduled for this floor in this month.';
        target.append(empty);
        return;
    }
    items.forEach((item, index) => {
        const starts = new Date(item.starts_at);
        const ends = new Date(item.ends_at);
        const row = document.createElement('li');
        row.className = 'schedule-entry';
        row.dataset.status = item.status;
        const time = document.createElement('span');
        time.className = 'schedule-time';
        time.textContent = starts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const track = document.createElement('span');
        track.className = 'schedule-track';
        const dot = document.createElement('i');
        dot.className = `track-dot ${index % 2 ? 'track-amber' : 'track-blue'}`;
        track.append(dot);
        const details = document.createElement('span');
        details.className = 'schedule-details';
        const title = document.createElement('strong');
        title.textContent = item.title;
        const meta = document.createElement('small');
        meta.textContent = `${item.room} · ${starts.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${starts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}–${ends.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        details.append(title, meta);
        const state = document.createElement('span');
        state.className = `reservation-state ${item.status === 'pending' ? 'is-pending' : ''}`;
        state.textContent = item.status === 'pending' ? 'Pending' : 'Approved';
        row.append(time, track, details, state);
        target.append(row);
    });
}

async function loadFloorPlanData(filters, onSuccess, messageElement) {
    const endpoint = filters?.dataset.endpoint;
    if (!endpoint) return;
    const url = new URL(endpoint, window.location.origin);
    filters.querySelectorAll('input, select').forEach((input) => {
        if (input.value) url.searchParams.set(input.id.replace(/^availability-|^schedule-/, '').replace('-input', ''), input.value);
    });
    if (messageElement) messageElement.textContent = 'Loading live room data…';
    showCveLoader('Refreshing live room data…');
    try {
        const response = await fetch(url, { headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error('Request failed');
        const payload = await parseJsonResponse(response);
        onSuccess(payload);
        if (messageElement) messageElement.textContent = `Updated ${new Date(payload.meta.generated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`;
    } catch {
        if (messageElement) messageElement.textContent = 'Live room data could not be loaded. Try again shortly.';
    } finally {
        hideCveLoader();
    }
}

if (availabilityFilters && availabilityResults) {
    const message = document.querySelector('#availability-message');
    const refresh = () => loadFloorPlanData(availabilityFilters, (payload) => renderAvailabilityResults(payload.data || []), message);
    availabilityFilters.querySelectorAll('input, select').forEach((input) => input.addEventListener('change', refresh));
    refresh();
}

if (scheduleFilters && scheduleList) {
    const message = document.querySelector('#schedule-message');
    const refresh = () => loadFloorPlanData(scheduleFilters, (payload) => renderScheduleItems(payload.upcoming || [], scheduleList), message);
    scheduleFilters.querySelectorAll('input, select').forEach((input) => input.addEventListener('change', refresh));
    refresh();
}

const directoryMessage = document.querySelector('#directory-message');
const directoryGrid = document.querySelector('#room-directory-grid');

if (directoryMessage && directoryGrid) {
    const buildingSelect = document.querySelector('#directory-building');
    const floorSelect = document.querySelector('#directory-floor');
    const statusSelect = document.querySelector('#directory-status');
    const typeSelect = document.querySelector('#directory-type');
    const capacityInput = document.querySelector('#directory-capacity');
    const statuses = {
        available: 'Available',
        occupied: 'Occupied',
        reserved: 'Reserved',
        maintenance: 'Maintenance',
        unavailable: 'Unavailable',
    };
    let requestId = 0;
    let capacityTimer;

    function renderDirectory(rooms) {
        directoryGrid.replaceChildren();

        rooms.forEach((room) => {
            const card = document.createElement('article');
            card.className = 'room-directory-card';

            const top = document.createElement('div');
            top.className = 'room-directory-card-top';
            const heading = document.createElement('div');
            const label = document.createElement('p');
            label.className = 'eyebrow';
            label.textContent = 'DATABASE SPACE';
            const name = document.createElement('h3');
            name.textContent = room.name;
            const number = document.createElement('p');
            number.className = 'room-directory-number';
            number.textContent = `Room ${room.id}`;
            heading.append(label, name, number);

            const badge = document.createElement('span');
            const statusLabel = statuses[room.status] ?? 'Unknown status';
            badge.className = `status-badge ${statuses[room.status] ? room.status : 'unavailable'}`;
            badge.textContent = statusLabel;
            top.append(heading, badge);

            const facts = document.createElement('dl');
            facts.className = 'directory-facts';
            [
                ['Building', room.building],
                ['Floor', room.floor],
                ['Capacity', `${room.capacity} seats`],
                ['Room type', room.type || 'General room'],
                ['Equipment', room.equipment],
                ['Next availability', room.next],
            ].forEach(([term, value]) => {
                const item = document.createElement('div');
                const description = document.createElement('dt');
                description.textContent = term;
                const detail = document.createElement('dd');
                detail.textContent = value;
                item.append(description, detail);
                facts.append(item);
            });

            const actions = document.createElement('div');
            actions.className = 'room-card-actions';
            let floorPlanLink = null;
            if (Number(room.floor_number) === 1) {
                floorPlanLink = document.createElement('a');
                floorPlanLink.className = 'text-link';
                floorPlanLink.href = directoryGrid.dataset.floorPlanUrl;
                floorPlanLink.textContent = 'View in 3D';
            }
            const reservationLink = document.createElement('a');
            reservationLink.className = 'text-link';
            reservationLink.href = directoryGrid.dataset.reservationsUrl;
            reservationLink.textContent = 'Reservation steps';

            const scheduleLink = document.createElement('a');
            scheduleLink.className = 'text-link';
            scheduleLink.href = directoryGrid.dataset.scheduleUrl;
            scheduleLink.textContent = 'View schedule';
            if (floorPlanLink) actions.append(floorPlanLink);
            actions.append(reservationLink, scheduleLink);

            card.append(top, facts, actions);
            directoryGrid.append(card);
        });

        directoryMessage.textContent = rooms.length
            ? `${rooms.length} room${rooms.length === 1 ? '' : 's'} match the selected filters.`
            : 'No rooms match the selected filters.';
    }

    async function loadDirectory() {
        const activeRequestId = ++requestId;
        directoryMessage.textContent = 'Loading room inventory…';
        directoryGrid.setAttribute('aria-busy', 'true');
        showCveLoader('Loading room inventory…');

        try {
            const url = new URL(directoryMessage.dataset.endpoint, window.location.origin);
            const filters = {
                building_id: buildingSelect?.value,
                floor_id: floorSelect?.value,
                type: typeSelect?.value,
                capacity: capacityInput?.value,
                status: statusSelect?.value,
            };

            Object.entries(filters).forEach(([key, value]) => {
                if (value && value !== 'all') {
                    url.searchParams.set(key, value);
                }
            });

            const response = await fetch(url, { headers: { Accept: 'application/json' } });

            if (!response.ok) {
                throw new Error(`Room directory request failed with status ${response.status}.`);
            }

            const payload = await parseJsonResponse(response);
            if (!Array.isArray(payload.data) || activeRequestId !== requestId) {
                return;
            }

            renderDirectory(payload.data);
        } catch (error) {
            if (activeRequestId !== requestId) {
                return;
            }

            directoryGrid.replaceChildren();
            directoryMessage.textContent = 'Room inventory could not be loaded. Check the connection and try again.';
            console.error(error);
        } finally {
            if (activeRequestId === requestId) {
                directoryGrid.setAttribute('aria-busy', 'false');
                hideCveLoader();
            }
        }
    }

    buildingSelect?.addEventListener('change', () => {
        if (floorSelect) {
            floorSelect.value = '';
        }

        loadDirectory();
    });
    [floorSelect, statusSelect, typeSelect].forEach((select) => select?.addEventListener('change', loadDirectory));
    capacityInput?.addEventListener('input', () => {
        window.clearTimeout(capacityTimer);
        capacityTimer = window.setTimeout(loadDirectory, 250);
    });
    loadDirectory();
}

(() => {
    const userManagementPage = document.querySelector('[data-user-management]');
    if (!userManagementPage) return;

    const userSearchInput = userManagementPage.querySelector('#user-roster-search');
    const userRosterRows = [...userManagementPage.querySelectorAll('[data-user-roster-row]')];
    const userNoResultsRow = userManagementPage.querySelector('[data-user-no-results]');
    const userRosterCount = userManagementPage.querySelector('[data-user-roster-count]');
    const userEditDialog = userManagementPage.querySelector('[data-user-edit-dialog]');
    const userEditForm = userManagementPage.querySelector('[data-user-edit-form]');
    const userEditFields = userManagementPage.querySelector('[data-user-edit-fields]');
    const userEditStatus = userManagementPage.querySelector('[data-user-edit-status]');
    const userEditSaveButton = userManagementPage.querySelector('[data-user-edit-save]');
    const sensitiveReauthentication = userManagementPage.querySelector('[data-sensitive-reauthentication]');
    const userEmailVerification = userManagementPage.querySelector('[data-user-email-verification]');
    let userEditTrigger = null;
    let previousSearch = '';
    let previousMatches = userRosterRows;

    const updateUserRoster = () => {
        const searchTerm = userSearchInput.value.trim().toLocaleLowerCase();
        const rowsToCheck = searchTerm.startsWith(previousSearch) ? previousMatches : userRosterRows;
        const matches = [];

        for (const row of rowsToCheck) {
            const matchesSearch = !searchTerm || (row.dataset.search ?? '').includes(searchTerm);
            row.hidden = !matchesSearch;
            if (matchesSearch) matches.push(row);
        }

        previousSearch = searchTerm;
        previousMatches = matches;
        userNoResultsRow.hidden = matches.length > 0;
        userRosterCount.textContent = searchTerm
            ? `Showing ${matches.length} of ${userRosterRows.length} accounts`
            : `Showing ${userRosterRows.length} user accounts`;
    };

    userSearchInput.addEventListener('input', updateUserRoster);

    const setUserField = (name, value) => {
        const field = userEditForm.elements.namedItem(name);
        if (field) field.value = value ?? '';
    };

    const loadUserForEditing = async (button) => {
        userEditTrigger = button;
        userEditForm.dataset.editUrl = button.dataset.editUrl;
        userEditForm.dataset.updateUrl = button.dataset.updateUrl;
        userEditForm.reset();
        userEditFields.disabled = true;
        userEditSaveButton.disabled = true;
        userEditStatus.classList.remove('is-error', 'is-success');
        userEditStatus.textContent = 'Loading account details…';
        userEditDialog.showModal();

        try {
            const response = await fetch(userEditForm.dataset.editUrl, {
                headers: { Accept: 'application/json' },
            });
            const result = await parseJsonResponse(response);
            if (!response.ok) throw new Error(result.message || 'The account details could not be loaded.');

            const user = result.user;
            setUserField('name', user.name);
            setUserField('email', user.email);
            setUserField('student_number', user.student_number);
            setUserField('course', user.course);
            setUserField('contact_number', user.contact_number);
            setUserField('emergency_contact', user.emergency_contact);
            setUserField('organization_id', user.organization_id);
            setUserField('role', user.role);
            setUserField('is_active', user.is_active ? '1' : '0');
            userEditForm.elements.email_verified.checked = Boolean(user.email_verified);
            userEditForm.dataset.originalEmail = user.email;
            userEditForm.dataset.originalEmailVerified = String(Boolean(user.email_verified));
            userEditForm.dataset.originalVerificationStatus = user.email_verified_at ?? 'Not verified';
            userEditForm.dataset.originalRole = user.role;

            const preferences = user.preferences ?? {};
            userEditForm.elements.pref_in_app_notifications.checked = Boolean(preferences.in_app_notifications);
            userEditForm.elements.pref_reservation_updates.checked = Boolean(preferences.reservation_updates);
            userEditForm.elements.pref_equipment_updates.checked = Boolean(preferences.equipment_updates);
            setUserField('default_duration_minutes', preferences.default_duration_minutes ?? 120);
            userEmailVerification.textContent = user.email_verified_at ?? 'Not verified';

            userEditFields.disabled = false;
            userEditSaveButton.disabled = false;
            userEditStatus.textContent = '';
            userEditForm.elements.name.focus();
        } catch (error) {
            userEditStatus.classList.add('is-error');
            userEditStatus.textContent = error instanceof Error ? error.message : 'The account details could not be loaded.';
        }
    };

    userEditForm.elements.email.addEventListener('input', () => {
        const emailWasChanged = userEditForm.elements.email.value.trim().toLocaleLowerCase()
            !== (userEditForm.dataset.originalEmail ?? '').toLocaleLowerCase();

        if (emailWasChanged) {
            userEditForm.elements.email_verified.checked = false;
            userEmailVerification.textContent = 'A changed email needs verification';
        } else {
            userEditForm.elements.email_verified.checked = userEditForm.dataset.originalEmailVerified === 'true';
            userEmailVerification.textContent = userEditForm.dataset.originalVerificationStatus ?? 'Not verified';
        }
    });

    const updateSensitiveReauthentication = () => {
        const emailChanged = userEditForm.elements.email.value.trim().toLocaleLowerCase()
            !== (userEditForm.dataset.originalEmail ?? '').toLocaleLowerCase();
        const roleChanged = userEditForm.elements.role.value !== (userEditForm.dataset.originalRole ?? '');
        const passwordChanged = userEditForm.elements.password.value.trim() !== '';
        const isSensitiveChange = emailChanged || roleChanged || passwordChanged;

        sensitiveReauthentication.hidden = !isSensitiveChange;
        userEditForm.elements.admin_password.required = isSensitiveChange;
        userEditForm.elements.admin_mfa_code.required = isSensitiveChange;
    };

    userEditForm.elements.role.addEventListener('change', updateSensitiveReauthentication);
    userEditForm.elements.password.addEventListener('input', updateSensitiveReauthentication);
    userEditForm.elements.email.addEventListener('input', updateSensitiveReauthentication);

    userManagementPage.addEventListener('click', (event) => {
        const closeButton = event.target.closest('[data-user-edit-close]');
        if (closeButton) {
            userEditDialog.close();
            return;
        }

        const editButton = event.target.closest('[data-user-edit]');
        if (editButton) loadUserForEditing(editButton);
    });

    userEditDialog.addEventListener('close', () => {
        if (userEditTrigger?.isConnected && !userEditTrigger.closest('tr')?.hidden) {
            userEditTrigger.focus();
        } else {
            userSearchInput.focus();
        }
        userEditTrigger = null;
    });

    const updateRosterRow = (user) => {
        const row = userManagementPage.querySelector(`[data-user-id="${CSS.escape(String(user.id))}"]`);
        if (!row) return;

        row.dataset.search = user.search;
        row.querySelector('[data-user-name]').textContent = user.name || '—';
        row.querySelector('[data-user-student-number]').textContent = `User #${user.id} · Student no. ${user.student_number || '—'}`;
        row.querySelector('[data-user-course]').textContent = user.course || '—';
        row.querySelector('[data-user-organization]').textContent = user.organization_id || 'No organization';
        row.querySelector('[data-user-contact]').textContent = user.contact_number || '—';
        row.querySelector('[data-user-emergency-contact]').textContent = user.emergency_contact || '—';
        row.querySelector('[data-user-email]').textContent = user.email_masked;
        row.querySelector('[data-user-email-status]').textContent = user.email_status;
        row.querySelector('[data-user-preferences]').textContent = user.preference_summary;
        row.querySelector('[data-user-role]').textContent = user.role.charAt(0).toUpperCase() + user.role.slice(1);
        row.querySelector('[data-user-created]').textContent = user.created_at;
        row.querySelector('[data-user-updated]').textContent = user.updated_at;
        row.querySelector('[data-mobile-profile]').textContent = `${user.course || '—'} · ${user.organization_id || 'No organization'}`;
        row.querySelector('[data-mobile-account-overview]').textContent = `${user.email_masked} · ${user.email_status} · ${user.role.charAt(0).toUpperCase() + user.role.slice(1)} · ${user.is_active ? 'Active' : 'Inactive'}`;
        row.querySelector('[data-mobile-contact]').textContent = user.contact_number || '—';
        row.querySelector('[data-mobile-emergency]').textContent = user.emergency_contact || '—';
        row.querySelector('[data-mobile-preferences]').textContent = user.preference_summary;
        row.querySelector('[data-mobile-created]').textContent = user.created_at;
        row.querySelector('[data-mobile-updated]').textContent = user.updated_at;

        const status = row.querySelector('[data-user-status]');
        status.textContent = user.is_active ? 'Active' : 'Inactive';
        status.classList.toggle('is-active', user.is_active);
        status.classList.toggle('is-inactive', !user.is_active);
        row.querySelector('[data-user-edit]').setAttribute('aria-label', `Edit ${user.name || `user ${user.id}`}`);
    };

    userEditForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        userEditSaveButton.disabled = true;
        userEditStatus.classList.remove('is-error', 'is-success');
        userEditStatus.textContent = 'Saving changes…';

        const payload = Object.fromEntries(new FormData(userEditForm).entries());
        payload.is_active = payload.is_active === '1';
        payload.email_verified = userEditForm.elements.email_verified.checked;
        payload.preferences = {
            in_app_notifications: userEditForm.elements.pref_in_app_notifications.checked,
            reservation_updates: userEditForm.elements.pref_reservation_updates.checked,
            equipment_updates: userEditForm.elements.pref_equipment_updates.checked,
            default_duration_minutes: Number(userEditForm.elements.default_duration_minutes.value),
        };

        try {
            const response = await fetch(userEditForm.dataset.updateUrl, {
                method: 'PUT',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.content ?? '',
                },
                body: JSON.stringify(payload),
            });
            const result = await parseJsonResponse(response);

            if (!response.ok) {
                const validationMessages = Object.values(result.errors ?? {}).flat();
                throw new Error(validationMessages.join(' ') || result.message || 'The changes could not be saved.');
            }

            updateRosterRow(result.user);
            updateUserRoster();
            userEditForm.elements.password.value = '';
            userEditForm.elements.password_confirmation.value = '';
            userEditForm.elements.admin_password.value = '';
            userEditForm.elements.admin_mfa_code.value = '';
            userEditForm.dataset.originalEmail = userEditForm.elements.email.value.trim();
            userEditForm.dataset.originalRole = userEditForm.elements.role.value;
            updateSensitiveReauthentication();
            userEditStatus.classList.add('is-success');
            userEditStatus.textContent = result.sessions_revoked
                ? `${result.message} The affected account's other sessions were revoked.`
                : result.message;
        } catch (error) {
            userEditStatus.classList.add('is-error');
            userEditStatus.textContent = error instanceof Error ? error.message : 'The changes could not be saved.';
        } finally {
            userEditSaveButton.disabled = false;
        }
    });
})();

(() => {
    const challengeForm = document.querySelector('[data-mfa-challenge-form]');
    if (!challengeForm) return;

    const authenticatorMode = challengeForm.querySelector('[data-mfa-authenticator-mode]');
    const recoveryMode = challengeForm.querySelector('[data-mfa-recovery-mode]');
    const authenticatorInput = authenticatorMode?.querySelector('input[name="code"]');
    const recoveryInput = recoveryMode?.querySelector('input[name="code"]');
    const recoveryToggle = challengeForm.querySelector('[data-mfa-show-recovery]');
    const authenticatorToggle = challengeForm.querySelector('[data-mfa-show-authenticator]');

    function setChallengeMode(useRecoveryCode) {
        authenticatorMode.hidden = useRecoveryCode;
        recoveryMode.hidden = !useRecoveryCode;
        authenticatorInput.disabled = useRecoveryCode;
        authenticatorInput.required = !useRecoveryCode;
        recoveryInput.disabled = !useRecoveryCode;
        recoveryInput.required = useRecoveryCode;
        (useRecoveryCode ? recoveryInput : authenticatorInput).focus();
    }

    recoveryToggle?.addEventListener('click', () => setChallengeMode(true));
    authenticatorToggle?.addEventListener('click', () => setChallengeMode(false));
})();

(() => {
    const otpEntry = document.querySelector('[data-otp-entry]');
    const otpInput = otpEntry?.querySelector('[name="code"]');
    const otpCells = [...(otpEntry?.querySelectorAll('[data-otp-cell]') ?? [])];

    if (otpInput && otpCells.length > 0) {
        const updateOtpCells = () => {
            const digits = otpInput.value.replace(/\D/g, '').slice(0, otpCells.length);

            if (otpInput.value !== digits) {
                otpInput.value = digits;
            }

            const currentIndex = Math.min(digits.length, otpCells.length - 1);

            otpCells.forEach((cell, index) => {
                const digit = digits[index];
                cell.textContent = digit ?? '_';
                cell.classList.toggle('is-filled', Boolean(digit));
                cell.classList.toggle('is-current', document.activeElement === otpInput && index === currentIndex);
            });
        };

        otpInput.addEventListener('input', updateOtpCells);
        otpInput.addEventListener('focus', updateOtpCells);
        otpInput.addEventListener('blur', updateOtpCells);
        otpInput.addEventListener('paste', (event) => {
            const pastedText = event.clipboardData?.getData('text') ?? '';
            const digits = pastedText.replace(/\D/g, '').slice(0, otpCells.length);

            if (digits.length > 0) {
                event.preventDefault();
                otpInput.value = digits;
                updateOtpCells();
            }
        });

        updateOtpCells();
    }

    const passwordInput = document.querySelector('[data-password-input]');
    const passwordConfirmation = document.querySelector('[data-password-confirmation]');
    const passwordRequirementList = document.querySelector('[data-password-requirements]');

    if (!passwordInput || !passwordRequirementList) {
        return;
    }

    const passwordStatus = document.querySelector('[data-password-status]');
    const passwordMatch = document.querySelector('[data-password-match]');
    const requirementChecks = {
        length: (value) => Array.from(value).length >= 15,
        uppercase: (value) => /[A-Z]/.test(value),
        number: (value) => /[0-9]/.test(value),
        special: (value) => /[^A-Za-z0-9]/.test(value),
    };
    const requirementNames = Array.from(passwordRequirementList.querySelectorAll('[data-password-rule]'))
        .map((rule) => rule.dataset.passwordRule)
        .filter((name) => Object.hasOwn(requirementChecks, name));
    let previousRequirementState = '';

    const updatePasswordFeedback = () => {
        const value = passwordInput.value;
        const state = requirementNames.map((name) => [name, requirementChecks[name](value)]);

        for (const [name, isValid] of state) {
            const rule = passwordRequirementList.querySelector(`[data-password-rule="${name}"]`);
            const icon = rule?.querySelector('.password-rule-icon');

            rule?.classList.toggle('is-valid', isValid);
            if (icon) {
                icon.textContent = isValid ? '✓' : '×';
            }
        }

        const serializedState = state.map(([, isValid]) => Number(isValid)).join('');
        if (passwordStatus && serializedState !== previousRequirementState) {
            const unmetCount = state.filter(([, isValid]) => !isValid).length;
            passwordStatus.textContent = unmetCount === 0
                ? 'All password requirements are met.'
                : `${unmetCount} password requirement${unmetCount === 1 ? '' : 's'} remaining.`;
        }
        previousRequirementState = serializedState;

        if (passwordConfirmation && passwordMatch) {
            const hasConfirmation = passwordConfirmation.value.length > 0;
            const valuesMatch = hasConfirmation && passwordConfirmation.value === value;

            passwordMatch.hidden = !hasConfirmation;
            passwordMatch.classList.toggle('is-valid', valuesMatch);
            passwordMatch.textContent = hasConfirmation
                ? `${valuesMatch ? '✓' : '×'} ${valuesMatch ? 'Passwords match.' : 'Passwords do not match.'}`
                : '';
        }
    };

    passwordInput.addEventListener('input', updatePasswordFeedback);
    passwordConfirmation?.addEventListener('input', updatePasswordFeedback);
    updatePasswordFeedback();
})();

(() => {
    const settings = document.querySelector('[data-browser-push]');

    if (!settings || settings.dataset.configured !== 'true') {
        return;
    }

    const toggle = settings.querySelector('[data-browser-push-toggle]');
    const status = settings.querySelector('[data-browser-push-status]');
    const preference = settings.querySelector('[data-browser-push-preference]');
    let subscription = null;
    let pushEnabled = settings.dataset.enabled === 'true';
    let registration = null;

    if (!toggle || !status || !preference) {
        return;
    }

    const setStatus = (message) => {
        status.textContent = message;
    };

    const decodeApplicationServerKey = (encodedKey) => {
        const paddedKey = encodedKey.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(encodedKey.length / 4) * 4, '=');
        const rawKey = atob(paddedKey);

        return Uint8Array.from(rawKey, (character) => character.charCodeAt(0));
    };

    const sendSubscription = async (method, url, payload) => {
        const response = await fetch(url, {
            method,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.content ?? '',
            },
            body: JSON.stringify(payload),
        });
        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(result.message || 'Browser notification settings could not be saved.');
        }

        return result;
    };

    const updateButton = () => {
        toggle.textContent = subscription && pushEnabled
            ? 'Disable on this device'
            : 'Enable on this device';
    };

    const loadExistingSubscription = async () => {
        if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
            toggle.disabled = true;
            setStatus('This browser does not support push notifications.');
            return;
        }

        if (Notification.permission === 'denied') {
            setStatus('Notifications are blocked for this site. Allow them in your browser settings to enable alerts.');
            return;
        }

        if (Notification.permission !== 'granted') {
            return;
        }

        try {
            registration = await navigator.serviceWorker.register(settings.dataset.serviceWorkerUrl, { scope: '/' });
            subscription = await registration.pushManager.getSubscription();

            if (subscription && pushEnabled) {
                await sendSubscription('POST', settings.dataset.storeUrl, subscription.toJSON());
                setStatus('Browser notifications are enabled on this device.');
            } else if (subscription) {
                setStatus('This browser has a saved subscription, but alerts are turned off for your account.');
            }

            updateButton();
        } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Browser notification status could not be loaded.');
        }
    };

    const disablePush = async () => {
        if (!subscription) {
            pushEnabled = false;
            setStatus('Browser notifications will be turned off for this account when you save settings.');
            return;
        }

        const result = await sendSubscription('DELETE', settings.dataset.destroyUrl, { endpoint: subscription.endpoint });
        await subscription.unsubscribe();
        subscription = null;
        preference.checked = result.enabled;
        pushEnabled = result.enabled;
        setStatus(result.enabled
            ? 'Browser notifications are off on this device. Other registered devices can still receive alerts.'
            : 'Browser notifications are turned off.');
        updateButton();
    };

    const enablePush = async () => {
        if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
            throw new Error('This browser does not support push notifications.');
        }

        const permission = Notification.permission === 'granted'
            ? 'granted'
            : await Notification.requestPermission();

        if (permission !== 'granted') {
            throw new Error(permission === 'denied'
                ? 'Notifications are blocked for this site. Allow them in your browser settings to enable alerts.'
                : 'Allow notifications in the browser prompt to enable alerts.');
        }

        registration ??= await navigator.serviceWorker.register(settings.dataset.serviceWorkerUrl, { scope: '/' });
        subscription ??= await registration.pushManager.getSubscription();
        subscription ??= await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: decodeApplicationServerKey(settings.dataset.publicKey),
        });

        await sendSubscription('POST', settings.dataset.storeUrl, subscription.toJSON());
        preference.checked = true;
        pushEnabled = true;
        setStatus('Browser notifications are enabled on this device.');
        updateButton();
    };

    const runPushUpdate = async (shouldEnable) => {
        toggle.disabled = true;

        try {
            if (shouldEnable) {
                await enablePush();
            } else {
                await disablePush();
            }
        } catch (error) {
            preference.checked = pushEnabled;
            setStatus(error instanceof Error ? error.message : 'Browser notifications could not be updated.');
        } finally {
            toggle.disabled = false;
        }
    };

    toggle.addEventListener('click', () => {
        void runPushUpdate(!(subscription && pushEnabled));
    });
    preference.addEventListener('change', () => {
        void runPushUpdate(preference.checked);
    });

    loadExistingSubscription();
})();

