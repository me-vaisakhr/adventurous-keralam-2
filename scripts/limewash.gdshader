shader_type spatial;
#include "res://scripts/estate_material.gdshaderinc"
uniform vec3 hearth;
uniform float floor_y;
uniform float age=0.;
uniform vec4 lime : source_color = vec4(.78,.74,.64,1.);
varying vec3 wall_pos;
float grain(vec2 p){
	vec2 cell=floor(p);
	vec2 t=fract(p);
	t=t*t*(3.-2.*t);
	vec4 n=fract(sin(dot(cell,vec2(47.1,19.7))+vec4(0.,47.1,19.7,66.8))*2437.91);
	return mix(mix(n.x,n.y,t.x),mix(n.z,n.w,t.x),t.y);
}
void vertex(){pilot_position=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;pilot_world_normal=normalize(MODEL_NORMAL_MATRIX*NORMAL);wall_pos=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;}
void fragment(){
	vec2 wall=vec2(wall_pos.x+wall_pos.z,wall_pos.y);
	float patches=grain(wall*2.1);
	float streak=grain(wall*vec2(8.,.55))*grain(wall*.75);
	ALBEDO=lime.rgb*(.88+.14*patches-(.19+.24*age)*streak);
	float rough=.94;
	if(pilot_surface){vec3 n=NORMAL;vec3 layer=ALBEDO;apply_estate_material(pilot_position,pilot_world_normal,VERTEX,n,layer,rough);ALBEDO=layer*(.94+.07*patches-(.05+.13*age)*streak);NORMAL=n;}
	float above=wall_pos.y-hearth.y;
	float smoke=smoothstep(.65,1.9,above)*(1.-smoothstep(.55,2.3,distance(wall_pos.xz,hearth.xz)))*(.55+.45*patches);
	float crack=abs(fract(wall.x*.71+grain(wall*3.)*.12+wall.y*.18)-.5);
	float split=(1.-smoothstep(.001,.011,crack))*smoothstep(.53,.76,grain(wall*1.2))*age;
	float damp=(1.-smoothstep(.05,.85,wall_pos.y-floor_y))*smoothstep(.45,.76,grain(wall*2.));
	ALBEDO=mix(ALBEDO,vec3(.045,.035,.026),smoke*.85+split*.12);
	ALBEDO=mix(ALBEDO,vec3(.085,.094,.056),damp*.57);
	ROUGHNESS=rough;
}
