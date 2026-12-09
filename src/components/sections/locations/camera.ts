import { locations } from "@/lib/data/locations";
import { mapLand } from "./map-land";

export const lastStop = locations.length + 1;
export const mapWidth = 600;
export const mapHeight = 1060;
export const floorHeight = 3;
export const restingHeight = 0.06;

/** First view: straight and flat. Building stops and the full portfolio keep the 3D perspective. */
const OPENING_TILT = 0;
const OPENING_ROTATION = 0;
/** Opening zoom frames the buildings (not the whole coastline), so the map reads larger. */
const OPENING_FILL = 0.97;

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
  anchorX: number;
  anchor: number;
};

const coastline = mapLand.flatMap(({ coordinates }) =>
  Array.from(coordinates.matchAll(/(-?\d+(?:\.\d+)?)[ ,]+(-?\d+(?:\.\d+)?)/g), ([, x, y]) =>
    [Number(x), Number(y)] as const,
  ),
);

export function getOverviewCameras(width: number, height: number, perspective: number) {
  const fit = (tilt: number) =>
    Math.min(width * 0.86 / mapWidth, height * 0.9 / (mapHeight * Math.cos(tilt * Math.PI / 180)));
  const landPoints = coastline.map(([x, y]) => new DOMPoint(x, y));

  function center(camera: Camera, fullPortfolio: boolean, fill?: number) {
    const roofs = locations.map(({ x, y, stories, opening }) => new DOMPoint(
      x,
      y,
      buildingHeight(stories, opening) * (fullPortfolio ? 1 : restingHeight) + 4,
    ));

    // Perspective makes the map's projected center differ from the center of its source artwork.
    for (let pass = 0; pass < 6; pass++) {
      const matrix = cameraMatrix(camera, width, height);
      let left = Infinity;
      let right = -Infinity;
      let top = Infinity;
      let bottom = -Infinity;
      function include(point: DOMPoint, marker = false) {
        const { x, y } = projectPoint(matrix, point, width, height, perspective);
        left = Math.min(left, x - (marker ? 12 : 0));
        right = Math.max(right, x + (marker ? 12 : 0));
        top = Math.min(top, y - (marker ? 24 : 0));
        bottom = Math.max(bottom, y);
      }
      if (!fill) landPoints.forEach((point) => include(point));
      roofs.forEach((point) => include(point, true));
      const target = fill ?? 0.9;
      const ratio = Math.min(width * target / (right - left), height * target / (bottom - top));
      // Without fill the map only shrinks to fit; with fill it may grow and let the land bleed off the edges.
      camera.zoom *= fill ? ratio : Math.min(1, ratio);
      camera.anchorX += 0.5 - (left + right) / (2 * width);
      camera.anchor += 0.5 - (top + bottom) / (2 * height);
    }

    return camera;
  }

  return {
    opening: center({ x: 300, y: 590, zoom: fit(OPENING_TILT) * 0.9, tilt: OPENING_TILT, rotation: OPENING_ROTATION, anchorX: 0.5, anchor: 0.5 }, false, OPENING_FILL),
    portfolio: center({ x: 300, y: 650, zoom: fit(50) * 0.86, tilt: 50, rotation: -14, anchorX: 0.5, anchor: 0.5 }, true),
  };
}

export function getCameraFrame(
  progress: number,
  height: number,
  mobile: boolean,
  overviews: ReturnType<typeof getOverviewCameras>,
) {
  function cameraFor(stop: number): Camera {
    if (stop === 0) return overviews.opening;
    if (stop === lastStop) return overviews.portfolio;
    const { x, y } = locations[stop - 1];
    return { x, y, zoom: clamp(height / 900 * 2.5, 1.5, 2.8), tilt: 52, rotation: -18, anchorX: 0.5, anchor: mobile ? 0.72 : 0.7 };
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
    anchorX: lerp(from.anchorX, to.anchorX, eased),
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
    .translate(width * camera.anchorX, height * camera.anchor)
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
