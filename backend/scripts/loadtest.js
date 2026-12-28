// TC-18: 50 simulated users open the dashboard. Run against a started server:
//   npm run loadtest -- http://localhost:4000 director@wru.edu.et Qams@2026
const [base = 'http://localhost:4000', email = 'director@wru.edu.et', password = 'Qams@2026'] = process.argv.slice(2);
const login = await fetch(`${base}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
if (!login.ok) { console.error('Login failed', await login.text()); process.exit(1); }
const { token } = await login.json();
const times = [];
let errors = 0;
const paths = ['/dashboard', '/course-plans', '/findings', '/notifications'];
await Promise.all(Array.from({ length: 50 }, async () => {
  for (let i = 0; i < 20; i += 1) {
    const start = performance.now();
    try {
      const res = await fetch(`${base}/api/v1${paths[i % paths.length]}`, { headers: { Authorization: `Bearer ${token}` } });
      await res.arrayBuffer();
      if (!res.ok) errors += 1;
    } catch { errors += 1; }
    times.push(performance.now() - start);
  }
}));
times.sort((a, b) => a - b);
const p95 = times[Math.floor(times.length * 0.95)];
console.log(`requests ${times.length}, errors ${errors}, 95th percentile ${p95.toFixed(0)} ms -> ${p95 <= 3000 && !errors ? 'PASS' : 'FAIL'}`);
