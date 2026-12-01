shader_type spatial;

uniform float soaked = 1.0;
uniform bool channel = false;
varying vec2 ground;

float hash(vec2 q) {
	return fract(sin(dot(q,vec2(37.71,127.13)))*43758.5);
}
float noise(vec2 q) {
	vec2 i=floor(q), f=smoothstep(vec2(0.),vec2(1.),fract(q));
	return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void vertex() {
	if (channel) VERTEX.y -= UV2.x;
	ground = (MODEL_MATRIX * vec4(VERTEX,1.)).xz;
}
void fragment() {
	float silt = noise(ground*2.8)*.67 + noise(ground*16.)*.33;
	float rows = channel ? 0. : sin(ground.x*22.+noise(ground*1.2)*3.);
	vec3 clay = mix(vec3(.123,.084,.045),vec3(.054,.039,.019),soaked);
	float cracks = 1.-smoothstep(.006,.039,abs(noise(ground*9.)-.48));
	float margin = min(UV.x, UV.y);
	float shelf = channel ? 1.-smoothstep(.2,1.4,margin+.28*(silt-.5)) : 0.;
	ALBEDO = clay*(.62+.75*silt+.09*rows)*(1.-cracks*(1.-soaked)*.49);
	ALBEDO += shelf*vec3(.051,.036,.016)*silt;
	ROUGHNESS = mix(.94,.79,soaked);
	SPECULAR = .23;
}
