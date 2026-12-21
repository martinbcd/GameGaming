package ui;

import casino.Spec;
import casino.Wallet.SaveData;
import game.GameState;
import js.html.ButtonElement;
import js.html.Element;
import js.html.SelectElement;

/** Plain DOM controls inside #ui, on top of the WebGL canvas. **/
class Ui {
	public var onSpin = () -> {};
	public var onBet = (betPerLine:Int) -> {};
	public var onMute = (muted:Bool) -> {};
	public var onReset = () -> {};

	final credits:Element;
	final lastWin:Element;
	final totalBet:Element;
	final bet:SelectElement;
	final spinButton:ButtonElement;
	final muteButton:ButtonElement;
	final resetButton:ButtonElement;
	final error:Element;
	final freeSpins:Element;

	public function new(root:Element, lobbyUrl:Null<String>) {
		final spec = Spec.data;
		final options = [for (b in spec.allowedBetsPerLine) '<option value="$b">$b</option>'].join("");
		final pays = [
			for (s in spec.symbols)
				if (spec.paytable.exists(s.id)) {
					final p = spec.paytable[s.id];
					'<tr><td>${s.label}</td><td>${p["3"]}×</td><td>${p["4"]}×</td><td>${p["5"]}×</td></tr>';
				}
		].join("");
		final scatters = [
			for (k in ["3", "4", "5"])
				'<li>$k Scatters anywhere: ${spec.scatterPayouts[k].totalBetMultiplier}× total bet + ${spec.scatterPayouts[k].freeSpins} free spins</li>'
		].join("");
		// static markup from the embedded spec only; runtime values go in via textContent
		root.innerHTML = '
			<div class="FreeSpins" aria-live="polite" data-freespins></div>
			<p class="Error" role="alert" data-error></p>
			<div class="Bar">
				<span>Credits <strong data-credits></strong></span>
				<span>Win <strong data-lastwin></strong></span>
				<label>Bet per line <select data-bet>$options</select></label>
				<span>Total bet <strong data-total></strong></span>
				<button type="button" class="Spin" data-spin>Spin</button>
				<button type="button" data-mute aria-pressed="false">Mute</button>
				<button type="button" data-reset>Reset credits</button>
				<a data-lobby hidden>Lobby</a>
			</div>
			<details class="Paytable">
				<summary>Paytable</summary>
				<table><thead><tr><th>Symbol</th><th>3</th><th>4</th><th>5</th></tr></thead><tbody>$pays</tbody></table>
				<p>Line pays are × bet per line, left to right on ${spec.paylines.length} lines. Wild substitutes for all but Scatter. Free spin line wins pay ${spec.freeSpinMultiplier}×.</p>
				<ul>$scatters</ul>
				<p>Press Space to spin. Demo credits only, stored in this browser.</p>
			</details>';
		credits = root.querySelector("[data-credits]");
		lastWin = root.querySelector("[data-lastwin]");
		totalBet = root.querySelector("[data-total]");
		bet = cast root.querySelector("[data-bet]");
		spinButton = cast root.querySelector("[data-spin]");
		muteButton = cast root.querySelector("[data-mute]");
		resetButton = cast root.querySelector("[data-reset]");
		error = root.querySelector("[data-error]");
		freeSpins = root.querySelector("[data-freespins]");

		if (lobbyUrl != null) {
			final lobby:js.html.AnchorElement = cast root.querySelector("[data-lobby]");
			lobby.href = lobbyUrl;
			lobby.target = "_top";
			lobby.hidden = false;
		}
		bet.onchange = () -> onBet(Std.parseInt(bet.value));
		spinButton.onclick = () -> onSpin();
		muteButton.onclick = () -> onMute(muteButton.getAttribute("aria-pressed") != "true");
		resetButton.onclick = () -> onReset();
		js.Browser.window.addEventListener("keydown", (e:js.html.KeyboardEvent) -> {
			final tag = (cast e.target : Element)?.tagName;
			if (e.code != "Space" || tag == "BUTTON" || tag == "SELECT" || tag == "INPUT" || tag == "SUMMARY")
				return;
			e.preventDefault();
			if (!e.repeat)
				onSpin();
		});
	}

	public function render(state:GameState, save:SaveData, total:Int, freeSpin:Null<{current:Int, total:Int}>, err:Null<String>) {
		final idle = state == Idle;
		credits.textContent = fmt(save.credits);
		lastWin.textContent = fmt(save.lastWin);
		totalBet.textContent = fmt(total);
		bet.value = Std.string(save.betPerLine);
		bet.disabled = !idle;
		spinButton.disabled = !idle || save.credits < total;
		spinButton.textContent = idle ? "Spin" : "Spinning…";
		resetButton.disabled = !idle;
		muteButton.setAttribute("aria-pressed", save.muted ? "true" : "false");
		error.textContent = err ?? "";
		freeSpins.textContent = freeSpin == null ? "" : 'Free spin ${freeSpin.current} / ${freeSpin.total} — ${Spec.data.freeSpinMultiplier}×';
	}

	public static function fmt(n:Int):String
		return js.Syntax.code("{0}.toLocaleString('en-US')", n);
}
