const ALPHANUMERIC_CHARACTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const VERSION_ONE_DATA_CODEWORDS = 19;
const VERSION_ONE_ERROR_CODEWORDS = 7;

function appendBits(bits, value, length) {
    for (let bit = length - 1; bit >= 0; bit -= 1) {
        bits.push((value >>> bit) & 1);
    }
}

function encodeData(text) {
    if (text.length > 25 || [...text].some((character) => !ALPHANUMERIC_CHARACTERS.includes(character))) {
        throw new Error('The sign-in QR identifier is not supported.');
    }

    const bits = [];
    appendBits(bits, 0b0010, 4);
    appendBits(bits, text.length, 9);

    for (let index = 0; index < text.length; index += 2) {
        const first = ALPHANUMERIC_CHARACTERS.indexOf(text[index]);
        if (index + 1 < text.length) {
            const second = ALPHANUMERIC_CHARACTERS.indexOf(text[index + 1]);
            appendBits(bits, first * 45 + second, 11);
        } else {
            appendBits(bits, first, 6);
        }
    }

    const capacity = VERSION_ONE_DATA_CODEWORDS * 8;
    for (let index = 0; index < Math.min(4, capacity - bits.length); index += 1) {
        bits.push(0);
    }
    while (bits.length % 8 !== 0) {
        bits.push(0);
    }

    const codewords = [];
    for (let index = 0; index < bits.length; index += 8) {
        codewords.push(bits.slice(index, index + 8).reduce((value, bit) => (value << 1) | bit, 0));
    }

    for (let pad = 0; codewords.length < VERSION_ONE_DATA_CODEWORDS; pad += 1) {
        codewords.push(pad % 2 === 0 ? 0xec : 0x11);
    }

    return codewords;
}

function multiplyInGaloisField(left, right) {
    let product = 0;

    for (let bit = 7; bit >= 0; bit -= 1) {
        if (((right >>> bit) & 1) !== 0) {
            product ^= left << bit;
        }
    }

    for (let bit = 14; bit >= 8; bit -= 1) {
        if (((product >>> bit) & 1) !== 0) {
            product ^= 0x11d << (bit - 8);
        }
    }

    return product & 0xff;
}

function errorCorrectionCodewords(data) {
    let generator = [1];
    let root = 1;

    for (let degree = 0; degree < VERSION_ONE_ERROR_CODEWORDS; degree += 1) {
        const next = Array(generator.length + 1).fill(0);
        generator.forEach((coefficient, index) => {
            next[index] ^= coefficient;
            next[index + 1] ^= multiplyInGaloisField(coefficient, root);
        });
        generator = next;
        root = multiplyInGaloisField(root, 2);
    }

    const remainder = Array(VERSION_ONE_ERROR_CODEWORDS).fill(0);
    data.forEach((value) => {
        const factor = value ^ remainder.shift();
        remainder.push(0);
        for (let index = 0; index < VERSION_ONE_ERROR_CODEWORDS; index += 1) {
            remainder[index] ^= multiplyInGaloisField(generator[index + 1], factor);
        }
    });

    return remainder;
}

function setFunctionModule(matrix, x, y, isDark) {
    matrix[y][x] = isDark;
}

function addFinderPattern(matrix, left, top) {
    for (let y = -1; y <= 7; y += 1) {
        for (let x = -1; x <= 7; x += 1) {
            const moduleX = left + x;
            const moduleY = top + y;
            if (moduleX < 0 || moduleX >= matrix.length || moduleY < 0 || moduleY >= matrix.length) {
                continue;
            }

            const inside = x >= 0 && x <= 6 && y >= 0 && y <= 6;
            const isDark = inside && (
                x === 0 || x === 6 || y === 0 || y === 6
                || (x >= 2 && x <= 4 && y >= 2 && y <= 4)
            );
            setFunctionModule(matrix, moduleX, moduleY, isDark);
        }
    }
}

function addFunctionPatterns(matrix) {
    const size = matrix.length;
    addFinderPattern(matrix, 0, 0);
    addFinderPattern(matrix, size - 7, 0);
    addFinderPattern(matrix, 0, size - 7);

    for (let index = 8; index < size - 8; index += 1) {
        const isDark = index % 2 === 0;
        setFunctionModule(matrix, index, 6, isDark);
        setFunctionModule(matrix, 6, index, isDark);
    }

    for (let index = 0; index <= 5; index += 1) {
        setFunctionModule(matrix, 8, index, false);
        setFunctionModule(matrix, index, 8, false);
    }
    setFunctionModule(matrix, 8, 7, false);
    setFunctionModule(matrix, 8, 8, false);
    setFunctionModule(matrix, 7, 8, false);
    for (let index = 9; index <= 14; index += 1) {
        setFunctionModule(matrix, 14 - index, 8, false);
    }
    for (let index = 0; index <= 7; index += 1) {
        setFunctionModule(matrix, size - 1 - index, 8, false);
    }
    for (let index = 8; index <= 14; index += 1) {
        setFunctionModule(matrix, 8, size - 15 + index, false);
    }

    setFunctionModule(matrix, 8, size - 8, true);
}

function addFormatInformation(matrix) {
    const size = matrix.length;
    const data = 0b01000;
    let remainder = data << 10;

    for (let bit = 14; bit >= 10; bit -= 1) {
        if (((remainder >>> bit) & 1) !== 0) {
            remainder ^= 0x537 << (bit - 10);
        }
    }

    const formatBits = ((data << 10) | remainder) ^ 0x5412;
    const isDark = (index) => ((formatBits >>> index) & 1) !== 0;

    for (let index = 0; index <= 5; index += 1) {
        setFunctionModule(matrix, 8, index, isDark(index));
    }
    setFunctionModule(matrix, 8, 7, isDark(6));
    setFunctionModule(matrix, 8, 8, isDark(7));
    setFunctionModule(matrix, 7, 8, isDark(8));
    for (let index = 9; index <= 14; index += 1) {
        setFunctionModule(matrix, 14 - index, 8, isDark(index));
    }
    for (let index = 0; index <= 7; index += 1) {
        setFunctionModule(matrix, size - 1 - index, 8, isDark(index));
    }
    for (let index = 8; index <= 14; index += 1) {
        setFunctionModule(matrix, 8, size - 15 + index, isDark(index));
    }
    setFunctionModule(matrix, 8, size - 8, true);
}

function makeMatrix(text) {
    const size = 21;
    const data = encodeData(text);
    const codewords = [...data, ...errorCorrectionCodewords(data)];
    const bits = codewords.flatMap((codeword) => Array.from({ length: 8 }, (_, index) => (codeword >>> (7 - index)) & 1));
    const matrix = Array.from({ length: size }, () => Array(size).fill(null));

    addFunctionPatterns(matrix);

    let bitIndex = 0;
    let upwards = true;
    for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) {
            right -= 1;
        }

        for (let offset = 0; offset < size; offset += 1) {
            const y = upwards ? size - 1 - offset : offset;
            for (let column = 0; column < 2; column += 1) {
                const x = right - column;
                if (matrix[y][x] !== null) {
                    continue;
                }

                let isDark = bitIndex < bits.length ? bits[bitIndex] === 1 : false;
                if ((x + y) % 2 === 0) {
                    isDark = !isDark;
                }
                matrix[y][x] = isDark;
                bitIndex += 1;
            }
        }
        upwards = !upwards;
    }

    addFormatInformation(matrix);

    return matrix;
}

export function qrCodeSvg(value) {
    const text = String(value ?? '').toUpperCase();
    const matrix = makeMatrix(text);
    const quietZone = 4;
    const dimension = matrix.length + quietZone * 2;
    const modules = [];

    matrix.forEach((row, y) => row.forEach((isDark, x) => {
        if (isDark) {
            modules.push(`M${x + quietZone} ${y + quietZone}h1v1h-1z`);
        }
    }));

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dimension} ${dimension}" role="img" aria-label="Campus Venue Engine sign-in QR"><rect width="${dimension}" height="${dimension}" fill="#fff"/><path d="${modules.join('')}" fill="#111"/></svg>`;
}
