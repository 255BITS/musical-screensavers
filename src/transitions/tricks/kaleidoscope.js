// A kaleidoscope. Two mirrors that meet in the middle of the old picture close
// like a book, until it is a rosette. In the wedge between them the picture is
// loose glass. The tube turns, the chips tumble, and each comes up as a piece
// of the next picture. Then the mirrors open flat and there it is.
import { clamp, smooth } from '../../random.js';

const glide = (x) => x * x * x * (x * (6 * x - 15) + 10);

export const kaleidoscope = {
  name: 'kaleidoscope',
  proxy: 'lotus',
  seconds: 6,
  // Detail and colour on both sides make the better glass.
  suits: (a, b) => 0.5 + 0.2 * (a[2] + b[2]) + 0.1 * Math.min(a[3], b[3]),
  make(kit) {
    const { T } = kit;
    const own = {
      hub: { value: new T.Vector2() },
      drift: { value: new T.Vector2() },
      wedge: { value: Math.PI },
      lean: { value: 0 },
      shift: { value: 0 },
      zoom: { value: 1 },
      loose: { value: 0 },
      glass: { value: 0 },
    };
    const draw = kit.pass(
      `
      uniform vec2 hub,drift;
      uniform float wedge,lean,shift,zoom,loose,glass;
      vec2 fold(vec2 uv){return 1.-abs(1.-mod(uv,2.));}
      vec2 jitter(vec2 c){return vec2(hash21(c+3.7),hash21(c.yx+91.3));}
      vec2 seat(vec2 c){return c+.5+.36*sin(tau*jitter(c)+age*(.5+.6*jitter(c.yx))*hand);}
      float rich(vec3 c){return max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));}
      vec3 pick(vec2 p,float fresh){
        vec2 uv=fold(frame(p));
        return fresh>.5?textureLod(newImage,uv,0.).rgb:textureLod(oldImage,uv,0.).rgb;
      }
      // What a ray sees at the angle rel from the middle of the wedge.
      vec3 through(float rel,float r){
        // Every mirror shows the wedge the other way round. With the mirrors
        // laid flat (wedge = pi) this is the picture itself.
        float x=rel/wedge,bounce=floor((abs(x)+1.)*.5);
        float in_=wedge*(1.-abs(mod(x+1.,4.)-2.));
        float at=lean+in_+shift;
        vec2 s=r*zoom*vec2(cos(at),sin(at));
        // Loose glass: the nearest chip, and how far its edge is.
        float fresh=step(.5,q),edge=1.,flip=1.,facet=0.;
        vec2 tilt=vec2(0.),k=vec2(.5);
        if(loose>0.){
          const float cell=.33;
          vec2 g=(s+drift*.6)/cell,base=floor(g),best=vec2(0.),mine=base;
          float near=9.;
          for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
            vec2 c=base+vec2(float(i),float(j)),d=seat(c)-g;
            if(dot(d,d)<near){near=dot(d,d);best=d;mine=c;}
          }
          edge=9.;
          for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
            if(i==0&&j==0)continue;
            vec2 d=seat(mine+vec2(float(i),float(j)))-g,n=normalize(d-best+1e-5);
            float e=dot(.5*(d+best),n);
            if(e<edge){edge=e;tilt=n;}
          }
          edge*=cell;
          k=jitter(mine+salt);
          // The chip turns over once, and has another picture on its back.
          float over=clamp((q-.35-.2*k.x)/.1,0.,1.);
          fresh=step(.5,over);
          flip=abs(cos(pi*over));
          vec2 middle=s+best*cell,axis=rot(tau*k.y)*vec2(1.,0.),d=s-middle;
          facet=dot(d,axis)/cell;
          d+=axis*dot(d,axis)*(1./max(.25,flip)-1.)*loose;
          d=rot(loose*(k.x-.5)*2.4)*d;
          s=middle+d+loose*.5*(k-.5);
        }
        s+=hub+drift;
        // The bevel of a chip and the edge of a mirror both bend the light.
        float px=2./height;
        float bevel=loose*(1.-smoothstep(0.,.02,edge));
        float seam=r*sin(min(1.57,wedge-abs(in_)));
        float mirror=glass*step(wedge,3.1)*exp(-seam/(.003+1.2*px));
        s-=tilt*bevel*.03;
        vec2 split=(.004+.012*bevel+.012*mirror)*glass*mix(vec2(cos(at),sin(at)),tilt,bevel);
        vec3 c=vec3(pick(s+split,fresh).r,pick(s,fresh).g,pick(s-split,fresh).b);
        if(loose>0.){
          // A chip has a colour of its own, taken from somewhere in its picture,
          // so a black sky is dark glass and not a hole.
          // Of two places the one with more colour, and the grey taken out of it.
          vec3 dyed=pick((jitter(k*91.)-.5)*1.5*aspect,fresh),other=pick((jitter(k*57.)-.5)*1.1*aspect,fresh);
          if(rich(other)>rich(dyed))dyed=other;
          dyed=max(vec3(0.),dyed-.7*min(dyed.r,min(dyed.g,dyed.b)));
          dyed/=max(.12,max(dyed.r,max(dyed.g,dyed.b)));
          float l=luma(c);
          vec3 lamp=max(vec3(0.),mix(vec3(l),c,1.75));
          lamp=1.-exp(-lamp*(1.5+.6*k.y));
          // The lamp stands behind the middle of the glass.
          float shine=.2+.38*exp(-1.6*r*r)+.3*max(0.,facet)+.5*bevel*max(0.,dot(tilt,vec2(-.6,.8)));
          shine+=.7*(1.-flip)*gauss(3.*facet)+.3*pulse.w*step(.6,k.x);
          lamp+=(1.-lamp)*dyed*dyed*shine;
          c=mix(c,lamp,loose);
          c*=1.-.75*loose*(1.-smoothstep(.001,.004+1.5*px,edge));
        }
        // Silver keeps a little of the light at every bounce.
        c*=pow(mix(1.,.955,glass),bounce);
        return c+(1.-c)*mirror*(.04+.55*c);
      }
      void main(){
        vec2 p=plane(st)-hub;
        float r=length(p);
        float rel=mod(atan(p.y,p.x)-lean+pi,tau)-pi;
        vec3 c=through(rel,r);
        // While the mirrors move, the images from the left and from the right
        // do not agree behind them. Let one melt into the other there.
        float n=pi/wedge,off=min(abs(n-1.),abs(n-2.*floor(.5*n+.5)));
        float melt=.5*(1.-smoothstep(0.,.34*ramp(0.,.1,off)+1e-4,pi-abs(rel)));
        if(melt>.004&&wedge<3.14)c=mix(c,through(rel-tau*sign(rel),r),melt);
        c*=1.-.28*loose*smoothstep(.8,2.1,r);
        gl_FragColor=vec4(land(c),1.);
      }`,
      own,
    );
    let from = [0, 0],
      to = [0, 0],
      sides = 6;
    return ({ pass, target, first }) => {
      const { heroes, q, hand, turn } = pass;
      if (first) {
        from = to = [0, 0];
        // Only an even number of mirrors closes without a seam.
        sides = [6, 6, 8, 8, 10][Math.floor(clamp(0.5 + 0.5 * pass.motif[1], 0, 0.99) * 5)];
      }
      if (heroes?.[0]) from = [heroes[0][0], heroes[0][1]];
      if (heroes?.[1]) to = [heroes[1][0], heroes[1][1]];
      const close = glide(clamp((q - 0.01) / 0.33)) * (1 - glide(clamp((q - 0.64) / 0.35)));
      const deep = smooth(0.12, 0.34, q) * (1 - smooth(0.64, 0.87, q));
      const k = smooth(0.2, 0.8, q);
      // The hub ends up in the middle while the rosette is closed.
      own.hub.value.set(
        (from[0] + k * (to[0] - from[0])) * (1 - 0.8 * close),
        (from[1] + k * (to[1] - from[1])) * (1 - 0.8 * close),
      );
      own.wedge.value = Math.PI * sides ** -close;
      own.lean.value = turn + 1.7 * hand * smooth(0, 1, q) + 0.5 * hand * q;
      own.shift.value = -0.7 * hand * deep * Math.sin(5 * q);
      const w = pass.salt + hand * (1.5 + 4.6 * q);
      own.drift.value.set(Math.cos(w), Math.sin(w)).multiplyScalar(0.42 * deep);
      own.zoom.value = 1 - 0.36 * deep - 0.03 * deep * pass.sound[0];
      own.loose.value = smooth(0.17, 0.33, q) * (1 - smooth(0.67, 0.83, q));
      own.glass.value = smooth(0.01, 0.12, q) * (1 - smooth(0.88, 0.99, q));
      draw(target);
    };
  },
};
