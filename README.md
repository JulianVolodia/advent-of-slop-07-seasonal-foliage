# Seasonal foliage

Day 7 of [Advent of AI Slop](https://advent-of-slop.quesma.com): an Emogotchi zen garden. Trees, ferns, slime mould and
mushrooms are born, grow, age and die as the seasons turn. Plant, water, watch.

## How to play

- **Plant:** click empty ground. The species under the buttons at the bottom is the one that grows there (keys **1** to
  **4** pick one too).
- **Water:** click a plant. Water runs out over time, and a thirsty plant wilts (the face shows how it is doing).
- **Seasons** last 40 seconds each: spring grows fast, summer dries the ground, autumn sheds leaves from trees and
  ferns, and winter stops growing, with snow.
- **Death** comes from thirst or from old age. A dead plant turns into **compost**, a dark patch of rich soil that rots
  away over 30 seconds. Plants growing near it grow faster and drink less while it lasts. A dead plant may also drop a
  new seed nearby. Seeds also blow in from time to time, so the garden keeps going if you leave it.
- **Watering can** (key **W**): click or drag over the plants to water every plant in reach.
- **Mulch** (key **M**): click or drag on the ground to lay lignin chips. Mulch keeps the soil warm for a minute, so plants
  near it grow a little in winter and drink less.
- **Compost** (keys **C** and **S**): click a compost patch with the collect tool to put it in your bag (up to 9), and
  use the spread tool to lay a bag of compost on the ground.
- **Speed:** the ×2, ×4 and ×8 buttons in the corner (or **T** to cycle) make time run faster.
- **Hover** a plant to read its age, water and mood.
- **Same garden twice:** add `?seed=1` (any number) to the address. Without it, each visit gets a new garden.

## Sources

None. The plants, the seasons and the snow are drawn with the canvas and CSS. The faces, leaves and graves are
Unicode emoji shown by the browser.

## How it was made

Built with Claude Code, using Claude Haiku 5.5 (`claude-haiku-5-5`). Tokens used: not measured.

The rules of growth, water and death are hand-written, with no library. The garden is generated from a seed, and the
rules run in Node as well as in the page, so they could be checked over many simulated minutes.

## Commands

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build
pnpm test     # the rules of the garden, in Node
```
