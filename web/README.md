# GitHub Pages export

Play the estate pilot at https://me-vaisakhr.github.io/adventurous-keralam-2/.
Use a desktop browser with WebGL 2 and a keyboard. The first launch downloads the engine and village assets. Progress is stored in the browser for this site.

Run `python3 web/build.py` on macOS with Godot 4.7.2 and its matching web export templates installed. Set `GODOT` to override the default application path. The build stages the game in a temporary directory and writes the single-threaded Compatibility export to `build/web`. Serve that directory over HTTP to test it. Publish its contents, including `.nojekyll`, to the root of the `gh-pages` branch.

The web build runs the vehicle simulation in the page and uses the estate's mesh terrain fallback. The native Terrain3D and Effekseer extensions are excluded.
