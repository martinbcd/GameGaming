package game;

import casino.Rgs.SpinResult;

/** Payline polylines, pulsing winning symbols, the round win counter and the free spins banner. **/
class WinView extends h2d.Object {
	static final COLORS = [0xF6E05E, 0x4FD1C5, 0xF687B3, 0x90CDF4, 0xFBD38D, 0x9AE6B4];

	final lines:h2d.Graphics;
	final winText:h2d.Text;
	final banner:h2d.Text;
	final reels:Array<ReelView>;
	final paylines:Array<Array<Int>>;
	final sparkle:Array<h2d.Tile>;
	var pulsing:Array<h2d.Bitmap> = [];
	var anims:Array<h2d.Anim> = [];
	var time = 0.;
	var shown = 0;
	var countId = 0; // only the latest count-up may write the text

	public function new(parent:h2d.Object, reels:Array<ReelView>, paylines:Array<Array<Int>>, sparkle:Array<h2d.Tile>) {
		super(parent);
		this.reels = reels;
		this.paylines = paylines;
		this.sparkle = sparkle;
		lines = new h2d.Graphics(this);
		winText = text(960, 25, 6);
		banner = text(960, 400, 10);
		banner.visible = false;
	}

	function text(x:Float, y:Float, scale:Float) {
		final t = new h2d.Text(hxd.res.DefaultFont.get(), this);
		t.textAlign = Center;
		t.setPosition(x, y);
		t.setScale(scale);
		t.dropShadow = {dx: 1, dy: 1, color: 0, alpha: 0.8};
		return t;
	}

	public function clear() {
		lines.clear();
		for (b in pulsing)
			b.setScale(1);
		pulsing = [];
		for (a in anims)
			a.remove();
		anims = [];
	}

	public function resetTotal() {
		shown = 0;
		countId++;
		winText.text = "";
	}

	public function show(spin:SpinResult, animate:Bool) {
		clear();
		for (i => w in spin.lineWins) {
			final rows = paylines[w.lineIndex];
			lines.lineStyle(8, COLORS[i % COLORS.length], 0.9);
			for (r in 0...5) {
				final p = center(r, rows[r]);
				r == 0 ? lines.moveTo(p.x, p.y) : lines.lineTo(p.x, p.y);
			}
			for (r in 0...w.count)
				pulse(r, rows[r], animate);
		}
		if (spin.scatterWin > 0)
			for (r in 0...5)
				for (row in 0...3)
					if (spin.grid[r][row] == "SCATTER")
						pulse(r, row, animate);
	}

	/** Counts the round win up to total (integers only). **/
	public function countTo(total:Int, animate:Bool) {
		final from = shown, id = ++countId;
		shown = total;
		Tween.to(animate ? 0.8 : 0, k -> if (id == countId) winText.text = total > 0 ? "WIN " + ui.Ui.fmt(Math.round(from + (total - from) * k)) : "",
			Tween.easeOutQuad);
	}

	public function showBanner(text:String, seconds:Float, done:() -> Void) {
		banner.text = text;
		banner.visible = true;
		Tween.delay(seconds, () -> {
			banner.visible = false;
			done();
		});
	}

	public function update(dt:Float, animate:Bool) {
		time += dt;
		final s = animate ? 1 + 0.08 * Math.sin(time * 10) : 1;
		for (b in pulsing)
			b.setScale(s);
	}

	function pulse(reel:Int, row:Int, animate:Bool) {
		final b = reels[reel].cell(row);
		if (pulsing.contains(b))
			return;
		pulsing.push(b);
		if (animate) {
			// frame animation (stand-in for Spine, which needs a paid editor licence)
			final a = new h2d.Anim(sparkle, 15, this);
			final p = center(reel, row);
			a.setPosition(p.x, p.y);
			anims.push(a);
		}
	}

	function center(reel:Int, row:Int)
		return {x: reels[reel].x + ReelView.CELL / 2, y: reels[reel].y + row * ReelView.CELL + ReelView.CELL / 2};
}
