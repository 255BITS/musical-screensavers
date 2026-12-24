// Spores over the pit. A few are always adrift. When the threads die many more lift out of the stone,
// each at its own moment; when that is over each sinks back where it is, glows there as an ember and
// burns out in its own time. Staging: no recording of spores is used here.
import { scatter } from './stage.js';

export function sporesIn(w, unit) {
  scatter(
    w,
    2200,
    `
    float a=tau*fract(u*61.8),r=exp(1.9*(fract(u*377.)-.6)+wither.y*step(.2,fract(u*29.)));
    float rate=.006+.008*fract(u*51.),turns=swift,late=fract(u*53.17);
    bool stays=fract(u*29.)<.2; // one of the few that are always there
    float born=wither.x,age=wither.z-late*6.;
    // Once it has begun to sink its climb stands still.
    if(!stays&&wither.z>=0.&&age>0.) turns=wither.w+late*6.*settling;
    float rise=fract(u*913.+turns*rate),lift=1.,down=0.,glow=1.;
    float many=0.;
    if(born>0.){
      // Out of the stone, small and close to it at first.
      float out_=smoothstep(0.,2.6,born-.5-late*3.5);
      if(stays) many=out_*(wither.z<0.?1.:1.-smoothstep(0.,3.,wither.z-late*9.));
      else{
        many=step(.001,out_);
        lift=out_;glow=out_;
        if(wither.z>=0.&&age>0.){
          float fall=1.6+3.*rise,k=clamp(age/fall,0.,1.);
          down=k;
          lift=1.-k*k*(3.-2.*k)*(.4+.6*k);
          // It lies where it came down, shrinking, until it is out.
          glow=out_*(1.-smoothstep(0.,.6+2.8*fract(u*197.),age-fall));
        }
      }
    }
    a+=.25*sin((stays?swift:turns)*.05+u*40.)/r;
    p=vec3(r*cos(a),r*(ground_+.02+.42*rise*lift),r*sin(a))*${unit}.;
    p.xz+=.8*r*vec2(B.x,B.y)*mix(.35,1.,lift);
    size=(.003+.0035*(stays?many:1.))*r*(.5+fract(u*77.))*${unit}.*(stays?1.:glow*(1.+.6*down));
    paint=mix(inks[idx%7==0?2:0],vec3(.8,.75,.6),.35)*(.4+.6*lightBand(idx%12));
    // An ember is warmer and, being small, bright.
    paint=mix(paint,paint.gbr*.3+vec3(1.1,.42,.08)*(.5+.5*lightBand(idx%12)),down*down);
    alpha=falloff(rise)*(stays?.1+.9*many:many*smoothstep(0.,.25,glow));
  `,
    { code: 'uniform vec3 inks[3];uniform vec4 wither;uniform float ground_,settling;' },
  );
}
