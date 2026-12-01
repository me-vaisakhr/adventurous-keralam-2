shader_type spatial;
#include "res://scripts/puddle_surface.gdshaderinc"
#include "res://scripts/village_earth.gdshaderinc"
uniform vec3 tint: source_color;
uniform float moisture=.12;
uniform float wear=.32;
uniform sampler2D wheel_use: filter_linear,repeat_disable;
uniform bool mud=false;
uniform bool tar=false;
varying vec2 ground;
void vertex() { ground=(MODEL_MATRIX*vec4(VERTEX,1.)).xz; }
void fragment() {
	float edge=abs(UV.x);
	float boundary=.92+.06*earth_noise(ground*2.)+.018*earth_noise(ground*12.);
	if(edge>boundary) discard;
	float traffic=clamp(wear+texture(wheel_use,(ground+vec2(75.,70.))/vec2(310.,205.)).r*.58,0.,1.);
	float broad=earth_noise(ground*.18);
	float clods=earth_noise(ground*2.3);
	float grain=earth_grain(ground);
	float detail=1.-smoothstep(.015,.080,length(fwidth(ground)));
	float chips=earth_noise(ground*19.);
	float gravel=smoothstep(.64,.84,chips)*detail;
	float shoulder=smoothstep(.72,boundary,edge+.13*(clods-.5));
	float track=1.-smoothstep(.060,.25,abs(abs(UV.x+.08*(clods-.5))-.43));
	float rut=track*(.26+.74*traffic);
	vec3 bank=earth_colour(ground,broad,clods,grain);
	vec3 bed;
	float relief=(chips*.007+grain*.002)*detail;
	if(tar) {
		float repair=smoothstep(.57,.68,earth_noise(ground*.22+17.));
		float erosion=smoothstep(.54,.81,earth_noise(ground*.63+9.)+.14*traffic);
		float fissure=(1.-smoothstep(.007,.032,abs(earth_noise(ground*1.8+clods*.35)-.5)))*erosion*traffic*detail;
		bed=tint*(.83+.44*broad)*(1.-repair*.34);
		bed+=vec3(.031,.030,.028)*gravel;
		bed=mix(bed,bank*.75,erosion*(.09+.35*shoulder));
		bed*=1.-fissure*.64;
		relief-=fissure*.008;
	} else {
		float washed=smoothstep(.41,.73,broad*.68+clods*.32);
		vec3 sand=mud?vec3(.216,.155,.096):vec3(.438,.273,.159);
		bed=mix(tint,sand,washed*(1.-rut*.53));
		bed=mix(bed,vec3(.30,.225,.146),gravel*(mud?.24:.54));
		bed*=1.-rut*(mud?.32:.15);
	}
	bed=mix(bed,bank,shoulder);
	float hollow=smoothstep(.52,.75,clods*.45+broad*.55+rut*(mud?.28:.13));
	float pool=moisture*hollow*(1.-shoulder*.76);
	vec3 dx=dFdx(vec3(ground.x,relief,ground.y));
	vec3 dy=dFdy(vec3(ground.x,relief,ground.y));
	vec3 bump=normalize(cross(dx,dy));
	if(bump.y<0.) bump=-bump;
	NORMAL=normalize(mix(NORMAL,mat3(VIEW_MATRIX)*bump,.32*detail*(1.-pool)));
	ALBEDO=bed*(.95+.10*grain)*mix(1.,.62,moisture)*mix(1.,.85,pool);
	ROUGHNESS=mix(tar?.82:.94,.15,pool);
	SPECULAR=mix(.32,.54,pool);
	puddle_surface(ground,VIEW_MATRIX,ALBEDO,NORMAL,ROUGHNESS,SPECULAR);
}
