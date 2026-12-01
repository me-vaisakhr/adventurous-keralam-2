extends CanvasLayer
## Wall-clock intervals capture real stalls (engine delta can be clamped).
const TARGET_MS:=1000./60.
const WINDOW_US:=3000000
var intervals:=PackedFloat64Array()
var stamps:=PackedInt64Array()
var last:=0
var refresh_at:=0
var drop_until:=0
var hitch_until:=0
var hitch_ms:=0.
var label:=Label.new()

func _ready()->void:
 layer=90
 RenderingServer.viewport_set_measure_render_time(get_viewport().get_viewport_rid(),true)
 label.anchor_left=1.;label.anchor_right=1.
 label.offset_left=-410.;label.offset_top=75.
 label.mouse_filter=Control.MOUSE_FILTER_IGNORE
 var box:=StyleBoxFlat.new()
 box.bg_color=Color(.035,.052,.045,.93)
 for edge in [SIDE_LEFT,SIDE_TOP,SIDE_RIGHT,SIDE_BOTTOM]:box.set_content_margin(edge,9.)
 label.add_theme_stylebox_override("normal",box)
 label.add_theme_font_size_override("font_size",15)
 add_child(label)
 label.text="Measuring frames…  ·  F4"
 last=Time.get_ticks_usec()

func _process(_dt:float)->void:
 var now:=Time.get_ticks_usec()
 var ms:=(now-last)*.001
 last=now
 if ms<=0.:return
 intervals.append(ms);stamps.append(now)
 while stamps.size()>1 and stamps[0]<now-WINDOW_US:
  stamps.remove_at(0);intervals.remove_at(0)
 if ms>TARGET_MS*1.2:drop_until=now+750000
 if ms>=50.:
  hitch_ms=ms
  hitch_until=now+2000000
 if not visible or now<refresh_at:return
 refresh_at=now+250000
 var values:=intervals.duplicate();values.sort()
 var total:=0.;var drops:=0
 for value in values:
  total+=value
  if value>TARGET_MS*1.2:drops+=1
 var p95:=values[ceili(values.size()*.95)-1]
 var p99:=values[ceili(values.size()*.99)-1]
 var state:="ON TARGET"
 var tint:=Color("#a4e4c0")
 if now<drop_until or p95>TARGET_MS*1.2:state="FRAME DROP";tint=Color("#ffd173")
 if now<hitch_until:state="HITCH  %.0f ms"%hitch_ms;tint=Color("#ff927d")
 label.modulate=tint
 var viewport_id:=get_viewport().get_viewport_rid()
 var gpu:=RenderingServer.viewport_get_measured_render_time_gpu(viewport_id)
 var gpu_text:="GPU %.1f ms"%gpu if gpu>0. else "GPU time unavailable"
 var snapshot:Dictionary=get_parent().state
 var sent_ms:=float(snapshot.get("sentUnixMs",0.))
 var age_text:="Snapshot age unavailable" if sent_ms<=0. else "Snapshot %.1f ms old"%maxf(0.,Time.get_unix_time_from_system()*1000.-sent_ms)
 var physics_ms:=Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS)*1000.
 label.text=("%s   ·   F4\n%.0f FPS   |   p95 %.1f   |   p99 %.1f   |   peak %.1f ms\n"
  +"%d / %d frames over 20 ms   ·   60 FPS target\n%s   ·   physics %.1f ms\n%s\n"
  +"%d draw calls   ·   %.1fM primitives")%[state,1000.*values.size()/total,p95,p99,values[-1],
  drops,values.size(),gpu_text,physics_ms,age_text,Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME),
  Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME)/1000000.]
