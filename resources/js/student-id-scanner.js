let ocrWorkerPromise;
let jsQrDecoderPromise;

const supportedBarcodeFormats = [
    'qr_code',
    'pdf417',
    'code_128',
    'code_39',
    'data_matrix',
    'aztec',
];

export function extractStudentNumber(value) {
    const text = String(value ?? '').replace(/\u00a0/g, ' ').trim();
    const signInQrMatch = text.match(/^CVRLOGIN:([A-Z0-9]{12})$/i);
    if (signInQrMatch) {
        return `CVRLOGIN:${signInQrMatch[1].toUpperCase()}`;
    }

    const labeledMatch = text.match(/(?:student\s*(?:id|n[o0]\.?|number)|stud\.?\s*n[o0]\.?|id\s*(?:n[o0]\.?|number))[\s.:#-]*([a-z0-9][a-z0-9-]{3,31})/i);
    if (labeledMatch) {
        return normalizeStudentNumber(labeledMatch[1]);
    }

    const compactValue = text.toUpperCase();
    if (!/\s/.test(compactValue) && /^[A-Z0-9][A-Z0-9-]{3,31}$/.test(compactValue) && (compactValue.match(/\d/g) ?? []).length >= 4) {
        return compactValue;
    }

    const candidateText = text
        .split(/\r?\n/)
        .filter((line) => (
            !/(?:course|program|degree|strand|date|birth|year|contact|phone|mobile|emergency|email|address)/i.test(line)
            && !isStudentCardCourseLine(line)
        ))
        .join('\n');
    const candidates = [...candidateText.matchAll(/(?<![A-Z0-9])(?:[A-Z]{2,5}-)?\d{4,16}(?:-\d{2,8})*(?![A-Z0-9])/gi)]
        .map((match) => normalizeStudentNumber(match[0]))
        .filter(Boolean);
    const distinctCandidates = [...new Set(candidates)];

    return distinctCandidates.length === 1 ? distinctCandidates[0] : '';
}

export function setStudentIdScannerStatus(status, message, state = 'info') {
    if (!status) {
        return;
    }

    status.textContent = message;
    status.dataset.state = state;
}

function normalizeStudentNumber(value) {
    const normalized = String(value ?? '').toUpperCase().replace(/[\s:]/g, '');

    return /^[A-Z0-9][A-Z0-9-]{3,31}$/.test(normalized) && (normalized.match(/\d/g) ?? []).length >= 4
        ? normalized
        : '';
}

export function buildCampusEmail(fullName, studentNumber) {
    const suffixes = new Set(['jr', 'sr', 'ii', 'iii', 'iv']);
    const nameParts = String(fullName ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .match(/[a-z0-9]+/g) ?? [];
    const usableNameParts = nameParts.filter((part) => !suffixes.has(part));
    const studentId = String(studentNumber ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

    if (usableNameParts.length < 2 || !studentId) {
        return '';
    }

    const initials = usableNameParts.slice(0, 2).map((part) => part[0]).join('');
    const surname = usableNameParts[usableNameParts.length - 1];

    return `${initials}${surname}${studentId}@navotaspolytechniccollege.edu.ph`;
}

export function extractStudentCardFrontDetails(value) {
    const {
        studentNumber,
        fullName,
        firstName,
        middleName,
        lastName,
        course,
    } = readStudentCardFrontDetails(value);

    return {
        studentNumber,
        fullName,
        firstName,
        middleName,
        lastName,
        course,
        email: buildCampusEmail(fullName, studentNumber),
    };
}

function readStudentCardFrontDetails(value) {
    const text = String(value ?? '').replace(/\u00a0/g, ' ');
    const lines = normalizedCardLines(text);
    const name = extractStudentCardName(lines);
    const course = extractStudentCardCourse(lines);
    const studentNumber = extractStudentNumber(text);

    return {
        studentNumber,
        fullName: name.value,
        firstName: name.firstName,
        middleName: name.middleName,
        lastName: name.lastName,
        course,
        nameScore: name.score,
    };
}

function extractStudentCardName(lines) {
    const componentNames = { first: '', middle: '', last: '' };
    const componentLabel = /^(first|given|middle|last|family|surname)\s*(?:name)?\s*[:#-]?\s*(.*)$/i;

    lines.forEach((line, index) => {
        const match = line.match(componentLabel);
        if (!match) {
            return;
        }

        const component = /^(?:first|given)$/i.test(match[1])
            ? 'first'
            : /^(?:last|family|surname)$/i.test(match[1])
                ? 'last'
                : 'middle';
        const value = match[2].trim() || (isStudentCardNameFragment(lines[index + 1]) ? lines[index + 1] : '');
        if (value) {
            componentNames[component] = value;
        }
    });

    const componentName = normalizeStudentCardName(
        [componentNames.first, componentNames.middle, componentNames.last].filter(Boolean).join(' '),
    );
    if (componentNames.first && componentNames.last) {
        return {
            value: componentName,
            firstName: componentNames.first,
            middleName: componentNames.middle,
            lastName: componentNames.last,
            score: scoreStudentCardName(componentName, true),
        };
    }

    const nameLabel = /^(?:(?:student|full)\s+)?name(?:\s+of\s+(?:student|cardholder))?\s*[:#-]?\s*(.*)$/i;
    const labeledNames = [];
    lines.forEach((line, index) => {
        const match = line.match(nameLabel);
        if (!match) {
            return;
        }

        const nameLines = [];
        if (isStudentCardNameFragment(match[1])) {
            nameLines.push(match[1]);
        }
        for (let nextIndex = index + 1; nextIndex < Math.min(lines.length, index + 4); nextIndex += 1) {
            if (isStudentCardNameBoundary(lines[nextIndex])) {
                break;
            }
            if (isStudentCardNameFragment(lines[nextIndex])) {
                nameLines.push(lines[nextIndex]);
            }
        }

        const name = normalizeStudentCardName(nameLines.join(' '));
        if (name.value) {
            labeledNames.push({ ...name, score: scoreStudentCardName(name.value, true) });
        }
    });
    if (labeledNames.length > 0) {
        return labeledNames.sort((first, second) => second.score - first.score)[0];
    }

    const candidateRuns = [];
    let currentRun = [];
    const saveCurrentRun = () => {
        if (currentRun.length > 0) {
            const name = normalizeStudentCardName(currentRun.join(' '));
            if (name.value) {
                candidateRuns.push({ ...name, score: scoreStudentCardName(name.value, false) });
            }
        }
        currentRun = [];
    };

    lines.forEach((line) => {
        if (isStudentCardNameText(line)) {
            currentRun.push(line);
        } else {
            saveCurrentRun();
        }
    });
    saveCurrentRun();

    return candidateRuns.sort((first, second) => second.score - first.score)[0] ?? {
        value: '',
        firstName: '',
        middleName: '',
        lastName: '',
        score: 0,
    };
}

function extractStudentCardCourse(lines) {
    const courseLabel = /^(?:course|program|degree|strand)\s*[:#-]?\s*(.*)$/i;
    for (let index = 0; index < lines.length; index += 1) {
        const match = lines[index].match(courseLabel);
        if (!match) {
            continue;
        }

        const value = match[1].trim() || lines[index + 1] || '';
        const isAnotherField = isStudentCardLabel(value)
            || /^(?:(?:student|full)\s+)?name(?:\s+of\s+(?:student|cardholder))?\s*[:#-]?$/i.test(value)
            || Boolean(extractStudentNumber(value));

        return isAnotherField ? '' : value;
    }

    return lines.find(isStudentCardCourseLine) ?? '';
}

function isStudentCardNameText(value) {
    const line = String(value ?? '').trim();

    return /\p{L}{2}/u.test(line)
        && !/\d/.test(line)
        && !isStudentCardLabel(line)
        && !isStudentCardCourseLine(line)
        && !/^(?:course|program|degree|strand|first|given|middle|last|family|surname)\s*(?:name)?\s*[:#-]/i.test(line)
        && !extractStudentNumber(line);
}

function isStudentCardNameFragment(value) {
    return isStudentCardNameText(value) || /^\p{L}\.?$/u.test(String(value ?? '').trim());
}

function isStudentCardNameBoundary(value) {
    const line = String(value ?? '').trim();

    return !line
        || isStudentCardLabel(line)
        || isStudentCardCourseLine(line)
        || /^(?:course|program|degree|strand|student\s*(?:id|n[o0]|number)|stud\.?\s*n[o0])\b/i.test(line)
        || Boolean(extractStudentNumber(line));
}

function normalizeStudentCardName(value) {
    const name = String(value ?? '')
        .replace(/\s+/g, ' ')
        .replace(/^[\s,;:.]+|[\s,;:.]+$/g, '')
        .trim();
    const commaIndex = name.indexOf(',');

    if (commaIndex > 0 && commaIndex < name.length - 1) {
        const lastName = name.slice(0, commaIndex).trim();
        const givenNames = name.slice(commaIndex + 1).replace(/,/g, ' ').trim().split(/\s+/).filter(Boolean);
        const middleInitialIndex = givenNames.findIndex((part, index) => index > 0 && /^\p{L}\.?$/u.test(part));
        const firstName = middleInitialIndex >= 0
            ? givenNames.slice(0, middleInitialIndex).join(' ')
            : givenNames.shift() ?? '';
        const middleName = middleInitialIndex >= 0
            ? givenNames.slice(middleInitialIndex).join(' ')
            : givenNames.join(' ');

        return {
            value: [firstName, middleName, lastName].filter(Boolean).join(' '),
            firstName,
            middleName,
            lastName,
        };
    }

    const nameParts = name.split(/\s+/).filter(Boolean);
    const middleInitialIndex = nameParts.findIndex((part, index) => (
        index > 0
        && index < nameParts.length - 1
        && /^\p{L}\.?$/u.test(part)
    ));
    const firstName = middleInitialIndex >= 0
        ? nameParts.slice(0, middleInitialIndex).join(' ')
        : nameParts[0] ?? '';
    const middleName = middleInitialIndex >= 0
        ? nameParts[middleInitialIndex]
        : nameParts.slice(1, -1).join(' ');
    const lastName = middleInitialIndex >= 0
        ? nameParts.slice(middleInitialIndex + 1).join(' ')
        : nameParts.length > 1 ? nameParts[nameParts.length - 1] : '';

    return {
        value: [firstName, middleName, lastName].filter(Boolean).join(' '),
        firstName,
        middleName,
        lastName,
    };
}

function scoreStudentCardName(value, hasLabel) {
    const name = String(value ?? '');
    const words = name.match(/\p{L}+/gu) ?? [];
    let score = words.length >= 2 ? 8 : 0;

    if (words.length >= 2 && words.length <= 5) {
        score += 3;
    }
    if (name.includes(',')) {
        score += 2;
    }
    if (hasLabel) {
        score += 5;
    }

    return score;
}

export function extractStudentCardBackDetails(value) {
    const text = String(value ?? '').replace(/\u00a0/g, ' ');
    const lines = normalizedCardLines(text);
    const emergencyLine = lines.findIndex((line) => /in\s+case.*emergency|emergency/i.test(line));
    const emergencyText = emergencyLine >= 0 ? lines.slice(emergencyLine + 1).join('\n') : '';
    const emergencyContactName = emergencyText
        .split(/\r?\n/)
        .find((line) => /\p{L}{2}/u.test(line) && !isStudentCardLabel(line) && !/contact\s*person/i.test(line) && !/\d/.test(line)) ?? '';
    const emergencyPhone = extractPhoneNumbers(emergencyText)[0] ?? '';
    const personalContactText = emergencyLine >= 0 ? lines.slice(0, emergencyLine).join('\n') : text;
    const contactNumber = extractPhoneNumbers(personalContactText)[0] ?? '';

    return {
        contactNumber,
        emergencyContact: [emergencyContactName, emergencyPhone].filter(Boolean).join(' · '),
    };
}

function normalizedCardLines(value) {
    return String(value ?? '')
        .split(/\r?\n/)
        .map((line) => line.replace(/[|{}\[\]]/g, ' ').replace(/\s+/g, ' ').trim())
        .filter(Boolean);
}

function isStudentCardLabel(value) {
    return /(?:\b(?:school|college|university|polytechnic|institution|signature|validation|student\s*(?:id|n[o0]|number|name)|stud\.?\s*n[o0]|(?:first|given|middle|last|family)\s+name|surname|contact|emergency|notify|course|program|degree|strand|date\s+of|birth|address|street|road|city|barangay|brgy|district|avenue|boulevard|postal|zip|year\s+level|section|gender|nationality|email|phone|barcode|organizational\s+id)\b)/i.test(value);
}

function isStudentCardCourseLine(value) {
    return /\b(?:associate|bachelor|master|diploma|certificate|degree|major|undergraduate|graduate|information\s+systems?|computer\s+science|engineering|technology|education|business|accountancy|hospitality|tourism|automotive|electronics)\b/i.test(value);
}

function extractPhoneNumbers(value) {
    return [...String(value ?? '').matchAll(/(?:\+?\d[\d\s().-]{6,}\d)/g)]
        .map((match) => match[0].replace(/[Oo]/g, '0').replace(/[^\d+]/g, ''))
        .filter((number) => number.replace(/\D/g, '').length >= 8 && number.replace(/\D/g, '').length <= 15);
}

function loadQrDecoder() {
    if (!jsQrDecoderPromise) {
        jsQrDecoderPromise = import('jsqr').then(({ default: jsQr }) => jsQr);
    }

    return jsQrDecoderPromise;
}

async function decodeQrValue(source) {
    const jsQr = await loadQrDecoder();
    const width = source.videoWidth || source.naturalWidth || source.width;
    const height = source.videoHeight || source.naturalHeight || source.height;

    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
        return '';
    }

    const scale = Math.min(1, 1400 / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));

    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
        return '';
    }

    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    const result = jsQr(imageData.data, canvas.width, canvas.height, {
        inversionAttempts: 'attemptBoth',
    });

    return typeof result?.data === 'string' ? result.data.trim() : '';
}

export function cropStudentCardPortrait(source) {
    if (!(source instanceof HTMLCanvasElement)) {
        return null;
    }

    const cardAspectRatio = source.width / source.height;
    if (source.width < 1 || source.height < 1) {
        return null;
    }

    const isPortraitCardFrame = cardAspectRatio >= 0.54 && cardAspectRatio <= 0.67;
    const cropSize = isPortraitCardFrame
        ? Math.min(source.width * 0.5, source.height * 0.3)
        : Math.min(source.width * 0.34, source.height * 0.3);
    const cropX = (source.width - cropSize) / 2;
    const portraitCenterY = source.height * (isPortraitCardFrame ? 0.39 : 0.54);
    const cropY = Math.max(0, Math.min(source.height - cropSize, portraitCenterY - cropSize / 2));

    const portrait = document.createElement('canvas');
    portrait.width = 512;
    portrait.height = 512;
    const context = portrait.getContext('2d');
    if (!context) {
        return null;
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(
        source,
        Math.round(cropX),
        Math.round(cropY),
        Math.round(cropSize),
        Math.round(cropSize),
        0,
        0,
        portrait.width,
        portrait.height,
    );

    return portrait;
}

async function getOcrWorker(setStatus) {
    if (!ocrWorkerPromise) {
        ocrWorkerPromise = import('tesseract.js').then(({ createWorker }) => createWorker('eng', 1, {
            workerPath: '/ocr/worker.min.js',
            langPath: '/ocr/lang',
            corePath: '/ocr/tesseract-core-lstm.wasm.js',
            workerBlobURL: false,
            logger: ({ status, progress }) => {
                if (typeof setStatus !== 'function') {
                    return;
                }

                if (status === 'recognizing text' && Number.isFinite(progress)) {
                    setStatus(`Reading ID details on this device… ${Math.round(progress * 100)}%`);
                }
            },
        }));
    }

    return ocrWorkerPromise;
}

async function createSourceCanvas(source) {
    let drawable = source;
    let objectUrl;

    try {
        if (source instanceof Blob) {
            objectUrl = URL.createObjectURL(source);
            drawable = new Image();
            drawable.src = objectUrl;
            await drawable.decode();
        }

        const width = drawable.videoWidth || drawable.naturalWidth || drawable.width;
        const height = drawable.videoHeight || drawable.naturalHeight || drawable.height;
        if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
            throw new Error('The image has no readable dimensions.');
        }

        const scale = Math.min(1, 1800 / Math.max(width, height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));

        const context = canvas.getContext('2d');
        if (!context) {
            throw new Error('Image processing is unavailable in this browser.');
        }

        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        context.drawImage(drawable, 0, 0, canvas.width, canvas.height);

        return canvas;
    } finally {
        if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
        }
    }
}

function prepareOcrImage(sourceCanvas) {
    const image = document.createElement('canvas');
    image.width = sourceCanvas.width;
    image.height = sourceCanvas.height;

    const context = image.getContext('2d', { willReadFrequently: true });
    if (!context) {
        throw new Error('Image processing is unavailable in this browser.');
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.filter = 'grayscale(1) contrast(1.25)';
    context.drawImage(sourceCanvas, 0, 0, image.width, image.height);
    context.filter = 'none';

    return image;
}

async function recognizeCardText(worker, cardImage, side) {
    await worker.setParameters({ tessedit_pageseg_mode: '11' });
    const firstPass = await worker.recognize(prepareOcrImage(cardImage));
    const firstText = firstPass.data.text;

    if (side === 'front') {
        await worker.setParameters({ tessedit_pageseg_mode: '6' });
        const secondText = (await worker.recognize(prepareOcrImage(cardImage))).data.text;
        return mergeFrontOcrResults(firstText, secondText);
    }

    if (extractStudentCardBackDetails(firstText).contactNumber) {
        return firstText;
    }

    await worker.setParameters({ tessedit_pageseg_mode: '6' });

    return (await worker.recognize(prepareOcrImage(cardImage))).data.text || firstText;
}

function mergeFrontOcrResults(firstText, secondText) {
    const first = readStudentCardFrontDetails(firstText);
    const second = readStudentCardFrontDetails(secondText);
    const studentNumber = first.studentNumber === second.studentNumber
        ? first.studentNumber
        : !first.studentNumber
            ? second.studentNumber
            : !second.studentNumber
                ? first.studentNumber
                : '';
    const name = chooseFrontOcrName(first, second);
    const course = chooseFrontOcrCourse(first.course, second.course);
    const nameLines = name
        ? [
            `First Name: ${name.firstName}`,
            name.middleName ? `Middle Name: ${name.middleName}` : '',
            `Last Name: ${name.lastName}`,
        ]
        : [];

    return [
        studentNumber ? `Student Number: ${studentNumber}` : '',
        ...nameLines,
        course ? `Course: ${course}` : '',
    ].filter(Boolean).join('\n');
}

function chooseFrontOcrName(first, second) {
    if (!first.fullName) {
        return second.fullName ? second : null;
    }
    if (!second.fullName) {
        return first;
    }

    const normalize = (value) => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (normalize(first.fullName) === normalize(second.fullName)) {
        return first.fullName.length >= second.fullName.length ? first : second;
    }
    if (first.nameScore !== second.nameScore) {
        return first.nameScore > second.nameScore ? first : second;
    }

    return null;
}

function chooseFrontOcrCourse(firstCourse, secondCourse) {
    if (!firstCourse) {
        return secondCourse;
    }
    if (!secondCourse || firstCourse.toLowerCase() === secondCourse.toLowerCase()) {
        return firstCourse;
    }

    return firstCourse.length >= secondCourse.length ? firstCourse : secondCourse;
}

export function initStudentIdScanner(root, onExtracted = () => {}, onRecognized = () => {}) {
    if (!(root instanceof HTMLElement)) {
        return { start: async () => {}, stop: () => {}, destroy: () => {} };
    }

    const video = root.querySelector('[data-student-id-video]');
    const status = root.querySelector('[data-student-id-status]');
    const startButton = root.querySelector('[data-student-id-start]');
    const captureButton = root.querySelector('[data-student-id-capture]');
    const uploadInput = root.querySelector('[data-student-id-upload]');
    const studentNumberInput = root.querySelector('[data-student-id-number]');
    const studentNumberDisplay = root.querySelector('[data-student-id-number-display]');
    const frame = root.querySelector('[data-student-id-frame]');
    const progressSteps = root.querySelectorAll('[data-student-id-step]');
    const guideTitle = root.querySelector('[data-student-id-guide-title]');
    const guideHint = root.querySelector('[data-student-id-guide-hint]');
    const uploadLabel = root.querySelector('[data-student-id-upload-label]');
    const frameVideo = root.querySelector('[data-student-id-video]');
    let currentSide = 'front';
    let stream = null;
    let barcodeDetector = null;
    let qrDecoder = null;
    let qrCodeBarcodeSupported = false;
    let scanTimer = null;
    let isDetectingBarcode = false;
    let isProcessingImage = false;
    let isDestroyed = false;
    let detectedStudentNumberSource = '';

    function setStatus(message, state = 'info') {
        setStudentIdScannerStatus(status, message, state);
    }

    function updateSide(side, updateStatus = true) {
        if (side === 'front' && currentSide !== 'front') {
            detectedStudentNumberSource = '';
        }
        currentSide = side;
        progressSteps.forEach((step) => {
            if (step.dataset.studentIdStep === side) {
                step.setAttribute('aria-current', 'step');
            } else {
                step.removeAttribute('aria-current');
            }
            step.classList.toggle('is-current', step.dataset.studentIdStep === side);
        });

        if (guideTitle) {
            guideTitle.textContent = side === 'front' ? 'Front of Organizational ID' : 'Back of Organizational ID';
        }
        if (guideHint) {
            guideHint.textContent = side === 'front'
                ? 'Fit the full ID inside the box, in either orientation'
                : 'Keep contact numbers and emergency details readable';
        }
        if (uploadLabel) {
            uploadLabel.textContent = `Choose ${side} ID photo`;
        }
        if (captureButton) {
            captureButton.textContent = `Capture & read ${side} ID`;
        }
        if (frameVideo) {
            frameVideo.setAttribute('aria-label', `${side === 'front' ? 'Front' : 'Back'} of Organizational ID camera preview`);
        }
        if (updateStatus) {
            setStatus(side === 'front'
                ? 'Scan the front for your name, course, student number, and portrait.'
                : 'Scan the back for your contact and emergency contact details.');
        }
    }

    async function reportStudentNumber(value, source) {
        const studentNumber = extractStudentNumber(value);
        if (!studentNumber || (currentSide === 'back' && !studentNumber.startsWith('CVRLOGIN:'))) {
            return false;
        }
        if (source === 'ocr' && detectedStudentNumberSource === 'barcode') {
            return true;
        }

        detectedStudentNumberSource = source;
        if (studentNumberInput) {
            studentNumberInput.value = studentNumber;
        }
        if (studentNumberDisplay) {
            studentNumberDisplay.textContent = studentNumber;
        }

        setStatus(studentNumber.startsWith('CVRLOGIN:')
            ? 'Account QR read. Request a one-time code from your campus inbox to continue without a password.'
            : 'Student ID number read. Capture the front to read your name, course, and portrait.');
        await stop();
        await onExtracted(studentNumber, source);

        return true;
    }

    async function createBarcodeDetector() {
        if (!('BarcodeDetector' in window)) {
            qrCodeBarcodeSupported = false;
            return null;
        }

        try {
            const available = await window.BarcodeDetector.getSupportedFormats?.();
            qrCodeBarcodeSupported = !available?.length || available.includes('qr_code');
            const formats = available?.length
                ? supportedBarcodeFormats.filter((format) => available.includes(format))
                : supportedBarcodeFormats;

            return formats.length ? new window.BarcodeDetector({ formats }) : null;
        } catch {
            qrCodeBarcodeSupported = false;
            return null;
        }
    }

    function scheduleBarcodeScan() {
        window.clearTimeout(scanTimer);
        if (!stream || (!barcodeDetector && !qrDecoder) || isDestroyed) {
            return;
        }

        scanTimer = window.setTimeout(scanBarcodeFrame, 350);
    }

    async function scanBarcodeFrame() {
        if (!stream || (!barcodeDetector && !qrDecoder) || isDestroyed || isDetectingBarcode) {
            scheduleBarcodeScan();
            return;
        }

        if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
            scheduleBarcodeScan();
            return;
        }

        isDetectingBarcode = true;
        try {
            let codes = [];
            if (barcodeDetector) {
                try {
                    codes = await barcodeDetector.detect(video);
                } catch {
                    setStatus('Keep the ID inside the frame, or capture it for OCR.');
                }
            }

            const accountQr = currentSide === 'front'
                ? codes.find((code) => extractStudentNumber(code.rawValue).startsWith('CVRLOGIN:'))?.rawValue
                : undefined;
            if (accountQr && await reportStudentNumber(accountQr, 'barcode')) {
                return;
            }

            if (currentSide === 'front' && qrDecoder) {
                try {
                    const qrValue = await decodeQrValue(video);
                    if (qrValue && await reportStudentNumber(qrValue, 'qr')) {
                        return;
                    }
                } catch {
                    // Keep the live scan running if this frame cannot be decoded.
                }
            }

            const studentIdBarcode = currentSide === 'front' && codes.find((code) => {
                const value = String(code.rawValue ?? '');
                return value && !/^CVRLOGIN:/i.test(value) && extractStudentNumber(value);
            });
            if (studentIdBarcode) {
                const studentNumber = extractStudentNumber(studentIdBarcode.rawValue);
                if (studentNumberInput) {
                    studentNumberInput.value = studentNumber;
                }
                if (studentNumberDisplay) {
                    studentNumberDisplay.textContent = studentNumber;
                }
                detectedStudentNumberSource = 'barcode';
                barcodeDetector = null;
                await onExtracted(studentNumber, 'barcode');
                setStatus('Student number found. Capture the front to read your name, course, and portrait.');
                return;
            }
        } catch {
            setStatus('Keep the ID inside the frame, or capture it for OCR.');
        } finally {
            isDetectingBarcode = false;
        }

        scheduleBarcodeScan();
    }

    async function stop() {
        window.clearTimeout(scanTimer);
        scanTimer = null;
        stream?.getTracks().forEach((track) => track.stop());
        stream = null;
        if (video) {
            video.pause();
            video.srcObject = null;
        }

        frame?.classList.remove('is-active');
        if (startButton) {
            startButton.textContent = 'Start camera';
            startButton.disabled = false;
        }
        if (captureButton) {
            captureButton.disabled = true;
        }
    }

    async function start() {
        if (isDestroyed || stream || isProcessingImage) {
            return;
        }

        if (!navigator.mediaDevices?.getUserMedia || !video) {
            setStatus('Camera unavailable here. Choose an ID image or enter its number.');
            return;
        }

        if (startButton) {
            startButton.disabled = true;
        }

        try {
            const [, detector, decoder] = await Promise.all([
                getOcrWorker(setStatus).catch(() => null),
                createBarcodeDetector(),
                loadQrDecoder().catch(() => null),
            ]);
            barcodeDetector = detector;
            qrDecoder = decoder;
            qrCodeBarcodeSupported ||= Boolean(qrDecoder);
            stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: { ideal: 'environment' },
                    width: { ideal: 1920 },
                    height: { ideal: 1080 },
                },
                audio: false,
            });
            video.srcObject = stream;
            await video.play();
            frame?.classList.add('is-active');
            if (startButton) {
                startButton.textContent = 'Stop camera';
                startButton.disabled = false;
            }
            if (captureButton) {
                captureButton.disabled = false;
            }
            setStatus(qrCodeBarcodeSupported
                ? `Scanning the ${currentSide} for ID barcodes and account QR codes. For printed details, tap Capture & read this side.`
                : barcodeDetector
                    ? `Camera ready. This browser can read ID barcodes but not account QR codes. Capture the ${currentSide} to read its details.`
                    : `Camera ready. This browser cannot read QR codes. Capture the ${currentSide} to read ID details; use campus email sign-in for existing accounts.`);
            scheduleBarcodeScan();
        } catch (error) {
            await stop();
            setStatus(error?.name === 'NotAllowedError'
                ? 'Camera permission denied. Choose a clear ID image to continue.'
                : 'Camera unavailable. Choose a clear ID image to continue.', 'error');
        }
    }

    async function recognizeImage(source) {
        if (isProcessingImage) {
            return;
        }

        isProcessingImage = true;
        if (captureButton) {
            captureButton.disabled = true;
        }
        if (startButton) {
            startButton.disabled = true;
        }
        if (uploadInput) {
            uploadInput.disabled = true;
        }
        setStatus(`Reading the ${currentSide} of the ID on this device…`);

        let scannerStage = 'opening the photo';

        try {
            const scannedSide = currentSide;
            const sourceImage = await createSourceCanvas(source);
            const detector = barcodeDetector ?? await createBarcodeDetector();
            qrDecoder ??= await loadQrDecoder().catch(() => null);
            qrCodeBarcodeSupported ||= Boolean(qrDecoder);
            let barcodeStudentNumberRead = false;

            if (scannedSide === 'front') {
                try {
                    const qrValue = await decodeQrValue(sourceImage);
                    if (qrValue && await reportStudentNumber(qrValue, 'qr')) {
                        return;
                    }
                } catch {
                    // Continue with barcode detection and local OCR when QR decoding fails.
                }
            }

            if (detector && scannedSide === 'front') {
                try {
                    const originalImageCodes = await detector.detect(sourceImage);
                    const accountQr = originalImageCodes.find((code) => extractStudentNumber(code.rawValue).startsWith('CVRLOGIN:'));

                    if (accountQr && await reportStudentNumber(accountQr.rawValue, 'barcode')) {
                        return;
                    }

                    const cardImageForDetection = prepareOcrImage(sourceImage);
                    const codes = await detector.detect(cardImageForDetection);
                    const match = codes.find((code) => extractStudentNumber(code.rawValue));

                    if (match && await reportStudentNumber(match.rawValue, 'barcode')) {
                        barcodeStudentNumberRead = true;
                        if (/^CVRLOGIN:/i.test(String(match.rawValue ?? '').trim())) {
                            return;
                        }
                    }
                } catch {
                    // Continue with local OCR when this image cannot be decoded as a barcode.
                }
            }

            scannerStage = 'loading the text reader';
            const worker = await getOcrWorker(setStatus);
            scannerStage = 'reading text';
            const cardImage = sourceImage;
            const recognizedText = await recognizeCardText(worker, cardImage, scannedSide);

            const wasRead = scannedSide === 'front'
                && (barcodeStudentNumberRead || await reportStudentNumber(recognizedText, 'ocr'));
            scannerStage = 'finishing the scan';
            await onRecognized({
                text: recognizedText,
                image: cardImage,
                side: scannedSide,
                source: 'ocr',
                studentNumberSource: detectedStudentNumberSource,
            });
            if (scannedSide === 'front' && !wasRead && !studentNumberInput?.value) {
                setStatus(qrCodeBarcodeSupported
                    ? 'Student number not found on the front. Try a clearer front scan.'
                    : 'This browser cannot decode account QR codes. Try campus email sign-in, or scan the student number on the ID.', 'error');
            }
        } catch (error) {
            if (scannerStage === 'loading the text reader' || scannerStage === 'reading text') {
                if (ocrWorkerPromise) {
                    const worker = await ocrWorkerPromise.catch(() => null);
                    await worker?.terminate().catch(() => {});
                    ocrWorkerPromise = null;
                }

                setStatus('The on-device ID reader hit an error. Refresh the page and scan this side again.', 'error');
            } else if (scannerStage === 'opening the photo') {
                setStatus('The photo could not be processed. Choose a clear, upright photo of the full ID side.', 'error');
            } else {
                const studentNumberReadout = root.querySelector('[data-student-id-number-readout]');
                const manualRegistrationButton = root.querySelector('[data-student-id-manual-registration]');
                if (studentNumberReadout) {
                    studentNumberReadout.hidden = false;
                }
                if (manualRegistrationButton) {
                    manualRegistrationButton.hidden = false;
                }

                console.error(
                    'Student ID follow-up step failed.',
                    error instanceof Error ? error.name : 'UnknownError',
                );
                setStatus(
                    'The ID was read, but automatic continuation failed. If your student number is shown, it is kept; enter the remaining details manually below.',
                    'error',
                );
            }
        } finally {
            isProcessingImage = false;
            if (captureButton) {
                captureButton.disabled = !stream;
            }
            if (startButton) {
                startButton.disabled = false;
            }
            if (uploadInput) {
                uploadInput.disabled = false;
            }
            updateSide(currentSide, false);
        }
    }

    async function capture() {
        if (!stream || !video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
            setStatus('Wait for the camera preview, then capture the ID.');
            return;
        }

        const guide = frame?.querySelector('.scanner-corner');
        const videoRect = video.getBoundingClientRect();
        const guideRect = guide?.getBoundingClientRect();
        const sourceWidth = video.videoWidth;
        const sourceHeight = video.videoHeight;
        const fitScale = Math.max(videoRect.width / sourceWidth, videoRect.height / sourceHeight);
        const displayedWidth = sourceWidth * fitScale;
        const displayedHeight = sourceHeight * fitScale;
        const cropOffsetX = (displayedWidth - videoRect.width) / 2;
        const cropOffsetY = (displayedHeight - videoRect.height) / 2;
        const cropX = guideRect
            ? Math.max(0, (guideRect.left - videoRect.left + cropOffsetX) / fitScale)
            : 0;
        const cropY = guideRect
            ? Math.max(0, (guideRect.top - videoRect.top + cropOffsetY) / fitScale)
            : 0;
        const cropWidth = guideRect
            ? Math.min(sourceWidth - cropX, guideRect.width / fitScale)
            : sourceWidth;
        const cropHeight = guideRect
            ? Math.min(sourceHeight - cropY, guideRect.height / fitScale)
            : sourceHeight;
        const scale = Math.min(1, 1800 / Math.max(cropWidth, cropHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(cropWidth * scale));
        canvas.height = Math.max(1, Math.round(cropHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) {
            setStatus('Image capture is unavailable. Choose a clear ID image instead.', 'error');
            return;
        }

        context.drawImage(video, cropX, cropY, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
        await stop();
        await recognizeImage(canvas);
    }

    async function uploadImage(file) {
        if (!file) {
            return;
        }
        if (!file.type.startsWith('image/') || file.size > 8 * 1024 * 1024) {
            setStatus('Choose an image under 8 MB.', 'error');
            return;
        }

        await stop();
        await recognizeImage(file);
    }

    async function onStartClick() {
        if (stream) {
            await stop();
            setStatus('Camera stopped. You can start it again or use an image.');
            return;
        }
        await start();
    }

    const onPageHide = () => {
        void stop();
    };
    const onStart = () => { void onStartClick(); };
    const onCapture = () => { void capture(); };
    const onUpload = (event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        void uploadImage(file);
    };

    startButton?.addEventListener('click', onStart);
    captureButton?.addEventListener('click', onCapture);
    uploadInput?.addEventListener('change', onUpload);
    window.addEventListener('pagehide', onPageHide);

    if (captureButton) {
        captureButton.disabled = true;
    }
    void getOcrWorker(setStatus).catch(() => {
        setStatus('Barcode scanning is ready. OCR will retry when you capture an image.');
    });

    return {
        start,
        stop,
        setSide(side) {
            if (side !== 'front' && side !== 'back') {
                return;
            }

            void stop();
            updateSide(side);
        },
        async destroy() {
            isDestroyed = true;
            await stop();
            startButton?.removeEventListener('click', onStart);
            captureButton?.removeEventListener('click', onCapture);
            uploadInput?.removeEventListener('change', onUpload);
            window.removeEventListener('pagehide', onPageHide);
            if (ocrWorkerPromise) {
                const worker = await ocrWorkerPromise.catch(() => null);
                await worker?.terminate().catch(() => {});
                ocrWorkerPromise = null;
            }
        },
    };
}
