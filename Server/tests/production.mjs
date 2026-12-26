// Fresh database only. Never send bootstrap credentials outside localhost.
import assert from "node:assert/strict";
const base = "http://localhost:" + Number(process.env.PORT || 8080);
const request = (path, options) => fetch(base + path, { redirect: "error", ...options });
const html = await (await request("/rent")).text();
assert.match(html, /<title>StayLedger<\/title>/);
const script = html.match(/src="(\/assets\/[^"]+\.js)"/)[1];
assert.equal((await request(script)).status, 200);
assert.equal((await request("/api/unknown")).status, 404);
assert.equal((await request("/api/reports/monthly")).status, 401);
assert.doesNotMatch(await (await request("/swagger/index.html")).text(), /swagger-ui/i);
const res = await request("/api/auth/login", {
  method:"POST", headers:{"Content-Type":"application/json"},
  body:JSON.stringify({email:process.env.Bootstrap__Email,password:process.env.Bootstrap__Password})
});
assert.equal(res.status,200);
const {data} = await res.json();
const report = await request("/api/reports/monthly", {headers:{Authorization:"Bearer "+data.accessToken,Origin:"https://untrusted.example"}});
assert.equal(report.status,200);
assert.equal(report.headers.get("access-control-allow-origin"),null);
assert.deepEqual((await report.json()).data.properties,[]);
console.log("PASS SPA, assets, API isolation, CORS, admin login and zero demo properties");
