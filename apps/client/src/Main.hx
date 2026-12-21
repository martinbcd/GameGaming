import casino.LaunchParams;
import casino.Rgs;
import casino.Spec;
import casino.Wallet;
import game.GameState;
import game.ReelView;
import game.Textures;
import game.Tween;
import game.WinView;

class Main extends hxd.App {
	static inline final STAGGER = 0.18; // seconds between reel stops
	static inline final MIN_SPIN = 0.4;
	static inline final RESULT_PAUSE = 0.7;

	final spec = Spec.data;
	final params = LaunchParams.parse(js.Browser.location.search, js.Browser.location.origin);
	final tiles = new Map<String, h2d.Tile>();
	final reels:Array<ReelView> = [];
	var wallet:Wallet;
	var rgs:Rgs;
	var ui:ui.Ui;
	var wins:WinView;
	var state:GameState = Idle;
	var error:Null<String>;
	var freeSpin:Null<{current:Int, total:Int}>;
	var awardedFreeSpins = 0; // free spins revealed so far, so retriggers are not spoiled before they land
	var grid:Array<Array<String>>;
	var roundWin = 0;
	var animate = true;
	var audioReady = false; // browsers only allow audio after a click or key press

	override function loadAssets(onLoaded:() -> Void) {
		s2d.scaleMode = LetterBox(1920, 1080);
		new game.Preloader(s2d, onLoaded, message -> {
			final ui = js.Browser.document.getElementById("ui");
			ui.innerHTML = '<p class="Error" role="alert"></p>';
			ui.firstElementChild.textContent = message;
		});
	}

	override function init() {
		new h2d.Bitmap(Textures.tile("bg"), s2d);

		final x0 = (1920 - 5 * ReelView.CELL) / 2, y0 = 110;
		final frame = new h2d.Graphics(s2d);
		frame.beginFill(0x000000, 0.35);
		frame.drawRect(x0 - 20, y0 - 20, 5 * ReelView.CELL + 40, 3 * ReelView.CELL + 40);
		frame.endFill();

		// initial reel positions: base strips at stops 0, 5, 10, 15, 20
		grid = [
			for (r in 0...5) {
				final strip = spec.reelStrips.base[r];
				[for (row in 0...3) strip[(r * 5 + row) % strip.length]];
			}
		];
		for (r in 0...5) {
			final reel = new ReelView(s2d, grid[r], tile);
			reel.setPosition(x0 + r * ReelView.CELL, y0);
			reels.push(reel);
		}
		wins = new WinView(s2d, reels, spec.paylines, [for (i in 0...8) Textures.tile('fx/win_$i').center()]);

		wallet = Wallet.browser(spec.allowedBetsPerLine);
		rgs = new Rgs(params.api);
		ui = new ui.Ui(js.Browser.document.getElementById("ui"), params.lobbyUrl);
		ui.onSpin = spin;
		ui.onBet = b -> {
			if (state == Idle)
				wallet.setBet(b);
			renderUi();
		};
		ui.onMute = m -> {
			wallet.setMuted(m);
			renderUi();
		};
		ui.onReset = () -> {
			if (state == Idle)
				wallet.reset();
			renderUi();
		};
		renderUi();
	}

	override function update(dt:Float) {
		if (wins == null)
			return;
		Tween.update(dt);
		for (r in reels)
			r.update(dt);
		wins.update(dt, animate);
	}

	function spin() {
		final betPerLine = wallet.data.betPerLine;
		final totalBet = wallet.totalBet(spec.paylines.length);
		if (state != Idle || !wallet.debit(totalBet))
			return;
		audioReady = true;
		sfx(hxd.Res.sfx.spin);
		animate = !js.Browser.window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		state = Spinning;
		error = null;
		roundWin = 0;
		wins.clear();
		wins.resetTotal();
		renderUi();
		if (animate)
			for (r in 0...5)
				reels[r].start(spec.reelStrips.base[r]);
		rgs.spin(betPerLine).then(round -> {
			state = Presenting;
			renderUi();
			playSpin(round.baseSpin, () -> {
				if (round.freeSpins.length == 0)
					return finishRound(round);
				awardedFreeSpins = Std.int(Math.min(round.baseSpin.freeSpinsAwarded, spec.maxFreeSpinsPerRound));
				sfx(hxd.Res.sfx.freespins);
				wins.clear();
				wins.showBanner(awardedFreeSpins + " FREE SPINS", animate ? 1.5 : 0.5, () -> playFreeSpin(round, 0));
			});
		}, e -> {
			// the round never resolved: give the stake back
			wallet.refund(totalBet);
			final message:Null<String> = Reflect.field(e, "message");
			error = message ?? "Spin failed";
			for (r in 0...5)
				reels[r].setSymbols(grid[r]);
			state = Idle;
			renderUi();
		});
	}

	function playFreeSpin(round:RoundResult, i:Int) {
		if (i == round.freeSpins.length)
			return finishRound(round);
		final s = round.freeSpins[i];
		freeSpin = {current: i + 1, total: awardedFreeSpins};
		renderUi();
		wins.clear();
		if (animate)
			for (r in 0...5)
				reels[r].start(spec.reelStrips.freeSpins[r]);
		playSpin(s, () -> {
			// same cap rule as playRound in the engine
			final added = Std.int(Math.min(s.freeSpinsAwarded, spec.maxFreeSpinsPerRound - awardedFreeSpins));
			if (added > 0 && i + 1 < round.freeSpins.length) {
				awardedFreeSpins += added;
				freeSpin = {current: i + 1, total: awardedFreeSpins};
				renderUi();
				sfx(hxd.Res.sfx.freespins);
				wins.clear();
				wins.showBanner('+$added FREE SPINS', animate ? 1.5 : 0.5, () -> playFreeSpin(round, i + 1));
			} else
				playFreeSpin(round, i + 1);
		});
	}

	/** Lands the reels on the server's grid, shows its wins, then calls done. **/
	function playSpin(s:SpinResult, done:() -> Void) {
		function present() {
			grid = s.grid;
			wins.show(s, animate);
			if (s.spinWin > 0) {
				sfx(hxd.Res.sfx.win);
				roundWin += s.spinWin;
				wins.countTo(roundWin, animate);
			}
			Tween.delay(s.spinWin > 0 ? RESULT_PAUSE : animate ? STAGGER : 0, done);
		}
		if (!animate) {
			for (r in 0...5)
				reels[r].setSymbols(s.grid[r]);
			return present();
		}
		Tween.delay(MIN_SPIN, () -> for (r in 0...5)
			Tween.delay(r * STAGGER, () -> reels[r].stop(s.grid[r], true, () -> {
				sfx(hxd.Res.sfx.stop);
				if (r == 4)
					present();
			})));
	}

	function finishRound(round:RoundResult) {
		if (roundWin != round.totalWin) // capped at the max win
			wins.countTo(round.totalWin, false);
		wallet.settle(round.totalWin);
		freeSpin = null;
		awardedFreeSpins = 0;
		state = Idle;
		renderUi();
	}

	function renderUi()
		ui.render(state, wallet.data, wallet.totalBet(spec.paylines.length), freeSpin, error);

	function sfx(sound:hxd.res.Sound)
		if (audioReady && !wallet.data.muted)
			sound.play();

	function tile(symbol:String) {
		var t = tiles[symbol];
		if (t == null)
			tiles[symbol] = t = Textures.tile('sym/$symbol').center();
		return t;
	}

	static function main()
		new Main();
}
