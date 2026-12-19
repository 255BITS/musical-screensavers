import { columns, rows } from './inlay.js';
import { facets } from './contour.js';
import { vertices } from './nibs.js';

// Keep this layer in the trusted player. No album art, text or glyph
// geometry crosses the iframe boundary. Only the generated vertex table
// changes with a new line. A path texture changes on entrance and exit.
const points = `#version 300 es
precision highp float;
layout(location=0) in vec4 grain;
layout(location=1) in vec4 nib;
layout(location=2) in vec4 stroke;
layout(location=3) in float run;
uniform highp sampler2D flight,loads;
uniform vec4 stage,base,axes,life,accent,sound,hand,pen[18],curve[27];
uniform float reveal[9];
uniform vec4 surface[${2 * columns * rows}];
uniform vec3 first,second;
out vec4 pigment;
out vec3 ellipse;
const float tau=6.283185307;
float turnAtEdge(float p,float extent,float margin){
  float d=max(0.,margin-min(p,extent-p));
  return sign(.5*extent-p)*d*d/(d+margin);
}
void main(){
  vec2 home=base.z*grain.xy;
  float u=clamp(home.x/base.w,0.,1.);
  float seed=grain.z,h=grain.w;
  int j=min(7,int(8.*u));
  float f=smoothstep(0.,1.,8.*u-float(j));
  vec4 a=mix(pen[2*j],pen[2*j+2],f);
  vec4 b=mix(pen[2*j+1],pen[2*j+3],f);
  float q=8.*u-float(j);
  vec4 form=mix(curve[3*j],curve[3*j+3],q);
  vec4 hue=mix(curve[3*j+1],curve[3*j+4],q);
  vec4 keyLight=mix(curve[3*j+2],curve[3*j+5],q);
  float tap=mix(reveal[j],reveal[j+1],f);
  float wait=life.z>1.5?abs(2.*u-1.):life.z>0.5?1.-u:u;
  int id=int(run);
  vec4 pivot=life.x>0.5?texelFetch(loads,ivec2(0,id),0):vec4(0.,0.,1.,0.);
  float lag=0.145*(h-0.43)+0.041*b.x+0.024*stroke.y;
  float gathered=pivot.z-4.*pivot.z*(1.-pivot.z)*lag;
  if(gathered<=0.){
    gl_Position=vec4(2.,2.,0.,1.);
    gl_PointSize=1.;
    return;
  }
  float em=stage.w,t=sound.x;
  float order=accent.z>1.5?abs(2.*u-1.):accent.z>0.5?1.-u:u;
  float crest=accent.x*(1.-smoothstep(0.,1.,4.1*abs(order-accent.y)));
  float shine=0.5+0.5*sin(2.16*t+seed*13.1+5.2*u+stroke.y+b.z);
  float ripple=sin(1.98*t-5.36*u+b.x);
  float angle=seed*tau+1.1*t+2.42*stroke.z;
  float dust=smoothstep(0.84,1.,shine)*smoothstep(0.816,1.,h)*(0.56+0.24*stroke.y+0.35*sound.z+keyLight.w);
  vec2 pos=base.xy+home;
  pos.x+=-form.z*home.y+em*(0.022*cos(1.51*t+3.75*u)+0.004*cos(angle)+dust*(0.104*nib.x+0.086*cos(angle)));
  pos.y+=form.x*em+form.y*home.y+hand.x*(u-0.5)+hand.y*(4.*u*(1.-u)-0.48)+em*(0.048*b.y-0.055*a.y+
    (0.035+0.037*sound.y)*ripple+0.018*sin(1.1*t+4.72*u)+0.004*sin(angle)
    -0.091*crest+dust*(0.16*nib.y-0.14-0.08*h));
  vec4 path=vec4(0.),flame=vec4(0.);
  float bonded=0., transmission=1.;
  if(gathered<1.){
    vec4 rotor=texelFetch(loads,ivec2(1,id),0);
    vec4 center=texelFetch(loads,ivec2(2,id),0);
    vec2 origin=texelFetch(loads,ivec2(3,id),0).xy;
    vec2 local=pos-pivot.xy;
    vec2 rigid=center.xy+vec2(dot(rotor.xy,local),dot(rotor.zw,local));
    float grip=smoothstep(0.,1.,4.6*(0.85+0.19*pivot.w-h));
    bonded=grip*smoothstep(0.,1.,(pivot.z-0.09)*2.86);
    int lane=min(4,int((0.38*wait+0.62*seed)*5.));
    float s=gathered*24.;
    int i=25*lane+min(23,int(s));
    path=mix(texelFetch(flight,ivec2(0,i),0),texelFetch(flight,ivec2(0,i+1),0),fract(s));
    flame=mix(texelFetch(flight,ivec2(1,i),0),texelFetch(flight,ivec2(1,i+1),0),fract(s));
    float turn=3.8*flame.z+t*1.32+tau*(seed+0.72*gathered);
    if(accent.w>0.5){
      // Same contact, drag and transmission as peel() in release.js.
      vec4 plane=texelFetch(loads,ivec2(2,id+int(life.w)),0);
      vec4 velocity=texelFetch(loads,ivec2(3,id+int(life.w)),0);
      vec2 axis=plane.xy;
      float contact=plane.z+clamp(dot((rigid-center.xy)/em,axis),-.65,.65)
        +.14*(h-.5)+.065*dot(nib.xy,axis);
      float age=clamp((contact+.09)*1.08,0.,1.);
      float loose=smoothstep(0.,1.,age*3.08);
      float gain=age*loose;
      float lateral=.32*path.x+velocity.z+(.06+.21*h)*sin(turn);
      float scatter=.27*path.y+(.06+.2*h)*cos(turn);
      float drag=.31+.4*h+.27*seed;
      pos=rigid+em*gain*(drag*velocity.xy+vec2(-axis.y,axis.x)*lateral+
        scatter*axis+.23*nib.xy+vec2(0.,plane.w*gain));
      bonded=1.-loose;
      float margin=(.64+.54*seed)*em;
      float dy=turnAtEdge(pos.y,stage.y,margin)*loose;
      pos+=dy*vec2(.62*path.x+.43*nib.x,1.);
      pos.x+=turnAtEdge(pos.x,stage.x,margin)*loose;
      float edge=smoothstep(0.,1.,1.-4.6*abs(contact))*(.65+.29*velocity.w);
      transmission=(1.-smoothstep(0.,1.,(contact-.34-.29*seed)*1.23))*(1.+.31*edge+.9*loose)
        *smoothstep(0.,1.,6.*pivot.z);
      flame.x+=edge;
    } else {
      float loose=(0.25+0.74*h)*(0.91+0.22*sound.y)*(0.153+0.104*path.w);
      vec2 arm=vec2(0.69*path.x+loose*sin(turn),axes.z*(path.y+loose*cos(turn)));
      pos=mix(origin.xy,pos,gathered)+sin(3.14159265*gathered)*axes.w*
        mat2(axes.x,axes.y,-axes.y,axes.x)*arm;
      pos=mix(pos,rigid,grip);
    }
    flame.x+=0.5*center.z;
    if(life.y>0.5 && pivot.z<0.85) {
      vec4 light=texelFetch(loads,ivec2(0,id+int(life.w)),0);
      vec4 key=texelFetch(loads,ivec2(1,id+int(life.w)),0);
      float through=smoothstep(0.,1.,(0.85-pivot.z)*2.68)*smoothstep(0.,1.,7.*pivot.z);
      float border=clamp(0.28+0.43*light.z+0.31*key.w+1.12*dot(light.xy,local)/em,0.,1.);
      float fall=through*border;
      pos-=em*fall*(0.12+0.25*h)*light.xy;
      transmission*=1.-fall*clamp(0.61+0.29*light.w+0.13*h,0.,1.);
      flame.x+=through*(0.41*light.z-0.17*light.w);
      hue.rgb+=0.67*fall*key.rgb;
    }
  }
  float vivid=clamp(0.43+0.14*b.z+0.23*shine+0.16*sound.z+0.14*stroke.w+0.53*crest+0.38*tap,0.,1.);
  float tint=clamp(0.49+1.4*home.y/em+0.14*nib.y+0.06*nib.x+0.15*ripple+0.12*hand.w,0.,1.);
  float wet=clamp(0.48+0.24*stroke.z+0.18*stroke.w+0.19*stroke.y+0.11*shine,0.,1.);
  float glint=1.-smoothstep(0.,1.,3.5*abs(u-0.5-0.78*sin(t*0.78+hand.z)));
  float reflected=0.17*dot(keyLight.xy,nib.xy)+form.w;
  float specular=clamp(reflected+0.14*vivid+0.03*wet+0.48*crest+0.14*sound.w-0.16*nib.y+0.27*glint+0.22*tap,0.,1.);
  // The curved surface moves with the grains. Keep the small bevel
  // in register with the local pressure field even on a falling letter.
  float v=clamp(2.13*home.y/em+0.14*nib.y+0.056*nib.x,-1.,1.);
  float row=2.+2.*v;
  int line=min(3,int(row));
  int k=2*(9*line+j);
  float fy=row-float(line);
  vec4 wash=mix(mix(surface[k],surface[k+2],q),mix(surface[k+18],surface[k+20],q),fy);
  vec4 beam=mix(mix(surface[k+1],surface[k+3],q),mix(surface[k+19],surface[k+21],q),fy);
  float seam=v-0.76*wash.w+0.092*nib.x;
  float rim=clamp(1.08-4.46*abs(seam),0.,1.);
  float lip=rim*rim*(3.-2.*rim)*(0.58+0.42*beam.x);
  float shadow=clamp(1.-4.8*abs(seam-0.206),0.,1.)*(0.5-0.5*beam.w);
  float bevel=clamp(0.84*stroke.y+0.29*stroke.z-0.52*stroke.w+0.14*abs(nib.y),-1.,1.)*beam.y;
  tint=clamp(tint+0.61*wash.x+0.25*seam*beam.z,0.,1.);
  specular=clamp(0.79*specular+0.37*wash.z+0.48*lip+0.21*bevel,0.,1.);
  float value=clamp(0.925+0.31*wash.y+0.17*bevel-0.23*shadow+0.082*lip,0.54,1.24);
  float split=0.2*beam.z+0.057*seam*beam.w;
  vec3 dye=mix(first,second,tint);
  dye=clamp(dye*(1.+1.42*(hue.rgb-dot(hue.rgb,vec3(.25,.59,.16))))+0.067*hue.w,0.137,1.);
  dye=clamp(value*(dye+vec3(split,-0.17*split,-split)),0.093,1.);
  vec3 ink=mix(dye,vec3(1.),specular);
  float p=clamp(0.53+0.31*flame.x+0.25*sound.z+0.27*seed+0.25*path.z,0.,1.);
  vec3 mist=mix(first,second,clamp(0.32+0.55*flame.y+0.43*seed-0.21*h,0.,1.));
  float airy=1.-max(bonded,smoothstep(0.86,0.988,gathered));
  float alpha=mix((0.56+0.22*seed+0.14*wet+0.17*keyLight.z+0.16*hue.w)*(1.-0.8*dust),
    (0.036+0.30*h*h+0.08*flame.w)*p*smoothstep(0.,0.18,gathered),airy);
  pigment=vec4(mix(ink,mix(mist,vec3(1.),0.43*p*p),airy),max(0.,alpha)*transmission);
  float radius=mix(1.24+0.16*seed-0.13*stroke.x+0.26*wet+0.065*vivid,
    0.63+0.72*seed+0.32*path.z+0.18*p,airy);
  ellipse=vec3(nib.zw*(1.-airy),dust);
  gl_PointSize=max(2.18,(em/48.)*2.45*radius*stage.z);
  gl_Position=vec4((pos/stage.xy-0.5)*vec2(2.,-2.),0.,1.);
}`;
const drop = `#version 300 es
precision highp float;
in vec4 pigment;
in vec3 ellipse;
out vec4 result;
void main(){
  vec2 p=(gl_PointCoord-0.5)*2.45;
  float m=max(0.,1.-dot(p,p)+0.24*dot(ellipse.xy,vec2(p.x*p.x-p.y*p.y,2.*p.x*p.y)));
  float w=m*m*pigment.a;
  result=vec4(pigment.rgb*w,w);
}`;
const screen = `#version 300 es
precision highp float;
void main(){
  gl_Position=vec4(float((gl_VertexID<<1)&2)*2.-1.,float(gl_VertexID&2)*2.-1.,0.,1.);
}`;
const light = `#version 300 es
precision highp float;
uniform sampler2D ink;
uniform vec4 exposure,water,facet[${2 * facets}];
uniform vec2 extent;
uniform float contrast[9];
out vec4 color;
vec4 film(vec2 st){return texture(ink,st);}
vec4 develop(vec4 value) {
  float d=value.a;
  float opacity=1.-1./((1.+d)*(1.+d));
  vec3 rgb=value.rgb/max(0.0001,d);
  rgb=mix(rgb,vec3(1.),0.15*smoothstep(0.3,3.1,d));
  return vec4(rgb*opacity,opacity);
}
void main(){
  vec2 px=1./vec2(textureSize(ink,0));
  vec2 st=gl_FragCoord.xy*px;
  vec2 r=px*exposure.z;
  vec4 core=film(st);
  vec4 near=0.25*(film(st+r*vec2(1.7,0.9))+film(st-r*vec2(1.7,0.9))+
    film(st+r*vec2(0.9,-1.7))+film(st-r*vec2(0.9,-1.7)));
  vec4 outer=0.25*(film(st+r*vec2(4.2,1.4))+film(st-r*vec2(4.2,1.4))+
    film(st+r*vec2(1.4,-4.2))+film(st-r*vec2(1.4,-4.2)));
  vec4 mark=develop(core+near*0.10);
  vec4 haze=develop(0.55*near+0.23*outer);
  // The backdrop is different under each letter. Return a little of
  // the local pigment in the penumbra instead of outlining dark water.
  float u=clamp((gl_FragCoord.x-extent.x)*extent.y,0.,8.);
  int index=min(7,int(u));
  float light=mix(contrast[index],contrast[index+1],u-float(index));
  float key=smoothstep(-0.4,0.85,light);
  float dark=clamp(0.31+0.43*key+0.19*exposure.y,0.19,0.86);
  float shadow=dark*min(1.,haze.a*1.19);
  vec4 base=vec4(0.013,0.014,0.052,1.)*shadow;
  base+=haze*(0.176-0.068*key);
  base.a=min(1.,base.a);
  color=exposure.x*(mark+(1.-mark.a)*base);
  float h=(water.x-gl_FragCoord.y)/exposure.z;
  if(water.y>0. && h>=0. && h<water.y){
    float d=h/water.y;
    float k=d*${facets}.;
    int i=min(${facets - 1},int(k));
    vec4 a=facet[2*i],b=facet[2*i+1];
    float em=water.z;
    float drift=em*(.043+.178*d)*(a.x+.37*b.z);
    float streak=em*(.059+.044*b.x);
    vec2 uv=st+r*vec2(-drift,h+exposure.w+em*(1.53*float(i)/${facets}.-.107*a.y));
    vec4 gleam=develop(film(uv)+.36*film(uv-r*vec2(streak,0.))+.16*film(uv+r*vec2(.83*streak,0.)));
    gleam.rgb*=vec3(.9+.12*a.w,.91,1.-.11*a.w);
    float wave=clamp(.47+.45*a.z+.23*b.y,0.,1.);
    float fade=(1.-smoothstep(.41,.99,d))*clamp(.78+.3*b.w,0.,1.);
    float bars=1.-smoothstep(.42+.19*b.y,1.,fract(k));
    color+=gleam*(.12+.39*wave)*fade*(.19+.81*bars)*exposure.x*water.w;
  }
}`;

function program(gl, vs, fs) {
  const id = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(id, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(id);
  const locations = new Map();
  return {
    id,
    select() {
      gl.useProgram(id);
    },
    at(key) {
      if (!locations.has(key)) locations.set(key, gl.getUniformLocation(id, key));
      return locations.get(key);
    },
  };
}

function surface(gl, filter) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

// Fast path for a large screen. The geometry itself is unchanged between
// frames. Only eight music values per anchor and the light source move.
// On a device without half-float blending the Canvas pen stays available.
export function glassPen(canvas) {
  if (!canvas || typeof WebGL2RenderingContext === 'undefined') return null;
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  if (
    !gl.getExtension('EXT_color_buffer_float') ||
    (dbg && /swiftshader|llvmpipe|softpipe/i.test(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)))
  ) {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }
  const brush = program(gl, points, drop),
    print = program(gl, screen, light);
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const traces = surface(gl, gl.NEAREST);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 2, 125);
  const loads = surface(gl, gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 4, 1, 0, gl.RGBA, gl.FLOAT, null);
  const path = gl.createBuffer();
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, path);
  for (let index = 0; index < 3; index++) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, 4, gl.FLOAT, false, 52, index * 16);
  }
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 52, 48);
  gl.bindVertexArray(null);
  const plate = surface(gl, gl.LINEAR);
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, plate, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.disable(gl.DITHER);
  const quiet = new Float32Array(9);
  let stage,
    line,
    ribbon,
    count,
    failed = false,
    checked = false,
    visible = false;
  function ready() {
    if (failed || gl.isContextLost()) return false;
    if (checked) return true;
    for (const pass of [brush, print]) {
      if (parallel && !gl.getProgramParameter(pass.id, parallel.COMPLETION_STATUS_KHR)) return false;
      if (!gl.getProgramParameter(pass.id, gl.LINK_STATUS)) {
        console.warn('Using the Canvas lettering pen', gl.getProgramInfoLog(pass.id));
        failed = true;
        return false;
      }
    }
    return (checked = true);
  }
  function resize(size) {
    const w = Math.round(size.width * size.density),
      h = Math.round(size.height * size.density);
    if (failed || gl.isContextLost()) return;
    stage = size;
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
    gl.bindTexture(gl.TEXTURE_2D, plate);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    failed = gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function draw(take, spot, trail, paint, music, style) {
    const { width, height, density } = stage;
    const { cx, cy, width: span, height: em, scale } = spot;
    const { turn, out, arch, incline, phase, wave, gleam, body, sweeping, amount, opacity } = style;
    const { clock, script, voice, flash } = music;
    const left = cx - span / 2;
    if (line !== take.line) {
      const cloud = vertices(take.line);
      count = cloud.length / 13;
      gl.bindTexture(gl.TEXTURE_2D, loads);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 4, 2 * take.line.spans.length, 0, gl.RGBA, gl.FLOAT, null);
      gl.bindBuffer(gl.ARRAY_BUFFER, path);
      gl.bufferData(gl.ARRAY_BUFFER, cloud, gl.STATIC_DRAW);
      line = take.line;
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, loads);
    if (style.motion)
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        4,
        take.line.spans.length,
        gl.RGBA,
        gl.FLOAT,
        style.motion.pose
      );
    if (style.motion?.light)
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        take.line.spans.length,
        2,
        take.line.spans.length,
        gl.RGBA,
        gl.FLOAT,
        style.motion.light
      );
    if (style.motion?.release)
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        2,
        take.line.spans.length,
        2,
        take.line.spans.length,
        gl.RGBA,
        gl.FLOAT,
        style.motion.release.field
      );
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, traces);
    if (ribbon !== trail.ribbon) {
      ribbon = trail.ribbon;
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 2, 125, gl.RGBA, gl.FLOAT, ribbon);
    }
    const reveal = sweeping ? style.pulse : quiet;
    brush.select();
    gl.uniform4f(brush.at('stage'), width, height, density, em);
    gl.uniform4f(brush.at('base'), left, cy, scale, span);
    gl.uniform1i(brush.at('loads'), 1);
    gl.uniform4fv(brush.at('axes'), trail.axes);
    gl.uniform4f(
      brush.at('life'),
      Number(!!style.motion),
      Number(!!style.motion?.light),
      turn,
      take.line.spans.length
    );
    gl.uniform4f(brush.at('accent'), wave, phase, take.figure, Number(!!style.motion?.release));
    gl.uniform4f(brush.at('sound'), clock, body, gleam, flash);
    gl.uniform4f(brush.at('hand'), incline, arch, spot.features[7], voice[7]);
    gl.uniform4fv(brush.at('pen[0]'), script);
    gl.uniform4fv(brush.at('curve[0]'), style.curve);
    gl.uniform4fv(brush.at('surface[0]'), style.surfaceLight);
    gl.uniform1fv(brush.at('reveal[0]'), reveal);
    gl.uniform3fv(
      brush.at('first'),
      paint.first.map((x) => x / 255)
    );
    gl.uniform3fv(
      brush.at('second'),
      paint.second.map((x) => x / 255)
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.POINTS, 0, count);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clear(gl.COLOR_BUFFER_BIT);
    print.select();
    gl.bindTexture(gl.TEXTURE_2D, plate);
    if (style.facets) gl.uniform4fv(print.at('facet[0]'), style.facets);
    const original = cy + 0.63 * em;
    const surface = style.surface ?? original;
    gl.uniform4f(
      print.at('water'),
      (height - surface) * density,
      style.facets ? 0.76 * em : 0,
      em,
      amount * (style.reflection ?? 0)
    );
    gl.uniform4f(print.at('exposure'), opacity, paint.rim, density, surface - original);
    gl.uniform2f(print.at('extent'), left * density, 8 / (span * density));
    const stops = (spot.under ??= new Float32Array(9));
    for (let i = 0; i < 9; i++) stops[i] = style.curve[12 * i + 7];
    gl.uniform1fv(print.at('contrast[0]'), stops);
    // Most of the time the ink fits in a narrow strip. Restrict the
    // nine-tap light resolve to the part that can contain moving grains.
    if (take.enter === 1 && !out) {
      const x = Math.floor((left - 1.53 * em) * density);
      const width = Math.ceil((span + 3.06 * em) * density);
      const y = Math.floor((height - cy - 1.6 * em) * density);
      const foot = Math.floor((height - surface - 0.76 * em) * density);
      gl.enable(gl.SCISSOR_TEST);
      // Resolve a detached reflection on its own. Never shade all the
      // space between a high title and the bottom of the lake.
      if (style.facets && foot < y) {
        const top = Math.min(y, Math.ceil((height - surface) * density));
        gl.scissor(x, foot, width, top - foot);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.scissor(x, y, width, Math.ceil(3.2 * em * density));
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    visible = true;
  }
  function clear() {
    if (visible && !gl.isContextLost()) gl.clear(gl.COLOR_BUFFER_BIT);
    visible = false;
  }
  return {
    ready,
    resize,
    draw,
    clear,
    destroy() {
      gl.deleteBuffer(path);
      gl.deleteVertexArray(vao);
      gl.deleteFramebuffer(target);
      gl.deleteTexture(traces);
      gl.deleteTexture(loads);
      gl.deleteTexture(plate);
      gl.deleteProgram(brush.id);
      gl.deleteProgram(print.id);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
