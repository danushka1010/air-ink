// Small WebGL compositor for a MediaPipe face surface. All input points are
// normalized in their original image coordinates, without any selfie mirror.

const VERTEX = `
  attribute vec2 a_target;
  attribute vec2 a_uv;
  attribute float a_feather;
  varying mediump vec2 v_uv;
  varying mediump float v_feather;
  varying mediump vec2 v_pos;
  void main() {
    gl_Position = vec4(a_target.x * 2.0 - 1.0, 1.0 - a_target.y * 2.0, 0.0, 1.0);
    v_uv = a_uv;
    v_pos = a_target;
    v_feather = a_feather;
  }
`;
const FRAGMENT = `
  precision mediump float;
  uniform sampler2D u_photo;
  uniform sampler2D u_light;
  uniform vec2 u_sourceStep;
  uniform vec2 u_targetStep;
  uniform float u_relight;
  uniform float u_opacity;
  varying mediump vec2 v_uv;
  varying mediump vec2 v_pos;
  varying mediump float v_feather;
  const vec3 Y = vec3(.299,.587,.114);
  vec3 lowpass(sampler2D tex, vec2 uv, vec2 d) {
    return .16 * texture2D(tex, uv).rgb
      + .115 * (texture2D(tex, uv + vec2(d.x,0.)).rgb + texture2D(tex, uv - vec2(d.x,0.)).rgb
      + texture2D(tex, uv + vec2(0.,d.y)).rgb + texture2D(tex, uv - vec2(0.,d.y)).rgb)
      + .095 * (texture2D(tex, uv + d).rgb + texture2D(tex, uv - d).rgb
      + texture2D(tex, uv + vec2(d.x,-d.y)).rgb + texture2D(tex, uv + vec2(-d.x,d.y)).rgb);
  }
  void main() {
    vec4 base = texture2D(u_photo, v_uv);
    vec2 rim = min(v_uv, vec2(1.0) - v_uv);
    float feather = smoothstep(0.0, 1.0, v_feather);
    float alpha = base.a * u_opacity * feather * smoothstep(0.0, 0.012, min(rim.x, rim.y));
    vec3 color = base.rgb;
    if (u_relight > .5) {
      vec3 sourceLow = lowpass(u_photo, v_uv, u_sourceStep);
      vec3 liveLow = lowpass(u_light, v_pos, u_targetStep);
      float y = dot(base.rgb,Y), ys = dot(sourceLow,Y), yt = dot(liveLow,Y);
      float detail = y - ys;
      // The mask keeps fine portrait features, but no longer inherits the
      // original photo's broad shadows or its clipped specular highlights.
      float d = detail < 0.0 ? detail * .86 : detail / (1.0 + 3.5 * detail);
      float bright = smoothstep(.56,.96,y) * smoothstep(.04,.23,detail);
      d *= 1.0 - .3 * bright;
      float lightMix = mix(.97,.82,feather);
      float light = mix(ys,yt,lightMix) + d;
      vec3 sourceChroma = sourceLow - vec3(ys);
      vec3 liveChroma = liveLow - vec3(yt);
      vec3 detailChroma = base.rgb - vec3(y) - sourceChroma;
      vec3 chroma = mix(sourceChroma,liveChroma,mix(.96,.68,feather)) + detailChroma * .66;
      color = clamp(vec3(light) + chroma, 0.0, 1.0);
    }
    gl_FragColor = vec4(color * alpha, alpha);
  }
`;

function pair(edge) {
  return edge && [edge.start ?? edge[0], edge.end ?? edge[1]];
}

function validIndex(i, n) {
  return Number.isInteger(i) && i >= 0 && i < n;
}

/**
 * Canonical v0.10-series tessellation stores each triangle as three consecutive
 * connections. Verify that arrangement; a flat buffer of ready-made indices or
 * an unordered set of mesh edges is also accepted.
 */
export function triangleIndices(edges, count = 478) {
  if (!edges?.length || count < 3 || count > 65536) return new Uint16Array();
  if (typeof edges[0] === "number") {
    return edges.length % 3 === 0 && Array.from(edges).every(i => validIndex(i, count))
      ? Uint16Array.from(edges) : new Uint16Array();
  }
  const valid = p => p && validIndex(p[0], count) && validIndex(p[1], count) && p[0] !== p[1];
  const pairs = Array.from(edges, pair);
  let ordered = pairs.length % 3 === 0;
  const tris = [];
  if (ordered) {
    for (let i = 0; i < pairs.length; i += 3) {
      const a = pairs[i], b = pairs[i + 1], c = pairs[i + 2];
      if (!valid(a) || !valid(b) || !valid(c) || a[1] !== b[0] || b[1] !== c[0] || c[1] !== a[0]) {
        ordered = false;
        break;
      }
      tris.push(a[0], b[0], c[0]);
    }
    if (ordered) return Uint16Array.from(tris);
  }
  tris.length = 0;
  const adjacent = Array.from({length: count}, () => new Set());
  for (const p of pairs) {
    if (!valid(p)) continue;
    const [a, b] = p;
    adjacent[a].add(b);
    adjacent[b].add(a);
  }
  for (let a = 0; a < count; a++) {
    for (const b of adjacent[a]) {
      if (b <= a) continue;
      for (const c of adjacent[b]) if (c > b && adjacent[a].has(c)) tris.push(a, b, c);
    }
  }
  // A separating three-cycle may surround multiple real faces while sharing
  // a side with each of its neighbors. In a manifold mesh its three sides
  // will all be over-subscribed by clique enumeration; discard that cycle.
  const usage = new Map();
  function sides(i) {
    const a = tris[i], b = tris[i + 1], c = tris[i + 2];
    return [edgeKey(a, b), edgeKey(b, c), edgeKey(c, a)];
  }
  for (let i = 0; i < tris.length; i += 3) {
    for (const k of sides(i)) usage.set(k, (usage.get(k) || 0) + 1);
  }
  const out = [];
  for (let i = 0; i < tris.length; i += 3) {
    if (!sides(i).every(k => usage.get(k) > 2)) out.push(tris[i], tris[i + 1], tris[i + 2]);
  }
  return Uint16Array.from(out);
}

function segmentDistance2(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, ex = px - ax, ey = py - ay;
  const t = Math.max(0, Math.min(1, (dx * ex + dy * ey) / (dx * dx + dy * dy || 1)));
  return (ex - t * dx) ** 2 + (ey - t * dy) ** 2;
}

function edgeKey(a, b) {
  return Math.min(a, b) * 65536 + Math.max(a, b);
}

function boundaryFrom(indices) {
  const edges = new Map();
  function add(a, b) {
    const k = edgeKey(a, b);
    const item = edges.get(k);
    if (item) item[2]++;
    else edges.set(k, [a, b, 1]);
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    add(a, b); add(b, c); add(c, a);
  }
  return Array.from(edges.values()).filter(i => i[2] === 1);
}

function outlinePairs(oval, boundary, points) {
  let contour = oval && Array.from(oval);
  if (contour?.length && typeof contour[0] === "number") {
    const ids = contour;
    contour = ids.map((a, i) => [a, ids[(i + 1) % ids.length]]);
  } else if (contour?.length) {
    contour = contour.map(pair);
  } else {
    // For unknown geometry, a topological boundary is still safe to feather.
    contour = boundary;
  }
  return contour.filter(p => p && p[0] !== p[1] &&
    validIndex(p[0], points.length) && validIndex(p[1], points.length));
}

export function buildSource(points, edges, oval, aspect = 1) {
  const count = points?.length ?? 0;
  if (!count || !Array.from(points).every(p => p && Number.isFinite(p.x) && Number.isFinite(p.y))) {
    throw new Error("Не удалось получить контур лица на фото.");
  }
  const indices = triangleIndices(edges, count);
  if (!indices.length) throw new Error("Не удалось собрать сетку для лица.");
  const boundary = boundaryFrom(indices);
  const outer = outlinePairs(oval, boundary, points);
  const keys = new Set(outer.map(([a, b]) => edgeKey(a, b)));
  const inner = boundary.filter(([a, b]) => !keys.has(edgeKey(a, b)));
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const px = points.map(p => p.x * ratio);
  const py = points.map(p => p.y);
  const limits = [...new Set(outer.flatMap(([a, b]) => [a, b]))];
  const xs = limits.map(i => px[i]), ys = limits.map(i => py[i]);
  const scale = Math.max(0.02, Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)));
  const ovalWidth = 0.143 * scale;
  const holeWidth = 0.024 * scale;
  const staticVertices = new Float32Array(count * 3);
  function feather(p, list, width) {
    let d2 = width * width;
    for (const [a, b] of list) {
      d2 = Math.min(d2, segmentDistance2(px[p], py[p], px[a], py[a], px[b], py[b]));
    }
    return Math.sqrt(d2) / width;
  }
  for (let i = 0; i < count; i++) {
    const off = i * 3;
    staticVertices[off] = points[i].x;
    staticVertices[off + 1] = points[i].y;
    // The canonical mesh has holes for the live eyes and mouth. Apply a narrow
    // second transition there, rather than leaving sharp cut-out edges.
    staticVertices[off + 2] = Math.min(feather(i, outer, ovalWidth), feather(i, inner, holeWidth));
  }
  return {indices, staticVertices, count, requiredCount: 1 + indices.reduce((m, i) => Math.max(m, i), 0)};
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Не удалось запустить графику WebGL.");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  const detail = gl.getShaderInfoLog(shader);
  gl.deleteShader(shader);
  throw new Error("Не удалось запустить графику WebGL: " + detail);
}

function pipeline(gl) {
  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const detail = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error("Не удалось запустить графику WebGL: " + detail);
  }
  const out = {
    program,
    mesh: gl.createBuffer(), uv: gl.createBuffer(), target: gl.createBuffer(), photo: gl.createTexture(), light: gl.createTexture(),
    uvLoc: gl.getAttribLocation(program, "a_uv"),
    targetLoc: gl.getAttribLocation(program, "a_target"),
    featherLoc: gl.getAttribLocation(program, "a_feather"),
    opacityLoc: gl.getUniformLocation(program, "u_opacity"),
    relightLoc: gl.getUniformLocation(program, "u_relight"),
    sourceStep: gl.getUniformLocation(program, "u_sourceStep"),
    targetStep: gl.getUniformLocation(program, "u_targetStep"),
  };
  gl.useProgram(program);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, out.photo);
  gl.uniform1i(gl.getUniformLocation(program, "u_photo"), 0);
  [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
  [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR));
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, out.light);
  gl.uniform1i(gl.getUniformLocation(program, "u_light"), 1);
  [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
  [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR));
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0,0,0,255]));
  gl.activeTexture(gl.TEXTURE0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.clearColor(0, 0, 0, 0);
  return out;
}

export function createMesh() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const opts = {alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false};
  const gl = canvas.getContext("webgl", opts) || canvas.getContext("experimental-webgl", opts);
  if (!gl) throw new Error("Для примерки лица нужен браузер с WebGL.");
  const small = document.createElement("canvas");
  const lighting = small.getContext("2d", {alpha:false});
  let gpu = pipeline(gl), source = null, target = null, photo = null, lost = false;

  function clear() {
    if (!lost && !gl.isContextLost()) gl.clear(gl.COLOR_BUFFER_BIT);
  }

  function upload(image, data) {
    gl.bindTexture(gl.TEXTURE_2D, gpu.photo);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    const error = gl.getError();
    if (error !== gl.NO_ERROR) throw new Error("Не удалось загрузить фото для примерки.");
    gl.bindBuffer(gl.ARRAY_BUFFER, gpu.uv);
    gl.bufferData(gl.ARRAY_BUFFER, data.staticVertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(gpu.uvLoc);
    gl.vertexAttribPointer(gpu.uvLoc, 2, gl.FLOAT, false, 12, 0);
    gl.enableVertexAttribArray(gpu.featherLoc);
    gl.vertexAttribPointer(gpu.featherLoc, 1, gl.FLOAT, false, 12, 8);
    gl.bindBuffer(gl.ARRAY_BUFFER, gpu.target);
    gl.bufferData(gl.ARRAY_BUFFER, target.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(gpu.targetLoc);
    gl.vertexAttribPointer(gpu.targetLoc, 2, gl.FLOAT, false, 8, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpu.mesh);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
  }

  function setSource(image, sourceLandmarks, edges, oval) {
    if (!image) {
      source = target = photo = null;
      if (!lost && !gl.isContextLost()) {
        gl.bindTexture(gl.TEXTURE_2D, gpu.photo);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      }
      clear();
      return false;
    }
    const w = image.naturalWidth || image.videoWidth || image.width;
    const h = image.naturalHeight || image.videoHeight || image.height;
    if (!(w > 0 && h > 0)) throw new Error("Фото ещё загружается.");
    const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (limit && (w > limit || h > limit)) throw new Error("Слишком большое фото для графики браузера.");
    const data = buildSource(sourceLandmarks, edges, oval, w / h);
    data.step = faceStep(sourceLandmarks, w / h);
    const prevTarget = target;
    target = new Float32Array(data.count * 2);
    try {
      if (!lost && !gl.isContextLost()) upload(image, data);
    } catch (err) {
      target = prevTarget;
      throw err;
    }
    source = data;
    photo = image;
    clear();
    return true;
  }

  function faceStep(p, aspect) {
    const width = Math.hypot((p[454].x-p[234].x)*aspect,p[454].y-p[234].y);
    const r = Math.min(.18, Math.max(.018, width * .092));
    return [r / aspect, r];
  }

  function draw(targetLandmarks, width, height, opacity = 1, liveFrame = null, relight = true) {
    if (lost || gl.isContextLost()) return false;
    const w = Math.round(width), h = Math.round(height);
    if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1) return false;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    gl.viewport(0, 0, w, h);
    clear();
    if (!source || !targetLandmarks || targetLandmarks.length < source.requiredCount || !(opacity > 0)) return false;
    for (let i = 0; i < source.requiredCount; i++) {
      const p = targetLandmarks[i];
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
      target[i * 2] = p.x;
      target[i * 2 + 1] = p.y;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gpu.target);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, target);
    const blend = Boolean(liveFrame && lighting && relight);
    gl.uniform1f(gpu.relightLoc, Number(blend));
    if (blend) {
      const ratio = Math.min(1,256 / Math.max(w,h));
      const sw = Math.max(1,Math.round(w*ratio)), sh = Math.max(1,Math.round(h*ratio));
      if (small.width !== sw || small.height !== sh) { small.width = sw; small.height = sh; }
      lighting.drawImage(liveFrame,0,0,sw,sh);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, gpu.light);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,small);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform2fv(gpu.sourceStep, source.step);
      gl.uniform2fv(gpu.targetStep, faceStep(targetLandmarks, w/h));
    }
    gl.uniform1f(gpu.opacityLoc, Math.min(opacity, 1));
    gl.drawElements(gl.TRIANGLES, source.indices.length, gl.UNSIGNED_SHORT, 0);
    return true;
  }

  canvas.addEventListener("webglcontextlost", e => {e.preventDefault(); lost = true;});
  canvas.addEventListener("webglcontextrestored", () => {
    try {
      gpu = pipeline(gl);
      if (source) upload(photo, source);
      lost = false;
    } catch {
      lost = true;
    }
  });

  return {canvas, setSource, draw, clear};
}
