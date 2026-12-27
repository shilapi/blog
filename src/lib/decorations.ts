const vertex = `#version 300 es
layout(location=0) in vec3 xyz;
layout(location=1) in vec4 material;
uniform float time;
uniform vec2 tilt;
uniform vec2 viewport;
uniform vec3 placement[3];
out vec3 color;
out vec3 position;
out vec3 local;
flat out int part;
mat2 rotate(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
void main(){
  vec3 p=xyz*.001;
  local=p;
  color=material.rgb/255.;
  part=int(material.a);
  int id=part==4?1:part-1;
  vec3 anchor=placement[id];
  float phase=time*.69+float(id)*2.;
  float yaw=.42+tilt.x*.24+.08*sin(phase);
  float pitch=.25+tilt.y*.13;
  float roll=.08*cos(phase);
  if(id==0){
    color*=vec3(1.16,1.21,1.2);
    p-=vec3(1.73,1.865,-1.1);
    p.z+=.18*sin(4.*p.x-time*2.4);
    p.y+=.06*cos(4.*p.x-time*2.4);
    yaw-=.58;roll+=.18;
  }else if(id==1){
    p-=vec3(.62,.215,0.);
    // The nose points along -X. Positive Y rotation turns it toward +Z (viewer).
    yaw=radians(30.+20.*time);
    pitch=0.;
    roll=0.;
  }else{
    p-=vec3(-1.46,-.24,.46);
    roll+=.13;
  }
  mat3 pose=mat3(1.);
  for(int i=0;i<3;i++){
    pose[i].xz=rotate(-yaw)*pose[i].xz;
    pose[i].yz=rotate(pitch)*pose[i].yz;
    pose[i].xy=rotate(roll)*pose[i].xy;
  }
  position=pose*p;
  vec2 drift=id==1?vec2(0.):vec2(.06*cos(phase),.1*sin(phase));
  vec2 screen=anchor.xy+(position.xy+drift)*anchor.z;
  gl_Position=vec4(screen*2./viewport-1.,-position.z*.22,1.);
}`;
const fragment = `#version 300 es
precision highp float;
in vec3 color;
in vec3 position;
in vec3 local;
flat in int part;
out vec4 pixel;
float noise(vec3 p){
  vec3 v=fract(floor(p)*vec3(.1031,.11369,.13787));
  v+=dot(v,v.yzx+19.19);
  return fract((v.x+v.y)*v.z)-.5;
}
float dotMask(vec2 p,float r){return 1.-smoothstep(r-.009,r+.009,length(p));}
vec3 plush(vec3 p){
  vec3 blue=vec3(.265,.486,.615);
  vec3 cream=vec3(1.,.985,.958);
  if(part==4)return blue*.91;
  float arc=atan(abs(p.z),.03-p.x);
  float seam=-.045-.159*smoothstep(-1.2,.18,p.x)+.251*smoothstep(.28,2.17,p.x);
  vec3 cloth=mix(cream,blue,max(smoothstep(seam-.008,seam+.008,p.y),smoothstep(1.25,1.74,p.x)));
  // The little pink mouth sits entirely within the white underside.
  float lip=-.171-.113*smoothstep(0.,.72,arc);
  float width=.041*(1.-smoothstep(.54,.81,arc));
  float dy=p.y-lip;
  if(arc<.81 && abs(dy)<width){
    cloth=vec3(1.,.689,.648);
    float tooth=abs(fract(arc*7.+.5)-.5);
    if(arc<.67 && dy>width-.045+.102*tooth)cloth=cream;
  }
  vec2 eye=p.xy-vec2(-.736,.003);
  eye.y=(eye.y+eye.x*.12)*1.56;
  cloth=mix(cloth,vec3(.63,.293,.207),dotMask(eye,.09));
  cloth=mix(cloth,vec3(.078,.064,.099),dotMask(eye,.077));
  cloth=mix(cloth,cream,dotMask(eye-vec2(.026,.014),.021));
  for(int i=0;i<5;i++){
    vec2 q=p.xy-vec2(-.325+.088*float(i),.03-.016*float(i));
    float stitch=abs(q.x-.37*q.y+.7*q.y*q.y);
    cloth*=1.-.5*(1.-smoothstep(.003,.014,stitch))*(1.-smoothstep(.125-.013*float(i),.152-.013*float(i),abs(q.y)));
  }
  return cloth;
}
void main(){
  vec3 n=normalize(cross(dFdx(position),dFdy(position)));
  bool fabric=part==2||part==4;
  vec3 base=color;
  if(fabric) base=plush(local);
  float key=max(0.,dot(n,normalize(vec3(-.6,.81,.45))));
  float rim=max(0.,dot(n,normalize(vec3(.88,.55,-.33))));
  vec3 ambient=mix(vec3(.66,.59,.64),vec3(.71,.67,.76),.5+.5*n.y);
  vec3 lamp=vec3(1.,.735,.43);
  vec3 lit=base*(ambient+key*vec3(.53,.424,.29))+lamp*(.09*key*key+.68*rim*rim);
  if(fabric){
    float edge=pow(1.-clamp(n.z,0.,1.),3.);
    lit+=vec3(.14,.16,.17)*edge;
    lit=mix(lit,base*(.84+.38*n.y+.19*key),.55);
    lit+=.14*smoothstep(.8,.98,base.r);
    // Short brushed fibers stay attached to the cloth as the shark spins.
    vec3 nap=vec3(local.x,local.y+.32*local.x,local.z);
    float fibers=noise(nap*vec3(22.,66.,52.))+.55*noise(local*87.);
    float pile=smoothstep(.12,.24,base.r)*(1.-.65*smoothstep(.52,.91,base.r));
    float fuzz=1.-clamp(n.z,0.,1.);
    lit+=pile*(.105*fibers+vec3(.11,.12,.13)*fuzz*fuzz*(1.+fibers));
  }else if(part==3){
    lit+=noise(local*61.)*.02;
  }
  // Warm highlights and plum shadows shared across all three materials.
  float value=dot(lit,vec3(.25,.62,.13));
  lit=mix(lit,vec3(value),.14);
  lit=lit*vec3(.96,.885,.87)+vec3(.074,.034,.105)*(1.-clamp(value,0.,1.));
  pixel=vec4(lit,1.);
}`;

export async function renderDecorations(canvas: HTMLCanvasElement) {
  const home = document.body.classList.contains("landing");
  let visible = false;
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  if (!gl) return;
  const response = await fetch("/winter.bin");
  if (!response.ok) throw Error("Unable to load winter model");
  const bytes = await response.arrayBuffer();
  function upload() {
    if (!gl) return;
    const program = gl.createProgram()!;
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program) ?? "Shader error");
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 3, gl.SHORT, false, 10, 0);
    gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, false, 10, 6);
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.enable(gl.DEPTH_TEST);
    return {
      viewport: gl.getUniformLocation(program, "viewport"),
      placement: gl.getUniformLocation(program, "placement[0]"),
      time: gl.getUniformLocation(program, "time"),
      tilt: gl.getUniformLocation(program, "tilt"),
    };
  }
  let uniforms = upload()!;
  let x = 0,
    y = 0,
    targetX = 0,
    targetY = 0,
    elapsed = 0,
    last = 0,
    timer = 0;
  document.body.addEventListener("pointermove", (e) => {
    targetX = (e.clientX / window.innerWidth) * 2 - 1;
    targetY = (e.clientY / window.innerHeight) * 2 - 1;
  });
  document.body.addEventListener("pointerleave", () => {
    targetX = targetY = 0;
  });
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function draw() {
    if (!gl) return;
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(uniforms.time, elapsed);
    gl.uniform2f(uniforms.tilt, x, y);
    gl.drawArrays(gl.TRIANGLES, 0, bytes.byteLength / 10);
  }
  function tick() {
    const now = performance.now();
    elapsed += Math.min(100, now - last) * 0.001;
    last = now;
    x += (targetX - x) * 0.14;
    y += (targetY - y) * 0.14;
    draw();
    timer = window.setTimeout(tick, 1000 / 24);
  }
  function sync() {
    clearTimeout(timer);
    if (document.hidden || !visible || gl?.isContextLost()) return;
    if (reduced.matches) return draw();
    last = performance.now();
    tick();
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(canvas);
  reduced.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    sync();
  });

  // Keep the anchors in CSS pixels so they follow the actual link groups.
  function layout() {
    if (!gl || gl.isContextLost()) return;
    const { width: w, height: h, top } = canvas.getBoundingClientRect();
    if (!w || !h) return;
    const density = Math.min(
      devicePixelRatio,
      1.5,
      Math.sqrt(1500000 / (w * h)),
    );
    canvas.width = Math.round(w * density);
    canvas.height = Math.round(h * density);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uniforms.viewport, w, h);
    if (!home) {
      // Archive header uses only the shark. Collapse the other models.
      gl.uniform3fv(uniforms.placement, [
        0,
        0,
        0,
        w * 0.5,
        h * 0.48,
        w * 0.21,
        0,
        0,
        0,
      ]);
      sync();
      return;
    }
    const main = document.querySelector("main")!.getBoundingClientRect();
    const section = (id: string) =>
      document.getElementById(id)!.getBoundingClientRect().top - top;
    const mobile = w <= 700;
    const gutter = main.left / 2;
    gl.uniform3fv(
      uniforms.placement,
      mobile
        ? [
            main.right - 53,
            h - section("services") - 5,
            40,
            w * 0.49,
            h - 71,
            30,
            main.right - 48,
            h - section("projects") + 6,
            26,
          ]
        : [
            main.right + Math.min(124, gutter),
            h - section("services") + 22,
            Math.min(78, gutter * 0.6),
            main.right - Math.min(25, w * 0.02),
            h - section("localhost") * 0.53,
            Math.min(59, w * 0.043),
            main.left - Math.min(140, gutter),
            h - section("projects") + 48,
            Math.min(68, gutter * 0.57),
          ],
    );
    sync();
  }
  new ResizeObserver(layout).observe(canvas);
  canvas.addEventListener("webglcontextrestored", () => {
    uniforms = upload()!;
    layout();
  });
}
