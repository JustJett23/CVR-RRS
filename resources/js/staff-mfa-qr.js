import QRCode from 'qrcode';

const qrCanvas = document.querySelector('[data-mfa-qr-canvas]');

if (qrCanvas) {
    const provisioningUri = qrCanvas.dataset.provisioningUri;
    const statusMessage = document.querySelector('[data-mfa-qr-status]');
    const errorMessage = document.querySelector('[data-mfa-qr-error]');

    const showQrError = () => {
        if (statusMessage) {
            statusMessage.hidden = true;
        }

        if (errorMessage) {
            errorMessage.hidden = false;
        }
    };

    if (!provisioningUri) {
        showQrError();
    } else {
        QRCode.toCanvas(qrCanvas, provisioningUri, {
            width: 240,
            margin: 2,
            errorCorrectionLevel: 'M',
            color: {
                dark: '#27323B',
                light: '#FFFFFF',
            },
        }).then(() => {
            qrCanvas.hidden = false;

            if (statusMessage) {
                statusMessage.hidden = true;
            }
        }).catch(showQrError);
    }
}
