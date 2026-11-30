import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import type { Pool } from "pg";
import { GET, PUT } from "@/app/api/learn/progress/route";
import { POST } from "@/app/api/learn/game/score/route";
import { lessonById } from "./curriculum";
import { minimumBotPassPlacements } from "@/lib/bot/browserMovePolicy";
import { emptyLearnProgress } from "./progress";

const userId = "00000000-0000-4000-8000-000000000001";
function request(path: string, method = "GET", body?: unknown, signedIn = false) {
  return new NextRequest(`https://gostone.test${path}`, {method, headers:{
    "Content-Type":"application/json", Origin:"https://gostone.test",
    ...(signedIn ? {Cookie:`gostoned_session=${"a".repeat(43)}`} : {}),
  }, ...(body === undefined ? {} : {body:JSON.stringify(body)})});
}

async function withSession<T>(action: (statements: {sql:string; values:readonly unknown[]}[]) => Promise<T>) {
  const before = globalThis.goStonedDbPool;
  const statements: {sql:string; values:readonly unknown[]}[] = [];
  let saved: Record<string, unknown> | null = null;
  const client = {
    async query(sql:string, values:readonly unknown[] = []) {
      statements.push({sql,values});
      if (sql.includes("FROM user_sessions")) return {rows:[{id:userId,username:"learner",display_name:"Learner",expires_at:new Date(Date.now()+60_000)}]};
      if (sql.includes("INSERT INTO learn_progress")) {
        saved = {completed_lesson_ids:JSON.parse(String(values[1])),current_lesson_id:values[2],completed_stages:JSON.parse(String(values[3])),last_step_by_lesson:JSON.parse(String(values[4])),challenge_results:JSON.parse(String(values[5])),opening_progress:JSON.parse(String(values[6])),updated_at:values[7]};
        return {rows:[saved]};
      }
      if (sql.includes("FROM learn_progress")) return {rows:saved ? [saved] : []};
      if (/BEGIN|COMMIT|ROLLBACK|SET LOCAL|pg_advisory_xact_lock/.test(sql)) return {rows:[]};
      throw new Error("Unexpected learning statement");
    }, release() {},
  };
  globalThis.goStonedDbPool = {...client,connect:async()=>client} as unknown as Pool;
  try { return await action(statements); } finally { globalThis.goStonedDbPool = before; }
}

test("learning APIs require an account and reject cross-site mutations", async () => {
  assert.equal((await GET(request("/api/learn/progress"))).status,401);
  assert.equal((await PUT(request("/api/learn/progress","PUT",{progress:emptyLearnProgress()}))).status,401);
  assert.equal((await POST(request("/api/learn/game/score","POST",{}))).status,401);
  const crossSite = new NextRequest("https://gostone.test/api/learn/progress", {method:"PUT",headers:{Origin:"https://attacker.test","Content-Type":"application/json"},body:"{}"});
  assert.equal((await PUT(crossSite)).status,403);
});

test("account progress uses the authenticated owner and merges completed lessons", async () => withSession(async (statements) => {
  const initial = await GET(request("/api/learn/progress","GET",undefined,true));
  assert.equal(initial.headers.get("Cache-Control"),"no-store, max-age=0");
  assert.equal((await initial.json()).progress,null);
  const first = {...emptyLearnProgress(),completedLessonIds:["s1-board"],updatedAt:"2026-01-01T00:00:00Z"};
  assert.equal((await PUT(request("/api/learn/progress","PUT",{progress:first},true))).status,200);
  const second = {...first,completedLessonIds:["s1-turns"],updatedAt:"2026-01-01T00:00:01Z"};
  const updated = await PUT(request("/api/learn/progress","PUT",{progress:second},true));
  assert.deepEqual((await updated.json()).progress.completedLessonIds,["s1-board","s1-turns"]);
  for (const statement of statements.filter(({sql})=>sql.includes("FROM learn_progress") || sql.includes("INSERT INTO learn_progress"))) assert.equal(statement.values[0],userId);
  assert.ok(statements.some(({sql})=>sql.includes("pg_advisory_xact_lock")));
  assert.equal((await PUT(request("/api/learn/progress","PUT",{progress:second,userId:"someone-else"},true))).status,400);
}));

test("opening progress survives an older client's learning-path update", async () => withSession(async () => {
  const original = emptyLearnProgress();
  const openings = { "direct-three-three": { completed: ["idea"], seen: ["idea:0"], attempts: [] } };
  const first = await PUT(request("/api/learn/progress", "PUT", { progress: { ...original, openings } }, true));
  assert.equal(first.status, 200);
  const staleClient = { ...original, updatedAt: "2026-11-29T00:00:00Z", completedLessonIds: ["s1-board"] };
  assert.equal((await PUT(request("/api/learn/progress", "PUT", { progress: staleClient }, true))).status, 200);
  const saved = await GET(request("/api/learn/progress", "GET", undefined, true));
  assert.deepEqual((await saved.json()).progress, { ...staleClient, openings });
}));

test("learning settlement replays legal moves and refuses invented results", async () => withSession(async () => {
  const moves = lessonById("s6-commented-game").steps[0].replay!.moves;
  const body = {boardSize:13,moves,deadStones:[],neutralRegionSeeds:[],agreed:true};
  const response = await POST(request("/api/learn/game/score","POST",body,true));
  assert.equal(response.status,200);
  const result = (await response.json()).result;
  assert.equal(result.score.capturedBlackByWhite,9);
  assert.equal(result.score.komi,6.5);
  const dame = result.dame[0];
  const neutral = await POST(request("/api/learn/game/score","POST",{...body,neutralRegionSeeds:[dame]},true));
  assert.equal(neutral.status,200);
  assert.deepEqual((await neutral.json()).result.score, result.score);
  const early = await POST(request("/api/learn/game/score","POST",{...body,moves:[{x:2,y:2},null,null]},true));
  assert.equal(early.status,400);
  assert.equal((await early.json()).code,"learn_game_too_early");
  for (const invalid of [{...body,agreed:false},{...body,winner:"black"},{...body,moves:[null]},{...body,moves:[{x:13,y:0},...moves.slice(1)]}]) {
    assert.equal((await POST(request("/api/learn/game/score","POST",invalid,true))).status,400);
  }
}));

test("larger learning games score real 13×13 and 19×19 records with bounded coordinates", async () => withSession(async () => {
  for (const boardSize of [13,19]) {
    const width = Math.floor(boardSize / 2) - 1;
    const moves = Array.from({ length: minimumBotPassPlacements(boardSize) }, (_, index) => {
      const point = Math.floor(index / 2);
      const x = point % width;
      return { x: index % 2 === 0 ? x : boardSize - 1 - x, y: Math.floor(point / width) };
    });
    const body = {boardSize,moves:[...moves,null,null],deadStones:[],neutralRegionSeeds:[],agreed:true};
    const response=await POST(request("/api/learn/game/score","POST",body,true));
    assert.equal(response.status,200);assert.equal((await response.json()).result.board.length,boardSize);
    for(const invalid of [{...body,boardSize:10},{...body,moves:[{x:boardSize,y:0},null,null]},{...body,boardSize:9},{...body,deadStones:Array(362).fill({x:0,y:0})},{...body,admin:true}])assert.equal((await POST(request("/api/learn/game/score","POST",invalid,true))).status,400);
  }
}));
