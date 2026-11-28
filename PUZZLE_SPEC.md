# PUZZLE_SPEC.md — 12 Reusable Engines & 60 Challenges

All 60 mandatory challenges are driven by 12 reusable interactive engines:
1. `HIDDEN_OBJECT` (5): Q01, Q13, Q25, Q37, Q49
2. `LOCK_AND_KEY` (8): Q02, Q08, Q12, Q16, Q29, Q38, Q54, Q60
3. `WIRING` (6): Q03, Q04, Q11, Q17, Q33, Q45
4. `PHYSICS` (3): Q05, Q32, Q51
5. `TECHNICAL_DIAGNOSIS` (5): Q06, Q22, Q31, Q42, Q56
6. `LOGIC` (7): Q07, Q21, Q30, Q40, Q47, Q53, Q59
7. `MEMORY` (2): Q09, Q35
8. `MAZE` (4): Q10, Q23, Q46, Q55
9. `DETECTIVE` (10): Q14, Q15, Q24, Q26, Q27, Q28, Q36, Q48, Q50, Q58
10. `RHYTHM` (4): Q18, Q19, Q43, Q44
11. `MATHEMATICS` (3): Q20, Q39, Q57
12. `PYTHON_DEBUG` (3): Q34, Q41, Q52

## Validation & Evidence Journal Integration
- Q12 stores the recovered elevator authorization code (`724`) into the Evidence Journal (middle digit `2` used in Q60).
- Q39 stores the recovered temporal storage sequence (`8, 13, 18, 23`) into the Evidence Journal (first missing reading `13` used in Q60).
- Q58 stores the verified Project Zero experiment document with Archive Identifier `6` into the Evidence Journal (used in Q60).
- Q60 validates the three circular control sections (`2`, `13`, `6` → combined `2136`) strictly on the backend before unlocking CS06.
- All validators live exclusively server-side in `src/server/puzzles/validators.ts`.
