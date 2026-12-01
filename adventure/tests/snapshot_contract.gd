extends SceneTree
func _initialize()->void:call_deferred('run')
func run()->void:
 if not FileAccess.file_exists('res://scripts/snapshot_buffer.gd'):
  print('FAIL a slow rendered frame can receive several complete simulator messages');quit(1);return
 var decoder=load('res://scripts/snapshot_buffer.gd').new()
 var chunk=''
 for frame in range(24):chunk+=JSON.stringify({'version':1,'frame':frame,'padding':'x'.repeat(16000)})+'\n'
 var output:Array=decoder.feed(chunk.to_utf8_buffer())
 assert(not decoder.rejected,'A burst of valid snapshots must not disconnect the scene')
 assert(output.size()==12 and output[-1].frame==23,'Bounded history retains the latest vehicle state')
 var message=JSON.stringify({'version':1,'frame':24})+'\n';var first=message.substr(0,8)
 assert(decoder.feed(first.to_utf8_buffer()).is_empty(),'Partial frames are retained')
 output=decoder.feed(message.substr(8).to_utf8_buffer());assert(output.size()==1 and output[0].frame==24)
 decoder.feed(('x'.repeat(262145)+'\n').to_utf8_buffer());assert(decoder.rejected,'An oversized single message is still rejected')
 print('ADVENTURE_SNAPSHOT_PASS · buffered bursts, latest state, split packets and per-message limit');quit()
