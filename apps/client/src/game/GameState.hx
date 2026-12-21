package game;

/** Shared by the game and the DOM UI; anything but Idle blocks a new spin. **/
enum GameState {
	Idle;
	Spinning; // stake taken, waiting for the server and reels
	Presenting; // showing wins and free spins
}
