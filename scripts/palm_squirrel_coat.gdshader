shader_type spatial;
render_mode cull_disabled;
varying vec3 coat_position;
void vertex() { coat_position = VERTEX; }
float hash_cell(vec3 p) {
	p = fract(p * vec3(0.1031,0.1030,0.0973));
	p += dot(p,p.yxz+33.33);
	return fract((p.x+p.y)*p.z);
}
void fragment() {
	vec3 p = coat_position * vec3(1750.0,1550.0,430.0);
	float lod = 1.0 - smoothstep(0.4,3.0,length(fwidth(p)));
	float fleck = hash_cell(floor(p));
	ALBEDO = COLOR.rgb * (1.0 + (fleck - 0.5) * 0.49 * lod);
	ROUGHNESS = 0.91;
}
