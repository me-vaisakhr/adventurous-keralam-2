shader_type spatial;
render_mode cull_disabled;
#include "res://scripts/estate_material.gdshaderinc"
#include "res://scripts/puddle_surface.gdshaderinc"
uniform bool soil=false;
void vertex(){
	pilot_position=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
	pilot_world_normal=normalize(MODEL_NORMAL_MATRIX*NORMAL);
}
void fragment(){
	vec3 color=vec3(1.);float rough=.9;vec3 n=NORMAL;
	if(soil && dot(n,mat3(VIEW_MATRIX)*vec3(0.,1.,0.))<0.){n=-n;}
	apply_estate_material(pilot_position,pilot_world_normal,VERTEX,n,color,rough);
	ALBEDO=color;ROUGHNESS=rough;NORMAL=n;
	if(soil){puddle_surface(pilot_position.xz,VIEW_MATRIX,ALBEDO,NORMAL,ROUGHNESS,SPECULAR);}
}
