import {
  GlyphAtlas,
  LuminanceCharacterMap,
  calculateTextureMetrics,
} from "@sister.software/asciify";
import { sharkMesh } from "./shark";

const vertex = `#version 300 es
layout(location=0) in vec4 vertex;
uniform float yaw;
out vec3 local;
out vec3 position;
flat out float fin;
mat2 rotate(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
void main() {
  local=vertex.xyz;
  fin=vertex.w;
  vec3 p=local-vec3(.62,.26,0.);
  p.xz=rotate(-yaw)*p.xz;
  p.yz=rotate(-.13)*p.yz;
  position=p;
  gl_Position=vec4(p.x/2., p.y/1.2, -p.z/3., 1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 local;
in vec3 position;
flat in float fin;
out vec4 pixel;
void main() {
  vec3 p=local;
  vec3 n=normalize(cross(dFdx(position),dFdy(position)));
  float key=max(0.,dot(n,normalize(vec3(-.6,.81,.45))));
  float rim=max(0.,dot(n,normalize(vec3(.88,.55,-.33))));
  float shade=.39+.12*n.y+.42*key+.38*rim;
  vec3 blue=vec3(.265,.486,.615);
  vec3 cream=vec3(1.,.985,.958);
  vec3 material=fin>.5 ? blue*.91 : blue;
  if(fin<.5) {
    float seam=-.045-.159*smoothstep(-1.2,.18,p.x)+.251*smoothstep(.28,2.17,p.x);
    if(p.y<seam && p.x<1.5) material=cream;

    float arc=atan(abs(p.z),.03-p.x);
    float lip=-.171-.113*smoothstep(0.,.72,arc);
    float width=.064*(1.-smoothstep(.54,.81,arc));
    float dy=p.y-lip;
    if(abs(dy)<width) {
      float tooth=abs(fract(arc*7.+.5)-.5);
      if(arc>.67 || dy<width-.045+.102*tooth) material=vec3(1.,.689,.648);
    }
    vec2 eye=p.xy-vec2(-.736,.003);
    eye.y=(eye.y+eye.x*.12)*1.56;
    if(length(eye)<.104) {
      material=length(eye)<.077 ? vec3(.078,.064,.099) : vec3(.63,.293,.207);
    }
    if(length(eye-vec2(.026,.014))<.034) material=cream;
    for(int i=0;i<5;i++){
      vec2 q=p.xy-vec2(-.325+.088*float(i),.03-.016*float(i));
      if(abs(q.x-.37*q.y+.7*q.y*q.y)<.014 && abs(q.y)<.15-.013*float(i))
        material=blue*.15;
    }
  }
  // RG = RGB565 material, B = illumination, A = independent coverage.
  uvec3 rgb=uvec3(round(material*vec3(31.,63.,31.)));
  uint color=(rgb.r<<11u) | (rgb.g<<5u) | rgb.b;
  pixel=vec4(float(color>>8u)/255.,float(color&255u)/255.,shade,1.);
}`;

const screen = `#version 300 es
void main() {
  vec2 corner=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
  gl_Position=vec4(corner*2.-1.,0.,1.);
}`;

const characters = `#version 300 es
precision highp float;
uniform sampler2D cells;
uniform sampler2D glyphs;
uniform float slots;
uniform float cellSize;
uniform vec3 accent;
out vec4 pixel;
void main() {
  vec2 grid=gl_FragCoord.xy/cellSize;
  vec4 cell=texelFetch(cells,ivec2(grid),0);
  // Recover albedo independently of illumination and coverage.
  uvec2 bytes=uvec2(round(cell.rg*255.));
  uint color=(bytes.x<<8u) | bytes.y;
  vec3 rgb=vec3(color>>11u,(color>>5u)&63u,color&31u)/vec3(31.,63.,31.);
  float luminance=dot(rgb,vec3(.2126,.7152,.0722));
  // Keep pale fabric dense even in shadow, with more contrast on the blue back.
  float tone=smoothstep(.08,.96,luminance)*mix(.72,1.08,cell.b);
  float slot=floor(clamp(tone,0.,1.)*(slots-1.)+.5);
  vec2 uv=vec2((slot+fract(grid.x))/slots,1.-fract(grid.y));
  float coverage=texture(glyphs,uv).a*cell.a;
  // The salmon fabric is the only bright red material. Teeth use cream.
  bool mouth=rgb.r>.95 && rgb.g<.8;
  vec3 muted=vec3(170.,160.,193.)/255.;
  vec3 ink=rgb.b>rgb.r ? mix(muted,accent,.56) : muted;
  if(mouth) ink=vec3(173.,131.,157.)/255.;
  pixel=vec4(ink*coverage,coverage);
}`;

function link(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? "Shark shader failed");
  return program;
}

function setup(gl: WebGL2RenderingContext) {
  const program = link(gl, vertex, fragment);
  const print = link(gl, screen, characters);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const mesh = sharkMesh();
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);
  const yaw = gl.getUniformLocation(program, "yaw");

  // Each character occupies one texel in the model pass.
  const columnCount = 80;
  const cellSize = gl.drawingBufferWidth / columnCount;
  const rowCount = Math.round(gl.drawingBufferHeight / cellSize);
  gl.disable(gl.DITHER);
  const map = new LuminanceCharacterMap(".:;+ixzoX#8@", 0);
  const atlas = new GlyphAtlas(
    map,
    calculateTextureMetrics(12, 2),
    "Menlo, monospace",
  );
  const glyphs = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, glyphs);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    atlas.canvas,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.useProgram(print);
  const accent = getComputedStyle(gl.canvas as HTMLCanvasElement)
    .getPropertyValue("--accent")
    .trim();
  const color = Number.parseInt(accent.slice(1), 16);
  gl.uniform3f(
    gl.getUniformLocation(print, "accent"),
    (color >> 16) / 255,
    ((color >> 8) & 255) / 255,
    (color & 255) / 255,
  );
  gl.uniform1i(gl.getUniformLocation(print, "glyphs"), 1);
  gl.uniform1f(gl.getUniformLocation(print, "slots"), atlas.slotCount);
  gl.uniform1f(gl.getUniformLocation(print, "cellSize"), cellSize);
  gl.activeTexture(gl.TEXTURE0);
  const texture = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, columnCount, rowCount);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  const depth = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorage(
    gl.RENDERBUFFER,
    gl.DEPTH_COMPONENT16,
    columnCount,
    rowCount,
  );
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    texture,
    0,
  );
  gl.framebufferRenderbuffer(
    gl.FRAMEBUFFER,
    gl.DEPTH_ATTACHMENT,
    gl.RENDERBUFFER,
    depth,
  );

  return {
    draw(angle: number) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, columnCount, rowCount);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform1f(yaw, angle);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 4);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.DEPTH_TEST);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.useProgram(print);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteTexture(glyphs);
      gl.deleteProgram(print);
      gl.deleteFramebuffer(target);
      gl.deleteRenderbuffer(depth);
      gl.deleteTexture(texture);
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

export function renderShark(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("webgl2", {
    antialias: false,
    powerPreference: "low-power",
  });
  if (!context) return;
  const gl = context;
  let renderer = setup(gl);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let visible = false;
  let frame = 0;
  const initialAngle = 0.54;
  let angle = initialAngle;
  let last = 0;
  function draw(now: number) {
    if (now - last >= 1000 / 30 - 1 || !last) {
      if (last) angle += ((now - last) * Math.PI) / 9000;
      last = now;
      renderer.draw(angle);
    }
    if (!motion.matches) frame = requestAnimationFrame(draw);
  }
  function sync() {
    cancelAnimationFrame(frame);
    last = 0;
    if (motion.matches) angle = initialAngle;
    if (visible && !document.hidden && !gl.isContextLost())
      draw(performance.now());
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(canvas);
  motion.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  function lost(event: Event) {
    event.preventDefault();
    sync();
  }
  function restored() {
    renderer = setup(gl);
    sync();
  }
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", restored);
  return () => {
    canvas.removeEventListener("webglcontextlost", lost);
    canvas.removeEventListener("webglcontextrestored", restored);
    renderer.dispose();
    cancelAnimationFrame(frame);
    observer.disconnect();
    motion.removeEventListener("change", sync);
    document.removeEventListener("visibilitychange", sync);
  };
}
