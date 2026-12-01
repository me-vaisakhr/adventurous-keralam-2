// Metres in world XZ keep the shoulder and bare ground on the same soil bed.
float earth_hash(vec2 p) {
	vec3 q = fract(p.xyx * vec3(.1031, .11369, .13787));
	q += dot(q, q.yzx + 19.19);
	return fract((q.x + q.y) * q.z);
}
float earth_noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = smoothstep(vec2(0.), vec2(1.), fract(p));
	return mix(mix(earth_hash(i),earth_hash(i+vec2(1,0)),f.x),
		mix(earth_hash(i+vec2(0,1)),earth_hash(i+1.),f.x),f.y);
}
vec3 earth_colour(vec2 p, float broad, float clods, float grain) {
	float dust = smoothstep(.40,.77,broad*.72+clods*.28);
	vec3 soil = mix(vec3(.205,.091,.049),vec3(.392,.260,.151),dust);
	float litter = smoothstep(.50,.76,earth_noise(p*.105+31.)*.78+clods*.22);
	return mix(soil,vec3(.110,.103,.051),litter*.78)*(.87+.20*clods+.07*grain);
}
float earth_grain(vec2 p) {
	float pixel_metres = max(length(dFdx(p)),length(dFdy(p)));
	return mix(earth_noise(p*53.),.5,smoothstep(.006,.028,pixel_metres));
}
