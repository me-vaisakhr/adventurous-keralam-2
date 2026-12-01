extends "res://adventure/tests/occupant_integration.gd"

func run()->void:
 var book=preload("res://adventure/villager_profile.gd").new()
 var path="/tmp/monsoon-profile-test-%d.cfg"%OS.get_process_id()
 book.active="Leela";book.people.Leela=[88,55,152,90,2,1]
 check(book.save_profiles(path)==OK,"profile save succeeds")
 var restored=preload("res://adventure/villager_profile.gd").new();restored.load_profiles(path)
 check(restored.active==book.active and restored.people==book.people,"all profile dimensions and styles survive reload")
 DirAccess.remove_absolute(path)
 game=load("res://adventure/adventure.tscn").instantiate()
 root.add_child(game)
 if not await wait_for(func():return game.adventure_ready,50):game.finish(1);return
 var speeds: Array=[]
 for sample in [["Ravi",[24,88,184,110,4,3]],["Leela",[78,56,154,88,3,0]]]:
  var id:String=sample[0];var values:Array=sample[1]
  game.set_menu(true);await process_frame;await process_frame
  var button_found:=false
  for control in game.adventure_hud._action_list.get_children():
   if control.get_meta("action_id","")=="edit-villagers":
    control.pressed.emit();button_found=true;break
  check(button_found,"Villagers action available in the Tab menu")
  var editor=game.adventure_hud.villager_editor
  check(editor.is_visible_in_tree(),"editor opens in game")
  editor.picker.select(game.villagers.people.keys().find(id));editor._select(editor.picker.selected)
  for i in 4:editor.sliders[i].value=values[i]
  for i in 2:editor.styles[i].select(values[4+i])
  editor._apply()
  check(game.villagers.active==id and game.villagers.people[id]==values,id+" editor applies all six controls")
  var model=game.person.wardrobe if game.person.playing_meera else game.person.actor
  var groom=game.person.grooming[model]
  check(groom.pieces.Beard.is_visible_in_tree()==(values[5]==3) and groom.pieces.Bun.is_visible_in_tree()==(values[4]==3),"grooming visible on active body")
  game.walker.settle(Vector3(8,game.World.height_at(8,0)+.05,0),0)
  game.held_keys[KEY_W]=true;await create_timer(.85).timeout
  var walk_speed:float=game.walker.velocity.length()
  check(game.person.motion=="Walk" and walk_speed>.45,id+" walks")
  game.held_keys[KEY_SHIFT]=true;await create_timer(.95).timeout
  var run_speed:float=game.walker.velocity.length()
  check(game.person.motion=="Jog" and run_speed>walk_speed,id+" runs")
  speeds.append([walk_speed,run_speed]);game.held_keys.clear()
  game.walker.settle(game.director.stance("enter"),game.jeep.rotation.y)
  game.request_action("enter")
  check(await wait_for(func():return game.policy.is_seated(),25),id+" boards driver seat")
  check(game.person.pose_errors.get("hips",INF)<.025,id+" lands on seat")
  game.request_action("exit")
  check(await wait_for(func():return game.policy.is_on_foot(),25),id+" exits")
 check(speeds[1][0]<speeds[0][0] and speeds[1][1]<speeds[0][1],"different profiles produce different measured speeds")
 print("PROFILE_SPEEDS ",speeds," FAILURES ",failures)
 game.finish(0 if failures.is_empty() else 1)
