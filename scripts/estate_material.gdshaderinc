// World-space projection also covers scaled BoxMesh instances and UV-less yard soil.
uniform bool pilot_surface = false;
uniform sampler2D pilot_color : source_color,repeat_enable,filter_linear_mipmap_anisotropic;
uniform sampler2D pilot_normal : hint_normal,repeat_enable,filter_linear_mipmap_anisotropic;
uniform sampler2D pilot_roughness : repeat_enable,filter_linear_mipmap_anisotropic;
uniform float metres_per_tile=1.0;
uniform float wetness=0.0;
uniform float relief_strength=.12;
varying vec3 pilot_position;
varying vec3 pilot_world_normal;
void apply_estate_material(vec3 at,vec3 world_normal,vec3 view_pos,inout vec3 n,inout vec3 color,inout float roughness){
	vec3 axis=abs(world_normal);
	vec2 uv=axis.y>=max(axis.x,axis.z)?at.xz:axis.x>axis.z?at.zy:at.xy;
	uv/=metres_per_tile;
	vec3 sampled=texture(pilot_color,uv).rgb;
	float r=texture(pilot_roughness,uv).r;
	vec2 xy=(texture(pilot_normal,uv).rg*2.-1.)*relief_strength;
	vec3 detail=vec3(xy,sqrt(max(.0,1.-dot(xy,xy))));
	vec3 dx=dFdx(view_pos),dy=dFdy(view_pos);
	vec2 u=dFdx(uv),v=dFdy(uv);
	vec3 perp_x=cross(dy,n),perp_y=cross(n,dx);
	vec3 tangent=perp_x*u.x+perp_y*v.x;
	vec3 bitangent=perp_x*u.y+perp_y*v.y;
	float scale=inversesqrt(max(max(dot(tangent,tangent),dot(bitangent,bitangent)),1e-9));
	n=normalize(tangent*(scale*detail.x)+bitangent*(scale*detail.y)+n*detail.z);
	float soak=clamp(wetness*.77,0.,.8);
	color=sampled*mix(1.,.68,soak);
	roughness=mix(r,.40,soak);
}
