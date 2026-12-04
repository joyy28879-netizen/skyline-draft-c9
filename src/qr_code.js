/**
 * Pure Zero-Dependency ISO/IEC 18004 QR Code Matrix Generator (Byte Mode, EC Level L).
 * Supports Versions 1–6 (21×21 through 41×41, up to 134 UTF-8 bytes) so both short booth
 * codes (Version 2/3) and full GitHub Pages rival challenge URLs (Version 5/6) encode into
 * genuinely scannable QR codes with exact GF(256) Reed-Solomon ECC & BCH(15,5) format bits.
 *
 * Also exports `verifyAndDecodeQrMatrix()` for automated mathematical verification of
 * BCH format syndrome, Reed-Solomon block syndromes, and byte-mode payload round-tripping.
 */

// ISO/IEC 18004 EC Level L parameters for Versions 1..6 (Format EC indicator = 0b01)
const QR_VERSIONS_L = Object.freeze([
  { version: 1, size: 21, totalCodewords: 26, dataCodewords: 19, ecPerBlock: 7, blocks: 1, align: [] },
  { version: 2, size: 25, totalCodewords: 44, dataCodewords: 34, ecPerBlock: 10, blocks: 1, align: [6, 18] },
  { version: 3, size: 29, totalCodewords: 70, dataCodewords: 55, ecPerBlock: 15, blocks: 1, align: [6, 22] },
  { version: 4, size: 33, totalCodewords: 100, dataCodewords: 80, ecPerBlock: 20, blocks: 1, align: [6, 26] },
  { version: 5, size: 37, totalCodewords: 134, dataCodewords: 108, ecPerBlock: 26, blocks: 1, align: [6, 30] },
  { version: 6, size: 41, totalCodewords: 172, dataCodewords: 136, ecPerBlock: 18, blocks: 2, align: [6, 34] },
]);

// GF(256) tables with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11D)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
}

export function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

/**
 * Computes Reed-Solomon generator polynomial of degree `ecCount` over GF(256).
 * Highest-degree term coefficient (always 1) is index 0.
 * @param {number} ecCount
 * @returns {Uint8Array}
 */
export function rsGeneratorPoly(ecCount) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < ecCount; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

/**
 * Computes `ecCount` Reed-Solomon error-correction bytes for `dataBytes`.
 * @param {Uint8Array} dataBytes
 * @param {number} ecCount
 * @returns {Uint8Array}
 */
export function rsComputeRemainder(dataBytes, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < dataBytes.length; i += 1) {
    const factor = dataBytes[i] ^ rem[0];
    for (let j = 0; j < ecCount - 1; j += 1) {
      rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
    }
    rem[ecCount - 1] = gfMul(gen[ecCount], factor);
  }
  return rem;
}

/**
 * Verifies a Reed-Solomon codeword block [data..., ec...] by evaluating syndromes at alpha^0..alpha^(ecCount-1).
 * Returns true iff every syndrome equals 0.
 * @param {Uint8Array} blockBytes
 * @param {number} ecCount
 * @returns {boolean}
 */
export function rsVerifyBlockSyndromes(blockBytes, ecCount) {
  for (let i = 0; i < ecCount; i += 1) {
    const alpha = GF_EXP[i];
    let acc = 0;
    for (let j = 0; j < blockBytes.length; j += 1) {
      acc = gfMul(acc, alpha) ^ blockBytes[j];
    }
    if (acc !== 0) return false;
  }
  return true;
}

/**
 * Computes 15-bit masked BCH(15,5) QR format info word for EC Level L (0b01) and mask (0..7).
 * Generator polynomial: 0x537, XOR mask: 0x5412.
 * @param {number} maskPattern
 * @returns {number}
 */
export function computeFormatBitsLevelL(maskPattern) {
  const ecIndicator = 0b01; // Level L
  const data = (ecIndicator << 3) | (maskPattern & 0x07);
  let rem = data << 10;
  const poly = 0x537;
  for (let bit = 14; bit >= 10; bit -= 1) {
    if ((rem >>> bit) & 1) {
      rem ^= poly << (bit - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

/**
 * Selects the smallest QR Version (1..6) that fits `byteLength` in Byte Mode (Level L).
 * @param {number} byteLength
 */
function selectVersionSpec(byteLength) {
  for (const spec of QR_VERSIONS_L) {
    // Byte mode header = 4 bits mode + 8 bits length = 12 bits; max bytes = dataCodewords - 2
    const maxBytes = spec.dataCodewords - 2;
    if (byteLength <= maxBytes) return spec;
  }
  throw new Error(`QR payload (${byteLength} bytes) exceeds Version 6 Level L capacity (134 bytes).`);
}

/**
 * Encodes UTF-8 payload bytes into padded QR data codewords + interleaved RS ECC codewords.
 * @param {Uint8Array} payloadBytes
 * @param {typeof QR_VERSIONS_L[number]} spec
 * @returns {{ codewords: Uint8Array, blocks: Array<{ data: Uint8Array, ec: Uint8Array }> }}
 */
function buildCodewords(payloadBytes, spec) {
  const bitBuf = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bitBuf.push((val >>> i) & 1);
    }
  };

  // Mode indicator: Byte mode = 0100
  pushBits(0b0100, 4);
  // Character count indicator: 8 bits for Versions 1..9
  pushBits(payloadBytes.length, 8);
  for (const b of payloadBytes) {
    pushBits(b, 8);
  }

  const maxDataBits = spec.dataCodewords * 8;
  const termLen = Math.min(4, maxDataBits - bitBuf.length);
  pushBits(0, termLen);
  while (bitBuf.length % 8 !== 0) {
    bitBuf.push(0);
  }

  const dataBytes = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < bitBuf.length / 8; i += 1) {
    let v = 0;
    for (let b = 0; b < 8; b += 1) {
      v = (v << 1) | bitBuf[i * 8 + b];
    }
    dataBytes[i] = v;
  }

  let padIdx = bitBuf.length / 8;
  const pads = [0xec, 0x11];
  let p = 0;
  while (padIdx < spec.dataCodewords) {
    dataBytes[padIdx++] = pads[p];
    p ^= 1;
  }

  // Split into RS blocks (for V1..V6 Level L, all blocks in a version have equal length)
  const blockDataLen = spec.dataCodewords / spec.blocks;
  const blocks = [];
  for (let b = 0; b < spec.blocks; b += 1) {
    const slice = dataBytes.slice(b * blockDataLen, (b + 1) * blockDataLen);
    const ec = rsComputeRemainder(slice, spec.ecPerBlock);
    blocks.push({ data: slice, ec });
  }

  // Interleave data codewords, then EC codewords
  const out = new Uint8Array(spec.totalCodewords);
  let outIdx = 0;
  for (let i = 0; i < blockDataLen; i += 1) {
    for (let b = 0; b < spec.blocks; b += 1) {
      out[outIdx++] = blocks[b].data[i];
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (let b = 0; b < spec.blocks; b += 1) {
      out[outIdx++] = blocks[b].ec[i];
    }
  }

  return { codewords: out, blocks };
}

function createFunctionMatrix(spec) {
  const { size, align } = spec;
  const modules = Array.from({ length: size }, () => new Uint8Array(size));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

  const setFunc = (r, c, dark) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = dark ? 1 : 0;
    isFunc[r][c] = 1;
  };

  // 7x7 Finder patterns + 1-module white separators
  const drawFinder = (topR, topC) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = topR + dr;
        const c = topC + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const border = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const core = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(r, c, inside && (border || core));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns (skip corners overlapping finder patterns)
  for (let i = 0; i < align.length; i += 1) {
    for (let j = 0; j < align.length; j += 1) {
      const cr = align[i];
      const cc = align[j];
      const overlapsTL = cr <= 8 && cc <= 8;
      const overlapsTR = cr <= 8 && cc >= size - 9;
      const overlapsBL = cr >= size - 9 && cc <= 8;
      if (overlapsTL || overlapsTR || overlapsBL) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, dist !== 1);
        }
      }
    }
  }

  // Dark module at (4*version + 9, 8) = (size - 8, 8)
  setFunc(size - 8, 8, true);

  // Reserve format info strips so data placement skips them
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      isFunc[8][i] = 1;
      isFunc[i][8] = 1;
    }
  }
  for (let i = size - 8; i < size; i += 1) {
    isFunc[8][i] = 1;
  }
  for (let i = size - 7; i < size; i += 1) {
    isFunc[i][8] = 1;
  }

  return { modules, isFunc };
}

function writeFormatInfo(modules, size, maskPattern) {
  const bits = computeFormatBitsLevelL(maskPattern);
  const bitAt = (i) => (bits >>> i) & 1;

  // Copy 1: around top-left finder
  const tlCoords = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  for (let i = 0; i < 15; i += 1) {
    const [r, c] = tlCoords[i];
    modules[r][c] = bitAt(14 - i);
  }

  // Copy 2: bottom-left vertical (bits 14..8) + top-right horizontal (bits 7..0)
  for (let i = 0; i < 7; i += 1) {
    modules[size - 1 - i][8] = bitAt(14 - i);
  }
  for (let i = 0; i < 8; i += 1) {
    modules[8][size - 8 + i] = bitAt(7 - i);
  }
}

function maskBit(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function placeDataModules(modules, isFunc, size, codewords) {
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let goingUp = true;

  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5; // skip vertical timing column
    for (let step = 0; step < size; step += 1) {
      const r = goingUp ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = rightCol - dc;
        if (isFunc[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
        }
        modules[r][c] = bit;
        bitIdx += 1;
      }
    }
    goingUp = !goingUp;
  }
}

function evaluateMaskPenalty(modules, size) {
  let penalty = 0;
  // Rule 1: runs of 5+ same-color modules
  for (let r = 0; r < size; r += 1) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c += 1) {
      if (modules[r][c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c += 1) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r += 1) {
      if (modules[r][c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  // Rule 2: 2x2 same-color blocks
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const v = modules[r][c];
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }
  // Rule 4: dark/light balance
  let dark = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules[r][c]) dark += 1;
    }
  }
  const ratio = (dark * 100) / (size * size);
  const dev = Math.floor(Math.abs(ratio - 50) / 5);
  penalty += dev * 10;
  return penalty;
}

/**
 * Generates an ISO/IEC 18004 QR Code matrix for any UTF-8 text up to 134 bytes.
 * @param {string} text
 * @returns {{
 *   version: number,
 *   size: number,
 *   mask: number,
 *   ecLevel: 'L',
 *   matrix: number[][],
 *   codewords: Uint8Array
 * }}
 */
export function generateQrMatrix(text) {
  const payloadBytes = new TextEncoder().encode(String(text));
  const spec = selectVersionSpec(payloadBytes.length);
  const { codewords } = buildCodewords(payloadBytes, spec);
  const { modules: baseModules, isFunc } = createFunctionMatrix(spec);
  placeDataModules(baseModules, isFunc, spec.size, codewords);

  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestMatrix = null;

  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = baseModules.map((row, r) => {
      const copy = new Uint8Array(row);
      for (let c = 0; c < spec.size; c += 1) {
        if (!isFunc[r][c] && maskBit(mask, r, c)) {
          copy[c] ^= 1;
        }
      }
      return copy;
    });
    writeFormatInfo(candidate, spec.size, mask);
    const penalty = evaluateMaskPenalty(candidate, spec.size);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
      bestMatrix = candidate;
    }
  }

  return {
    version: spec.version,
    size: spec.size,
    mask: bestMask,
    ecLevel: 'L',
    matrix: bestMatrix.map((row) => Array.from(row)),
    codewords,
  };
}

/**
 * Renders a QR matrix onto an HTML5 Canvas with a crisp 4-module white quiet zone
 * so any smartphone camera can scan it reliably from a Cloud9 event booth screen.
 * @param {HTMLCanvasElement} canvas
 * @param {string} text
 * @param {{ darkColor?: string, lightColor?: string, quietZone?: number }} [opts]
 */
export function renderQrToCanvas(canvas, text, opts = {}) {
  if (!canvas) return null;
  const qr = generateQrMatrix(text);
  const quiet = opts.quietZone ?? 4;
  const darkColor = opts.darkColor ?? '#050a14';
  const lightColor = opts.lightColor ?? '#FFFFFF';

  const totalModules = qr.size + quiet * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return qr;

  const pxSize = Math.min(canvas.width, canvas.height);
  const cell = Math.floor(pxSize / totalModules);
  const drawnSize = cell * totalModules;
  const offset = Math.floor((pxSize - drawnSize) / 2);

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = lightColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = darkColor;
  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (qr.matrix[r][c] === 1) {
        ctx.fillRect(offset + (c + quiet) * cell, offset + (r + quiet) * cell, cell, cell);
      }
    }
  }
  return qr;
}

/**
 * Mathematical QR decoder & verifier used in automated tests:
 *  1. Reads both format-info copies directly from the matrix & checks equality + BCH(15,5) syndrome == 0.
 *  2. Unmasks data modules in ISO zigzag order.
 *  3. De-interleaves blocks & checks GF(256) Reed-Solomon syndromes == 0 for every block.
 *  4. Decodes the Byte-mode UTF-8 payload back to the original string.
 *
 * @param {{ version: number, size: number, matrix: number[][] }} qr
 * @returns {{ valid: boolean, ecIndicator: number, mask: number, decodedText: string, rsValid: boolean, formatValid: boolean }}
 */
export function verifyAndDecodeQrMatrix(qr) {
  const spec = QR_VERSIONS_L.find((s) => s.version === qr.version && s.size === qr.size);
  if (!spec) {
    throw new Error(`Unsupported QR version ${qr.version}`);
  }
  const { size, matrix } = qr;

  // Read copy 1 of format bits
  const tlCoords = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  let fmt1 = 0;
  for (let i = 0; i < 15; i += 1) {
    const [r, c] = tlCoords[i];
    fmt1 = (fmt1 << 1) | (matrix[r][c] & 1);
  }
  let fmt2 = 0;
  for (let i = 0; i < 7; i += 1) {
    fmt2 = (fmt2 << 1) | (matrix[size - 1 - i][8] & 1);
  }
  for (let i = 0; i < 8; i += 1) {
    fmt2 = (fmt2 << 1) | (matrix[8][size - 8 + i] & 1);
  }

  const unmaskedFmt = fmt1 ^ 0x5412;
  // Verify BCH(15,5) remainder against generator 0x537
  let rem = unmaskedFmt;
  for (let bit = 14; bit >= 10; bit -= 1) {
    if ((rem >>> bit) & 1) rem ^= 0x537 << (bit - 10);
  }
  const formatValid = fmt1 === fmt2 && rem === 0;
  const ecIndicator = (unmaskedFmt >>> 13) & 0x03;
  const mask = (unmaskedFmt >>> 10) & 0x07;

  // Recompute function mask & extract unmasked data bits
  const { isFunc } = createFunctionMatrix(spec);
  const bits = [];
  let goingUp = true;
  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5;
    for (let step = 0; step < size; step += 1) {
      const r = goingUp ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = rightCol - dc;
        if (isFunc[r][c]) continue;
        let bit = matrix[r][c] & 1;
        if (maskBit(mask, r, c)) bit ^= 1;
        bits.push(bit);
      }
    }
    goingUp = !goingUp;
  }

  const codewords = new Uint8Array(spec.totalCodewords);
  for (let i = 0; i < spec.totalCodewords; i += 1) {
    let v = 0;
    for (let b = 0; b < 8; b += 1) {
      v = (v << 1) | bits[i * 8 + b];
    }
    codewords[i] = v;
  }

  // De-interleave & verify RS syndromes for every block
  const blockDataLen = spec.dataCodewords / spec.blocks;
  const blocksData = Array.from({ length: spec.blocks }, () => new Uint8Array(blockDataLen));
  const blocksEc = Array.from({ length: spec.blocks }, () => new Uint8Array(spec.ecPerBlock));
  let idx = 0;
  for (let i = 0; i < blockDataLen; i += 1) {
    for (let b = 0; b < spec.blocks; b += 1) {
      blocksData[b][i] = codewords[idx++];
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (let b = 0; b < spec.blocks; b += 1) {
      blocksEc[b][i] = codewords[idx++];
    }
  }

  let rsValid = true;
  for (let b = 0; b < spec.blocks; b += 1) {
    const full = new Uint8Array(blockDataLen + spec.ecPerBlock);
    full.set(blocksData[b], 0);
    full.set(blocksEc[b], blockDataLen);
    if (!rsVerifyBlockSyndromes(full, spec.ecPerBlock)) {
      rsValid = false;
    }
  }

  // Reassemble data bytes and decode Byte Mode stream
  const dataBytes = new Uint8Array(spec.dataCodewords);
  for (let b = 0; b < spec.blocks; b += 1) {
    dataBytes.set(blocksData[b], b * blockDataLen);
  }
  const dataBits = [];
  for (const byte of dataBytes) {
    for (let i = 7; i >= 0; i -= 1) {
      dataBits.push((byte >>> i) & 1);
    }
  }
  const readBits = (offset, len) => {
    let v = 0;
    for (let i = 0; i < len; i += 1) v = (v << 1) | dataBits[offset + i];
    return v;
  };
  const mode = readBits(0, 4);
  if (mode !== 0b0100) {
    return { valid: false, ecIndicator, mask, decodedText: '', rsValid, formatValid };
  }
  const charCount = readBits(4, 8);
  const outBytes = new Uint8Array(charCount);
  for (let i = 0; i < charCount; i += 1) {
    outBytes[i] = readBits(12 + i * 8, 8);
  }
  const decodedText = new TextDecoder().decode(outBytes);

  return {
    valid: formatValid && rsValid,
    ecIndicator,
    mask,
    decodedText,
    rsValid,
    formatValid,
  };
}
