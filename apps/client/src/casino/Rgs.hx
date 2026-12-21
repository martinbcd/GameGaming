package casino;

/** Mirrors LineWin / SpinResult / RoundResult in packages/slot-engine/src/engine.ts. **/
typedef LineWin = {
	lineIndex:Int,
	symbol:String,
	count:Int,
	payout:Int,
}

typedef SpinResult = {
	mode:String,
	stops:Array<Int>,
	grid:Array<Array<String>>,
	lineWins:Array<LineWin>,
	scatterCount:Int,
	scatterWin:Int,
	freeSpinsAwarded:Int,
	spinWin:Int,
}

typedef RoundResult = {
	specId:String,
	specVersion:String,
	betPerLine:Int,
	totalBet:Int,
	totalWin:Int,
	capped:Bool,
	baseSpin:SpinResult,
	freeSpins:Array<SpinResult>,
}

class Rgs {
	static final validSymbols:Map<String, Bool> = [for (s in Spec.data.symbols) s.id => true];

	final api:String;

	public function new(api:String) {
		this.api = api;
	}

	#if js
	/** Rejects on network errors, non-2xx and malformed bodies. **/
	public function spin(betPerLine:Int):js.lib.Promise<RoundResult> {
		return js.Browser.window.fetch(api + "/spin", {
			method: "POST",
			headers: {"Content-Type": "application/json"},
			body: haxe.Json.stringify({betPerLine: betPerLine}),
		}).then(res -> {
			if (!res.ok)
				throw new js.lib.Error("Spin failed (" + res.status + ")");
			return res.json();
		}).then(json -> parseRound(json, betPerLine));
	}
	#end

	/** Trust boundary: totalWin is added to the wallet and grids drive the reels, so check shape and money fields. **/
	public static function parseRound(json:Dynamic, betPerLine:Int):RoundResult {
		final round:RoundResult = json;
		final spec = Spec.data;
		check(json != null && round.specId == spec.id, "specId");
		check(round.betPerLine == betPerLine, "betPerLine");
		check(isAmount(round.totalBet) && round.totalBet == betPerLine * spec.paylines.length, "totalBet");
		check(isAmount(round.totalWin), "totalWin");
		check(Std.isOfType(round.freeSpins, Array), "freeSpins");
		checkSpin(round.baseSpin);
		for (s in round.freeSpins)
			checkSpin(s);
		return round;
	}

	static function checkSpin(s:SpinResult) {
		check(s != null && isAmount(s.spinWin) && isAmount(s.scatterWin) && isAmount(s.freeSpinsAwarded) && Std.isOfType(s.lineWins, Array), "spin");
		check(Std.isOfType(s.grid, Array) && s.grid.length == 5, "grid");
		for (col in s.grid) {
			check(Std.isOfType(col, Array) && col.length == 3, "grid column");
			for (sym in col)
				check(Std.isOfType(sym, String) && validSymbols.exists(sym), "grid symbol");
		}
		for (w in s.lineWins)
			check(w != null && isAmount(w.payout) && Std.isOfType(w.lineIndex, Int) && w.lineIndex >= 0 && w.lineIndex < Spec.data.paylines.length
				&& Std.isOfType(w.count, Int) && w.count >= 3 && w.count <= 5, "lineWin");
	}

	static inline function isAmount(v:Dynamic)
		return Std.isOfType(v, Int) && (v : Int) >= 0;

	static function check(ok:Bool, what:String)
		if (!ok)
			throw new haxe.Exception("Bad round from server: " + what);
}
