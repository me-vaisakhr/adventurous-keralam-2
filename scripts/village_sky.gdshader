shader_type sky;
uniform vec3 sun_direction=vec3(.5,.7,.5);
uniform vec3 moon_direction=vec3(-.5,-.7,-.5);
uniform float daylight=1.;
uniform float twilight=0.;
uniform vec2 drift=vec2(0.);
uniform float illumination=0.;
uniform float storm=0.;
float hash(vec2 p) {
	vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
	q+=dot(q,q.yzx+19.19);
	return fract((q.x+q.y)*q.z);
}
float noise2(vec2 p) {
	vec2 i=floor(p),f=smoothstep(vec2(0.),vec2(1.),fract(p));
	return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float clouds(vec2 p) {
	float value=0.;
	float gain=.535;
	for(int i=0;i<4;i++) {
		value+=gain*noise2(p);
		p=mat2(vec2(1.76,1.01),vec2(-1.01,1.76))*p+12.7;
		gain*=.49;
	}
	return value;
}
// Project onto cube faces to keep the apparent star spacing stable near the poles.
float starfield(vec3 direction) {
	vec3 a=abs(direction);
	vec2 face;
	if(a.x>=a.y && a.x>=a.z) face=direction.yz/a.x+vec2(sign(direction.x)*4.,0.);
	else if(a.y>=a.z) face=direction.xz/a.y+vec2(sign(direction.y)*8.,0.);
	else face=direction.xy/a.z+vec2(sign(direction.z)*12.,0.);
	vec2 grid=face*58.;
	vec2 cell=floor(grid);
	float seed=hash(cell+18.);
	vec2 center=.22+.56*vec2(hash(cell+2.),hash(cell+43.));
	float radius=mix(.044,.13,seed*seed);
	float point=1.-smoothstep(radius*.25,radius,length(fract(grid)-center));
	return step(.84,seed)*point*(.30+1.1*hash(cell+71.));
}
float meteor(vec3 ray) {
	float cycle=floor(TIME/37.);
	float age=(mod(TIME,37.)-mix(6.,32.,hash(vec2(cycle,19.))))/.82;
	if(age<=0. || age>=1.) return 0.;
	float az=6.28318*hash(vec2(cycle,53.));
	vec3 origin=normalize(vec3(cos(az),mix(.40,1.4,hash(vec2(cycle,88.))),sin(az)));
	vec3 tangent=normalize(cross(origin,vec3(0.,1.,0.))-.32*(vec3(0.,1.,0.)-origin*origin.y));
	float along=dot(ray,tangent);
	float travel=age*.32;
	float tail=travel-along;
	float width=abs(dot(ray,cross(origin,tangent)));
	return step(.94,dot(ray,origin))*(1.-smoothstep(.0007,.003,width))*smoothstep(-.004,.002,tail)*(1.-smoothstep(.001,.085,tail))*smoothstep(0.,.1,age)*(1.-smoothstep(.70,1.,age));
}
void sky() {
	float altitude=max(EYEDIR.y,0.);
	vec3 horizon=mix(vec3(.80,.79,.70),vec3(.42,.47,.48),storm);
	vec3 zenith=mix(vec3(.18,.38,.61),vec3(.145,.188,.227),storm);
	horizon=mix(vec3(.018,.024,.044),mix(horizon,vec3(.99,.45,.22),twilight*.74),daylight);
 zenith=mix(vec3(.006,.012,.029),zenith,daylight);
 vec3 air=mix(horizon,zenith,pow(altitude,.47));
	vec2 p=EYEDIR.xz/(altitude+.16)*2.75;
	float mass=clouds(p+drift+vec2(9.4,2.8));
	float cover=smoothstep(mix(.52,.26,storm),mix(.69,.60,storm),mass);
	vec3 underside=mix(vec3(.66,.72,.73),vec3(.215,.246,.265),storm);
	vec3 lit=mix(vec3(1.05,1.03,.95),vec3(.57,.61,.61),storm);
	vec3 cloud=mix(lit,underside,smoothstep(.48,.73,mass));
	cloud*=mix(.036,1.,daylight);
 air=mix(air,cloud,cover*smoothstep(.01,.17,altitude));
	float open_sky=(1.-cover)*smoothstep(-.008,.045,EYEDIR.y);
	float sun=max(dot(EYEDIR,normalize(sun_direction)),0.);
	float moon=max(dot(EYEDIR,normalize(moon_direction)),0.);
	air+=open_sky*vec3(1.,.86,.63)*(.30*pow(sun,50.)+5.*smoothstep(.99993,.999975,sun));
	float lunar_disc=smoothstep(.99990,.999955,moon);
	float maria=.76+.24*noise2(EYEDIR.xz*620.);
	air+=open_sky*vec3(.88,.93,1.)*(1.-daylight)*(lunar_disc*2.3*maria+.12*pow(moon,130.));
	if(daylight<.98 && EYEDIR.y>.015) air+=open_sky*vec3(.86,.91,1.)*(starfield(EYEDIR)+2.5*meteor(EYEDIR))*(1.-daylight)*(1.-daylight);
	air+=illumination*vec3(.82,.87,1.)*(.30+cover*.7);
 COLOR=mix(mix(vec3(.126,.115,.073)*mix(.035,1.,daylight),horizon,smoothstep(-.4,0.,EYEDIR.y)),air,step(0.,EYEDIR.y));
}
