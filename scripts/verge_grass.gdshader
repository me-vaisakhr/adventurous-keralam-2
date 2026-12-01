shader_type spatial;
render_mode cull_disabled;
#include "res://scripts/grass_contact.gdshaderinc"
global uniform float village_wind;
void vertex(){
	vec3 bend=grass_contact(MODEL_MATRIX[3].xyz);
	vec2 root=MODEL_MATRIX[3].xz;
	bend+=vec3(1.,0.,.24)*village_wind*(.12+.13*sin(TIME*1.8+dot(root,vec2(.83,.36))));
	VERTEX+=transpose(mat3(MODEL_MATRIX))*bend*max(VERTEX.y,0.);
}
void fragment(){
	ALBEDO=vec3(.077,.127,.030)*COLOR.rgb;
	ROUGHNESS=.87;
}
