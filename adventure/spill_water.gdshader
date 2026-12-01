shader_type spatial;
render_mode cull_disabled,depth_draw_never;
void fragment(){
	float wake=sin(UV.x*32.+TIME*7.+sin(UV.y*19.))*sin(UV.y*34.+UV.x*6.);
	float edge=smoothstep(0.,.13,min(UV.y,1.-UV.y));
	ALBEDO=mix(vec3(.045,.073,.058),vec3(.42,.47,.39),smoothstep(.54,.95,wake));
	ROUGHNESS=.16;
	ALPHA=edge*.70;
}
