import { locations } from "@/lib/data/locations";

export const lastStop = locations.length + 1;
export const mapWidth = 600;
export const mapHeight = 1060;
export const floorHeight = 3;
export const restingHeight = 0.06;

export const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));
export const lerp = (from: number, to: number, fraction: number) =>
  from + (to - from) * fraction;

export function buildingHeight(stories?: number, opening?: string) {
  return (stories ?? (opening ? 16 : 7)) * floorHeight;
}

export const routePoints = locations.map(({ x, y }) => `${x},${y}`).join(" ");
const routeDistances = [0];
for (let index = 1; index < locations.length; index++) {
  const from = locations[index - 1];
  const to = locations[index];
  routeDistances.push(routeDistances[index - 1] + Math.hypot(to.x - from.x, to.y - from.y));
}
export const routeLength = routeDistances[locations.length - 1];

type Camera = {
  x: number;
  y: number;
  zoom: number;
  tilt: number;
  rotation: number;
  anchor: number;
};

export function getCameraFrame(progress: number, width: number, height: number, mobile: boolean) {
  const fit = (tilt: number) =>
    Math.min(width * 0.86 / mapWidth, height * 0.9 / (mapHeight * Math.cos(tilt * Math.PI / 180)));

  function cameraFor(stop: number): Camera {
    if (stop === 0) {
      return { x: 300, y: 590, zoom: fit(34) * 0.9, tilt: 34, rotation: -6, anchor: 0.5 };
    }
    if (stop === lastStop) {
      return { x: 300, y: 650, zoom: fit(50) * 0.86, tilt: 50, rotation: -14, anchor: 0.5 };
    }
    const { x, y } = locations[stop - 1];
    return { x, y, zoom: clamp(height / 900 * 2.5, 1.5, 2.8), tilt: 52, rotation: -18, anchor: mobile ? 0.72 : 0.7 };
  }

  const start = Math.floor(progress);
  const from = cameraFor(start);
  if (start === lastStop) return { camera: from, stop: lastStop, drawn: routeLength };

  const to = cameraFor(start + 1);
  const t = clamp((progress - start - 0.3) / 0.7, 0, 1);
  const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
  const camera = {
    x: lerp(from.x, to.x, eased),
    y: lerp(from.y, to.y, eased),
    zoom: lerp(from.zoom, to.zoom, eased),
    tilt: lerp(from.tilt, to.tilt, eased),
    rotation: lerp(from.rotation, to.rotation, eased),
    anchor: lerp(from.anchor, to.anchor, eased),
  };
  if (start > 0 && start < locations.length) {
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const arc = Math.sin(Math.PI * eased);
    camera.zoom *= 1 - clamp(distance / 700, 0, 0.6) * arc;
    camera.tilt -= 14 * clamp(distance / 300, 0, 1) * arc;
  }

  const drawn = start === 0 ? 0 : start === locations.length
    ? routeLength
    : lerp(routeDistances[start - 1], routeDistances[start], eased);
  return { camera, stop: start + Number(eased > 0.5), drawn };
}

export function cameraMatrix(camera: Camera, width: number, height: number) {
  return new DOMMatrix()
    .translate(width / 2, height * camera.anchor)
    .rotateAxisAngle(1, 0, 0, camera.tilt)
    .rotateAxisAngle(0, 0, 1, camera.rotation)
    .scale(camera.zoom, camera.zoom, camera.zoom)
    .translate(-camera.x, -camera.y);
}

export function projectPoint(
  matrix: DOMMatrix,
  point: DOMPoint,
  width: number,
  height: number,
  perspective: number,
) {
  const projected = matrix.transformPoint(point);
  const scale = perspective / (perspective - projected.z);
  return {
    x: width / 2 + (projected.x - width / 2) * scale,
    y: height / 2 + (projected.y - height / 2) * scale,
  };
}
