shader_type spatial;
render_mode cull_disabled,depth_draw_never;
uniform vec4 tint : source_color = vec4(.65,.78,.69,.12);
uniform int damage_state = 0;
uniform vec2 fracture_origin = vec2(.43,.47);
uniform float wet = 0.0;
uniform sampler2D wipe_times : filter_nearest,repeat_disable;
uniform float glass_clock=100.0;
uniform float bead_travel=0.0;
uniform float rain_rate=0.0;
uniform bool windscreen = false;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
uniform vec3 pane_min=vec3(0.0);
uniform vec3 pane_size=vec3(1.0);
varying vec2 pane_uv;
void vertex(){
 vec3 coord=(VERTEX-pane_min)/max(pane_size,vec3(.0001));
 pane_uv=vec2(pane_size.x>pane_size.z?coord.x:coord.z,1.0-coord.y);
}
void fragment(){
 vec2 grid=pane_uv*vec2(42.0,34.0);
 vec2 id=floor(grid);
 vec2 f=fract(grid)-.5;
 float bead=0.0;
 if(wet>.001){
  float lane=hash(vec2(id.x,13.0));
  grid.y-=bead_travel*(.15+lane*1.3);
  id=floor(grid);
  f=fract(grid)-.5;
  float radius=.08+hash(id)*.1;
  vec2 centre=vec2(hash(id+3.0)-.5,hash(id+7.0)-.5)*.55;
  float d=length(f-centre);
  bead=(1.0-smoothstep(radius*.7,radius,d))*smoothstep(1.0-wet,1.02-wet,hash(id+9.0));
  if(windscreen){
   float age=max(0.0,glass_clock-texture(wipe_times,pane_uv).r);
   bead*=smoothstep(.04,mix(6.0,1.7,rain_rate),age);
  }
 }
 if(damage_state>1){float edge=.035+.018*sin(UV.x*103.0)*sin(UV.y*89.0);if(UV.x>edge&&UV.x<1.0-edge&&UV.y>edge&&UV.y<1.0-edge)discard;}
 ALBEDO=tint.rgb;
 ALPHA=tint.a+bead*.22;
 if(damage_state>0){
  vec2 q=(UV-fracture_origin)*vec2(3.08,1.0);
  float r=length(q),a=atan(q.y,q.x);
  float spoke=abs(sin(a*9.0+sin(r*41.0)*.05));
  float rays=1.0-smoothstep(.008,.032,spoke*max(r,.03));
  float rings=1.0-smoothstep(.003,.010,abs(fract(r*13.0+sin(a*7.0)*.09)-.5));
  float cracks=max(rays,rings*.6)*(1.0-smoothstep(.02,.9,r));
  ALBEDO=mix(ALBEDO,vec3(.91,.94,.89),cracks);
  ALPHA=max(ALPHA,cracks*.94);
 }
 METALLIC=.04;
 ROUGHNESS=.075+bead*.2;
 SPECULAR=.85;
 NORMAL_MAP=normalize(vec3((f.x)*bead*1.4,(f.y)*bead*1.4,1.0))*.5+.5;
 NORMAL_MAP_DEPTH=.6;
}
