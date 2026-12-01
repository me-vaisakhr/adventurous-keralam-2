shader_type spatial;
render_mode cull_disabled;
uniform vec4 tint : source_color = vec4(.64,.59,.46,1.0);
uniform sampler2D woven : source_color, filter_linear_mipmap, repeat_enable;
uniform float wet = 0.0;
uniform bool roof = false;
uniform int cloth_role = 0;
uniform vec3 cloth_min = vec3(0.0);
uniform vec3 cloth_extent = vec3(1.0);
uniform vec4 cloth_window = vec4(0.0);
uniform float cloth_offsets[117];
void vertex(){
 if(cloth_role>0){
  vec3 q=(VERTEX-cloth_min)/max(cloth_extent,vec3(.0001));
  vec2 uv=cloth_role==1 ? q.xz : (cloth_role==4 ? q.xy : q.zy);
  uv=clamp(uv,vec2(0.0),vec2(1.0));
  vec2 grid=uv*vec2(8.0,12.0);
  ivec2 cell=min(ivec2(floor(grid)),ivec2(7,11));
  vec2 f=grid-vec2(cell);
  int k=cell.y*9+cell.x;
  float d=mix(mix(cloth_offsets[k],cloth_offsets[k+1],f.x),mix(cloth_offsets[k+9],cloth_offsets[k+10],f.x),f.y);
  if(cloth_window.z>cloth_window.x && cloth_window.w>cloth_window.y){
   float pin=step(cloth_window.x-.025,uv.x)*step(uv.x,cloth_window.z+.025)*step(cloth_window.y-.025,uv.y)*step(uv.y,cloth_window.w+.025);
   d*=1.0-pin;
  }
  if(cloth_role==1)VERTEX.y+=d;
  else if(cloth_role==4)VERTEX.z+=d;
  else VERTEX.x+=d*(cloth_role==2 ? -1.0 : 1.0);
 }
}
void fragment(){
 vec3 fibre=texture(woven,UV*3.0).rgb;
 ALBEDO=tint.rgb*(.86+fibre*.2)*mix(1.0,.73,wet);
 ROUGHNESS=mix(.98,.64,wet);
 SPECULAR=.2;
 NORMAL_MAP=normalize(vec3(sin(UV.x*800.0)*.075,sin(UV.y*800.0)*.075,1.0))*.5+.5;
 NORMAL_MAP_DEPTH=.2;
}
