shader_type spatial;
uniform vec4 tint : source_color = vec4(0.4, 0.3, 0.2, 1.0);
uniform float roughness : hint_range(0.0,1.0) = 0.8;
varying vec3 local_point;

void vertex() {
	local_point = VERTEX;
}

void fragment() {
	// Primitive UVs keep the grain running along each pole as the wheel turns.
	float grain = sin(UV.x * 210.0 + 2.4 * sin(UV.y * 8.0 + UV.x * 23.0));
	float stain = sin(local_point.x * 3.4 + local_point.z * 5.0 + local_point.y * 8.2);
	ALBEDO = tint.rgb * (0.96 + 0.065 * grain + 0.075 * stain);
	ROUGHNESS = roughness;
}
