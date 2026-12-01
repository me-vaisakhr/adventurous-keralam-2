shader_type spatial;
#include "res://scripts/estate_material.gdshaderinc"
varying vec3 p;
varying vec3 tint;
float noise3(vec3 v){
	vec3 i=floor(v), f=fract(v); f=f*f*(3.-2.*f);
	vec4 k=dot(i,vec3(23.7,71.3,37.1))+vec4(0.,23.7,71.3,95.);
	vec4 a=mix(fract(sin(k)*15437.),fract(sin(k+37.1)*15437.),f.z);
	return mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y);
}
void vertex(){pilot_position=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;pilot_world_normal=normalize(MODEL_NORMAL_MATRIX*NORMAL);p=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;tint=COLOR.rgb;}
void fragment(){
	float coarse=noise3(p*7.);
	float pore=smoothstep(.51,.79,noise3(p*56.));
	float moss=smoothstep(.62,.85,noise3(p*vec3(2.,4.,2.)));
	ALBEDO=mix(tint*(.75+.45*coarse)*(1.-.55*pore),vec3(.075,.093,.039),moss*.65);
	ROUGHNESS=.98;
	if(pilot_surface){vec3 n=NORMAL;vec3 layer=ALBEDO;float rough=.98;apply_estate_material(pilot_position,pilot_world_normal,VERTEX,n,layer,rough);ALBEDO=mix(layer*(.90+.16*coarse),vec3(.075,.093,.039),moss*.26);NORMAL=n;ROUGHNESS=rough;}
}
