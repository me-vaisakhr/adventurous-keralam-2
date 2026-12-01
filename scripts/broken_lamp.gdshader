shader_type spatial;
render_mode cull_disabled;
uniform vec3 lens_min;
uniform vec3 lens_size=vec3(1.0);
uniform vec4 tint:source_color=vec4(.8,.4,.08,.85);
varying vec2 pane;
void vertex(){pane=(VERTEX.xy-lens_min.xy)/max(lens_size.xy,vec2(.0001));}
void fragment(){
 float edge=.10+.045*sin(pane.x*79.0)*sin(pane.y*67.0);
 if(pane.x>edge&&pane.x<1.0-edge&&pane.y>edge&&pane.y<1.0-edge)discard;
 float scratch=step(.94,sin(pane.x*163.0+pane.y*113.0));
 ALBEDO=mix(tint.rgb,vec3(.9,.92,.87),scratch*.6);
 ALPHA=tint.a;ROUGHNESS=.32;SPECULAR=.7;EMISSION=vec3(0.0);
}
