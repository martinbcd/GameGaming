package casino;

import haxe.DynamicAccess;

/** The parts of packages/slot-engine/specs/classic-5x3.v1.json the client reads. **/
typedef SpecData = {
	id:String,
	version:String,
	allowedBetsPerLine:Array<Int>,
	freeSpinMultiplier:Int,
	maxFreeSpinsPerRound:Int,
	paylines:Array<Array<Int>>,
	symbols:Array<{id:String, label:String}>,
	paytable:DynamicAccess<DynamicAccess<Int>>,
	scatterPayouts:DynamicAccess<{totalBetMultiplier:Int, freeSpins:Int}>,
	reelStrips:{base:Array<Array<String>>, freeSpins:Array<Array<String>>},
}

class Spec {
	/** Embedded at compile time (--resource ...@spec), so client and server read the same file. **/
	public static final data:SpecData = haxe.Json.parse(haxe.Resource.getString("spec"));
}
