import QRCode from 'qrcode';

const passwordDialog = document.querySelector('[data-mfa-password-dialog]');
const setupDialog = document.querySelector('[data-mfa-setup-dialog]');
const passwordForm = document.querySelector('[data-mfa-password-form]');
const passwordError = document.querySelector('[data-mfa-password-error]');
const passwordSubmit = document.querySelector('[data-mfa-password-submit]');
const setupQr = document.querySelector('[data-mfa-qr-canvas]');
const setupQrStatus = document.querySelector('[data-mfa-qr-status]');
const setupQrError = document.querySelector('[data-mfa-qr-error]');
const setupSecret = document.querySelector('[data-mfa-secret]');

function showSetupQr(provisioningUri, secret) {
    if (!setupQr || !setupQrStatus || !setupQrError || !setupSecret) {
        return;
    }

    setupQr.dataset.provisioningUri = provisioningUri;
    setupSecret.textContent = secret;
    setupQr.hidden = true;
    setupQrError.hidden = true;
    setupQrStatus.hidden = false;
    setupQrStatus.textContent = 'Preparing your private setup QR code…';

    QRCode.toCanvas(setupQr, provisioningUri, {
        width: 240,
        margin: 2,
        errorCorrectionLevel: 'H',
        color: {
            dark: '#27323B',
            light: '#FFFFFF',
        },
    }).then(() => {
        const context = setupQr.getContext('2d');
        const campusMark = new Image();
        campusMark.onload = () => {
            const logoSize = 38;
            const logoPosition = (setupQr.width - logoSize) / 2;
            context.fillStyle = '#FFFFFF';
            context.fillRect(logoPosition - 3, logoPosition - 3, logoSize + 6, logoSize + 6);
            context.drawImage(campusMark, logoPosition, logoPosition, logoSize, logoSize);
        };
        campusMark.src = setupQr.dataset.campusMarkUrl;
        setupQr.hidden = false;
        setupQrStatus.hidden = true;
    }).catch(() => {
        setupQrStatus.hidden = true;
        setupQrError.hidden = false;
    });
}

document.querySelector('[data-mfa-open-password]')?.addEventListener('click', () => {
    passwordError.hidden = true;
    passwordDialog?.showModal();
    passwordDialog?.querySelector('input[name="current_password"]')?.focus();
});

document.querySelectorAll('[data-mfa-close-password]').forEach((button) => {
    button.addEventListener('click', () => passwordDialog?.close());
});

document.querySelectorAll('[data-mfa-close-setup]').forEach((button) => {
    button.addEventListener('click', () => setupDialog?.close());
});

passwordForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    passwordError.hidden = true;
    passwordSubmit.disabled = true;
    passwordSubmit.textContent = 'Checking…';

    try {
        const response = await fetch(passwordForm.action, {
            method: passwordForm.method,
            body: new FormData(passwordForm),
            credentials: 'same-origin',
            headers: {
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
            },
        });
        const payload = await response.json().catch(() => ({}));

        if (!response.ok || !payload.provisioning_uri || !payload.secret) {
            throw new Error(payload.errors?.current_password?.[0]
                || payload.message
                || 'Password confirmation failed. Check it and try again.');
        }

        showSetupQr(payload.provisioning_uri, payload.secret);
        passwordForm.reset();
        passwordDialog?.close();
        setupDialog?.showModal();
        setupDialog?.querySelector('input[name="code"]')?.focus({ preventScroll: true });
    } catch (error) {
        passwordError.textContent = error instanceof Error
            ? error.message
            : 'Authenticator setup could not start. Try again.';
        passwordError.hidden = false;
    } finally {
        passwordSubmit.disabled = false;
        passwordSubmit.textContent = 'Continue';
    }
});

if (setupDialog?.dataset.open === 'true' && setupQr?.dataset.provisioningUri) {
    showSetupQr(setupQr.dataset.provisioningUri, setupSecret?.textContent ?? '');
    setupDialog.showModal();
}
