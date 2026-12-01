extends RefCounted
## Calendar windows from simulation/paddy.ts; growth within each window follows riceAt.
const NAMES:=["Nursery","Transplanted","Tillering","Heading","Ripening","Ready to cut","Cut stubble","Fallow"]
const KEEP:=[.08,.03,.06,.06,0.,0.,0.,0.]
const AGE:=[0.,25.,35.,70.,90.,120.,130.]
static func sample(days:float, plot:int, cut_cycle:int=-100000)->Dictionary:
	var date:=days-float(plot)*1.25
	if plot>=4:date=days+float([17.,52.,36.,6.][(plot-4)%4])
	var year:=floori((date-15.)/365.)
	var day:=fposmod(date-15.,365.)+15.
	var start:=15
	var crop:="Puncha"
	var lengths:=[10.,15.,45.,15.,10.]
	if day>=256.:
		start=256;crop="Mundakan";lengths=[15.,20.,55.,20.,15.]
	elif day>=121.:
		start=121;crop="Virippu";lengths=[20.,20.,60.,20.,15.]
	var cycle:=year*365+start
	var elapsed:=day-start
	var age:=140.
	var stop:=0.
	var targets:=[0.,25.,35.,90.,130.,140.]
	for i in lengths.size():
		if elapsed<stop+float(lengths[i]):
			age=lerpf(targets[i],targets[i+1],(elapsed-stop)/float(lengths[i]))
			break
		stop+=float(lengths[i])
	var stage:=7
	for i in AGE.size():
		if age>=AGE[i] and age<140.:stage=i
	if cut_cycle==cycle and stage in [5,6]:stage=6
	return {"stage":stage,"age":age,"crop":crop,"cycle":cycle,"water":KEEP[stage]}
