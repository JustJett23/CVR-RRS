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
            errorCorrectionLevel: 'H',
            color: {
                dark: '#27323B',
                light: '#FFFFFF',
            },
        }).then(() => {
            const context = qrCanvas.getContext('2d');
            const campusMark = new Image();
            campusMark.onload = () => {
                const logoSize = 38;
                const logoPosition = (qrCanvas.width - logoSize) / 2;
                context.fillStyle = '#FFFFFF';
                context.fillRect(logoPosition - 3, logoPosition - 3, logoSize + 6, logoSize + 6);
                context.drawImage(campusMark, logoPosition, logoPosition, logoSize, logoSize);
            };
            campusMark.src = qrCanvas.dataset.campusMarkUrl;
            qrCanvas.hidden = false;

            if (statusMessage) {
                statusMessage.hidden = true;
            }
        }).catch(showQrError);
    }
}
