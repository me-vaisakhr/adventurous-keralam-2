shader_type spatial;
render_mode cull_disabled;
uniform mat4 part_to_body;
uniform mat4 body_to_part;
uniform float roll_amount=0.0;
uniform int role=4;
uniform vec4 tint:source_color=vec4(.35,.36,.32,1);
uniform sampler2D woven:source_color,filter_linear_mipmap,repeat_enable;
uniform bool clear_window=false;
uniform bool wet=false;
vec3 roll_point(vec3 p){
 float bottom=role==4?1.14:1.16;
 float top=role==4?1.755:1.835;
 float edge=mix(bottom,top,roll_amount);
 if(p.y>=edge||roll_amount<.0001)return p;
 float radius=.012+.032*sqrt(roll_amount);
 float angle=(edge-p.y)/radius;
 p.y=edge+radius*sin(angle);
 if(role==4)p.z+=radius*(1.0-cos(angle));
 else p.x+=(role==2?-1.0:1.0)*radius*(1.0-cos(angle));
 return p;
}
void vertex(){VERTEX=(body_to_part*vec4(roll_point((part_to_body*vec4(VERTEX,1)).xyz),1)).xyz;}
void fragment(){
 if(clear_window){ALBEDO=vec3(.68,.79,.71);ALPHA=.18*(1.0-smoothstep(.95,1.0,roll_amount));ROUGHNESS=.18;}
 else{ALBEDO=tint.rgb*(.86+texture(woven,UV*3.).rgb*.2)*(wet?.81:1.);ALPHA=1.0-smoothstep(.95,1.0,roll_amount);ROUGHNESS=.98;}
 SPECULAR=.2;
}
