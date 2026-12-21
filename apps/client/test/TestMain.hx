import casino.LaunchParams;
import casino.Rgs;
import casino.Wallet;

/** Runs with --interp (haxe test.hxml). Exits 1 on the first failed run. **/
class TestMain {
	static var checks = 0;
	static var failures = 0;

	static function main() {
		contract();
		launchParams();
		wallet();
		Sys.println('$checks checks, $failures failed');
		if (failures > 0)
			Sys.exit(1);
	}

	/** round.fixture.json is playRound(CLASSIC_5X3_SPEC, createSeededRng(217), 5) from the real engine. **/
	static function contract() {
		final json = haxe.Json.parse(haxe.Resource.getString("fixture"));
		final round = Rgs.parseRound(json, 5);
		check(round.specId == "classic-5x3" && round.specVersion == "1.0.0", "spec id/version");
		check(round.totalBet == 100, "totalBet = 5 x 20 lines");
		check(!round.capped, "not capped");
		check(round.baseSpin.mode == "base" && round.baseSpin.grid.length == 5 && round.baseSpin.stops.length == 5, "base spin shape");
		check(round.baseSpin.lineWins.length >= 2, "fixture has line wins");
		check(round.baseSpin.freeSpinsAwarded > 0 && round.freeSpins.length > 0, "fixture has free spins");
		for (s in round.freeSpins)
			check(s.mode == "freeSpins", "free spin mode");
		var sum = 0;
		for (s in [round.baseSpin].concat(round.freeSpins)) {
			var lines = 0;
			for (w in s.lineWins)
				lines += w.payout;
			check(s.spinWin == lines + s.scatterWin, "spinWin = line wins + scatter");
			sum += s.spinWin;
		}
		check(sum == round.totalWin, "totalWin = sum of spinWins");
		final w = round.baseSpin.lineWins[0];
		check(w.lineIndex >= 0 && w.count >= 3 && w.payout > 0 && w.symbol.length > 0, "lineWin fields");

		throws(() -> Rgs.parseRound(json, 10), "betPerLine mismatch");
		throws(() -> Rgs.parseRound(null, 5), "null body");
		throws(() -> Rgs.parseRound({error: "Invalid betPerLine"}, 5), "error body");
		final bad = haxe.Json.parse(haxe.Resource.getString("fixture"));
		bad.totalWin = -1;
		throws(() -> Rgs.parseRound(bad, 5), "negative totalWin");
		final unknown = haxe.Json.parse(haxe.Resource.getString("fixture"));
		unknown.baseSpin.grid[0][0] = "../evil";
		throws(() -> Rgs.parseRound(unknown, 5), "unknown symbol");
		final floatLine = haxe.Json.parse(haxe.Resource.getString("fixture"));
		floatLine.baseSpin.lineWins[0].lineIndex = 1.5;
		throws(() -> Rgs.parseRound(floatLine, 5), "float lineIndex");
		final nullWin = haxe.Json.parse(haxe.Resource.getString("fixture"));
		nullWin.baseSpin.lineWins[0] = null;
		throws(() -> Rgs.parseRound(nullWin, 5), "null lineWin");
		final badFs = haxe.Json.parse(haxe.Resource.getString("fixture"));
		badFs.baseSpin.freeSpinsAwarded = -1;
		throws(() -> Rgs.parseRound(badFs, 5), "negative freeSpinsAwarded");
	}

	static function launchParams() {
		final o = "https://game.example";
		final p = LaunchParams.parse("?gameid=classic-5x3&mode=demo&api=%2Fapi&lobbyurl=https%3A%2F%2Flobby.example%2F", o);
		check(p.gameId == "classic-5x3" && p.mode == "demo" && p.api == "/api", "parse basic params");
		check(p.lobbyUrl == "https://lobby.example/", "lobby url");
		check(LaunchParams.parse("", o).api == "/api", "api default");
		check(LaunchParams.safeApi("/rgs/v1/", o) == "/rgs/v1", "relative api, trailing slash dropped");
		check(LaunchParams.safeApi("https://game.example/api", o) == "/api", "same-origin absolute api");
		for (evil in ["https://evil.example/api", "//evil.example/api", "/\\evil.example", "\\\\evil", "https://game.example.evil.com/api", "javascript:alert(1)", "api"])
			check(LaunchParams.safeApi(evil, o) == "/api", "rejects api " + evil);
		check(LaunchParams.safeLobby("javascript:alert(1)") == null, "rejects javascript: lobby");
	}

	static function wallet() {
		final bets = [1, 2, 5, 10, 25];
		final mem = new Map<String, String>();
		final store = {getItem: (k:String) -> mem[k], setItem: (k:String, v:String) -> mem[k] = v};

		final w = new Wallet(store, bets);
		check(w.data.credits == 10000 && w.data.betPerLine == 5 && w.data.lastWin == 0 && !w.data.muted, "defaults");
		check(w.debit(100) && w.data.credits == 9900, "debit takes the stake");
		w.settle(250);
		check(w.data.credits == 10150 && w.data.lastWin == 250, "settle adds the win");
		check(w.debit(100), "second debit");
		w.refund(100);
		check(w.data.credits == 10150 && w.data.lastWin == 0, "refund returns the stake");
		check(!w.setBet(3) && w.data.betPerLine == 5, "rejects bets outside allowedBetsPerLine");
		check(w.setBet(25), "accepts allowed bet");
		w.setMuted(true);
		final reloaded = new Wallet(store, bets);
		check(reloaded.data.credits == 10150 && reloaded.data.betPerLine == 25 && reloaded.data.muted, "persists under its own key");
		check(mem.exists(Wallet.KEY) && Wallet.KEY == "gaming.client.save.v1", "key");
		check(!reloaded.debit(1000000) && reloaded.data.credits == 10150, "cannot bet more than the credits");
		reloaded.reset();
		check(reloaded.data.credits == 10000 && reloaded.data.betPerLine == 25 && reloaded.data.muted, "reset keeps bet and mute");

		for (raw in [null, "not json", "null", '{"credits":-5,"betPerLine":5,"lastWin":0}', '{"credits":1.5,"betPerLine":5,"lastWin":0}',
			'{"credits":10,"betPerLine":3,"lastWin":0}', '{"credits":"10","betPerLine":5,"lastWin":0}'])
			check(Wallet.parse(raw, bets).credits == 10000, "falls back to defaults for " + raw);

		final broken = {getItem: (k:String) -> (throw "denied" : Null<String>), setItem: (k:String, v:String) -> throw "quota"};
		final m = new Wallet(broken, bets);
		check(m.data.credits == 10000, "throwing storage loads defaults");
		check(m.debit(100) && m.data.credits == 9900, "throwing storage keeps working in memory");
		check(new Wallet(null, bets).debit(100), "no storage at all");
	}

	static function check(ok:Bool, what:String) {
		checks++;
		if (!ok) {
			failures++;
			Sys.println("FAIL: " + what);
		}
	}

	static function throws(fn:() -> Void, what:String) {
		var threw = false;
		try
			fn()
		catch (e:Dynamic)
			threw = true;
		check(threw, "throws on " + what);
	}
}
