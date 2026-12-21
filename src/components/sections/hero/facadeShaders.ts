export const VERT = `attribute vec2 p; varying vec2 vUv; void main(){ vUv = p*0.5+0.5; gl_Position = vec4(p,0.,1.); }`;
export const FRAG = `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;
uniform vec4 uRect;      // cx, cy, halfW, halfH (device px, y down)
uniform float uPos;
uniform float uVel;
uniform float uReveal;   // 0..1 intro
uniform vec4 uAsp;
uniform vec4 uReady;
uniform sampler2D p0; uniform sampler2D p1; uniform sampler2D p2; uniform sampler2D p3;   // photos
uniform sampler2D l0; uniform sampler2D l1; uniform sampler2D l2; uniform sampler2D l3;   // R: title fill, B: title outline (card space)  G: sky mask (photo space)

vec3 night = vec3(0.078, 0.114, 0.192);

float aspOf(int i){ if(i==0) return uAsp.x; if(i==1) return uAsp.y; if(i==2) return uAsp.z; return uAsp.w; }
float readyOf(int i){ if(i==0) return uReady.x; if(i==1) return uReady.y; if(i==2) return uReady.z; return uReady.w; }
vec3 photo(int i, vec2 uv){ if(i==0) return texture2D(p0,uv).rgb; if(i==1) return texture2D(p1,uv).rgb; if(i==2) return texture2D(p2,uv).rgb; return texture2D(p3,uv).rgb; }
vec4 layer(int i, vec2 uv){ if(i==0) return texture2D(l0,uv); if(i==1) return texture2D(l1,uv); if(i==2) return texture2D(l2,uv); return texture2D(l3,uv); }

// Strip coordinate x: 1 unit = one card width. y: 0..1 down the card.
vec3 strip(float x, float y, float winAsp){
  float fi = floor(x);
  int i = int(mod(fi, 4.0));
  float lx = x - fi;
  float par = fi - uPos;                  // -1..1 while a building passes through
  float s = 1.12;                         // overscan for the inner parallax
  float ia = aspOf(i);
  vec2 range = (ia > winAsp ? vec2(winAsp/ia, 1.0) : vec2(1.0, ia/winAsp)) / s;
  vec2 uv = vec2(0.5 + (lx - 0.5) * range.x + par * 0.05 * range.x * s,
                 0.5 + (y - 0.5) * range.y);
  uv = clamp(uv, 0.001, 0.999);
  vec3 c = photo(i, uv) * 0.7;            // dim the photo; the title is composited after, at full white

  // Title sits "behind" the building: solid white over open sky; where the building
  // passes in front it turns into a frosted outline, so the name always stays readable.
  // It rides with the card (not the photo), so the rooftops slide across the letters.
  float sky = layer(i, uv).g;
  // Opening drop: the letters land in ~60% of the reveal (ease-out), ahead of the facade bays
  float drop = clamp(uReveal / 0.6, 0.0, 1.0);
  drop = 1.0 - (1.0 - drop) * (1.0 - drop) * (1.0 - drop);
  float rise = abs(par) * 0.28 + (1.0 - drop) * 0.32;      // letters sink behind the roofs as a building leaves
  vec2 tuv = vec2(lx, y + rise);
  vec4 tl = tuv.y < 1.0 ? layer(i, tuv) : vec4(0.0);
  float fill = tl.r, outline = tl.b;
  float shade = tl.a;
  c *= 1.0 - shade * mix(0.34, 0.16, sky);                           // soft shadow: lifts the letters off the photo
  float behind = clamp(outline * 0.9 + fill * 0.42, 0.0, 1.0);       // frosted letter over the facade
  c = mix(c, vec3(1.0), mix(behind, fill * 0.98, sky));

  c = mix(night, c, readyOf(i));
  float edge = min(lx, 1.0 - lx);                          // thin night mullion between buildings
  if (abs(par) > 0.004) c = mix(night, c, smoothstep(0.0, 0.004, edge));
  return c;
}

void main(){
  vec2 frag = vec2(vUv.x * uRes.x, (1.0 - vUv.y) * uRes.y);
  vec2 hw = uRect.zw;
  vec2 p = frag - uRect.xy;
  float v = clamp(uVel, -1.0, 1.0);
  float av = abs(v);

  // The card bends like a lens while moving
  vec2 q = p / hw;
  vec2 pp = p;
  pp.y /= (1.0 - av * 0.09 * (1.0 - q.x * q.x));

  vec2 uv = pp / (2.0 * hw) + 0.5;
  float winAsp = hw.x / hw.y;

  // Facade bays: vertical columns that drift apart with speed
  float COLS = 6.0;
  float col = floor(clamp(uv.x, 0.0, 0.9999) * COLS);
  float cc = (col - (COLS - 1.0) * 0.5) / COLS;
  float lag = (v * 0.42 * cc * cc * sign(cc) + v * 0.06 * cc) * smoothstep(0.0, 0.05, av);
  float sy = uv.y + av * 0.025 * sin(col * 2.1 + 0.7);

  // Intro: bays rise into place one after another
  float colT = clamp(uReveal * 1.9 - col / COLS * 0.9, 0.0, 1.0);
  sy += (1.0 - (1.0 - pow(2.0, -10.0 * colT))) * 0.35;
  float colVisible = smoothstep(0.0, 0.25, colT);

  vec2 c = vec2(uv.x, sy) - 0.5;
  c *= 1.0 - av * 0.2 * dot(c, c);
  vec2 suv = c + 0.5;

  float x = suv.x + uPos + lag;
  float split = v * 0.007;
  vec3 col3;
  col3.r = strip(x + split, suv.y, winAsp).r;
  col3.g = strip(x, suv.y, winAsp).g;
  col3.b = strip(x - split, suv.y, winAsp).b;

  float fx = fract(uv.x * COLS);
  float gap = smoothstep(0.0, 0.004 + av * 0.02, min(fx, 1.0 - fx));
  col3 = mix(night, col3, mix(1.0, gap, smoothstep(0.06, 0.4, av)));
  col3 = mix(night, col3, colVisible);

  // Legibility for the header and the bottom copy
  col3 *= 1.0 - smoothstep(0.14, 0.0, uv.y) * 0.22;
  col3 *= 1.0 - smoothstep(0.6, 1.0, uv.y) * 0.55;
  col3 += vec3(0.06) * smoothstep(0.08, 0.0, abs(uv.x - 0.5 - v * 0.35)) * av;

  // Clip only the opening reveal. The lens never exposes the background.
  float inside = step(abs(p.x), hw.x) * step(abs(p.y), hw.y);
  gl_FragColor = vec4(col3 * inside, inside);
}`;
