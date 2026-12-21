package game;

/** One reel: a masked column of 4 tiles (1 hidden above, 3 visible) that scrolls down. **/
class ReelView extends h2d.Object {
	public static inline final CELL = 220;

	static inline final SPEED = 3200.; // px per second

	final inner:h2d.Object;
	final tiles:Array<h2d.Bitmap> = [];
	final tileFor:String->h2d.Tile;
	var strip:Array<String> = [];
	var stripPos = 0;
	var offset = 0.;
	var spinning = false;
	var landing:Null<Array<String>>;
	var onLanded:Null<() -> Void>;
	var bounce = true;
	var bounceId = 0; // a new spin cancels the previous landing bounce

	public function new(parent:h2d.Object, column:Array<String>, tileFor:String->h2d.Tile) {
		super(parent);
		this.tileFor = tileFor;
		inner = new h2d.Object(new h2d.Mask(CELL, CELL * 3, this));
		for (i in 0...4)
			tiles.push(new h2d.Bitmap(null, inner));
		setSymbols(column);
	}

	/** The bitmap at a visible row (0..2), centred in its cell. **/
	public function cell(row:Int)
		return tiles[row + 1];

	public function setSymbols(column:Array<String>) {
		bounceId++;
		inner.y = 0;
		for (r in 0...3)
			tiles[r + 1].tile = tileFor(column[r]);
		spinning = false;
		offset = 0;
		layout();
	}

	public function start(strip:Array<String>) {
		bounceId++;
		inner.y = 0;
		this.strip = strip;
		stripPos = Std.random(strip.length);
		landing = null;
		spinning = true;
	}

	/** Lands exactly on column (top to bottom), then calls done. **/
	public function stop(column:Array<String>, bounce:Bool, done:() -> Void) {
		// tiles enter from the top, so the bottom row has to enter first
		landing = [column[2], column[1], column[0], filler()];
		this.bounce = bounce;
		onLanded = done;
	}

	public function update(dt:Float) {
		if (!spinning)
			return;
		offset += SPEED * Math.min(dt, 0.1);
		while (offset >= CELL) {
			offset -= CELL;
			final t = tiles.pop();
			tiles.unshift(t);
			t.tile = tileFor(landing != null ? landing.shift() : filler());
			if (landing != null && landing.length == 0) {
				land();
				return;
			}
		}
		layout();
	}

	function land() {
		spinning = false;
		offset = 0;
		layout();
		if (bounce) {
			final id = ++bounceId;
			Tween.to(0.25, k -> if (id == bounceId) inner.y = 36 * (1 - k), Tween.easeOutBack);
		}
		final done = onLanded;
		onLanded = null;
		if (done != null)
			done();
	}

	function filler() {
		stripPos = (stripPos + 1) % strip.length;
		return strip[stripPos];
	}

	function layout()
		for (i in 0...4) {
			tiles[i].x = CELL / 2;
			tiles[i].y = (i - 1) * CELL + offset + CELL / 2;
		}
}
