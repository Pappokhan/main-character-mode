// Draws the powers. A WebGL2 pass handles the video, the vanish and the light;
// a 2D pass on top draws the steel mask and the particles.
(() => {
  const M = (globalThis.__MCM__ = globalThis.__MCM__ || {});
  const { clamp, ease } = M;

  const VS = `#version 300 es
  in vec2 a; out vec2 uv; void main(){ uv=vec2(a.x*.5+.5,.5-a.y*.5); gl_Position=vec4(a,0.,1.); }`;

  const FS = `#version 300 es
  precision highp float;
  in vec2 uv; out vec4 o;
  uniform sampler2D uVid,uPlate,uMask,uThr;
  uniform float uT,uC,uV,uAsp,uFaceW,uHasPlate;
  uniform int uP;
  uniform vec3 uGain;
  uniform vec2 uEyeA,uEyeB,uFace,uHand,uAim;
  uniform vec4 uBox;                       // person box in p-space: x0,y0,x1,y1

  float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*ns(p); p=p*2.03+17.1; a*=.5; } return s; }
  vec2 U(vec2 p){ return vec2(p.x/uAsp,p.y); }
  float inb(vec2 u){ vec2 s=step(vec2(0.),u)*step(u,vec2(1.)); return s.x*s.y; }
  vec3 L(vec2 u){ return texture(uVid,clamp(u,.001,.999)).rgb; }
  vec3 B(vec2 u){ return min(texture(uPlate,clamp(u,.001,.999)).rgb*uGain,1.); }
  float Mr(vec2 u){ return texture(uMask,clamp(u,.001,.999)).r; }
  // Along the soft edge of the person mask, compare with the clean background: hair and fingers stay, wall goes.
  float Ms(vec2 u){
    float a=texture(uMask,clamp(u,.001,.999)).r, band=smoothstep(.03,.20,a)*(1.-smoothstep(.72,.95,a))*uHasPlate;
    float soft=smoothstep(.12,.55,a); if(band<.01) return soft*inb(u);
    float key=smoothstep(.055,.17,length(L(u)-B(u)));
    return mix(soft,max(key*smoothstep(.03,.16,a),soft*soft*.25),band)*inb(u);
  }
  vec2 slope(vec2 u,float e){ return vec2(Mr(u+vec2(e/uAsp,0.))-Mr(u-vec2(e/uAsp,0.)),Mr(u+vec2(0.,e))-Mr(u-vec2(0.,e))); }
  vec3 spectrum(float h){ return pow(.5+.5*cos(6.2832*(h*.86-vec3(.02,.33,.66))),vec3(1.25)); }
  vec3 hue(float h){ return clamp(abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.); }
  vec3 screen(vec3 a,vec3 b){ return 1.-(1.-clamp(a,0.,1.))*(1.-clamp(b,0.,1.)); }
  vec3 greenfire(float x){ x=clamp(x,0.,1.); return vec3(pow(x,3.)*.9, pow(x,.9)*1.05, pow(x,2.4)*.55); }

  void main(){
    vec2 p=vec2(uv.x*uAsp,uv.y);
    vec3 live=L(uv);
    if(uP<0){ o=vec4(B(uv)+(h1(uv*917.+fract(uT))-.5)*.010,1.); return; }
    float m=Ms(uv);
    float ramp=smoothstep(0.,.07,uV)*uHasPlate;
    vec3 person=live, base=mix(live,B(uv),ramp), add=vec3(0.), over=vec3(0.);
    float pm=m, keep=1., overA=0., rimA=0.; vec3 light=vec3(0.), rimC=vec3(0.); vec2 ru=uv;
    float tail=1.-smoothstep(.86,1.,uV);
    vec2 bc=vec2((uBox.x+uBox.z)*.5,(uBox.y+uBox.w)*.5);
    float hw=(uBox.z-uBox.x)*.5, bh=uBox.w-uBox.y;

    // shared dissolve for blast, fire and ash
    float edge=0.;
    if(uP==0||uP==1||uP==6){
      float fine=uP==6?.16:.10;
      float th=texture(uThr,uv).r+(fbm(p*(uP==6?46.:22.))-.5)*fine;
      float v=uV*1.24-.10;
      keep=smoothstep(-.012,.012,th-v);
      edge=(v>-.09)?exp(-abs(th-v)*(uP==6?34.:20.))*m:0.;
    }

    if(uP==0){                              // optic blast
      float charge=smoothstep(0.,.42,uC), fire=smoothstep(.42,.55,uC)*(1.-smoothstep(.25,.6,uV));
      vec2 dir=normalize(uAim), org=(uEyeA+uEyeB)*.5;
      float glow=0.;
      for(int i=0;i<2;i++){
        vec2 e=i==0?uEyeA:uEyeB; vec2 q=p-e;
        glow+=charge*uFaceW*uFaceW*.012/(dot(q*vec2(.55,1.5),q*vec2(.55,1.5))+uFaceW*uFaceW*.004);
      }
      vec2 q=p-org; float s=dot(q,dir), d=abs(dir.x*q.y-dir.y*q.x);
      float start=smoothstep(-uFaceW*.30,uFaceW*.04,s);
      float w=uFaceW*.10+max(s,0.)*.13;
      float wob=.82+.30*ns(vec2(s*14.-uT*26.,d*30.));
      float beam=start*fire*exp(-pow(d/(w*wob),2.)*2.2);
      float core=start*fire*exp(-pow(d/(w*.42),2.)*2.2);
      float halo=start*fire*.26*exp(-d/(w*1.7));
      over=vec3(.96,.05,.04); overA=clamp(beam*1.15,0.,1.);
      add+=vec3(1.,.16,.10)*(glow*.55+halo)*(1.-uV)+vec3(1.,.82,.72)*(core+pow(min(glow,1.6),2.)*.35*(1.-uV));
      light=vec3(1.,.07,.04)*(min(glow,1.)*.12+fire*.50*exp(-length(q)*3.6)+halo*1.2);
      add+=vec3(1.,.30,.10)*edge*1.7*tail;
    }
    else if(uP==1){                         // green fire ring
      vec2 q=(p-uFace)/vec2(1.,1.12); float r=length(q), a=atan(q.x,-q.y);
      float grow=smoothstep(.08,.55,uC), R=uFaceW*mix(.45,1.08,grow);
      float sweep=smoothstep(-.25,0.,grow*3.5-abs(a));
      float f=fbm(vec2(p.x*9.,p.y*7.+uT*2.6)), f2=fbm(vec2(cos(a),sin(a))*(2.4+r*5.)-vec2(cos(a),sin(a))*uT*.9+7.);
      float out_=r-R, lick=uFaceW*(.16+.95*f*(.55+.45*smoothstep(2.6,.4,abs(a)))*f2*1.7);
      float fl=out_>0.?1.-out_/lick:1.+out_/(uFaceW*.10);
      fl=clamp(fl,0.,1.)*sweep*grow*(1.-smoothstep(.35,.7,uV));
      vec3 fc=greenfire(fl*(.50+.75*f)); over=fc; overA=smoothstep(0.,.45,fl)*.92; add+=fc*.45;
      light=vec3(.03,.62,.17)*grow*exp(-abs(out_)*6.5)*(1.-uV)*(.85+.15*ns(vec2(uT*7.,2.))); rimA=grow*(1.-uV)*exp(-max(out_,0.)*3.); rimC=vec3(.15,1.,.35);
      float wall=clamp(edge*(.4+1.5*f),0.,1.);
      add+=greenfire(wall)*1.1*tail; float wa=smoothstep(.05,.6,wall)*.85*tail; over=mix(over,greenfire(wall),wa*(1.-overA)); overA=max(overA,wa);
    }
    else if(uP==2){                         // portal
      vec2 q=p-bc; float r=length(q), a=atan(q.y,q.x);
      float cover=length(vec2(hw,bh*.5))*1.06, back=min(.43,cover);
      float toFront=smoothstep(0.,.30,uV);
      float R=mix(back*smoothstep(0.,.8,uC),cover,toFront)*(1.-smoothstep(.34,.96,uV));
      float jag=(fbm(vec2(cos(a),sin(a))*3.+uT*1.6)-.5)*.022; R=max(R+jag*step(.02,R),0.);
      float inside=smoothstep(.006,-.006,r-R);
      float sw=a*2.+log(r+.05)*2.5-uT*.7;
      vec3 sky=mix(vec3(.03,.04,.16),vec3(.33,.10,.36),fbm(vec2(cos(sw),sin(sw))*2.+r*4.));
      sky+=vec3(.95,.45,.18)*pow(fbm(vec2(cos(sw),sin(sw))*3.-r*3.+uT*.2),3.)*1.3;
      vec2 sg=p*46., si=floor(sg); float st=h1(si); vec2 so=fract(sg)-.5-(vec2(h1(si+7.),h1(si+13.))-.5)*.6; sky+=step(.90,st)*exp(-dot(so,so)*(90.+500.*h1(si+3.)))*(.55+.45*sin(uT*3.+st*900.));
      base=mix(base,sky,inside); rimA=uC*(1.-smoothstep(.9,1.,uV)); rimC=vec3(1.,.50,.14); light=vec3(1.,.42,.10)*exp(-abs(r-R)*7.)*.9*uC*tail;
      keep=mix(1.,inside,smoothstep(.28,.34,uV));
      float d=abs(r-R);
      vec2 c1=vec2(cos(a-uT*1.6),sin(a-uT*1.6)); float str=ns(c1*9.+d*30.), spark=ns(c1*34.+vec2(0.,uT*3.));
      float ring=exp(-d*95.)*1.3+exp(-d*26.)*(.25+.9*str*str)+exp(-max(r-R,0.)*13.)*step(R,r)*pow(spark,5.)*1.8;
      ring*=smoothstep(.0,.06,R)+.25*step(.001,R);
      ring*=mix(1.-m,1.,toFront);
      add+=(vec3(1.,.46,.08)*ring+vec3(1.,.9,.6)*pow(min(ring,1.4),3.)*.6)*step(.001,uC)*step(uV,.985);
    }
    else if(uP==3){                         // telepath
      vec2 q=p-uHand; float r=length(q); vec2 dir=q/(r+.001);
      float amp=uC*(1.-smoothstep(.9,1.,uV));
      float wave=sin(r*48.-uT*10.)*exp(-r*1.5);
      vec2 disp=dir*wave*(.0035+.016*uV)*amp;
      vec2 wob=(vec2(fbm(p*7.+uT*.8),fbm(p*7.-uT*.7+9.))-.47)*.10*uV;
      vec2 pu=U(p+disp+wob);
      float ca=.004*amp*(1.+4.*uV);
      person=vec3(L(pu+vec2(ca,0)).r,L(pu).g,L(pu-vec2(ca,0)).b);
      pm=Ms(pu);
      if(uV<=0.) base=person;
      float lum=dot(person,vec3(.3,.59,.11));
      float e=3./360.;
      vec2 g=vec2(Ms(uv+vec2(e,0.))-Ms(uv-vec2(e,0.)),Ms(uv+vec2(0.,e))-Ms(uv-vec2(0.,e)));
      float rim=smoothstep(.05,1.1,length(g));
      vec3 glass=B(uv+g*.045+wob*.35)*1.05+vec3(.40,.30,.85)*rim*.7;
      float n=fbm(p*5.+vec2(0.,uT*.35));
      float toGlass=smoothstep(n*.55,n*.55+.30,uV*1.15), gone=smoothstep(.55,.98,uV+n*.08);
      if(uHasPlate>.5) person=mix(mix(person,vec3(lum)*vec3(.78,.70,1.15),min(uV*2.5,1.)*.6),glass,toGlass);
      keep=1.-gone;
      float rings=pow(max(0.,sin(r*30.-uT*7.)),14.)*exp(-r*2.1);
      add+=(vec3(.62,.36,1.)*rings*1.1+vec3(.35,.75,1.)*pow(max(0.,sin(r*30.-uT*7.-.5)),30.)*exp(-r*2.3)*.5)*amp*(1.-uV*.7);
      add+=vec3(.75,.55,1.)*.0016/(r*r+.0016)*amp*(1.-uV); light=(vec3(.16)+vec3(.24,.13,.62)*exp(-r*2.4))*amp;
    }
    else if(uP==4){                         // claws
      vec2 dir=normalize(vec2(uAim.x>=0.?.52:-.52,.85)), nn=vec2(-dir.y,dir.x);
      float gap=clamp(hw*.42,.07,.17), dd=dot(p-bc,nn), s=dot(p-bc,dir), Lh=bh*.62+.08;
      float jg=(ns(vec2(s*13.,1.))-.5)*.007;
      float acc=0.; vec3 pc=vec3(0.); float cut=0., vv=pow(uV,1.6), open=.05*smoothstep(0.,.25,uV);
      if(uV>0.){
        for(int i=0;i<4;i++){
          float fi=float(i), slide=(mod(fi,2.)<.5?1.:-1.)*vv*(1.15+.18*fi);
          vec2 src=p-dir*slide-nn*(fi-1.5)*open*(1.+vv*2.);
          float d0=dot(src-bc,nn)+(ns(vec2(dot(src-bc,dir)*13.,1.))-.5)*.007;
          float lo=i==0?-9.:(fi-2.)*gap, hi=i==3?9.:(fi-1.)*gap;
          float in_=smoothstep(-.002,.002,d0-lo)*smoothstep(-.002,.002,hi-d0);
          vec2 su=U(src); float a_=Ms(su)*in_*(1.-acc);
          pc+=L(su)*a_; acc+=a_;
          cut+=a_*(exp(-abs(d0-lo)*95.)+exp(-abs(d0-hi)*95.));
        }
        person=acc>.001?pc/acc:live; pm=acc; keep=1.-smoothstep(.72,.98,uV);
      }
      for(int i=0;i<3;i++){
        float fi=float(i), c=(fi-1.)*gap, prog=clamp(uC*2.1-fi*.28,0.,1.);
        float head=mix(-Lh,Lh,1.-pow(1.-prog,3.));
        float body=smoothstep(-Lh,-Lh+.12,s)*smoothstep(head+.01,head-.03,s);
        float wd=.0085*(1.-pow(abs(s)/Lh,2.)*.8)+.001;
        float d=abs(dd+jg-c);
        float cool=1.-smoothstep(.0,.35,uV);
        add+=(vec3(1.,.95,.80)*exp(-pow(d/wd,2.))*1.5+vec3(1.,.62,.10)*exp(-d*42.)*.65)*body*cool*step(.001,prog);
      }
      add+=vec3(1.,.70,.20)*cut*.8*(1.-uV);
    }
    else if(uP==5){                         // rainbow beam
      float e=uV*uV, sh=1.-smoothstep(.72,1.,uV);
      float w=max(hw*1.12,.16)*smoothstep(0.,.35,uC)*sh, x=(p.x-bc.x)/max(w,.001);
      float down=smoothstep(0.,.34,uC*1.9-uv.y-.05*ns(vec2(p.x*9.,uT*3.)));
      float body=smoothstep(1.,.82,abs(x)), soft=exp(-max(abs(x)-1.,0.)*w*16.);
      float str=ns(vec2(x*15.,uv.y*2.2+uT*7.))*.6+ns(vec2(x*42.,uv.y*3.+uT*11.))*.4;
      vec3 rb=mix(spectrum(x*.5+.5),vec3(1.),.10+.42*pow(str,3.)+.25*exp(-x*x*5.));
      vec2 src=vec2(bc.x+(p.x-bc.x)/(1.-.62*e), uBox.w-(uBox.w-(p.y+e*1.35))/(1.+e*1.7));
      vec2 su=U(src); person=L(su); pm=Ms(su)*mix(1.,smoothstep(0.,.30,1.-su.y),smoothstep(0.,.10,e)); keep=1.-smoothstep(.50,.80,uV);
      person=mix(person,vec3(1.),smoothstep(.12,.55,uV)*.85);
      base=mix(base,rb*(.55+.6*str),body*down*.80); ru=su; rimA=down*.9*sh; rimC=rb; light=rb*.32*down*exp(-max(abs(x)-1.,0.)*w*5.)*sh;
      over=rb*(.65+.6*str); overA=body*down*(.08+.60*smoothstep(.1,.5,uV))*sh;
      add+=rb*soft*down*.30*step(.001,w)*sh;
      add+=vec3(1.)*exp(-pow(abs(x),2.)*7.)*down*smoothstep(.35,.7,uV)*sh*.7;
      float fy=min(uBox.w,.985); add+=rb*exp(-abs(uv.y-fy)*24.)*exp(-pow(abs(p.x-bc.x)/(w*2.1+.001),2.))*smoothstep(.55,.9,uC)*sh*.7;
    }
    else if(uP==6){                         // ash
      float lum=dot(person,vec3(.3,.59,.11));
      float th=texture(uThr,uv).r, near=smoothstep(.24,.0,th-(uV*1.24-.10));
      person=mix(person,vec3(lum)*vec3(.62,.58,.54)*(.7+.6*fbm(p*60.)),near*step(.001,uV));
      add+=vec3(1.,.42,.12)*pow(edge,3.)*.55*tail;
      add+=vec3(1.,.86,.62)*.0009/(dot(p-uHand,p-uHand)+.0009)*uC*(1.-smoothstep(0.,.12,uV));
    }
    else if(uP==7){                         // gold rings
      float e=smoothstep(.02,.80,uV), mid=mix(uBox.y,uBox.w,.55);
      float yT=mix(uBox.y-.06,mid,e), yB=mix(uBox.w+.04,mid,e);
      float rx=max(hw*1.16,.18)*(1.-smoothstep(.80,.99,uV)), ry=rx*.20+.0005;
      float cx=clamp(1.-pow((p.x-bc.x)/max(rx,.001),2.),0.,1.), curve=ry*sqrt(cx);
      if(uV>0.) keep=smoothstep(-.004,.004,p.y-(yT+curve))*smoothstep(-.004,.004,(yB+curve)-p.y);
      if(uV>.82) keep=0.;
      vec3 rg=vec3(0.); float ra=0.;
      for(int i=0;i<5;i++){
        float fi=float(i), at=smoothstep(0.,1.,clamp(uC*1.7-fi*.16,0.,1.));
        float y=mix(uBox.y,min(uBox.w,1.),(fi+.6)/5.2)+(1.-at)*(1.15-fi*.05)+.012*sin(uT*2.2+fi*1.3);
        y=clamp(y,yT,yB+(uV>0.?0.:2.));
        float tl=.10*sin(uT*1.1+fi*2.1)*(1.-e); vec2 q=p-vec2(bc.x,y); q=vec2(q.x*cos(tl)+q.y*sin(tl),q.y*cos(tl)-q.x*sin(tl));
        vec2 k=q/vec2(rx,ry); float l=length(k), g=length(k/vec2(rx,ry));
        float d=(l-1.)*l/max(g,.001), th=.0135*(.75+.35*k.y);
        float front=step(0.,q.y), vis=mix(1.-m*pm*keep,1.,front);
        float a=atan(k.y,k.x);
        float band=smoothstep(th,th-.004,abs(d));
        float sp=pow(.5+.5*cos(a*2.-uT*3.+fi),7.), sh=.5+.5*(d/th);
        vec3 gold=mix(vec3(1.,.84,.38),vec3(.52,.27,.03),sh)*(.72+.35*front)+vec3(1.,.95,.75)*sp*.75;
        gold*=1.-.55*smoothstep(.80,.98,abs(fract(a*7.64+uT*.25)-.5)*2.)*smoothstep(.55,.2,abs(d)/th);
        float A=band*vis*step(.01,at);
        rg=mix(rg,gold,A); ra=max(ra,A);
        add+=vec3(1.,.66,.16)*exp(-abs(d)*46.)*.33*vis*at*tail;
      }
      over=rg; overA=ra*tail; light=vec3(1.,.66,.22)*.30*uC*tail; rimA=uC*.55*tail; rimC=vec3(1.,.74,.32);
      add+=vec3(1.,.78,.35)*.004/(dot((p-vec2(bc.x,mid))*vec2(1.,1.6),(p-vec2(bc.x,mid))*vec2(1.,1.6))+.004)*smoothstep(.62,.86,uV)*tail;
    }

    // light from the effect falls on you and the room, and wraps round your outline
    if(rimA>.001){ float sl=length(slope(ru,.011))+length(slope(ru,.024))*.6; person+=rimC*rimA*pow(clamp(sl*.62,0.,1.),1.6)*(.18+.72*dot(person,vec3(.333)))*.85; }
    float glows=(uP==4||uP==6)?0.:1., fc_=smoothstep(0.,.35,uC);
    vec3 lit=1.+(light-glows*.26)*fc_*(1.-smoothstep(.50,.97,uV));
    base*=lit; person*=lit;
    vec3 col=mix(base,person,clamp(pm*keep,0.,1.));
    if(uHasPlate>.5) col=mix(col,B(uv),smoothstep(.93,1.,uV));
    float env=uC>0.?1.:0.;
    float fadeC=smoothstep(0.,.12,uC);
    col=mix(col,over,overA*fadeC);
    col=screen(col,add*env*fadeC);
    o=vec4(col,1.);
  }`;

  // --- steel mask: an original faceted helm, in face units (x -1..1 ear to ear, y -1.2 brow .. 1.2 chin)
  // Each plate: outline points for the wearer's right half, light level, order in which it locks on.
  const PLATES = [
    { pts: [[0, -1.62], [-0.20, -1.22], [-0.17, -0.20], [0, -0.14]], l: 0.92, o: 0 },
    { pts: [[-0.20, -1.22], [-0.62, -1.40], [-0.86, -0.92], [-0.80, -0.40], [-0.45, -0.34], [-0.17, -0.20]], l: 0.66, o: 1 },
    { pts: [[-0.86, -0.92], [-1.06, -0.62], [-1.08, 0.02], [-0.88, -0.10], [-0.80, -0.40]], l: 0.36, o: 2 },
    { pts: [[0, -0.14], [-0.17, -0.20], [-0.19, -0.02], [-0.27, 0.42], [0, 0.52]], l: 0.84, o: 0 },
    { pts: [[-0.19, -0.02], [-0.46, -0.06], [-0.74, -0.18], [-0.88, -0.10], [-0.82, 0.42], [-0.52, 0.62], [-0.27, 0.42]], l: 0.58, o: 2 },
    { pts: [[-0.88, -0.10], [-1.08, 0.02], [-0.98, 0.62], [-0.72, 0.98], [-0.52, 0.62], [-0.82, 0.42]], l: 0.30, o: 3 },
    { pts: [[0, 0.52], [-0.27, 0.42], [-0.52, 0.62], [-0.34, 1.02], [0, 0.94]], l: 0.70, o: 3 },
    { pts: [[0, 0.94], [-0.34, 1.02], [-0.52, 0.62], [-0.72, 0.98], [-0.36, 1.34], [0, 1.50]], l: 0.44, o: 4 }
  ];
  const EYE = [[-0.19, -0.19], [-0.45, -0.33], [-0.78, -0.40], [-0.72, -0.19], [-0.45, -0.08], [-0.21, -0.05]];
  const RIM = [[0, -1.62], [-0.20, -1.24], [-0.62, -1.40], [-0.86, -0.92], [-1.06, -0.62], [-1.08, 0.02], [-0.98, 0.62], [-0.72, 0.98], [-0.36, 1.34], [0, 1.50]];

  const drawMask = (g, face, H, t, cast, v) => {
    const s = face.w * H * 0.61, yaw = face.yaw * 0.95, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const proj = (x, y) => { const z = Math.sqrt(Math.max(0, 1.25 - x * x)) * 0.75; return [(x * cy + z * sy - 0.35 * sy) * s, y * s * 0.98]; };
    const out = ease(clamp((v - 0.72) / 0.24));
    g.save();
    g.translate(face.center.x * H, (face.center.y + 0.02 * face.w) * H + out * s * 0.5);
    g.rotate(face.roll + out * 0.18);
    g.globalAlpha = 1 - out;
    const path = (pts, mx) => { g.beginPath(); pts.forEach(([x, y], i) => { const q = proj(x * mx, y); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); };
    // void behind the eye slits
    const eyesOn = ease(clamp((cast - 0.62) / 0.2));
    g.beginPath();                            // dark lining, so no skin shows between the plates
    [...RIM, ...RIM.slice(1, -1).reverse().map(([x, y]) => [-x, y])].forEach(([x, y], i) => { const q = proj(x, y); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); });
    g.closePath(); const dark = ease(clamp((cast - 0.18) / 0.2));
    g.shadowColor = `rgba(0,0,0,${0.55 * dark})`; g.shadowBlur = s * 0.22; g.shadowOffsetY = s * 0.08; g.fillStyle = `rgba(5,12,10,${dark})`; g.fill(); g.shadowColor = 'transparent';
    for (const mx of [1, -1]) for (const pl of PLATES) {
      const k = clamp((cast - 0.04 - pl.o * 0.075) / 0.24);
      if (k <= 0) continue;
      const land = 1 - Math.pow(1 - k, 3), heat = clamp(1 - (cast - 0.28 - pl.o * 0.075) / 0.42);
      const cx = pl.pts.reduce((a, q) => a + q[0], 0) / pl.pts.length * mx, cyy = pl.pts.reduce((a, q) => a + q[1], 0) / pl.pts.length;
      g.save();
      g.translate(cx * s * 1.5 * (1 - land), cyy * s * 0.9 * (1 - land));
      g.globalAlpha *= Math.min(1, k * 2.5);
      path(pl.pts, mx);
      const a = proj(pl.pts[0][0] * mx, pl.pts[0][1]), b = proj(pl.pts[Math.floor(pl.pts.length / 2)][0] * mx, pl.pts[Math.floor(pl.pts.length / 2)][1]);
      const lit = clamp(pl.l * (mx === 1 ? 1 : 0.8) + yaw * 0.25 * mx);
      const steel = (q) => { const c = clamp(q); return `rgb(${28 + 205 * c | 0},${34 + 206 * c | 0},${44 + 206 * c | 0})`; };
      const gr = g.createLinearGradient(a[0], a[1], b[0], b[1]);
      gr.addColorStop(0, steel(lit + 0.16)); gr.addColorStop(0.45, steel(lit * 0.72)); gr.addColorStop(0.55, steel(lit * 0.92)); gr.addColorStop(1, steel(lit * 0.5));
      g.fillStyle = gr; g.fill();
      g.save(); g.clip();
      // brushed grain, following the plate
      const span = s * 0.75, mid = proj(cx, cyy), ga = (pl.o * 0.5 - 0.7) * mx;
      g.translate(mid[0], mid[1]); g.rotate(ga); g.lineWidth = Math.max(0.5, s * 0.005);
      for (let i = 0; i < 26; i++) {
        const f = Math.sin((pl.o * 7 + pl.l * 91 + i * 13) * 43.7) * 4375.5, q = f - Math.floor(f), yy = (i / 26 - 0.5) * span * 1.7;
        g.strokeStyle = i % 2 ? `rgba(255,255,255,${0.03 + q * 0.09})` : `rgba(0,0,0,${0.03 + q * 0.12})`;
        g.beginPath(); g.moveTo(-span, yy); g.lineTo(span, yy + (q - 0.5) * s * 0.06); g.stroke();
      }
      g.rotate(-ga); g.translate(-mid[0], -mid[1]);
      // a highlight that slides as the head turns, and firelight from the ring on the outer plates
      const sweep = (Math.sin(t * 0.7) * 0.25 - yaw * 1.4) * s, hl = g.createLinearGradient(sweep - s * 0.55, -s, sweep + s * 0.55, s * 0.5);
      hl.addColorStop(0.3, 'rgba(255,255,255,0)'); hl.addColorStop(0.5, `rgba(255,255,255,${0.10 + 0.24 * pl.l})`); hl.addColorStop(0.7, 'rgba(255,255,255,0)');
      g.fillStyle = hl; g.fillRect(-2 * s, -2 * s, 4 * s, 4 * s);
      const fire = g.createRadialGradient(0, 0, s * 0.55, 0, 0, s * 1.7), fl = ease(cast * 1.6) * (0.8 + 0.2 * Math.sin(t * 11) * Math.sin(t * 7.3));
      fire.addColorStop(0, 'rgba(30,220,90,0)'); fire.addColorStop(1, `rgba(40,255,110,${0.62 * fl})`);
      g.globalCompositeOperation = 'overlay'; g.fillStyle = fire; g.fillRect(-2 * s, -2 * s, 4 * s, 4 * s);
      g.restore();
      if (heat > 0) { path(pl.pts, mx); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,${70 + 90 * heat | 0},${20 * heat | 0},${0.6 * heat * heat})`; g.fill(); g.globalCompositeOperation = 'source-over'; }
      // bevel: light on the upper edges, a thin dark seam between plates
      g.save(); path(pl.pts, mx); g.clip(); g.lineJoin = 'round';
      g.lineWidth = s * 0.05; g.strokeStyle = `rgba(240,248,255,${0.16 + 0.3 * pl.l})`; g.save(); g.translate(0, s * 0.012); path(pl.pts, mx); g.stroke(); g.restore();
      g.lineWidth = s * 0.03; g.strokeStyle = 'rgba(8,12,18,.62)'; path(pl.pts, mx); g.stroke(); g.restore();
      g.restore();
    }
    if (eyesOn > 0) {
      g.globalCompositeOperation = 'lighter';
      const pulse = 0.8 + 0.2 * Math.sin(t * 6);
      for (const mx of [1, -1]) {
        const q = proj(-0.46 * mx, -0.23), rg = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], s * 0.42);
        rg.addColorStop(0, `rgba(190,255,190,${0.9 * eyesOn * pulse})`); rg.addColorStop(0.25, `rgba(40,240,110,${0.55 * eyesOn})`); rg.addColorStop(1, 'rgba(0,120,40,0)');
        g.save(); path(EYE, mx); g.clip(); g.fillStyle = rg; g.fillRect(q[0] - s, q[1] - s, 2 * s, 2 * s); g.restore();
        g.globalAlpha *= 0.35; g.fillStyle = rg; g.fillRect(q[0] - s, q[1] - s, 2 * s, 2 * s); g.globalAlpha = 1 - out;
      }
    }
    g.restore();
  };

  const GW = 128, GH = 72;                    // grid for the dissolve order and particle births
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const vnoise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
  };

  M.Effects = class {
    constructor() {
      this.canvas = document.createElement('canvas');
      const gl = (this.gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }));
      if (!gl) throw new Error('WebGL2 is not available');
      this.lost = false; this.q = 1;
      this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
      this.canvas.addEventListener('webglcontextrestored', () => { this.init(); this.lost = false; this.plateDirty = true; });
      this.thr = new Uint8Array(GW * GH);
      this.parts = [];
      this.small = document.createElement('canvas'); this.small.width = GW; this.small.height = GH;
      this.sctx = this.small.getContext('2d', { willReadFrequently: true });
      this.gain = [1, 1, 1];
      this.box = [0.5, 0.1, 1.2, 1];
      this.init();
    }
    init() {
      const gl = this.gl;
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
      const pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
      this.loc = {};
      for (const n of 'uVid uPlate uMask uThr uT uC uV uAsp uFaceW uHasPlate uP uGain uEyeA uEyeB uFace uHand uAim uBox'.split(' ')) this.loc[n] = gl.getUniformLocation(pr, n);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      this.tex = [0, 1, 2, 3].map((i) => {
        const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        return t;
      });
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      ['uVid', 'uPlate', 'uMask', 'uThr'].forEach((n, i) => gl.uniform1i(this.loc[n], i));
    }
    setPlate(canvas) { this.plate = canvas; this.plateDirty = true; }
    setMask(mask) {                            // {data:Uint8Array,w,h}
      const was = this.mask, t = performance.now();
      if (mask && was && was.w === mask.w && was.h === mask.h && t - this.maskAt < 200) { const a = mask.data, b = was.data; for (let i = 0; i < a.length; i++) a[i] = (a[i] * 3 + b[i]) >> 2; }
      this.maskAt = t; this.mask = mask; this.maskDirty = true;
      if (!mask) return;
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0, n = 0; const { data, w, h } = mask;
      const cols = new Uint16Array(w), rows = new Uint16Array(h);
      for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) if (data[y * w + x] > 128) { cols[x]++; rows[y]++; n++; }
      for (let x = 0; x < w; x += 4) if (cols[x] > 1) { x0 = Math.min(x0, x / w); x1 = Math.max(x1, (x + 4) / w); }
      for (let y = 0; y < h; y += 4) if (rows[y] > 1) { y0 = Math.min(y0, y / h); y1 = Math.max(y1, (y + 4) / h); }
      this.coverage = n / ((w >> 2) * (h >> 2));
      if (this.coverage > 0.01) this.rawBox = [x0, y0, x1, y1];
    }
    // match the captured background to the light in the room now
    matchLight(live) {
      if (!this.plate || !this.mask) return null;
      const g = this.sctx, w = 64, h = 36, { data, w: mw, h: mh } = this.mask;
      g.drawImage(live, 0, 0, w, h); const a = g.getImageData(0, 0, w, h).data;
      g.drawImage(this.plate, 0, 0, w, h); const b = g.getImageData(0, 0, w, h).data;
      const s = [0, 0, 0], q = [0, 0, 0]; let n = 0; const keep = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (data[Math.floor((y + 0.5) / h * mh) * mw + Math.floor((x + 0.5) / w * mw)] > 20) continue;
        if (Math.max(a[i], a[i + 1], a[i + 2], b[i], b[i + 1], b[i + 2]) > 245 || b[i + 1] < 10) continue;
        n++; keep.push(i); for (let c = 0; c < 3; c++) { s[c] += a[i + c]; q[c] += b[i + c]; }
      }
      if (n < 120) return null;
      const tgt = s.map((v, c) => clamp(v / (q[c] || 1), 0.65, 1.5));
      this.gain = this.gain.map((v, c) => v + (tgt[c] - v) * (this.gainSet ? 0.2 : 1)); this.gainSet = true;
      let err = 0; for (const i of keep) for (let c = 0; c < 3; c++) err += Math.abs(a[i + c] - b[i + c] * tgt[c]);
      return err / (n * 3);
    }
    // true when the saved background matches the live picture where the person is
    personInPlate(live) {
      if (!this.plate || !this.mask || this.coverage < 0.03) return false;
      const g = this.sctx, w = 64, h = 36, { data, w: mw, h: mh } = this.mask, G = this.gain;
      g.drawImage(live, 0, 0, w, h); const a = g.getImageData(0, 0, w, h).data; g.drawImage(this.plate, 0, 0, w, h); const b = g.getImageData(0, 0, w, h).data;
      let n = 0, same = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (data[Math.floor((y + 0.5) / h * mh) * mw + Math.floor((x + 0.5) / w * mw)] < 200) continue; const i = (y * w + x) * 4; n++; if (Math.abs(a[i] - b[i] * G[0]) + Math.abs(a[i + 1] - b[i + 1] * G[1]) + Math.abs(a[i + 2] - b[i + 2] * G[2]) < 60) same++; }
      return n > 40 && same / n > 0.62;
    }
    // order in which cells dissolve, fixed when a vanish or return starts
    prepare(power, face, asp, wind) {
      this.wind = wind; this.parts = [];
      const [bx0, by0, bx1, by1] = this.rawBox || [0.25, 0.1, 0.75, 1];
      const far = Math.hypot((bx1 - bx0) * asp, by1 - by0) * 0.9;
      const o = this.eyes || { x: (bx0 + bx1) / 2 * asp, y: by0 + 0.2 };
      this.born = new Uint8Array(GW * GH);
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
        const u = (x + 0.5) / GW, v = (y + 0.5) / GH, n = vnoise(u * asp * 9, v * 9) * 0.65 + vnoise(u * asp * 23, v * 23) * 0.35;
        let k;
        if (power === 'optic') k = Math.hypot(u * asp - o.x, v - o.y) / far * 0.86 + n * 0.14;
        else if (power === 'mask') k = (by1 - v) / (by1 - by0) * 0.80 + n * 0.20;
        else { const xr = (u - bx0) / (bx1 - bx0); k = (wind > 0 ? 1 - xr : xr) * 0.50 + (v - by0) / (by1 - by0) * 0.12 + n * 0.38; }
        this.thr[y * GW + x] = clamp(k) * 255;
      }
      this.thrDirty = true;
    }
    // s: {power index or -1, c, v, t, dt, live, face, asp, hand, aim, back}
    render(s, out2d, W, H) {
      const gl = this.gl;
      if (this.lost) { out2d.drawImage(s.v > 0.5 && this.plate ? this.plate : s.live, 0, 0, W, H); return; }
      const w = Math.round(W * this.q), h = Math.round(H * this.q);
      if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
      gl.viewport(0, 0, w, h);
      const up = (i, src) => { gl.activeTexture(gl.TEXTURE0 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); };
      const up8 = (i, d, w, h) => { gl.activeTexture(gl.TEXTURE0 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, d); };
      if (s.power >= 0) up(0, s.live);
      if (this.plateDirty && this.plate) { up(1, this.plate); this.plateDirty = false; }
      if (this.maskDirty) { this.mask ? up8(2, this.mask.data, this.mask.w, this.mask.h) : up8(2, new Uint8Array(1), 1, 1); this.maskDirty = false; }
      if (this.thrDirty) { up8(3, this.thr, GW, GH); this.thrDirty = false; }
      const L = this.loc, asp = s.asp, f = s.face, raw = this.rawBox || [0.25, 0.1, 0.75, 1];
      const tgt = [raw[0] * asp, raw[1], raw[2] * asp, raw[3]];
      if (s.v < 0.02) this.box = this.box.map((b, i) => b + (tgt[i] - b) * 0.25);
      const fw = f ? f.w : 0.28, fc = f ? f.center : { x: (this.box[0] + this.box[2]) / 2, y: this.box[1] + 0.2 };
      const ea = f ? f.eyeA : { x: fc.x - fw * 0.22, y: fc.y - 0.02 }, eb = f ? f.eyeB : { x: fc.x + fw * 0.22, y: fc.y - 0.02 };
      this.eyes = { x: (ea.x + eb.x) / 2, y: (ea.y + eb.y) / 2 };
      gl.uniform1f(L.uT, s.t % 1000); gl.uniform1f(L.uC, s.c); gl.uniform1f(L.uV, s.v); gl.uniform1f(L.uAsp, asp);
      gl.uniform1f(L.uFaceW, fw); gl.uniform1f(L.uHasPlate, this.plate ? 1 : 0); gl.uniform1i(L.uP, s.power);
      gl.uniform3fv(L.uGain, this.gain); gl.uniform2f(L.uEyeA, ea.x, ea.y); gl.uniform2f(L.uEyeB, eb.x, eb.y);
      gl.uniform2f(L.uFace, fc.x, fc.y); gl.uniform2f(L.uHand, s.hand.x * asp, s.hand.y); gl.uniform2f(L.uAim, s.aim.x, s.aim.y);
      gl.uniform4fv(L.uBox, this.box);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      out2d.drawImage(this.canvas, 0, 0, W, H);

      const id = s.power >= 0 ? M.POWERS[s.power].id : '';
      if (id === 'mask') drawMask(out2d, f || { w: fw, center: fc, roll: 0, yaw: 0 }, H, s.t, s.c, s.v);
      this.particles(s, id, out2d, W, H);
    }
    particles(s, id, g, W, H) {
      const P = this.parts, dt = Math.min(0.05, s.dt), burn = id === 'optic' || id === 'mask' || id === 'snap';
      if (burn && s.v > 0 && s.v < 1 && this.mask) {
        const { data, w, h } = this.mask, v = (s.v * 1.24 - 0.1) * 255, ash = id === 'snap';
        this.sctx.drawImage(s.live, 0, 0, GW, GH);
        const px = this.sctx.getImageData(0, 0, GW, GH).data;
        for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
          const i = y * GW + x, passed = s.back ? this.thr[i] > v : this.thr[i] < v;
          if (!passed || this.born[i]) continue;
          this.born[i] = 1;
          if (data[Math.floor((y + 0.5) / GH * h) * w + Math.floor((x + 0.5) / GW * w)] < 110) continue;
          const k = ash ? 2 : Math.random() < 0.3 ? 1 : 0;
          for (let j = 0; j < k && P.length < 4200; j++) {
            const life = ash ? 0.9 + Math.random() * 1.1 : 0.5 + Math.random() * 0.7;
            const vx = ash ? this.wind * (0.10 + Math.random() * 0.38) : (Math.random() - 0.5) * 0.16, vy = ash ? -0.03 - Math.random() * 0.15 : -0.12 - Math.random() * 0.3;
            const dark = 0.45 + Math.random() * 0.35, gx = px[i * 4], gy = px[i * 4 + 1], gz = px[i * 4 + 2], lum = (gx * 0.3 + gy * 0.59 + gz * 0.11);
            const mixc = (c) => (lum * 0.65 + c * 0.35) * dark | 0;
            const ember = ash ? Math.random() < 0.05 : true;
            P.push({
              x: (x + Math.random()) / GW * W, y: (y + Math.random()) / GH * H, vx: vx * H, vy: vy * H, a: 0, life, back: s.back,
              r: H * (ash ? 0.0016 + Math.random() * 0.0042 : 0.0012 + Math.random() * 0.002), ph: Math.random() * 6, spin: (Math.random() - 0.5) * 9,
              ember, col: ember ? (id === 'mask' ? '120,255,150' : '255,140,60') : `${mixc(gx)},${mixc(gy)},${mixc(gz)}`
            });
          }
        }
      }
      if (!P.length) return;
      let n = 0; g.save();
      for (const q of P) {
        q.a += dt; if (q.a >= q.life) continue; P[n++] = q;
        const age = q.back ? q.life - q.a : q.a;   // returning: the ash flies home
        const x = q.x + q.vx * age * (1 + age * 0.9) + Math.sin(q.ph + age * 5) * H * 0.012 * age, y = q.y + q.vy * age + Math.cos(q.ph + age * 4) * H * 0.014 * age;
        const al = q.back ? 1 : 1 - Math.pow(q.a / q.life, 2), r = q.r * (q.back ? 1 : 1 - 0.5 * q.a / q.life);
        g.fillStyle = `rgba(${q.col},${al.toFixed(2)})`;
        const an = q.ph + age * q.spin, cs = Math.cos(an) * r, sn = Math.sin(an) * r, th = 0.35 + 0.5 * Math.abs(Math.sin(an * 1.7));
        if (q.ember) { g.globalCompositeOperation = 'lighter'; g.beginPath(); g.arc(x, y, r * 0.55, 0, 6.3); g.fill(); g.fillStyle = `rgba(${q.col},${(al * 0.16).toFixed(2)})`; g.beginPath(); g.arc(x, y, r * 1.9, 0, 6.3); g.fill(); g.globalCompositeOperation = 'source-over'; }
        else { g.beginPath(); g.moveTo(x + cs * 1.3, y + sn * 1.3); g.lineTo(x - sn * th, y + cs * th); g.lineTo(x - cs, y - sn); g.lineTo(x + sn * th * 0.7, y - cs * th * 0.7); g.fill(); }
      }
      P.length = n; g.restore();
    }
  };
})();
