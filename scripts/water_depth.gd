extends RefCounted
## Survey sections in world X/Z; the vehicle bridge reads the same banks and depths.
static var drawdown:=0.
static var rise:=0.
static func immersed_depth(x:float,z:float)->float:
 var bed:=at(x,z)
 return maxf(0.,bed+rise-drawdown*smoothstep(229.,235.,z)) if bed>.004 else bed

static var active:=false
static var profiles:Array=[]
static func at(x:float,z:float)->float:
 if not active or z<3. or z>321. or (x< -65. or x>20. or (z<=118. and x> -24. and x<15.)):return 0.
 if profiles.is_empty():profiles=JSON.parse_string(FileAccess.get_file_as_string("res://assets/water-sections.json"))
 var profile:Dictionary=profiles[0 if x<0 else 1]
 var row:float=(z-profile.start)/profile.step
 var i:=floori(row)
 var sections:Array=profile.sections
 if i<0 or i+1>=sections.size():return 0.
 var a:Array=sections[i]
 var b:Array=sections[i+1]
 var left:=lerpf(a[0],b[0],row-i)
 var right:=lerpf(a[1],b[1],row-i)
 var t:=clampf((x-left)/maxf(.001,right-left),0.,1.)
 return minf(lerpf(a[2],b[2],row-i)*4.*t*(1.-t),.82*maxf(0.,minf(x-left,right-x)))

static var relief:=PackedByteArray()
static func bund(x:float,z:float)->float:
 if not active or x< -71 or x>=21 or z<2 or z>=120:return 0.
 if relief.is_empty():relief=FileAccess.get_file_as_bytes("res://assets/bund-rise.bin")
 var gx:=(x+71)*8.;var gz:=(z-2)*8.
 var i:=floori(gz)*737+floori(gx)
 var f:=gx-floorf(gx)
 return .01*lerpf(lerpf(relief[i],relief[i+1],f),lerpf(relief[i+737],relief[i+738],f),gz-floorf(gz))
