extends RefCounted
const PLANS=[
	["hut",5.2,5.0,2.35,"#ae815d","തെങ്ങിൻകുടിൽ"],
	["tiled",8.6,7.1,2.85,"#cbbf9e","മാമ്പറമ്പിൽ"],
	["mana",13.6,11.8,3.35,"#a75939","തെക്കേ മന"],
	["tiled",7.4,8.2,2.78,"#c7b399","കാവുങ്കൽ"],
	["hut",5.7,5.4,2.43,"#ae8966","കുന്നിൻകര"],
	["tiled",7.2,6.8,2.85,"#c3b99b","എസ്റ്റേറ്റ് മോട്ടോർ വർക്സ്"],
	["tiled",7.6,6.5,2.78,"#cab69b",""],
	["hut",5.4,5.2,2.40,"#aa8066",""]]
const PORCH=[.48,1.85,2.05,1.35,.90,1.15,1.55,.72]
const WORKSHOP_SLOT:=5
static func ordered_sites(origins:Array)->Array:
	var sites:=origins.duplicate()
	sites.insert(WORKSHOP_SLOT,[-5,-8.5])
	return sites

static func planting_clearances(origins:Array)->Array[Rect2]:
	var rects:Array[Rect2]=[]
	var sites:=ordered_sites(origins)
	for i in sites.size():
		var f:=Vector2(sites[i][0],sites[i][1]+2.4)
		var w:=float(PLANS[i][1]);var depth:=float(PLANS[i][2])
		var side_work:=2.3 if i in [1,3] else 0.
		rects.append(Rect2(f+Vector2(-w*.5-side_work-.55,-depth-.55),Vector2(w+side_work+1.1,depth+float(PORCH[i])+1.2)))
		var approach:float=[7.,8.,24.,8.,9.,2.7,8.,6.][i]
		rects.append(Rect2(f+Vector2(-1.65,0),Vector2(3.3,approach+1.5)))
		if i in [1,2]:rects.append(Rect2(f+Vector2(2.40,4.75 if i==1 else 8.35),Vector2(1.30,1.30)))
		if i==5:rects.append(Rect2(f+Vector2(-9.,.7),Vector2(10.,3.1)))
		if i in [0,1,2,4]:
			var centre:Vector2={0:Vector2(5.8,3.6),1:Vector2(8,-7),2:Vector2(-12,-10),4:Vector2(6,-5)}[i]
			rects.append(Rect2(f+centre-Vector2(2.5,2.),Vector2(5,4)))
	return rects
