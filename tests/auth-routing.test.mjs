import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const login = await readFile(new URL("../app/login/page.tsx", import.meta.url), "utf8");
const callback = await readFile(new URL("../app/auth/callback/route.ts", import.meta.url), "utf8");
const reset = await readFile(new URL("../app/reset-password/page.tsx", import.meta.url), "utf8");
const landing = await readFile(new URL("../app/api/auth/landing/route.ts", import.meta.url), "utf8");
const proxy = await readFile(new URL("../proxy.ts", import.meta.url), "utf8");

test("new customer sign-ups return to the marketplace unless a safe next path was requested", () => {
  assert.match(login, /: "\/";/);
  assert.doesNotMatch(login, /: "\/seller";/);
  assert.match(callback, /return "\/";/);
  assert.doesNotMatch(callback, /return "\/seller";/);
});

test("login requires a successful server-side account destination lookup", () => {
  assert.match(login, /fetch\("\/api\/auth\/landing"/);
  assert.match(login, /if \(!response\.ok\)/);
  assert.match(login, /throw new Error\(/);
  assert.doesNotMatch(login, /Fall back to the user's own seller membership/);
});

test("new and reset passwords require at least 12 characters without changing existing sign-in rules", () => {
  assert.match(login, /minLength=\{mode === "signup" \? 12 : 8\}/);
  assert.match(reset, /password\.length < 12/);
  assert.match(reset, /minLength=\{12\}/);
});

test("authenticated accounts land on the public marketplace and privileged workspaces enforce access separately", () => {
  assert.match(landing, /Every authenticated role enters the same public marketplace/);
  assert.match(landing, /return Response\.json\(\{ destination: "\/" \}/);
  assert.doesNotMatch(landing, /platform_admins|adminRecord|destination: "\/admin"/);
});

test("production Vercel hostnames redirect to the Synexis custom domain while previews remain usable", () => {
  assert.match(proxy, /process\.env\.VERCEL_ENV === "production"/);
  assert.match(proxy, /hostname\.endsWith\("\.vercel\.app"\)/);
  assert.match(proxy, /fitdistrict\.synexistech\.co\.zw/);
  assert.match(proxy, /NextResponse\.redirect\(canonicalUrl, 308\)/);
  assert.match(proxy, /await updateSession\(request\)/);
  assert.match(proxy, /X-Robots-Tag/);
});

test("password recovery callback skips profile synchronization and returns to the reset form", () => {
  assert.match(login, /callback\.searchParams\.set\("next", "\/reset-password"\)/);
  assert.match(callback, /const isPasswordRecovery = next === "\/reset-password"/);
  assert.match(callback, /if \(!isPasswordRecovery\) \{/);
  assert.match(callback, /return redirectWithoutCaching\(next, url\.origin\)/);
  assert.match(callback, /verifyOtp\(\{[\s\S]*token_hash: tokenHash,[\s\S]*type: "email_change"/);
  assert.match(callback, /tokenType === "email_change"/);
  assert.match(reset, /supabase\.auth\.getUser\(\)/);
});

const accountSettings = await readFile(new URL("../app/account/settings/page.tsx", import.meta.url), "utf8");
const home = await readFile(new URL("../components/HomeClient.tsx", import.meta.url), "utf8");

test("account email changes require an authenticated session and send Supabase confirmation links", () => {
  assert.match(accountSettings, /supabase\.auth\.getUser\(\)/);
  assert.match(accountSettings, /supabase\.auth\.updateUser\([\s\S]*email: normalizedEmail/);
  assert.match(accountSettings, /emailRedirectTo/);
  assert.match(accountSettings, /\/auth\/callback/);
  assert.match(accountSettings, /current email stays active until the change is confirmed/i);
  assert.match(accountSettings, /do not share your password/i);
});

test("signed-in customers can reach account settings from the storefront account icon", () => {
  assert.match(home, /isAuthenticated \? "\/account\/settings" : "\/login"/);
});
