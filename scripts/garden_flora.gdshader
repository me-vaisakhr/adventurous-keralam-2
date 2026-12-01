shader_type spatial;
global uniform float village_wind;
render_mode cull_disabled;
uniform int species;
uniform float days = 46.;
uniform float moisture = .12;
instance uniform float maturity = .5;
varying flat float organ;
varying flat float age;
varying flat float flower_open;
varying flat float variation;

float hash(vec2 p){return fract(sin(dot(p,vec2(37.13,19.73)))*4276.31);}
uniform int removed_count=0;
uniform vec4 removed[64];
void vertex(){
	vec3 base=MODEL_MATRIX[3].xyz;
	vec3 root=CUSTOM0.xyz;
	organ=CUSTOM0.w;
	variation=fract(dot(floor(root*100.+.5),vec3(.071,.031,.053))+dot(floor(base.xz*10.+.5),vec2(.0371,.0137)));
	age=fract(days/(species==3?83.:157.)+variation);
	flower_open=0.;
	if(organ>1.5 && organ<2.5){
		float cohort=fract(days/(species==0?4.7:34.)+variation);
		float size=smoothstep(.08,.34,cohort)*(1.-smoothstep(.85,.98,cohort));
		float daytime=fract(days+.48);
		flower_open=species==0?smoothstep(.19,.35,daytime)*(1.-smoothstep(.69,.83,daytime)):smoothstep(.17,.42,cohort);
		if(species==1){
			float rainy=smoothstep(.33,.46,fract(days/365.))*(1.-smoothstep(.57,.69,fract(days/365.)));
			size*=1.-rainy*smoothstep(.29,.8,variation);
		}
		size*=smoothstep(.035,.16,maturity);
		vec3 delta=VERTEX-root;
		delta.xz*=mix(.21,1.,flower_open);
		delta.y+=length(delta.xz)*(.55-.7*flower_open);
		VERTEX=root+delta*size;
	}else if(organ>.5){
		if(organ>2.5)age=fract(days/83.+fract(organ*8.179+hash(base.xz)));
		float size=mix(.14,1.,smoothstep(0.,.18,age))*(1.-smoothstep(.94,1.,age));
		// Older woody shrubs retain their leafy tips as the lower stems open up.
		if(organ<1.5)size*=1.-smoothstep(.72,.98,maturity)*(1.-smoothstep(.30,.64,root.y))*smoothstep(.15,.8,variation);
		VERTEX=root+(VERTEX-root)*size;
		VERTEX.y-=length((VERTEX-root).xz)*smoothstep(.73,.97,age)*.32;
	}
	float h=clamp(VERTEX.y,0.,1.4);
	VERTEX.x+=h*h*(.011+.048*village_wind+.008*moisture)*sin(TIME*1.39+base.z*.8+root.x);
 if (organ>.5) for(int i=0;i<removed_count;i++){
  if(distance(vec4(root,organ),removed[i])<.003){VERTEX=root;break;}
 }
}
void fragment(){
	vec3 paint=COLOR.rgb;
	float gloss=.83;
	if(organ>.5 && (organ<1.5||organ>2.5)){
		vec3 midrib=species==2?vec3(.36,.20,.042):vec3(.107,.165,.064);
		float vein=(1.-smoothstep(.025,.094,abs(UV.x)))*smoothstep(.03,.16,UV.y)*(1.-smoothstep(.80,1.,UV.y));
		float fine=abs(fract(UV.y*6.-abs(UV.x)*.62)-.5);
		if(species==2){
			float edging=sin(UV.y*19.+variation*23.)*.12+sin(UV.y*34.-variation*11.)*.055;
			float patch=smoothstep(.60,.78,abs(UV.x)+edging)*smoothstep(.18,.78,variation);
			paint=mix(paint,mix(vec3(.32,.19,.042),vec3(.25,.066,.030),variation),patch*.82);
		}
		paint=mix(paint,midrib,vein*.82+(1.-smoothstep(.018,.077,fine))*.24);
		paint=mix(paint,vec3(.12,.16,.052),(1.-smoothstep(.04,.2,age))*.55);
		paint=mix(paint,vec3(.18,.105,.038),smoothstep(.77,.97,age)*.71);
		gloss=mix(.62,.34,moisture);
		BACKLIGHT=paint*.29;
	}else if(organ>1.5){
		paint*=.74+.26*flower_open;
		gloss=.65;
	}
	ALBEDO=paint*(1.-moisture*.14);
	ROUGHNESS=gloss;
}
