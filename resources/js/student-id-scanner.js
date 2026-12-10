let ocrWorkerPromise;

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

    const labeledMatch = text.match(/(?:student\s*(?:id|no\.?|number)|stud\.?\s*no\.?|id\s*(?:no\.?|number))\s*[:#-]?\s*([a-z0-9][a-z0-9-]{3,31})/i);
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

function normalizeStudentNumber(value) {
    const normalized = String(value ?? '').toUpperCase().replace(/[\s:]/g, '');

    return /^[A-Z0-9][A-Z0-9-]{3,31}$/.test(normalized) && (normalized.match(/\d/g) ?? []).length >= 4
        ? normalized
        : '';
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
                    setStatus(`Reading ID number on this device… ${Math.round(progress * 100)}%`);
                }
            },
        }));
    }

    return ocrWorkerPromise;
}

async function prepareImage(source) {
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

        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) {
            throw new Error('Image processing is unavailable in this browser.');
        }

        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        context.filter = 'grayscale(1) contrast(1.25)';
        context.drawImage(drawable, 0, 0, canvas.width, canvas.height);
        context.filter = 'none';

        return canvas;
    } finally {
        if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
        }
    }
}

export function initStudentIdScanner(root, onExtracted = () => {}) {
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
    let stream = null;
    let barcodeDetector = null;
    let scanTimer = null;
    let isDetectingBarcode = false;
    let isProcessingImage = false;
    let isDestroyed = false;

    function setStatus(message) {
        if (status) {
            status.textContent = message;
        }
    }

    async function reportStudentNumber(value, source) {
        const studentNumber = extractStudentNumber(value);
        if (!studentNumber) {
            return false;
        }

        if (studentNumberInput) {
            studentNumberInput.value = studentNumber;
        }
        if (studentNumberDisplay) {
            studentNumberDisplay.textContent = studentNumber;
        }

        setStatus(studentNumber.startsWith('CVRLOGIN:')
            ? 'Account QR read. Enter your password in email sign-in to continue.'
            : 'Student ID number read. Continue to fill it into registration.');
        await stop();
        await onExtracted(studentNumber, source);

        return true;
    }

    async function createBarcodeDetector() {
        if (!('BarcodeDetector' in window)) {
            return null;
        }

        try {
            const available = await window.BarcodeDetector.getSupportedFormats?.();
            const formats = available?.length
                ? supportedBarcodeFormats.filter((format) => available.includes(format))
                : supportedBarcodeFormats;

            return formats.length ? new window.BarcodeDetector({ formats }) : null;
        } catch {
            return null;
        }
    }

    function scheduleBarcodeScan() {
        window.clearTimeout(scanTimer);
        if (!stream || !barcodeDetector || isDestroyed) {
            return;
        }

        scanTimer = window.setTimeout(scanBarcodeFrame, 140);
    }

    async function scanBarcodeFrame() {
        if (!stream || !barcodeDetector || isDestroyed || isDetectingBarcode) {
            scheduleBarcodeScan();
            return;
        }

        if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
            scheduleBarcodeScan();
            return;
        }

        isDetectingBarcode = true;
        try {
            const codes = await barcodeDetector.detect(video);
            const value = codes.find((code) => code.rawValue)?.rawValue;
            if (value && await reportStudentNumber(value, 'barcode')) {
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
            const [, detector] = await Promise.all([
                getOcrWorker(setStatus).catch(() => null),
                createBarcodeDetector(),
            ]);
            barcodeDetector = detector;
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
            setStatus(barcodeDetector
                ? 'Scanning the front for a barcode. For printed text, tap Capture & read ID.'
                : 'Camera ready. Capture the front of the ID to read its number.');
            scheduleBarcodeScan();
        } catch (error) {
            await stop();
            setStatus(error?.name === 'NotAllowedError'
                ? 'Camera permission denied. Choose a clear ID image to continue.'
                : 'Camera unavailable. Choose a clear ID image to continue.');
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
        setStatus('Checking for a sign-in QR, then reading the ID on this device…');

        try {
            const image = await prepareImage(source);
            const detector = barcodeDetector ?? await createBarcodeDetector();

            if (detector) {
                try {
                    const codes = await detector.detect(image);
                    const match = codes.find((code) => extractStudentNumber(code.rawValue));

                    if (match && await reportStudentNumber(match.rawValue, 'barcode')) {
                        return;
                    }
                } catch {
                    // Continue with local OCR when this image cannot be decoded as a barcode.
                }
            }

            const worker = await getOcrWorker(setStatus);
            await worker.setParameters({
                tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789- ',
                tessedit_pageseg_mode: '11',
            });
            const result = await worker.recognize(image);
            const wasRead = await reportStudentNumber(result.data.text, 'ocr');
            if (!wasRead) {
                setStatus('Student ID number not found. Try a clearer photo of the front.');
            }
        } catch {
            if (ocrWorkerPromise) {
                const worker = await ocrWorkerPromise.catch(() => null);
                await worker?.terminate().catch(() => {});
                ocrWorkerPromise = null;
            }
            setStatus('OCR could not read this image. Try a clearer photo or choose another image.');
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
        }
    }

    async function capture() {
        if (!stream || !video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
            setStatus('Wait for the camera preview, then capture the ID.');
            return;
        }

        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 1800 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) {
            setStatus('Image capture is unavailable. Choose a clear ID image instead.');
            return;
        }

        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        await stop();
        await recognizeImage(canvas);
    }

    async function uploadImage(file) {
        if (!file) {
            return;
        }
        if (!file.type.startsWith('image/') || file.size > 8 * 1024 * 1024) {
            setStatus('Choose an image under 8 MB.');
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
