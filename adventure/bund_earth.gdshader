shader_type spatial;
render_mode cull_disabled;
#include "res://scripts/village_earth.gdshaderinc"
varying vec2 ground;
void vertex(){
	ground=(MODEL_MATRIX*vec4(VERTEX,1.)).xz;
}
void fragment(){
	float clods=earth_noise(ground*5.2);
	float grain=earth_grain(ground);
	float grass=smoothstep(.07,.19,COLOR.g-COLOR.b)*smoothstep(.28,.75,earth_noise(ground*2.1));
	vec3 earth=earth_colour(ground,earth_noise(ground*.28),clods,grain);
	ALBEDO=mix(earth*.72,vec3(.098,.106,.043),grass*.65)*(.83+.29*clods);
	ROUGHNESS=.94;
}
