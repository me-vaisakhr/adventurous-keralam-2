extends PanelContainer
signal chosen(person_name: String, values: Array)
signal dismissed
const Profile = preload("res://adventure/villager_profile.gd")
var picker := OptionButton.new()
var sliders: Array[HSlider] = []
var styles: Array[OptionButton] = []
var people: Dictionary

func _ready() -> void:
	var margin := MarginContainer.new()
	for edge in ["left","right","top","bottom"]: margin.add_theme_constant_override("margin_"+edge,18)
	add_child(margin)
	var stack := VBoxContainer.new()
	stack.add_theme_constant_override("separation",10)
	margin.add_child(stack)
	var title := Label.new(); title.text="Villagers"; title.add_theme_font_size_override("font_size",26); stack.add_child(title)
	for id in Profile.DEFAULTS:picker.add_item(id)
	stack.add_child(picker)
	for field in Profile.FIELDS:
		var row := HBoxContainer.new();stack.add_child(row)
		var label := Label.new();label.text=field[0];label.custom_minimum_size.x=72;row.add_child(label)
		var slider := HSlider.new();slider.min_value=field[1];slider.max_value=field[2];slider.step=1
		slider.custom_minimum_size.x=120;slider.size_flags_horizontal=Control.SIZE_EXPAND_FILL;row.add_child(slider)
		var reading := Label.new();reading.custom_minimum_size.x=72;reading.horizontal_alignment=HORIZONTAL_ALIGNMENT_RIGHT;row.add_child(reading)
		slider.value_changed.connect(func(v):reading.text=str(int(v))+str(field[3]))
		sliders.append(slider)
	for options in [["Hair",preload("res://adventure/villager_grooming.gd").HAIR],["Facial hair",preload("res://adventure/villager_grooming.gd").FACE]]:
		var row:=HBoxContainer.new();stack.add_child(row)
		var label:=Label.new();label.text=options[0];label.custom_minimum_size.x=80;row.add_child(label)
		var choice:=OptionButton.new();choice.size_flags_horizontal=Control.SIZE_EXPAND_FILL;row.add_child(choice)
		for option in options[1]:choice.add_item(option)
		styles.append(choice)
	var buttons := HBoxContainer.new();stack.add_child(buttons)
	var play := Button.new();play.text="Save and play";play.pressed.connect(_apply);buttons.add_child(play)
	var back := Button.new();back.text="Back";back.pressed.connect(func():dismissed.emit());buttons.add_child(back)
	picker.item_selected.connect(_select)

func edit(book) -> void:
	people=book.people
	picker.select(Profile.DEFAULTS.keys().find(book.active))
	_select(picker.selected)
	show();picker.grab_focus()

func _select(index: int) -> void:
	var values: Array=people[picker.get_item_text(index)]
	for i in sliders.size():
		sliders[i].set_value_no_signal(values[i])
		sliders[i].value_changed.emit(values[i])

	for i in styles.size():styles[i].select(values[4+i])

func _apply() -> void:
	var values := []
	for slider in sliders:values.append(int(slider.value))
	for choice in styles:values.append(choice.selected)
	chosen.emit(picker.get_item_text(picker.selected),values)
