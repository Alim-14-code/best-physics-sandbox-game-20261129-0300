// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps with a fixed seed, so the
// frame is what a short game really looks like and the same seed always gives the
// same frame. start: a tower mid-build under the title. play: a vehicle driving
// over a bridge as its weak middle link gives way. end: a fired catapult, the ball
// mid-flight over the rubble, with the collapse-test result on screen.
import { PHYSICS } from './config.js';
import { SCREEN_PLAY, SCREEN_RESULT, SCREEN_TITLE } from './render.js';

const START_SECONDS = 2.5;
const PLAY_SECONDS = 5.2;
const END_SECONDS = 0.8;

/** Step the world forward a fixed number of seconds with the drive held on. */
function runFor(world, seconds, drive) {
  const steps = Math.round(seconds / PHYSICS.step);
  for (let i = 0; i < steps; i += 1) {
    world.state.drive = drive;
    world.step(PHYSICS.step);
  }
  world.state.drive = 0;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    world.preset('bridge');
    world.presetVehicleOnBridge();
    runFor(world, PLAY_SECONDS, 1);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    world.preset('catapult');
    world.fireCatapult();
    runFor(world, END_SECONDS, 0);
    world.state.result = world.computeResult();
    return { screen: SCREEN_RESULT };
  }
  world.preset('tower');
  runFor(world, START_SECONDS, 0);
  return { screen: SCREEN_TITLE };
}
