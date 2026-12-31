# Character movement

Open the gear icon beside the clock and select **Skins**, or press C outside ghost mode. Choose Campus, Turtleneck, Court, Lab coat, At home or Prison. The game applies your choice immediately and remembers it in this browser. The Controls tab is also available with the slash key.

The wardrobe loads an outfit on first use. It replaces the meshes attached to the existing joints, keeping the current jump, riding pose and hand targets intact. The lab coat has additional weighted panels that follow the thighs.

Press Space or tap the jump arrow on foot. Press again while airborne for a second jump with a front flip. The touch button turns gold while that jump is available. Holding Space does not repeat the jump. Landing rearms the first jump. Walking off a ledge, riding, and mounting do not grant an air jump.

Press Q for the scooter or B for the bike. Each replaces the other parked vehicle once the game finds a clear space. Press E to get on, use W to move and A/D to steer, and press E again to get off. Leave room on the side you mounted from when stepping off the scooter.

The controller sets vertical speed to 6 m/s on either press. With 20 m/s² gravity, each impulse gives up to 0.9 m of rise. A second press near the first apex gives the most height.

## Playback

The character uses metres and 60 samples per second. Walk covers 1.48 m per cycle and Run covers about 3.03 m. The controller advances both with a shared phase based on distance travelled. A short stance constraint keeps the loaded foot in place and releases as the heel rises or the player turns.

Jump contains a standing takeoff and landing. The runtime removes its baked height arc and uses physics for vertical translation. RunningJump and DoubleJump contain the in-place airborne poses only. RunningJump drives the right knee forward. DoubleJump rotates the hips forward once, with a tight tuck around the apex and an opening phase before landing. The camera stays upright. The player can interrupt either first jump. PoseContinuity carries a bounded amount of the outgoing joint velocity through that transition.

The bike transfer is procedural. Each leg has two 0.39 m segments. The foot and hand targets follow the actual pedals and grips, including when mounting from the other side.

The scooter mount takes 1.16 seconds after the approach. The rider takes the grips, steps onto the deck with the nearer foot, pushes off and places the other foot behind it. The kickstand folds and the hand targets move with the steering column. The dismount reverses this sequence.

Run `node tools/check-character.mjs` from the project root to exercise the controller and models at 24, 30, 60 and 120 Hz on level ground.

## Motion sources

The second press follows the [Jedi Flip in Jedi: Fallen Order](https://www.gamewatcher.com/star-wars-jedi-fallen-order-double-jump). The scooter uses a shared mount and dismount control as in [Like a Dragon: Infinite Wealth](https://manual.sega.jp/ryu-eight/en/). The approach adapts the target alignment described in [Epic’s motion warping documentation](https://dev.epicgames.com/documentation/unreal-engine/motion-warping-in-unreal-engine). Both movements were authored for this character.

Walk, Run and the standing jump use retargeted motion from [Carnegie Mellon Graphics Lab](https://mocap.cs.cmu.edu/), takes 16_21, 09_04 and 16_02 respectively. The [BVH conversion by Bruce Hahne](https://github.com/una-dinosauria/cmu-mocap) supplied the source joint trajectories.

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

The transition design draws on [The Coalition’s Gears of War 4 talk](https://www.gdcvault.com/play/1025331/Inertialization-High-Performance-Animation-Transitions). The phase and stride controls follow ideas described by [Laurent Delayen on Paragon](https://www.gameanim.com/2016/11/29/game-anim-interview-laurent-delayen/). These implementations use the campus character’s own rig and clips.
