// Contact is evaluated at the tuft root, with the tips weighted by height.
uniform vec3 walker_contact=vec3(9999.);
uniform vec3 front_contact=vec3(9999.);
uniform vec3 rear_contact=vec3(9999.);
vec3 bend_under(vec3 root,vec3 actor,float reach){
	vec2 away=root.xz-actor.xz;
	float weight=(1.-smoothstep(.10,reach,length(away)))*(1.-smoothstep(.6,1.6,abs(root.y-actor.y)));
	return vec3(away.x,-.64,away.y)*weight;
}
vec3 grass_contact(vec3 root){
	vec2 axle=front_contact.xz-rear_contact.xz;
	float t=clamp(dot(root.xz-rear_contact.xz,axle)/max(.001,dot(axle,axle)),0.,1.);
	return bend_under(root,walker_contact,.48)+bend_under(root,mix(rear_contact,front_contact,t),1.03);
}
