shader_type spatial;
render_mode cull_disabled;
uniform vec4 border_tint:source_color=vec4(.55,.37,.12,1.);
uniform bool upper=false;
uniform bool folded=false;
uniform sampler2D cloth_positions:filter_nearest,repeat_disable;
uniform vec2 lattice_size=vec2(33.,17.);
vec3 read_position(vec2 index){return texelFetch(cloth_positions,ivec2(clamp(index,vec2(0.),lattice_size-1.)),0).xyz;}
vec3 cubic(vec3 a,vec3 b,vec3 c,vec3 d,float t){return b+.5*t*(c-a+t*(2.*a-5.*b+4.*c-d+t*(3.*(b-c)+d-a)));}
vec3 surface_position(vec2 uv){
 vec2 cell=clamp(uv,vec2(0.),vec2(1.))*(lattice_size-1.);
 vec2 base=floor(cell);vec2 t=fract(cell);
 vec3 a=cubic(read_position(base+vec2(-1.,-1.)),read_position(base+vec2(0.,-1.)),read_position(base+vec2(1.,-1.)),read_position(base+vec2(2.,-1.)),t.x);
 vec3 b=cubic(read_position(base+vec2(-1.,0.)),read_position(base),read_position(base+vec2(1.,0.)),read_position(base+vec2(2.,0.)),t.x);
 vec3 c=cubic(read_position(base+vec2(-1.,1.)),read_position(base+vec2(0.,1.)),read_position(base+vec2(1.,1.)),read_position(base+vec2(2.,1.)),t.x);
 vec3 d=cubic(read_position(base+vec2(-1.,2.)),read_position(base+vec2(0.,2.)),read_position(base+vec2(1.,2.)),read_position(base+vec2(2.,2.)),t.x);
 return cubic(a,b,c,d,t.y);
}
float pleat_amount(vec2 uv){
 return upper ? .0025*sin(uv.x*18.84956)*(1.-smoothstep(.42,.58,uv.y)) : (.004*sin(uv.x*169.646)+.0015*sin(uv.x*81.681))*exp(-pow((uv.x-.82)/.14,2.))*(1.-uv.y*.75);
}
void vertex(){
 vec3 p=surface_position(UV);
 vec3 tangent=surface_position(UV+vec2(.001,0.))-surface_position(UV-vec2(.001,0.));
 vec3 vertical=surface_position(UV+vec2(0.,.001))-surface_position(UV-vec2(0.,.001));
 vec3 normal=normalize(cross(tangent,vertical));
 VERTEX=p+normal*pleat_amount(UV);
 float slope_u=(pleat_amount(UV+vec2(.001,0.))-pleat_amount(UV-vec2(.001,0.)))/max(length(tangent),.00001);
 float slope_v=(pleat_amount(UV+vec2(0.,.001))-pleat_amount(UV-vec2(0.,.001)))/max(length(vertical),.00001);
 NORMAL=normalize(normal-normalize(tangent)*slope_u-normalize(vertical)*slope_v);
}
void fragment(){
 float border=upper ? max(max(1.0-step(.03,UV.x),step(.97,UV.x)),step(.975,UV.y)) : max(folded?0.0:1.0-step(.022,UV.y),step(.978,UV.x));
 vec3 cotton=vec3(.86,.83,.75);
 vec2 thread=UV*vec2(500.,850.);float visible=1.-smoothstep(.18,.7,max(fwidth(thread.x),fwidth(thread.y)));
 float weave=1.-.012*visible*sin(thread.x*6.283185)*sin(thread.y*6.283185);
 ALBEDO=mix(cotton,border_tint.rgb,border)*weave;
 ROUGHNESS=mix(.94,.72,border);METALLIC=.08*border;SPECULAR=.16;
}
