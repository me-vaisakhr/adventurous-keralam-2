shader_type spatial;
render_mode cull_disabled;

uniform bool falling = false;
uniform float disturbance = 0.0;
uniform vec2 impact = vec2(0.0);
varying vec3 local_p;

void vertex() {
	local_p = VERTEX;
	if (falling) {
		// Keep the ends attached while moving the falling filament.
		float bulge = sin(UV.y * 3.14159) * sin(26.0 * UV.y + TIME * 16.0);
		VERTEX.xz *= 1.0 + 0.12 * bulge;
	}
}

void fragment() {
	float rim = pow(1.0 - abs(dot(normalize(NORMAL), normalize(VIEW))), 2.1);
	float shine;
	if (falling) {
		float strand = sin(UV.x * 25.13 + 1.2 * sin(UV.y * 9.0 + TIME * 12.0));
		float pulse = sin(UV.y * 46.0 + TIME * 22.0 + strand);
		shine = 0.34 * smoothstep(0.40, 0.99, strand) + 0.42 * smoothstep(0.60, 0.98, pulse) * smoothstep(-0.4, 0.8, strand);
	} else {
		float radius = length(local_p.xz - impact);
		float rings = sin(radius * 27.0 - TIME * 8.0);
		shine = disturbance * (0.49 * smoothstep(0.68, 1.0, rings) * exp(-1.2 * radius) + 0.60 * exp(-28.0 * radius));
		shine += 0.14 * smoothstep(0.90, 1.0, length(local_p.xz));
	}
	vec3 tint = mix(vec3(0.12, 0.30, 0.34), vec3(0.69, 0.90, 0.91), clamp(shine + 0.21 * rim, 0.0, 1.0));
	ALBEDO = tint;
	EMISSION = tint * (0.68 + 0.38 * shine);
	ROUGHNESS = 0.19;
	SPECULAR = 0.58;
}
