shader_type spatial;
global uniform float village_wind;
global uniform float village_rain;
render_mode cull_disabled, shadows_disabled;

uniform sampler2D scene_depth : hint_depth_texture, repeat_disable, filter_nearest;
uniform sampler2D scene_color : hint_screen_texture, repeat_disable, filter_linear;
uniform float reservoir_drop=0.;
uniform float water = .04;
uniform bool channel = false;
uniform vec4 rings[48];
uniform int ring_count=0;
uniform float ring_time = -5.;
varying vec2 ground;

void vertex() {
	ground = (MODEL_MATRIX * vec4(VERTEX,1.)).xz;
	VERTEX.y += water-reservoir_drop*smoothstep(229.,235.,ground.y);
}

float ndc_depth(vec2 uv) {
	float depth=textureLod(scene_depth,uv,0.).r;
	#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	return depth*2.-1.;
	#else
	return depth;
	#endif
}

// Refine the first visible intersection; rays leaving the image use the local probe.
vec4 reflected_scene(vec3 origin, vec3 ray, mat4 projection, mat4 inverse_projection) {
	float travel=.11;
	float last_travel=.04;
	for (int i=0;i<26;i++) {
		vec3 sample_pos=origin+ray*travel;
		vec4 clip=projection*vec4(sample_pos,1.);
		if (clip.w<=0.) break;
		vec2 uv=clip.xy/clip.w*.5+.5;
		if (any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)))) break;
		float raw=ndc_depth(uv);
		vec4 hit=inverse_projection*vec4(uv*2.-1.,raw,1.);
		float penetration=hit.z/hit.w-sample_pos.z;
		if (penetration>0. && penetration<.16+.22*travel) {
			float low=last_travel, high=travel;
			for (int j=0;j<3;j++) {
				float mid=.5*(low+high);
				vec3 test_pos=origin+ray*mid;
				vec4 candidate=projection*vec4(test_pos,1.);
				vec2 test_uv=candidate.xy/candidate.w*.5+.5;
				float test_depth=ndc_depth(test_uv);
				vec4 test_hit=inverse_projection*vec4(test_uv*2.-1.,test_depth,1.);
				if (test_hit.z/test_hit.w>test_pos.z) {high=mid; uv=test_uv;}
				else {low=mid;}
			}
			float edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
			return vec4(textureLod(scene_color,uv,0.).rgb,smoothstep(0.,.055,edge));
		}
		last_travel=travel;
		travel=travel*1.23+.06;
	}
	if (ray.z<-.001) {
		vec4 far_clip=projection*vec4(ray,0.);
		vec2 sky_uv=far_clip.xy/far_clip.w*.5+.5;
		float border=min(min(sky_uv.x,sky_uv.y),min(1.-sky_uv.x,1.-sky_uv.y));
		if (border>0. && textureLod(scene_depth,sky_uv,0.).r<.000001) {
			return vec4(textureLod(scene_color,sky_uv,0.).rgb,smoothstep(0.,.055,border));
		}
	}
	return vec4(0.);
}

void fragment() {
	float margin = min(UV.x, UV.y);
	if (!channel) {
		margin = min(margin, min(UV2.x, UV2.y));
	}
	float shelf = smoothstep(.22, channel ? 1.4 : .8,margin);
	float depth = channel ? (.035+UV2.x) : water*mix(.37,1.,shelf);
	vec2 p = ground;
	float phase = .83*sin(p.y*.94+p.x*.6) + .58*sin(p.x*1.2-p.y*.73);
	float broad = sin(dot(p,vec2(2.4,4.5)) + phase - TIME*.81);
	float cross_wave = sin(dot(p,vec2(-5.6,1.9)) + phase*.7 - TIME*.93);
	float wind = .55+.45*sin(dot(p,vec2(.61,-.34))+sin(p.y*.52));
	float fine = sin(dot(p,vec2(8.3,12.2)) + phase*2.1 - TIME*1.48);
	float detail = 1.-smoothstep(.028,.16,length(fwidth(ground)));
	vec2 slope = vec2(.021*broad-.016*cross_wave, .043*broad+.012*cross_wave);
	slope = slope*(.34+.58*wind) + detail*fine*vec2(.009,.015);
	slope*=.72+village_wind;
	if(village_rain>.015 && detail>.01){
		vec2 cell=floor(p*4.);
		float seed=fract(sin(dot(cell,vec2(12.9898,78.233)))*4375.5);
		vec2 d=fract(p*4.)-.5+.3*vec2(sin(seed*53.),cos(seed*31.));
		float age=fract(TIME*1.7+seed);
		float ring=length(d)-age*.52;
		slope+=d/max(.015,length(d))*sin(ring*52.)*exp(-ring*ring*170.)*(1.-age)*.09*village_rain*detail;
	}
	float wake_light=0.;
	float foam=0.;
	float silt=0.;
	for (int i=0;i<ring_count;i++) {
		float age = ring_time-rings[i].z;
		if (rings[i].w>0. && age>=0. && age<6.5) {
			vec2 offset=p-rings[i].xy;
			if(dot(offset,offset)>(age*.76+.85)*(age*.76+.85))continue;
			float radius=length(offset);
			float wave=radius-age*.76+.031*sin(p.x*18.+p.y*4.)+.024*sin(p.y*22.-p.x*5.);
			float envelope=exp(-wave*wave*18./(1.+age*.25))*smoothstep(0.,.12,age)*(1.-smoothstep(2.,6.5,age))/(1.+age*.16);
			wake_light+=sin(wave*20.)*envelope*rings[i].w;
			foam=max(foam,envelope*smoothstep(.1,.84,cos(wave*32.))*.16*rings[i].w*exp(-age*.84));
			silt=max(silt,(1.-smoothstep(.05,.29+age*.32,radius))*exp(-age*.65)*(1.-smoothstep(4.,6.5,age))*rings[i].w);
			slope += offset/max(.04,radius)*cos(wave*(29./(1.+age*.12)))*.067*rings[i].w*envelope*detail;
		}
	}
	vec3 normal = normalize(vec3(slope.x,1.,slope.y));
	NORMAL = normalize((VIEW_MATRIX * vec4(normal,0.)).xyz);
	float facing = clamp(dot(NORMAL,VIEW),.07,1.);
	float fresnel = .02+.98*pow(1.-facing,5.);
	float extinction = 1.-exp(-depth*1.35/max(.28,facing));
	ALBEDO = mix(vec3(.045,.042,.022),vec3(.019,.035,.024),shelf);
	vec4 reflected = vec4(0.);
	if (-VERTEX.z < 22. && facing < .92) reflected = reflected_scene(VERTEX,reflect(-VIEW,NORMAL),PROJECTION_MATRIX,INV_PROJECTION_MATRIX);
	float mirror = reflected.a*(.14+.52*fresnel);
	ALBEDO=mix(ALBEDO,vec3(.18,.094,.038),clamp(silt*.89,0.,.76));
	ALBEDO=mix(ALBEDO,vec3(.31,.36,.29),min(.27,foam));
	ALBEDO*=1.+clamp(wake_light,-.65,.65)*.23;
	ALBEDO *= 1.-mirror;
	EMISSION = reflected.rgb*mirror;
	RADIANCE = vec4(vec3(0.),reflected.a);
	ROUGHNESS = .09+.06*village_wind+.09*village_rain;
	SPECULAR = .29;
	ALPHA = clamp(.10+.32*foam+.23*silt+.57*extinction+.48*fresnel,0.,.90)*smoothstep(.0003,.016,water);
}

void light() {
	float incidence = max(dot(NORMAL,LIGHT),0.);
	DIFFUSE_LIGHT += LIGHT_COLOR * ATTENUATION * incidence / PI;
	vec3 halfway = normalize(LIGHT+VIEW);
	float glint = pow(max(dot(NORMAL,halfway),0.),190.);
	SPECULAR_LIGHT += LIGHT_COLOR * ATTENUATION * glint * .075;
}
