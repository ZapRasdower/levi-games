/* Solar System: Gravity Slinger — worlds, things to launch, missions. Plain data, no DOM. */
(function (root) {
  'use strict';

  // Units: Earth orbits at 58 and goes round once every ~16 seconds at 1x speed.
  // a = orbit radius, r = body radius, gm = gravity strength.
  // look = [bake recipe, ...palette] read by gfx.js. real = figures for the stats panel.
  const SOLAR = {
    id: 'solar', name: 'SOLAR SYSTEM', short: 'Solar System', blurb: 'Home. Nine worlds and one very big Sun.',
    edge: 430, view: 760, pad: 'earth', centerName: 'the Sun', sky: [0.10, 0.12, 0.24], gal: [0.62, 0.30],
    belt: { a: 108, w: 7, n: 700 }, kuiper: { a: 372, w: 22, n: 500 },
    bodies: [
      { id: 'sun', name: 'Sun', kind: 'star', a: 0, r: 10, gm: 30000, col: '#ffd45e', star: ['#fff3c4', '#ffb02e', '#ff5a00'], real: { km: 1391000, au: 0 } },
      { id: 'mercury', name: 'Mercury', kind: 'planet', a: 26, r: 1.2, gm: 200, ph: 2.1, col: '#b9a48c', spin: 0.05, look: ['rock', '#6f6358', '#a8988a', '#d8ccbc', 1.0], real: { km: 4879, au: 0.39, days: 88 } },
      { id: 'venus', name: 'Venus', kind: 'planet', a: 40, r: 1.9, gm: 400, ph: 5.0, col: '#f0cf86', spin: -0.06, look: ['venus'], atm: ['#ffdf9a', 1.0], real: { km: 12104, au: 0.72, days: 225 } },
      { id: 'earth', name: 'Earth', kind: 'planet', a: 58, r: 2, gm: 460, ph: 0.4, tilt: 0.41, col: '#5aa9ff', spin: 0.35, look: ['earth'], atm: ['#5fb0ff', 1.25], clouds: true, real: { km: 12742, au: 1, days: 365 } },
      { id: 'moon', name: 'The Moon', kind: 'moon', parent: 'earth', a: 5.6, r: 0.56, gm: 14, ph: 1, col: '#cfd0d4', look: ['rock', '#62636a', '#9b9ca2', '#dcdde0', 1.0], real: { km: 3474, days: 27 } },
      { id: 'mars', name: 'Mars', kind: 'planet', a: 79, r: 1.5, gm: 230, ph: 1.5, tilt: 0.44, col: '#e2734a', spin: 0.33, look: ['mars'], atm: ['#ff9a6a', 0.6], real: { km: 6779, au: 1.52, days: 687 } },
      { id: 'phobos', name: 'Phobos', kind: 'moon', parent: 'mars', a: 2.9, r: 0.2, gm: 0, ph: 0, lumpy: 1, col: '#a58d7c', look: ['rock', '#4d4038', '#857264', '#ab9787', 1.0], real: { km: 22, days: 0.3 } },
      { id: 'deimos', name: 'Deimos', kind: 'moon', parent: 'mars', a: 4.2, r: 0.16, gm: 0, ph: 2.5, lumpy: 1, col: '#b8a18f', look: ['rock', '#5d5048', '#958274', '#bba797', 0.7], real: { km: 12, days: 1.3 } },
      { id: 'jupiter', name: 'Jupiter', kind: 'planet', a: 145, r: 7, gm: 3000, ph: 3.5, tilt: 0.05, col: '#e6b889', spin: 0.6, look: ['gas', '#8d5a3a', '#e9d3b0', '#c58a5c', '#f6ecd9', 1, 9], atm: ['#ffcf9a', 0.5], real: { km: 139820, au: 5.2, days: 4333 } },
      { id: 'io', name: 'Io', kind: 'moon', parent: 'jupiter', a: 10.5, r: 0.6, gm: 14, ph: 0.3, col: '#f1df7a', look: ['io'], real: { km: 3643, days: 1.8 } },
      { id: 'europa', name: 'Europa', kind: 'moon', parent: 'jupiter', a: 13.4, r: 0.52, gm: 10, ph: 2, col: '#e4ddd0', look: ['europa'], real: { km: 3122, days: 3.6 } },
      { id: 'ganymede', name: 'Ganymede', kind: 'moon', parent: 'jupiter', a: 17, r: 0.85, gm: 26, ph: 4, col: '#b9ab97', look: ['rock', '#5e5348', '#9b8e7e', '#e2dccf', 0.8], real: { km: 5268, days: 7.2 } },
      { id: 'callisto', name: 'Callisto', kind: 'moon', parent: 'jupiter', a: 21.5, r: 0.75, gm: 20, ph: 5.4, col: '#8b7d6d', look: ['rock', '#3b342d', '#6c6156', '#cfc6b8', 1.2], real: { km: 4821, days: 16.7 } },
      { id: 'saturn', name: 'Saturn', kind: 'planet', a: 200, r: 5.8, gm: 1900, ph: 0.9, tilt: 0.466, col: '#f0dcab', spin: 0.55, look: ['gas', '#b99a63', '#f0dfb4', '#d9bf88', '#fbf2d8', 0, 7], atm: ['#ffe9b8', 0.45], rings: [1.28, 2.3, '#d8c49a', 1], real: { km: 116460, au: 9.58, days: 10759 } },
      { id: 'enceladus', name: 'Enceladus', kind: 'moon', parent: 'saturn', a: 15, r: 0.4, gm: 5, ph: 3, col: '#f4f8fc', look: ['europa', 1], real: { km: 504, days: 1.4 } },
      { id: 'titan', name: 'Titan', kind: 'moon', parent: 'saturn', a: 20, r: 0.95, gm: 30, ph: 0.6, col: '#f0a94a', look: ['haze', '#c9802a', '#f2b45c'], atm: ['#ffb45a', 1.1], real: { km: 5150, days: 16 } },
      { id: 'uranus', name: 'Uranus', kind: 'planet', a: 252, r: 3.8, gm: 700, ph: 4.4, tilt: 1.71, col: '#a6ecf2', spin: 0.45, look: ['ice', '#7fd0da', '#c9f6f8', 0], atm: ['#aef4ff', 0.7], rings: [1.6, 1.95, '#9ccbd4', 0], real: { km: 50724, au: 19.2, days: 30687 } },
      { id: 'titania', name: 'Titania', kind: 'moon', parent: 'uranus', a: 9.5, r: 0.45, gm: 5, ph: 1, col: '#c4b8b0', look: ['rock', '#6a605a', '#a2968e', '#d6cdc6', 0.8], real: { km: 1578, days: 8.7 } },
      { id: 'neptune', name: 'Neptune', kind: 'planet', a: 300, r: 3.7, gm: 800, ph: 2.7, tilt: 0.49, col: '#4d7dff', spin: 0.45, look: ['ice', '#2347b8', '#5b93ff', 1], atm: ['#6aa0ff', 0.9], real: { km: 49244, au: 30, days: 60190 } },
      { id: 'triton', name: 'Triton', kind: 'moon', parent: 'neptune', a: 8.6, r: 0.6, gm: 10, ph: 3, back: true, col: '#e8d8d4', look: ['europa', 2], real: { km: 2707, days: 5.9 } },
      { id: 'pluto', name: 'Pluto', kind: 'planet', a: 345, r: 1.1, gm: 70, ph: 1.9, tilt: 2.1, col: '#e3c9a8', spin: 0.1, look: ['pluto'], real: { km: 2376, au: 39.5, days: 90560 } },
      { id: 'charon', name: 'Charon', kind: 'moon', parent: 'pluto', a: 3, r: 0.5, gm: 8, ph: 0, col: '#b0a8a4', look: ['rock', '#5f5753', '#968d88', '#bdb5b0', 0.7], real: { km: 1212, days: 6.4 } },
      { id: 'halley', name: "Halley's Comet", kind: 'comet', a: 150, e: 0.87, w: 2.4, r: 0.5, gm: 0, ph: 0.5, tail: true, lumpy: 1, col: '#bfe9ff', look: ['rock', '#3c3a40', '#6d6c74', '#b8c4cc', 0.8], real: { km: 11, days: 27500 } },
    ],
  };

  const TWIN = {
    id: 'twin', name: 'TWIN SUNS', short: 'Twin Suns', blurb: 'Two suns whirling round each other. Throw something between them, if you dare.',
    edge: 330, view: 560, pad: 'splash', centerName: 'both suns', sky: [0.22, 0.09, 0.16], gal: [-0.45, 0.42],
    belt: { a: 132, w: 5, n: 450 },
    bodies: [
      { id: 'amber', name: 'Amber', kind: 'star', a: 12, r: 7, gm: 17143, ph: 0, omega: 1.169, col: '#ffb23e', star: ['#fff0c0', '#ff9a26', '#ff3d00'], real: {} },
      { id: 'azure', name: 'Azure', kind: 'star', a: 16, r: 5, gm: 12857, ph: Math.PI, omega: 1.169, col: '#8fc4ff', star: ['#ffffff', '#7ab8ff', '#2a5cff'], real: {} },
      { id: 'cinder', name: 'Cinder', kind: 'planet', a: 56, r: 1.8, gm: 350, ph: 1, col: '#ff6a2a', spin: 0.2, look: ['lava'], atm: ['#ff6a2a', 0.8], real: {} },
      { id: 'splash', name: 'Splash', kind: 'planet', a: 84, r: 2.3, gm: 500, ph: 4.2, tilt: 0.2, col: '#2fd3d8', spin: 0.3, look: ['ocean'], atm: ['#5ff0ff', 1.2], clouds: true, real: {} },
      { id: 'pebble', name: 'Pebble', kind: 'moon', parent: 'splash', a: 6, r: 0.6, gm: 14, ph: 0, col: '#d9b4ff', look: ['rock', '#5a4270', '#9a7bb8', '#e2ccff', 1], real: {} },
      { id: 'dune', name: 'Dune Ball', kind: 'planet', a: 110, r: 1.9, gm: 330, ph: 2.6, tilt: 0.3, col: '#e8b765', spin: 0.25, look: ['desert'], atm: ['#ffd08a', 0.8], real: {} },
      { id: 'grape', name: 'Big Grape', kind: 'planet', a: 175, r: 7.5, gm: 3000, ph: 0.3, tilt: 0.35, col: '#b48cff', spin: 0.6, look: ['gas', '#4a2a86', '#c9a6ff', '#8a5bd6', '#f0dcff', 1, 8], atm: ['#c79aff', 0.7], rings: [1.35, 2.0, '#ff9ad0', 1], real: {} },
      { id: 'pip', name: 'Pip', kind: 'moon', parent: 'grape', a: 18, r: 0.9, gm: 24, ph: 1, col: '#9affc0', look: ['haze', '#3fbf7a', '#b8ffd2'], atm: ['#8affc0', 1], real: {} },
      { id: 'squeak', name: 'Squeak', kind: 'moon', parent: 'grape', a: 23, r: 0.6, gm: 12, ph: 4, col: '#ffd0e0', look: ['europa', 2], real: {} },
      { id: 'frost', name: 'Frostbite', kind: 'planet', a: 245, r: 2.6, gm: 450, ph: 5.2, tilt: 0.7, col: '#d8f4ff', spin: 0.3, look: ['europa', 1], atm: ['#c8f0ff', 0.8], real: {} },
    ],
  };

  const HEART = {
    id: 'heart', name: 'GALAXY HEART', short: 'Galaxy Heart', blurb: 'The giant black hole in the middle of the Milky Way. Whole stars orbit it.',
    edge: 360, view: 620, pad: 'outpost', centerName: 'the black hole', sky: [0.26, 0.15, 0.10], gal: [0, 0],
    belt: { a: 60, w: 9, n: 650 },
    bodies: [
      { id: 'maw', name: 'The Maw', kind: 'hole', a: 0, r: 8, gm: 60000, col: '#ffb870', real: {} },
      { id: 'ruby', name: 'Ruby', kind: 'star', sat: true, a: 92, r: 5, gm: 2600, ph: 1.1, col: '#ff7a5a', star: ['#ffd8b0', '#ff5a36', '#c01800'], real: {} },
      { id: 'outpost', name: 'The Outpost', kind: 'planet', a: 130, r: 1.8, gm: 340, ph: 5.6, tilt: 0.3, col: '#7af0b0', spin: 0.3, look: ['ocean', 1], atm: ['#8affc8', 1.1], clouds: true, real: {} },
      { id: 'sapphire', name: 'Sapphire', kind: 'star', sat: true, a: 178, r: 4, gm: 3200, ph: 3.3, col: '#8ec2ff', star: ['#ffffff', '#6fb0ff', '#1d4dff'], real: {} },
      { id: 'crumb', name: 'Crumb', kind: 'moon', parent: 'sapphire', a: 13, r: 0.8, gm: 16, ph: 1, col: '#ff8a4a', look: ['lava'], atm: ['#ff7a3a', 0.8], real: {} },
      { id: 'giant', name: 'Old Red', kind: 'star', sat: true, a: 250, r: 9, gm: 4200, ph: 0.4, col: '#ff9a50', star: ['#ffe0a0', '#ff7a2a', '#a01c00'], real: {} },
      { id: 'zippy', name: 'Zippy', kind: 'star', sat: true, a: 150, e: 0.8, w: 0.8, r: 2.2, gm: 500, ph: 2, col: '#fff2b0', star: ['#ffffff', '#ffe89a', '#ffb030'], real: {} },
    ],
  };

  // Things to launch. All of them are free from the start.
  const PAYLOADS = [
    { id: 'comet', name: 'Comet', r: 0.5, boom: 6, tail: '#8fe0ff', col: '#9fe6ff', say: 'Ice ball with a glowing tail' },
    { id: 'shower', name: 'Comet Shower', r: 0.4, boom: 4, swarm: 9, tail: '#b8a0ff', col: '#c9b6ff', say: 'Nine comets in one throw' },
    { id: 'probe', name: 'Space Probe', r: 0.5, boom: 3, col: '#ffd76a', say: 'The classic' },
    { id: 'duck', name: 'Rubber Duck', r: 0.5, boom: 2, col: '#ffe14a', say: 'Quack' },
    { id: 'pizza', name: 'Pizza', r: 0.5, boom: 2, col: '#ff9a4a', say: 'Extra-large, extra-cold' },
    { id: 'ball', name: 'Bouncy Ball', r: 0.5, boom: 1, bounce: 6, col: '#ff6fae', say: 'Bounces off planets, six times' },
    { id: 'cow', name: 'Cow', r: 0.6, boom: 3, col: '#f4f0ea', say: 'Over the Moon, finally' },
    { id: 'levi', name: 'Rocket Levi', r: 0.6, boom: 4, boost: 3.2, col: '#ff7a3c', tail: '#ffb04a', say: 'Has an engine! Hold BOOST to fire it' },
    { id: 'swarm', name: 'Satellite Swarm', r: 0.35, boom: 1, swarm: 10, col: '#8affd6', say: 'Ten at once, in a fan' },
    { id: 'car', name: 'Sports Car', r: 0.6, boom: 5, col: '#ff4a4a', say: 'Zero to escape speed' },
    { id: 'firework', name: 'Firework', r: 0.5, boom: 8, pop: 16, tail: '#ff8af0', col: '#ff8af0', say: 'Hit POP to burst it into sparks' },
    { id: 'disco', name: 'Disco Ball', r: 0.8, boom: 3, disco: true, col: '#d8e6ff', say: 'Party in orbit' },
    { id: 'rock', name: 'Dino-Killer', r: 1.1, boom: 45, tail: '#ff7a2a', col: '#c08a62', say: 'A monster asteroid. Cracks planets' },
    { id: 'rogue', name: 'Rogue Planet', r: 3, boom: 999, gm: 2200, heavy: true, col: '#b0ff7a', say: 'Has its own gravity. Smashes worlds' },
    { id: 'neutron', name: 'Neutron Star', r: 1.3, boom: 999, gm: 9000, heavy: true, eat: true, col: '#a8d8ff', say: 'Tiny, spinning, brutally heavy' },
    { id: 'minisun', name: 'Second Sun', r: 6, boom: 999, gm: 16000, heavy: true, eat: true, col: '#ffcf5a', say: 'What this place needs is another sun' },
    { id: 'hole', name: 'Black Hole', r: 2.2, boom: 999, gm: 22000, heavy: true, eat: true, grow: true, col: '#ff9a5a', say: 'Eats everything and grows' },
    // not in the tray:
    { id: 'spark', name: 'Spark', hidden: true, r: 0.2, boom: 1, life: 7, tail: '#ffd0ff', col: '#ffb0ff' },
    { id: 'debris', name: 'Debris', hidden: true, r: 0.4, boom: 0.5, life: 45, col: '#c9a386' },
    { id: 'meteor', name: 'Meteor', hidden: true, r: 0.9, boom: 0, tail: '#ff5a2a', col: '#ff7a4a' },
    { id: 'zapper', name: 'Interceptor', hidden: true, r: 0.4, boom: 0, life: 14, tail: '#7af0ff', col: '#7af0ff' },
  ];

  // Missions. Everything rewinds to the same start each try, so aim can be refined.
  // max = strongest throw (units/s relative to the launch planet); scan = seconds of path preview.
  // t0 = where the clock starts. Every one was checked by brute force to be winnable.
  const MISSIONS = [
    { id: 'mars', sys: 'solar', name: 'PIZZA TO MARS', pay: 'pizza', type: 'hit', target: 'mars', max: 30, scan: 7, t0: 1.5, brief: 'Deliver a hot pizza to Mars.', tip: 'Drag and watch the dotted line. The faint circle shows where a planet WILL be.' },
    { id: 'moonshot', sys: 'solar', name: 'COW OVER THE MOON', pay: 'cow', type: 'hit', target: 'moon', max: 26, scan: 1.2, t0: 0.5, brief: 'Hit the Moon with a cow.', tip: 'The Moon whips round fast. Aim ahead of it.' },
    { id: 'venus', sys: 'solar', name: 'HOT DROP', pay: 'probe', type: 'hit', target: 'venus', max: 30, scan: 4, t0: 3, brief: 'Drop a probe onto Venus.', tip: 'Throw backwards, against the way Earth is moving, and you fall inward.' },
    { id: 'orbit', sys: 'solar', name: 'LAP OF HONOUR', pay: 'duck', type: 'lap', target: 'sun', laps: 1, max: 30, scan: 5, t0: 0, brief: 'Get the duck all the way round the Sun once.', tip: 'Fly free of Earth, but not so hard that the duck leaves for good.' },
    { id: 'jupiter', sys: 'solar', name: 'GIANT LEAP', pay: 'car', type: 'hit', target: 'jupiter', max: 34, scan: 5, t0: 7, brief: 'Park a sports car in Jupiter. Permanently.', tip: 'Jupiter pulls hard. Get close and it does the rest.' },
    { id: 'stars1', sys: 'solar', name: 'STAR SWEEPER', gates: [[-68, -26, 8], [-111, 18, 8], [-128, 60, 8]], pay: 'comet', type: 'gates', max: 32, scan: 4, t0: 4, brief: 'Fly one comet through all 3 gold rings.', tip: 'One smooth curve goes through all three.' },
    { id: 'sundive', sys: 'solar', name: 'SUN DIVER', pay: 'comet', type: 'sundive', near: 22, max: 32, scan: 4, t0: 0, brief: 'Dive right past the Sun and climb back out beyond Earth.', tip: 'Aim beside the Sun, not at it. Falling in is easy; missing is the trick.' },
    { id: 'saturn', sys: 'solar', name: 'RING RUNNER', pay: 'probe', zone: 7, type: 'hit', target: 'saturn', max: 34, scan: 5, t0: 1.5, brief: 'Hit Saturn.', tip: 'Long way out. Throw with Earth\u2019s motion to get its speed for free.' },
    { id: 'mercury', sys: 'solar', name: 'HOT SHOT', pay: 'duck', type: 'hit', target: 'mercury', max: 34, scan: 3.5, t0: 5, brief: 'Hit tiny, speedy Mercury.', tip: 'It laps the Sun every five seconds. Small changes in power change the timing.' },
    { id: 'jorbit', sys: 'solar', name: 'NEW MOON', pay: 'disco', type: 'lap', pad: 'callisto', target: 'jupiter', laps: 1, min: 6, max: 26, scan: 2.5, t0: 1.5, brief: 'From Callisto, put the disco ball all the way round Jupiter.', tip: 'Sideways is good. Mind the other moons on the way round.' },
    { id: 'uranus', sys: 'solar', name: 'SIDEWAYS WORLD', pay: 'cow', zone: 8, type: 'hit', target: 'uranus', max: 36, scan: 6, t0: 7, brief: 'Hit Uranus with a cow. No giggling in Mission Control.', tip: 'It barely moves while you fly. Nearly full power.' },
    { id: 'boomerang', sys: 'solar', name: 'BOOMERANG', pay: 'ball', type: 'return', past: 79, max: 34, scan: 6, t0: 9, brief: 'Fly out past the orbit of Mars, then come home and hit Earth.', tip: 'Earth keeps moving. Come back to where it will be, not where it was.' },
    { id: 'neptune', sys: 'solar', name: 'THE BLUE EDGE', pay: 'pizza', zone: 9, type: 'hit', target: 'neptune', max: 36, scan: 5, t0: 3, brief: 'Neptune also ordered a pizza.', tip: 'Tiny nudges matter over a trip this long.' },
    { id: 'bank', sys: 'solar', name: 'BANK SHOT', pay: 'probe', zone: 9, type: 'hit', target: 'saturn', via: 'jupiter', max: 34, scan: 9, t0: 92, brief: 'Swing past Jupiter first, then hit Saturn.', tip: 'Let Jupiter bend the path. This is how the Voyagers did it.' },
    { id: 'pluto', sys: 'solar', name: 'THE LONG SHOT', pay: 'probe', zone: 10, type: 'hit', target: 'pluto', max: 38, scan: 7, t0: 1, brief: 'Hit Pluto. It is tiny and very far away.', tip: 'Refine the last try: same angle, a hair more or less power.' },
    { id: 'escape', sys: 'solar', name: 'INTERSTELLAR', pay: 'car', type: 'escape', max: 25, scan: 5, t0: 0, brief: 'Leave the solar system for good, on a small tank.', tip: 'Throw the same way Earth is going, or steal speed from a planet.' },

    { id: 'tw_dune', sys: 'twin', name: 'BEACH BALL', pay: 'ball', zone: 5, type: 'hit', target: 'dune', max: 32, scan: 6, t0: 9, brief: 'Bounce a ball off Dune Ball.', tip: 'Two suns pull like one from this far out.' },
    { id: 'tw_thread', sys: 'twin', name: 'THREAD THE NEEDLE', gates: [[0, 0, 5]], pay: 'comet', type: 'gates', max: 36, scan: 4, t0: 0, brief: 'Fly a comet between the two suns.', tip: 'The ring sits right in the middle. Wait for the preview to line up.' },
    { id: 'tw_grape', sys: 'twin', name: 'GRAPE ESCAPE', pay: 'duck', type: 'lap', pad: 'pip', target: 'grape', laps: 2, min: 6, max: 26, scan: 2.5, t0: 1.5, brief: 'From Pip, get the duck round Big Grape twice.', tip: 'Go under or over Pip, but do not come back to it.' },
    { id: 'tw_frost', sys: 'twin', name: 'COLD CALL', pay: 'cow', zone: 7, type: 'hit', target: 'frost', max: 36, scan: 5, t0: 2, brief: 'Deliver a cow to Frostbite, at the edge of everything.', tip: 'Big Grape is in the way, or helping. Depends on you.' },

    { id: 'ht_ruby', sys: 'heart', name: 'STAR STRIKE', pay: 'car', type: 'hit', target: 'ruby', max: 34, scan: 5, t0: 4, brief: 'Drive a sports car into a star.', tip: 'Ruby is closer in, so throw against your motion and fall.' },
    { id: 'ht_whip', sys: 'heart', name: 'EVENT HORIZON', pay: 'comet', type: 'sundive', near: 30, max: 40, scan: 4, t0: 0, brief: 'Skim the black hole and get back out past the Outpost.', tip: 'Closest wins nothing. Alive wins.' },
    { id: 'ht_rings', sys: 'heart', name: 'GOLD RUSH', gates: [[44, -22, 11], [-70, 21, 12], [-91, 92, 13]], pay: 'disco', type: 'gates', max: 40, scan: 4, t0: 0, brief: 'Three rings, one disco ball, one black hole.', tip: 'Fall inward and let the curve do the collecting.' },
    { id: 'ht_out', sys: 'heart', name: 'ESCAPE THE HEART', pay: 'levi', type: 'escape', max: 25, scan: 6, t0: 0, brief: 'Get away from the biggest thing in the galaxy.', tip: 'Go the way the Outpost is already going.' },
  ];

  // Tricks pay stardust. The first time pays three times over.
  const TRICKS = {
    hit: ['BULLSEYE', 8, 'Hit any planet'], moonhit: ['MOON SHOT', 20, 'Hit a moon'], orbit: ['IN ORBIT', 25, 'One full lap of a planet'], sunlap: ['ROUND THE SUN', 15, 'One full lap of a star'],
    orbit5: ['PERMANENT MOON', 40, 'Five laps of one planet'], sling: ['SLINGSHOT', 25, 'Steal speed from a planet'], mega: ['MEGA SLING', 60, 'Leave a planet half as fast again'], skim: ['CLOSE SHAVE', 15, 'Skim a planet without touching'],
    sunskim: ['SUNBURN', 25, 'Skim a star and live'], escape: ['GONE FOREVER', 12, 'Escape the system'], sun: ['TOASTY', 5, 'Feed a star'], combo: ['PINBALL', 40, 'Swing past 3 worlds in one throw'],
    bounce: ['BOING', 6, 'Bounce off a world'], bouncehome: ['TRIPLE BOING', 40, 'Bounce three times in one throw'], boom: ['PLANET BUSTER', 50, 'Blow up a planet'], eat: ['HUNGRY', 30, 'Feed a planet to something heavy'],
    crowd: ['TRAFFIC JAM', 50, 'Ten things in orbit at once'], fast: ['LUDICROUS SPEED', 40, 'Go faster than 150 km/s'],
  };

  // Rough real coastlines (lon, lat); gfx.js roughens them with noise.
  const LAND = [
    [-168,66,-156,71,-130,70,-110,68,-95,69,-82,72,-82,66,-94,59,-88,56,-80,52,-78,62,-70,61,-64,59,-56,52,-65,48,-61,46,-70,43,-75,38,-81,31,-80,25,-83,30,-90,29,-97,27,-97,20,-90,21,-87,21,-88,16,-83,11,-79,9,-83,8,-92,14,-105,20,-110,24,-114,31,-117,33,-124,41,-124,48,-133,56,-145,60,-158,57,-165,61],
    [-120,73,-100,73,-80,74,-72,68,-64,66,-75,75,-70,82,-90,81,-110,77],
    [-45,60,-53,67,-58,75,-70,78,-35,83,-20,78,-22,70,-38,65], [-24,65,-14,65,-19,63],
    [-78,8,-72,12,-60,9,-50,1,-35,-6,-39,-17,-48,-26,-57,-36,-65,-42,-68,-54,-74,-50,-72,-35,-70,-18,-80,-5], [-84,22,-75,20,-82,23],
    [-16,15,-17,21,-10,30,-6,35,10,37,20,31,32,31,37,20,43,11,51,12,40,-4,40,-15,34,-25,27,-34,18,-34,12,-17,13,-5,9,4,-5,5,-12,8],
    [-9,37,-9,43,-2,44,-4,48,4,52,8,57,6,60,14,67,26,71,42,67,60,69,73,72,100,77,112,74,140,73,170,70,180,68,180,64,163,59,157,51,155,58,142,59,136,54,140,48,130,42,128,35,125,39,121,39,121,31,117,23,108,21,109,12,105,9,100,13,103,2,98,9,97,16,91,22,86,20,80,14,78,8,73,17,72,21,66,25,57,26,50,30,56,25,59,22,52,16,43,13,35,28,36,36,27,37,23,37,19,42,13,45,18,40,16,38,10,44,3,43,0,39,-5,36],
    [-5,50,1,52,-3,58,-6,57], [131,32,141,36,145,44,140,41,135,35], [44,-25,50,-16,49,-13,44,-18],
    [95,5,105,-3,105,-6,99,0], [109,1,117,6,118,-2,112,-4], [131,-1,141,-3,150,-10,139,-8], [106,-6,114,-8,107,-8], [120,17,125,8,122,13],
    [114,-22,122,-17,130,-12,136,-12,140,-17,142,-11,146,-19,153,-26,150,-37,140,-38,131,-32,115,-35], [173,-35,178,-38,168,-46,172,-41],
    [-180,-79,-150,-77,-100,-73,-60,-64,-60,-75,-20,-72,40,-68,100,-66,150,-68,170,-73,180,-79,180,-90,-180,-90],
  ];

  root.DATA = { SYSTEMS: [SOLAR, TWIN, HEART], PAYLOADS, MISSIONS, TRICKS, LAND };
})(typeof window !== 'undefined' ? window : globalThis);
