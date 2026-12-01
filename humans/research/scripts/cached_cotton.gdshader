shader_type spatial;
render_mode cull_disabled;
uniform sampler2D position_cache : filter_nearest, repeat_disable;
uniform int columns=89;
uniform int rows=57;
uniform int frame_count=69;
uniform int inner_columns=0;
uniform bool folded=false;
uniform bool dressing_sheet=false;
uniform bool physical_hem_border=false;
varying float hem_distance;
uniform bool continuous_wrap=false;
uniform bool kara_at_start=false;
uniform vec3 fold_kara=vec3(.58,.43,.17);
uniform float phase=0.0;
vec3 position_at(int id,int f){return texelFetch(position_cache,ivec2(id,f),0).rgb;}
vec3 sample_position(int id){float f=clamp(phase,0.,1.)*float(frame_count-1);return mix(position_at(id,int(f)),position_at(id,min(int(f)+1,frame_count-1)),fract(f));}
void vertex(){
 int col=int(round(UV.x*float(columns-1)));int row=int(round(UV.y*float(rows-1)));int id=row*columns+col;
 VERTEX=sample_position(id);
 hem_distance=length(VERTEX-sample_position((rows-1)*columns+col));
 int left=max(col-1,0);int right=min(col+1,columns-1);
 if(inner_columns>0){if(col<inner_columns){left=(col+inner_columns-1)%inner_columns;right=(col+1)%inner_columns;}else{left=max(col-1,inner_columns);}}
 vec3 across=sample_position(row*columns+right)-sample_position(row*columns+left);
 vec3 down=sample_position(min(row+1,rows-1)*columns+col)-sample_position(max(row-1,0)*columns+col);
 NORMAL=normalize(cross(down,across));
}
void fragment(){
 int col=int(round(UV.x*float(columns-1)));
 bool returned_hem=folded&&inner_columns>0&&col>=inner_columns&&UV.y>.985;
 bool border=(folded&&inner_columns==0&&UV.y>.98)||returned_hem||(!folded&&(physical_hem_border?hem_distance<.014:UV.y>(continuous_wrap?.970:.955)))||(inner_columns>0?(kara_at_start?(col>=inner_columns&&col<inner_columns+2):col>=columns-3):UV.x>(continuous_wrap?.988:.977));
 if(dressing_sheet){border=UV.y>.982||UV.x>.988;}
 // Muted gold kara, chosen from the supplied full and folded white mundu.
 // Fine parallel woven lines stay within the border rather than painting stripes on the body.
 float edge_u=float(col-inner_columns)/float(columns-inner_columns-1);
 float narrow_line=step(.985,edge_u);
 vec3 cotton=vec3(.86,.845,.79);
 vec3 kara=continuous_wrap?mix(vec3(.035,.055,.12),vec3(.11,.16,.28),narrow_line):mix(fold_kara*.86,fold_kara,narrow_line);
 ALBEDO=border?kara:cotton;
 ROUGHNESS=.93;
}
