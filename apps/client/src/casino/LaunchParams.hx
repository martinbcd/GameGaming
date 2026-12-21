package casino;

using StringTools;

/** Query string the launcher passes to the game: gameid, api, mode, lobbyurl. **/
class LaunchParams {
	public final gameId:String;
	public final api:String;
	public final mode:String;
	public final lobbyUrl:Null<String>;

	function new(gameId, api, mode, lobbyUrl) {
		this.gameId = gameId;
		this.api = api;
		this.mode = mode;
		this.lobbyUrl = lobbyUrl;
	}

	/** search is location.search ("?a=b&c=d"), origin is location.origin. **/
	public static function parse(search:String, origin:String):LaunchParams {
		final q = new Map<String, String>();
		for (pair in (search.startsWith("?") ? search.substr(1) : search).split("&")) {
			final i = pair.indexOf("=");
			if (i > 0)
				q[pair.substr(0, i)] = (pair.substr(i + 1).replace("+", " ")).urlDecode();
		}
		return new LaunchParams(q["gameid"] ?? "classic-5x3", safeApi(q["api"], origin), q["mode"] ?? "demo", safeLobby(q["lobbyurl"]));
	}

	/** Trust boundary: the game only ever talks to its own origin, so a crafted link can't send spins elsewhere. **/
	public static function safeApi(api:Null<String>, origin:String):String {
		if (api == null || api.indexOf("\\") >= 0)
			return "/api";
		if (api.startsWith(origin + "/"))
			api = api.substr(origin.length);
		// "//host" is another origin; backslash variants were rejected above
		final relative = api.startsWith("/") && !api.startsWith("//");
		return relative ? (api.endsWith("/") ? api.substr(0, api.length - 1) : api) : "/api";
	}

	/** Only plain http(s) links, never javascript: and friends. **/
	public static function safeLobby(url:Null<String>):Null<String>
		return url != null && (url.startsWith("https://") || url.startsWith("http://")) ? url : null;
}
