shader_type spatial;
render_mode cull_disabled, depth_draw_never;
varying vec3 p;
void vertex(){p=VERTEX;}
float hash(vec2 cell){return fract(sin(dot(cell,vec2(43.47,81.13)))*12759.4);}
float noise(vec2 pos){
	vec2 i=floor(pos),f=fract(pos);
	f=f*f*(3.-2.*f);
	return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
void fragment(){
	float wake=sin(p.z*37.0+p.x*16.0-TIME*9.0+1.6*sin(p.x*28.0+p.z*7.0));
	float cross_wake=sin(p.z*21.0-p.x*30.0-TIME*5.0);
	float crest=COLOR.r;
	float coverage=1.;
	if(COLOR.g>.5){
		// Falling patches stretch apart while retaining the same emission time along a trajectory.
		float emission_time=UV2.x-UV.y*UV2.y;
		vec2 q=vec2(UV.x*2.8+COLOR.b*51.,emission_time*14.+.40*sin(UV.x*7.+COLOR.b));
		float breakup=noise(q)*.70+.30*noise(q*2.3);
		float threshold=-.1+.79*smoothstep(.12,1.,UV.y);
		coverage=smoothstep(threshold-.095,threshold+.095,breakup);
		coverage*=smoothstep(0.,.15,1.-abs(UV.x))*(1.-.48*smoothstep(.88,1.,UV.y));
		crest+=.19*breakup+.14*(1.-coverage);
	}
	float fresnel=pow(1.0-clamp(abs(dot(normalize(NORMAL),normalize(VIEW))),0.,1.),2.);
	float glint=smoothstep(.73,.99,wake)*smoothstep(.05,.95,cross_wake);
	ALBEDO=mix(vec3(.035,.128,.116),vec3(.56,.74,.68),clamp(crest*.94+.48*fresnel+.24*glint,0.,1.));
	ROUGHNESS=.29+.23*crest;
	SPECULAR=.40;
	ALPHA=(.59+.34*crest+.07*fresnel)*coverage;
}
