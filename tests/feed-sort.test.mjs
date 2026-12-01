import test from "node:test";
import assert from "node:assert/strict";
import { feedSort, sortFeed } from "../src/lib/feed.ts";

const caption = (id, upvotes, downvotes) => ({ id, body: `c${id}`, upvotes, downvotes, myVote: 0, byHuman: false, mine: false });
const item = (id, captions) => ({ id, imageUrl: "", theme: "", prompt: "", model: "", createdAt: "", mine: false, wroteOne: false, captions });
// Newest first, captions in their mixed order.
const feed = () => [
  item("newest", [caption(1, 0, 0), caption(2, 1, 0), caption(3, 0, 2)]),
  item("middle", [caption(4, 5, 1), caption(5, 0, 0)]),
  item("oldest", [caption(6, 2, 0), caption(7, 0, 9)]),
];
const ids = (items) => items.map((i) => [i.id, i.captions.map((c) => c.id)]);

test("newest keeps the feed exactly as it came", () => {
  const items = feed();
  assert.equal(sortFeed(items, "new"), items);
});
test("top rated orders captions by score and photos by their best caption", () => {
  assert.deepEqual(ids(sortFeed(feed(), "top")), [
    ["middle", [4, 5]],
    ["oldest", [6, 7]],
    ["newest", [2, 1, 3]],
  ]);
});
test("most votes orders by votes cast, up or down", () => {
  assert.deepEqual(ids(sortFeed(feed(), "votes")), [
    ["oldest", [7, 6]],
    ["middle", [4, 5]],
    ["newest", [3, 2, 1]],
  ]);
});
test("ties keep the original order and the input is not changed", () => {
  const items = [item("a", [caption(1, 1, 0)]), item("b", [caption(2, 1, 0)])];
  assert.deepEqual(ids(sortFeed(items, "top")), [["a", [1]], ["b", [2]]]);
  const original = feed();
  sortFeed(original, "top");
  assert.deepEqual(ids(original), ids(feed()));
});
test("unknown sort values fall back to newest", () => {
  for (const value of [undefined, "", "TOP", "constructor", ["top"]]) assert.equal(feedSort(value), "new");
  assert.equal(feedSort("votes"), "votes");
});
