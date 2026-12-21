package game;

import haxe.io.Bytes;

/**
	Downloads the assets with a progress bar, then points hxd.Res at them:
	res-ktx2.pak + basis_transcoder.wasm when WebAssembly works, else res.pak (PNGs).
**/
class Preloader extends h2d.Object {
	static inline final W = 600;
	static inline final H = 24;

	final bar:h2d.Graphics;
	final onDone:() -> Void;
	final onError:String->Void;

	public function new(s2d:h2d.Scene, onDone:() -> Void, onError:String->Void) {
		super(s2d);
		this.onDone = onDone;
		this.onError = onError;
		bar = new h2d.Graphics(this);
		setPosition((1920 - W) / 2, (1080 - H) / 2);
		drawBar(0);
		// the app's main loop only starts after loading, so render the bar ourselves
		hxd.System.setLoop(() -> h3d.Engine.getCurrent().render(s2d));
		if (!Textures.ktx2Available())
			return load("res.pak", 0, 1, finish);
		final pngs = () -> load("res.pak", 0, 1, finish);
		load("res-ktx2.pak", 0, 2, pak -> load("basis_transcoder.wasm", 1, 2, wasm -> {
			Textures.initTranscoder(wasm).then(_ -> finish(pak), _ -> pngs());
		}, pngs), pngs);
	}

	function load(url:String, step:Int, steps:Int, then:Bytes->Void, ?fallback:() -> Void) {
		final loader = new hxd.net.BinaryLoader(url);
		loader.onProgress = (cur, max) -> drawBar((step + (max > 0 ? cur / max : 0)) / steps);
		loader.onError = msg -> if (fallback != null) fallback() else onError("Could not load the game assets" + (msg != "" ? " (" + msg + ")" : ""));
		loader.onLoaded = then;
		loader.load();
	}

	function finish(pak:Bytes) {
		final fs = new hxd.fmt.pak.FileSystem();
		try
			fs.addPak(new hxd.fmt.pak.FileSystem.FileInput(pak))
		catch (e:Dynamic) {
			onError("Could not read the game assets");
			return;
		}
		hxd.Res.loader = new hxd.res.Loader(fs);
		js.Browser.document.documentElement.dataset.textures = Textures.mode();
		remove();
		onDone();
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
