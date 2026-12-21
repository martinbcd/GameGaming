package game;

import h3d.mat.Texture;
import hxd.PixelFormat;

/**
	Images by name without extension ("sym/GEM"): KTX2 transcoded by basis_transcoder.wasm
	to BC7, BC3 or RGBA when the KTX2 pak is loaded, else the PNG via hxd.Res.
**/
class Textures {
	static final RGBA32 = {basis: 13, pixel: PixelFormat.RGBA};
	static var basis:Dynamic; // BASIS module, null when using PNGs
	static var gpu = RGBA32;
	static final cache = new Map<String, Texture>();

	/** basis_transcoder.js defines BASIS; both it and WebAssembly are needed for KTX2. **/
	public static function ktx2Available():Bool
		return js.Syntax.code("typeof WebAssembly === 'object' && typeof BASIS === 'function'");

	public static function initTranscoder(wasm:haxe.io.Bytes):js.lib.Promise<Void> {
		final ready:js.lib.Promise<Dynamic> = js.Syntax.code("BASIS({wasmBinary: {0}})", wasm.getData());
		return ready.then(function(m:Dynamic):Void {
			m.initializeBasis();
			basis = m;
			final d = h3d.Engine.getCurrent().driver;
			gpu = d.isSupportedFormat(S3TC(7)) ? {basis: 6, pixel: S3TC(7)} : d.isSupportedFormat(S3TC(3)) ? {basis: 3, pixel: S3TC(3)} : RGBA32;
		});
	}

	/** "png", "ktx2:bc7", "ktx2:bc3" or "ktx2:rgba", for QA. **/
	public static function mode():String
		return basis == null ? "png" : "ktx2:" + switch (gpu.basis) {
			case 6: "bc7";
			case 3: "bc3";
			default: "rgba";
		}

	public static function tile(name:String):h2d.Tile {
		if (basis == null)
			return hxd.Res.load(name + ".png").toTile();
		var t = cache[name];
		if (t == null)
			cache[name] = t = transcode(name + ".ktx2");
		return h2d.Tile.fromTexture(t);
	}

	static function transcode(path:String):Texture {
		final file:Dynamic = js.Syntax.code("new {0}.KTX2File(new Uint8Array({1}))", basis, hxd.Res.load(path).entry.getBytes().getData());
		try {
			if (!file.isValid() || !file.startTranscoding())
				throw 'Bad KTX2 file $path';
			final w:Int = file.getWidth(), h:Int = file.getHeight();
			final fmt = w % 4 == 0 && h % 4 == 0 ? gpu : RGBA32; // block formats need whole 4x4 blocks
			final dst = new js.lib.Uint8Array(file.getImageTranscodedSizeInBytes(0, 0, 0, fmt.basis));
			if (file.transcodeImage(dst, 0, 0, 0, fmt.basis, 0, -1, -1) == 0)
				throw 'Could not transcode $path';
			final tex = new Texture(w, h, null, fmt.pixel);
			tex.uploadPixels(new hxd.Pixels(w, h, haxe.io.Bytes.ofData(dst.buffer), fmt.pixel));
			free(file);
			return tex;
		} catch (e:haxe.Exception) {
			free(file);
			throw e;
		}
	}

	static function free(file:Dynamic) {
		file.close();
		file.delete(); // embind objects live in the wasm heap
	}
}
