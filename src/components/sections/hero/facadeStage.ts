import { facadeSlides as SLIDES } from "@/lib/data/hero";
import { archivo } from "@/lib/fonts";
import { VERT, FRAG } from "./facadeShaders";

const TITLE_FONT = archivo.style.fontFamily;
/* ── Sky mask: which pixels of each photo are open sky ───────
     Flood-fills from the top edge through sky-coloured pixels, so the
     building (and the windows inside it) stays in front of the title. */
function skyMask(img: HTMLImageElement) {
  const w = 360,
    h = Math.round((360 * img.naturalHeight) / img.naturalWidth);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;
  const skyLike = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = d[i * 4] / 255,
      g = d[i * 4 + 1] / 255,
      b = d[i * 4 + 2] / 255;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const blue = b - r;
    // blue sky, pale haze near the horizon, or bright white cloud
    skyLike[i] =
      (blue > 0.12 && b > 0.42) ||
      (blue > 0.05 && lum > 0.62) ||
      (lum > 0.86 && blue > -0.02)
        ? 1
        : 0;
  }
  const sky = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let px = 0; px < w; px++)
    if (skyLike[px]) {
      sky[px] = 1;
      stack.push(px);
    }
  const diff = (a: number, b: number) =>
    Math.abs(d[a * 4] - d[b * 4]) +
    Math.abs(d[a * 4 + 1] - d[b * 4 + 1]) +
    Math.abs(d[a * 4 + 2] - d[b * 4 + 2]);
  while (stack.length) {
    const p = stack.pop()!,
      px = p % w,
      py = (p / w) | 0;
    const ns = [
      px > 0 ? p - 1 : -1,
      px < w - 1 ? p + 1 : -1,
      py > 0 ? p - w : -1,
      py < h - 1 ? p + w : -1,
    ];
    for (const n of ns)
      if (n >= 0 && !sky[n] && skyLike[n] && diff(p, n) < 42) {
        sky[n] = 1;
        stack.push(n);
      }
  }
  // Soften the edge by one pixel
  const out = x.createImageData(w, h);
  for (let py = 0; py < h; py++)
    for (let px = 0; px < w; px++) {
      let s = 0,
        n = 0;
      for (let oy = -1; oy <= 1; oy++)
        for (let ox = -1; ox <= 1; ox++) {
          const qx = px + ox,
            qy = py + oy;
          if (qx < 0 || qy < 0 || qx >= w || qy >= h) continue;
          s += sky[qy * w + qx];
          n++;
        }
      const v = Math.round((s / n) * 255),
        o = (py * w + px) * 4;
      out.data[o] = out.data[o + 1] = out.data[o + 2] = v;
      out.data[o + 3] = 255;
    }
  x.putImageData(out, 0, 0);
  return c;
}

export interface CardRect {
  cx: number;
  cy: number;
  hw: number;
  hh: number;
}
export function createFacadeStage(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("webgl", {
    premultipliedAlpha: true,
    antialias: true,
    alpha: true,
  });
  if (!context || context.getParameter(context.MAX_TEXTURE_IMAGE_UNITS) < 8)
    return null;
  const gl = context;
  const uni: Record<string, WebGLUniformLocation | null> = {};
  const photoTex: WebGLTexture[] = [],
    layerTex: WebGLTexture[] = [];
  const prog = gl.createProgram(),
    buf = gl.createBuffer();
  if (!prog || !buf) return null;
  function dispose() {
    gl.deleteBuffer(buf);
    gl.useProgram(null);
    gl.deleteProgram(prog);
    for (const tex of [...photoTex, ...layerTex]) gl.deleteTexture(tex);
  }
  function newTex(unit: number) {
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([20, 29, 49, 255]),
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function upload(unit: number, tex: WebGLTexture, source: TexImageSource) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  function initGL() {
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        gl.deleteShader(s);
        return null;
      }
      return s;
    };
    const vs = sh(gl.VERTEX_SHADER, VERT),
      fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return false;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      return false;
    }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    [
      "uRes",
      "uRect",
      "uPos",
      "uVel",
      "uReveal",
      "uAsp",
      "uReady",
    ].forEach((n) => (uni[n] = gl.getUniformLocation(prog, n)));
    SLIDES.forEach((s, i) => {
      photoTex[i] = newTex(i);
      gl.uniform1i(gl.getUniformLocation(prog, "p" + i), i);
      layerTex[i] = newTex(4 + i);
      gl.uniform1i(gl.getUniformLocation(prog, "l" + i), 4 + i);
      // empty layer = no title, no sky
      upload(
        4 + i,
        layerTex[i],
        new ImageData(new Uint8ClampedArray([0, 0, 0, 0]), 1, 1),
      );
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  }

  if (!initGL()) {
    dispose();
    return null;
  }
  let W = 0,
    H = 0,
    DPR = 1,
    headerHeight = 0,
    drawTitle = true; // false on phones: the name is plain HTML text there
  const state = SLIDES.map(() => ({
    mask: null as HTMLCanvasElement | null,
    layerKey: "",
    aspect: 16 / 9,
    loadedAt: 0,
  }));
  function resize(
    width: number,
    height: number,
    dpr: number,
    header: number,
  ) {
    W = width;
    H = height;
    DPR = dpr;
    headerHeight = header;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  function buildLayer(i: number) {
    const mask = state[i].mask;
    if (!mask || !W) return;
    const cardW = W * DPR,
      cardH = H * DPR;
    const sc = Math.min(1, 2048 / Math.max(cardW, cardH));
    const w = Math.max(2, Math.round(cardW * sc)),
      h = Math.max(2, Math.round(cardH * sc));
    const key = `${w}x${h}-${headerHeight}-${drawTitle}`;
    if (state[i].layerKey === key) return;
    state[i].layerKey = key;

    // Title
    const tc = document.createElement("canvas");
    tc.width = w;
    tc.height = h;
    const t = tc.getContext("2d", { willReadFrequently: true })!;
    t.fillStyle = "#000";
    t.fillRect(0, 0, w, h);
    t.fillStyle = "#f00";

    const label = drawTitle ? SLIDES[i].name.toUpperCase() : "";
    // One size for every building: the one that fits the longest name ("1889 ATLANTIC")
    t.font = `900 100px ${TITLE_FONT}, "Arial Black", sans-serif`;
    if ("letterSpacing" in t) t.letterSpacing = "-1px";
    const widest = Math.max(
      ...SLIDES.map((sl) => t.measureText(sl.name.toUpperCase()).width),
    );
    const sidePad = w * 0.095;
    const size = Math.min(
      (100 * (w - sidePad * 2)) / widest,
      h * (w < h ? 0.108 : 0.18),
    );
    t.font = `900 ${size}px ${TITLE_FONT}, "Arial Black", sans-serif`;
    if ("letterSpacing" in t)
      t.letterSpacing = `${(-0.01 * size).toFixed(2)}px`;
    const m = t.measureText(label);
    const asc = m.actualBoundingBoxAscent || size * 0.72;
    const topY = Math.max(h * 0.17, (headerHeight + 32) * DPR * sc);
    t.textBaseline = "alphabetic";
    t.fillText(label, (w - m.width) / 2, topY + asc);
    // Outline in the blue channel: shown where the building passes in front of the letters
    t.globalCompositeOperation = "lighter";
    t.strokeStyle = "#00f";
    t.lineJoin = "round";
    t.lineWidth = Math.max(1.5, size * 0.011);
    t.strokeText(label, (w - m.width) / 2, topY + asc);
    t.globalCompositeOperation = "source-over";
    const td = t.getImageData(0, 0, w, h);

    // Soft shadow under the letters, so they never dissolve into a pale sky or a bright facade
    const sc2 = document.createElement("canvas");
    sc2.width = w;
    sc2.height = h;
    const sx = sc2.getContext("2d", { willReadFrequently: true })!;
    sx.fillStyle = "#000";
    sx.fillRect(0, 0, w, h);
    sx.filter = `blur(${Math.round(size * 0.09)}px)`;
    sx.font = t.font;
    if ("fontStretch" in sx) sx.fontStretch = t.fontStretch; // match the title exactly
    if ("letterSpacing" in sx) sx.letterSpacing = t.letterSpacing;
    sx.fillStyle = "#fff";
    sx.fillText(label, (w - m.width) / 2, topY + asc + size * 0.04);
    const sd = sx.getImageData(0, 0, w, h).data;

    // Sky mask stretched to the same canvas (sampled with photo UVs in the shader)
    const mc = document.createElement("canvas");
    mc.width = w;
    mc.height = h;
    const mx = mc.getContext("2d", { willReadFrequently: true })!;
    mx.imageSmoothingQuality = "high";
    mx.drawImage(mask, 0, 0, w, h);
    const md = mx.getImageData(0, 0, w, h).data;

    // iOS Safari keeps canvas memory until the element shrinks; free it now
    for (const c of [tc, sc2, mc]) c.width = c.height = 0;

    const out = new Uint8Array(w * h * 4);
    for (let k = 0; k < w * h; k++) {
      out[k * 4] = td.data[k * 4];
      out[k * 4 + 1] = md[k * 4];
      out[k * 4 + 2] = td.data[k * 4 + 2];
      out[k * 4 + 3] = sd[k * 4];
    }
    /* Upload raw bytes, not ImageData: the four channels are data (fill, sky,
       outline, shadow), not a colour. Mobile browsers premultiply ImageData
       on upload, which wipes R/G/B wherever the shadow (alpha) is 0, so the
       title vanished on phones while desktop kept it. */
    gl.activeTexture(gl.TEXTURE0 + 4 + i);
    gl.bindTexture(gl.TEXTURE_2D, layerTex[i]);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      w,
      h,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      out,
    );
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
  }

  function draw(
    rect: CardRect,
    pos: number,
    vel: number,
    reveal: number,
    now: number,
  ) {
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uni.uRes, canvas.width, canvas.height);
    gl.uniform4f(
      uni.uRect,
      rect.cx * DPR,
      rect.cy * DPR,
      rect.hw * DPR,
      rect.hh * DPR,
    );
    gl.uniform1f(uni.uPos, pos);
    gl.uniform1f(uni.uVel, vel);
    gl.uniform1f(uni.uReveal, reveal);
    gl.uniform4fv(
      uni.uAsp,
      state.map((s) => s.aspect),
    );
    gl.uniform4fv(
      uni.uReady,
      state.map((s) =>
        s.loadedAt ? Math.max(0, Math.min(1, (now - s.loadedAt) / 500)) : 0,
      ),
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return {
    dispose,
    resize,
    draw,
    buildLayer,
    setDrawTitle(v: boolean) {
      drawTitle = v;
    },
    load(i: number, img: HTMLImageElement) {
      state[i].aspect = img.naturalWidth / img.naturalHeight;
      state[i].mask = skyMask(img);
      upload(i, photoTex[i], img);
      state[i].loadedAt = performance.now();
    },
    font: document.fonts.load(`900 100px ${TITLE_FONT}`),
  };
}
