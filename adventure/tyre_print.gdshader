shader_type spatial;
render_mode cull_disabled, shadows_disabled;
void fragment(){
	vec2 p=UV-.5;
	float edge=1.-smoothstep(.30,.50,abs(p.x)+.03*sin(p.y*32.));
	float lug=smoothstep(.20,.42,fract(UV.y*3.8+abs(p.x)*1.7));
	ALBEDO=COLOR.rgb*vec3(.085,.072,.048);
	SPECULAR=.08;
	ROUGHNESS=.89;
	ALPHA=COLOR.a*edge*(.33+.67*lug)*(1.-smoothstep(.38,.5,abs(p.y)));
}
