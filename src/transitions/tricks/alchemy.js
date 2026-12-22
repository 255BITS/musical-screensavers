import { haze } from './studio.js';

// The next picture is made of the last one. Every grain of the old picture
// flies to the place in the new one that needs a grain of its brightness:
// nothing is added and nothing is thrown away, the pixels only change places.
// Rank both pictures by brightness with a bitonic sort on the graphics chip,
// then send the grain of rank n to the place of rank n.
const across = 256,
  down = 128,
  count = across * down;

export const alchemy = {
  name: 'alchemy',
  proxy: 'fireflies',
  seconds: 5,
  calm: true,
  suits: (a, b) => 0.55 + 0.2 * Math.abs(a[3] - b[3]),
  make(kit) {
    const { T } = kit;
    const options = {
      type: T.FloatType,
      format: T.RGBAFormat,
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
    };
    // Two tables of (brightness, cell) for each picture, swapped by the sort.
    const lists = [0, 1].map(() => [kit.buffer(across, down, options), kit.buffer(across, down, options)]);
    const places = kit.buffer(across, down, options);
    const cells = `const ivec2 grid=ivec2(${across},${down});
      ivec2 cellOf(int i){return ivec2(i%grid.x,i/grid.x);}
      int indexOf(ivec2 c){return c.x+c.y*grid.x;}`;
    const image = { value: null };
    const seed = kit.pass(
      `${cells}
      uniform sampler2D image;
      void main(){
        ivec2 c=ivec2(gl_FragCoord.xy);
        vec2 at=(vec2(c)+.5)/vec2(grid),o=.25/vec2(grid);
        vec3 v=vec3(0.);
        for(int i=0;i<4;i++)v+=textureLod(image,at+o*vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.),0.).rgb;
        // Ties sort by place, so a dark sky keeps its order.
        gl_FragColor=vec4(luma(v*.25)+1e-5*hash21(vec2(c)),float(indexOf(c)),0.,1.);
      }`,
      { image }
    );
    const table = { value: null },
      block = { value: 2 },
      stride = { value: 1 };
    const sort = kit.pass(
      `${cells}
      uniform highp sampler2D table;
      uniform int block,stride;
      void main(){
        int i=indexOf(ivec2(gl_FragCoord.xy));
        bool upper=(i/stride)%2==1;
        int j=upper?i-stride:i+stride;
        vec4 a=texelFetch(table,cellOf(i),0),b=texelFetch(table,cellOf(j),0);
        bool rising=(i/block)%2==0;
        bool keep=(upper==rising)?a.x>=b.x:a.x<=b.x;
        gl_FragColor=keep?a:b;
      }`,
      { table, block, stride }
    );
    const before = { value: null },
      after = { value: null };
    const pair = kit.pass(
      `${cells}
      uniform highp sampler2D before,after;
      void main(){
        ivec2 c=ivec2(gl_FragCoord.xy);
        gl_FragColor=vec4(texelFetch(before,c,0).y,texelFetch(after,c,0).y,texelFetch(before,c,0).x,texelFetch(after,c,0).x);
      }`,
      { before, after }
    );
    const air = haze(kit);
    const ground = kit.pass(
      `uniform sampler2D haze;
      void main(){
        // Behind the grains each picture melts into, and rises out of, its own light.
        vec3 mist=textureLod(haze,st,0.).rgb*(.95-.5*dot(st-.5,st-.5));
        vec3 c=mix(was(st),mist,ramp(0.,.2,q));
        gl_FragColor=vec4(land(mix(c,will(st),ramp(.6,.88,q))),1.);
      }`,
      { haze: air.map }
    );
    const { InstancedBufferGeometry, PlaneGeometry } = T;
    const plane = new PlaneGeometry(2, 2);
    const grains = new InstancedBufferGeometry();
    grains.index = plane.index;
    grains.setAttribute('position', plane.attributes.position);
    grains.instanceCount = count;
    const travel = { value: places.texture };
    const fly = kit.mesh(
      grains,
      `${cells}
      uniform highp sampler2D places;
      varying vec2 home,goal,st;
      varying float done,shown;
      float rise(float t){return t*t*t*(t*(6.*t-15.)+10.);}
      // One great turn carries them all, and each keeps a little to its own side.
      vec2 way(vec2 a,vec2 d,float t,float k){
        float u=rise(t),arc=sin(pi*u);
        vec2 p=a+d*u+arc*vec2(-d.y,d.x)*hand*(.16+.1*pathB.y+.1*k);
        float r=length(p/aspect);
        p=rot(hand*arc*(1.25-.65*min(r,1.6))*(1.-.6*calm))*p*(1.-.16*arc*(1.-k));
        float drift=.05*(1.+pulse.x)*arc;
        return p+drift*vec2(sin(2.6*p.y+1.3*age+salt),cos(2.2*p.x-1.1*age));
      }
      void main(){
        int i=gl_InstanceID;
        vec4 v=texelFetch(places,cellOf(i),0);
        vec2 from=(vec2(cellOf(int(v.x)))+.5)/vec2(grid),to=(vec2(cellOf(int(v.y)))+.5)/vec2(grid);
        vec2 a=plane(from),b=plane(to),d=b-a;
        float k=hash21(vec2(float(i),salt));
        // The brightest grains leave first and arrive last.
        float start=.05+.2*k*(1.-.6*v.z)+.12*(.5+.5*dot(normalize(vec2(hand,.4)),from-.5));
        float t=clamp((q-start)/(.5+.1*k),0.,1.);
        float u=rise(t);
        float arc=sin(pi*u);
        vec2 p=way(a,d,t,k),ahead=way(a,d,min(t+.012,1.),k)-p;
        // In flight a grain is a stroke along its way, so that thousands of
        // them draw the current that carries them.
        float speed=length(ahead)*arc,draw_=min(speed*42.,3.4);
        vec2 along=ahead/max(length(ahead),1e-6);
        float size=1.+arc*(.1+.9*k*k*k+.5*pulse.w*k);
        vec2 cell=aspect/vec2(grid);
        home=from;goal=to;st=position.xy;done=u;shown=arc;
        vec2 square=position.xy*cell*size*1.04;
        float thin=min(cell.x,cell.y)*size*(1.-.35*min(draw_,1.));
        vec2 stroke=along*position.x*thin*(1.+draw_)+vec2(-along.y,along.x)*position.y*thin;
        p+=mix(square,stroke,ramp(0.,.25,arc));
        gl_Position=vec4(p/aspect,0.,1.);
        if(q<.0005||q>.9995)gl_Position=vec4(2.,2.,0.,1.);
      }`,
      `varying vec2 home,goal,st;
      varying float done,shown;
      void main(){
        // Square while it is still a piece of a picture, round in flight.
        float r=length(st),disc=1.-smoothstep(.72,1.,r);
        float a=mix(1.,disc,ramp(0.,.12,shown));
        vec2 cell=st*.5/vec2(${across}.,${down}.);
        vec3 c=mix(was(home+cell),will(goal+cell),ramp(.25,.8,done));
        c*=1.+.35*shown*(1.-r*r);
        gl_FragColor=vec4(land(c),a*ramp(0.,.02,q)*(1.-ramp(.94,.99,q)));
      }`,
      { places: travel },
      { transparent: true }
    );
    let sorted = -1;
    return ({ prev, next, pass, target, first }) => {
      // Both worlds keep moving. Rank them once when the grains lift off.
      // A cell keeps showing the live picture under it, so nothing freezes.
      if (first || sorted < 0) {
        for (const [i, source] of [prev, next].entries()) {
          const [a, b] = lists[i];
          image.value = source.texture;
          let from = a,
            to = b;
          seed(from);
          for (let size = 2; size <= count; size *= 2)
            for (let s = size / 2; s >= 1; s /= 2) {
              table.value = from.texture;
              block.value = size;
              stride.value = s;
              sort(to);
              [from, to] = [to, from];
            }
          (i ? after : before).value = from.texture;
        }
        pair(places);
        sorted = pass.serial;
      }
      air.draw();
      ground(target);
      kit.renderer.autoClear = false;
      fly(target);
    };
  },
};
