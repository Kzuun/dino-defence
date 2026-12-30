/** Overflater, himmel og myke partikler. Alt regnes ut i skyggeleggeren, så spillet trenger ingen bildefiler. */
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';

export type Quality = 'lav' | 'middels' | 'hoy' | 'ultra';
export const QUALITY: Record<Quality, { name: string; shadow: number; detail: boolean; grass: number; post: boolean; samples: number; lights: boolean; dpr: number; ao: number }> = {
  lav: { name: 'Lav', shadow: 0, detail: false, grass: 0, post: false, samples: 1, lights: false, dpr: 1, ao: 0 },
  middels: { name: 'Middels', shadow: 1024, detail: true, grass: 0.4, post: true, samples: 1, lights: false, dpr: 1, ao: 0 },
  hoy: { name: 'Høy', shadow: 2048, detail: true, grass: 1, post: true, samples: 4, lights: true, dpr: 1.5, ao: 7 },
  ultra: { name: 'Ultra', shadow: 4096, detail: true, grass: 1, post: true, samples: 4, lights: true, dpr: 2, ao: 14 },
};
/** Hva flaten er laget av. Ligger i alfakanalen til fargen på hvert hjørne. */
export const KIND = { plain: 1, wood: 0.9, metal: 0.8, stone: 0.7, leaf: 0.6, energy: 0.5 };
type Mode = 'SWIRL' | 'WATER' | 'BUILD' | 'TREE' | 'GRASS' | 'GROUND' | 'BEAST' | 'HUMAN' | 'SKY' | 'SOFT';
/** Felles for alle materialer: tid og om detaljene er på. */
export const shared = { time: 0, detail: true, dim: 0 };

const NOISE = `
float ddH2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ddN2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ddH2(i),ddH2(i+vec2(1.,0.)),f.x),mix(ddH2(i+vec2(0.,1.)),ddH2(i+vec2(1.,1.)),f.x),f.y);}
float ddF2(vec2 p){return ddN2(p)*.5+ddN2(p*2.03+7.1)*.25+ddN2(p*4.1+3.7)*.125+ddN2(p*8.3)*.0625;}
float ddN3(vec3 p){float z=floor(p.z),f=fract(p.z);f=f*f*(3.-2.*f);return mix(ddN2(p.xy+z*37.17),ddN2(p.xy+(z+1.)*37.17),f);}
`;
const DIFFUSE = `
float ddDist=length(vEyePosition.xyz-vPositionW),ddFade=1.-smoothstep(14.,38.,ddDist);
#ifdef DD_BUILD
{ float k=ddK; vec3 q=ddP;
  #ifdef DD_DETAIL
  vec3 an=abs(ddN); vec2 uv=an.y>an.x&&an.y>an.z?q.xz:(an.x>an.z?q.zy:q.xy);
  if(k>.85&&k<.95){ // tre: årer langs planken
    vec2 g=vec2(uv.x*26.,uv.y*2.6); float r=ddN2(g+ddN2(uv*3.)*4.),l=ddN2(g*2.7+9.); ddBump=(r*.6+l*.4)*.012*ddFade; baseColor.rgb*=mix(1.,.66+r*.44+l*.2,.35+.65*ddFade); ddGloss=.05; }
  else if(k>.75&&k<.85){ // metall: riper, slitasje og glans
    float s=ddN2(vec2(uv.x*6.,uv.y*70.)),w=ddF2(uv*4.3+q.yz*1.7); ddBump=s*.0015*ddFade; baseColor.rgb*=.84+.2*w+.12*s*ddFade; baseColor.rgb=mix(baseColor.rgb,vec3(.46,.29,.18),smoothstep(.58,.74,w)*.22*ddFade); ddGloss=.85-.6*smoothstep(.5,.7,w); }
  else if(k>.65&&k<.75){ // stein
    float n=ddF2(uv*3.2+q.zx),m=ddN2(uv*21.); ddBump=(n*.05+m*.008)*ddFade; baseColor.rgb*=.68+n*.5+m*.13*ddFade; ddGloss=.08; }
  else if(k>.95){ float n=ddF2(uv*5.); baseColor.rgb*=.88+n*.24; ddGloss=.3; }
  #endif
  if(k<.55){ ddGlow=1.; baseColor.rgb*=1.05+.2*sin(ddTime*3.+q.y*5.+q.z*4.); }
  else baseColor.rgb*=mix(.74,1.,smoothstep(-.1,.75,vPositionW.y)); }
#endif
#ifdef DD_TREE
{ baseColor.rgb*=mix(vec3(.9,.97,.86),vec3(1.13,1.07,.86),ddSeed);
  #ifdef DD_DETAIL
  if(ddK<.65){ float n=ddN3(vPositionW*3.1),m=ddN3(vPositionW*9.7); baseColor.rgb*=.66+.42*n+.26*m*ddFade; ddBump=(n*.12+m*.05)*ddFade; ddLeaf=1.; }
  else { float r=ddN2(vec2(atan(ddP.x,ddP.z)*9.+ddP.y*.5,ddP.y*3.)); float n=ddF2(ddP.xz*2.+ddP.y*2.3); baseColor.rgb*=.62+.38*r+.3*n; ddBump=(r*.03+n*.06)*ddFade; }
  #endif
}
#endif
#ifdef DD_GRASS
baseColor.rgb*=mix(.72,1.22,clamp(ddP.y*2.4,0.,1.))*mix(vec3(.92,.98,.9),vec3(1.12,1.04,.82),ddSeed);
#endif
#ifdef DD_GROUND
{ vec2 g=vPositionW.xz; float w=ddK;
  #ifdef DD_DETAIL
  float n=ddF2(g*.9),f=ddN2(g*7.3),b=ddN2(vec2(g.x*19.+n*5.,g.y*13.)),p=ddN2(g*3.4+40.);
  float e=smoothstep(.34,.6,w+(n-.45)*.75+(f-.5)*.18);
  vec3 grass=baseColor.rgb*(.7+.36*n+.16*f+.2*b*ddFade); grass=mix(grass,grass*mix(vec3(1.),vec3(1.2,1.06,.7),ddPat.x),smoothstep(.52,.78,p)*.5);
  float peb=smoothstep(.8,.85,ddN2(g*7.7+n*2.))*smoothstep(.45,.7,p)*ddFade; vec3 dirt=ddTint*(.68+.42*n+.2*f); dirt=mix(dirt,mix(ddTint,vec3(.6,.57,.52),.6)*(.8+.3*b),peb*.8);
  float cd=length(g); float st=(1.-smoothstep(5.6,6.6,cd+(n-.45)*2.4));
  if(st>.01){ float ring=floor(cd/1.05),ang=atan(g.y,g.x)*floor(3.+ring*5.)/6.2832; float ed=min(min(fract(cd/1.05),1.-fract(cd/1.05))*1.05,min(fract(ang),1.-fract(ang))*1.2); float jo=smoothstep(.03,.09,ed); vec3 sl=vec3(.56,.555,.52)*(.8+.22*ddH2(vec2(ring,floor(ang)))+.2*n)*mix(.55,1.,jo); dirt=mix(dirt,sl,st); e=max(e,st); ddBump+=jo*.03*st*ddFade; }
  baseColor.rgb=mix(grass,dirt,e); ddBump+=mix(b*.03+f*.03,f*.035+peb*.05+n*.04,e)*ddFade;
  #else
  baseColor.rgb=mix(baseColor.rgb*.95,ddTint*.86,smoothstep(.3,.7,w));
  #endif
}
#endif
#ifdef DD_BEAST
{ vec3 q=ddP*.42; float n=ddF2(q.zy+q.x*.3); float m;
  if(ddPat.x<.5) m=smoothstep(.1,.5,sin(q.z*3.4+n*7.)*.5+q.y*.18-.25);           // striper
  else if(ddPat.x<1.5) m=smoothstep(.56,.64,ddN3(q*1.9));                          // flekker
  else m=smoothstep(.42,.6,ddN3(q*.9))*.7;                                          // store skjolder
  baseColor.rgb=mix(baseColor.rgb,baseColor.rgb*ddTint,m*ddPat.y*smoothstep(-.55,.2,ddN.y));
  baseColor.rgb*=mix(vec3(1.22,1.16,1.),vec3(1.),smoothstep(-.75,-.05,ddN.y));
  #ifdef DD_DETAIL
  float s=ddN3(ddP*5.5); baseColor.rgb*=.86+.26*s*ddFade+.04; ddBump=(s*.03+n*.05)*ddFade; ddGloss=.22;
  #endif
}
#endif
#if !defined(DD_SKY) && !defined(DD_SOFT) && !defined(DD_WATER) && !defined(DD_SWIRL)
baseColor.rgb*=mix(.74,1.04,smoothstep(.36,.6,ddN2(vPositionW.xz*.028+ddTime*vec2(.022,.013))*.72+ddN2(vPositionW.xz*.07+ddTime*.03)*.28));
#endif
`;
const FINAL = `
#ifdef DD_BUILD
if(ddGlow>.5) color.rgb=max(color.rgb,baseColor.rgb*1.15);
#endif
#ifdef DD_TREE
color.rgb+=baseColor.rgb*ddLeaf*.16*pow(max(dot(-viewDirectionW,-vec3(-.45,-.8,.35)),0.),3.);
#endif
#if defined(DD_BEAST)||defined(DD_HUMAN)
color.rgb+=vec3(.75,.86,.9)*.3*pow(1.-max(dot(viewDirectionW,normalW),0.),3.)*(.35+.65*max(normalW.y+.3,0.));
#endif
#ifdef DD_SKY
{ vec3 d=normalize(vPositionW-vEyePosition.xyz); float h=max(d.y,0.); vec3 sun=normalize(vec3(.55,1.,-.42)); float s=max(dot(d,sun),0.);
  vec3 c=mix(ddTint,ddC1,smoothstep(0.,.2,h)); c=mix(c,ddC2,smoothstep(.15,.8,h));
  if(ddPat.x>.5){ vec2 sq=d.xz/(h+.3)*60.; float st=ddH2(floor(sq)); c+=vec3(.9,.92,1.)*smoothstep(.985,1.,st)*smoothstep(.45,.0,length(fract(sq)-.5))*smoothstep(.1,.4,h)*(.6+.4*sin(ddTime*2.+st*300.)); }
  c+=vec3(1.,.85,.55)*(pow(s,900.)*3.+pow(s,24.)*.16)*ddPat.y;
  vec2 q=d.xz/(h+.12)*1.1+ddTime*vec2(.006,.004); float n=ddF2(q)+ddF2(q*2.3+5.)*.3,l=ddF2(q+sun.xz*.12)+ddF2((q+sun.xz*.12)*2.3+5.)*.3;
  float a=smoothstep(.56,.8,n)*smoothstep(.015,.16,h); c=mix(c,mix(mix(ddTint,ddC2,.45),mix(ddTint,vec3(1.,.97,.92),.6),clamp(.62+(n-l)*3.5,0.,1.)),a*.92); if(ddDim>.01){ vec2 sq=d.xz/(h+.3)*70.; float st=ddH2(floor(sq)); c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(.1,.16,.34),ddDim); c+=vec3(.9,.95,1.)*step(.8,ddDim)*(1.-a)*smoothstep(.982,1.,st)*smoothstep(.45,.0,length(fract(sq)-.5))*smoothstep(.05,.3,h)*(.6+.4*sin(ddTime*2.+st*300.)); } color=vec4(c*.82,1.); }
#endif
#ifdef DD_WATER
{ vec2 g=vPositionW.xz; float t=ddTime; float n=ddN2(g*.8+vec2(t*.25,t*.17))*.6+ddN2(g*2.1-vec2(t*.33,-t*.2))*.4; float edge=smoothstep(0.,.35,ddK);
#ifdef DD_LAVA
  float v=ddF2(g*.55+vec2(t*.05,-t*.04)+n*.5); float crust=smoothstep(.42,.62,v+.18*(1.-edge)); vec3 c=mix(mix(ddC1*1.5,ddC2*1.25,n),vec3(.12,.07,.06),crust*.92); color=vec4(c,1.);
#else
  vec3 V=normalize(vEyePosition.xyz-vPositionW); float e=.35; float nx=ddN2((g+vec2(e,0.))*1.5+t*.3)-ddN2((g-vec2(e,0.))*1.5+t*.3),nz=ddN2((g+vec2(0.,e))*1.5+t*.3)-ddN2((g-vec2(0.,e))*1.5+t*.3);
  vec3 N=normalize(vec3(-nx*.35,1.,-nz*.35)); float fr=pow(1.-max(dot(N,V),0.),3.); vec3 L=normalize(vec3(.55,1.,-.42)); float sp=pow(max(dot(N,normalize(L+V)),0.),140.);
  vec3 c=mix(ddC1,ddC2,edge*.85+.1*n); c=mix(c,ddTint,fr*.65); c+=vec3(1.,.95,.8)*sp*1.4; float foam=smoothstep(.62,.8,n+(1.-edge)*.55); c=mix(c,vec3(.95),foam*.6*(1.-edge)); c*=mix(vec3(1.),vec3(.16,.22,.4),ddDim); color=vec4(c,mix(.72,.94,edge));
#endif
}
#endif
#ifdef DD_SWIRL
{ vec2 q=ddP.xy/1.35; float r=length(q),a=atan(q.y,q.x); float n=ddN2(vec2(a*1.6+r*5.-ddTime*1.4,r*4.-ddTime*.9)); float w=.5+.5*sin(a*3.+r*9.-ddTime*3.); vec3 c=mix(ddC1,ddC2,n*.7+w*.3)*(1.+.5*smoothstep(.4,0.,r)); color=vec4(c*.72,(1.-smoothstep(.86,1.,r))*.88); if(color.a<.01) discard; }
#endif
#ifdef DD_SOFT
{ vec2 q=ddP.xy*2.; float r=length(q); float a=1.-smoothstep(ddPat.x,1.,r);
  if(ddPat.y>0.) a*=mix(1.,smoothstep(.18,.62,ddN2(q*2.3+ddSeed*50.)*.7+ddN2(q*5.+ddSeed*31.)*.3+.22*(1.-r)),ddPat.y);
  color=vec4(vColor.rgb,vColor.a*a); if(color.a<.004) discard; }
#endif
`;

class Detail extends MaterialPluginBase {
  pat = [0, 0]; tint = Color3.White(); c1 = Color3.White(); c2 = Color3.White(); lava = false;
  constructor(m: StandardMaterial, private mode: Mode) {
    super(m, 'Detalj', 200, { DD_BUILD: false, DD_TREE: false, DD_GRASS: false, DD_GROUND: false, DD_BEAST: false, DD_HUMAN: false, DD_SKY: false, DD_SOFT: false, DD_WATER: false, DD_SWIRL: false, DD_LAVA: false, DD_DETAIL: false });
    this._enable(true);
  }
  getClassName() { return 'Detail'; }
  prepareDefines(d: any) { d['DD_' + this.mode] = true; d.DD_DETAIL = shared.detail; d.DD_LAVA = this.lava; }
  getUniforms() {
    return { ubo: [{ name: 'ddTime', size: 1, type: 'float' }, { name: 'ddDim', size: 1, type: 'float' }, { name: 'ddPat', size: 2, type: 'vec2' }, { name: 'ddTint', size: 3, type: 'vec3' }, { name: 'ddC1', size: 3, type: 'vec3' }, { name: 'ddC2', size: 3, type: 'vec3' }], vertex: 'uniform float ddTime;', fragment: 'uniform float ddTime;uniform float ddDim;uniform vec2 ddPat;uniform vec3 ddTint;uniform vec3 ddC1;uniform vec3 ddC2;' };
  }
  bindForSubMesh(u: any) { u.updateFloat('ddTime', shared.time); u.updateFloat('ddDim', shared.dim); u.updateFloat2('ddPat', this.pat[0], this.pat[1]); u.updateColor3('ddTint', this.tint); u.updateColor3('ddC1', this.c1); u.updateColor3('ddC2', this.c2); }
  getCustomCode(type: string): any {
    if (type === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: 'varying vec3 ddP;varying vec3 ddN;varying float ddSeed;varying float ddK;',
      CUSTOM_VERTEX_MAIN_BEGIN: 'ddP=position;\n#ifdef VERTEXCOLOR\nddK=color.a;\n#else\nddK=1.;\n#endif\n#ifdef NORMAL\nddN=normal;\n#else\nddN=vec3(0.,1.,0.);\n#endif\n',
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `ddSeed=0.;
#if defined(DD_TREE)||defined(DD_GRASS)
ddSeed=fract(sin(dot(finalWorld[3].xz,vec2(12.98,78.23)))*437.5);
{ float t=ddTime*1.5+finalWorld[3].x*.21+finalWorld[3].z*.17;
#ifdef DD_GRASS
float a=position.y*.34; worldPos.x+=(sin(t*1.7)+.5*sin(t*3.9))*a; worldPos.z+=cos(t*1.3)*a*.6;
#else
float a=max(position.y-1.,0.)*.022; worldPos.x+=sin(t)*a; worldPos.z+=cos(t*.8)*a; if(ddK<.65) worldPos.y+=sin(t*2.3+position.x*3.+position.z*2.)*.022;
#endif
}
#endif
#ifdef DD_SOFT
ddSeed=fract(float(gl_InstanceID)*.618);
#endif
` };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: 'varying vec3 ddP;varying vec3 ddN;varying float ddSeed;varying float ddK;\n' + NOISE,
      CUSTOM_FRAGMENT_MAIN_BEGIN: 'float ddBump=0.,ddGloss=0.,ddGlow=0.,ddLeaf=0.;',
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: DIFFUSE,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
#if defined(DD_DETAIL) && !defined(DD_SKY) && !defined(DD_SOFT) && !defined(DD_GRASS) && !defined(DD_WATER) && !defined(DD_SWIRL)
{ vec3 dx=dFdx(vPositionW),dy=dFdy(vPositionW),r1=cross(dy,normalW),r2=cross(normalW,dx); float t=dot(dx,r1); vec3 g=sign(t)*(dFdx(ddBump)*r1+dFdy(ddBump)*r2); normalW=normalize(abs(t)*normalW-clamp(g,-abs(t)*1.2,abs(t)*1.2)); }
#endif
`,
      '!float glossiness=vSpecularColor\\.a;vec3 specularColor=vSpecularColor\\.rgb;': 'float glossiness=mix(12.,70.,ddGloss);vec3 specularColor=vSpecularColor.rgb*ddGloss;',
      CUSTOM_FRAGMENT_BEFORE_FOG: FINAL,
    };
  }
}
export function material(scene: Scene, name: string, mode: Mode, o: { pat?: [number, number]; tint?: string; c1?: string; c2?: string; lava?: boolean } = {}) {
  const m = new StandardMaterial(name, scene), p = new Detail(m, mode);
  m.specularColor = mode === 'BUILD' || mode === 'BEAST' ? new Color3(0.55, 0.55, 0.5) : Color3.Black();
  if (o.pat) p.pat = o.pat; if (o.tint) p.tint = Color3.FromHexString(o.tint); if (o.c1) p.c1 = Color3.FromHexString(o.c1); if (o.c2) p.c2 = Color3.FromHexString(o.c2); p.lava = !!o.lava;
  if (mode === 'WATER' && !o.lava) m.alpha = 0.95;
  if (mode === 'SOFT' || mode === 'SKY' || mode === 'WATER' || mode === 'SWIRL') { m.disableLighting = true; m.emissiveColor = Color3.White(); m.backFaceCulling = false; }
  if (mode === 'SOFT' || mode === 'SWIRL') { m.alpha = 0.999; m.disableDepthWrite = true; }
  if (mode === 'GRASS') m.backFaceCulling = false;
  return m;
}
