shader_type spatial;
render_mode cull_disabled;
uniform vec4 cloth_tint : source_color = vec4(.86,.83,.75,1.0);
uniform bool kasavu = false;
uniform float front_clearance = 0.0;
uniform float motion_phase = 0.0;
uniform float motion_strength = 0.0;
uniform float body_height = 1.67;
uniform bool lower_wrap = true;
uniform vec2 thread_count = vec2(700.0,900.0);
void vertex(){
 float front=smoothstep(.025,.065,VERTEX.z);
 VERTEX+=NORMAL*.004;
 VERTEX.z+=front_clearance*front;
 // Pinned waist/shoulder, delayed low-amplitude movement toward the free hem.
 // Animation time (rather than TIME) keeps pause, scrubbing and playback speed coherent.
 float free_edge=lower_wrap ? 1.0-smoothstep(.08,.57,VERTEX.y/body_height) : 1.0-smoothstep(.46,.81,VERTEX.y/body_height);
 float lag=free_edge*1.15;
 float sway=sin(motion_phase-lag);
 VERTEX.x+=sway*free_edge*free_edge*motion_strength*.012;
 VERTEX.z+=sin(motion_phase*2.0-lag+VERTEX.x*8.0)*free_edge*motion_strength*.009;
}
void fragment(){
 vec2 thread=UV*thread_count;
 vec2 width=fwidth(thread);
 float visibility=1.0-smoothstep(.18,.70,max(width.x,width.y));
 float weave=sin(thread.x*6.2831853)*sin(thread.y*6.2831853);
 ALBEDO=cloth_tint.rgb*(.985+.015*weave*visibility);
 ROUGHNESS=kasavu?.70:.95;
 METALLIC=kasavu?.10:0.0;
 SPECULAR=.16;
}
