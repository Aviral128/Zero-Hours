/**
 * k6 Load Test Script — Simulating 250 Simultaneous Active Participants (1 Batch)
 * Run with: k6 run -e BASE_URL=http://localhost:3000 tests/load/k6-competition.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 100 }, // Batch login opening wave
    { duration: '30s', target: 250 }, // Peak 250 concurrent operators
    { duration: '2m', target: 250 },  // Sustained puzzle submissions & checkpoints
    { duration: '20s', target: 0 },   // Ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<350'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export default function () {
  const health = http.get(`${BASE_URL}/api/health`);
  check(health, { 'health 200': (r) => r.status === 200 });

  const idx = (__VU % 250) + 1001;
  const compId = `MVA-CS-${idx}`;
  const accessCode = __ENV.TEST_ACCESS_CODE || 'LOAD-TEST';

  const loginRes = http.post(
    `${BASE_URL}/api/student/login`,
    JSON.stringify({ competitionId: compId, accessCode }),
    { headers: { 'Content-Type': 'application/json' } }
  );

  if (loginRes.status === 200) {
    const token = loginRes.json('token');
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    // Simulate session poll & reconnect check
    const sessRes = http.get(`${BASE_URL}/api/student/session`, { headers: authHeaders });
    check(sessRes, { 'session synced': (r) => r.status === 200 });

    // Simulate movement checkpoint
    const cpRes = http.post(
      `${BASE_URL}/api/student/checkpoint`,
      JSON.stringify({ posX: 220, posY: 165, roomId: 'engineering_entrance' }),
      { headers: authHeaders }
    );
    check(cpRes, { 'checkpoint saved': (r) => r.status === 200 });
  }

  sleep(2);
}
