shader_type spatial;
render_mode cull_disabled;
uniform bool jaw = false;
uniform float grey = 0.;
float grain(vec2 p) {
	return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);
}
void fragment() {
	float strand;
	if (jaw) {
		// Bind-space coordinates remain stable when the jaw or head turns.
		vec2 p=UV2;
		float x=abs(p.x);
		float upper=-.012+smoothstep(.020,.07,x)*.061;
		float edge=min(upper-p.y,p.y+.047);
		float lip=max(x-.024,-.009-p.y);
		edge=min(edge,lip);
		float fuzz=grain(floor(p*1800.));
		if(edge<.001+.004*fuzz)discard;
		strand=grain(floor(vec2(p.x*2200.+p.y*200.,p.y*790.)));
	} else {
		float twist=UV.x*51.+2.*sin(UV.y*6.283)+UV.y*7.;
		strand=.55+.28*sin(twist*6.283)+.17*sin(twist*19.);
	}
	float silver=grey*smoothstep(1.-max(.001,grey*.72),1.,strand);
	ALBEDO=mix(vec3(.023,.016,.013)*(0.66+.9*strand),vec3(.26,.24,.215),silver);
	ROUGHNESS=.76+.15*strand;
}
