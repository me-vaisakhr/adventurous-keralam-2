shader_type spatial;
render_mode cull_disabled;
uniform sampler2D current_cache:filter_nearest,repeat_disable;
uniform sampler2D previous_cache:filter_nearest,repeat_disable;
uniform bool current_continuous=false;
uniform bool previous_continuous=false;
uniform int current_rows=49;
uniform int previous_rows=49;
uniform int current_frames=2;
uniform int previous_frames=2;
uniform float phase=0.0;
uniform float previous_phase=0.0;
uniform float transition=1.0;
uniform vec3 cloth_offset=vec3(0.0);
uniform mat4 thigh_delta_l;
uniform mat4 thigh_delta_r;
uniform float pose_fit=0.0;
uniform sampler2D supported_cache:filter_nearest,repeat_disable;
uniform bool supported_active=false;
uniform int supported_frames=1;
uniform float supported_phase=0.0;
uniform sampler2D supported_waist_weights:filter_nearest,repeat_disable;
uniform mat4 supported_waist_delta=mat4(1.0);
vec3 cached(sampler2D cache,int rows,int frames,float time,vec2 uv){
 float row=clamp(uv.y,0.0,1.0)*float(rows-1);int a=int(row);int b=min(a+1,rows-1);int col=int(round(clamp(uv.x,0.0,1.0)*96.0));
 float frame=clamp(time,0.0,1.0)*float(frames-1);int f=int(frame);int g=min(f+1,frames-1);
 vec3 p=mix(texelFetch(cache,ivec2(a*97+col,f),0).rgb,texelFetch(cache,ivec2(b*97+col,f),0).rgb,fract(row));
 vec3 q=mix(texelFetch(cache,ivec2(a*97+col,g),0).rgb,texelFetch(cache,ivec2(b*97+col,g),0).rgb,fract(row));
 return mix(p,q,fract(frame));
}
// The original walking bake starts on the left hip and stores a continuous sheet.
vec2 wrap_uv(vec2 uv,bool continuous){
 if(!continuous)return uv;
 float col=uv.x*96.;
 float source=col<=64.?mix(22.,96.,col/64.):mix(0.,22.,(col-65.)/31.);
 return vec2(source/96.,uv.y);
}
vec3 cloth_at(vec2 uv){
 vec3 p=mix(cached(previous_cache,previous_rows,previous_frames,previous_phase,wrap_uv(uv,previous_continuous)),cached(current_cache,current_rows,current_frames,phase,wrap_uv(uv,current_continuous)),transition);
 vec3 base=p+cloth_offset;
 if(pose_fit>.001){
  vec3 fitted=mix((thigh_delta_r*vec4(p,1)).xyz,(thigh_delta_l*vec4(p,1)).xyz,smoothstep(-.10,.10,p.x));
  vec3 correction=fitted-base;
  correction*=min(1.,.16/max(length(correction),.0001));
  base+=correction*smoothstep(.10,.75,uv.y)*pose_fit;
 }
 return base;
}
vec3 supported_at(int index){
 float f=clamp(supported_phase,0.,1.)*float(supported_frames-1);
 int a=int(f);int b=min(a+1,supported_frames-1);
 vec3 point=mix(texelFetch(supported_cache,ivec2(index,a),0).rgb,texelFetch(supported_cache,ivec2(index,b),0).rgb,fract(f));
 float weight=clamp(texelFetch(supported_waist_weights,ivec2(index,0),0).r,0.,1.);
 return mix(point,(supported_waist_delta*vec4(point,1.)).xyz,weight);
}
vec3 fallback_at(vec2 uv,float seam){
 return seam<0.?cloth_at(uv):mix(cloth_at(vec2(64./96.,uv.y)),cloth_at(vec2(0.,uv.y)),seam);
}
void vertex(){
 if(supported_active){
  int index=int(round(UV2.x));int row=int(round(UV.y*48.));
  int left=index;int right=index;int above=index;int below=index;
  if(UV2.y>=0.){
   int col=int(round(UV2.y*12.));left=index-min(col,1);right=index+min(12-col,1);
   if(col==0){left=row*97+63;}
   if(col==12){right=row*97+1;}
   above=index-(row>0?13:0);below=index+(row<48?13:0);
  }else{
   int col=int(round(UV.x*96.));left=index-(col>65?1:0);right=index+(col<96?1:0);
   if(col<65){left=col==0?49*97+row*13+11:index-1;right=col==64?49*97+row*13+1:index+1;}
   above=index-(row>0?97:0);below=index+(row<48?97:0);
  }
  VERTEX=supported_at(index);
  NORMAL=normalize(cross(supported_at(below)-supported_at(above),supported_at(right)-supported_at(left)));
 }else{
 VERTEX=fallback_at(UV,UV2.y);
 float col=round(UV.x*96.0);float left=max(col-1.0,0.0);float right=min(col+1.0,96.0);
 if(col<65.0){left=mod(col+64.0,65.0);right=mod(col+1.0,65.0);}else{left=max(left,65.0);}
 vec3 across=UV2.y<0.?cloth_at(vec2(right/96.0,UV.y))-cloth_at(vec2(left/96.0,UV.y)):fallback_at(UV,min(1.,UV2.y+.02))-fallback_at(UV,max(0.,UV2.y-.02));
 vec3 down=fallback_at(vec2(UV.x,min(1.0,UV.y+.012)),UV2.y)-fallback_at(vec2(UV.x,max(0.0,UV.y-.012)),UV2.y);
 NORMAL=normalize(cross(down,across));
 }
}
void fragment(){
 float col=round(UV.x*96.0);
 bool border=(col>=65.0&&UV.y>.977)||col>94.0;
 float weave=(sin(UV.x*620.0)*sin(UV.y*490.0))*.012;
 ALBEDO=(border?vec3(.065,.095,.16):vec3(.86,.845,.79))+weave;
 ROUGHNESS=.94;
}
