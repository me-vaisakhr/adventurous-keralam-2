shader_type spatial;
global uniform float village_wind;
render_mode cull_disabled;
uniform float growth=1.;
uniform float storm=0.;
uniform float lodging=0.;
void vertex(){
 vec3 p=MODEL_MATRIX[3].xyz;
 VERTEX.y*=growth;
 float h=VERTEX.y;
 float lean=sin(TIME*1.8+p.x*.83+p.z*.36)+.35*sin(TIME*3.2+p.z);
 vec3 dir=transpose(mat3(MODEL_MATRIX))*vec3(1.,0.,.24);
 float patch=smoothstep(.45,.82,sin(p.x*1.1)*.5+.5*cos(p.z*.82))*lodging;
 VERTEX+=normalize(dir)*h*h*(lean*(.032+.13*village_wind+.035*storm)+patch*.88);
 VERTEX.y-=h*patch*.42;
}
void fragment(){vec3 pigment=pow(COLOR.rgb,vec3(2.2));ALBEDO=pigment;ROUGHNESS=.91;BACKLIGHT=pigment*.13;}
