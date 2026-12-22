import assert from "node:assert/strict";
import { test } from "node:test";
import { Carousel, type CarouselResult } from "../../extensions/image-carousel/carousel.ts";
import { carouselAnswer } from "../../extensions/image-carousel/result.ts";
import { mergeView } from "../../extensions/image-carousel/view.ts";
import { plainTheme as theme } from "./helpers.ts";

const LIMIT = 5 * 60 * 1000;
const PATHS = ["/x/a.png", "/x/b.png"];

function open(): { view: Carousel; results: CarouselResult[] } {
  const results: CarouselResult[] = [];
  const view = new Carousel(PATHS, theme, () => 40, () => {}, (r) => results.push(r), { autoCloseMs: LIMIT });
  return { view, results };
}

test("an unattended carousel closes at the limit, keeps the marks and says the user did not close it", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { view, results } = open();
  view.handleInput("p");
  t.mock.timers.tick(LIMIT - 1);
  assert.equal(results.length, 0);
  t.mock.timers.tick(1);
  assert.equal(results.length, 1);
  assert.deepEqual(results[0]!.marks?.picked, [PATHS[0]]);
  const answer = carouselAnswer({ listed: 2, shownPaths: PATHS, result: results[0]!, final: mergeView({ preferences: {}, agent: {}, user: {} }) });
  assert.match(answer.content[0]!.text, /closed by itself after 5 minutes \(the user did not close it/);
  assert.equal(answer.details.timedOut, true);
});

test("a carousel the user closed does not answer a second time at the limit", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { view, results } = open();
  view.handleInput("\x1b");
  t.mock.timers.tick(LIMIT);
  assert.equal(results.length, 1);
  assert.equal(results[0]!.timedOut, undefined);
});
