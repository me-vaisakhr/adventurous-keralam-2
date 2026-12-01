shader_type spatial;
// Ordinary depth testing keeps hidden service parts behind the Jeep's bodywork.
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled;

uniform vec4 amber : source_color = vec4(0.96, 0.63, 0.19, 1.0);
uniform bool outline_pass = false;
uniform float strength = 1.0;
uniform float shell_width = 0.004;

// Match the existing cloth and progressive-roll vertex deformation without
// changing or chaining passes onto any imported material.
uniform int source_mode = 0;
uniform int cloth_role = 0;
uniform vec3 cloth_min = vec3(0.0);
uniform vec3 cloth_extent = vec3(1.0);
uniform vec4 cloth_window = vec4(0.0);
uniform float cloth_offsets[117];
uniform mat4 part_to_body;
uniform mat4 body_to_part;
uniform float roll_amount = 0.0;
uniform int role = 4;

vec3 rolled_point(vec3 point) {
 float bottom = role == 4 ? 1.14 : 1.16;
 float top = role == 4 ? 1.755 : 1.835;
 float edge = mix(bottom, top, roll_amount);
 if (point.y >= edge || roll_amount < 0.0001) return point;
 float radius = 0.012 + 0.032 * sqrt(roll_amount);
 float angle = (edge - point.y) / radius;
 point.y = edge + radius * sin(angle);
 if (role == 4) point.z += radius * (1.0 - cos(angle));
 else point.x += (role == 2 ? -1.0 : 1.0) * radius * (1.0 - cos(angle));
 return point;
}

void vertex() {
 if (source_mode == 2) {
  VERTEX = (body_to_part * vec4(rolled_point((part_to_body * vec4(VERTEX, 1.0)).xyz), 1.0)).xyz;
 } else if (source_mode == 1 && cloth_role > 0) {
  vec3 q = (VERTEX - cloth_min) / max(cloth_extent, vec3(0.0001));
  vec2 uv = cloth_role == 1 ? q.xz : (cloth_role == 4 ? q.xy : q.zy);
  uv = clamp(uv, vec2(0.0), vec2(1.0));
  vec2 grid = uv * vec2(8.0, 12.0);
  ivec2 cell = min(ivec2(floor(grid)), ivec2(7, 11));
  vec2 f = grid - vec2(cell);
  int k = cell.y * 9 + cell.x;
  float displacement = mix(mix(cloth_offsets[k], cloth_offsets[k + 1], f.x), mix(cloth_offsets[k + 9], cloth_offsets[k + 10], f.x), f.y);
  if (cloth_window.z > cloth_window.x && cloth_window.w > cloth_window.y) {
   float pin = step(cloth_window.x - 0.025, uv.x) * step(uv.x, cloth_window.z + 0.025) * step(cloth_window.y - 0.025, uv.y) * step(uv.y, cloth_window.w + 0.025);
   displacement *= 1.0 - pin;
  }
  if (cloth_role == 1) VERTEX.y += displacement;
  else if (cloth_role == 4) VERTEX.z += displacement;
  else VERTEX.x += displacement * (cloth_role == 2 ? -1.0 : 1.0);
 }
 VERTEX += NORMAL * (outline_pass ? shell_width : 0.0007);
}

void fragment() {
 if (outline_pass && FRONT_FACING) discard;
 float rolling_fade = source_mode == 2 ? 1.0 - smoothstep(0.95, 1.0, roll_amount) : 1.0;
 ALBEDO = amber.rgb;
 EMISSION = amber.rgb * (outline_pass ? 0.08 : 0.0);
 ALPHA = (outline_pass ? 0.72 : 0.14) * strength * rolling_fade;
 ROUGHNESS = 1.0;
}
