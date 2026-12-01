shader_type spatial;
global uniform float village_wind;
render_mode cull_disabled;
#include "res://scripts/grass_contact.gdshaderinc"
uniform float species=0.;
uniform float days=46.;
uniform float moisture=.12;
uniform float height=8.;
instance uniform float maturity=.5;
varying float leaf;
varying float flower;
varying float season;
varying vec3 local;
varying float phase;
varying float crop;
uniform int removed_count=0;
uniform vec4 removed[64];
void vertex(){
 local=VERTEX;
 vec3 base=MODEL_MATRIX[3].xyz;
 float seed=fract(dot(floor(base.xz*10.+.5),vec2(.0371,.0137)));
 phase=fract(days/(species==3.?350.:365.)+seed*(species==3.?1.:.13));
 season=cos(TAU*(phase-.56));
 leaf=smoothstep(.008,.047,COLOR.g-COLOR.r);
 flower=step(.13,COLOR.r-COLOR.g)*step(.12,COLOR.r)*step(.5,species);
 crop=UV2.y;
 if(crop>.5 && crop<2.5){
  vec3 anchor=vec3(UV.x,UV2.x,UV.y);
  float age=phase;
  if(species==0.)age=fract(days/310.+seed+floor(anchor.x*3.)*.17);
  if(species==4.)age=fract(days/29.+seed+anchor.y*.31);
  float growth=smoothstep(.06,.45,age)*(1.-smoothstep(.82,.98,age));
  if(species==3.)growth=smoothstep(.63,.85,phase)*(1.-smoothstep(.94,.99,phase));
  if(species<3.)growth*=smoothstep(.12,.24,maturity)*(1.-smoothstep(.90,1.,maturity));
  VERTEX=mix(anchor,VERTEX,growth);
 }
 if(crop>=3.){
  float age=fract((crop-3.)*.89+days/720.+seed*.32);
  vec3 stalk=vec3(UV.x,UV2.x,UV.y);
  float spread=.80+.20*smoothstep(0.,.25,age);
  VERTEX.xz=stalk.xz+(VERTEX.xz-stalk.xz)*spread;
  VERTEX.y-=smoothstep(.62,.98,age)*length(VERTEX.xz-stalk.xz)*.17;
 }
 float h=clamp(VERTEX.y/height,0.,1.);
 if(species==3.){float size=.23+.77*smoothstep(0.,.62,phase);VERTEX*=size;}
 if(species==5.||species==6.){
  float cycle=fract(days/(species==6.?125.:95.)+seed*.18);
  VERTEX.y*=.16+.84*smoothstep(.02,.68,cycle);
 }
 if(species==5.)VERTEX+=transpose(mat3(MODEL_MATRIX))*grass_contact(base)*max(VERTEX.y,0.);
 float wind=sin(TIME*1.7+base.x*.71+VERTEX.z)+.42*sin(TIME*2.9+VERTEX.x*1.3);
 VERTEX.x+=wind*(.014+.085*village_wind+.012*moisture)*h*h*leaf;
 if (crop>.5) for(int i=0;i<removed_count;i++){
  if(distance(vec4(vec3(UV.x,UV2.x,UV.y),crop),removed[i])<.003){VERTEX=vec3(UV.x,UV2.x,UV.y);break;}
 }
}
void fragment(){
 vec3 src=COLOR.rgb;
 float tone=clamp(dot(src,vec3(.21,.72,.07))*2.7,.1,1.);
 vec3 foliage=mix(vec3(.017,.048,.026),vec3(.109,.216,.067),tone);
 foliage=mix(foliage,vec3(.19,.145,.058),(.5-.5*season)*.23);
 if(species==6.)foliage=mix(foliage,vec3(.35,.235,.069),smoothstep(.62,.94,fract(days/125.)));
 vec3 bark=mix(vec3(.058,.047,.036),vec3(.265,.235,.18),clamp(src.r*2.,0.,1.));
 float rings=sin(local.y*48.+sin(local.x*24.))*.5+.5;
 bark*=.82+.18*(species==0.?smoothstep(.2,.68,rings):sin(local.x*43.+local.y)*.5+.5);
 vec3 paint=mix(bark,foliage,leaf);
 if(crop>.5 && crop<2.5 && species<4.){
  paint=mix(vec3(.084,.156,.043),species==0.?vec3(.19,.125,.067):vec3(.39,.235,.055),smoothstep(.42,.8,phase));
 }
 if(flower>.5){
  if(species==4. && sin(TAU*(days/32.+local.x*.7))<-.25)discard;
  paint=species==4.?vec3(.32,.026,.031):mix(src,vec3(.32,.22,.047),.32);
 }
 if(crop>=3.){
  float age=fract((crop-3.)*.89+days/720.+fract(dot(floor(MODEL_MATRIX[3].xz*10.+.5),vec2(.0371,.0137)))*.32);
  paint=mix(foliage,vec3(.158,.116,.058),smoothstep(.77,.97,age));
 }
 if(species<3.)paint=mix(paint,vec3(.17,.135,.079),leaf*.57*smoothstep(.80,.98,maturity));
 ALBEDO=paint*mix(1.,.78,moisture);
 ROUGHNESS=mix(.88,.51,moisture*leaf);
 BACKLIGHT=foliage*.32*leaf;
}
