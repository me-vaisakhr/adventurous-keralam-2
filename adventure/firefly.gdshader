shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, blend_add, depth_draw_never;

uniform float clock;
uniform float strength;
varying float flash;
void vertex(){
	vec4 seed=INSTANCE_CUSTOM;
	float t=clock*(0.42+seed.r*0.4)+seed.b*52.0;
	vec3 drift=vec3(0.38*sin(t)+0.12*cos(t*1.7),0.19*sin(t*1.18+seed.a*6.28),0.36*cos(t*0.83));
	vec4 centre=VIEW_MATRIX*vec4(MODEL_MATRIX[3].xyz+drift,1.);
	POSITION=PROJECTION_MATRIX*(centre+vec4(VERTEX.xy,0.,0.));
	flash=pow(max(0.,sin(clock*(1.65+seed.g*1.45)+seed.a*32.)),3.6)*strength;
}
void fragment(){
	float r=length(UV-0.5)*2.;
	float core=1.-smoothstep(0.04,0.27,r);
	ALBEDO=mix(vec3(0.45,0.78,0.12),vec3(1.,1.,0.54),core);
	ALPHA=flash*(0.25*pow(max(0.,1.-r),2.)+core*0.75);
}
