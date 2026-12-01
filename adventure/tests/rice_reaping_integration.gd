extends "res://adventure/tests/occupant_integration.gd"
func run():
 game=load("res://adventure/adventure.tscn").instantiate();root.add_child(game)
 if not await wait_for(func():return game.adventure_ready,90):game.finish(1);return
 var field=game.world_extension.field
 game.walker.settle(Vector3(.5,.06,16),0)
 for i in 8:
  if field.plots[0].stage==5:break
  game.request_action("paddy-next")
 var before:int=field.handful_count()
 for i in field.SHEAF_SIZE:
  var target:Dictionary=game.rice_target()
  if target.is_empty():game.walker.settle(game.walker.position+Vector3.RIGHT*.38,0)
  check(game.field_action().get('id')=='cut-rice',"Ripe stems in reach")
  game.request_action('cut-rice')
  check(game.walker.locked and field.handful_count()==before+i,"Cut waits for blade contact")
  check(await wait_for(func():return game.reaper.action=="",12),"Reaping motion ends")
  check(field.handful_count()==before+i+1 and field.plots[0].stage==5,"One handful removed; plot still standing")
 check(game.field_action().get('id')=='tie-rice',"Full arms prompt binding")
 game.request_action('tie-rice')
 check(await wait_for(func():return game.reaper.action=="",12),"Binding motion ends")
 check(field.handful_count()==0 and game.scenery.life.paddy_sheaves.size()==1,"Bundle placed and hands emptied")
 game.finish(int(not failures.is_empty()))
