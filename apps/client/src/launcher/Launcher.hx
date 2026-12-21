package launcher;

import js.Browser;
import js.lib.Promise;

/**
	launcher.min.js: window.gaming.include(iframeId, params) reads /games/<gameid>/version.json,
	then points the iframe at /games/<gameid>/<version>/index.html?<params>.
**/
class Launcher {
	// path segments only: no "/", and never "." or ".."
	static final SEGMENT = ~/^[A-Za-z0-9][A-Za-z0-9._-]*$/;

	@:keep @:expose("gaming.include")
	static function include(iframeId:String, params:Null<haxe.DynamicAccess<String>>):Promise<Void> {
		final el = Browser.document.getElementById(iframeId);
		final gameId = params != null ? params.get("gameid") : null;
		if (!Std.isOfType(el, js.html.IFrameElement) || gameId == null || !SEGMENT.match(gameId))
			return Promise.reject(new js.lib.Error("gaming.include: unknown iframe or bad gameid"));
		final frame:js.html.IFrameElement = cast el;
		final base = '/games/$gameId/';
		return Browser.window.fetch(base + "version.json?" + Date.now().getTime()).then(res -> {
			if (!res.ok)
				throw new js.lib.Error("version.json: " + res.status);
			return res.json();
		}).then(function(json):Void {
			final version:String = json?.version;
			if (version == null || !SEGMENT.match(version))
				throw new js.lib.Error("version.json: bad version");
			final query = [for (k => v in params) StringTools.urlEncode(k) + "=" + StringTools.urlEncode(v)].join("&");
			frame.src = base + version + "/index.html?" + query;
		});
	}
}
