import assert from "node:assert/strict";
import { test } from "node:test";
import { readOriginalTaskCatalog } from "@/lib/solutions/catalog";
import { readSolutionsFile } from "@/lib/solutions/store";

interface AuthoredTask {
  external_id: string;
  task_number: number;
  condition: string;
  answer: string;
}

function taskByNumber(tasks: AuthoredTask[], taskNumber: number): AuthoredTask {
  const task = tasks.find((item) => item.task_number === taskNumber);
  assert.ok(task, `missing authored task ${taskNumber}`);
  return task;
}

function markdownCells(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

function shortestRoadLength(condition: string, start: string, finish: string): number {
  const lines = condition.split(/\r?\n/).filter((line) => line.trim().startsWith("|"));
  const vertices = markdownCells(lines[0] ?? "").slice(1);
  const distances = new Map(vertices.map((vertex) => [vertex, Number.POSITIVE_INFINITY]));
  const graph = new Map(vertices.map((vertex) => [vertex, new Map<string, number>()]));

  for (const line of lines.slice(2)) {
    const [from, ...weights] = markdownCells(line);
    if (!from || !graph.has(from)) continue;
    for (const [index, weight] of weights.entries()) {
      const to = vertices[index];
      if (to && weight !== "—") graph.get(from)?.set(to, Number(weight));
    }
  }

  distances.set(start, 0);
  const remaining = new Set(vertices);
  while (remaining.size > 0) {
    let current: string | undefined;
    let currentDistance = Number.POSITIVE_INFINITY;
    for (const vertex of remaining) {
      const distance = distances.get(vertex) ?? Number.POSITIVE_INFINITY;
      if (distance < currentDistance) {
        current = vertex;
        currentDistance = distance;
      }
    }
    if (!current || current === finish || !Number.isFinite(currentDistance)) break;
    remaining.delete(current);

    for (const [neighbor, weight] of graph.get(current) ?? []) {
      const nextDistance = currentDistance + weight;
      if (nextDistance < (distances.get(neighbor) ?? Number.POSITIVE_INFINITY)) {
        distances.set(neighbor, nextDistance);
      }
    }
  }

  const answer = distances.get(finish);
  assert.ok(answer !== undefined && Number.isFinite(answer), `no path from ${start} to ${finish}`);
  return answer;
}

function maximumPairSum(
  count: number,
  minimumGap: number,
  divisor: number,
  valueAt: (oneBasedIndex: number) => number,
): number {
  const bestByResidue: Array<number | null> = Array(divisor).fill(null);
  let maximum = -1;

  for (let right = minimumGap + 1; right <= count; right += 1) {
    const leftValue = valueAt(right - minimumGap);
    const leftResidue = leftValue % divisor;
    const previousBest = bestByResidue[leftResidue];
    if (previousBest === null || previousBest === undefined || leftValue > previousBest) {
      bestByResidue[leftResidue] = leftValue;
    }

    const rightValue = valueAt(right);
    const neededResidue = (divisor - (rightValue % divisor)) % divisor;
    const candidateLeft = bestByResidue[neededResidue];
    if (candidateLeft !== null && candidateLeft !== undefined) {
      maximum = Math.max(maximum, candidateLeft + rightValue);
    }
  }

  return maximum;
}

test("authored EGE-format tasks 1, 9, 17, and 27 have answers recomputed from their conditions", async () => {
  const tasks = await readOriginalTaskCatalog();
  const solutions = await readSolutionsFile();

  const graphTask = taskByNumber(tasks, 1);
  assert.equal(shortestRoadLength(graphTask.condition, "A", "F"), Number(graphTask.answer));
  assert.equal(graphTask.answer, "13");

  const spreadsheetTask = taskByNumber(tasks, 9);
  const tableLines = spreadsheetTask.condition.split(/\r?\n/).filter((line) => line.trim().startsWith("|"));
  const shipmentRows = tableLines.slice(2).map(markdownCells);
  const shippedNotebooks = shipmentRows
    .filter((row) => row[1] === "Север" && row[2] === "тетрадь")
    .reduce((sum, row) => sum + Number(row[3]), 0);
  assert.equal(shippedNotebooks, Number(spreadsheetTask.answer));
  assert.equal(spreadsheetTask.answer, "56");

  const pairTask = taskByNumber(tasks, 17);
  const list = pairTask.condition.match(/`([\d, ]+)`/u)?.[1];
  assert.ok(list, "task 17 must contain its complete numeric sequence");
  const values = list.split(",").map((value) => Number(value.trim()));
  const limit = Math.max(...values);
  let qualifyingPairs = 0;
  for (let index = 0; index < values.length - 1; index += 1) {
    const left = values[index];
    const right = values[index + 1];
    const exactlyOneMultipleOfThree = (left % 3 === 0) !== (right % 3 === 0);
    if (exactlyOneMultipleOfThree && left + right < limit) qualifyingPairs += 1;
  }
  assert.equal(qualifyingPairs, Number(pairTask.answer));
  assert.equal(pairTask.answer, "8");
  assert.match(solutions[pairTask.external_id].code_example, /zip\(values, values\[1:\]\)/);

  const pairOptimizationTask = taskByNumber(tasks, 27);
  const countMatch = pairOptimizationTask.condition.match(/от 1 до (\d+) включительно/u);
  const formulaMatch = pairOptimizationTask.condition.match(/`a_i = \((\d+)\*i\^2 \+ (\d+)\*i \+ (\d+)\) % (\d+) \+ (\d+)`/u);
  assert.ok(countMatch, "task 27 must state the sequence length");
  assert.ok(formulaMatch, "task 27 must state a parseable sequence formula");
  const count = Number(countMatch[1]);
  const [quadratic, linear, offset, modulus, base] = formulaMatch.slice(1).map(Number);
  const valueAt = (index: number) => (quadratic * index * index + linear * index + offset) % modulus + base;
  const divisor = 19;
  const minimumGap = 10;
  const computedMaximum = maximumPairSum(count, minimumGap, divisor, valueAt);
  assert.equal(computedMaximum, Number(pairOptimizationTask.answer));
  assert.equal(pairOptimizationTask.answer, "19988");

  const smallCount = 500;
  let bruteForceMaximum = -1;
  for (let left = 1; left <= smallCount; left += 1) {
    for (let right = left + minimumGap; right <= smallCount; right += 1) {
      const leftValue = valueAt(left);
      const rightValue = valueAt(right);
      if ((leftValue + rightValue) % divisor === 0) {
        bruteForceMaximum = Math.max(bruteForceMaximum, leftValue + rightValue);
      }
    }
  }
  assert.equal(maximumPairSum(smallCount, minimumGap, divisor, valueAt), bruteForceMaximum);
  assert.match(solutions[pairOptimizationTask.external_id].code_example, /best\[needed_residue\]/);
});
