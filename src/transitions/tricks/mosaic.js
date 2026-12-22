import { album, albumGLSL, albumSize, beats, beatsGLSL, glideGLSL } from './parts.js';

// Pull back from the old picture until it is one tile among thousands. Every
// tile is a crop of one of the two living scenes, chosen for the light, the hue
// and the shape of the place it stands in. Together they are the next picture.
const across = 64;

export const mosaic = {
  name: 'mosaic',
  proxy: 'honeycomb',
  seconds: 5.4,
  // Tiles need colors to choose from, and the next picture large clear shapes.
  suits: (a, b) => 0.62 + 0.14 * a[2] + 0.12 * b[3] + 0.08 * Math.abs(a[4] - b[4]),
  make(kit) {
    const { T } = kit;
    const pages = album(kit);
    const pulse = beats();
    const table = { type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter };
    const crops = kit.buffer(across, across, table);
    const spot = kit.buffer(1, 1, table);
    const shared = `${albumGLSL}
      const float grid=${across}.;
      // How far the tones of a crop can be stretched around the tone of its place.
      float reach(float from,float to){return min(min(to/(from+.02),(1.04-to)/(1.02-from)),1.5);}
      vec2 cropped(vec2 f,vec4 crop){
        float k=mod(crop.w,8.);
        vec2 p=(f*2.-1.)*aspect;
        if(mod(k,2.)>.5)p.x=-p.x;
        if(k>3.5)p=vec2(-p.y,p.x);
        if(mod(floor(k/2.),2.)>.5)p=-p;
        return crop.xy+.5*p*crop.z/aspect;
      }`;
    // The old picture stands where its own light belongs, not far from the middle.
    const find = kit.pass(
      `${shared}
      void main(){
        vec3 own=wasSoft(vec2(.5),9.);
        float best=1e9;vec2 found=vec2(32.);
        for(int i=0;i<169;i++){
          vec2 c=vec2(20.+2.*float(i%13),20.+2.*float(i/13));
          vec2 at=(c+.5)/grid,off=at-.5;
          vec3 d=willSoft(at,4.)-own;
          float cost=dot(d,d)+.5*dot(off,off)+.004*hash21(c+salt);
          if(cost<best){best=cost;found=c;}
        }
        gl_FragColor=vec4(found,0.,1.);
      }`,
      pages.uniforms
    );
    // For every place try many crops and keep the one that looks most like it.
    const choose = kit.pass(
      `${shared}
      uniform highp sampler2D spot;
      void main(){
        vec2 cell=floor(gl_FragCoord.xy);
        if(cell==texelFetch(spot,ivec2(0),0).xy){gl_FragColor=vec4(.5,.5,1.,0.);return;}
        vec3 want[9];vec3 tone=vec3(0.);
        for(int j=0;j<9;j++){
          vec2 f=(vec2(float(j%3),float(j/3))+.5)/3.;
          want[j]=willSoft((cell+f)/grid,2.4);tone+=want[j]/9.;
        }
        float best=1e9;vec4 kept=vec4(.5,.5,1.,0.);
        for(int i=0;i<56;i++){
          float n=float(i);
          vec2 seed=cell+vec2(n*3.7,n*1.9)+salt;
          float size=i%8==0?.97:mix(.17,.8,sq(hash21(seed+7.)));
          float code=floor((i%8==0?2.:8.)*hash21(seed+3.));
          vec2 span=.5*size*vec2(1.);
          if(code>3.5){
            // A crop on its side must still fit into the frame.
            size=min(size,.98*min(aspect.x/aspect.y,aspect.y/aspect.x));
            span=.5*size*aspect.yx/aspect;
          }
          vec2 at=mix(span,1.-span,vec2(hash21(seed+11.),hash21(seed+17.)));
          float kind=step(.5,hash21(seed+23.));
          vec4 crop=vec4(at,size,code+8.*kind);
          float lod=log2(${albumSize}.*size/3.);
          vec3 own[9];vec3 mean=vec3(0.);
          for(int j=0;j<9;j++){
            vec2 uv=cropped((vec2(float(j%3),float(j/3))+.5)/3.,crop);
            own[j]=kind>.5?willSoft(uv,lod):wasSoft(uv,lod);mean+=own[j]/9.;
          }
          float k=reach(luma(mean),luma(tone));
          vec3 off=mean-tone;
          float cost=.9*dot(off,off);
          for(int j=0;j<9;j++){vec3 e=(own[j]-mean)*k-(want[j]-tone);cost+=.45*dot(e,e);}
          cost*=1.+.8*hash21(seed+31.);
          if(cost<best){best=cost;kept=crop;}
        }
        gl_FragColor=kept;
      }`,
      { ...pages.uniforms, spot: { value: spot.texture } }
    );
    const draw = kit.pass(
      `${shared}${beatsGLSL}${glideGLSL}
      uniform highp sampler2D crops,spot;
      void main(){
        float e=glide(q,.3);
        float s=exp(-log(grid)*(1.-e));
        vec2 home=texelFetch(spot,ivec2(0),0).xy,center=home/(grid-1.);
        // One unbroken exponential zoom about the point that never moves.
        vec2 off=(st-center)*aspect*2.;
        float bank=hand*.34*ramp(0.,.3,e)*(1.-ramp(.3,.86,e));
        vec2 at=center+rot(bank)*off*s*.5/aspect;
        vec2 g=at*grid,cell=clamp(floor(g),0.,grid-1.),f=g-cell;
        vec4 crop=texelFetch(crops,ivec2(cell),0);
        bool own=cell==home;
        // Every beat runs outward over the tiles.
        vec2 mid=((cell+.5)/grid-center)/s*aspect*2.;
        float wave=0.;
        for(int i=0;i<4;i++){float b=beats[i];wave+=exp(-2.2*b)*gauss((length(mid)-2.6*b)*3.2);}
        wave*=ramp(.04,.2,e)*(1.-ramp(.85,.97,q));
        float fuse=ramp(.84,1.,q);
        float tile=height*aspect.x/(grid*s);
        float gap=(.026+.05*wave)*ramp(0.,.05,e)*(1.-ramp(.7,.93,q));
        vec2 shape=aspect/min(aspect.x,aspect.y);
        vec2 rim=(.5-abs(f-.5))*shape;
        float edge=min(rim.x,rim.y),soft=.8/tile*max(shape.x,1.);
        vec2 uv=cropped(f,crop);
        float lod=log2(${albumSize}.*crop.z/tile);
        bool fresh=crop.w>7.5;
        vec3 c=fresh?willAt(uv,lod):wasAt(uv,lod);
        float wide=log2(${albumSize}.*crop.z)-.6;
        vec3 mean=fresh?willSoft(crop.xy,wide):wasSoft(crop.xy,wide);
        vec3 tone=willSoft((cell+.5)/grid,4.);
        // Near by the tiles are pictures. From afar they are its colors.
        float tuned=own?ramp(.12,.5,e):mix(.3,1.,ramp(.1,.5,e));
        vec3 place=mix(tone,will(at),ramp(.72,.97,q));
        vec3 grain=(c-mean)*reach(luma(mean),luma(tone))*(1.-fuse);
        vec3 lit=mix(c,place+grain,tuned);
        // A print on a wall, lit from above on the left.
        float bevel=(1.-ramp(gap,gap+.03,edge))*step(gap,edge)*ramp(0.,.06,e)*(1.-ramp(.6,.86,q));
        float side=rim.x<rim.y?sign(.5-f.x):sign(f.y-.5);
        lit*=1.+.3*side*bevel+.55*wave*(1.-.85*luma(tone));
        vec3 wall=mix(tone*.22,place,ramp(.75,.93,q));
        lit=mix(wall,lit,mix(1.,ramp(gap-soft,gap+soft,edge),ramp(0.,.008,e)*ramp(0.,.004,gap)));
        gl_FragColor=vec4(land(lit),1.);
      }`,
      {
        ...pages.uniforms,
        ...pulse.uniforms,
        crops: { value: crops.texture },
        spot: { value: spot.texture },
      }
    );
    return ({ prev, next, pass, target, first }) => {
      pages.update(prev, next);
      pulse.listen(pass, first);
      // Choose once. The tiles then keep their crops while the scenes move on.
      if (first) {
        find(spot);
        choose(crops);
      }
      draw(target);
    };
  },
};
