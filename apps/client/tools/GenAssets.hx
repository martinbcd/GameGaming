import haxe.io.Bytes;

/**
	Draws the placeholder art and sounds into res/ (run: haxe gen-assets.hxml).
	Original, deliberately simple shapes; replace with real art later.
**/
class GenAssets {
	static inline final SIZE = 200;
	static inline final RATE = 22050;

	// 5x7 bitmap glyphs, one string per row
	static final GLYPHS:Map<String, Array<String>> = [
		"1" => ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
		"0" => [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
		"J" => ["..###", "...#.", "...#.", "...#.", "#..#.", "#..#.", ".##.."],
		"Q" => [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
		"K" => ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
		"7" => ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
		"W" => ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
		"S" => [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
	];

	static function main() {
		sys.FileSystem.createDirectory("res/sym");
		sys.FileSystem.createDirectory("res/sfx");
		sys.FileSystem.createDirectory("res/fx");
		final dark = 0xFF1B1F3B;
		symbol("10", 0xFF2B6CB0, (x, y) -> text("10", x, y, 0xFFFFFFFF));
		symbol("J", 0xFF2F855A, (x, y) -> text("J", x, y, 0xFFFFFFFF));
		symbol("Q", 0xFF6B46C1, (x, y) -> text("Q", x, y, 0xFFFFFFFF));
		symbol("K", 0xFFC05621, (x, y) -> text("K", x, y, 0xFFFFFFFF));
		symbol("GEM", dark, (x, y) -> {
			final d = Math.abs(x - 100) / 70 + Math.abs(y - 105) / 80;
			d > 1 ? 0 : (y < 105 - (1 - d) * 30 ? 0xFFB2F5EA : 0xFF38B2AC);
		});
		symbol("BELL", dark, (x, y) -> {
			final dome = Math.pow((x - 100) / 55, 2) + Math.pow((y - 95) / 60, 2) < 1 && y < 95;
			final body = y >= 95 && y < 140 && Math.abs(x - 100) < 55 + (y - 95) * 0.5;
			final clapper = Math.pow(x - 100, 2) + Math.pow(y - 152, 2) < 15 * 15;
			dome || body ? 0xFFECC94B : clapper ? 0xFFB7791F : 0;
		});
		symbol("SEVEN", 0xFFF7FAFC, (x, y) -> text("7", x, y, 0xFFE53E3E));
		symbol("WILD", 0xFFB83280, (x, y) -> star(x, y, 5, 80, 35) ? (text("W", x, y, 0xFFB83280, 9) != 0 ? 0xFFB83280 : 0xFFF6E05E) : 0);
		symbol("SCATTER", 0xFFDD6B20, (x, y) -> star(x, y, 12, 85, 60) ? (text("S", x, y, 0xFFFFFFFF, 9) != 0 ? 0xFFFFFFFF : 0xFF9C4221) : 0);
		background();
		for (f in 0...8)
			sparkleFrame(f);

		tone("spin", 0.25, t -> sweep(t, 300, 900, 0.25) * 0.3);
		tone("stop", 0.09, t -> Math.sin(t * 2 * Math.PI * 110) * Math.exp(-t * 40) * 0.6);
		tone("win", 0.5, t -> notes(t, [523.25, 659.25, 783.99, 1046.5], 0.12) * 0.3);
		tone("freespins", 1.0, t -> notes(t, [392, 523.25, 659.25, 783.99, 1046.5, 1318.5], 0.16) * 0.3);
	}

	// ---- images ----

	static function symbol(id:String, bg:Int, fg:(Float, Float) -> Int) {
		final img = Bytes.alloc(SIZE * SIZE * 4);
		for (y in 0...SIZE)
			for (x in 0...SIZE) {
				// 2x2 supersampling for soft edges
				var a = 0., r = 0., g = 0., b = 0.;
				for (s in 0...4) {
					final sx = x + 0.25 + (s % 2) * 0.5, sy = y + 0.25 + (s >> 1) * 0.5;
					var c = roundRect(sx, sy, 8, 8, SIZE - 16, SIZE - 16, 28) ? bg : 0;
					final f = fg(sx, sy);
					if (f != 0) c = f;
					if (c != 0) {
						a += 1; r += (c >> 16) & 0xFF; g += (c >> 8) & 0xFF; b += c & 0xFF;
					}
				}
				put(img, SIZE, x, y, a == 0 ? 0 : (Std.int(a / 4 * 255) << 24) | (Std.int(r / a) << 16) | (Std.int(g / a) << 8) | Std.int(b / a));
			}
		png('res/sym/$id.png', SIZE, SIZE, img);
	}

	/** 8 frames of a gold ring with 8 sparkles turning by 1/8 of their spacing per frame, so it loops. **/
	static function sparkleFrame(frame:Int) {
		final size = 240, c = size / 2;
		final img = Bytes.alloc(size * size * 4);
		for (y in 0...size)
			for (x in 0...size) {
				var a = 0.;
				for (s in 0...4) {
					final sx = x + 0.25 + (s % 2) * 0.5 - c, sy = y + 0.25 + (s >> 1) * 0.5 - c;
					final d = Math.sqrt(sx * sx + sy * sy);
					var v = Math.max(0, 1 - Math.abs(d - 104) / 5) * 0.6; // ring
					for (k in 0...8) {
						final ang = (k + frame / 8) * Math.PI / 4;
						final px = Math.cos(ang) * 104, py = Math.sin(ang) * 104;
						final twinkle = 0.6 + 0.4 * Math.sin((frame + k) * Math.PI / 4);
						if (star(sx + 100 - px, sy + 100 - py, 4, 16 * twinkle, 4))
							v = 1;
					}
					a += v;
				}
				put(img, size, x, y, a == 0 ? 0 : (Std.int(a / 4 * 255) << 24) | 0xFFF3B0);
			}
		png('res/fx/win_$frame.png', size, size, img);
	}

	static function background() {
		final w = 1920, h = 1080;
		final img = Bytes.alloc(w * h * 4);
		for (y in 0...h) {
			final k = y / h;
			final c = 0xFF000000 | (Std.int(30 + 10 * k) << 16) | (Std.int(16 + 20 * k) << 8) | Std.int(60 + 40 * k);
			for (x in 0...w) put(img, w, x, y, c);
		}
		png("res/bg.png", w, h, img);
	}

	static function text(s:String, x:Float, y:Float, color:Int, scale = 16):Int {
		final cw = 6 * scale, x0 = 100 - (s.length * cw - scale) / 2, y0 = 100 - 3.5 * scale;
		final i = Math.floor((x - x0) / cw), col = Math.floor((x - x0 - i * cw) / scale), row = Math.floor((y - y0) / scale);
		if (i < 0 || i >= s.length || col > 4 || row < 0 || row > 6) return 0;
		return GLYPHS[s.charAt(i)][row].charAt(col) == "#" ? color : 0;
	}

	static function star(x:Float, y:Float, points:Int, outer:Float, inner:Float) {
		final dx = x - 100, dy = y - 100;
		final a = (Math.atan2(dy, dx) + Math.PI / 2) / (2 * Math.PI) * points;
		final k = Math.abs(a - Math.floor(a) - 0.5) * 2; // 1 at a tip, 0 between tips
		return Math.sqrt(dx * dx + dy * dy) < inner + (outer - inner) * k;
	}

	static function roundRect(x:Float, y:Float, rx:Float, ry:Float, w:Float, h:Float, r:Float) {
		final cx = Math.max(rx + r, Math.min(x, rx + w - r)), cy = Math.max(ry + r, Math.min(y, ry + h - r));
		return Math.pow(x - cx, 2) + Math.pow(y - cy, 2) <= r * r;
	}

	static inline function put(img:Bytes, w:Int, x:Int, y:Int, argb:Int) {
		final p = (y * w + x) * 4;
		img.set(p, argb >>> 24);
		img.set(p + 1, (argb >> 16) & 0xFF);
		img.set(p + 2, (argb >> 8) & 0xFF);
		img.set(p + 3, argb & 0xFF);
	}

	static function png(path:String, w:Int, h:Int, argb:Bytes) {
		final out = sys.io.File.write(path);
		new format.png.Writer(out).write(format.png.Tools.build32ARGB(w, h, argb));
		out.close();
	}

	// ---- sounds ----

	static function sweep(t:Float, f0:Float, f1:Float, len:Float)
		return Math.sin(2 * Math.PI * (f0 * t + (f1 - f0) * t * t / (2 * len))) * (1 - t / len);

	static function notes(t:Float, freqs:Array<Float>, step:Float) {
		final i = Std.int(Math.min(freqs.length - 1, t / step));
		final local = t - i * step;
		return (Math.sin(2 * Math.PI * freqs[i] * t) > 0 ? 1 : -1) * Math.exp(-local * 8) * 0.5;
	}

	static function tone(name:String, seconds:Float, wave:Float->Float) {
		final n = Std.int(seconds * RATE);
		final data = Bytes.alloc(n * 2);
		for (i in 0...n) {
			final fade = Math.min(1, (n - i) / 200); // no click at the end
			data.setUInt16(i * 2, Std.int(Math.max(-1, Math.min(1, wave(i / RATE) * fade)) * 32767) & 0xFFFF);
		}
		final out = sys.io.File.write('res/sfx/$name.wav');
		new format.wav.Writer(out).write({
			header: {format: WF_PCM, channels: 1, samplingRate: RATE, byteRate: RATE * 2, blockAlign: 2, bitsPerSample: 16},
			data: data,
			cuePoints: []
		});
		out.close();
	}
}
