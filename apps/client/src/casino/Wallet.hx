package casino;

typedef SaveData = {
	credits:Int,
	betPerLine:Int,
	lastWin:Int,
	muted:Bool,
}

typedef Store = {
	function getItem(key:String):Null<String>;
	function setItem(key:String, value:String):Void;
}

/** Demo credits, same rules as apps/web/src/lib/save.ts but its own key. **/
class Wallet {
	public static inline final KEY = "gaming.client.save.v1";

	public var data(default, null):SaveData;

	final store:Null<Store>;
	final allowedBets:Array<Int>;

	public function new(store:Null<Store>, allowedBets:Array<Int>) {
		this.store = store;
		this.allowedBets = allowedBets;
		data = try parse(store?.getItem(KEY), allowedBets) catch (e:Dynamic) defaults();
	}

	#if js
	public static function browser(allowedBets:Array<Int>)
		return new Wallet(js.Browser.getLocalStorage(), allowedBets); // null when storage throws
	#end

	public static function defaults():SaveData
		return {credits: 10000, betPerLine: 5, lastWin: 0, muted: false};

	public static function parse(raw:Null<String>, allowedBets:Array<Int>):SaveData {
		try {
			final d:Dynamic = haxe.Json.parse(raw);
			if (d != null && isAmount(d.credits) && isAmount(d.lastWin) && Std.isOfType(d.betPerLine, Int) && allowedBets.contains(d.betPerLine))
				return {credits: d.credits, betPerLine: d.betPerLine, lastWin: d.lastWin, muted: d.muted == true};
		} catch (e:Dynamic) {} // corrupt or missing JSON falls through to the default
		return defaults();
	}

	public function totalBet(lines:Int)
		return data.betPerLine * lines;

	public function canAfford(totalBet:Int)
		return data.credits >= totalBet;

	/** Takes the stake before the request. **/
	public function debit(totalBet:Int):Bool {
		if (!canAfford(totalBet))
			return false;
		data.credits -= totalBet;
		data.lastWin = 0;
		persist();
		return true;
	}

	public function settle(totalWin:Int) {
		data.credits += totalWin;
		data.lastWin = totalWin;
		persist();
	}

	/** Gives the stake back when the round never resolved. **/
	public function refund(totalBet:Int) {
		data.credits += totalBet;
		persist();
	}

	public function setBet(betPerLine:Int):Bool {
		if (!allowedBets.contains(betPerLine))
			return false;
		data.betPerLine = betPerLine;
		persist();
		return true;
	}

	public function setMuted(muted:Bool) {
		data.muted = muted;
		persist();
	}

	public function reset() {
		final d = defaults();
		d.betPerLine = data.betPerLine;
		d.muted = data.muted;
		data = d;
		persist();
	}

	function persist()
		try
			store?.setItem(KEY, haxe.Json.stringify(data))
		catch (e:Dynamic) {} // data stays in memory

	static function isAmount(v:Dynamic)
		return Std.isOfType(v, Int) && (v : Int) >= 0;
}
