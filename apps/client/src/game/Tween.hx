package game;

/** Minimal tween/timer list, advanced from App.update(dt). fn gets eased progress 0..1. **/
class Tween {
	static var active:Array<Tween> = [];

	var time = 0.;
	final duration:Float;
	final fn:Float->Void;
	final ease:Float->Float;
	final done:Null<() -> Void>;

	function new(duration, fn, ease, done) {
		this.duration = duration;
		this.fn = fn;
		this.ease = ease;
		this.done = done;
	}

	public static function to(duration:Float, fn:Float->Void, ?ease:Float->Float, ?done:() -> Void) {
		active.push(new Tween(duration, fn, ease ?? linear, done));
	}

	public static function delay(duration:Float, done:() -> Void)
		to(duration, _ -> {}, null, done);

	public static function update(dt:Float) {
		if (active.length == 0)
			return;
		for (t in active.copy()) {
			t.time += dt;
			final k = t.duration <= 0 ? 1 : Math.min(1, t.time / t.duration);
			t.fn(t.ease(k));
			if (k >= 1) {
				active.remove(t);
				if (t.done != null)
					t.done();
			}
		}
	}

	public static function linear(k:Float)
		return k;

	public static function easeOutQuad(k:Float)
		return 1 - (1 - k) * (1 - k);

	public static function easeOutBack(k:Float) {
		final c = 1.70158;
		return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2);
	}
}
