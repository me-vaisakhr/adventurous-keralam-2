shader_type spatial;
#include "res://scripts/puddle_surface.gdshaderinc"
#include "res://scripts/village_earth.gdshaderinc"
uniform float moisture=.12;
uniform sampler2D soil_detail : repeat_enable, filter_linear_mipmap_anisotropic;
varying vec2 ground;
void vertex() { ground=(MODEL_MATRIX*vec4(VERTEX,1.)).xz; }
void fragment() {
	float broad=earth_noise(ground*.18);
	float clods=earth_noise(ground*2.3);
	float grain=earth_grain(ground);
	vec3 soil=earth_colour(ground,broad,clods,grain);
	float upland=smoothstep(118.,153.,ground.y);
	// Rotate the patch coordinates so wet-season ground cover has an irregular edge.
	vec2 patch=mat2(vec2(.80,.60),vec2(-.60,.80))*ground;
	float cover=earth_noise(patch*.115+4.)*.67+earth_noise(patch*.39)*.33;
	float grass=smoothstep(.35,.62,cover);
	vec3 detail=texture(soil_detail,patch*.72).rgb;
	vec3 upland_soil=mix(vec3(.168,.090,.050),vec3(.093,.103,.047),grass);
	upland_soil*=.67+.62*detail.r;
	upland_soil+=detail.g*vec3(.067,.040,.014)+detail.b*vec3(.077,.067,.053);
	soil=mix(soil,upland_soil,upland);
	float grit=smoothstep(.71,.87,earth_noise(ground*15.));
	float visible=1.-smoothstep(.018,.070,length(fwidth(ground)));
	soil *= .73 + .15*clods + .08*grain;
	soil=mix(soil,soil*1.19,grit*.5*visible);
	float hollow=smoothstep(.53,.80,broad*.48+clods*.52);
	float soaked=moisture*(.47+.53*hollow);
	ALBEDO=soil*mix(vec3(1.),vec3(.49,.43,.38),soaked);
	ROUGHNESS=mix(.96,.37,soaked*hollow);
	SPECULAR=.34;
	puddle_surface(ground,VIEW_MATRIX,ALBEDO,NORMAL,ROUGHNESS,SPECULAR);
}
