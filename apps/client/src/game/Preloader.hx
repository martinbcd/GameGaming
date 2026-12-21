package game;

/** Downloads res.pak with a progress bar, then points hxd.Res at it. **/
class Preloader extends h2d.Object {
	static inline final W = 600;
	static inline final H = 24;

	final bar:h2d.Graphics;

	public function new(s2d:h2d.Scene, url:String, onDone:() -> Void, onError:String->Void) {
		super(s2d);
		bar = new h2d.Graphics(this);
		setPosition((1920 - W) / 2, (1080 - H) / 2);
		drawBar(0);
		// the app's main loop only starts after loading, so render the bar ourselves
		hxd.System.setLoop(() -> h3d.Engine.getCurrent().render(s2d));
		final loader = new hxd.net.BinaryLoader(url);
		loader.onProgress = (cur, max) -> drawBar(max > 0 ? cur / max : 0);
		loader.onError = msg -> onError("Could not load the game assets" + (msg != "" ? " (" + msg + ")" : ""));
		loader.onLoaded = bytes -> {
			final fs = new hxd.fmt.pak.FileSystem();
			try
				fs.addPak(new hxd.fmt.pak.FileSystem.FileInput(bytes))
			catch (e:Dynamic) {
				onError("Could not read the game assets");
				return;
			}
			hxd.Res.loader = new hxd.res.Loader(fs);
			remove();
			onDone();
		};
		loader.load();
	}

	function drawBar(progress:Float) {
		bar.clear();
		bar.beginFill(0xFFFFFF, 0.15);
		bar.drawRect(0, 0, W, H);
		bar.beginFill(0xECC94B);
		bar.drawRect(3, 3, Math.max(0, (W - 6) * Math.min(1, progress)), H - 6);
		bar.endFill();
	}
}
