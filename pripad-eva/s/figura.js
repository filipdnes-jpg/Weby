// Prípad Eva – hlavné menu: ruka a padajúci odznak z bodiek (WebGL2) na čiernom pozadí „waves“.
// Body: s/figura.txt (base64, reliéf vypočítaný z jasu obrázka s rukou a odznakom). Beží len keď je menu zobrazené.
// WebGL2 particle figure: HDR additive points, a cheap bloom, and a cursor field
// that scatters particles in screen space and lets them spring back as it fades.

                                                                                  
                                                     

const TRAIL = 24;
const FOV = (28 * Math.PI) / 180;

const POINT_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec2 aAttr;
uniform mat4 uModel, uView, uProj;
uniform vec2 uRes;
uniform float uTime, uIntro, uSize, uSweep, uDust, uPxScale, uRadius;
uniform vec4 uTrail[${TRAIL}];
out vec3 vCol;
out float vA;

vec3 h3(float n) { return fract(sin(vec3(n, n + 1.7, n + 3.1)) * vec3(43758.5453, 22578.1459, 19642.349)) * 2.0 - 1.0; }

// noir palette: cold steel figure, a warm street-lamp edge
const vec3 DEEP = vec3(0.05, 0.055, 0.075);
const vec3 BLUE = vec3(0.40, 0.45, 0.56);
const vec3 ICE = vec3(0.92, 0.94, 1.0);
const vec3 VIOLET = vec3(0.26, 0.28, 0.36);
const vec3 GOLD = vec3(1.0, 0.6, 0.26);

void main() {
  float seed = aAttr.y, tint = aAttr.x, t = uTime;
  vec3 rnd = h3(seed * 91.7 + float(gl_VertexID) * 0.013);
  vec3 p, n = vec3(0.0, 0.0, 1.0);
  float fade = 1.0, flake = 0.0;
  if (uDust > 0.5) {
    p = aPos;
    p.y = mod(p.y + t * 0.018 * (0.4 + seed) + 1.7, 2.8) - 1.7;
    p.x += sin(t * 0.13 + seed * 20.0) * 0.06;
  } else {
    p = aPos * 2.0;
    n = normalize(aNor + 1e-4);
    p += n * sin(t * 1.6 + seed * 50.0) * 0.003;                  // shimmer
    p.y += sin(t * 0.8) * 0.004 * smoothstep(-0.2, 0.25, p.y);      // breathing, chest up
    if (seed > 0.975 && p.y > 0.32) {                              // flakes leave the hat brim and drift up
      float ph = fract(t * 0.06 + rnd.x * 7.0);
      p += (vec3(-0.15, 0.9, 0.25) + rnd * 0.35) * ph * ph * 0.7;
      flake = ph;
    }
    float k = clamp(uIntro * 1.9 - (0.6 - p.y) * 0.32 - seed * 0.5, 0.0, 1.0);
    k = 1.0 - pow(1.0 - k, 3.0);
    p = mix(p + rnd * vec3(1.8, 1.1, 1.4) + vec3(0.0, 0.35, 0.0), p, k);
    fade = k;
  }

  vec4 world = uModel * vec4(p, 1.0);
  vec4 view = uView * world;
  vec4 clip = uProj * view;
  vec2 sp = (clip.xy / clip.w * 0.5 + 0.5) * uRes;

  // cursor field: every trail sample pushes particles away and curls them a little
  vec2 push = vec2(0.0);
  float acc = 0.0;
  for (int i = 0; i < ${TRAIL}; i++) {
    vec4 tr = uTrail[i];
    if (tr.z < 0.002) continue;
    vec2 d = sp - tr.xy;
    float f = tr.z * exp(-dot(d, d) / (uRadius * uRadius));
    acc += f;
    push += d / (length(d) + 1.0) * f;
  }
  acc = min(acc, 1.5);
  if (acc > 0.001) {
    float amp = 0.2 + seed * 0.75;
    vec2 swirl = vec2(-push.y, push.x) * (seed - 0.5) * 1.8;
    float wpp = -view.z * uPxScale;
    view.xy += (push + swirl) * uRadius * wpp * amp * 0.6 + rnd.xy * acc * 0.025;
    view.z += rnd.z * acc * 0.15;
  }
  gl_Position = uProj * view;

  float sweepS = dot(world.xyz, normalize(vec3(0.85, 0.45, 0.2)));
  float band = exp(-pow((sweepS - uSweep) / 0.07, 2.0));

  if (uDust > 0.5) {
    vCol = mix(BLUE, VIOLET, seed) * (0.5 + acc) + ICE * band * 0.5;
    vA = (0.06 + seed * 0.14) * clamp(uIntro * 2.0, 0.0, 1.0);
    gl_PointSize = max(1.0, uSize * 0.9 / (-view.z * uPxScale));
    return;
  }

  vec3 wn = mat3(uModel) * n;
  float facing = (mat3(uView) * wn).z;
  float key = max(dot(wn, normalize(vec3(0.1, 0.55, 0.83))), 0.0);
  float warm = pow(max(dot(wn, normalize(vec3(0.9, -0.3, 0.3))), 0.0), 1.6);
  float rim = pow(1.0 - abs(facing), 3.0);
  float lit = pow(key, 2.0);
  vec3 col = mix(DEEP * 0.5, BLUE, lit) + ICE * pow(key, 5.0) * 0.6;
  col = mix(col, VIOLET, tint * 0.42);
  col += GOLD * warm * (0.25 + tint * 0.9);
  col += BLUE * rim * 0.25;
  col += ICE * band * 0.9;
  col = mix(col, mix(VIOLET * 1.3, GOLD * 1.2, seed), min(acc, 1.0) * 0.55);
  float a = mix(0.014, 0.27, smoothstep(-0.3, 0.4, facing)) * (0.12 + lit * 1.7 + warm * 0.5 + rim * 0.3) + band * 0.08 + acc * 0.05;
  vCol = col;
  vA = a * fade * (1.0 - flake);
  gl_PointSize = max(1.0, uSize * (0.55 + seed * 0.9) * (1.0 + acc * 0.4) / (-view.z * uPxScale));
}`;

const POINT_FS = `#version 300 es
precision mediump float;
in vec3 vCol;
in float vA;
out vec4 o;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c) * 4.0;
  if (d > 1.0) discard;
  o = vec4(vCol * vA * smoothstep(1.0, 0.3, d), 1.0);
}`;

const QUAD_VS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const BLUR_FS = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 o;
void main() {
  vec3 c = texture(uTex, vUv).rgb * 0.227;
  c += (texture(uTex, vUv + uDir * 1.385).rgb + texture(uTex, vUv - uDir * 1.385).rgb) * 0.316;
  c += (texture(uTex, vUv + uDir * 3.231).rgb + texture(uTex, vUv - uDir * 3.231).rgb) * 0.07;
  o = vec4(c, 1.0);
}`;

const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uHdr, uBloom;
uniform vec2 uRes, uGlow;
uniform float uTime, uIntro;
out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

// background: softly warped neutral cloud (the "waves" shader, black preset)
const float W_SEED = 37.0;              // 4984 mod 97
const vec3 W_C0 = vec3(0.090), W_C1 = vec3(0.165);   // #171717, #2a2a2a
const vec3 W_C2 = vec3(0.078), W_C3 = vec3(0.039);   // #141414, #0a0a0a
float wRand(vec2 p) { return fract(sin(dot(p, vec2(91.7, 263.5))) * 43758.17); }
float wNoise(vec2 p) {
  vec2 c = floor(p), l = fract(p), b = l * l * (3.0 - 2.0 * l);
  float a = wRand(c + W_SEED), bb = wRand(c + vec2(1.0, 0.0) + W_SEED);
  float cc = wRand(c + vec2(0.0, 1.0) + W_SEED), d = wRand(c + vec2(1.0, 1.0) + W_SEED);
  return mix(mix(a, bb, b.x), mix(cc, d, b.x), b.y);
}
float wFbm(vec2 p) {
  float v = 0.0, amp = 0.55;
  mat2 turn = mat2(0.78, -0.63, 0.63, 0.78);
  for (int i = 0; i < 5; i++) { v += wNoise(p) * amp; p = turn * p * 2.02 + vec2(5.3, -3.7); amp *= 0.48; }
  return v;
}
vec3 wPalette(float v) {
  float s = clamp(v, 0.0, 1.0) * 3.0;
  vec3 a = mix(W_C0, W_C1, smoothstep(0.0, 1.0, s));
  vec3 b = mix(W_C1, W_C2, smoothstep(1.0, 2.0, s));
  vec3 c = mix(W_C2, W_C3, smoothstep(2.0, 3.0, s));
  return s < 1.0 ? a : (s < 2.0 ? b : c);
}
vec3 waves(vec2 frag, vec2 res, float t) {
  vec2 uv = frag / res;
  vec2 p = (frag - 0.5 * res) / min(res.x, res.y) * 2.64;   // scale 1.32
  float cs = cos(3.3685), sn = sin(3.3685);
  p = mat2(cs, -sn, sn, cs) * p + vec2(-0.13, 0.05);
  p += 0.4 * vec2(sin(t * 0.23), cos(t * 0.19));             // drift
  vec2 np = p * 1.728;
  vec2 dist = vec2(wFbm(np * 0.72 + vec2(t * 0.035, W_SEED * 0.013)), wFbm(np * 0.69 + vec2(W_SEED * 0.017, -t * 0.028))) - 0.5;
  p += dist * 0.5632;                                       // 0.55 + warp * 2.2
  float cloud = wFbm(p * 0.88 + vec2(t * 0.025, -t * 0.018));
  float fine = wFbm(p * 1.82 - vec2(t * 0.014, t * 0.019));
  float tone = clamp(uv.y * 0.92 + (cloud - 0.5) * 0.7385 + (fine - 0.5) * 0.16, 0.0, 1.0);
  vec3 col = wPalette(tone);
  col = mix(col, W_C3, smoothstep(0.48, 0.88, cloud) * 0.49 * 0.16);
  col = (col - 0.5) * 1.077 + 0.5 + 0.07;                   // contrast, brightness
  col += (wRand(frag + vec2(W_SEED * 13.0, t * 59.0)) - 0.5) * 0.077;  // grain
  return clamp(col, 0.0, 1.0);
}
void main() {
  vec2 px = vUv * uRes;
  // background: deep ink with a cold halo behind the figure
  float g = length((px - uGlow) / uRes.y);
  vec3 bg = waves(px, uRes, uTime * -0.67);
  bg += vec3(0.035, 0.037, 0.045) * exp(-g * g * 5.0) * uIntro;   // faint halo behind the figure
  vec3 hdr = texture(uHdr, vUv).rgb * 1.15 + texture(uBloom, vUv).rgb * 0.5;
  vec3 c = bg + (1.0 - exp(-hdr));  // per-channel shoulder keeps dense areas blue instead of clipping to white
  c = pow(c, vec3(0.95));
  c += (hash(px + fract(uTime) * 91.0) - 0.5) / 180.0;  // dither against banding
  o = vec4(c, 1.0);
}`;

function compile(gl                        , vs        , fs        ) {
  const p = gl.createProgram() ;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]         ) {
    const s = gl.createShader(type) ;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader");
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link");
  const u                                              = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(p, i) .name.replace(/\[0\]$/, "");
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

// column-major 4x4 helpers
const mul = (a              , b              ) => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
};
const rotY = (a        ) => new Float32Array([Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1]);
const rotX = (a        ) => new Float32Array([1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1]);

                                                                                

async function initScene(canvas                   , opts                                                            ) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const half = !!gl.getExtension("EXT_color_buffer_float");

  const res = await fetch(opts.src);
  if (!res.ok) throw new Error(opts.src);
  const raw = atob((await res.text()).trim()), u8 = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
  const bin = u8.buffer;
  const total = bin.byteLength / 12;

  const points = compile(gl, POINT_VS, POINT_FS);
  const blur = compile(gl, QUAD_VS, BLUR_FS);
  const comp = compile(gl, QUAD_VS, COMPOSITE_FS);

  const figVao = gl.createVertexArray() ;
  gl.bindVertexArray(figVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, bin, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.SHORT, true, 12, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.BYTE, true, 12, 6);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.UNSIGNED_BYTE, true, 12, 9);

  const DUST = 1800;
  // ambient dust: x y z, tint (unused), seed
  const dust = new Float32Array(DUST * 5);
  for (let i = 0; i < DUST; i++) {
    dust.set([(Math.random() * 2 - 1) * 2.8, -1.7 + Math.random() * 2.8, -2 + Math.random() * 2.3, 0, Math.random()], i * 5);
  }
  const dustVao = gl.createVertexArray() ;
  gl.bindVertexArray(dustVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, dust, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 20, 12);
  gl.bindVertexArray(null);

  const makeTarget = (w        , h        , old         )         => {
    if (old) { gl.deleteFramebuffer(old.fb); gl.deleteTexture(old.tex); }
    const tex = gl.createTexture() ;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer() ;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fb, tex, w, h };
  };

  let W = 0, H = 0, dpr = 1, frame        = opts.layout(1, 1);
  let hdr        , b1        , b2        ;
  let proj = new Float32Array(16), view = new Float32Array(16), pxScale = 1;

  const resize = () => {
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = Math.max(1, Math.round(cw * dpr));
    H = Math.max(1, Math.round(ch * dpr));
    canvas.width = W;
    canvas.height = H;
    frame = opts.layout(cw, ch);
    frame.count = Math.min(frame.count, total);
    hdr = makeTarget(W, H, hdr);
    const bw = Math.max(1, W >> 2), bh = Math.max(1, H >> 2);
    b1 = makeTarget(bw, bh, b1);
    b2 = makeTarget(bw, bh, b2);
    const dist = frame.visH / (2 * Math.tan(FOV / 2));
    const ty = frame.topY - frame.visH / 2;
    const f = 1 / Math.tan(FOV / 2), aspect = W / H, near = 0.1, far = 20;
    proj = new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, -frame.shiftX, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
    view = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -ty, -dist, 1]);
    pxScale = (2 * Math.tan(FOV / 2)) / H;
  };
  resize();

  // cursor trail in drawing-buffer pixels, y up
  const trail = new Float32Array(TRAIL * 4);
  let head = 0, lastX = -1, lastY = -1, px = -1, py = -1, lastMove = -1e9, inside = false;
  const pointer = (x        , y        ) => {
    const r = canvas.getBoundingClientRect();
    px = (x - r.left) * dpr;
    py = H - (y - r.top) * dpr;
    lastMove = performance.now();
    inside = true;
  };
  const push = (x        , y        , s        ) => {
    head = (head + 1) % TRAIL;
    trail.set([x, y, s, 0], head * 4);
  };

  let mx = 0, my = 0, tmx = 0, tmy = 0;
  let intro = opts.reduced ? 1 : 0, tStart = 0, frames = 0, time = 0, prev = performance.now(), running = true, raf = 0;
  const t0 = performance.now();

  const draw = () => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - prev) / 1000);
    prev = now;
    if (!opts.reduced) time += dt;
    if (!tStart) tStart = now;
    intro = opts.reduced ? 1 : Math.min(1, (now - tStart) / 2600);
    frames++;

    // pointer: new samples while moving, a gentle presence while hovering still
    const idle = now - lastMove > 3200;
    if (!opts.reduced && idle) {
      // ghost pass so the effect shows without a mouse: sweep across the face every few seconds
      const ph = ((now - t0) / 1000) % 7;
      if (ph < 2.4) {
        const k = ph / 2.4;
        const fx = frame.shiftX * 0.5 + 0.5;
        px = (fx - 0.16 + k * 0.32) * W;
        py = H * (0.5 + Math.sin(k * Math.PI * 2) * 0.08);
        inside = true;
      } else inside = false;
    }
    const decay = Math.exp(-dt * 1.5);
    for (let i = 0; i < TRAIL; i++) trail[i * 4 + 2] *= decay;
    if (inside && px >= 0) {
      const sp = lastX < 0 ? 0 : Math.hypot(px - lastX, py - lastY) / dpr;
      if (sp > 1.5) push(px, py, Math.min(idle ? 0.55 : 1, 0.2 + sp * 0.035));
      else trail.set([px, py, Math.max(trail[head * 4 + 2], 0.22), 0], head * 4);
      lastX = px; lastY = py;
    }

    mx += (tmx - mx) * 0.04;
    my += (tmy - my) * 0.04;
    const model = mul(rotY(-0.18 + Math.sin(time * 0.17) * 0.05 + mx * 0.22), rotX(0.08 + my * 0.08));
    const sweep = -1.6 + ((time * 0.32) % 3.6) * 1.2; // light passes every ~11 s

    gl.bindFramebuffer(gl.FRAMEBUFFER, hdr.fb);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(points.p);
    const u = points.u;
    gl.uniformMatrix4fv(u.uModel, false, model);
    gl.uniformMatrix4fv(u.uView, false, view);
    gl.uniformMatrix4fv(u.uProj, false, proj);
    gl.uniform2f(u.uRes, W, H);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uIntro, intro);
    gl.uniform1f(u.uSize, frame.visH * 0.0023);
    gl.uniform1f(u.uSweep, sweep);
    gl.uniform1f(u.uPxScale, pxScale);
    gl.uniform1f(u.uRadius, Math.min(W, H) * 0.055 + 26 * dpr);
    gl.uniform4fv(u.uTrail, trail);
    gl.uniform1f(u.uDust, 0);
    gl.bindVertexArray(figVao);
    gl.drawArrays(gl.POINTS, 0, frame.count);
    gl.uniform1f(u.uDust, 1);
    gl.bindVertexArray(dustVao);
    gl.drawArrays(gl.POINTS, 0, DUST);
    gl.disable(gl.BLEND);

    // bloom: quarter-res separable blur of the particle buffer
    gl.useProgram(blur.p);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(blur.u.uTex, 0);
    const pass = (src        , dst        , dx        , dy        ) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
      gl.viewport(0, 0, dst.w, dst.h);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform2f(blur.u.uDir, dx / src.w, dy / src.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    pass(hdr, b1, 0, 0);
    pass(b1, b2, 1.6, 0);
    pass(b2, b1, 0, 1.6);
    pass(b1, b2, 3.2, 0);
    pass(b2, b1, 0, 3.2);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.useProgram(comp.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, hdr.tex);
    gl.uniform1i(comp.u.uHdr, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, b1.tex);
    gl.uniform1i(comp.u.uBloom, 1);
    gl.uniform2f(comp.u.uRes, W, H);
    gl.uniform2f(comp.u.uGlow, (frame.shiftX * 0.5 + 0.5) * W, H * 0.62);
    gl.uniform1f(comp.u.uTime, time);
    gl.uniform1f(comp.u.uIntro, intro);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (running && !opts.reduced) raf = requestAnimationFrame(draw);
  };

  addEventListener("pointermove", (e) => {
    pointer(e.clientX, e.clientY);
    tmx = (e.clientX / innerWidth) * 2 - 1;
    tmy = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { inside = false; lastX = -1; });
  addEventListener("resize", () => { resize(); if (opts.reduced) draw(); });
  let active = true;
  const wake = () => {
    running = !document.hidden && active;
    cancelAnimationFrame(raf);
    if (running && !opts.reduced) { prev = performance.now(); raf = requestAnimationFrame(draw); }
  };
  document.addEventListener("visibilitychange", wake);

  draw();
  opts.onReady?.();
  return { total, setActive: (on) => { active = on; wake(); }, stats: () => ({ frames, seconds: (performance.now() - tStart) / 1000 }) };
}

// ---- mount into the main menu ----
const startEl = document.getElementById("start");
const canvas = startEl && startEl.querySelector(".fig");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
// framing: on a wide screen the figure stands right of the text, on a phone between title and buttons
const menuLayout = (w, h) => {
  if (w / h >= 4 / 3) return { visH: 2.5, topY: 0.95, shiftX: 0.32, count: 150000 };
  return { visH: 5.4, topY: 2.05, shiftX: -0.06, count: 70000 };
};
if (canvas) {
  initScene(canvas, { layout: menuLayout, reduced: reducedMotion, src: "s/figura.txt" })
    .then((scene) => {
      if (!scene) { startEl.classList.add("no-fig"); return; }
      const sync = () => scene.setActive(!startEl.classList.contains("hidden"));
      new MutationObserver(sync).observe(startEl, { attributes: true, attributeFilter: ["class"] });
      sync();
    })
    .catch((e) => { console.warn("menu figure unavailable", e); startEl.classList.add("no-fig"); });
}
