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

    const candidates = [...text.matchAll(/(?<![A-Z0-9])(?:[A-Z]{2,5}-)?\d{4,16}(?:-\d{2,8})*(?![A-Z0-9])/gi)]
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
    const surname = usableNameParts.at(-1);

    return `${initials}${surname}${studentId}@navotaspolytechniccollege.edu.ph`;
}

export function extractStudentCardFrontDetails(value) {
    const text = String(value ?? '').replace(/\u00a0/g, ' ');
    const lines = normalizedCardLines(text);
    const detailLines = lines.filter((line) => (
        /\p{L}{2}/u.test(line)
        && !isStudentCardLabel(line)
        && !/(?:stud\.?\s*n[o0]|student\s*(?:id|n[o0]|number))/i.test(line)
        && !extractStudentNumber(line)
    ));
    const courseIndex = detailLines.findIndex(isStudentCardCourseLine);
    const course = courseIndex >= 0 ? detailLines[courseIndex] : '';
    const nameLines = detailLines.filter((line, index) => index !== courseIndex);
    const fullName = nameLines.at(-1) ?? '';
    const studentNumber = extractStudentNumber(text);

    return {
        studentNumber,
        fullName,
        course,
        email: buildCampusEmail(fullName, studentNumber),
    };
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
    return /(?:NAVOTAS|POLYTECHNIC|INTEGRATED\s+COMPUTER|COMPUTER\s+SOCIETY|SIGNATURE|VALIDATION|STUD(?:ENT)?\s*(?:ID|N[O0]|NUMBER)|CONTACT|EMERGENCY|NOTIFY|COLLEGE)/i.test(value);
}

function isStudentCardCourseLine(value) {
    return /\b(?:associate|bachelor|master|diploma|certificate|information\s+systems?|computer\s+science|engineering|technology|education|business|accountancy|hospitality|tourism|automotive|electronics)\b/i.test(value);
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

function cropStudentCardFrame(sourceCanvas) {
    const aspectRatio = sourceCanvas.width / sourceCanvas.height;
    if (aspectRatio >= 0.54 && aspectRatio <= 0.67) {
        return sourceCanvas;
    }

    const cropWidth = sourceCanvas.width * 0.52;
    const cropHeight = Math.min(sourceCanvas.height * 0.66, cropWidth / 0.6);
    const cropX = (sourceCanvas.width - cropWidth) / 2;
    const cropY = Math.max(0, Math.min(sourceCanvas.height - cropHeight, sourceCanvas.height * 0.29));
    const frame = document.createElement('canvas');
    frame.width = Math.round(cropWidth);
    frame.height = Math.round(cropHeight);
    const context = frame.getContext('2d');
    if (!context) {
        return sourceCanvas;
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(sourceCanvas, cropX, cropY, cropWidth, cropHeight, 0, 0, frame.width, frame.height);

    return frame;
}

function cropStudentCardCourseBand(cardCanvas) {
    const band = document.createElement('canvas');
    const bandY = Math.round(cardCanvas.height * 0.59);
    const bandHeight = Math.round(cardCanvas.height * 0.08);
    const scale = 2;
    band.width = Math.round(cardCanvas.width * scale);
    band.height = Math.round(bandHeight * scale);

    const context = band.getContext('2d');
    if (!context) {
        return cardCanvas;
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(cardCanvas, 0, bandY, cardCanvas.width, bandHeight, 0, 0, band.width, band.height);

    return band;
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

    function setStatus(message, state = 'info') {
        setStudentIdScannerStatus(status, message, state);
    }

    function updateSide(side, updateStatus = true) {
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
                ? 'Keep your name, course, and student number readable'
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
                barcodeDetector = null;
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
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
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

                    const cardImageForDetection = prepareOcrImage(cropStudentCardFrame(sourceImage));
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

            const cardImage = cropStudentCardFrame(sourceImage);
            const image = prepareOcrImage(cardImage);

            const worker = await getOcrWorker(setStatus);
            await worker.setParameters({ tessedit_pageseg_mode: '11' });
            const result = await worker.recognize(image);
            let recognizedText = result.data.text;
            if (scannedSide === 'front' && !extractStudentCardFrontDetails(recognizedText).course) {
                const courseImage = prepareOcrImage(cropStudentCardCourseBand(cardImage));
                await worker.setParameters({ tessedit_pageseg_mode: '6' });
                const courseResult = await worker.recognize(courseImage);
                let courseLine = normalizedCardLines(courseResult.data.text).find(isStudentCardCourseLine);
                if (!courseLine) {
                    const fullImageResult = await worker.recognize(prepareOcrImage(sourceImage));
                    courseLine = normalizedCardLines(fullImageResult.data.text).find(isStudentCardCourseLine);
                }
                if (courseLine) {
                    recognizedText = `${recognizedText}\n${courseLine}`;
                }
                await worker.setParameters({ tessedit_pageseg_mode: '11' });
            }

            const wasRead = scannedSide === 'front'
                && (barcodeStudentNumberRead || await reportStudentNumber(recognizedText, 'ocr'));
            await onRecognized({ text: recognizedText, image: cardImage, side: scannedSide, source: 'ocr' });
            if (scannedSide === 'front' && !wasRead && !studentNumberInput?.value) {
                setStatus(qrCodeBarcodeSupported
                    ? 'Student number not found on the front. Try a clearer front scan.'
                    : 'This browser cannot decode account QR codes. Try campus email sign-in, or scan the student number on the ID.', 'error');
            }
        } catch {
            if (ocrWorkerPromise) {
                const worker = await ocrWorkerPromise.catch(() => null);
                await worker?.terminate().catch(() => {});
                ocrWorkerPromise = null;
            }
            setStatus('OCR could not read this image. Try a clearer photo or choose another image.', 'error');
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
