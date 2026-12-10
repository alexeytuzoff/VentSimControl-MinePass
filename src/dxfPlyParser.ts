/**
 * Клиентский парсер ASCII DXF (POINT, LINE, POLYLINE/VERTEX, LWPOLYLINE) и ASCII PLY
 * с автоматическим центрированием и масштабированием геометрии в координаты горизонта.
 */

export interface ParsedScanGeometry {
  fileName: string;
  format: 'DXF' | 'PLY';
  pointPositions: Float32Array; // [x, y, z, ...] в координатах Three.js
  pointColors: Float32Array | null;
  linePositions: Float32Array; // пары вершин для THREE.LineSegments
  pointCount: number;
  segmentCount: number;
  sourceSpanMeters: number;
}

const TARGET_CENTER_WORLD = { x: 350, y: -14, z: -55 };
const TARGET_SPAN = 420;
const MAX_POINTS = 140000;

function normalizeAndFit(
  rawPoints: number[],
  rawColors: number[] | null,
  rawLines: number[],
  fileName: string,
  format: 'DXF' | 'PLY'
): ParsedScanGeometry {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  const scanBounds = (arr: number[]) => {
    for (let i = 0; i < arr.length; i += 3) {
      const x = arr[i];
      const y = arr[i + 1];
      const z = arr[i + 2];
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  };

  scanBounds(rawPoints);
  scanBounds(rawLines);

  if (!Number.isFinite(minX)) {
    throw new Error('Файл не содержит распознаваемых координат POINT/LINE/POLYLINE или вершин PLY.');
  }

  const dx = maxX - minX;
  const dy = maxY - minY;
  const dz = maxZ - minZ;
  const span = Math.max(dx, dy, dz, 0.001);
  const scale = span > 15 && span < 1200 ? 1 : TARGET_SPAN / span;

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;

  // В DXF/маркшейдерии обычно X=восток, Y=север, Z=высота -> в Three.js (x, z_elev, -y_north)
  // Определяем, если разброс по Z меньше горизонтального (классическая геодезия Z=up), маппим Z->Y
  const zIsElevation = dz < Math.max(dx, dy) * 0.85 || format === 'DXF';

  const mapCoord = (x: number, y: number, z: number): [number, number, number] => {
    const sx = (x - cx) * scale;
    const sy = (y - cy) * scale;
    const sz = (z - cz) * scale;
    if (zIsElevation) {
      return [
        TARGET_CENTER_WORLD.x + sx,
        TARGET_CENTER_WORLD.y + sz,
        TARGET_CENTER_WORLD.z - sy,
      ];
    }
    return [
      TARGET_CENTER_WORLD.x + sx,
      TARGET_CENTER_WORLD.y + sy,
      TARGET_CENTER_WORLD.z + sz,
    ];
  };

  // Прореживание при огромных файлах для стабильных 60 fps
  const totalPts = Math.floor(rawPoints.length / 3);
  const stride = totalPts > MAX_POINTS ? Math.ceil(totalPts / MAX_POINTS) : 1;
  const outPtCount = Math.ceil(totalPts / stride);
  const pointPositions = new Float32Array(outPtCount * 3);
  const pointColors = rawColors ? new Float32Array(outPtCount * 3) : null;

  let outIdx = 0;
  for (let i = 0; i < totalPts; i += stride) {
    const [wx, wy, wz] = mapCoord(rawPoints[i * 3], rawPoints[i * 3 + 1], rawPoints[i * 3 + 2]);
    pointPositions[outIdx * 3] = wx;
    pointPositions[outIdx * 3 + 1] = wy;
    pointPositions[outIdx * 3 + 2] = wz;
    if (pointColors && rawColors) {
      pointColors[outIdx * 3] = rawColors[i * 3];
      pointColors[outIdx * 3 + 1] = rawColors[i * 3 + 1];
      pointColors[outIdx * 3 + 2] = rawColors[i * 3 + 2];
    }
    outIdx++;
  }

  const linePositions = new Float32Array(rawLines.length);
  for (let i = 0; i < rawLines.length; i += 3) {
    const [wx, wy, wz] = mapCoord(rawLines[i], rawLines[i + 1], rawLines[i + 2]);
    linePositions[i] = wx;
    linePositions[i + 1] = wy;
    linePositions[i + 2] = wz;
  }

  return {
    fileName,
    format,
    pointPositions,
    pointColors,
    linePositions,
    pointCount: outIdx,
    segmentCount: Math.floor(rawLines.length / 6),
    sourceSpanMeters: Number(span.toFixed(1)),
  };
}

export function parseAsciiDxf(text: string, fileName: string): ParsedScanGeometry {
  const rawLinesArr = text.replace(/\r\n/g, '\n').split('\n');
  const pairs: { code: number; value: string }[] = [];
  for (let i = 0; i + 1 < rawLinesArr.length; i += 2) {
    const code = parseInt(rawLinesArr[i].trim(), 10);
    if (Number.isNaN(code)) continue;
    pairs.push({ code, value: rawLinesArr[i + 1].trim() });
  }

  const points: number[] = [];
  const lines: number[] = [];

  let inEntities = false;
  let currentEntity = '';
  let inPolyline = false;
  let polylineClosed = false;
  let polyVerts: [number, number, number][] = [];

  // Временные буферы текущей сущности
  let x1 = 0;
  let y1 = 0;
  let z1 = 0;
  let x2 = 0;
  let y2 = 0;
  let z2 = 0;
  let hasX1 = false;
  let lwVerts: [number, number, number][] = [];
  let lwElev = 0;
  let lwPendingX: number | null = null;
  let lwClosed = false;

  const flushEntity = () => {
    if (currentEntity === 'POINT' && hasX1) {
      points.push(x1, y1, z1);
    } else if (currentEntity === 'LINE' && hasX1) {
      lines.push(x1, y1, z1, x2, y2, z2);
    } else if (currentEntity === 'VERTEX' && inPolyline && hasX1) {
      polyVerts.push([x1, y1, z1]);
    } else if (currentEntity === 'LWPOLYLINE' && lwVerts.length >= 2) {
      for (let k = 0; k < lwVerts.length - 1; k++) {
        lines.push(...lwVerts[k], ...lwVerts[k + 1]);
      }
      if (lwClosed && lwVerts.length >= 3) {
        lines.push(...lwVerts[lwVerts.length - 1], ...lwVerts[0]);
      }
    }
    x1 = y1 = z1 = x2 = y2 = z2 = 0;
    hasX1 = false;
    lwVerts = [];
    lwElev = 0;
    lwPendingX = null;
    lwClosed = false;
  };

  for (let i = 0; i < pairs.length; i++) {
    const { code, value } = pairs[i];

    if (code === 0 && value === 'SECTION') {
      const next = pairs[i + 1];
      if (next && next.code === 2 && next.value === 'ENTITIES') {
        inEntities = true;
      }
      continue;
    }
    if (code === 0 && value === 'ENDSEC') {
      flushEntity();
      inEntities = false;
      continue;
    }
    if (!inEntities) continue;

    if (code === 0) {
      flushEntity();
      if (value === 'POLYLINE') {
        inPolyline = true;
        polylineClosed = false;
        polyVerts = [];
        currentEntity = 'POLYLINE';
      } else if (value === 'SEQEND') {
        if (inPolyline && polyVerts.length >= 2) {
          for (let k = 0; k < polyVerts.length - 1; k++) {
            lines.push(...polyVerts[k], ...polyVerts[k + 1]);
          }
          if (polylineClosed && polyVerts.length >= 3) {
            lines.push(...polyVerts[polyVerts.length - 1], ...polyVerts[0]);
          }
        }
        inPolyline = false;
        polyVerts = [];
        currentEntity = '';
      } else {
        currentEntity = value;
      }
      continue;
    }

    if (currentEntity === 'POLYLINE' && code === 70) {
      polylineClosed = (parseInt(value, 10) & 1) === 1;
    } else if (currentEntity === 'LWPOLYLINE') {
      if (code === 70) lwClosed = (parseInt(value, 10) & 1) === 1;
      else if (code === 38) lwElev = parseFloat(value) || 0;
      else if (code === 10) lwPendingX = parseFloat(value);
      else if (code === 20 && lwPendingX !== null) {
        const yv = parseFloat(value);
        if (Number.isFinite(lwPendingX) && Number.isFinite(yv)) {
          lwVerts.push([lwPendingX, yv, lwElev]);
        }
        lwPendingX = null;
      }
    } else if (
      currentEntity === 'POINT' ||
      currentEntity === 'LINE' ||
      currentEntity === 'VERTEX'
    ) {
      const num = parseFloat(value);
      if (Number.isNaN(num)) continue;
      if (code === 10) {
        x1 = num;
        hasX1 = true;
      } else if (code === 20) y1 = num;
      else if (code === 30) z1 = num;
      else if (code === 11) x2 = num;
      else if (code === 21) y2 = num;
      else if (code === 31) z2 = num;
    }
  }

  flushEntity();

  // Если DXF содержит только линии, добавляем их вершины как контрольные точки для подсветки
  if (points.length === 0 && lines.length === 0) {
    throw new Error('В DXF не найдены сущности POINT, LINE, POLYLINE или LWPOLYLINE.');
  }

  return normalizeAndFit(points, null, lines, fileName, 'DXF');
}

export function parseAsciiPly(text: string, fileName: string): ParsedScanGeometry {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let headerEndIdx = -1;
  let vertexCount = 0;
  let inVertexElem = false;
  const props: string[] = [];
  let isBinary = false;

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i].trim();
    if (ln.startsWith('format ') && ln.includes('binary')) {
      isBinary = true;
    } else if (ln.startsWith('element vertex')) {
      vertexCount = parseInt(ln.split(/\s+/)[2], 10) || 0;
      inVertexElem = true;
    } else if (ln.startsWith('element ')) {
      inVertexElem = false;
    } else if (inVertexElem && ln.startsWith('property ')) {
      const parts = ln.split(/\s+/);
      props.push(parts[parts.length - 1]);
    } else if (ln === 'end_header') {
      headerEndIdx = i;
      break;
    }
  }

  if (isBinary) {
    throw new Error('Поддерживается текстовый ASCII PLY (бинарный PLY не поддерживается в браузере).');
  }
  if (headerEndIdx === -1 || vertexCount <= 0) {
    throw new Error('Некорректный заголовок ASCII PLY или отсутствует секция element vertex.');
  }

  const ix = props.indexOf('x');
  const iy = props.indexOf('y');
  const iz = props.indexOf('z');
  if (ix < 0 || iy < 0 || iz < 0) {
    throw new Error('В PLY не найдены свойства x, y, z.');
  }

  const ir = props.indexOf('red');
  const ig = props.indexOf('green');
  const ib = props.indexOf('blue');
  const hasRgb = ir >= 0 && ig >= 0 && ib >= 0;

  const rawPoints: number[] = [];
  const rawColors: number[] | null = hasRgb ? [] : null;

  const limit = Math.min(lines.length, headerEndIdx + 1 + vertexCount);
  for (let i = headerEndIdx + 1; i < limit; i++) {
    const ln = lines[i].trim();
    if (!ln) continue;
    const cols = ln.split(/\s+/);
    const x = parseFloat(cols[ix]);
    const y = parseFloat(cols[iy]);
    const z = parseFloat(cols[iz]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    rawPoints.push(x, y, z);

    if (rawColors) {
      const r = parseFloat(cols[ir]);
      const g = parseFloat(cols[ig]);
      const b = parseFloat(cols[ib]);
      const norm = r > 1 || g > 1 || b > 1 ? 1 / 255 : 1;
      rawColors.push(
        Number.isFinite(r) ? r * norm : 0.3,
        Number.isFinite(g) ? g * norm : 0.8,
        Number.isFinite(b) ? b * norm : 1.0
      );
    }
  }

  return normalizeAndFit(rawPoints, rawColors, [], fileName, 'PLY');
}

export async function parseScanFile(file: File): Promise<ParsedScanGeometry> {
  const ext = file.name.toLowerCase().split('.').pop();
  const text = await file.text();
  if (ext === 'ply') {
    return parseAsciiPly(text, file.name);
  }
  return parseAsciiDxf(text, file.name);
}
