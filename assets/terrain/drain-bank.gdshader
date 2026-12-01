shader_type spatial;

uniform sampler2D survey : source_color, filter_linear_mipmap, repeat_disable;
uniform vec4 excavated : source_color = vec4(0.29, 0.19, 0.13, 1.0);

void fragment() {
	vec3 ground = texture(survey, UV).rgb;
	ALBEDO = mix(ground, excavated.rgb, COLOR.r * 0.8);
	ROUGHNESS = 0.93;
}
