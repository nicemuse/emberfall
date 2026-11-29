"use strict";
/* EMBERFALL — elements.js: the element roster.
   29 placeable elements & tools in 6 categories. Each definition carries its
   display colour and category; DENS is the density table used for powder /
   liquid displacement (sand sinks in water, oil floats); the SOLID / POWDER /
   LIQUID / GAS sets drive the movement rules in engine.js. */
const E={CLOUD:29,EMPTY:0,WALL:1,WOOD:2,METAL:3,GLASS:4,ICE:5,BRICK:6,SAND:7,DIRT:8,SALT:9,GUNPOWDER:10,SNOW:11,WATER:12,OIL:13,ACID:14,LAVA:15,SALTWATER:16,STEAM:17,SMOKE:18,FIRE:19,FIREWORK:20,BOMB:21,PLANT:22,STONE:23,SPARK:24};
const DEFS=[
{id:0,name:"Empty",cat:"Tools",col:[135,206,235]},
{id:1,name:"Wall",cat:"Solids",col:[150,150,165]},
{id:2,name:"Wood",cat:"Solids",col:[150,95,45]},
{id:3,name:"Metal",cat:"Solids",col:[185,195,210]},
{id:4,name:"Glass",cat:"Solids",col:[170,225,255]},
{id:5,name:"Ice",cat:"Solids",col:[165,220,255]},
{id:6,name:"Brick",cat:"Solids",col:[185,65,50]},
{id:7,name:"Sand",cat:"Powders",col:[238,205,110]},
{id:8,name:"Dirt",cat:"Powders",col:[110,75,45]},
{id:9,name:"Salt",cat:"Powders",col:[245,245,240]},
{id:10,name:"Gunpowder",cat:"Powders",col:[55,55,60]},
{id:11,name:"Snow",cat:"Powders",col:[255,255,255]},
{id:12,name:"Water",cat:"Liquids",col:[35,110,255]},
{id:13,name:"Oil",cat:"Liquids",col:[120,75,20]},
{id:14,name:"Acid",cat:"Liquids",col:[45,230,65]},
{id:15,name:"Lava",cat:"Liquids",col:[255,85,0]},
{id:16,name:"Salt Water",cat:"Liquids",col:[45,175,220]},
{id:17,name:"Steam",cat:"Gases",col:[225,235,245]},
{id:18,name:"Smoke",cat:"Gases",col:[95,95,105]},
{id:19,name:"Fire",cat:"Gases",col:[255,145,0]},
{id:20,name:"Firework",cat:"Special",col:[255,60,180]},
{id:21,name:"Bomb",cat:"Special",col:[30,30,35]},
{id:22,name:"Plant",cat:"Special",col:[35,185,70]},
{id:23,name:"Stone",cat:"Special",col:[125,125,135]},
{id:24,name:"Spark",cat:"Special",col:[255,220,80]},
{id:25,name:"Heat Tool",cat:"Tools",col:[255,60,40],tool:"HEAT"},
{id:26,name:"Cool Tool",cat:"Tools",col:[80,180,255],tool:"COOL"},
{id:27,name:"Wind Tool",cat:"Tools",col:[200,240,255],tool:"WIND"},
{id:28,name:"Eraser",cat:"Tools",col:[20,20,20],tool:"ERASE"},
{id:29,name:"Cloud",cat:"Gases",col:[248,250,252]},
{id:30,name:"Lightning",cat:"Special",col:[255,240,120],tool:"LIGHTNING"},
{id:31,name:"Black Hole",cat:"Special",col:[45,25,75],tool:"BLACKHOLE"},
{id:32,name:"Gale",cat:"Special",col:[170,230,255],tool:"GALE"},
{id:33,name:"Fire Rain",cat:"Special",col:[255,110,40],tool:"FIRERAIN"},
];
const DENS={7:90,8:85,9:80,10:70,11:30,12:50,13:35,14:55,15:95,16:52,23:90};
const DISP={12:6,16:6,14:5,13:4,15:1}; // horizontal dispersion per liquid: water & salt water run fast and smooth, acid a little slower, oil slower still, lava barely spreads — viscosity you can see
const MOVE_PROB={15:[1,4],13:[1,2],14:[3,4]}; // movement probability per liquid as [allowed, cycle] frames (P1-1): lava attempts a move only 1 frame in 4, oil 1 in 2, acid 3 in 4; water & salt water move every frame. Combined with DISP and cohesion in engine.js, each liquid flows with its own character
const SOLID=new Set([1,2,3,4,5,6,21,22,23]);
const POWDER=new Set([7,8,9,10,11]);
const LIQUID=new Set([12,13,14,15,16]);
const GAS=new Set([17,18,19]);
