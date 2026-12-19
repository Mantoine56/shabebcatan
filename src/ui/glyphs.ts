import {
  Anchor, Axe, Banana, Beer, Bird, Bone, BrickWall, Castle, Cat, Compass, Crown, Dice5, Dog, Feather, Fish, Flame, Gem, Ghost,
  Moon, Mountain, Pickaxe, Pizza, Rabbit, Rat, Rocket, Sailboat, Shield, Skull, Snail, Squirrel, Star, Sun, Swords, TreePine,
  Turtle, Wheat, type LucideIcon,
} from 'lucide-react'
import type { Glyph } from '../data/roster'

export const GLYPH_ICONS: Record<Glyph, LucideIcon> = {
  wheat: Wheat, brick: BrickWall, tree: TreePine, mountain: Mountain, anchor: Anchor, sailboat: Sailboat, castle: Castle, sun: Sun,
  moon: Moon, star: Star, axe: Axe, fish: Fish, compass: Compass, flame: Flame, shield: Shield, dice: Dice5, crown: Crown,
  skull: Skull, swords: Swords, gem: Gem, feather: Feather, bird: Bird, rabbit: Rabbit, cat: Cat, dog: Dog, squirrel: Squirrel,
  turtle: Turtle, snail: Snail, rat: Rat, ghost: Ghost, rocket: Rocket, pickaxe: Pickaxe, beer: Beer, pizza: Pizza,
  banana: Banana, bone: Bone,
}
