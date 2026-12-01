shader_type spatial;
render_mode cull_disabled;
uniform vec4 coat_palette = vec4(1.0);
uniform bool plumage = false;
varying vec3 local_point;
varying vec3 local_normal;
void vertex() {
	local_point = VERTEX;
	local_normal = NORMAL;
}
float hash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float noise2(vec2 p) {
	vec2 i=floor(p), f=fract(p);
	f=f*f*(3.-2.*f);
	return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
}
float hair_grain(vec2 uv) {
	float bend = noise2(uv * 9.0);
	vec2 grain = vec2(uv.x * 120.0, uv.y * 460.0 + 2.0 * bend + uv.x * 60.0);
	float resolved = 1.0 - smoothstep(0.25, 1.2, length(fwidth(grain)));
	return (noise2(grain) - 0.5) * resolved;
}
void fragment() {
	// Blend side, back and end projections so strands also follow curved flanks.
	vec3 weights = pow(abs(normalize(local_normal)), vec3(4.0));
	weights /= max(dot(weights, vec3(1.0)), 0.0001);
	vec2 uv = vec2(local_point.x + local_point.z * 0.42, local_point.y + local_point.z * 0.7);
	float mottle = noise2(uv * 18.0);
	float fibers = dot(weights, vec3(hair_grain(local_point.zy),
		hair_grain(local_point.xz), hair_grain(local_point.xy)));
	float shade = 0.96 + 0.06 * mottle + 0.30 * fibers;
	if (plumage) {
		vec2 rows = uv * vec2(36.0, 65.0);
		rows.x += 0.5 * mod(floor(rows.y), 2.0);
		float edge = fract(rows.y) + 0.30 * pow(abs(fract(rows.x) * 2.0 - 1.0), 2.0);
		shade -= 0.12 * smoothstep(0.73, 1.0, edge) * (1.0 - smoothstep(0.2, 1.0, length(fwidth(rows))));
	}
	float luminance = dot(COLOR.rgb,vec3(.2126,.7152,.0722));
	ALBEDO = mix(vec3(luminance),COLOR.rgb,coat_palette.a) * coat_palette.rgb * shade;
	ROUGHNESS = (plumage ? 0.77 : 0.91) - 0.10 * mottle;
	SPECULAR = plumage ? 0.32 : 0.20;
}
