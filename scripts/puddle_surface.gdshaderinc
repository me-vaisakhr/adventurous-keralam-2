global uniform float puddle_mm;
global uniform float village_rain;
float depression(vec2 p){
	return 17.+5.*sin(p.x*.87+.55*sin(p.y*1.13))+3.*cos(p.y*1.6-p.x*.45)+2.*sin(dot(p,vec2(1.51,.74)));
}
void puddle_surface(vec2 p,mat4 view,inout vec3 color,inout vec3 normal,inout float rough,inout float spec){
	float depth=puddle_mm-depression(p);
	float up=clamp(dot(normalize(normal),mat3(view)*vec3(0.,1.,0.)),0.,1.);
	float pool=smoothstep(0.,1.4,depth)*smoothstep(.985,.998,up);
	vec2 d=fract(p*3.)-.5;
	float seed=fract(sin(dot(floor(p*3.),vec2(13.13,73.84)))*4317.);
	float age=fract(TIME*1.65+seed);
	float ring=length(d)-age*.58;
	vec2 wave=d/max(.025,length(d))*sin(ring*58.)*exp(-ring*ring*190.)*(1.-age)*village_rain*.11;
	normal=normalize(mix(normal,mat3(view)*normalize(vec3(wave.x,1.,wave.y)),pool));
	color=mix(color,color*.24+vec3(.009,.012,.012),pool);
	rough=mix(rough,.065+.08*village_rain,pool);
	spec=mix(spec,.88,pool);
}
