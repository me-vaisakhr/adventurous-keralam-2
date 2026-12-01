shader_type spatial;
render_mode cull_disabled, world_vertex_coords;
uniform vec3 shoulder_width;
uniform vec3 rear_clearance;
uniform vec3 tail[40];
uniform vec3 tuck[481];
vec3 across(int row, float x) {
	float u=clamp(x,0.,1.)*4.;
	int col=min(3,int(u));
	return mix(tail[row*5+col],tail[row*5+col+1],u-float(col));
}
vec3 front_point(vec2 uv){
	float col=clamp(uv.x,0.,1.)*12.;
	float row=clamp((1.-uv.y)*(36./.4875),0.,36.);
	int c=min(11,int(col));
	int r=min(35,int(row));
	int i=r*13+c;
	return mix(mix(tuck[i],tuck[i+1],col-float(c)),mix(tuck[i+13],tuck[i+14],col-float(c)),row-float(r));
}
void vertex(){
	float row=clamp(UV.y/.05,0.,7.);
	int r=min(6,int(row));
	vec3 rest=mix(across(r,UV.x),across(r+1,UV.x),row-float(r));
	float bridge=smoothstep(.30,.40,UV.y);
	if(bridge<1.){
		vec3 along=across(r+1,UV.x)-across(r,UV.x);
		vec3 width=mix(across(r,UV.x+.03)-across(r,UV.x-.03),
			across(r+1,UV.x+.03)-across(r+1,UV.x-.03),row-float(r));
		vec3 n=cross(along,width);
		if(dot(n,n)>1e-12) NORMAL=normalize(mix(normalize(n),NORMAL,bridge));
	}
	VERTEX=mix(rest,VERTEX,bridge);
	VERTEX+=rear_clearance*smoothstep(.32,.39,UV.y)*(1.-smoothstep(.425,.46,UV.y));
	VERTEX+=shoulder_width*(UV.x-.5)*smoothstep(.38,.44,UV.y);
	float fit=smoothstep(.504,.516,UV.y);
	if(fit>0.){
		vec3 along=front_point(UV-vec2(0.,.006))-front_point(UV+vec2(0.,.006));
		vec3 across_panel=front_point(UV+vec2(.025,0.))-front_point(UV-vec2(.025,0.));
		vec3 n=cross(across_panel,along);
		if(dot(n,n)>1e-12) NORMAL=normalize(mix(NORMAL,normalize(n),fit));
		VERTEX=mix(VERTEX,front_point(UV),fit);
	}
}
void fragment(){
	float border_width=mix(.04,.075,smoothstep(.48,.60,UV.y));
	float edge = 1.-smoothstep(border_width-.004,border_width+.004,min(UV.x,1.-UV.x));
	float stripe = 1.-smoothstep(.004,.008,abs(min(UV.x,1.-UV.x)-(border_width+.014)));
	float hem = 1.-smoothstep(.045,.053,UV.y);
	float reeds = .5+.5*cos(TAU*UV.x*3.2 + UV.y*3.);
	ALBEDO = mix(vec3(.86,.81,.68)*(.94+.06*reeds),vec3(.56,.35,.11),max(edge,max(stripe,hem)));
	ROUGHNESS=.92;
}
