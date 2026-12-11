import QRCode from 'qrcode';

const CAMPUS_MARK = [
    '<path d="M154 128L141 150.5H115L102 128L115 105.5H141L154 128Z" fill="#D4AF37" stroke="#111" stroke-width="7" stroke-linejoin="round"/>',
    '<path d="M154 76L141 98.5H115L102 76L115 53.5H141L154 76Z" fill="white" stroke="#111" stroke-width="7" stroke-linejoin="round"/>',
    '<path d="M199 102L186 124.5H160L147 102L160 79.5H186L199 102Z" fill="white" stroke="#111" stroke-width="7" stroke-linejoin="round"/>',
    '<path d="M199 154L186 176.5H160L147 154L160 131.5H186L199 154Z" fill="white" stroke="#111" stroke-width="7" stroke-linejoin="round"/>',
    '<path d="M154 180L141 202.5H115L102 180L115 157.5H141L154 180Z" fill="white" stroke="#111" stroke-width="7" stroke-linejoin="round"/>',
    '<path d="M109 154L96 176.5H70L57 154L70 131.5H96L109 154Z" fill="white" stroke="#111" stroke-width="7" stroke-linejoin="round"/>',
    '<path d="M109 102L96 124.5H70L57 102L70 79.5H96L109 102Z" fill="white" stroke="#111" stroke-width="7" stroke-linejoin="round"/>',
    '<circle cx="128" cy="128" r="7" fill="#111"/>',
].join('');

export function qrCodeSvg(value) {
    const text = String(value ?? '').toUpperCase();
    const qrCode = QRCode.create(text, { errorCorrectionLevel: 'H' });
    const { size, data } = qrCode.modules;
    const quietZone = 4;
    const dimension = size + quietZone * 2;
    const modules = [];

    for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
            if (data[y * size + x]) {
                modules.push(`M${x + quietZone} ${y + quietZone}h1v1h-1z`);
            }
        }
    }

    const logoSize = 3.2;
    const logoPosition = quietZone + (size - logoSize) / 2;
    const logoOffset = logoSize * 0.13;
    const logoInnerSize = logoSize - logoOffset * 2;
    const logo = `<g aria-hidden="true"><rect x="${logoPosition}" y="${logoPosition}" width="${logoSize}" height="${logoSize}" rx="0.35" fill="#fff"/><svg x="${logoPosition + logoOffset}" y="${logoPosition + logoOffset}" width="${logoInnerSize}" height="${logoInnerSize}" viewBox="50 45 155 165" xmlns="http://www.w3.org/2000/svg">${CAMPUS_MARK}</svg></g>`;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dimension} ${dimension}" role="img" aria-label="Campus Venue Engine account QR code"><rect width="${dimension}" height="${dimension}" fill="#fff"/><path d="${modules.join('')}" fill="#111"/>${logo}</svg>`;
}
