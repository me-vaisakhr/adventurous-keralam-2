shader_type spatial;
render_mode cull_disabled;
uniform vec3 centres[21];
uniform vec4 calf_sections[21];
uniform vec3 widths[21];
uniform vec3 spans[21];
uniform vec3 depths[21];
uniform vec2 knee_flex;
uniform float stride_bias;
uniform float hem_bias;

vec2 gathered(float a, float t){
 float release=smoothstep(0.,1.,t);
 float fan=mix(.32,.80,smoothstep(.06,.78,t));
 float bend=sin(PI*t);
 float sweep=.12*bend*(.48+stride_bias)+.23*release*hem_bias;
 float q=(a-.10-sweep+.07*t)/fan;
 float envelope=1.-smoothstep(.62,1.,abs(q));
 float phase=TAU*(1.95*q+.12*sin(4.6*q+.72*t)+.19*bend*sin(2.7*q-.65)+.08*t);
 return vec2(envelope,pow(.5+.5*cos(phase+.46*sin(phase)),1.45));
}
uniform vec3 waist[32];
uniform vec3 hip[32];
uniform vec3 seat[32];

// UVs stay attached to the same length of cloth as the two legs exchange load.
vec3 fabric_point(vec2 uv) {
	float row = clamp(uv.y, 0.0, 1.0) * 20.0;
	int i = min(int(floor(row)), 19);
	float t = row - float(i);
	vec3 width = mix(widths[i], widths[i+1], t);
	vec3 depth = mix(depths[i], depths[i+1], t);
	vec3 span = mix(spans[i], spans[i+1], t);
	vec3 centre = mix(centres[i], centres[i+1], t);
	float angle = uv.x * TAU;
	float s = sin(angle);
	float c = cos(angle);
	vec3 radial = normalize(normalize(width)*s + normalize(depth)*c);
	float flex = mix(knee_flex.y, knee_flex.x, smoothstep(-0.55, 0.55, s));
	float knee = smoothstep(0.26, 0.50, uv.y) * (1.0-smoothstep(0.65, 0.87, uv.y));
	float pleat=.007*cos(9.*angle+uv.y*1.4)*smoothstep(.10,.72,uv.y);
	// Cloth hangs between the supported knees. Keep the border and waist continuous.
	float slack = (1.0-s*s) * flex * knee;
	// Draw in the standing skirt allowance around the bent leg. The two leg
	// centres remain the supports, including when one foot is still outside.
	float take_up = flex * smoothstep(.24,.54,uv.y) * (1.0-smoothstep(.76,1.0,uv.y));
	width *= 1.0-.27*take_up;
	depth *= 1.0-.19*take_up;
	vec3 sag = vec3(0.0, -.037*slack, 0.0);
	// Oblique compression folds gather beside the knee and ease down the shin.
	float ridge = .5 + .5*cos((uv.y + .13*c + .075*s)*39.0 + .65*sin(3.0*angle));
	float crease = flex*knee*(.004 - .017*ridge*ridge) * (.55+.45*abs(s));
	float ring = fract(uv.x)*32.;
	int index = min(31,int(ring));
	vec3 fitted = mix(waist[index],waist[(index+1)%32],fract(ring));
	int next = (index+1)%32;
	fitted=mix(fitted,mix(hip[index],hip[next],fract(ring)),clamp(uv.y/.11,0.,1.));
	fitted=mix(fitted,mix(seat[index],seat[next],fract(ring)),clamp((uv.y-.11)/.10,0.,1.));
	vec3 free_cloth=centre + span*s*(1.5-.5*s*s) + width*s + depth*c + radial*(pleat+crease) + sag;
	if(c<0. && uv.y>.56){
		vec4 calves=mix(calf_sections[i],calf_sections[i+1],t);
		float x=dot(free_cloth-centre,normalize(width));
		float z=dot(free_cloth-centre,normalize(depth));
		float back_edge=z;
		float radius=mix(.118,.100,smoothstep(.64,.98,uv.y));
		for(int leg=0;leg<2;leg++){
			float dx=abs(x-calves[leg*2]);
			if(dx<radius){
				float edge=calves[leg*2+1]-sqrt(radius*radius-dx*dx);
				back_edge=min(back_edge,mix(z,edge,1.-smoothstep(.7*radius,radius,dx)));
			}
		}
		free_cloth+=normalize(depth)*(back_edge-z)*smoothstep(.56,.68,uv.y)*smoothstep(0.,.35,-c);
	}
	vec2 fold=gathered(atan(s,c),uv.y);
	float release=smoothstep(0.,1.,uv.y);
	float opening=smoothstep(.01,.23,uv.y)*(.42+.58*release)*(1.-.32*flex*knee);
	vec3 gather=radial*fold.x*opening*(.020*fold.y-.002);
	gather.y-=.009*fold.x*release*(1.-fold.y);
	return mix(fitted,free_cloth,smoothstep(.21,.40,uv.y))+gather;
}
void vertex() {
	VERTEX = fabric_point(UV);
	vec3 around = fabric_point(UV+vec2(.002,0.0)) - fabric_point(UV-vec2(.002,0.0));
	vec3 along = fabric_point(UV+vec2(0.0,.004)) - fabric_point(UV-vec2(0.0,.004));
	NORMAL = normalize(cross(along,around));
}
void fragment() {
	float a = atan(sin(UV.x*TAU),cos(UV.x*TAU));
	float border=.723-1.68*UV.y;
	float edge=abs(a-border);
	float stripe=max(1.-smoothstep(.083,.096,edge),1.-smoothstep(.006,.014,abs(edge-.123)));
	vec2 fold=gathered(a,UV.y);
	float valley=fold.x*pow(1.-fold.y,2.)*smoothstep(.015,.16,UV.y);
	float hem = max(smoothstep(.952,.958,UV.y),1.-smoothstep(.002,.005,abs(UV.y-.943)));
	float thread = .008 * sin(UV.x*700.) * sin(UV.y*960.);
	ALBEDO = mix(vec3(.86,.81,.68),vec3(.56,.35,.11),max(hem,stripe*smoothstep(.236,.25,UV.y))) *(1.-.065*valley) + thread;
	ROUGHNESS = .92;
}
